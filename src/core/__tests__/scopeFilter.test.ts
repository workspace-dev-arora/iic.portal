import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';

describe('Scope isolation & NOT_FOUND masking', () => {
  it('Dept A Innovation Head only sees Dept A rows, never Dept B rows, and dashboard returns hidden totals only', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const headCse = await core.auth.buildActor('u-head-cse', true);
    const list = await core.projects.listProjects(headCse);

    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((p) => p.departmentId === 'dept-cse')).toBe(true);

    // Out-of-scope Dept MECH project must return NOT_FOUND (never leaking existence via 403)
    await expect(core.projects.getProjectById(headCse, 'proj-dryer')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    // Innovation Head cannot read IPR draft content even inside own department
    const cseIpr = await core.ipr.getRequestById(headCse, 'ipr-pat-d1');
    expect(cseIpr.ideaForm.problem).toContain('[Protected');

    // Dashboard reports hidden counts as totals only
    const dash = await core.admin.getScopedDashboard(headCse);
    expect(dash.visibleProjectsCount).toBe(list.items.length);
    expect(dash.hiddenProjectsTotalOnly).toBe(12 - list.items.length);
  });

  it('Students cannot see other students IPR requests even within the same department', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const aarav = await core.auth.buildActor('u-aarav', false);
    const pipeline = await core.ipr.listRequestsPipeline(aarav);
    expect(pipeline.every((r) => Boolean(aarav.projectRoles[r.projectId]))).toBe(true);

    // Priya's ECE project IPR request is invisible to Aarav
    await expect(core.ipr.getRequestById(aarav, 'ipr-pat-ready')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('IP Expert only sees assigned IPR requests', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const expert = await core.auth.buildActor('u-expert', true);
    // ipr-pat-idea has expertId: null
    await expect(core.ipr.getRequestById(expert, 'ipr-pat-idea')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    // ipr-pat-d1 is assigned to u-expert
    const assigned = await core.ipr.getRequestById(expert, 'ipr-pat-d1');
    expect(assigned.id).toBe('ipr-pat-d1');
  });
});
