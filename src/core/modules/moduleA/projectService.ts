// Module A: Project Repository & Collaboration Services (A1–A14).
// Single visibility writer enforces IP Hold invariant (ipHold=true => PRIVATE).

import { generateUuid, sha256String } from '../../crypto';
import { AppError } from '../../errors';
import { DomainEventBus } from '../../events';
import { NotificationService } from '../../foundation/notificationService';
import { allow, filterByScope } from '../../policy/policy';
import { GitVisibilityChecker, RepositoryBundle } from '../../repositories/interfaces';
import { isSafeHttpUrl, sanitizeRichText } from '../../sanitize';
import { UnitOfWork } from '../../tx/unitOfWork';
import { nowUtcIso, toIstCalendarDate } from '../../time';
import {
  Approval,
  Comment,
  Milestone,
  PaginatedResult,
  Project,
  ProjectMember,
  ProjectRole,
  ProjectStatus,
  SessionActor,
  ShowcaseSnapshot,
  Visibility,
} from '../../types';

export interface ProjectListFilter {
  query?: string;
  departmentId?: string;
  themeId?: string;
  academicYear?: string;
  status?: ProjectStatus;
  techTag?: string;
  mentorId?: string;
  cursor?: string;
  limit?: number;
}

export class ProjectService {
  constructor(
    private readonly repos: RepositoryBundle,
    private readonly notifications: NotificationService,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventBus,
    private readonly gitChecker: GitVisibilityChecker,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async createProject(params: {
    actor: SessionActor;
    title: string;
    abstract: string;
    domain: string;
    themeId: string;
    sdgTags: string[];
    techTags?: string[];
    departmentId: string;
    academicYear: string;
    status?: ProjectStatus;
    mentorUserId?: string;
    idempotencyKey?: string;
  }): Promise<Project> {
    if (!params.title.trim()) {
      throw new AppError('VALIDATION_FAILED', 'Project title is required.');
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'project.create',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const existing = await this.repos.projects.list();
        const codeNum = String(existing.length + 1).padStart(3, '0');
        const project: Project = {
          id: generateUuid(),
          instituteId: params.actor.user.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          code: `IIC-2026-PRJ-${codeNum}`,
          title: params.title.trim(),
          abstract: sanitizeRichText(params.abstract.trim()),
          domain: params.domain.trim(),
          themeId: params.themeId,
          sdgTags: params.sdgTags,
          techTags: params.techTags ?? [],
          departmentId: params.departmentId,
          academicYear: params.academicYear,
          status: params.status ?? 'IDEA',
          visibility: 'PRIVATE', // Private by default (A5)
          ipHold: false,
          ipHoldReleasedAt: null,
          ipHoldReleaseNumber: null,
          gitUrl: null,
          gitVisibility: 'UNKNOWN',
          archived: false,
          archivedAt: null,
          lastActivityAt: at,
          stalled: false,
          showcaseSnapshot: null,
          deletedAt: null,
        };
        await this.repos.projects.insert(project);

        await this.repos.projectMembers.insert({
          id: generateUuid(),
          instituteId: project.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          projectId: project.id,
          userId: params.actor.user.id,
          projectRole: 'OWNER',
          isExternal: false,
          ownerApproved: true,
          mentorApproved: true,
          active: true,
          removedAt: null,
        });

        // Update caller's in-flight project role map for follow-up reads in same context.
        params.actor.projectRoles[project.id] = 'OWNER';

        if (params.mentorUserId && params.mentorUserId !== params.actor.user.id) {
          const mentor = await this.repos.users.getById(params.mentorUserId);
          if (mentor && !mentor.deletedAt) {
            await this.repos.projectMembers.insert({
              id: generateUuid(),
              instituteId: project.instituteId,
              createdAt: at,
              updatedAt: at,
              createdBy: params.actor.user.id,
              projectId: project.id,
              userId: mentor.id,
              projectRole: 'MENTOR',
              isExternal: mentor.isExternal,
              ownerApproved: true,
              mentorApproved: true,
              active: true,
              removedAt: null,
            });
          }
        }

        return {
          result: project,
          audit: {
            action: 'CREATED_PROJECT',
            recordType: 'PROJECT',
            recordId: project.id,
            after: { code: project.code, departmentId: project.departmentId, visibility: project.visibility },
          },
        };
      },
    });

