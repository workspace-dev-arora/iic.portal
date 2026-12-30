import { generateUuid } from '../crypto';
import { AppError } from '../errors';
import { MFA_REQUIRED_ROLES } from '../policy/permissions';
import { resolveActiveAssignments, resolveActiveGrants } from '../policy/policy';
import { RepositoryBundle } from '../repositories/interfaces';
import { AuditService } from '../audit/auditService';
import { ProjectRole, SessionActor, User } from '../types';
import { nowUtcIso } from '../time';

export interface SessionTokenRecord {
  token: string;
  userId: string;
  instituteId: string;
  mfaClaim: boolean;
  issuedAt: string;
  expiresAt: string;
  ip: string;
}

export class AuthService {
  private readonly sessions = new Map<string, SessionTokenRecord>();

  constructor(
    private readonly repos: RepositoryBundle,
    private readonly audit: AuditService,
    private readonly clock: () => Date = () => new Date()
  ) {}

  async buildActor(userId: string, mfaClaim = false, ip = '127.0.0.1', sessionId = 'srv'): Promise<SessionActor> {
    const user = await this.repos.users.getById(userId);
    if (!user || user.deletedAt || user.status === 'DEACTIVATED') {
      throw new AppError('UNAUTHORIZED', 'Account is missing or deactivated.');
    }
    const asOf = nowUtcIso(this.clock);
    const allAssignments = await this.repos.roleAssignments.list();
    const roleAssignments = resolveActiveAssignments(
      allAssignments.filter((a) => a.userId === user.id && a.instituteId === user.instituteId),
      asOf
    );
    const allGrants = await this.repos.grants.list();
    const grants = resolveActiveGrants(
      allGrants.filter((g) => g.granteeId === user.id && g.instituteId === user.instituteId),
      asOf
    );
    const allMembers = await this.repos.projectMembers.list();
    const projectRoles: Record<string, ProjectRole> = {};
    for (const m of allMembers) {
      if (m.userId === user.id && m.active) {
        projectRoles[m.projectId] = m.projectRole;
      }
    }
    return {
      user,
      roleAssignments,
      projectRoles,
      grants,
      mfaClaim,
      sessionId,
      ip,
    };
  }

  async loginWithInstitutionalSso(params: {
    instituteId: string;
    email: string;
    mfaClaim?: boolean;
    ip?: string;
    isDevRoleSwitch?: boolean;
  }): Promise<{ token: string; actor: SessionActor; expiresAt: string; requiresConsent: boolean }> {
    const institute = await this.repos.institutes.getById(params.instituteId);
    if (!institute) {
      throw new AppError('NOT_FOUND', 'Institute not found.');
    }

    const email = params.email.trim().toLowerCase();
    const domain = email.split('@')[1] ?? '';
    const user = await this.repos.users.getByEmail(params.instituteId, email);

    if (!user) {
      throw new AppError('UNAUTHORIZED', 'Institutional account not registered.');
    }

    if (!user.isExternal && !institute.allowedEmailDomains.map((d) => d.toLowerCase()).includes(domain)) {
      throw new AppError('FORBIDDEN', `Domain @${domain} is not allowed for ${institute.code}.`);
    }

    const actor = await this.buildActor(user.id, Boolean(params.mfaClaim || user.mfaVerified), params.ip ?? '127.0.0.1');

    // Enforce MFA claim for privileged roles unless bypassed explicitly in dev.
    const needsMfa = actor.roleAssignments.some((a) => MFA_REQUIRED_ROLES.has(a.role));
    if (needsMfa && !actor.mfaClaim && !params.isDevRoleSwitch) {
      throw new AppError(
        'MFA_REQUIRED',
        'Multi-factor authentication is required for Super Admin, IPR Coordinator, and IP Expert accounts.'
      );
    }

    const issuedAt = nowUtcIso(this.clock);
    const expiresAt = new Date(this.clock().getTime() + 8 * 60 * 60 * 1000).toISOString(); // 8h session
    const token = `sess_${generateUuid().replace(/-/g, '')}`;
    const record: SessionTokenRecord = {
      token,
      userId: user.id,
      instituteId: user.instituteId,
      mfaClaim: actor.mfaClaim,
      issuedAt,
      expiresAt,
      ip: actor.ip,
    };
    this.sessions.set(token, record);
    actor.sessionId = token.slice(0, 14);

    // Check first-sign-in DPDP notice consent.
    const consents = await this.repos.consents.list();
    const hasNotice = consents.some(
      (c) => c.userId === user.id && c.purpose === 'DPDP_NOTICE' && !c.withdrawnAt
    );

    await this.audit.record({
      instituteId: user.instituteId,
      actorId: user.id,
      actorName: user.name,
      actorRole: actor.roleAssignments[0]?.role ?? 'STUDENT_OWNER',
      action: params.isDevRoleSwitch ? 'DEV_ROLE_SWITCH_LOGIN' : 'SSO_LOGIN',
      recordType: 'SESSION',
      recordId: actor.sessionId,
      ip: actor.ip,
      after: { mfaClaim: actor.mfaClaim, devSwitch: Boolean(params.isDevRoleSwitch) },
    });

    return { token, actor, expiresAt, requiresConsent: !hasNotice };
  }

