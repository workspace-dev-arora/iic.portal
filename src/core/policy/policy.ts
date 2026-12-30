// Pure authorization engine used by every service and every list query.
// allow(user, action, resource) = rolePermits AND scopeCovers AND (non-IPR OR hasGrant) AND resourceStatePermits

import { Grant, ProjectRole, Role, RoleAssignment, SessionActor } from '../types';
import { isDateWithinRange, toIstCalendarDate } from '../time';
import {
  AccessLevel,
  Capability,
  IPR_CONTENT_ACTIONS,
  MFA_REQUIRED_ROLES,
  PERMISSION_MATRIX,
} from './permissions';

export interface PolicyResource {
  instituteId: string;
  departmentId?: string;
  themeId?: string;
  projectId?: string;
  resourceType?: 'PROJECT' | 'IPR_REQUEST' | 'IPR_DRAFT' | 'AUDIT' | 'REPORT' | 'ADMIN';
  resourceId?: string;
  assignedExpertId?: string | null;
  locked?: boolean;
  archived?: boolean;
  isPublicShowcase?: boolean;
  ipHold?: boolean;
}

export interface PolicyDecision {
  allowed: boolean;
  reason: string;
  level: AccessLevel;
  usedGrantId?: string;
  mfaMissing?: boolean;
}

export function resolveActiveAssignments(
  assignments: RoleAssignment[],
  asOfIsoOrDate: string | Date = new Date()
): RoleAssignment[] {
  const todayIst = toIstCalendarDate(asOfIsoOrDate);
  return assignments.filter((a) => isDateWithinRange(todayIst, a.startsOn, a.endsOn));
}

export function resolveActiveGrants(
  grants: Grant[],
  asOfIso: string = new Date().toISOString()
): Grant[] {
  const nowMs = new Date(asOfIso).getTime();
  return grants.filter((g) => new Date(g.expiresAt).getTime() > nowMs);
}

export function projectRoleToRole(projectRole?: ProjectRole): Role | null {
  if (!projectRole) return null;
  if (projectRole === 'OWNER') return 'STUDENT_OWNER';
  if (projectRole === 'MENTOR') return 'FACULTY_MENTOR';
  return 'TEAM_MEMBER'; // CONTRIBUTOR or VIEWER
}

export function getEffectiveRolesForResource(
  actor: SessionActor,
  resource: PolicyResource,
  asOf: string | Date = new Date()
): Array<{ role: Role; assignment?: RoleAssignment; fromProject?: ProjectRole }> {
  const active = resolveActiveAssignments(actor.roleAssignments, asOf);
  const roles: Array<{ role: Role; assignment?: RoleAssignment; fromProject?: ProjectRole }> = [];

  for (const a of active) {
    roles.push({ role: a.role, assignment: a });
  }

  if (resource.projectId) {
    const pRole = actor.projectRoles[resource.projectId];
    const mapped = projectRoleToRole(pRole);
    if (mapped) {
      roles.push({ role: mapped, fromProject: pRole });
    }
  }
  return roles;
}

// Pure scope coverage check over instituteId, departmentId, themeId, projectId.
export function scopeCovers(
  assignment: RoleAssignment,
  resource: PolicyResource,
  asOf: string | Date = new Date()
): boolean {
  const todayIst = toIstCalendarDate(asOf);
  if (!isDateWithinRange(todayIst, assignment.startsOn, assignment.endsOn)) {
    return false;
  }
  if (assignment.instituteId !== resource.instituteId) {
    return false;
  }
  switch (assignment.scopeType) {
    case 'INSTITUTE':
      return true;
    case 'DEPARTMENT':
      return Boolean(resource.departmentId && assignment.scopeId === resource.departmentId);
    case 'THEME':
      return Boolean(resource.themeId && assignment.scopeId === resource.themeId);
    case 'PROJECT':
      return Boolean(resource.projectId && assignment.scopeId === resource.projectId);
    default:
      return false;
  }
}

export function hasGrant(
  actor: SessionActor,
  resource: PolicyResource,
  action: Capability,
  asOfIso: string = new Date().toISOString()
): Grant | null {
  const activeGrants = resolveActiveGrants(actor.grants, asOfIso);
  for (const g of activeGrants) {
    if (g.granteeId !== actor.user.id) continue;
    if (g.instituteId !== resource.instituteId) continue;

    const permissionMatches =
      g.permission === action ||
      (action === 'ipr.draft.read' &&
        (g.permission === 'ipr.draft.write' ||
          g.permission === 'ipr.review' ||
          g.permission === 'attorney.view'));
    if (!permissionMatches) continue;

    if (
      (g.resourceType === 'IPR_REQUEST' && (g.resourceId === resource.resourceId || g.resourceId === resource.projectId)) ||
      (g.resourceType === 'IPR_DRAFT' && g.resourceId === resource.resourceId) ||
      (g.resourceType === 'PROJECT' && g.resourceId === resource.projectId)
    ) {
      return g;
    }
  }
  return null;
}

export function rolePermits(role: Role, action: Capability): AccessLevel {
  return PERMISSION_MATRIX[action]?.[role] ?? 'NONE';
}

export function requiresMfa(actor: SessionActor, asOf: string | Date = new Date()): boolean {
  const active = resolveActiveAssignments(actor.roleAssignments, asOf);
  return active.some((a) => MFA_REQUIRED_ROLES.has(a.role));
}

