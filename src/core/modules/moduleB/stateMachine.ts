// Module B.1: Explicit IPR workflow state machine + structural section-level diff.
// Transitions are the ONLY way to change ipr_requests.stage.

import { IprDraft, IprStage, Role } from '../../types';

export type IprTransitionName =
  | 'SUBMIT_IDEA'
  | 'APPROVE_IDEA'
  | 'RETURN_IDEA'
  | 'SUBMIT_DRAFT1'
  | 'ACCEPT_DRAFT1'
  | 'RETURN_DRAFT1'
  | 'SUBMIT_DRAFT2'
  | 'APPROVE_DRAFT2'
  | 'RETURN_DRAFT2'
  | 'MARK_FILING_READY'
  | 'RECORD_FILED'
  | 'CLOSE_REQUEST'
  | 'PUT_ON_HOLD'
  | 'WITHDRAW';

export interface TransitionRule {
  name: IprTransitionName;
  from: readonly IprStage[];
  to: IprStage;
  allowedRoles: readonly Role[];
  guardDescription: string;
}

export const OPEN_IPR_STAGES: readonly IprStage[] = [
  'DRAFT_IDEA',
  'IDEA_SUBMITTED',
  'IDEA_APPROVED',
  'IDEA_RETURNED',
  'DRAFT1_SUBMITTED',
  'DRAFT1_ACCEPTED',
  'DRAFT1_RETURNED',
  'DRAFT2_SUBMITTED',
  'DRAFT2_APPROVED',
  'DRAFT2_RETURNED',
  'FILING_READY',
];

export const IPR_TRANSITION_TABLE: readonly TransitionRule[] = [
  {
    name: 'SUBMIT_IDEA',
    from: ['DRAFT_IDEA', 'IDEA_RETURNED'],
    to: 'IDEA_SUBMITTED',
    allowedRoles: ['STUDENT_OWNER', 'TEAM_MEMBER', 'FACULTY_MENTOR'],
    guardDescription: 'Idea form validates and disclosure questions are answered.',
  },
  {
    name: 'APPROVE_IDEA',
    from: ['IDEA_SUBMITTED'],
    to: 'IDEA_APPROVED',
    allowedRoles: ['IPR_COORDINATOR'],
    guardDescription: 'Route (triage) chosen, expert assigned, and applicant type set.',
  },
  {
    name: 'RETURN_IDEA',
    from: ['IDEA_SUBMITTED'],
    to: 'IDEA_RETURNED',
    allowedRoles: ['IPR_COORDINATOR'],
    guardDescription: 'Comment required.',
  },
  {
    name: 'SUBMIT_DRAFT1',
    from: ['IDEA_APPROVED', 'DRAFT1_RETURNED'],
    to: 'DRAFT1_SUBMITTED',
    allowedRoles: ['STUDENT_OWNER', 'TEAM_MEMBER', 'FACULTY_MENTOR'],
    guardDescription: 'Template validation passes with zero blocking errors.',
  },
  {
    name: 'ACCEPT_DRAFT1',
    from: ['DRAFT1_SUBMITTED'],
    to: 'DRAFT1_ACCEPTED',
    allowedRoles: ['IP_EXPERT', 'IPR_COORDINATOR'],
    guardDescription: 'Stage checklist complete.',
  },
  {
    name: 'RETURN_DRAFT1',
    from: ['DRAFT1_SUBMITTED'],
    to: 'DRAFT1_RETURNED',
    allowedRoles: ['IP_EXPERT', 'IPR_COORDINATOR'],
    guardDescription: 'Comment required.',
  },
  {
    name: 'SUBMIT_DRAFT2',
    from: ['DRAFT1_ACCEPTED', 'DRAFT2_RETURNED'],
    to: 'DRAFT2_SUBMITTED',
    allowedRoles: ['STUDENT_OWNER', 'TEAM_MEMBER', 'FACULTY_MENTOR'],
    guardDescription: 'Template validation passes; patent route requires a prior-art record.',
  },
  {
    name: 'APPROVE_DRAFT2',
    from: ['DRAFT2_SUBMITTED'],
    to: 'DRAFT2_APPROVED',
    allowedRoles: ['IP_EXPERT', 'IPR_COORDINATOR'],
    guardDescription: 'Both Expert AND IPR Coordinator approvals must be recorded.',
  },
  {
    name: 'RETURN_DRAFT2',
    from: ['DRAFT2_SUBMITTED'],
    to: 'DRAFT2_RETURNED',
    allowedRoles: ['IP_EXPERT', 'IPR_COORDINATOR'],
    guardDescription: 'Comment required.',
  },
  {
    name: 'MARK_FILING_READY',
    from: ['DRAFT2_APPROVED'],
    to: 'FILING_READY',
    allowedRoles: ['IPR_COORDINATOR'],
    guardDescription: 'Every inventor/author confirmed and dossier built.',
  },
  {
    name: 'RECORD_FILED',
    from: ['FILING_READY'],
    to: 'FILED',
    allowedRoles: ['IPR_COORDINATOR', 'STUDENT_OWNER'],
    guardDescription: 'Official application/diary number and filing date recorded.',
  },
  {
    name: 'CLOSE_REQUEST',
    from: ['FILED'],
    to: 'CLOSED',
    allowedRoles: ['IPR_COORDINATOR'],
    guardDescription: 'Final status (granted/registered/withdrawn/abandoned) recorded.',
  },
  {
    name: 'PUT_ON_HOLD',
    from: OPEN_IPR_STAGES,
    to: 'ON_HOLD',
    allowedRoles: ['IPR_COORDINATOR', 'STUDENT_OWNER'],
    guardDescription: 'Reason required; keeps IP Hold active.',
  },
  {
    name: 'WITHDRAW',
    from: OPEN_IPR_STAGES,
    to: 'WITHDRAWN',
    allowedRoles: ['IPR_COORDINATOR', 'STUDENT_OWNER'],
    guardDescription: 'Reason required.',
  },
];