  async resolveSession(token: string | null | undefined, ip = '127.0.0.1'): Promise<SessionActor | null> {
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= this.clock().getTime()) {
      this.sessions.delete(token);
      return null;
    }
    try {
      return await this.buildActor(session.userId, session.mfaClaim, ip, token.slice(0, 14));
    } catch {
      this.sessions.delete(token);
      return null;
    }
  }

  async logout(token: string): Promise<void> {
    const existing = this.sessions.get(token);
    if (existing) {
      this.sessions.delete(token);
      const user = await this.repos.users.getById(existing.userId);
      if (user) {
        await this.audit.record({
          instituteId: user.instituteId,
          actorId: user.id,
          actorName: user.name,
          actorRole: 'STUDENT_OWNER',
          action: 'SESSION_LOGOUT',
          recordType: 'SESSION',
          recordId: token.slice(0, 14),
          ip: existing.ip,
        });
      }
    }
  }

  async inviteExternalExpert(params: {
    actor: SessionActor;
    email: string;
    name: string;
    requestId: string;
    expiresInDays: number;
  }): Promise<{ user: User }> {
    const isAdmin = params.actor.roleAssignments.some(
      (r) => r.role === 'SUPER_ADMIN' || r.role === 'IPR_COORDINATOR'
    );
    if (!isAdmin) {
      throw new AppError('FORBIDDEN', 'Only Super Admin or IPR Coordinator can invite external experts.');
    }
    const at = nowUtcIso(this.clock);
    const user: User = {
      id: generateUuid(),
      instituteId: params.actor.user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      email: params.email.trim().toLowerCase(),
      name: params.name.trim(),
      initials: params.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join(''),
      departmentId: 'dept-iic',
      status: 'INVITED',
      dobBand: '18_PLUS',
      isExternal: true,
      mfaVerified: false,
      deletedAt: null,
      authSubject: `ext:${params.email.trim().toLowerCase()}`,
    };
    await this.repos.users.insert(user);
    const expiresAt = new Date(
      this.clock().getTime() + params.expiresInDays * 86_400_000
    ).toISOString();
    await this.repos.grants.insert({
      id: generateUuid(),
      instituteId: user.instituteId,
      createdAt: at,
      updatedAt: at,
      createdBy: params.actor.user.id,
      granteeId: user.id,
      resourceType: 'IPR_REQUEST',
      resourceId: params.requestId,
      permission: 'ipr.review',
      expiresAt,
      grantedBy: params.actor.user.id,
      reason: `Invited external expert/attorney scoped to request ${params.requestId}`,
      isBreakGlass: false,
    });
    return { user };
  }
}
