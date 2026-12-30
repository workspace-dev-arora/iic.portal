// Module C: Admin, Monitoring, Approvals, Evidence Packs, Rubric Config,
// Break-Glass Grants, CSV User Import, and DPDP Consents/Erasure (C1–C10).

import { generateUuid, sha256String } from '../../crypto';
import { AppError } from '../../errors';
import { NotificationService } from '../../foundation/notificationService';
import { allow, computeScopeCacheKey, filterByScope } from '../../policy/policy';
import { RepositoryBundle } from '../../repositories/interfaces';
import { UnitOfWork } from '../../tx/unitOfWork';
import { addCalendarOffset, nowUtcIso, toIstCalendarDate } from '../../time';
import {
  Approval,
  ConsentPurpose,
  ConsentRecord,
  DataPrincipalRequest,
  ErasureRequestType,
  EvidenceExport,
  Grant,
  IicCategory,
  IprStage,
  Role,
  RoleAssignment,
  RubricConfig,
  ScopeType,
  SessionActor,
  User,
} from '../../types';
import { ProjectService } from '../moduleA/projectService';
import { IprService } from '../moduleB/iprService';

interface CachedDashboard {
  expiresAt: number;
  data: ScopedDashboardData;
}

export interface ScopedDashboardData {
  scopeKey: string;
  cachedAt: string;
  visibleProjectsCount: number;
  hiddenProjectsTotalOnly: number;
  byDepartment: Record<string, number>;
  byTheme: Record<string, number>;
  byStatus: Record<string, number>;
  byAcademicYear: Record<string, number>;
  newPerMonth: Record<string, number>;
  mentorLoad: Array<{ mentorId: string; mentorName: string; projectCount: number }>;
  stalledProjects: Array<{ id: string; code: string; title: string; departmentId: string; lastActivityAt: string }>;
  iprPipelineByStage: Record<string, number>;
  iprTotalInScope: number;
  iprHiddenTotalOnly: number;
}

export interface CsvImportPreviewRow {
  rowNo: number;
  email: string;
  name: string;
  departmentCode: string;
  dobBand: 'UNDER_18' | '18_PLUS';
  valid: boolean;
  error?: string;
}

export class AdminService {
  private readonly dashboardCache = new Map<string, CachedDashboard>();
  private readonly CACHE_TTL_MS = 60_000; // 60 seconds per scope set, never shared across scopes.

  constructor(
    private readonly repos: RepositoryBundle,
    private readonly projects: ProjectService,
    private readonly ipr: IprService,
    private readonly notifications: NotificationService,
    private readonly uow: UnitOfWork,
    private readonly clock: () => Date = () => new Date()
  ) {}

  invalidateDashboardCache(): void {
    this.dashboardCache.clear();
  }

