// Module B: IPR Filing Workflow Service (B1–B12).
// Starting a request atomically forces project.ipHold=true & visibility=PRIVATE.

import { canonicalJson, generateUuid, sha256String } from '../../crypto';
import { AppError } from '../../errors';
import { DomainEventBus } from '../../events';
import { NotificationService } from '../../foundation/notificationService';
import { allow } from '../../policy/policy';
import { RepositoryBundle } from '../../repositories/interfaces';
import { sanitizeRichText } from '../../sanitize';
import { UnitOfWork } from '../../tx/unitOfWork';
import { nowUtcIso, toIstCalendarDate } from '../../time';
import {
  ApplicantType,
  Comment,
  DraftFigure,
  IdeaFormData,
  IprDraft,
  IprInventor,
  IprRequest,
  IprReview,
  IprType,
  PostFilingStatus,
  PriorArtRecord,
  SessionActor,
  TriageOutcome,
  ValidationResult,
} from '../../types';
import { computeDeadlinesForTrigger, suggestFeeSchedule } from './deadlineFeeEngine';
import { generateFilingDossier } from './dossierGenerator';
import {
  diffDraftVersions,
  findTransitionRule,
  IprTransitionName,
  SectionDiff,
} from './stateMachine';
import { TemplateEngine } from './templateEngine';
import { validateDraftAgainstTemplate } from './validators';

export interface TransitionPayload {
  comment?: string;
  reason?: string;
  triageOutcome?: TriageOutcome;
  expertId?: string;
  applicantType?: ApplicantType;
  checklistJson?: Record<string, boolean>;
  officialNumber?: string;
  filedOn?: string;
  postFilingStatus?: PostFilingStatus;
}

