// Express API server mounting /api/v1 over the framework-free core services,
// plus Vite dev middleware in development and static dist/ serving in production.

import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createCoreContainer, CoreContainer } from './src/core/container';
import { AppError, generateRequestId, toErrorResponse } from './src/core/errors';
import { JobName } from './src/core/foundation/jobs';
import { buildOpenApiSpec } from './src/core/openapi';
import { createStructuredLogger, sanitizeLogPayload } from './src/core/sanitize';
import { SEED_INSTITUTE_ID } from './src/core/seed/seedData';
import { IprTransitionName } from './src/core/modules/moduleB/stateMachine';
import {
  ConsentPurpose,
  ErasureRequestType,
  IicCategory,
  IprType,
  ProjectRole,
  Role,
  ScopeType,
  SessionActor,
  Visibility,
} from './src/core/types';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      actor?: SessionActor;
      sessionToken?: string;
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ADAPTER_MODE = process.env.ADAPTER_MODE === 'FIREBASE' ? 'FIREBASE' : 'IN_MEMORY';
const logger = createStructuredLogger((line) => console.log(line));

// Simple in-memory sliding-window rate limiter per IP + bucket.
interface RateBucket {
  count: number;
  resetAt: number;
}
const rateBuckets = new Map<string, RateBucket>();