export function allow(
  actor: SessionActor,
  action: Capability,
  resource: PolicyResource,
  options?: { asOf?: string | Date; enforceMfa?: boolean }
): PolicyDecision {
  const asOf = options?.asOf ?? new Date();
  const asOfIso = typeof asOf === 'string' ? asOf : asOf.toISOString();

  if (actor.user.status === 'DEACTIVATED' || actor.user.deletedAt) {
    return { allowed: false, reason: 'User account is deactivated.', level: 'NONE' };
  }
  if (actor.user.instituteId !== resource.instituteId) {
    return { allowed: false, reason: 'Cross-institute access denied.', level: 'NONE' };
  }

  // Optional strict MFA check for privileged institute roles (enabled in auth/API layer).
  if (options?.enforceMfa && requiresMfa(actor, asOf) && !actor.mfaClaim) {
    return {
      allowed: false,
      reason: 'Multi-factor authentication claim is required for privileged roles.',
      level: 'NONE',
      mfaMissing: true,
    };
  }

  // Resource state constraints (e.g. locked drafts, archived projects).
  if (action === 'ipr.draft.write' && resource.locked) {
    return { allowed: false, reason: 'Draft is locked and immutable.', level: 'NONE' };
  }
  if (
    resource.archived &&
    (action === 'project.record.write' ||
      action === 'project.file.upload' ||
      action === 'project.visibility.change')
  ) {
    return { allowed: false, reason: 'Archived projects are read-only.', level: 'NONE' };
  }

  // Check explicit grant FIRST for IPR draft content (supports break-glass & external attorney).
  const explicitGrant = IPR_CONTENT_ACTIONS.has(action)
    ? hasGrant(actor, resource, action, asOfIso)
    : null;

  const effectiveRoles = getEffectiveRolesForResource(actor, resource, asOf);
  let bestLevel: AccessLevel = 'NONE';
  let matched = false;

  for (const entry of effectiveRoles) {
    const level = rolePermits(entry.role, action);
    if (level === 'NONE') continue;

    // Project VIEWER cannot edit records or upload files.
    if (
      entry.fromProject === 'VIEWER' &&
      (action === 'project.record.write' || action === 'project.file.upload' || action === 'ipr.draft.write')
    ) {
      continue;
    }

    // Check scope coverage for institute role assignments.
    if (entry.assignment && !scopeCovers(entry.assignment, resource, asOf)) {
      continue;
    }

    // Check ASSIGNED requirement for IP experts.
    if (level === 'ASSIGNED') {
      if (!resource.assignedExpertId || resource.assignedExpertId !== actor.user.id) {
        continue;
      }
      // For IPR draft content, even assigned experts must hold an active explicit grant.
      if (IPR_CONTENT_ACTIONS.has(action) && !explicitGrant) {
        continue;
      }
    }

    // IPR content actions require own-project membership, IPR_COORDINATOR ALL mandate, OR an explicit grant.
    if (IPR_CONTENT_ACTIONS.has(action)) {
      const isProjectTeam = Boolean(entry.fromProject);
      const isIprCoordinator = entry.role === 'IPR_COORDINATOR' && level === 'ALL';
      if (!isProjectTeam && !isIprCoordinator && !explicitGrant) {
        continue;
      }
    }

    matched = true;
    bestLevel = level;
    // Prefer strongest level if multiple roles apply.
    if (level === 'ALL' || level === 'ALL_IPR') {
      break;
    }
  }

  if (!matched && explicitGrant && IPR_CONTENT_ACTIONS.has(action)) {
    return {
      allowed: true,
      reason: explicitGrant.isBreakGlass
        ? 'Allowed via audited SUPER_ADMIN break-glass grant.'
        : 'Allowed via explicit time-bounded IPR grant.',
      level: 'ASSIGNED',
      usedGrantId: explicitGrant.id,
    };
  }

  if (!matched) {
    return {
      allowed: false,
      reason: IPR_CONTENT_ACTIONS.has(action)
        ? 'Explicit IPR content grant or project ownership required.'
        : 'Role and scope do not permit this action.',
      level: 'NONE',
    };
  }

  return {
    allowed: true,
    reason: 'Permitted by role and scope policy.',
    level: bestLevel,
    usedGrantId: explicitGrant?.id,
  };
}

export function filterByScope<T>(
  actor: SessionActor,
  action: Capability,
  items: T[],
  toResource: (item: T) => PolicyResource,
  options?: { asOf?: string | Date; enforceMfa?: boolean }
): T[] {
  return items.filter((item) => allow(actor, action, toResource(item), options).allowed);
}

// Compute a deterministic cache key per caller scope set (never shared across scopes).
export function computeScopeCacheKey(actor: SessionActor, asOf: string | Date = new Date()): string {
  const active = resolveActiveAssignments(actor.roleAssignments, asOf)
    .map((a) => `${a.role}:${a.scopeType}:${a.scopeId}`)
    .sort();
  const projectKeys = Object.entries(actor.projectRoles)
    .map(([pid, role]) => `P:${pid}:${role}`)
    .sort();
  return `${actor.user.instituteId}|${actor.user.id}|${active.join(',')}|${projectKeys.join(',')}`;
}