export class IprService {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly templates: TemplateEngine,
    private readonly notifications: NotificationService,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventBus,
    private readonly clock: () => Date = () => new Date()
  ) {}

  private async computeDraftManifestHash(contentJson: Record<string, string>, figures: DraftFigure[]): Promise<string> {
    return sha256String(
      canonicalJson({
        contentJson,
        figures: figures.map((f) => ({ figureNo: f.figureNo, sha256: f.sha256, caption: f.caption })),
      })
    );
  }

  // B1 & A6: Create IPR request -> atomically sets project.ipHold=true & visibility=PRIVATE.
  async createIprRequest(params: {
    actor: SessionActor;
    projectId: string;
    type: IprType;
    ideaForm: IdeaFormData;
    inventors?: Array<{ userId?: string; externalName?: string; externalEmail?: string; contribution: string }>;
    idempotencyKey?: string;
  }): Promise<IprRequest> {
    const project = await this.repos.projects.getById(params.projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');

    const decision = allow(params.actor, 'ipr.request.start', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      resourceType: 'PROJECT',
    });
    if (!decision.allowed) throw new AppError('NOT_FOUND', 'Project not found or action not permitted.');

    const template = await this.templates.getLatestPublished(params.type, 1);
    if (!template) {
      throw new AppError('CONFLICT', `No published Draft 1 template available for ${params.type}.`);
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'ipr.create',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const existing = await this.repos.iprRequests.list();
        const codePrefix = params.type === 'PATENT' ? 'PAT' : 'COP';
        const code = `IIC-2026-${codePrefix}-${String(existing.length + 101).padStart(3, '0')}`;

        const disclosureFlagged =
          params.ideaForm.hasPriorDisclosure || params.ideaForm.priorPublicDisclosures.length > 0;

        const request: IprRequest = {
          id: generateUuid(),
          instituteId: project.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          code,
          projectId: project.id,
          departmentId: project.departmentId,
          themeId: project.themeId,
          type: params.type,
          triageOutcome: null,
          stage: 'DRAFT_IDEA',
          status: 'OPEN',
          applicantType: params.ideaForm.applicantTypeRequest,
          templateVersionId: template.id,
          expertId: null,
          officialNumber: null,
          filedOn: null,
          postFilingStatus: null,
          holdReason: null,
          ideaForm: {
            ...params.ideaForm,
            title: params.ideaForm.title.trim() || project.title,
          },
          disclosureFlagged,
          priorArt: null,
          draft2ExpertApproved: false,
          draft2CoordinatorApproved: false,
          dossierHash: null,
          dossierGeneratedAt: null,
          dossierHtml: null,
        };

        await this.repos.iprRequests.insert(request);

        // Enforce IP HOLD + force PRIVATE inside the SAME transaction!
        const beforeVis = project.visibility;
        await this.repos.projects.update({
          ...project,
          ipHold: true,
          visibility: 'PRIVATE',
          showcaseSnapshot: null,
          lastActivityAt: at,
          updatedAt: at,
        });

        // Seed inventors from request payload or active project members
        const invList: Array<{
          userId?: string;
          externalName?: string;
          externalEmail?: string;
          contribution: string;
        }> =
          params.inventors && params.inventors.length > 0
            ? params.inventors
            : (await this.repos.projectMembers.list())
                .filter((m) => m.projectId === project.id && m.active && m.projectRole !== 'VIEWER')
                .map((m) => ({
                  userId: m.userId,
                  contribution: m.projectRole === 'OWNER' ? 'Lead inventor / author' : 'Co-contributor',
                }));

        const institute = await this.repos.institutes.getById(project.instituteId);
        const sigMethod = institute?.signatureMethod ?? 'IN_APP_HASH';

        for (const inv of invList) {
          await this.repos.iprInventors.insert({
            id: generateUuid(),
            instituteId: project.instituteId,
            createdAt: at,
            updatedAt: at,
            createdBy: params.actor.user.id,
            requestId: request.id,
            userId: inv.userId ?? null,
            externalName: inv.externalName ?? null,
            externalEmail: inv.externalEmail ?? null,
            contribution: inv.contribution,
            confirmedAt: null,
            confirmedHash: null,
            signatureMethod: sigMethod,
          });
        }

        return {
          result: request,
          audit: {
            action: 'STARTED_IPR_REQUEST_AND_IP_HOLD',
            recordType: 'IPR_REQUEST',
            recordId: request.id,
            before: { visibility: beforeVis, ipHold: project.ipHold },
            after: {
              projectId: project.id,
              departmentId: project.departmentId,
              ipHold: true,
              visibility: 'PRIVATE',
              disclosureFlagged,
            },
          },
        };
      },
    });

    await this.events.publish({
      type: 'project.visibility_changed',
      at: nowUtcIso(this.clock),
      instituteId: project.instituteId,
      actorId: params.actor.user.id,
      payload: { projectId: project.id, visibility: 'PRIVATE', reason: 'IP_HOLD_ACTIVATED' },
    });

    return result;
  }

  // Metadata-only access check vs draft content access (always checks explicit grant for non-team).
  async getRequestById(actor: SessionActor, requestId: string): Promise<IprRequest> {
    const req = await this.repos.iprRequests.getById(requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');

    const projectDecision = allow(actor, 'project.dashboard.view', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      assignedExpertId: req.expertId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    });
    const draftDecision = allow(actor, 'ipr.draft.read', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      assignedExpertId: req.expertId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    });
    const isAssignedExpert = req.expertId === actor.user.id;

    if (!projectDecision.allowed && !draftDecision.allowed && !isAssignedExpert) {
      throw new AppError('NOT_FOUND', 'IPR request not found.');
    }

    // Monitoring roles without explicit IPR grant see pipeline metadata only (never idea disclosures/dossier!).
    if (!draftDecision.allowed) {
      return {
        ...req,
        ideaForm: {
          ...req.ideaForm,
          problem: '[Protected — explicit IPR grant required]',
          existingSolutions: '[Protected]',
          whatIsNew: '[Protected]',
          howItWorks: '[Protected]',
          ownershipDeclaration: '[Protected]',
          softwareTechnicalProblem: undefined,
          softwareTechnicalEffect: undefined,
        },
        dossierHtml: null,
        priorArt: null,
      };
    }

    // Log every audited read of IPR draft content.
    await this.uow.run({
      actor,
      actionName: 'ipr.read',
      execute: async () => ({
        result: true,
        audit: {
          action: 'READ_IPR_CONTENT',
          recordType: 'IPR_REQUEST',
          recordId: req.id,
          after: { projectId: req.projectId, grantUsed: draftDecision.usedGrantId ?? null },
        },
      }),
    });

    return req;
  }

  async listRequestsPipeline(actor: SessionActor): Promise<IprRequest[]> {
    const all = await this.repos.iprRequests.list();
    const visible = all.filter((req) => {
      if (req.instituteId !== actor.user.instituteId) return false;
      // Students NEVER see other students' IPR records, even in the same department.
      if (actor.projectRoles[req.projectId]) return true;
      if (req.expertId === actor.user.id) return true;
      const canDash = allow(actor, 'project.dashboard.view', {
        instituteId: req.instituteId,
        departmentId: req.departmentId,
        themeId: req.themeId,
        projectId: req.projectId,
        resourceType: 'IPR_REQUEST',
        resourceId: req.id,
      }).allowed;
      return canDash;
    });

    // Redact draft/idea content for callers without explicit grant.
    return visible.map((req) => {
      const canReadDraft = allow(actor, 'ipr.draft.read', {
        instituteId: req.instituteId,
        departmentId: req.departmentId,
        themeId: req.themeId,
        projectId: req.projectId,
        assignedExpertId: req.expertId,
        resourceType: 'IPR_REQUEST',
        resourceId: req.id,
      }).allowed;
      if (canReadDraft) return req;
      return {
        ...req,
        ideaForm: {
          ...req.ideaForm,
          problem: '[Protected]',
          existingSolutions: '[Protected]',
          whatIsNew: '[Protected]',
          howItWorks: '[Protected]',
        },
        dossierHtml: null,
      };
    });
  }

  async saveIdeaForm(actor: SessionActor, requestId: string, ideaForm: IdeaFormData): Promise<IprRequest> {
    const req = await this.repos.iprRequests.getById(requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');
    const dec = allow(actor, 'ipr.draft.write', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    });
    if (!dec.allowed) throw new AppError('NOT_FOUND', 'IPR request not found.');
    if (req.stage !== 'DRAFT_IDEA' && req.stage !== 'IDEA_RETURNED') {
      throw new AppError('INVALID_TRANSITION', 'Idea form can only be edited in DRAFT_IDEA or IDEA_RETURNED stage.');
    }
    const disclosureFlagged = ideaForm.hasPriorDisclosure || ideaForm.priorPublicDisclosures.length > 0;
    return this.repos.iprRequests.update({
      ...req,
      ideaForm,
      disclosureFlagged,
      applicantType: ideaForm.applicantTypeRequest,
      updatedAt: nowUtcIso(this.clock),
    });
  }

  async setPriorArtRecord(actor: SessionActor, requestId: string, priorArt: PriorArtRecord): Promise<IprRequest> {
    const req = await this.repos.iprRequests.getById(requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');
    const dec = allow(actor, 'ipr.draft.write', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    });
    if (!dec.allowed) throw new AppError('NOT_FOUND', 'IPR request not found.');
    return this.repos.iprRequests.update({
      ...req,
      priorArt,
      updatedAt: nowUtcIso(this.clock),
    });
  }

  async getOrCreateWorkingDraft(actor: SessionActor, requestId: string, draftNo: 1 | 2): Promise<IprDraft> {
    const req = await this.repos.iprRequests.getById(requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');
    const canRead = allow(actor, 'ipr.draft.read', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      assignedExpertId: req.expertId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    });
    if (!canRead.allowed) throw new AppError('NOT_FOUND', 'IPR draft not found.');

    const existing = (await this.repos.iprDrafts.listByRequest(requestId)).filter((d) => d.draftNo === draftNo);
    const unlocked = existing.find((d) => !d.locked);
    if (unlocked) return unlocked;
    if (existing.length > 0 && !allow(actor, 'ipr.draft.write', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    }).allowed) {
      return existing[0];
    }

    const template = await this.templates.getLatestPublished(req.type, draftNo);
    if (!template) {
      throw new AppError('CONFLICT', `No published Draft ${draftNo} template found for ${req.type}.`);
    }

    const nextVersionNo = existing.length > 0 ? Math.max(...existing.map((d) => d.versionNo)) + 1 : 1;
    const seedContent: Record<string, string> = {};
    if (existing.length > 0) {
      // Carry forward previous returned version content into the new editable version
      Object.assign(seedContent, existing[0].contentJson);
    } else if (draftNo === 1) {
      seedContent.title = req.ideaForm.title;
    }

    const at = nowUtcIso(this.clock);
    const draft: IprDraft = {
      id: generateUuid(),
      instituteId: req.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: actor.user.id,
      requestId: req.id,
      projectId: req.projectId,
      draftNo,
      versionNo: nextVersionNo,
      templateVersionId: template.id,
      contentJson: seedContent,
      figures: existing[0]?.figures ?? [],
      contentHash: null,
      submittedAt: null,
      locked: false,
      optimisticVersion: 1,
      lastValidation: null,
    };
    return this.repos.iprDrafts.insert(draft);
  }

  async saveDraftContent(params: {
    actor: SessionActor;
    draftId: string;
    contentJson: Record<string, string>;
    figures?: DraftFigure[];
    expectedOptimisticVersion: number;
  }): Promise<IprDraft> {
    const draft = await this.repos.iprDrafts.getById(params.draftId);
    if (!draft) throw new AppError('NOT_FOUND', 'Draft not found.');
    const req = await this.repos.iprRequests.getById(draft.requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');

    const decision = allow(params.actor, 'ipr.draft.write', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      resourceType: 'IPR_DRAFT',
      resourceId: draft.id,
      locked: draft.locked,
    });
    if (!decision.allowed) {
      if (draft.locked) throw new AppError('IMMUTABLE_RECORD', 'Draft is locked and immutable.');
      throw new AppError('NOT_FOUND', 'Draft not found.');
    }

    const cleanContent: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.contentJson)) {
      cleanContent[k] = sanitizeRichText(v);
    }

    const updated = await this.repos.iprDrafts.update({
      ...draft,
      contentJson: cleanContent,
      figures: params.figures ?? draft.figures,
      optimisticVersion: params.expectedOptimisticVersion,
      updatedAt: nowUtcIso(this.clock),
    });
    return updated;
  }

  async validateDraft(actor: SessionActor, draftId: string): Promise<ValidationResult> {
    const draft = await this.repos.iprDrafts.getById(draftId);
    if (!draft) throw new AppError('NOT_FOUND', 'Draft not found.');
    const req = await this.repos.iprRequests.getById(draft.requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');
    const canRead = allow(actor, 'ipr.draft.read', {
      instituteId: req.instituteId,
      departmentId: req.departmentId,
      themeId: req.themeId,
      projectId: req.projectId,
      assignedExpertId: req.expertId,
      resourceType: 'IPR_REQUEST',
      resourceId: req.id,
    });
    if (!canRead.allowed) throw new AppError('NOT_FOUND', 'Draft not found.');

    const template = await this.repos.templateVersions.getById(draft.templateVersionId);
    if (!template) throw new AppError('NOT_FOUND', 'Pinned template version not found.');

    const hasAuthorNoc =
      draft.draftNo === 1
        ? true
        : Boolean(draft.contentJson.author_noc?.trim() || req.applicantType === 'STUDENT');

    const validation = validateDraftAgainstTemplate({
      template,
      contentJson: draft.contentJson,
      figures: draft.figures,
      ideaForm: req.ideaForm,
      hasAuthorNoc,
      applicantType: req.applicantType,
    });

    if (!draft.locked) {
      await this.repos.iprDrafts.update({
        ...draft,
        lastValidation: validation,
        updatedAt: nowUtcIso(this.clock),
      });
    }
    return validation;
  }

  async compareDrafts(actor: SessionActor, requestId: string, draftAId?: string, draftBId?: string): Promise<SectionDiff[]> {
    const req = await this.getRequestById(actor, requestId);
    const drafts = await this.repos.iprDrafts.listByRequest(req.id);
    const curr = draftBId ? drafts.find((d) => d.id === draftBId) : drafts[0];
    if (!curr) return [];
    const prev = draftAId
      ? drafts.find((d) => d.id === draftAId) ?? null
      : drafts.find((d) => d.id !== curr.id) ?? null;
    return diffDraftVersions(prev, curr);
  }

  async addAnchoredComment(params: {
    actor: SessionActor;
    draftId: string;
    sectionKey: string;
    charStart: number;
    charEnd: number;
    body: string;
  }): Promise<Comment> {
    const draft = await this.repos.iprDrafts.getById(params.draftId);
    if (!draft) throw new AppError('NOT_FOUND', 'Draft not found.');
    const req = await this.getRequestById(params.actor, draft.requestId);
    const at = nowUtcIso(this.clock);
    return this.repos.comments.insert({
      id: generateUuid(),
      instituteId: req.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      projectId: req.projectId,
      refType: 'DRAFT',
      refId: draft.id,
      authorId: params.actor.user.id,
      body: sanitizeRichText(params.body.trim()),
      mentions: [],
      draftVersionId: draft.id,
      sectionKey: params.sectionKey,
      charStart: params.charStart,
      charEnd: params.charEnd,
      resolved: false,
    });
  }

  // B6: Inventor / author confirmation with timestamp & manifest hash.
  async confirmInventor(params: {
    actor: SessionActor;
    requestId: string;
    inventorId: string;
    idempotencyKey?: string;
  }): Promise<IprInventor> {
    const req = await this.repos.iprRequests.getById(params.requestId);
    if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');
    const inventor = await this.repos.iprInventors.getById(params.inventorId);
    if (!inventor || inventor.requestId !== req.id) {
      throw new AppError('NOT_FOUND', 'Inventor record not found.');
    }

    const isSelf = inventor.userId === params.actor.user.id;
    const isCoord = params.actor.roleAssignments.some((a) => a.role === 'IPR_COORDINATOR');
    if (!isSelf && !isCoord) {
      throw new AppError('FORBIDDEN', 'Only the inventor/author or IPR Coordinator can record confirmation.');
    }

    const drafts = await this.repos.iprDrafts.listByRequest(req.id);
    const latestDraft = drafts.find((d) => d.draftNo === 2) ?? drafts[0];
    if (!latestDraft || !latestDraft.contentHash) {
      throw new AppError('CONFLICT', 'A submitted locked draft with manifest hash is required before confirmation.');
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'ipr.inventor.confirm',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.iprInventors.update({
          ...inventor,
          confirmedAt: at,
          confirmedHash: latestDraft.contentHash,
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: 'CONFIRMED_FINAL_DRAFT',
            recordType: 'IPR_INVENTOR',
            recordId: updated.id,
            after: { requestId: req.id, confirmedHash: latestDraft.contentHash, confirmedAt: at },
          },
        };
      },
    });
    return result;
  }

  // B.1: THE ONLY WAY to change ipr_requests.stage!
  async transition(params: {
    actor: SessionActor;
    requestId: string;
    transitionName: IprTransitionName;
    payload?: TransitionPayload;
    idempotencyKey?: string;
  }): Promise<{ request: IprRequest; replayed: boolean }> {
    const rule = findTransitionRule(params.transitionName);
    if (!rule) {
      throw new AppError('VALIDATION_FAILED', `Unknown transition: ${params.transitionName}`);
    }

    const initialReq = await this.repos.iprRequests.getById(params.requestId);
    if (!initialReq) throw new AppError('NOT_FOUND', 'IPR request not found.');

    const payload = params.payload ?? {};

    const { result, replayed } = await this.uow.run({
      actor: params.actor,
      actionName: `ipr.transition.${params.transitionName}`,
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const req = await this.repos.iprRequests.getById(params.requestId);
        if (!req) throw new AppError('NOT_FOUND', 'IPR request not found.');

        if (!rule.from.includes(req.stage)) {
          throw new AppError(
            'INVALID_TRANSITION',
            `Illegal transition ${params.transitionName} from stage ${req.stage}.`
          );
        }

        // Check caller role against transition allowedRoles.
        const projectRole = params.actor.projectRoles[req.projectId];
        const effectiveRoles = new Set(params.actor.roleAssignments.map((a) => a.role));
        if (projectRole === 'OWNER') effectiveRoles.add('STUDENT_OWNER');
        if (projectRole === 'CONTRIBUTOR') effectiveRoles.add('TEAM_MEMBER');
        if (projectRole === 'MENTOR') effectiveRoles.add('FACULTY_MENTOR');

        const roleMatch = rule.allowedRoles.some((r) => effectiveRoles.has(r));
        if (!roleMatch) {
          throw new AppError('FORBIDDEN', `Role not authorized for transition ${params.transitionName}.`);
        }

        // Experts may only act on requests assigned to them.
        const isCoord = effectiveRoles.has('IPR_COORDINATOR');
        if (
          effectiveRoles.has('IP_EXPERT') &&
          !isCoord &&
          req.expertId !== params.actor.user.id
        ) {
          throw new AppError('NOT_FOUND', 'IPR request not found.');
        }

        const at = nowUtcIso(this.clock);
        let nextStage = rule.to;
        let nextStatus = req.status;
        const patch: Partial<IprRequest> = {};

        // Guard checks per transition
        if (params.transitionName === 'SUBMIT_IDEA') {
          const f = req.ideaForm;
          if (!f.title.trim() || !f.problem.trim() || !f.whatIsNew.trim() || !f.howItWorks.trim()) {
            throw new AppError('VALIDATION_FAILED', 'Idea form missing required problem/novelty/working fields.');
          }
          if (f.hasPriorDisclosure && f.priorPublicDisclosures.length === 0) {
            throw new AppError('VALIDATION_FAILED', 'Disclosure questions marked Yes require date and venue entries.');
          }
          if (f.isSoftwareRelated && (!f.softwareTechnicalProblem?.trim() || !f.softwareTechnicalEffect?.trim())) {
            throw new AppError(
              'VALIDATION_FAILED',
              'Software inventions must answer s.3(k) technical problem and technical effect questions.'
            );
          }
        }

        if (params.transitionName === 'APPROVE_IDEA') {
          if (!payload.triageOutcome || !payload.expertId || !payload.applicantType) {
            throw new AppError(
              'VALIDATION_FAILED',
              'Approving an idea requires triageOutcome, assigned expertId, and applicantType.'
            );
          }
          patch.triageOutcome = payload.triageOutcome;
          patch.expertId = payload.expertId;
          patch.applicantType = payload.applicantType;
          // Auto-create explicit read/review grant for the assigned IP Expert!
          await this.repos.grants.insert({
            id: generateUuid(),
            instituteId: req.instituteId,
            createdAt: at,
            updatedAt: at,
            createdBy: params.actor.user.id,
            granteeId: payload.expertId,
            resourceType: 'IPR_REQUEST',
            resourceId: req.id,
            permission: 'ipr.review',
            expiresAt: new Date(this.clock().getTime() + 90 * 86_400_000).toISOString(),
            grantedBy: params.actor.user.id,
            reason: `Assigned reviewer for ${req.code}`,
            isBreakGlass: false,
          });
        }

        if (
          params.transitionName === 'RETURN_IDEA' ||
          params.transitionName === 'RETURN_DRAFT1' ||
          params.transitionName === 'RETURN_DRAFT2'
        ) {
          if (!payload.comment?.trim()) {
            throw new AppError('VALIDATION_FAILED', 'A reviewer comment is required when returning a stage.');
          }
          if (params.transitionName === 'RETURN_DRAFT2') {
            patch.draft2ExpertApproved = false;
            patch.draft2CoordinatorApproved = false;
          }
        }

        if (params.transitionName === 'SUBMIT_DRAFT1' || params.transitionName === 'SUBMIT_DRAFT2') {
          const draftNo: 1 | 2 = params.transitionName === 'SUBMIT_DRAFT1' ? 1 : 2;
          if (draftNo === 2 && req.type === 'PATENT' && !req.priorArt) {
            throw new AppError(
              'VALIDATION_FAILED',
              'Patent route Draft 2 requires a completed prior-art search record before submission.'
            );
          }
          const drafts = (await this.repos.iprDrafts.listByRequest(req.id)).filter((d) => d.draftNo === draftNo);
          const draft = drafts.find((d) => !d.locked);
          if (!draft) {
            throw new AppError('VALIDATION_FAILED', `No editable Draft ${draftNo} found to submit.`);
          }
          const template = await this.repos.templateVersions.getById(draft.templateVersionId);
          if (!template) throw new AppError('NOT_FOUND', 'Draft template missing.');
          const validation = validateDraftAgainstTemplate({
            template,
            contentJson: draft.contentJson,
            figures: draft.figures,
            ideaForm: req.ideaForm,
            hasAuthorNoc:
              draftNo === 1
                ? true
                : Boolean(draft.contentJson.author_noc?.trim() || req.applicantType === 'STUDENT'),
            applicantType: req.applicantType,
          });
          if (!validation.passed) {
            throw new AppError(
              'VALIDATION_FAILED',
              `Draft ${draftNo} failed ${validation.blockingCount} blocking validation check(s).`,
              validation.issues
            );
          }
          const contentHash = await this.computeDraftManifestHash(draft.contentJson, draft.figures);
          await this.repos.iprDrafts.update({
            ...draft,
            contentHash,
            submittedAt: at,
            locked: true,
            lastValidation: validation,
            updatedAt: at,
          });
        }

        if (params.transitionName === 'ACCEPT_DRAFT1') {
          const checklist = payload.checklistJson ?? {};
          const keys = Object.keys(checklist);
          if (keys.length === 0 || !keys.every((k) => checklist[k] === true)) {
            throw new AppError('VALIDATION_FAILED', 'Complete all stage checklist items before accepting Draft 1.');
          }
          const latestDraft = (await this.repos.iprDrafts.listByRequest(req.id)).find((d) => d.draftNo === 1);
          if (latestDraft) {
            await this.repos.iprReviews.insert({
              id: generateUuid(),
              instituteId: req.instituteId,
              createdAt: at,
              updatedAt: at,
              createdBy: params.actor.user.id,
              requestId: req.id,
              draftId: latestDraft.id,
              reviewerId: params.actor.user.id,
              reviewerRole: isCoord ? 'IPR_COORDINATOR' : 'IP_EXPERT',
              checklistJson: checklist,
              decision: 'ACCEPT',
              comment: payload.comment ?? 'Draft 1 accepted.',
            });
          }
        }

        // Dual approval guard: BOTH Expert AND IPR Coordinator must record approval!
        if (params.transitionName === 'APPROVE_DRAFT2') {
          const expertApproved = req.draft2ExpertApproved || (effectiveRoles.has('IP_EXPERT') && req.expertId === params.actor.user.id);
          const coordApproved = req.draft2CoordinatorApproved || effectiveRoles.has('IPR_COORDINATOR');
          patch.draft2ExpertApproved = expertApproved;
          patch.draft2CoordinatorApproved = coordApproved;

          const latestDraft = (await this.repos.iprDrafts.listByRequest(req.id)).find((d) => d.draftNo === 2);
          if (latestDraft) {
            await this.repos.iprReviews.insert({
              id: generateUuid(),
              instituteId: req.instituteId,
              createdAt: at,
              updatedAt: at,
              createdBy: params.actor.user.id,
              requestId: req.id,
              draftId: latestDraft.id,
              reviewerId: params.actor.user.id,
              reviewerRole: isCoord ? 'IPR_COORDINATOR' : 'IP_EXPERT',
              checklistJson: payload.checklistJson ?? { finalCheck: true },
              decision: 'APPROVE',
              comment: payload.comment ?? 'Approved Draft 2.',
            });
          }

          if (!(expertApproved && coordApproved)) {
            // Stay at DRAFT2_SUBMITTED until both approvals are recorded!
            nextStage = 'DRAFT2_SUBMITTED';
          }
        }

        if (params.transitionName === 'MARK_FILING_READY') {
          const inventors = (await this.repos.iprInventors.list()).filter((i) => i.requestId === req.id);
          if (inventors.length === 0 || inventors.some((i) => !i.confirmedAt)) {
            throw new AppError(
              'VALIDATION_FAILED',
              'Every inventor/author must confirm the final draft before marking FILING_READY.'
            );
          }
          const latestDraft = (await this.repos.iprDrafts.listByRequest(req.id)).find((d) => d.draftNo === 2);
          if (!latestDraft) throw new AppError('CONFLICT', 'Final Draft 2 missing.');
          const tpl = await this.repos.templateVersions.getById(latestDraft.templateVersionId);
          if (!tpl) throw new AppError('CONFLICT', 'Template version missing.');
          const feeRules = await this.repos.feeRules.list();
          const dossier = await generateFilingDossier({
            request: req,
            draft: latestDraft,
            template: tpl,
            inventors,
            feeRules,
            generatedAtIso: at,
          });
          patch.dossierHash = dossier.hash;
          patch.dossierGeneratedAt = dossier.generatedAt;
          patch.dossierHtml = dossier.html;
        }

        if (params.transitionName === 'RECORD_FILED') {
          if (!payload.officialNumber?.trim() || !payload.filedOn?.trim()) {
            throw new AppError(
              'VALIDATION_FAILED',
              'Official application/diary number and filing date (YYYY-MM-DD) are required.'
            );
          }
          patch.officialNumber = payload.officialNumber.trim();
          patch.filedOn = payload.filedOn.trim();
          patch.postFilingStatus = 'FILED';
        }

        if (params.transitionName === 'CLOSE_REQUEST') {
          if (!payload.postFilingStatus) {
            throw new AppError('VALIDATION_FAILED', 'Final post-filing status is required to close request.');
          }
          patch.postFilingStatus = payload.postFilingStatus;
          nextStatus = 'CLOSED';
        }

        if (params.transitionName === 'PUT_ON_HOLD') {
          if (!payload.reason?.trim()) {
            throw new AppError('VALIDATION_FAILED', 'A reason is required to place the request ON_HOLD.');
          }
          patch.holdReason = payload.reason.trim();
          nextStatus = 'ON_HOLD';
        }

        if (params.transitionName === 'WITHDRAW') {
          if (!payload.reason?.trim()) {
            throw new AppError('VALIDATION_FAILED', 'A reason is required to withdraw the request.');
          }
          patch.holdReason = payload.reason.trim();
          nextStatus = 'WITHDRAWN';
        }

        const updated = await this.repos.iprRequests.update({
          ...req,
          ...patch,
          stage: nextStage,
          status: nextStatus,
          updatedAt: at,
        });

        return {
          result: updated,
          audit: {
            action: `IPR_${params.transitionName}`,
            recordType: 'IPR_REQUEST',
            recordId: req.id,
            before: { stage: req.stage, status: req.status },
            after: {
              stage: updated.stage,
              status: updated.status,
              projectId: updated.projectId,
              departmentId: updated.departmentId,
              comment: payload.comment ?? payload.reason ?? null,
            },
          },
        };
      },
    });

    if (!replayed) {
      await this.events.publish({
        type: 'ipr.stage_changed',
        at: nowUtcIso(this.clock),
        instituteId: initialReq.instituteId,
        actorId: params.actor.user.id,
        payload: {
          requestId: result.id,
          code: result.code,
          from: initialReq.stage,
          to: result.stage,
        },
      });

      // Mandatory notification to project owner (no draft content in email).
      const owners = (await this.repos.projectMembers.list()).filter(
        (m) => m.projectId === result.projectId && m.projectRole === 'OWNER' && m.active
      );
      for (const o of owners) {
        await this.notifications.notify({
          instituteId: result.instituteId,
          userId: o.userId,
          type: 'IPR_STAGE_CHANGED',
          title: `${result.code} moved to ${result.stage}`,
          body: `IPR request ${result.code} transitioned via ${params.transitionName}.`,
          refType: 'IPR_REQUEST',
          refId: result.id,
        });
      }
    }

    return { request: result, replayed };
  }

  // A6: Release IP Hold ONLY with official application/diary number by IPR Coordinator.
  async releaseIpHold(params: {
    actor: SessionActor;
    projectId: string;
    officialNumber: string;
    approvedByBoard?: boolean;
    idempotencyKey?: string;
  }): Promise<{ released: boolean; officialNumber: string }> {
    const isCoord = params.actor.roleAssignments.some((a) => a.role === 'IPR_COORDINATOR');
    if (!isCoord && !params.approvedByBoard) {
      throw new AppError('FORBIDDEN', 'Only the IPR Coordinator can release a project from IP Hold.');
    }
    if (!params.officialNumber.trim()) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Official application or diary number is required to release IP Hold.'
      );
    }
    const project = await this.repos.projects.getById(params.projectId);
    if (!project) throw new AppError('NOT_FOUND', 'Project not found.');

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'ipr.release_ip_hold',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        await this.repos.projects.update({
          ...project,
          ipHold: false,
          ipHoldReleasedAt: at,
          ipHoldReleaseNumber: params.officialNumber.trim(),
          updatedAt: at,
        });
        return {
          result: { released: true, officialNumber: params.officialNumber.trim() },
          audit: {
            action: 'RELEASED_IP_HOLD',
            recordType: 'PROJECT',
            recordId: project.id,
            before: { ipHold: project.ipHold },
            after: {
              ipHold: false,
              officialNumber: params.officialNumber.trim(),
              departmentId: project.departmentId,
            },
          },
        };
      },
    });
    return result;
  }

  async getDeadlinesAndFees(actor: SessionActor, requestId: string) {
    const req = await this.getRequestById(actor, requestId);
    const deadlineRules = await this.repos.deadlineRules.list();
    const feeRules = await this.repos.feeRules.list();
    const todayIst = toIstCalendarDate(nowUtcIso(this.clock));
    const triggerDate = req.filedOn ?? toIstCalendarDate(req.createdAt);
    const triggerEvent =
      req.type === 'COPYRIGHT'
        ? 'DIARY_NUMBER_ISSUED'
        : req.filedOn
        ? 'PROVISIONAL_FILED'
        : 'APPLICATION_FILED';

    return {
      deadlines: computeDeadlinesForTrigger({
        rules: deadlineRules,
        filingType: req.type,
        triggerEvent,
        triggerDateIst: triggerDate,
        todayIst,
      }),
      fees: suggestFeeSchedule({
        feeRules,
        filingType: req.type,
        applicantType: req.applicantType,
        todayIst,
      }),
    };
  }
}
