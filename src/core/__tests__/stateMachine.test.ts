import { describe, expect, it } from 'vitest';
import { createCoreContainer } from '../container';
import { IPR_TRANSITION_TABLE, isTransitionLegal } from '../modules/moduleB/stateMachine';

describe('IPR workflow state machine, dual approval, confirmation gate & idempotency', () => {
  it('contains all 14 PRD/TRD transitions and rejects illegal stage jumps', () => {
    expect(IPR_TRANSITION_TABLE).toHaveLength(14);
    expect(isTransitionLegal('DRAFT_IDEA', 'SUBMIT_IDEA')).toBe(true);
    expect(isTransitionLegal('DRAFT_IDEA', 'APPROVE_DRAFT2')).toBe(false);
    expect(isTransitionLegal('DRAFT1_SUBMITTED', 'RECORD_FILED')).toBe(false);
    expect(isTransitionLegal('FILING_READY', 'PUT_ON_HOLD')).toBe(true);
  });

  it('runs a complete Patent/Copyright transition sequence enforcing dual Draft 2 approval, inventor confirmation, and Idempotency-Key replay', async () => {
    const core = createCoreContainer({ adapterMode: 'IN_MEMORY' });
    await core.ready;

    const owner = await core.auth.buildActor('u-aarav', false);
    const coord = await core.auth.buildActor('u-ipr-coord', true);
    const expert = await core.auth.buildActor('u-expert', true);

    // Use proj-route (not yet IP-held) to start a clean Copyright request
    const created = await core.ipr.createIprRequest({
      actor: owner,
      projectId: 'proj-route',
      type: 'COPYRIGHT',
      ideaForm: {
        type: 'COPYRIGHT',
        title: 'Shuttle Demand Router Software',
        problem: 'Unbalanced campus shuttle wait times.',
        existingSolutions: 'Static fixed timetable.',
        whatIsNew: 'Occupancy-driven dispatch scheduler.',
        howItWorks: 'Counts boarding events and recalculates loop headways.',
        developmentStage: 'PROTOTYPE',
        fundingOrSponsor: 'IIC Seed Fund',
        ownershipDeclaration: 'Student authored with institute consent.',
        collegeResourcesUsed: 'CSE lab server',
        facultyGuideId: 'u-kavita',
        applicantTypeRequest: 'INSTITUTE',
        priorPublicDisclosures: [],
        hasPriorDisclosure: false,
        isSoftwareRelated: true,
        softwareTechnicalProblem: 'Minimizing peak stop wait variance.',
        softwareTechnicalEffect: 'Cuts idle battery draw by 18%.',
      },
    });

    // Reject illegal skip directly to RECORD_FILED
    await expect(
      core.ipr.transition({
        actor: coord,
        requestId: created.id,
        transitionName: 'RECORD_FILED',
        payload: { officialNumber: 'SW-999', filedOn: '2026-12-20' },
      })
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    // Submit Idea with Idempotency-Key; replay must NOT duplicate audit events
    const beforeAudit = (await core.repos.auditEvents.list()).length;
    const first = await core.ipr.transition({
      actor: owner,
      requestId: created.id,
      transitionName: 'SUBMIT_IDEA',
      idempotencyKey: 'idem-submit-idea-1',
    });
    const replay = await core.ipr.transition({
      actor: owner,
      requestId: created.id,
      transitionName: 'SUBMIT_IDEA',
      idempotencyKey: 'idem-submit-idea-1',
    });
    expect(first.request.stage).toBe('IDEA_SUBMITTED');
    expect(replay.replayed).toBe(true);
    expect((await core.repos.auditEvents.list()).length).toBe(beforeAudit + 1);

    // Approve Idea (assigns expert & creates explicit grant)
    const approvedIdea = await core.ipr.transition({
      actor: coord,
      requestId: created.id,
      transitionName: 'APPROVE_IDEA',
      payload: {
        triageOutcome: 'COPYRIGHT',
        expertId: 'u-expert',
        applicantType: 'INSTITUTE',
      },
    });
    expect(approvedIdea.request.stage).toBe('IDEA_APPROVED');

    // Draft 1 creation, fill all required fields, validate & submit
    const d1 = await core.ipr.getOrCreateWorkingDraft(owner, created.id, 1);
    await core.ipr.saveDraftContent({
      actor: owner,
      draftId: d1.id,
      expectedOptimisticVersion: d1.optimisticVersion,
      contentJson: {
        applicant_details: 'Sahyadri Institute; Shuttle Router v1.0',
        statement_particulars: 'Literary computer software work.',
        work_category: 'Literary / Software',
        language: 'TypeScript',
        publication_status: 'Unpublished',
        author_details: 'Aarav Mehta (100%)',
        ownership: 'Authors consent to institute filing under policy.',
        deposit_description: 'total_pages: 18, included_pages: 18',
      },
    });
    const sub1 = await core.ipr.transition({
      actor: owner,
      requestId: created.id,
      transitionName: 'SUBMIT_DRAFT1',
    });
    expect(sub1.request.stage).toBe('DRAFT1_SUBMITTED');

    // Accept Draft 1 by assigned expert (must refresh actor to pick up auto-grant)
    const expertRefreshed = await core.auth.buildActor('u-expert', true);
    await expect(
      core.ipr.transition({
        actor: expertRefreshed,
        requestId: created.id,
        transitionName: 'ACCEPT_DRAFT1',
        payload: { checklistJson: { format: false } },
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    const acc1 = await core.ipr.transition({
      actor: expertRefreshed,
      requestId: created.id,
      transitionName: 'ACCEPT_DRAFT1',
      payload: { checklistJson: { format: true, ownership: true }, comment: 'Looks solid' },
    });
    expect(acc1.request.stage).toBe('DRAFT1_ACCEPTED');

    // Draft 2 create, populate, submit
    const d2 = await core.ipr.getOrCreateWorkingDraft(owner, created.id, 2);
    await core.ipr.saveDraftContent({
      actor: owner,
      draftId: d2.id,
      expectedOptimisticVersion: d2.optimisticVersion,
      contentJson: {
        final_deposit: 'total_pages: 18, included_pages: 18',
        further_particulars: 'Original work by team.',
        author_noc: 'Signed NOC attached.',
      },
    });
    await core.ipr.transition({
      actor: owner,
      requestId: created.id,
      transitionName: 'SUBMIT_DRAFT2',
    });

    // Dual approval gate: Expert alone keeps stage at DRAFT2_SUBMITTED
    const firstApproval = await core.ipr.transition({
      actor: expertRefreshed,
      requestId: created.id,
      transitionName: 'APPROVE_DRAFT2',
      payload: { comment: 'Expert approved' },
    });
    expect(firstApproval.request.stage).toBe('DRAFT2_SUBMITTED');
    expect(firstApproval.request.draft2ExpertApproved).toBe(true);
    expect(firstApproval.request.draft2CoordinatorApproved).toBe(false);

    // Coordinator second approval advances to DRAFT2_APPROVED
    const secondApproval = await core.ipr.transition({
      actor: coord,
      requestId: created.id,
      transitionName: 'APPROVE_DRAFT2',
      payload: { comment: 'Coordinator approved' },
    });
    expect(secondApproval.request.stage).toBe('DRAFT2_APPROVED');

    // Gate: cannot mark FILING_READY until every inventor confirms!
    await expect(
      core.ipr.transition({
        actor: coord,
        requestId: created.id,
        transitionName: 'MARK_FILING_READY',
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    const inventors = (await core.repos.iprInventors.list()).filter((i) => i.requestId === created.id);
    for (const inv of inventors) {
      await core.ipr.confirmInventor({
        actor: coord,
        requestId: created.id,
        inventorId: inv.id,
      });
    }

    const ready = await core.ipr.transition({
      actor: coord,
      requestId: created.id,
      transitionName: 'MARK_FILING_READY',
    });
    expect(ready.request.stage).toBe('FILING_READY');
    expect(ready.request.dossierHash).toBeTruthy();

    const filed = await core.ipr.transition({
      actor: coord,
      requestId: created.id,
      transitionName: 'RECORD_FILED',
      payload: { officialNumber: 'SW-2026-55001', filedOn: '2026-12-20' },
    });
    expect(filed.request.stage).toBe('FILED');

    const closed = await core.ipr.transition({
      actor: coord,
      requestId: created.id,
      transitionName: 'CLOSE_REQUEST',
      payload: { postFilingStatus: 'REGISTERED' },
    });
    expect(closed.request.stage).toBe('CLOSED');
  });
});
