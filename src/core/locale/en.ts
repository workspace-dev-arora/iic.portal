// Centralized locale strings (en) structured so Hindi / regional languages can be added cleanly.
export const LOCALE_EN = {
  appName: 'IIC Launchpad',
  tagline: 'Institution’s Innovation Council · Project & IPR Portal',
  disclaimers: {
    evidenceOnly:
      'SHA-256 hashes and timestamps are maintained as an internal tamper-evident record and do not by themselves constitute legal proof of invention or priority.',
    starterFormat: 'Starter format — replace with college-approved formats before production filing.',
    legalReviewRequired: 'Researched 19 Nov 2026 from public/secondary sources — verify with legal counsel before filing.',
    noGracePeriod:
      'India has no general grace period for prior public disclosure. Keep patentable work in IP Hold until a provisional or complete specification is filed.',
    softwareSection3k:
      'Indian patent law excludes computer programs and algorithms "as such" (s.3(k)). State the concrete technical problem and technical effect; pure code is often better suited for copyright.',
    codeDepositWarning:
      'Software copyright deposits (first 10 and last 10 pages, or full code if under 20 pages) cannot be redacted under the researched rule. Consider patent or trade-secret discussion first.',
    dpdpNotice:
      'Personal data is processed strictly for campus innovation tracking and IP workflow governance under DPDP Rules 2025 (placeholder retention schedule; subject to counsel review).',
  },
  stages: {
    DRAFT_IDEA: 'Idea Draft',
    IDEA_SUBMITTED: 'Idea Submitted',
    IDEA_APPROVED: 'Idea Approved',
    IDEA_RETURNED: 'Idea Returned',
    DRAFT1_SUBMITTED: 'Draft 1 Submitted',
    DRAFT1_ACCEPTED: 'Draft 1 Accepted',
    DRAFT1_RETURNED: 'Draft 1 Returned',
    DRAFT2_SUBMITTED: 'Draft 2 Submitted',
    DRAFT2_APPROVED: 'Draft 2 Approved',
    DRAFT2_RETURNED: 'Draft 2 Returned',
    FILING_READY: 'Filing-Ready',
    FILED: 'Filed',
    CLOSED: 'Closed',
    ON_HOLD: 'On Hold',
    WITHDRAWN: 'Withdrawn',
  },
  visibility: {
    PRIVATE: 'Private (Team & Mentor)',
    INSTITUTE: 'Institute Only',
    PUBLIC_SHOWCASE: 'Public Showcase',
  },
  labels: {
    ipHold: 'IP Hold · Protected until filing',
    minorProtected: 'Team Member (Under 18) — Name hidden pending guardian consent',
  },
} as const;

export type LocaleDict = typeof LOCALE_EN;