export function findTransitionRule(name: IprTransitionName): TransitionRule | undefined {
  return IPR_TRANSITION_TABLE.find((t) => t.name === name);
}

export function isTransitionLegal(from: IprStage, name: IprTransitionName): boolean {
  const rule = findTransitionRule(name);
  return Boolean(rule && rule.from.includes(from));
}

export interface SectionDiff {
  sectionKey: string;
  changed: boolean;
  previousText: string;
  currentText: string;
  tokens: Array<{ type: 'same' | 'added' | 'removed'; text: string }>;
}

// Section-level structural word diff between two immutable draft versions.
export function diffDraftVersions(previous: IprDraft | null, current: IprDraft): SectionDiff[] {
  const keys = Array.from(
    new Set([
      ...Object.keys(previous?.contentJson ?? {}),
      ...Object.keys(current.contentJson),
    ])
  );

  return keys.map((key) => {
    const prevText = previous?.contentJson[key] ?? '';
    const currText = current.contentJson[key] ?? '';
    if (prevText === currText) {
      return {
        sectionKey: key,
        changed: false,
        previousText: prevText,
        currentText: currText,
        tokens: prevText ? [{ type: 'same', text: prevText }] : [],
      };
    }

    const a = prevText.split(/\s+/).filter(Boolean);
    const b = currText.split(/\s+/).filter(Boolean);
    const dp: number[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    const tokens: SectionDiff['tokens'] = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        tokens.push({ type: 'same', text: a[i] });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        tokens.push({ type: 'removed', text: a[i] });
        i += 1;
      } else {
        tokens.push({ type: 'added', text: b[j] });
        j += 1;
      }
    }
    while (i < a.length) tokens.push({ type: 'removed', text: a[i++] });
    while (j < b.length) tokens.push({ type: 'added', text: b[j++] });

    return {
      sectionKey: key,
      changed: true,
      previousText: prevText,
      currentText: currText,
      tokens,
    };
  });
}
