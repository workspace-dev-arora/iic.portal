export type Role = 'student' | 'mentor' | 'convener';

export type RouteId =
  | 'signin'
  | 'home'
  | 'projects'
  | 'workspace'
  | 'ipr'
  | 'editor'
  | 'review'
  | 'approvals'
  | 'reports'
  | 'audit'
  | 'showcase'
  | 'governance'
  | 'design-system'
  | 'settings';

export interface UserProfile {
  id: string;
  name: string;
  initials: string;
  role: Role;
  roleLabel: string;
  department: string;
  email: string;
  ringClass: string;
  avatarBgClass: string;
  avatarTextClass: string;
}

export interface ProjectFile {
  id: string;
  name: string;
  version: string;
  size: string;
  uploader: string;
  uploadedAt: string;
  scanStatus: 'Clean' | 'Unverified';
  sha256: string;
  kind: 'cad' | 'zip' | 'pdf' | 'doc';
}

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  owner: string;
  completed: boolean;
  verified: boolean;
}

export interface ProjectComment {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorRole: Role;
  timestamp: string;
  text: string;
  sectionTag?: string;
}

export interface InventorConfirmation {
  userId: string;
  name: string;
  initials: string;
  roleTitle: string;
  role: Role;
  status: 'Confirmed' | 'Reviewing' | 'At Draft 2' | 'Pending';
  signedAt?: string;
}

export interface FilingDeadline {
  id: string;
  label: string;
  date: string;
  note: string;
  verified: boolean;
}

export interface DraftSection {
  id: string;
  index: string;
  title: string;
  wordLimit: number;
  isFigCount?: boolean;
  figCount?: number;
  figTarget?: number;
  formatRuleTitle: string;
  formatRuleBody: string;
  goodExample: string;
  badExample: string;
  content: string;
  previousContent?: string;
  advisoryNote: string;
}

export interface AnchoredComment {
  id: string;
  marker: number;
  sectionId: string;
  authorName: string;
  authorInitials: string;
  authorRole: Role;
  timestamp: string;
  status: 'Needs Fig. 1 check' | 'Resolved' | 'Open';
  text: string;
}

export interface ReviewChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface ShowcaseAsset {
  id: string;
  title: string;
  caption: string;
  imageUrl?: string;
  accentBg: string;
  svgKind?: 'sensor' | 'controller' | 'chart';
}

export interface Project {
  id: string;
  code: string;
  shortCode: string;
  title: string;
  shortTitle: string;
  department: 'CSE' | 'ECE' | 'Mech' | 'Biotech' | 'Design' | 'Civil';
  track: 'Patent Track' | 'Copyright Track' | 'Indian Patent · Provisional Track';
  stageNumber: 1 | 2 | 3 | 4 | 5;
  stageLabel: 'Idea' | 'Draft 1' | 'Draft 2' | 'Filing-ready' | 'Filed';
  progressPct: number;
  ipHold: boolean;
  publicShowcase: boolean;
  stalledDays: number;
  updatedLabel: string;
  summary: string;
  publicAbstract?: string;
  impactTags?: string[];
  hasMinorMember?: boolean;
  nextActor: string;
  nextActionTitle: string;
  nextActionDue: string;
  nextActionDays: number;
  nextActionDetail: string;
  leadInventor: string;
  mentorName: string;
  teamIds: string[];
  files: ProjectFile[];
  milestones: ProjectMilestone[];
  comments: ProjectComment[];
  inventors: InventorConfirmation[];
  deadlines: FilingDeadline[];
  lastSeal: {
    fileName: string;
    hash: string;
    timestamp: string;
    label: string;
  };
  draftSections: DraftSection[];
  anchoredComments: AnchoredComment[];
  reviewChecklist: ReviewChecklistItem[];
  showcaseAssets?: ShowcaseAsset[];
}

export interface ApprovalRequest {
  id: string;
  type: 'Public showcase request' | 'IP Hold release' | 'Scope request';
  projectId: string;
  projectCode: string;
  title: string;
  requestedBy: string;
  department: string;
  ago: string;
  description: string;
  status: 'pending' | 'approved' | 'rejected';
  decisionNote?: string;
  scopeToGrant?: {
    roleName: string;
    personName: string;
    scopes: string[];
    days: number;
  };
}

export interface ScopeGrant {
  id: string;
  roleName: string;
  personName: string;
  scopes: string[];
  startDate: string;
  endDate: string;
  status: 'Active' | 'Expiring soon' | 'Revoked';
  expiresLabel?: string;
}

export interface AuditEvent {
  id: string;
  projectCode: string;
  actorName: string;
  actorInitials: string;
  actorRole: Role;
  action: string;
  timestamp: string;
  parentHash: string;
  hash: string;
  details: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  route: RouteId;
  projectId?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
