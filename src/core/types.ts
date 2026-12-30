// Complete framework-free relational data model for the IIC Innovation and IPR Portal.
// Mirrors PostgreSQL/Firestore schema; every persisted record carries BaseEntity fields.

export type Role =
  | 'STUDENT_OWNER'
  | 'TEAM_MEMBER'
  | 'FACULTY_MENTOR'
  | 'INNOVATION_HEAD'
  | 'IPR_COORDINATOR'
  | 'IP_EXPERT'
  | 'CONVENER'
  | 'VICE_PRESIDENT'
  | 'PRESIDENT'
  | 'SUPER_ADMIN';

export type ProjectRole = 'OWNER' | 'CONTRIBUTOR' | 'VIEWER' | 'MENTOR';

export type ScopeType = 'INSTITUTE' | 'DEPARTMENT' | 'THEME' | 'PROJECT';

export type DobBand = 'UNDER_18' | '18_PLUS';

export type UserStatus = 'ACTIVE' | 'INVITED' | 'DEACTIVATED';

export type ProjectStatus = 'IDEA' | 'BUILDING' | 'PROTOTYPE' | 'COMPLETED';

export type Visibility = 'PRIVATE' | 'INSTITUTE' | 'PUBLIC_SHOWCASE';

export type ScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED' | 'QUARANTINED_CONFIDENTIAL';

export type IprType = 'PATENT' | 'COPYRIGHT';

export type TriageOutcome = 'PATENT' | 'COPYRIGHT' | 'TRADE_SECRET' | 'NOT_ELIGIBLE';

export type ApplicantType = 'STUDENT' | 'INSTITUTE' | 'JOINT';

export type IprStage =
  | 'DRAFT_IDEA'
  | 'IDEA_SUBMITTED'
  | 'IDEA_APPROVED'
  | 'IDEA_RETURNED'
  | 'DRAFT1_SUBMITTED'
  | 'DRAFT1_ACCEPTED'
  | 'DRAFT1_RETURNED'
  | 'DRAFT2_SUBMITTED'
  | 'DRAFT2_APPROVED'
  | 'DRAFT2_RETURNED'
  | 'FILING_READY'
  | 'FILED'
  | 'CLOSED'
  | 'ON_HOLD'
  | 'WITHDRAWN';

export type PostFilingStatus =
  | 'FILED'
  | 'PUBLISHED'
  | 'EXAMINATION_REPORT'
  | 'OBJECTION'
  | 'GRANTED'
  | 'REGISTERED'
  | 'WITHDRAWN'
  | 'ABANDONED';

export type SectionFieldType =
  | 'RICH_TEXT'
  | 'SHORT_TEXT'
  | 'LIST'
  | 'FIGURE'
  | 'TABLE'
  | 'DATE'
  | 'CHOICE';

export type ValidationSeverity = 'BLOCKING' | 'ADVISORY';

export type VerificationStatus =
  | 'LAW_FIRM_SOURCE'
  | 'OFFICIAL_FAQ'
  | 'UNVERIFIED'
  | 'CONFLICTING';

export type ApprovalType =
  | 'SHOWCASE'
  | 'IP_RELEASE'
  | 'EXTERNAL_COLLABORATOR'
  | 'SCOPE_REQUEST';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type ConsentPurpose =
  | 'DPDP_NOTICE'
  | 'TERMS_OF_USE'
  | 'PUBLIC_SHOWCASE_NAME'
  | 'PUBLIC_SHOWCASE_PHOTO'
  | 'MESSAGING_EMAIL'
  | 'GUARDIAN_CONSENT';

export type ErasureRequestType = 'ACCESS' | 'CORRECTION' | 'ERASURE';

export type IicCategory = 'IIC_CALENDAR' | 'MIC_DRIVEN' | 'CELEBRATION' | 'SELF_DRIVEN';

export interface BaseEntity {
  id: string;
  instituteId: string;
  createdAt: string; // ISO-8601 UTC
  updatedAt: string; // ISO-8601 UTC
  createdBy: string;
}

export interface Institute extends BaseEntity {
  name: string;
  code: string;
  allowedEmailDomains: string[];
  currentIicCycle: string;
  stalledThresholdDays: number;
  signatureMethod: 'IN_APP_HASH' | 'SIGNED_PDF_UPLOAD';
  retentionConfig: RetentionSchedule;
}

export interface RetentionSchedule {
  activeProjectsYearsAfterEnrollment: number;
  iprRecordsYearsAfterClose: number;
  auditLogsMinDays: number;
  evidenceExportsDays: number;
  dpdpRequestResponseDays: number;
  note: string;
}

export interface Department extends BaseEntity {
  name: string;
  code: string;
}

