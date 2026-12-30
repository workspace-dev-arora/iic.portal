import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';

describe('IP Hold enforcement & public Git link warning', () => {
  it('starting an IPR request atomically sets ipHold=true & forces PRIVATE visibility', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const owner = await core.auth.buildActor('u-aarav', false);
    const before = await core.repos.projects.getById('proj-route');
    expect(before?.visibility).toBe('INSTITUTE');
    expect(before?.ipHold).toBe(false);

    await core.ipr.createIprRequest({
      actor: owner,
      projectId: 'proj-route',
      type: 'PATENT',
      ideaForm: {
        type: 'PATENT',
        title: 'Shuttle Router',
        problem: 'Wait times',
        existingSolutions: 'Fixed schedule',
        whatIsNew: 'Dynamic headway',
        howItWorks: 'Occupancy sensing',
        developmentStage: 'PROTOTYPE',
        fundingOrSponsor: 'IIC',
        ownershipDeclaration: 'Student authored',
        collegeResourcesUsed: 'Lab',
        facultyGuideId: 'u-kavita',
        applicantTypeRequest: 'INSTITUTE',
        priorPublicDisclosures: [],
        hasPriorDisclosure: false,
        isSoftwareRelated: false,
      },
    });

    const after = await core.repos.projects.getById('proj-route');
    expect(after?.ipHold).toBe(true);
    expect(after?.visibility).toBe('PRIVATE');

    // Visibility changes beyond PRIVATE must be blocked
    await expect(
      core.projects.changeVisibility({
        actor: owner,
        projectId: 'proj-route',
        targetVisibility: 'INSTITUTE',
      })
    ).rejects.toMatchObject({ code: 'IP_HOLD_ACTIVE' });
  });

  it('linking a PUBLIC Git repo on an IP-held project returns a warning and notifies the IPR Coordinator', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const owner = await core.auth.buildActor('u-aarav', false);
    const linked = await core.projects.linkGitRepository({
      actor: owner,
      projectId: 'proj-braille',
      gitUrl: 'https://github.com/student/braille-public-demo',
    });

    expect(linked.project.gitVisibility).toBe('PUBLIC');
    expect(linked.warning).toContain('IP Hold');

    const coordNotifs = await core.notifications.listForUser('u-ipr-coord');
    expect(coordNotifs.some((n) => n.type === 'GIT_PUBLIC_WARNING')).toBe(true);
  });

  it('releasing IP Hold requires IPR_COORDINATOR role AND a non-empty official number', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const owner = await core.auth.buildActor('u-aarav', false);
    const coord = await core.auth.buildActor('u-ipr-coord', true);

    await expect(
      core.ipr.releaseIpHold({
        actor: owner,
        projectId: 'proj-braille',
        officialNumber: '202621099999',
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(
      core.ipr.releaseIpHold({
        actor: coord,
        projectId: 'proj-braille',
        officialNumber: '   ',
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    const released = await core.ipr.releaseIpHold({
      actor: coord,
      projectId: 'proj-braille',
      officialNumber: '202621099999',
    });
    expect(released.released).toBe(true);
    const project = await core.repos.projects.getById('proj-braille');
    expect(project?.ipHold).toBe(false);
  });
});
