import { describe, expect, it } from 'vitest';
import {
  ALL_ROLES,
  Capability,
  PERMISSION_MATRIX,
} from '../policy/permissions';
import { allow, PolicyResource } from '../policy/policy';
import { createCoreContainer } from '../container';
import { Role, SessionActor } from '../types';

function makeActor(role: Role, opts?: { projectRole?: 'OWNER' | 'CONTRIBUTOR' | 'VIEWER' | 'MENTOR'; assigned?: boolean; hasGrant?: boolean; mfa?: boolean }): SessionActor {
  const userId = `u-test-${role.toLowerCase()}`;
  const isProjectRole = role === 'STUDENT_OWNER' || role === 'TEAM_MEMBER' || role === 'FACULTY_MENTOR';
  return {
    user: {
      id: userId,
      instituteId: 'inst-1',
      createdAt: '2026-11-19T00:00:00.000Z',
      updatedAt: '2026-11-19T00:00:00.000Z',
      createdBy: 'system',
      email: `${role.toLowerCase()}@college.ac.in`,
      name: role,
      initials: role.slice(0, 2),
      departmentId: 'dept-cse',
      status: 'ACTIVE',
      dobBand: '18_PLUS',
      isExternal: false,
      mfaVerified: opts?.mfa ?? true,
      deletedAt: null,
      authSubject: `sso:${userId}`,
    },
    roleAssignments: isProjectRole
      ? []
      : [
          {
            id: `ra-${role}`,
            instituteId: 'inst-1',
            createdAt: '2026-11-19T00:00:00.000Z',
            updatedAt: '2026-11-19T00:00:00.000Z',
            createdBy: 'system',
            userId,
            role,
            scopeType: role === 'INNOVATION_HEAD' ? 'DEPARTMENT' : 'INSTITUTE',
            scopeId: role === 'INNOVATION_HEAD' ? 'dept-cse' : 'inst-1',
            startsOn: '2026-09-01',
            endsOn: '2027-08-31',
            grantedBy: 'system',
          },
        ],
    projectRoles:
      opts?.projectRole
        ? { 'proj-1': opts.projectRole }
        : role === 'STUDENT_OWNER'
        ? { 'proj-1': 'OWNER' }
        : role === 'TEAM_MEMBER'
        ? { 'proj-1': 'CONTRIBUTOR' }
        : role === 'FACULTY_MENTOR'
        ? { 'proj-1': 'MENTOR' }
        : {},
    grants: opts?.hasGrant
      ? [
          {
            id: 'grant-1',
            instituteId: 'inst-1',
            createdAt: '2026-11-19T00:00:00.000Z',
            updatedAt: '2026-11-19T00:00:00.000Z',
            createdBy: 'system',
            granteeId: userId,
            resourceType: 'IPR_REQUEST',
            resourceId: 'ipr-1',
            permission: 'ipr.draft.read',
            expiresAt: '2027-08-31T23:59:59.000Z',
            grantedBy: 'system',
            reason: 'Explicit test grant',
            isBreakGlass: false,
          },
        ]
      : [],
    mfaClaim: opts?.mfa ?? true,
    sessionId: 'sess-test',
    ip: '127.0.0.1',
  };
}

describe('PRD §3 Permission Matrix (every cell positive & negative)', () => {
  const capabilities = Object.keys(PERMISSION_MATRIX) as Capability[];

  it('covers all 10 roles across all 11 capabilities', () => {
    expect(ALL_ROLES).toHaveLength(10);
    for (const cap of capabilities) {
      for (const role of ALL_ROLES) {
        expect(PERMISSION_MATRIX[cap][role]).toBeDefined();
      }
    }
  });

  for (const cap of capabilities) {
    for (const role of ALL_ROLES) {
      const expected = PERMISSION_MATRIX[cap][role];
      it(`${cap} × ${role} => ${expected}`, () => {
        const actor = makeActor(role, {
          assigned: role === 'IP_EXPERT',
          hasGrant: role === 'IP_EXPERT' && (cap === 'ipr.draft.read' || cap === 'ipr.stage.review_approve'),
        });
        const resource: PolicyResource = {
          instituteId: 'inst-1',
          departmentId: 'dept-cse',
          themeId: 'theme-1',
          projectId: 'proj-1',
          assignedExpertId: role === 'IP_EXPERT' ? actor.user.id : 'other-expert',
          resourceType: cap.startsWith('ipr.') ? 'IPR_REQUEST' : 'PROJECT',
          resourceId: cap.startsWith('ipr.') ? 'ipr-1' : 'proj-1',
          ipHold: false,
          archived: false,
          locked: false,
        };
        const decision = allow(actor, cap, resource);
        if (expected === 'NONE') {
          expect(decision.allowed).toBe(false);
        } else {
          expect(decision.allowed).toBe(true);
          expect(decision.level).toBe(expected);
        }
      });
    }
  }

  it('denies monitoring roles IPR draft read at service layer without explicit grant', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;
    const convener = await core.auth.buildActor('u-convener', true);
    const req = await core.ipr.getRequestById(convener, 'ipr-pat-d1');
    expect(req.ideaForm.problem).toContain('[Protected');
    expect(req.dossierHtml).toBeNull();
  });

  it('allows SUPER_ADMIN IPR draft read ONLY after creating an audited break-glass grant', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;
    const superAdmin = await core.auth.buildActor('u-super', true);
    const redacted = await core.ipr.getRequestById(superAdmin, 'ipr-pat-d1');
    expect(redacted.ideaForm.problem).toContain('[Protected');

    await core.admin.createBreakGlassGrant({
      actor: superAdmin,
      resourceType: 'IPR_REQUEST',
      resourceId: 'ipr-pat-d1',
      permission: 'ipr.draft.read',
      reason: 'Emergency integrity verification approved by Convener',
      ttlHours: 2,
    });

    const refreshed = await core.auth.buildActor('u-super', true);
    const full = await core.ipr.getRequestById(refreshed, 'ipr-pat-d1');
    expect(full.ideaForm.problem).not.toContain('[Protected');

    const convenerNotifs = await core.notifications.listForUser('u-convener');
    expect(convenerNotifs.some((n) => n.type === 'SECURITY_BREAK_GLASS')).toBe(true);
  });
});