    if (params.mentorUserId && params.mentorUserId !== params.actor.user.id) {
      await this.notifications.notify({
        instituteId: result.instituteId,
        userId: params.mentorUserId,
        type: 'PROJECT_MEMBER_ADDED',
        title: `Added as mentor on ${result.title}`,
        body: `${params.actor.user.name} added you as faculty mentor on ${result.code}.`,
        refType: 'PROJECT',
        refId: result.id,
        createdBy: params.actor.user.id,
      });
    }

    return result;
  }

  // Returns NOT_FOUND for unauthorized records so hidden projects never leak existence.
  async getProjectById(actor: SessionActor, projectId: string): Promise<Project> {
    const project = await this.repos.projects.getById(projectId);
    if (!project || project.deletedAt) {
      throw new AppError('NOT_FOUND', 'Project not found.');
    }
    const decision = allow(actor, 'project.dashboard.view', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      resourceType: 'PROJECT',
      resourceId: project.id,
    });
    if (!decision.allowed) {
      throw new AppError('NOT_FOUND', 'Project not found.');
    }
    return project;
  }

  async listProjects(
    actor: SessionActor,
    filter: ProjectListFilter = {}
  ): Promise<PaginatedResult<Project>> {
    const raw = filter.query
      ? await this.repos.projects.searchByText(actor.user.instituteId, filter.query)
      : await this.repos.projects.listByDepartmentAndStatus(
          actor.user.instituteId,
          filter.departmentId,
          filter.status
        );

    // Build scope filter FIRST before counting or paginating!
    let scoped = filterByScope(actor, 'project.dashboard.view', raw, (p) => ({
      instituteId: p.instituteId,
      departmentId: p.departmentId,
      themeId: p.themeId,
      projectId: p.id,
      resourceType: 'PROJECT',
      resourceId: p.id,
    }));

    if (filter.departmentId) scoped = scoped.filter((p) => p.departmentId === filter.departmentId);
    if (filter.themeId) scoped = scoped.filter((p) => p.themeId === filter.themeId);
    if (filter.academicYear) scoped = scoped.filter((p) => p.academicYear === filter.academicYear);
    if (filter.status) scoped = scoped.filter((p) => p.status === filter.status);
    if (filter.techTag) {
      const t = filter.techTag.toLowerCase();
      scoped = scoped.filter((p) => p.techTags.some((tag) => tag.toLowerCase() === t));
    }
    if (filter.mentorId) {
      const members = await this.repos.projectMembers.list();
      const mentoredIds = new Set(
        members
          .filter((m) => m.active && m.projectRole === 'MENTOR' && m.userId === filter.mentorId)
          .map((m) => m.projectId)
      );
      scoped = scoped.filter((p) => mentoredIds.has(p.id));
    }

    scoped.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const totalInScope = scoped.length;
    const limit = Math.max(1, Math.min(filter.limit ?? 50, 200));
    const startIdx = filter.cursor ? Number(filter.cursor) || 0 : 0;
    const items = scoped.slice(startIdx, startIdx + limit);
    const nextCursor = startIdx + limit < totalInScope ? String(startIdx + limit) : null;

    return { items, nextCursor, totalInScope };
  }

  async updateProject(params: {
    actor: SessionActor;
    projectId: string;
    patch: Partial<Pick<Project, 'title' | 'abstract' | 'domain' | 'themeId' | 'sdgTags' | 'techTags' | 'status'>>;
    idempotencyKey?: string;
  }): Promise<Project> {
    const project = await this.repos.projects.getById(params.projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');
    const decision = allow(params.actor, 'project.record.write', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      archived: project.archived,
      resourceType: 'PROJECT',
    });
    if (!decision.allowed) throw new AppError('NOT_FOUND', 'Project not found.');

    // Mentors can comment only; Innovation Heads can edit metadata only (not status/abstract ownership).
    if (decision.level === 'OWN_COMMENT') {
      throw new AppError('FORBIDDEN', 'Mentors may comment on projects but cannot edit project records.');
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'project.update',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const before = { title: project.title, status: project.status, themeId: project.themeId };
        const updated = await this.repos.projects.update({
          ...project,
          title: params.patch.title !== undefined ? params.patch.title.trim() : project.title,
          abstract: params.patch.abstract !== undefined ? sanitizeRichText(params.patch.abstract.trim()) : project.abstract,
          domain: params.patch.domain !== undefined ? params.patch.domain.trim() : project.domain,
          themeId: params.patch.themeId ?? project.themeId,
          sdgTags: params.patch.sdgTags ?? project.sdgTags,
          techTags: params.patch.techTags ?? project.techTags,
          status: params.patch.status ?? project.status,
          lastActivityAt: at,
          stalled: false,
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: 'UPDATED_PROJECT',
            recordType: 'PROJECT',
            recordId: updated.id,
            before,
            after: { title: updated.title, status: updated.status, departmentId: updated.departmentId },
          },
        };
      },
    });
    return result;
  }

  // A2: Add member (external collaborators require both owner AND mentor approval).
  async addMember(params: {
    actor: SessionActor;
    projectId: string;
    email: string;
    projectRole: ProjectRole;
    isExternal?: boolean;
  }): Promise<{ member: ProjectMember; approvalRequired: boolean }> {
    const project = await this.repos.projects.getById(params.projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');
    const actorRole = params.actor.projectRoles[project.id];
    const isAdmin = params.actor.roleAssignments.some((a) => a.role === 'SUPER_ADMIN');
    if (actorRole !== 'OWNER' && !isAdmin) {
      throw new AppError('FORBIDDEN', 'Only the project owner can manage members.');
    }

    const email = params.email.trim().toLowerCase();
    let user = await this.repos.users.getByEmail(project.instituteId, email);
    const isExternal = Boolean(params.isExternal || user?.isExternal);

    if (!user) {
      const at = nowUtcIso(this.clock);
      user = await this.repos.users.insert({
        id: generateUuid(),
        instituteId: project.instituteId,
        createdAt: at,
        updatedAt: at,
        createdBy: params.actor.user.id,
        email,
        name: email.split('@')[0],
        initials: email.slice(0, 2).toUpperCase(),
        departmentId: project.departmentId,
        status: 'INVITED',
        dobBand: '18_PLUS',
        isExternal: true,
        mfaVerified: false,
        deletedAt: null,
        authSubject: `ext:${email}`,
      });
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'project.member.add',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const member = await this.repos.projectMembers.insert({
          id: generateUuid(),
          instituteId: project.instituteId,
          createdAt: at,
          updatedAt: at,
          createdBy: params.actor.user.id,
          projectId: project.id,
          userId: user!.id,
          projectRole: params.projectRole,
          isExternal,
          ownerApproved: true,
          mentorApproved: !isExternal, // External requires mentor sign-off
          active: !isExternal,
          removedAt: null,
        });

        if (isExternal) {
          await this.repos.approvals.insert({
            id: generateUuid(),
            instituteId: project.instituteId,
            createdAt: at,
            updatedAt: at,
            createdBy: params.actor.user.id,
            type: 'EXTERNAL_COLLABORATOR',
            subjectId: member.id,
            projectId: project.id,
            departmentId: project.departmentId,
            themeId: project.themeId,
            title: `External collaborator: ${user!.name}`,
            description: `Approve external collaborator ${user!.email} on ${project.code}.`,
            requestedBy: params.actor.user.id,
            approverRole: 'FACULTY_MENTOR',
            status: 'PENDING',
            comment: null,
            decidedBy: null,
            decidedAt: null,
            payload: { memberId: member.id, projectId: project.id },
          });
        }

        return {
          result: { member, approvalRequired: isExternal },
          audit: {
            action: 'ADDED_PROJECT_MEMBER',
            recordType: 'PROJECT_MEMBER',
            recordId: member.id,
            after: { projectId: project.id, userId: user!.id, projectRole: params.projectRole, isExternal },
          },
        };
      },
    });

    if (!isExternal) {
      await this.notifications.notify({
        instituteId: project.instituteId,
        userId: user.id,
        type: 'PROJECT_MEMBER_ADDED',
        title: `Added to project ${project.code}`,
        body: `You were added as ${params.projectRole} to "${project.title}".`,
        refType: 'PROJECT',
        refId: project.id,
      });
    }
    return result;
  }

  async approveExternalMember(params: {
    actor: SessionActor;
    memberId: string;
    approved: boolean;
    comment?: string;
  }): Promise<ProjectMember> {
    const member = await this.repos.projectMembers.getById(params.memberId);
    if (!member) throw new AppError('NOT_FOUND', 'Member record not found.');
    const actorRole = params.actor.projectRoles[member.projectId];
    const hasFacultyRole = params.actor.roleAssignments.some((a) => a.role === 'FACULTY_MENTOR');
    if (actorRole !== 'MENTOR' && !hasFacultyRole) {
      throw new AppError('FORBIDDEN', 'Mentor approval is required for external collaborators.');
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'project.member.approve_external',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.projectMembers.update({
          ...member,
          mentorApproved: params.approved,
          active: params.approved && member.ownerApproved,
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: params.approved ? 'APPROVED_EXTERNAL_COLLABORATOR' : 'REJECTED_EXTERNAL_COLLABORATOR',
            recordType: 'PROJECT_MEMBER',
            recordId: updated.id,
            after: { projectId: updated.projectId, active: updated.active, comment: params.comment ?? '' },
          },
        };
      },
    });
    return result;
  }

  // Removing a member ends access immediately while preserving past contribution attribution.
  async removeMember(actor: SessionActor, projectId: string, userId: string): Promise<ProjectMember> {
    const project = await this.repos.projects.getById(projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');
    if (actor.projectRoles[projectId] !== 'OWNER') {
      throw new AppError('FORBIDDEN', 'Only the project owner can remove members.');
    }
    const members = await this.repos.projectMembers.list();
    const target = members.find((m) => m.projectId === projectId && m.userId === userId && m.active);
    if (!target) throw new AppError('NOT_FOUND', 'Active member not found.');

    const { result } = await this.uow.run({
      actor,
      actionName: 'project.member.remove',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.projectMembers.update({
          ...target,
          active: false,
          removedAt: at,
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: 'REMOVED_PROJECT_MEMBER',
            recordType: 'PROJECT_MEMBER',
            recordId: updated.id,
            after: { projectId, userId, contributionsRetained: true },
          },
        };
      },
    });
    return result;
  }

  // A4: Store Git URL only + visibility flag (never code). Warn on held projects if PUBLIC.
  async linkGitRepository(params: {
    actor: SessionActor;
    projectId: string;
    gitUrl: string;
  }): Promise<{ project: Project; warning: string | null }> {
    if (!isSafeHttpUrl(params.gitUrl)) {
      throw new AppError('VALIDATION_FAILED', 'Only valid http/https repository URLs are allowed.');
    }
    const project = await this.repos.projects.getById(params.projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');
    const decision = allow(params.actor, 'project.record.write', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      archived: project.archived,
    });
    if (!decision.allowed) throw new AppError('NOT_FOUND', 'Project not found.');

    const detected = await this.gitChecker.checkVisibility(params.gitUrl);
    const warning =
      project.ipHold && detected === 'PUBLIC'
        ? 'WARNING: This Git repository appears PUBLIC while the project is under IP Hold. Public disclosure in India can destroy patent novelty.'
        : null;

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'project.git.link',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.projects.update({
          ...project,
          gitUrl: params.gitUrl.trim(),
          gitVisibility: detected,
          lastActivityAt: at,
          updatedAt: at,
        });
        return {
          result: { project: updated, warning },
          audit: {
            action: 'LINKED_GIT_REPOSITORY',
            recordType: 'PROJECT',
            recordId: updated.id,
            after: { gitUrl: updated.gitUrl, gitVisibility: detected, ipHoldWarning: Boolean(warning) },
          },
        };
      },
    });

    if (warning) {
      const assignments = await this.repos.roleAssignments.list();
      const coordinators = assignments.filter((a) => a.role === 'IPR_COORDINATOR');
      for (const c of coordinators) {
        await this.notifications.notify({
          instituteId: project.instituteId,
          userId: c.userId,
          type: 'GIT_PUBLIC_WARNING',
          title: `Public Git repo linked on IP-held project ${project.code}`,
          body: warning,
          refType: 'PROJECT',
          refId: project.id,
        });
      }
    }

    return result;
  }

  // A5 & A6: SINGLE service function allowed to change project visibility!
  async changeVisibility(params: {
    actor: SessionActor;
    projectId: string;
    targetVisibility: Visibility;
    approvedByBoard?: boolean; // Set true only when invoked by ApprovalService
    idempotencyKey?: string;
  }): Promise<{ project: Project; approvalQueued?: Approval }> {
    const project = await this.repos.projects.getById(params.projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');

    const decision = allow(params.actor, 'project.visibility.change', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
      archived: project.archived,
      ipHold: project.ipHold,
      resourceType: 'PROJECT',
    });
    if (!decision.allowed) throw new AppError('NOT_FOUND', 'Project not found or visibility change denied.');

    if (project.ipHold && params.targetVisibility !== 'PRIVATE') {
      throw new AppError(
        'IP_HOLD_ACTIVE',
        'Pre-disclosure blocked: Project is under IP Hold. The IPR Coordinator must release the hold with an official application/diary number before changing visibility.'
      );
    }

    // Requesting PUBLIC_SHOWCASE queues an approval if not already approved by Convener/Innovation Head.
    if (
      params.targetVisibility === 'PUBLIC_SHOWCASE' &&
      !params.approvedByBoard &&
      decision.level !== 'APPROVE_SHOWCASE'
    ) {
      const { result } = await this.uow.run({
        actor: params.actor,
        actionName: 'project.visibility.request_showcase',
        idempotencyKey: params.idempotencyKey,
        execute: async () => {
          const at = nowUtcIso(this.clock);
          const approval = await this.repos.approvals.insert({
            id: generateUuid(),
            instituteId: project.instituteId,
            createdAt: at,
            updatedAt: at,
            createdBy: params.actor.user.id,
            type: 'SHOWCASE',
            subjectId: project.id,
            projectId: project.id,
            departmentId: project.departmentId,
            themeId: project.themeId,
            title: `Public showcase request: ${project.title}`,
            description: `Approval requested to publish an allow-listed snapshot of ${project.code}.`,
            requestedBy: params.actor.user.id,
            approverRole: 'INNOVATION_HEAD',
            status: 'PENDING',
            comment: null,
            decidedBy: null,
            decidedAt: null,
            payload: { projectId: project.id, targetVisibility: 'PUBLIC_SHOWCASE' },
          });
          return {
            result: { project, approvalQueued: approval },
            audit: {
              action: 'REQUESTED_PUBLIC_SHOWCASE',
              recordType: 'PROJECT',
              recordId: project.id,
              after: { approvalId: approval.id, departmentId: project.departmentId },
            },
          };
        },
      });
      return result;
    }

    // Build allow-listed Public Showcase snapshot (A11) with under-18 guardian consent suppression.
    let snapshot: ShowcaseSnapshot | null = project.showcaseSnapshot;
    if (params.targetVisibility === 'PUBLIC_SHOWCASE') {
      snapshot = await this.buildShowcaseSnapshot(params.actor, project);
    }

    const { result } = await this.uow.run({
      actor: params.actor,
      actionName: 'project.visibility.change',
      idempotencyKey: params.idempotencyKey,
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const before = { visibility: project.visibility };
        const updated = await this.repos.projects.update({
          ...project,
          visibility: params.targetVisibility,
          showcaseSnapshot: snapshot,
          lastActivityAt: at,
          updatedAt: at,
        });
        return {
          result: { project: updated },
          audit: {
            action: 'CHANGED_PROJECT_VISIBILITY',
            recordType: 'PROJECT',
            recordId: updated.id,
            before,
            after: { visibility: updated.visibility, departmentId: updated.departmentId },
          },
        };
      },
    });

    await this.events.publish({
      type: 'project.visibility_changed',
      at: nowUtcIso(this.clock),
      instituteId: project.instituteId,
      actorId: params.actor.user.id,
      payload: { projectId: project.id, visibility: params.targetVisibility },
    });

    return result;
  }

  // A11: Allow-listed snapshot only; members UNDER_18 omitted unless active guardian consent exists!
  async buildShowcaseSnapshot(actor: SessionActor, project: Project): Promise<ShowcaseSnapshot> {
    const members = (await this.repos.projectMembers.list()).filter(
      (m) => m.projectId === project.id && m.active
    );
    const consents = await this.repos.consents.list();
    const theme = await this.repos.themes.getById(project.themeId);
    const dept = await this.repos.departments.getById(project.departmentId);

    const teamDisplay: ShowcaseSnapshot['teamDisplay'] = [];
    for (const m of members) {
      const user = await this.repos.users.getById(m.userId);
      if (!user || user.deletedAt) continue;
      const isMinor = user.dobBand === 'UNDER_18';
      const hasGuardian = consents.some(
        (c) =>
          c.userId === user.id &&
          c.purpose === 'GUARDIAN_CONSENT' &&
          Boolean(c.guardianRef) &&
          !c.withdrawnAt
      );
      const hasPhotoConsent = consents.some(
        (c) =>
          c.userId === user.id &&
          c.purpose === 'PUBLIC_SHOWCASE_PHOTO' &&
          !c.withdrawnAt
      );
      const hasNameConsent = consents.some(
        (c) =>
          c.userId === user.id &&
          c.purpose === 'PUBLIC_SHOWCASE_NAME' &&
          !c.withdrawnAt
      );

      if (isMinor && !hasGuardian) {
        teamDisplay.push({
          userId: user.id,
          name: 'Team Member (Under 18)',
          role: m.projectRole,
          redactedMinor: true,
          photoAllowed: false,
        });
      } else {
        teamDisplay.push({
          userId: user.id,
          name: hasNameConsent ? user.name : 'Team Member',
          role: m.projectRole,
          redactedMinor: false,
          photoAllowed: isMinor ? hasGuardian && hasPhotoConsent : hasPhotoConsent,
        });
      }
    }

    const files = (await this.repos.files.list()).filter(
      (f) => f.projectId === project.id && !f.quarantinedFlaggedBy
    );
    const approvedImages: ShowcaseSnapshot['approvedImages'] = [];
    for (const f of files) {
      if (/\.(png|jpe?g|webp)$/i.test(f.name)) {
        approvedImages.push({
          fileId: f.id,
          fileName: f.name,
          caption: `${project.title} — ${f.name}`,
        });
      }
    }

    return {
      approvedAt: nowUtcIso(this.clock),
      approvedBy: actor.user.id,
      title: project.title,
      abstract: project.abstract,
      themeId: project.themeId,
      themeName: theme?.name ?? project.domain,
      departmentName: dept?.name ?? project.departmentId,
      tags: [...project.sdgTags, ...project.techTags],
      approvedImages,
      teamDisplay,
    };
  }

  async getPublicShowcaseProject(projectId: string): Promise<ShowcaseSnapshot> {
    const project = await this.repos.projects.getById(projectId);
    if (!project || project.deletedAt || project.ipHold || project.visibility !== 'PUBLIC_SHOWCASE') {
      throw new AppError('NOT_FOUND', 'Public showcase project not found.');
    }
    if (!project.showcaseSnapshot) {
      throw new AppError('NOT_FOUND', 'Approved showcase snapshot unavailable.');
    }
    return project.showcaseSnapshot;
  }

  async listPublicShowcases(instituteId: string): Promise<Array<{ projectId: string; code: string; snapshot: ShowcaseSnapshot }>> {
    const projects = await this.repos.projects.list();
    return projects
      .filter((p) => p.instituteId === instituteId && !p.deletedAt && !p.ipHold && p.visibility === 'PUBLIC_SHOWCASE' && p.showcaseSnapshot)
      .map((p) => ({
        projectId: p.id,
        code: p.code,
        snapshot: p.showcaseSnapshot!,
      }));
  }

  // A7: Milestones
  async addMilestone(params: {
    actor: SessionActor;
    projectId: string;
    title: string;
    ownerId: string;
    dueDate: string;
  }): Promise<Milestone> {
    const project = await this.getProjectById(params.actor, params.projectId);
    if (project.archived) throw new AppError('FORBIDDEN', 'Project is archived.');
    const at = nowUtcIso(this.clock);
    const milestone = await this.repos.milestones.insert({
      id: generateUuid(),
      instituteId: project.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      projectId: project.id,
      title: params.title.trim(),
      ownerId: params.ownerId,
      dueDate: params.dueDate,
      status: 'PENDING',
      mentorReviewed: false,
      reviewedBy: null,
      reviewedAt: null,
    });
    return milestone;
  }

  async reviewMilestone(actor: SessionActor, milestoneId: string): Promise<Milestone> {
    const ms = await this.repos.milestones.getById(milestoneId);
    if (!ms) throw new AppError('NOT_FOUND', 'Milestone not found.');
    const isMentor = actor.projectRoles[ms.projectId] === 'MENTOR' || actor.roleAssignments.some((a) => a.role === 'FACULTY_MENTOR');
    if (!isMentor) throw new AppError('FORBIDDEN', 'Only a mentor can mark a milestone reviewed.');
    const at = nowUtcIso(this.clock);
    return this.repos.milestones.update({
      ...ms,
      mentorReviewed: true,
      reviewedBy: actor.user.id,
      reviewedAt: at,
      updatedAt: at,
    });
  }

  // A8: Polymorphic comments + mentions
  async addComment(params: {
    actor: SessionActor;
    projectId: string;
    refType: Comment['refType'];
    refId: string;
    body: string;
    mentions?: string[];
  }): Promise<Comment> {
    const project = await this.getProjectById(params.actor, params.projectId);
    const at = nowUtcIso(this.clock);
    const comment = await this.repos.comments.insert({
      id: generateUuid(),
      instituteId: project.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      projectId: project.id,
      refType: params.refType,
      refId: params.refId,
      authorId: params.actor.user.id,
      body: sanitizeRichText(params.body.trim()),
      mentions: params.mentions ?? [],
    });
    await this.repos.projects.update({
      ...project,
      lastActivityAt: at,
      stalled: false,
      updatedAt: at,
    });
    for (const userId of comment.mentions) {
      await this.notifications.notify({
        instituteId: project.instituteId,
        userId,
        type: 'COMMENT_MENTION',
        title: `Mentioned on ${project.code}`,
        body: `${params.actor.user.name} mentioned you in a comment.`,
        refType: comment.refType,
        refId: comment.refId,
      });
    }
    return comment;
  }

  // A12: YUKTI/reporting export data
  async exportProjectForYukti(actor: SessionActor, projectId: string): Promise<{
    json: Record<string, unknown>;
    csv: string;
    sha256: string;
  }> {
    const project = await this.getProjectById(actor, projectId);
    const dept = await this.repos.departments.getById(project.departmentId);
    const theme = await this.repos.themes.getById(project.themeId);
    const payload = {
      code: project.code,
      title: project.title,
      abstract: project.abstract,
      department: dept?.name ?? project.departmentId,
      theme: theme?.name ?? project.themeId,
      academicYear: project.academicYear,
      status: project.status,
      sdgTags: project.sdgTags.join('; '),
      ipHold: project.ipHold,
      exportedAtIst: toIstCalendarDate(nowUtcIso(this.clock)),
    };
    const header = Object.keys(payload).join(',');
    const row = Object.values(payload).map((v) => JSON.stringify(v)).join(',');
    const csv = `${header}\n${row}`;
    const sha256 = await sha256String(csv);
    return { json: payload, csv, sha256 };
  }

  // A13: Archive at year end (read-only)
  async archiveProject(actor: SessionActor, projectId: string): Promise<Project> {
    const project = await this.repos.projects.getById(projectId);
    if (!project || project.deletedAt) throw new AppError('NOT_FOUND', 'Project not found.');
    const canArchive = allow(actor, 'project.record.write', {
      instituteId: project.instituteId,
      departmentId: project.departmentId,
      themeId: project.themeId,
      projectId: project.id,
    });
    if (!canArchive.allowed) throw new AppError('NOT_FOUND', 'Project not found.');

    const { result } = await this.uow.run({
      actor,
      actionName: 'project.archive',
      execute: async () => {
        const at = nowUtcIso(this.clock);
        const updated = await this.repos.projects.update({
          ...project,
          archived: true,
          archivedAt: at,
          updatedAt: at,
        });
        return {
          result: updated,
          audit: {
            action: 'ARCHIVED_PROJECT',
            recordType: 'PROJECT',
            recordId: updated.id,
            after: { archived: true, departmentId: updated.departmentId },
          },
        };
      },
    });
    return result;
  }
}