export interface Theme extends BaseEntity {
  name: string;
  code: string;
  description: string;
}

export interface User extends BaseEntity {
  email: string;
  name: string;
  initials: string;
  departmentId: string;
  status: UserStatus;
  dobBand: DobBand;
  isExternal: boolean;
  mfaVerified: boolean;
  deletedAt: string | null;
  authSubject: string;
}

export interface RoleAssignment extends BaseEntity {
  userId: string;
  role: Role;
  scopeType: ScopeType;
  scopeId: string;
  startsOn: string; // IST calendar date YYYY-MM-DD
  endsOn: string | null; // IST calendar date YYYY-MM-DD (default 31 Aug of IIC cycle)
  grantedBy: string;
  reason?: string;
}

export interface Grant extends BaseEntity {
  granteeId: string;
  resourceType: 'IPR_REQUEST' | 'IPR_DRAFT' | 'PROJECT';
  resourceId: string;
  permission: 'ipr.draft.read' | 'ipr.draft.write' | 'ipr.review' | 'attorney.view';
  expiresAt: string; // ISO-8601 UTC
  grantedBy: string;
  reason: string;
  isBreakGlass: boolean;
}

export interface SessionActor {
  user: User;
  roleAssignments: RoleAssignment[];
  projectRoles: Record<string, ProjectRole>; // projectId -> ProjectRole
  grants: Grant[];
  mfaClaim: boolean;
  sessionId: string;
  ip: string;
}

export interface ShowcaseSnapshot {
  approvedAt: string;
  approvedBy: string;
  title: string;
  abstract: string;
  themeId: string;
  themeName: string;
  departmentName: string;
  tags: string[];
  approvedImages: Array<{ fileId: string; fileName: string; caption: string; url?: string }>;
  teamDisplay: Array<{
    userId: string;
    name: string;
    role: ProjectRole;
    redactedMinor: boolean;
    photoAllowed: boolean;
  }>;
}

export interface Project extends BaseEntity {
  code: string;
  title: string;
  abstract: string;
  domain: string;
  themeId: string;
  sdgTags: string[];
  techTags: string[];
  departmentId: string;
  academicYear: string;
  status: ProjectStatus;
  visibility: Visibility;
  ipHold: boolean;
  ipHoldReleasedAt: string | null;
  ipHoldReleaseNumber: string | null;
  gitUrl: string | null;
  gitVisibility: 'UNKNOWN' | 'PUBLIC' | 'PRIVATE';
  archived: boolean;
  archivedAt: string | null;
  lastActivityAt: string; // ISO-8601 UTC
  stalled: boolean;
  showcaseSnapshot: ShowcaseSnapshot | null;
  deletedAt: string | null;
}

export interface ProjectMember extends BaseEntity {
  projectId: string;
  userId: string;
  projectRole: ProjectRole;
  isExternal: boolean;
  ownerApproved: boolean;
  mentorApproved: boolean;
  active: boolean;
  removedAt: string | null;
}