  // C1 & C2: Scoped dashboards with 60s per-scope cache and totals-only for hidden rows.
  async getScopedDashboard(actor: SessionActor): Promise<ScopedDashboardData> {
    const canView = allow(actor, 'project.dashboard.view', {
      instituteId: actor.user.instituteId,
      resourceType: 'REPORT',
    });
    // Even if a role has only scoped/own dashboard rights, check project access cleanly.
    const cacheKey = computeScopeCacheKey(actor, nowUtcIso(this.clock));
    const cached = this.dashboardCache.get(cacheKey);
    if (cached && cached.expiresAt > this.clock().getTime()) {
      return cached.data;
    }

    const allProjects = (await this.repos.projects.list()).filter(
      (p) => p.instituteId === actor.user.instituteId && !p.deletedAt
    );
    const visibleProjects = filterByScope(actor, 'project.dashboard.view', allProjects, (p) => ({
      instituteId: p.instituteId,
      departmentId: p.departmentId,
      themeId: p.themeId,
      projectId: p.id,
      resourceType: 'PROJECT',
      resourceId: p.id,
    }));

    const byDepartment: Record<string, number> = {};
    const byTheme: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    const byAcademicYear: Record<string, number> = {};
    const newPerMonth: Record<string, number> = {};
    const stalledProjects: ScopedDashboardData['stalledProjects'] = [];

    for (const p of visibleProjects) {
      byDepartment[p.departmentId] = (byDepartment[p.departmentId] ?? 0) + 1;
      byTheme[p.themeId] = (byTheme[p.themeId] ?? 0) + 1;
      byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
      byAcademicYear[p.academicYear] = (byAcademicYear[p.academicYear] ?? 0) + 1;
      const month = p.createdAt.slice(0, 7);
      newPerMonth[month] = (newPerMonth[month] ?? 0) + 1;
      if (p.stalled) {
        stalledProjects.push({
          id: p.id,
          code: p.code,
          title: p.title,
          departmentId: p.departmentId,
          lastActivityAt: p.lastActivityAt,
        });
      }
    }

    const visibleIds = new Set(visibleProjects.map((p) => p.id));
    const members = await this.repos.projectMembers.list();
    const users = await this.repos.users.list();
    const userMap = new Map(users.map((u) => [u.id, u]));
    const mentorCounts = new Map<string, number>();
    for (const m of members) {
      if (m.active && m.projectRole === 'MENTOR' && visibleIds.has(m.projectId)) {
        mentorCounts.set(m.userId, (mentorCounts.get(m.userId) ?? 0) + 1);
      }
    }
    const mentorLoad = Array.from(mentorCounts.entries()).map(([mentorId, projectCount]) => ({
      mentorId,
      mentorName: userMap.get(mentorId)?.name ?? mentorId,
      projectCount,
    }));

    // C2: IPR pipeline counts (NEVER exposes draft content to roles without a grant)
    const allIpr = (await this.repos.iprRequests.list()).filter(
      (r) => r.instituteId === actor.user.instituteId
    );
    const visibleIpr = await this.ipr.listRequestsPipeline(actor);
    const iprPipelineByStage: Record<string, number> = {};
    for (const r of visibleIpr) {
      iprPipelineByStage[r.stage as IprStage] = (iprPipelineByStage[r.stage] ?? 0) + 1;
    }

    const data: ScopedDashboardData = {
      scopeKey: cacheKey,
      cachedAt: nowUtcIso(this.clock),
      visibleProjectsCount: visibleProjects.length,
      hiddenProjectsTotalOnly: Math.max(0, allProjects.length - visibleProjects.length),
      byDepartment,
      byTheme,
      byStatus,
      byAcademicYear,
      newPerMonth,
      mentorLoad,
      stalledProjects,
      iprPipelineByStage,
      iprTotalInScope: visibleIpr.length,
      iprHiddenTotalOnly: Math.max(0, allIpr.length - visibleIpr.length),
    };

    if (canView.allowed || visibleProjects.length > 0) {
      this.dashboardCache.set(cacheKey, {
        expiresAt: this.clock().getTime() + this.CACHE_TTL_MS,
        data,
      });
    }
    return data;
  }