function rateLimit(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucket}:${ip}:${req.actor?.user.id ?? 'anon'}`;
    const now = Date.now();
    let entry = rateBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
      const err = new AppError('RATE_LIMITED', 'Too many requests. Please wait before retrying.');
      return res.status(429).json(toErrorResponse(err, req.requestId));
    }
    return next();
  };
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function extractBearer(req: Request): string | null {
  const header = req.header('authorization') || '';
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim() || null;
  }
  return null;
}

function getIdempotencyKey(req: Request): string | undefined {
  const raw = req.header('idempotency-key');
  return raw && raw.trim().length > 0 ? raw.trim().slice(0, 128) : undefined;
}

async function createApp(): Promise<{ app: express.Express; core: CoreContainer }> {
  const core = createCoreContainer({
    adapterMode: ADAPTER_MODE,
    firebase:
      ADAPTER_MODE === 'FIREBASE'
        ? {
            apiKey: process.env.VITE_FIREBASE_API_KEY || '',
            authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || '',
            projectId: process.env.VITE_FIREBASE_PROJECT_ID || '',
            firestoreDatabaseId: process.env.VITE_FIREBASE_DATABASE_ID || undefined,
            storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || '',
            messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
            appId: process.env.VITE_FIREBASE_APP_ID || '',
            allowedEmailDomains: (process.env.ALLOWED_EMAIL_DOMAINS || 'college.ac.in')
              .split(',')
              .map((d) => d.trim())
              .filter(Boolean),
          }
        : undefined,
  });
  await core.ready;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (CSP compatible with Vite + Google Fonts)
  app.use((req, res, next) => {
    req.requestId = generateRequestId();
    res.setHeader('X-Request-Id', req.requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    if (IS_PROD) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'self';"
      );
    }
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  // Redacted structured request logging for /api/v1
  app.use('/api/v1', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info(
        'api_request',
        sanitizeLogPayload({
          requestId: req.requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
          actorId: req.actor?.user.id ?? null,
        })
      );
    });
    next();
  });

  // CSRF defense on mutating API calls: require X-Requested-With or same-origin Origin header
  app.use('/api/v1', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const xrw = req.header('x-requested-with');
    const origin = req.header('origin');
    const host = req.header('host');
    if (xrw === 'fetch' || xrw === 'XMLHttpRequest') return next();
    if (origin && host) {
      try {
        const parsed = new URL(origin);
        if (parsed.host === host) return next();
      } catch {
        // Fall through to 403
      }
    }
    if (!origin) return next(); // Non-browser CLI/curl/test clients without Origin header
    return res.status(403).json(
      toErrorResponse(
        new AppError('FORBIDDEN', 'Cross-origin mutating request rejected.'),
        req.requestId
      )
    );
  });

  // Helper middleware: require valid Bearer session token
  const requireAuth = asyncHandler(async (req, _res, next) => {
    const token = extractBearer(req);
    const actor = await core.auth.resolveSession(token, req.ip || '127.0.0.1');
    if (!actor || !token) {
      throw new AppError('UNAUTHORIZED', 'Authentication required. Please sign in.');
    }
    req.actor = actor;
    req.sessionToken = token;
    next();
  });

  const api = express.Router();

  // --- Health & OpenAPI ---
  const healthHandler = (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      adapterMode: core.adapterMode,
      instituteId: SEED_INSTITUTE_ID,
      timestamp: new Date().toISOString(),
      stubbedIntegrations: ['malware_scanner_mock', 'email_console_provider', 'git_visibility_mock'],
    });
  };
  api.get('/health', healthHandler);
  api.get('/healthz', healthHandler);
  api.get('/readyz', healthHandler);
  api.get('/openapi.json', (_req, res) => {
    res.json(buildOpenApiSpec());
  });

  // --- Public Reference / Directory (non-sensitive catalog for dev role switcher) ---
  api.get(
    '/reference',
    asyncHandler(async (_req, res) => {
      const [departments, themes, users, institute] = await Promise.all([
        core.repos.departments.list(),
        core.repos.themes.list(),
        core.repos.users.list(),
        core.repos.institutes.getById(SEED_INSTITUTE_ID),
      ]);
      const assignments = await core.repos.roleAssignments.list();
      res.json({
        institute: institute
          ? {
              id: institute.id,
              name: institute.name,
              code: institute.code,
              allowedEmailDomains: institute.allowedEmailDomains,
              currentIicCycle: institute.currentIicCycle,
              stalledThresholdDays: institute.stalledThresholdDays,
            }
          : null,
        departments,
        themes,
        // Safe demo directory for sign-in / dev role switcher (no secrets or drafts)
        demoAccounts: users
          .filter((u) => !u.deletedAt)
          .map((u) => ({
            id: u.id,
            name: u.name,
            initials: u.initials,
            email: u.email,
            departmentId: u.departmentId,
            dobBand: u.dobBand,
            isExternal: u.isExternal,
            mfaVerified: u.mfaVerified,
            roles: assignments.filter((a) => a.userId === u.id).map((a) => a.role),
          })),
      });
    })
  );

  // --- Public Showcase (no auth, allow-listed snapshots only!) ---
  api.get(
    '/showcase',
    asyncHandler(async (_req, res) => {
      const items = await core.projects.listPublicShowcases(SEED_INSTITUTE_ID);
      res.json({ items });
    })
  );

  api.get(
    '/showcase/:projectId',
    asyncHandler(async (req, res) => {
      const snapshot = await core.projects.getPublicShowcaseProject(req.params.projectId);
      res.json(snapshot);
    })
  );

  // --- Auth ---
  api.get('/auth/callback', (_req, res) => {
    res.json({ status: 'ok', message: 'OIDC callback handled by institutional SSO provider in production.' });
  });

  api.post(
    '/auth/login',
    rateLimit('auth', 60, 60_000),
    asyncHandler(async (req, res) => {
      const { email, mfaClaim, isDevRoleSwitch } = req.body ?? {};
      if (!email || typeof email !== 'string') {
        throw new AppError('VALIDATION_FAILED', 'Institutional email is required.');
      }
      const allowDevSwitch = !IS_PROD && Boolean(isDevRoleSwitch);
      const result = await core.auth.loginWithInstitutionalSso({
        instituteId: SEED_INSTITUTE_ID,
        email,
        mfaClaim: Boolean(mfaClaim),
        ip: req.ip || '127.0.0.1',
        isDevRoleSwitch: allowDevSwitch,
      });
      res.json({
        token: result.token,
        expiresAt: result.expiresAt,
        requiresConsent: result.requiresConsent,
        actor: result.actor,
      });
    })
  );

  api.post(
    '/auth/logout',
    requireAuth,
    asyncHandler(async (req, res) => {
      if (req.sessionToken) await core.auth.logout(req.sessionToken);
      res.json({ ok: true });
    })
  );

  api.get(
    '/auth/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const notifications = (await core.notifications.listForUser(req.actor!.user.id)).slice(0, 50);
      res.json({ actor: req.actor, notifications });
    })
  );

  api.post(
    '/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      const n = await core.notifications.markRead(req.actor!.user.id, req.params.id);
      res.json(n);
    })
  );

  // --- Module A: Projects ---
  api.get(
    '/projects',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await core.projects.listProjects(req.actor!, {
        query: typeof req.query.q === 'string' ? req.query.q : undefined,
        departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
        themeId: typeof req.query.themeId === 'string' ? req.query.themeId : undefined,
        academicYear: typeof req.query.academicYear === 'string' ? req.query.academicYear : undefined,
        status: typeof req.query.status === 'string' ? (req.query.status as any) : undefined,
        techTag: typeof req.query.techTag === 'string' ? req.query.techTag : undefined,
        mentorId: typeof req.query.mentorId === 'string' ? req.query.mentorId : undefined,
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      res.json(result);
    })
  );

  api.post(
    '/projects',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const project = await core.projects.createProject({
        actor: req.actor!,
        title: String(body.title ?? ''),
        abstract: String(body.abstract ?? ''),
        domain: String(body.domain ?? 'Engineering'),
        themeId: String(body.themeId ?? 'theme-assistive'),
        sdgTags: Array.isArray(body.sdgTags) ? body.sdgTags : [],
        techTags: Array.isArray(body.techTags) ? body.techTags : [],
        departmentId: String(body.departmentId ?? req.actor!.user.departmentId),
        academicYear: String(body.academicYear ?? '2026-27'),
        status: body.status,
        mentorUserId: body.mentorUserId,
        idempotencyKey: getIdempotencyKey(req),
      });
      res.status(201).json(project);
    })
  );

  api.get(
    '/projects/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const project = await core.projects.getProjectById(req.actor!, req.params.id);
      const [members, files, fileVersions, milestones, comments, iprAll] = await Promise.all([
        core.repos.projectMembers.list(),
        core.repos.files.list(),
        core.repos.fileVersions.list(),
        core.repos.milestones.list(),
        core.repos.comments.list(),
        core.ipr.listRequestsPipeline(req.actor!),
      ]);
      res.json({
        project,
        members: members.filter((m) => m.projectId === project.id),
        files: files
          .filter((f) => f.projectId === project.id)
          .map((f) => ({
            ...f,
            versions: fileVersions.filter((v) => v.fileId === f.id),
          })),
        milestones: milestones.filter((m) => m.projectId === project.id),
        comments: comments.filter((c) => c.projectId === project.id),
        iprRequests: iprAll.filter((r) => r.projectId === project.id),
      });
    })
  );

  api.patch(
    '/projects/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const project = await core.projects.updateProject({
        actor: req.actor!,
        projectId: req.params.id,
        patch: req.body ?? {},
        idempotencyKey: getIdempotencyKey(req),
      });
      res.json(project);
    })
  );

  api.post(
    '/projects/:id/archive',
    requireAuth,
    asyncHandler(async (req, res) => {
      const project = await core.projects.archiveProject(req.actor!, req.params.id);
      res.json(project);
    })
  );

  api.post(
    '/projects/:id/members',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const out = await core.projects.addMember({
        actor: req.actor!,
        projectId: req.params.id,
        email: String(body.email ?? ''),
        projectRole: (body.projectRole as ProjectRole) || 'CONTRIBUTOR',
        isExternal: Boolean(body.isExternal),
      });
      res.status(201).json(out);
    })
  );

  api.delete(
    '/projects/:id/members/:userId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const member = await core.projects.removeMember(req.actor!, req.params.id, req.params.userId);
      res.json(member);
    })
  );

  api.post(
    '/projects/:id/visibility-requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const targetVisibility = String(req.body?.targetVisibility ?? 'PRIVATE') as Visibility;
      const out = await core.projects.changeVisibility({
        actor: req.actor!,
        projectId: req.params.id,
        targetVisibility,
        idempotencyKey: getIdempotencyKey(req),
      });
      res.json(out);
    })
  );

  api.post(
    '/projects/:id/git-link',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.projects.linkGitRepository({
        actor: req.actor!,
        projectId: req.params.id,
        gitUrl: String(req.body?.gitUrl ?? ''),
      });
      res.json(out);
    })
  );

  api.get(
    '/projects/:id/yukti-export',
    requireAuth,
    rateLimit('export', 30, 60_000),
    asyncHandler(async (req, res) => {
      const out = await core.projects.exportProjectForYukti(req.actor!, req.params.id);
      res.json(out);
    })
  );

  api.post(
    '/projects/:id/milestones',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const ms = await core.projects.addMilestone({
        actor: req.actor!,
        projectId: req.params.id,
        title: String(body.title ?? ''),
        ownerId: String(body.ownerId ?? req.actor!.user.id),
        dueDate: String(body.dueDate ?? '2027-01-31'),
      });
      res.status(201).json(ms);
    })
  );

  api.post(
    '/milestones/:id/review',
    requireAuth,
    asyncHandler(async (req, res) => {
      const ms = await core.projects.reviewMilestone(req.actor!, req.params.id);
      res.json(ms);
    })
  );

  // --- Files ---
  api.post(
    '/files/upload',
    requireAuth,
    rateLimit('upload', 40, 60_000),
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const contentBase64 = typeof body.contentBase64 === 'string' ? body.contentBase64 : '';
      const bytes = Buffer.from(contentBase64, 'base64');
      const out = await core.filePipeline.uploadFileVersion({
        actor: req.actor!,
        projectId: String(body.projectId ?? ''),
        fileId: typeof body.fileId === 'string' ? body.fileId : undefined,
        fileName: String(body.fileName ?? 'document.txt'),
        mime: String(body.mime ?? 'text/plain'),
        bytes: new Uint8Array(bytes),
        expectedSha256: typeof body.expectedSha256 === 'string' ? body.expectedSha256 : undefined,
        ownerType: body.ownerType,
        ownerId: body.ownerId,
        idempotencyKey: getIdempotencyKey(req),
      });
      res.status(201).json(out);
    })
  );

  api.post(
    '/files/:fileId/restore',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.filePipeline.restoreVersion({
        actor: req.actor!,
        fileId: req.params.fileId,
        sourceVersionId: String(req.body?.sourceVersionId ?? ''),
        idempotencyKey: getIdempotencyKey(req),
      });
      res.status(201).json(out);
    })
  );

  api.post(
    '/files/:fileId/flag-confidential',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.filePipeline.flagConfidentialQuarantine({
        actor: req.actor!,
        fileId: req.params.fileId,
        reason: String(req.body?.reason ?? ''),
      });
      res.json(out);
    })
  );

  api.get(
    '/files/versions/:versionId/download',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.filePipeline.getSignedDownloadUrl({
        actor: req.actor!,
        versionId: req.params.versionId,
      });
      res.json(out);
    })
  );

  // --- Comments ---
  api.post(
    '/comments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const out = await core.projects.addComment({
        actor: req.actor!,
        projectId: String(body.projectId ?? ''),
        refType: body.refType || 'PROJECT',
        refId: String(body.refId ?? body.projectId ?? ''),
        body: String(body.body ?? ''),
        mentions: Array.isArray(body.mentions) ? body.mentions : [],
      });
      res.status(201).json(out);
    })
  );

  // --- Module B: IPR Requests ---
  api.get(
    '/ipr-requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await core.ipr.listRequestsPipeline(req.actor!);
      res.json({ items });
    })
  );

  api.post(
    '/ipr-requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const created = await core.ipr.createIprRequest({
        actor: req.actor!,
        projectId: String(body.projectId ?? ''),
        type: (body.type as IprType) || 'PATENT',
        ideaForm: body.ideaForm,
        inventors: Array.isArray(body.inventors) ? body.inventors : undefined,
        idempotencyKey: getIdempotencyKey(req),
      });
      res.status(201).json(created);
    })
  );

  api.get(
    '/ipr-requests/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const request = await core.ipr.getRequestById(req.actor!, req.params.id);
      const [drafts, inventors, reviews] = await Promise.all([
        core.repos.iprDrafts.listByRequest(request.id),
        core.repos.iprInventors.list(),
        core.repos.iprReviews.list(),
      ]);
      res.json({
        request,
        drafts: request.dossierHtml === null && request.ideaForm.problem.startsWith('[Protected') ? [] : drafts,
        inventors: inventors.filter((i) => i.requestId === request.id),
        reviews: reviews.filter((r) => r.requestId === request.id),
      });
    })
  );

  api.put(
    '/ipr-requests/:id/idea',
    requireAuth,
    asyncHandler(async (req, res) => {
      const updated = await core.ipr.saveIdeaForm(req.actor!, req.params.id, req.body?.ideaForm);
      res.json(updated);
    })
  );

  api.put(
    '/ipr-requests/:id/prior-art',
    requireAuth,
    asyncHandler(async (req, res) => {
      const updated = await core.ipr.setPriorArtRecord(req.actor!, req.params.id, req.body?.priorArt);
      res.json(updated);
    })
  );

  api.get(
    '/ipr-requests/:id/drafts/compare',
    requireAuth,
    asyncHandler(async (req, res) => {
      const diffs = await core.ipr.compareDrafts(
        req.actor!,
        req.params.id,
        typeof req.query.a === 'string' ? req.query.a : undefined,
        typeof req.query.b === 'string' ? req.query.b : undefined
      );
      res.json({ diffs });
    })
  );

  api.get(
    '/ipr-requests/:id/drafts/:draftNo',
    requireAuth,
    asyncHandler(async (req, res) => {
      const num = Number(req.params.draftNo) === 2 ? 2 : 1;
      const draft = await core.ipr.getOrCreateWorkingDraft(req.actor!, req.params.id, num);
      const template = await core.repos.templateVersions.getById(draft.templateVersionId);
      res.json({ draft, template });
    })
  );

  api.put(
    '/ipr-requests/:id/drafts/:draftId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const updated = await core.ipr.saveDraftContent({
        actor: req.actor!,
        draftId: req.params.draftId,
        contentJson: body.contentJson ?? {},
        figures: body.figures,
        expectedOptimisticVersion: Number(body.expectedOptimisticVersion ?? 1),
      });
      res.json(updated);
    })
  );

  api.post(
    '/ipr-requests/:id/drafts/:draftId/validate',
    requireAuth,
    asyncHandler(async (req, res) => {
      const validation = await core.ipr.validateDraft(req.actor!, req.params.draftId);
      res.json(validation);
    })
  );

  api.post(
    '/ipr-requests/:id/transitions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const out = await core.ipr.transition({
        actor: req.actor!,
        requestId: req.params.id,
        transitionName: String(body.transition ?? '') as IprTransitionName,
        payload: body.payload ?? {},
        idempotencyKey: getIdempotencyKey(req) || body.idempotencyKey,
      });
      res.json(out);
    })
  );

  api.post(
    '/ipr-requests/:id/inventors/:inventorId/confirm',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.ipr.confirmInventor({
        actor: req.actor!,
        requestId: req.params.id,
        inventorId: req.params.inventorId,
        idempotencyKey: getIdempotencyKey(req),
      });
      res.json(out);
    })
  );

  api.get(
    '/ipr-requests/:id/deadlines',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.ipr.getDeadlinesAndFees(req.actor!, req.params.id);
      res.json(out);
    })
  );

  api.post(
    '/ipr-requests/:id/release-hold',
    requireAuth,
    asyncHandler(async (req, res) => {
      const iprReq = await core.repos.iprRequests.getById(req.params.id);
      if (!iprReq) throw new AppError('NOT_FOUND', 'IPR request not found.');
      const out = await core.ipr.releaseIpHold({
        actor: req.actor!,
        projectId: iprReq.projectId,
        officialNumber: String(req.body?.officialNumber ?? ''),
        idempotencyKey: getIdempotencyKey(req),
      });
      res.json(out);
    })
  );

  // --- Rules & Templates ---
  api.get(
    '/templates',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const items = await core.templates.listTemplates();
      res.json({ items });
    })
  );

  api.post(
    '/templates',
    requireAuth,
    asyncHandler(async (req, res) => {
      const isAllowed = req.actor!.roleAssignments.some(
        (a) => a.role === 'IPR_COORDINATOR' || a.role === 'SUPER_ADMIN'
      );
      if (!isAllowed) throw new AppError('FORBIDDEN', 'Only IPR Coordinator or Super Admin can create templates.');
      const body = req.body ?? {};
      const tpl = await core.templates.createDraftTemplateVersion({
        actor: req.actor!,
        templateKey: String(body.templateKey ?? 'PATENT_DRAFT_1'),
        filingType: (body.filingType as IprType) || 'PATENT',
        stage: body.stage === 2 ? 2 : 1,
        title: String(body.title ?? 'New Draft Template'),
        sections: Array.isArray(body.sections) ? body.sections : [],
      });
      res.status(201).json(tpl);
    })
  );

  api.post(
    '/templates/:id/publish',
    requireAuth,
    asyncHandler(async (req, res) => {
      const isAllowed = req.actor!.roleAssignments.some(
        (a) => a.role === 'IPR_COORDINATOR' || a.role === 'SUPER_ADMIN'
      );
      if (!isAllowed) throw new AppError('FORBIDDEN', 'Only IPR Coordinator or Super Admin can publish templates.');
      const tpl = await core.templates.publishTemplateVersion(req.actor!, req.params.id);
      res.json(tpl);
    })
  );

  api.get(
    '/rules',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const [feeRules, deadlineRules] = await Promise.all([
        core.repos.feeRules.list(),
        core.repos.deadlineRules.list(),
      ]);
      res.json({ feeRules, deadlineRules });
    })
  );

  // --- Module C: Admin, Dashboards, Approvals, Exports, Jobs ---
  api.get(
    '/approvals',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await core.admin.listApprovals(req.actor!);
      res.json({ items });
    })
  );

  api.post(
    '/approvals/:id/decision',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.admin.decideApproval({
        actor: req.actor!,
        approvalId: req.params.id,
        decision: req.body?.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED',
        comment: req.body?.comment,
        idempotencyKey: getIdempotencyKey(req),
      });
      res.json(out);
    })
  );

  api.get(
    '/dashboards',
    requireAuth,
    asyncHandler(async (req, res) => {
      const data = await core.admin.getScopedDashboard(req.actor!);
      res.json(data);
    })
  );

  api.post(
    '/exports/evidence-pack',
    requireAuth,
    rateLimit('export', 20, 60_000),
    asyncHandler(async (req, res) => {
      const out = await core.admin.generateEvidencePack({
        actor: req.actor!,
        quarter: req.body?.quarter || 'ALL',
        category: (req.body?.category as IicCategory | 'ALL') || 'ALL',
      });
      res.status(201).json(out);
    })
  );

  api.get(
    '/admin/users',
    requireAuth,
    asyncHandler(async (req, res) => {
      const users = (await core.repos.users.list()).filter(
        (u) => u.instituteId === req.actor!.user.instituteId
      );
      res.json({ items: users });
    })
  );

  api.post(
    '/admin/users/import-preview',
    requireAuth,
    asyncHandler(async (req, res) => {
      const preview = await core.admin.previewCsvUserImport(String(req.body?.csvText ?? ''));
      res.json({ rows: preview });
    })
  );

  api.post(
    '/admin/users/import',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.admin.applyCsvUserImport(req.actor!, String(req.body?.csvText ?? ''));
      res.status(201).json(out);
    })
  );

  api.get(
    '/admin/role-assignments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = (await core.repos.roleAssignments.list()).filter(
        (a) => a.instituteId === req.actor!.user.instituteId
      );
      res.json({ items });
    })
  );

  api.post(
    '/admin/role-assignments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const b = req.body ?? {};
      const out = await core.admin.assignRoleScope({
        actor: req.actor!,
        userId: String(b.userId ?? ''),
        role: b.role as Role,
        scopeType: b.scopeType as ScopeType,
        scopeId: String(b.scopeId ?? ''),
        startsOn: String(b.startsOn ?? new Date().toISOString().slice(0, 10)),
        endsOn: b.endsOn ?? null,
        reason: b.reason,
      });
      res.status(201).json(out);
    })
  );

  api.delete(
    '/admin/role-assignments/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      await core.admin.revokeRoleAssignment(req.actor!, req.params.id);
      res.json({ ok: true });
    })
  );

  api.post(
    '/admin/grants/break-glass',
    requireAuth,
    asyncHandler(async (req, res) => {
      const b = req.body ?? {};
      const out = await core.admin.createBreakGlassGrant({
        actor: req.actor!,
        resourceType: b.resourceType || 'IPR_REQUEST',
        resourceId: String(b.resourceId ?? ''),
        permission: b.permission || 'ipr.draft.read',
        reason: String(b.reason ?? ''),
        ttlHours: b.ttlHours ? Number(b.ttlHours) : 4,
      });
      res.status(201).json(out);
    })
  );

  api.get(
    '/admin/rubrics',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const items = await core.repos.rubricConfigs.list();
      res.json({ items });
    })
  );

  api.post(
    '/admin/rubrics',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.admin.saveRubricConfig(req.actor!, req.body);
      res.status(201).json(out);
    })
  );

  api.get(
    '/admin/jobs',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const items = await core.repos.jobs.list();
      res.json({ items: items.slice(0, 50) });
    })
  );

  api.post(
    '/admin/jobs/:jobName/run',
    requireAuth,
    asyncHandler(async (req, res) => {
      const canRun = req.actor!.roleAssignments.some(
        (r) => r.role === 'SUPER_ADMIN' || r.role === 'CONVENER' || r.role === 'IPR_COORDINATOR'
      );
      if (!canRun) throw new AppError('FORBIDDEN', 'Only Super Admin, Convener, or IPR Coordinator can trigger jobs.');
      const run = await core.jobs.runJob(
        req.actor!.user.instituteId,
        req.params.jobName as JobName
      );
      res.json(run);
    })
  );

  // --- Audit ---
  api.get(
    '/audit',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await core.audit.search(req.actor!, {
        actorId: typeof req.query.actorId === 'string' ? req.query.actorId : undefined,
        action: typeof req.query.action === 'string' ? req.query.action : undefined,
        recordId: typeof req.query.recordId === 'string' ? req.query.recordId : undefined,
        fromIso: typeof req.query.from === 'string' ? req.query.from : undefined,
        toIso: typeof req.query.to === 'string' ? req.query.to : undefined,
      });
      res.json(result);
    })
  );

  api.get(
    '/audit/verify',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await core.audit.verifyChain(req.actor!.user.instituteId);
      res.json(result);
    })
  );

  api.get(
    '/audit/export',
    requireAuth,
    rateLimit('export', 15, 60_000),
    asyncHandler(async (req, res) => {
      const out = await core.audit.exportCsv(req.actor!);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="iic-audit-export.csv"');
      res.send(out.csv);
    })
  );

  // --- DPDP Consents & Data Principal Requests ---
  api.get(
    '/consents',
    requireAuth,
    asyncHandler(async (req, res) => {
      const all = await core.repos.consents.list();
      const isAdmin = req.actor!.roleAssignments.some(
        (r) => r.role === 'SUPER_ADMIN' || r.role === 'CONVENER'
      );
      const items = isAdmin ? all : all.filter((c) => c.userId === req.actor!.user.id);
      res.json({ items });
    })
  );

  api.post(
    '/consents',
    requireAuth,
    asyncHandler(async (req, res) => {
      const b = req.body ?? {};
      const out = await core.admin.recordConsent({
        actor: req.actor!,
        userId: String(b.userId ?? req.actor!.user.id),
        purpose: b.purpose as ConsentPurpose,
        guardianRef: b.guardianRef ?? null,
        policyVersion: b.policyVersion,
      });
      res.status(201).json(out);
    })
  );

  api.post(
    '/consents/:id/withdraw',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.admin.withdrawConsent(req.actor!, req.params.id);
      res.json(out);
    })
  );

  api.get(
    '/dpdp/requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const all = await core.repos.dataPrincipalRequests.list();
      const isAdmin = req.actor!.roleAssignments.some(
        (r) => r.role === 'SUPER_ADMIN' || r.role === 'CONVENER'
      );
      res.json({ items: isAdmin ? all : all.filter((r) => r.userId === req.actor!.user.id) });
    })
  );

  api.post(
    '/dpdp/requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.admin.createDataPrincipalRequest({
        actor: req.actor!,
        type: (req.body?.type as ErasureRequestType) || 'ERASURE',
        details: String(req.body?.details ?? ''),
      });
      res.status(201).json(out);
    })
  );

  api.post(
    '/dpdp/requests/:id/execute-erasure',
    requireAuth,
    asyncHandler(async (req, res) => {
      const out = await core.admin.executeErasureRequest(req.actor!, req.params.id);
      res.json(out);
    })
  );

  app.use('/api/v1', api);

  // Unified error handler for /api/v1
  app.use('/api/v1', (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof AppError ? err.status : 500;
    const payload = toErrorResponse(err, req.requestId);
    if (status >= 500) {
      logger.error('api_unhandled_error', { requestId: req.requestId, code: payload.code });
    }
    res.status(status).json(payload);
  });

  // Frontend mounting (Vite middleware in dev, dist/ static in prod)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  }

  return { app, core };
}

createApp()
  .then(({ app }) => {
    app.listen(PORT, '0.0.0.0', () => {
      logger.info('server_started', { port: PORT, adapterMode: ADAPTER_MODE, prod: IS_PROD });
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