export interface Milestone extends BaseEntity {
  projectId: string;
  title: string;
  ownerId: string;
  dueDate: string; // IST calendar date YYYY-MM-DD
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  mentorReviewed: boolean;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface Comment extends BaseEntity {
  projectId: string;
  refType: 'PROJECT' | 'FILE' | 'MILESTONE' | 'DRAFT';
  refId: string;
  authorId: string;
  body: string;
  mentions: string[];
  // Anchored comment metadata (for Draft reviews)
  draftVersionId?: string;
  sectionKey?: string;
  charStart?: number;
  charEnd?: number;
  resolved?: boolean;
}

export interface FileRecord extends BaseEntity {
  ownerType: 'PROJECT' | 'IPR_REQUEST';
  ownerId: string;
  projectId: string;
  name: string;
  currentVersionId: string | null;
  quarantinedFlaggedBy: string | null;
  quarantineReason: string | null;
}

export interface FileVersion extends BaseEntity {
  fileId: string;
  projectId: string;
  versionNo: number;
  storageKey: string;
  size: number;
  mime: string;
  sha256: string;
  uploaderId: string;
  scanStatus: ScanStatus;
  scanDetail: string;
  uploadedAt: string; // UTC ISO
  restoredFromVersionId: string | null;
}

export interface PublicDisclosureEntry {
  channel: 'PUBLIC_REPO' | 'REPORT' | 'PAPER' | 'POSTER' | 'COMPETITION' | 'OTHER';
  date: string; // IST calendar date YYYY-MM-DD
  venue: string;
  details: string;
}

export interface IdeaFormData {
  type: IprType;
  title: string;
  problem: string;
  existingSolutions: string;
  whatIsNew: string;
  howItWorks: string;
  developmentStage: ProjectStatus;
  fundingOrSponsor: string;
  ownershipDeclaration: string;
  collegeResourcesUsed: string;
  facultyGuideId: string;
  applicantTypeRequest: ApplicantType;
  priorPublicDisclosures: PublicDisclosureEntry[];
  hasPriorDisclosure: boolean;
  isSoftwareRelated: boolean;
  softwareTechnicalProblem?: string;
  softwareTechnicalEffect?: string;
}

export interface PriorArtRecord {
  queries: string[];
  sourcesSearched: string[];
  searchedOn: string; // IST calendar date YYYY-MM-DD
  findings: string;
  externalLinks: string[];
}

export interface IprRequest extends BaseEntity {
  code: string;
  projectId: string;
  departmentId: string;
  themeId: string;
  type: IprType;
  triageOutcome: TriageOutcome | null;
  stage: IprStage;
  status: 'OPEN' | 'ON_HOLD' | 'CLOSED' | 'WITHDRAWN';
  applicantType: ApplicantType;
  templateVersionId: string;
  expertId: string | null;
  officialNumber: string | null;
  filedOn: string | null; // IST calendar date YYYY-MM-DD
  postFilingStatus: PostFilingStatus | null;
  holdReason: string | null;
  ideaForm: IdeaFormData;
  disclosureFlagged: boolean;
  priorArt: PriorArtRecord | null;
  draft2ExpertApproved: boolean;
  draft2CoordinatorApproved: boolean;
  dossierHash: string | null;
  dossierGeneratedAt: string | null;
  dossierHtml: string | null;
}

export interface IprInventor extends BaseEntity {
  requestId: string;
  userId: string | null;
  externalName: string | null;
  externalEmail: string | null;
  contribution: string;
  confirmedAt: string | null; // UTC ISO
  confirmedHash: string | null;
  signatureMethod: 'IN_APP_HASH' | 'SIGNED_PDF_UPLOAD';
}

export interface ValidationIssue {
  validator: string;
  sectionKey: string;
  severity: ValidationSeverity;
  message: string;
}

export interface ValidationResult {
  passed: boolean; // true when zero BLOCKING issues
  blockingCount: number;
  advisoryCount: number;
  issues: ValidationIssue[];
  counts: Record<string, { words: number; chars: number }>;
  checkedAt: string;
}

export interface DraftFigure {
  figureNo: number;
  fileId: string;
  caption: string;
  sha256: string;
}

export interface IprDraft extends BaseEntity {
  requestId: string;
  projectId: string;
  draftNo: 1 | 2;
  versionNo: number;
  templateVersionId: string;
  contentJson: Record<string, string>;
  figures: DraftFigure[];
  contentHash: string | null; // SHA-256 over canonical content + figures
  submittedAt: string | null;
  locked: boolean;
  optimisticVersion: number;
  lastValidation: ValidationResult | null;
}

export interface IprReview extends BaseEntity {
  requestId: string;
  draftId: string;
  reviewerId: string;
  reviewerRole: Role;
  checklistJson: Record<string, boolean>;
  decision: 'ACCEPT' | 'APPROVE' | 'RETURN' | 'RECOMMEND';
  comment: string;
}

export interface TemplateSection {
  key: string;
  label: string;
  type: SectionFieldType;
  required: boolean;
  maxWords?: number;
  maxChars?: number;
  helpText: string;
  goodExample: string;
  badExample: string;
  sourceRef: string;
  validators: string[];
  choices?: string[];
}

export interface TemplateVersion extends BaseEntity {
  templateKey: string;
  filingType: IprType;
  stage: 1 | 2; // Draft 1 or Draft 2
  version: number;
  title: string;
  notice: string; // e.g. "Starter format, replace with college formats"
  sections: TemplateSection[];
  effectiveFrom: string; // IST calendar date
  effectiveTo: string | null;
  published: boolean;
  publishedAt: string | null;
}

export interface DeadlineRule extends BaseEntity {
  filingType: IprType;
  triggerEvent: 'PROVISIONAL_FILED' | 'APPLICATION_FILED' | 'FIRST_EXAMINATION_REPORT' | 'DIARY_NUMBER_ISSUED';
  offsetValue: number;
  offsetUnit: 'DAYS' | 'MONTHS' | 'YEARS';
  label: string;
  sourceUrl: string;
  lastVerifiedOn: string; // IST calendar date YYYY-MM-DD
  verificationStatus: VerificationStatus;
  notes: string;
}

export interface FeeRule extends BaseEntity {
  filingType: IprType;
  formCode: string;
  applicantTier: 'NATURAL_PERSON_OR_EDU' | 'OTHER' | 'GOODS_ARTISTIC' | 'NO_FEE';
  amountInr: number;
  label: string;
  sourceUrl: string;
  lastVerifiedOn: string; // IST calendar date YYYY-MM-DD
  verificationStatus: VerificationStatus;
  notes: string;
}

export interface ComputedDeadline {
  ruleId: string;
  label: string;
  dueDate: string; // IST calendar date YYYY-MM-DD
  daysRemaining: number;
  overdue: boolean;
  reminderBucket: 30 | 14 | 3 | 0 | null;
  stale: boolean;
  verificationStatus: VerificationStatus;
  sourceUrl: string;
  lastVerifiedOn: string;
}

export interface RubricConfig extends BaseEntity {
  cycle: string; // e.g. "2026-27"
  active: boolean;
  yearStart: string; // "2026-09-01"
  yearEnd: string; // "2027-08-31"
  quarters: Array<{ name: 'Q1' | 'Q2' | 'Q3' | 'Q4'; start: string; end: string }>;
  categories: Array<{ code: IicCategory; label: string; weightPct: number }>;
  notes: string;
}

export interface Approval extends BaseEntity {
  type: ApprovalType;
  subjectId: string; // projectId, memberId, or requestId
  projectId: string | null;
  departmentId: string | null;
  themeId: string | null;
  title: string;
  description: string;
  requestedBy: string;
  approverRole: Role;
  status: ApprovalStatus;
  comment: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  payload: Record<string, unknown>;
}

export interface AuditEvent extends BaseEntity {
  actorId: string;
  actorName: string;
  actorRole: Role | 'SYSTEM';
  action: string;
  recordType: string;
  recordId: string;
  at: string; // UTC ISO
  ip: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  prevHash: string;
  hash: string;
  anonymised?: boolean;
}

export interface ConsentRecord extends BaseEntity {
  userId: string;
  purpose: ConsentPurpose;
  guardianRef: string | null;
  givenAt: string; // UTC ISO
  withdrawnAt: string | null;
  policyVersion: string;
}

export interface DataPrincipalRequest extends BaseEntity {
  userId: string;
  type: ErasureRequestType;
  details: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
  dueBy: string; // IST calendar date (90-day DPDP clock)
  resolvedAt: string | null;
}

export interface NotificationRecord extends BaseEntity {
  userId: string;
  type:
    | 'PROJECT_MEMBER_ADDED'
    | 'COMMENT_MENTION'
    | 'IPR_STAGE_CHANGED'
    | 'REVIEW_OVERDUE'
    | 'FILING_DEADLINE'
    | 'SCOPE_EXPIRING'
    | 'SHOWCASE_APPROVAL_NEEDED'
    | 'SECURITY_BREAK_GLASS'
    | 'FILE_QUARANTINED'
    | 'GIT_PUBLIC_WARNING';
  title: string;
  body: string;
  mandatory: boolean; // IPR stage changes & deadline reminders cannot be disabled
  read: boolean;
  emailQueued: boolean;
  refType?: string;
  refId?: string;
}

export interface NotificationPreference extends BaseEntity {
  userId: string;
  emailComments: boolean;
  emailWeeklyDigest: boolean;
  emailScopeWarnings: boolean;
  // Note: emailIprStageChanges and emailDeadlines are always forced true.
}

export interface JobRun extends BaseEntity {
  jobName:
    | 'scan_file'
    | 'build_dossier'
    | 'build_export'
    | 'deadline_reminders'
    | 'review_sla'
    | 'stalled_projects'
    | 'scope_expiry'
    | 'git_visibility_check'
    | 'audit_chain_verify'
    | 'retention_review';
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  summary: string;
  details: Record<string, unknown>;
}

export interface EvidenceExport extends BaseEntity {
  kind: 'EVIDENCE_PACK' | 'YUKTI_PROJECT' | 'AUDIT_CSV';
  cycle: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'ALL';
  category: IicCategory | 'ALL';
  generatedBy: string;
  filters: Record<string, unknown>;
  expiresAt: string; // 30 days after generation
  rowCount: number;
  pdfHtml: string;
  csvContent: string;
  sha256: string;
}

export interface IdempotencyRecord {
  key: string;
  actorId: string;
  action: string;
  resultJson: string;
  createdAt: string;
}

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: unknown;
  requestId: string;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  totalInScope: number;
}

export interface DomainEvent {
  type:
    | 'project.visibility_changed'
    | 'ipr.stage_changed'
    | 'file.scan_completed'
    | 'deadline.due';
  at: string;
  instituteId: string;
  actorId: string;
  payload: Record<string, unknown>;
}
