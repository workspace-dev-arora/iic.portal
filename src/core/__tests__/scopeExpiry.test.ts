import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';
import { allow } from '../policy/policy';

describe('Dynamic scope expiry without relying on cron jobs', () => {
  it('excludes expired role assignments immediately in allow() and listProjects()', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    // Seeded user u-priya has INNOVATION_HEAD on dept-mech that expired on 2026-08-31.
    // We DO NOT run any background scope_expiry job here!
    const priya = await core.auth.buildActor('u-priya', true);
    expect(priya.roleAssignments.some((a) => a.id === 'ra-expired')).toBe(false);

    // Direct policy check against a dept-mech project she is NOT a member of must fail.
    const decision = allow(priya, 'project.dashboard.view', {
      instituteId: priya.user.instituteId,
      departmentId: 'dept-mech',
      themeId: 'theme-agri',
      projectId: 'proj-dryer',
      resourceType: 'PROJECT',
      resourceId: 'proj-dryer',
    });
    expect(decision.allowed).toBe(false);

    // listProjects must not return dept-mech projects she doesn't own.
    const list = await core.projects.listProjects(priya);
    expect(list.items.some((p) => p.id === 'proj-dryer')).toBe(false);
  });
});
