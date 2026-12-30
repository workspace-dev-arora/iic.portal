import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';

describe('Under-18 Public Showcase consent suppression (DPDP)', () => {
  it('suppresses UNDER_18 member name & photo without guardian consent, and reveals once recorded', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const convener = await core.auth.buildActor('u-convener', true);
    const project = await core.repos.projects.getById('proj-drip');
    expect(project).toBeTruthy();

    // Without guardian consent, u-minor (Diya Kulkarni) MUST be redacted
    const snapBefore = await core.projects.buildShowcaseSnapshot(convener, project!);
    const minorBefore = snapBefore.teamDisplay.find((m) => m.userId === 'u-minor');
    expect(minorBefore).toBeDefined();
    expect(minorBefore?.redactedMinor).toBe(true);
    expect(minorBefore?.name).toBe('Team Member (Under 18)');
    expect(minorBefore?.photoAllowed).toBe(false);

    // Record active GUARDIAN_CONSENT + PUBLIC_SHOWCASE_PHOTO
    await core.admin.recordConsent({
      actor: convener,
      userId: 'u-minor',
      purpose: 'GUARDIAN_CONSENT',
      guardianRef: 'Parent: S. Kulkarni (Signed Form #G-2026-11)',
    });
    await core.admin.recordConsent({
      actor: convener,
      userId: 'u-minor',
      purpose: 'PUBLIC_SHOWCASE_PHOTO',
    });

    const snapAfter = await core.projects.buildShowcaseSnapshot(convener, project!);
    const minorAfter = snapAfter.teamDisplay.find((m) => m.userId === 'u-minor');
    expect(minorAfter?.redactedMinor).toBe(false);
    expect(minorAfter?.photoAllowed).toBe(true);
  });
});