  // C3: Approval Queue (dispatching back to originating services so guards cannot be bypassed!)
  async listApprovals(actor: SessionActor): Promise<Approval[]> {
    const all = await this.repos.approvals.list();
    return all
      .filter((a) => {
        if (a.instituteId !== actor.user.instituteId) return false;
        const roles = new Set(actor.roleAssignments.map((r) => r.role));
        if (
          roles.has('SUPER_ADMIN') ||
          roles.has('CONVENER') ||
          roles.has('VICE_PRESIDENT') ||
          roles.has('PRESIDENT') ||
          roles.has('IPR_COORDINATOR')
        ) {
          return true;
        }
        if (roles.has('INNOVATION_HEAD')) {
          return allow(actor, 'project.visibility.change', {
            instituteId: a.instituteId,
            departmentId: a.departmentId ?? undefined,
            themeId: a.themeId ?? undefined,
            projectId: a.projectId ?? undefined,
          }).allowed;
        }
        return a.requestedBy === actor.user.id;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async decideApproval(params: {
    actor: SessionActor;
    approvalId: string;
    decision: 'APPROVED' | 'REJECTED';
    comment?: string;
    idempotencyKey?: string;
  }): Promise<Approval> {
    const approval = await this.repos.approvals.getById(params.approvalId);
    if (!approval) throw new AppError('NOT_FOUND', 'Approval request not found.');
    if (approval.status !== 'PENDING') {
      throw new AppError('CONFLICT', `Approval is already ${approval.status}.`);
    }

    // Execute originating module service when APPROVED so NO guard is bypassed!
    if (params.decision === 'APPROVED') {
      if (approval.type === 'SHOWCASE' && approval.projectId) {
        await this.projects.changeVisibility({
          actor: params.actor,
          projectId: approval.projectId,
          targetVisibility: 'PUBLIC_SHOWCASE',
          approvedByBoard: true,
        });
      } else if (approval.type === 'IP_RELEASE' && approval.projectId) {
        const officialNumber = String(approval.payload.officialNumber ?? '');
        await this.ipr.releaseIpHold({
          actor: params.actor,
          projectId: approval.projectId,
          officialNumber,
          approvedByBoard: false, // Still strictly requires IPR_COORDINATOR role!
        });
      } else if (approval.type === 'EXTERNAL_COLLABORATOR') {
        await this.projects.approveExternalMember({
          actor: params.actor,
          memberId: approval.subjectId,
          approved: true,
          comment: params.comment,
        });
      } else if (approval.type === 'SCOPE_REQUEST') {
        const isSuperAdmin = params.actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
        if (!isSuperAdmin) {
          throw new AppError('FORBIDDEN', 'Only Super Admin can approve SCOPE_REQUEST grants.');
        }
        await this.assignRoleScope({
          actor: params.actor,
          userId: String(approval.payload.userId),
          role: approval.payload.role as Role,
          scopeType: approval.payload.scopeType as ScopeType,
          scopeId: String(approval.payload.scopeId),
          startsOn: String(approval.payload.startsOn),
          endsOn: approval.payload.endsOn ? String(approval.payload.endsOn) : null,
          reason: params.comment ?? approval.description,
        });
      }
    } else if (approval.type === 'EXTERNAL_COLLABORATOR') {
      await this.projects.approveExternalMember({
        actor: params.actor,
        memberId: approval.subjectId,
        approved: false,
        comment: params.comment,
      });
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'approval.decide',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.approvals.update({
          ...approval,
          status: params.decision,
          comment: params.comment?.trim() ?? null,
          decidedBy: params.actor.user.id,
          decidedAt: at,
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: `APPROVAL_${params.decision}_${approval.type}`,
            recordType: 'APPROVAL',
            recordId: approval.id,
            before: { status: 'PENDING' },
            after: { status: params.decision, comment: updated.comment, projectId: updated.projectId },
          },
        };
      },
    });
    this.invalidateDashboardCache();
    return result;
  }

  // C4: User & Scope administration
  async assignRoleScope(params: {
    actor: SessionActor;
    userId: string;
    role: Role;
    scopeType: ScopeType;
    scopeId: string;
    startsOn: string;
    endsOn: string | null;
    reason?: string;
  }): Promise<RoleAssignment> {
    const isSuper = params.actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
    if (!isSuper) {
      throw new AppError('FORBIDDEN', 'Only Super Admin can directly assign role scopes.');
    }
    const targetUser = await this.repos.users.getById(params.userId);
    if (!targetUser) throw new AppError('NOT_FOUND', 'Target user not found.');

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'admin.role.assign',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const assignment = await this.repos.roleAssignments.insert({
          id: generateUuid(),
          instituteId: params.actor.user.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          userId: params.userId,
          role: params.role,
          scopeType: params.scopeType,
          scopeId: params.scopeId,
          startsOn: params.startsOn,
          endsOn: params.endsOn,
          grantedBy: params.actor.user.id,
          reason: params.reason,
        });
        return {
          result: assignment,
          audit: {
            action: 'ASSIGNED_ROLE_SCOPE',
            recordType: 'ROLE_ASSIGNMENT',
            recordId: assignment.id,
            after: {
              userId: assignment.userId,
              role: assignment.role,
              scopeType: assignment.scopeType,
              scopeId: assignment.scopeId,
              endsOn: assignment.endsOn,
            },
          },
        };
      },
    });
    this.invalidateDashboardCache();
    return result;
  }

  async requestScopeChange(params: {
    actor: SessionActor;
    userId: string;
    role: Role;
    scopeType: ScopeType;
    scopeId: string;
    startsOn: string;
    endsOn: string;
    reason: string;
  }): Promise<Approval> {
    const canReq = allow(params.actor, 'admin.manage_users_scopes', {
      instituteId: params.actor.user.instituteId,
      resourceType: 'ADMIN',
    });
    if (!canReq.allowed) throw new AppError('FORBIDDEN', 'Not permitted to request role scopes.');
    const at = nowUtcIso(this.clock);
    return this.repos.approvals.insert({
      id: generateUuid(),
      instituteId: params.actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      type: 'SCOPE_REQUEST',
      subjectId: params.userId,
      projectId: params.scopeType === 'PROJECT' ? params.scopeId : null,
      departmentId: params.scopeType === 'DEPARTMENT' ? params.scopeId : null,
      themeId: params.scopeType === 'THEME' ? params.scopeId : null,
      title: `Scope request: ${params.role} (${params.scopeType})`,
      description: params.reason,
      requestedBy: params.actor.user.id,
      approverRole: 'SUPER_ADMIN',
      status: 'PENDING',
      comment: null,
      decidedBy: null,
      decidedAt: null,
      payload: {
        userId: params.userId,
        role: params.role,
        scopeType: params.scopeType,
        scopeId: params.scopeId,
        startsOn: params.startsOn,
        endsOn: params.endsOn,
      },
    });
  }

  async revokeRoleAssignment(actor: SessionActor, assignmentId: string): Promise<void> {
    const isSuper = actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
    if (!isSuper) throw new AppError('FORBIDDEN', 'Only Super Admin can revoke role scopes.');
    const existing = await this.repos.roleAssignments.getById(assignmentId);
    if (!existing) throw new AppError('NOT_FOUND', 'Role assignment not found.');
    const yesterday = addCalendarOffset(toIstCalendarDate(nowUtcIso(this.clock)), -1, 'DAYS');
    await this.uow.run({
      actor,
      actionName: 'admin.role.revoke',
      execute: async () => {
        await this.repos.roleAssignments.update({
          ...existing,
          endsOn: yesterday,
          updatedAt: nowUtcIso(this.clock),
        });
        return {
          result: true,
          audit: {
            action: 'REVOKED_ROLE_SCOPE',
            recordType: 'ROLE_ASSIGNMENT',
            recordId: existing.id,
            before: { endsOn: existing.endsOn },
            after: { endsOn: yesterday, userId: existing.userId, role: existing.role },
          },
        };
      },
    });
    this.invalidateDashboardCache();
  }

  // SUPER_ADMIN break-glass: time-limited explicit grant with written reason + Convener notification!
  async createBreakGlassGrant(params: {
    actor: SessionActor;
    resourceType: Grant['resourceType'];
    resourceId: string;
    permission: Grant['permission'];
    reason: string;
    ttlHours?: number;
  }): Promise<Grant> {
    const isSuper = params.actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
    if (!isSuper) {
      throw new AppError('FORBIDDEN', 'Only Super Admin may create a break-glass grant.');
    }
    if (!params.reason.trim() || params.reason.trim().length < 10) {
      throw new AppError('VALIDATION_FAILED', 'Written reason (at least 10 characters) is required for break-glass access.');
    }
    const ttl = Math.min(Math.max(params.ttlHours ?? 4, 1), 24);
    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'admin.grant.break_glass',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const expiresAt = new Date(this.clock().getTime() + ttl * 3_600_000).toISOString();
        const grant = await this.repos.grants.insert({
          id: generateUuid(),
          instituteId: params.actor.user.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          granteeId: params.actor.user.id,
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          permission: params.permission,
          expiresAt,
          grantedBy: params.actor.user.id,
          reason: params.reason.trim(),
          isBreakGlass: true,
        });
        return {
          result: grant,
          audit: {
            action: 'BREAK_GLASS_GRANT_CREATED',
            recordType: 'GRANT',
            recordId: grant.id,
            after: {
              resourceType: grant.resourceType,
              resourceId: grant.resourceId,
              expiresAt: grant.expiresAt,
              reason: grant.reason,
            },
          },
        };
      },
    });

    // Notify Convener immediately!
    const assignments = await this.repos.roleAssignments.list();
    const conveners = assignments.filter((a) => a.role === 'CONVENER');
    for (const c of conveners) {
      await this.notifications.notify({
        instituteId: params.actor.user.instituteId,
        userId: c.userId,
        type: 'SECURITY_BREAK_GLASS',
        title: 'Break-glass IPR access triggered',
        body: `Super Admin ${params.actor.user.name} created a ${ttl}h break-glass grant on ${params.resourceType} (${params.resourceId}). Reason: ${params.reason.trim()}`,
        refType: 'GRANT',
        refId: result.id,
      });
    }
    return result;
  }

  // C4: CSV user import (preview then apply)
  async previewCsvUserImport(csvText: string): Promise<CsvImportPreviewRow[]> {
    const depts = await this.repos.departments.list();
    const deptCodes = new Set(depts.map((d) => d.code.toUpperCase()));
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().startsWith('email,') ? lines.slice(1) : lines;

    return dataLines.map((line, idx) => {
      const [rawEmail = '', rawName = '', rawDept = '', rawBand = '18_PLUS'] = line
        .split(',')
        .map((s) => s.trim());
      const email = rawEmail.toLowerCase();
      const deptCode = rawDept.toUpperCase();
      const dobBand = rawBand === 'UNDER_18' ? 'UNDER_18' : '18_PLUS';
      let error: string | undefined;
      if (!email.includes('@')) error = 'Invalid email address.';
      else if (!rawName) error = 'Name is required.';
      else if (!deptCodes.has(deptCode)) error = `Unknown department code: ${deptCode}`;
      return {
        rowNo: idx + 1,
        email,
        name: rawName,
        departmentCode: deptCode,
        dobBand,
        valid: !error,
        error,
      };
    });
  }

  async applyCsvUserImport(actor: SessionActor, csvText: string): Promise<{ imported: number; skipped: number }> {
    const isSuper = actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
    if (!isSuper) throw new AppError('FORBIDDEN', 'Only Super Admin can import users.');
    const preview = await this.previewCsvUserImport(csvText);
    const depts = await this.repos.departments.list();
    const deptMap = new Map(depts.map((d) => [d.code.toUpperCase(), d.id]));
    let imported = 0;
    let skipped = 0;

    for (const row of preview) {
      if (!row.valid) {
        skipped += 1;
        continue;
      }
      const existing = await this.repos.users.getByEmail(actor.user.instituteId, row.email);
      if (existing) {
        skipped += 1;
        continue;
      }
      const at = nowUtcIso(this.clock);
      await this.repos.users.insert({
        id: generateUuid(),
        instituteId: actor.user.instituteId,
        createdAt: at,
        updatedAt: at,
        createdBy: actor.user.id,
        email: row.email,
        name: row.name,
        initials: row.name.split(/\s+/).slice(0, 2).map((s) => s[0]?.toUpperCase() ?? '').join(''),
        departmentId: deptMap.get(row.departmentCode) ?? 'dept-cse',
        status: 'ACTIVE',
        dobBand: row.dobBand,
        isExternal: false,
        mfaVerified: false,
        deletedAt: null,
        authSubject: `sso:${row.email}`,
      });
      imported += 1;
    }

    await this.uow.run({
      actor,
      actionName: 'admin.users.import',
      execute: async () => ({
        result: { imported, skipped },
        audit: {
          action: 'IMPORTED_USERS_CSV',
          recordType: 'USER',
          recordId: 'bulk-import',
          after: { imported, skipped },
        },
      }),
    });
    return { imported, skipped };
  }

  // C5: Evidence pack generator (matching PDF HTML + CSV from ONE dataset, 30-day expiry)
  async generateEvidencePack(params: {
    actor: SessionActor;
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'ALL';
    category: IicCategory | 'ALL';
  }): Promise<EvidenceExport> {
    const canExport = allow(params.actor, 'report.export', {
      instituteId: params.actor.user.instituteId,
      resourceType: 'REPORT',
    });
    if (!canExport.allowed) throw new AppError('FORBIDDEN', 'Not permitted to export evidence packs.');

    const rubrics = await this.repos.rubricConfigs.list();
    const activeRubric = rubrics.find((r) => r.active) ?? rubrics[0];
    const dashboard = await this.getScopedDashboard(params.actor);
    const projects = (await this.projects.listProjects(params.actor, { limit: 200 })).items;
    const iprList = await this.ipr.listRequestsPipeline(params.actor);

    const rows = projects.map((p) => ({
      code: p.code,
      title: p.title,
      department: p.departmentId,
      status: p.status,
      ipHold: p.ipHold ? 'YES' : 'NO',
      visibility: p.visibility,
      quarter: params.quarter,
      category: params.category,
    }));

    const header = 'code,title,department,status,ipHold,visibility,quarter,category';
    const csvContent = [
      header,
      ...rows.map((r) => Object.values(r).map((v) => JSON.stringify(v)).join(',')),
    ].join('\n');

    const pdfHtml = `<!doctype html><html><head><meta charset="utf-8"><title>IIC Evidence Pack</title></head><body>
<h1>IIC Launchpad — Evidence Pack (${params.quarter} · ${activeRubric?.cycle ?? '2026-27'})</h1>
<p>Generated by: ${params.actor.user.name} | Category: ${params.category} | Projects: ${rows.length} | IPR Requests: ${iprList.length}</p>
<p>Hidden projects outside caller scope (total only): ${dashboard.hiddenProjectsTotalOnly}</p>
<table><thead><tr><th>Code</th><th>Title</th><th>Dept</th><th>Status</th><th>IP Hold</th></tr></thead>
<tbody>${rows.map((r) => `<tr><td>${r.code}</td><td>${r.title}</td><td>${r.department}</td><td>${r.status}</td><td>${r.ipHold}</td></tr>`).join('')}</tbody></table>
</body></html>`;

    const sha256 = await sha256String(csvContent);
    const at = nowUtcIso(this.clock);
    const expiresAt = new Date(this.clock().getTime() + 30 * 86_400_000).toISOString();

    const record: EvidenceExport = {
      id: generateUuid(),
      instituteId: params.actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      kind: 'EVIDENCE_PACK',
      cycle: activeRubric?.cycle ?? '2026-27',
      quarter: params.quarter,
      category: params.category,
      generatedBy: params.actor.user.id,
      filters: { quarter: params.quarter, category: params.category, scopeKey: dashboard.scopeKey },
      expiresAt,
      rowCount: rows.length,
      pdfHtml,
      csvContent,
      sha256,
    };

    await this.uow.run({
      actor: params.actor,
      actionName: 'export.evidence_pack',
      execute: async () => {
        await this.repos.exports.insert(record);
        return {
          result: record,
          audit: {
            action: 'GENERATED_EVIDENCE_PACK',
            recordType: 'EXPORT',
            recordId: record.id,
            after: { quarter: params.quarter, category: params.category, rowCount: rows.length, sha256 },
          },
        };
      },
    });
    return record;
  }

  // C6: Rubric configuration per IIC cycle
  async saveRubricConfig(actor: SessionActor, config: Omit<RubricConfig, 'id' | 'instituteId' | 'createdAt' | 'updatedAt' | 'createdBy'>): Promise<RubricConfig> {
    const canManage = actor.roleAssignments.some(
      (r) => r.role === 'SUPER_ADMIN' || r.role === 'CONVENER'
    );
    if (!canManage) throw new AppError('FORBIDDEN', 'Only Convener or Super Admin can update rubric config.');
    const at = nowUtcIso(this.clock);
    const created: RubricConfig = {
      ...config,
      id: generateUuid(),
      instituteId: actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: actor.user.id,
    };
    return this.repos.rubricConfigs.insert(created);
  }

  // DPDP Rules 2025: Consents & Data Principal Requests (90-day clock)
  async recordConsent(params: {
    actor: SessionActor;
    userId: string;
    purpose: ConsentPurpose;
    guardianRef?: string | null;
    policyVersion?: string;
  }): Promise<ConsentRecord> {
    if (params.userId !== params.actor.user.id) {
      const isAdmin = params.actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN' || a.role === 'CONVENER');
      if (!isAdmin) throw new AppError('FORBIDDEN', 'Cannot record consent for another user.');
    }
    const at = nowUtcIso(this.clock);
    const rec: ConsentRecord = {
      id: generateUuid(),
      instituteId: params.actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      userId: params.userId,
      purpose: params.purpose,
      guardianRef: params.guardianRef ?? null,
      givenAt: at,
      withdrawnAt: null,
      policyVersion: params.policyVersion ?? '2026-11.v1',
    };
    await this.repos.consents.insert(rec);
    return rec;
  }

  async withdrawConsent(actor: SessionActor, consentId: string): Promise<ConsentRecord> {
    const existing = await this.repos.consents.getById(consentId);
    if (!existing) throw new AppError('NOT_FOUND', 'Consent record not found.');
    if (existing.userId !== actor.user.id) {
      throw new AppError('FORBIDDEN', 'Only the data principal may withdraw their consent.');
    }
    const at = nowUtcIso(this.clock);
    return this.repos.consents.update({
      ...existing,
      withdrawnAt: at,
      updatedAt: at,
    });
  }

  async createDataPrincipalRequest(params: {
    actor: SessionActor;
    type: ErasureRequestType;
    details: string;
  }): Promise<DataPrincipalRequest> {
    const at = nowUtcIso(this.clock);
    const todayIst = toIstCalendarDate(at);
    const dueBy = addCalendarOffset(todayIst, 90, 'DAYS'); // 90-day DPDP clock
    const req: DataPrincipalRequest = {
      id: generateUuid(),
      instituteId: params.actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      userId: params.actor.user.id,
      type: params.type,
      details: params.details.trim(),
      status: 'OPEN',
      dueBy,
      resolvedAt: null,
    };
    await this.repos.dataPrincipalRequests.insert(req);
    return req;
  }

  async executeErasureRequest(actor: SessionActor, requestId: string): Promise<DataPrincipalRequest> {
    const isSuper = actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
    if (!isSuper) throw new AppError('FORBIDDEN', 'Only Super Admin executes DPDP erasure jobs.');
    const req = await this.repos.dataPrincipalRequests.getById(requestId);
    if (!req) throw new AppError('NOT_FOUND', 'Data principal request not found.');
    const at = nowUtcIso(this.clock);
    await this.repos.auditEvents.anonymiseActorForErasure(req.userId);
    await this.repos.users.softDelete(req.userId, at);
    return this.repos.dataPrincipalRequests.update({
      ...req,
      status: 'COMPLETED',
      resolvedAt: at,
      updatedAt: at,
    });
  }
}
