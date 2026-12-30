import {
  Approval,
  AuditEvent,
  Comment,
  ConsentRecord,
  DataPrincipalRequest,
  DeadlineRule,
  Department,
  EvidenceExport,
  FeeRule,
  FileRecord,
  FileVersion,
  Grant,
  IdempotencyRecord,
  Institute,
  IprDraft,
  IprInventor,
  IprRequest,
  IprReview,
  JobRun,
  Milestone,
  NotificationPreference,
  NotificationRecord,
  Project,
  ProjectMember,
  RoleAssignment,
  RubricConfig,
  TemplateVersion,
  Theme,
  User,
} from '../types';

export interface BaseRepository<T extends { id: string }> {
  getById(id: string): Promise<T | null>;
  list(): Promise<T[]>;
  insert(item: T): Promise<T>;
  update(item: T): Promise<T>;
  delete(id: string): Promise<void>;
}

export interface ProjectRepository extends BaseRepository<Project> {
  searchByText(instituteId: string, query: string): Promise<Project[]>;
  listByDepartmentAndStatus(instituteId: string, departmentId?: string, status?: Project['status']): Promise<Project[]>;
  softDelete(id: string, deletedAt: string): Promise<void>;
  hardDeleteForErasure(id: string): Promise<void>;
}

export interface UserRepository extends BaseRepository<User> {
  getByEmail(instituteId: string, email: string): Promise<User | null>;
  softDelete(id: string, deletedAt: string): Promise<void>;
  hardDeleteForErasure(id: string): Promise<void>;
}

export interface FileVersionRepository {
  getById(id: string): Promise<FileVersion | null>;
  listByFile(fileId: string): Promise<FileVersion[]>;
  listByProject(projectId: string): Promise<FileVersion[]>;
  list(): Promise<FileVersion[]>;
  insert(item: FileVersion): Promise<FileVersion>;
  // Explicitly throws: file_versions are insert-only.
  update(_item: FileVersion): Promise<never>;
  delete(_id: string): Promise<never>;
}

export interface IprDraftRepository {
  getById(id: string): Promise<IprDraft | null>;
  listByRequest(requestId: string): Promise<IprDraft[]>;
  list(): Promise<IprDraft[]>;
  insert(item: IprDraft): Promise<IprDraft>;
  // Throws IMMUTABLE_RECORD if existing record is locked.
  update(item: IprDraft): Promise<IprDraft>;
  delete(_id: string): Promise<never>;
}

export interface AuditEventRepository {
  getLatest(instituteId: string): Promise<AuditEvent | null>;
  listByInstitute(instituteId: string): Promise<AuditEvent[]>;
  list(): Promise<AuditEvent[]>;
  insert(item: AuditEvent): Promise<AuditEvent>;
  // Explicitly throws: audit_events are append-only.
  update(_item: AuditEvent): Promise<never>;
  delete(_id: string): Promise<never>;
  // Only used by DPDP erasure job to anonymize personal fields while keeping hash chain note.
  anonymiseActorForErasure(userId: string): Promise<number>;
}

export interface IprRequestRepository extends BaseRepository<IprRequest> {
  listByStageAndExpert(instituteId: string, stage?: IprRequest['stage'], expertId?: string): Promise<IprRequest[]>;
  listByProject(projectId: string): Promise<IprRequest[]>;
}

export interface RepositoryBundle {
  institutes: BaseRepository<Institute>;
  departments: BaseRepository<Department>;
  themes: BaseRepository<Theme>;
  users: UserRepository;
  roleAssignments: BaseRepository<RoleAssignment>;
  grants: BaseRepository<Grant>;
  projects: ProjectRepository;
  projectMembers: BaseRepository<ProjectMember>;
  milestones: BaseRepository<Milestone>;
  comments: BaseRepository<Comment>;
  files: BaseRepository<FileRecord>;
  fileVersions: FileVersionRepository;
  iprRequests: IprRequestRepository;
  iprInventors: BaseRepository<IprInventor>;
  iprDrafts: IprDraftRepository;
  iprReviews: BaseRepository<IprReview>;
  templateVersions: BaseRepository<TemplateVersion>;
  deadlineRules: BaseRepository<DeadlineRule>;
  feeRules: BaseRepository<FeeRule>;
  rubricConfigs: BaseRepository<RubricConfig>;
  approvals: BaseRepository<Approval>;
  auditEvents: AuditEventRepository;
  consents: BaseRepository<ConsentRecord>;
  dataPrincipalRequests: BaseRepository<DataPrincipalRequest>;
  notifications: BaseRepository<NotificationRecord>;
  notificationPreferences: BaseRepository<NotificationPreference>;
  jobs: BaseRepository<JobRun>;
  exports: BaseRepository<EvidenceExport>;
  idempotency: {
    get(key: string): Promise<IdempotencyRecord | null>;
    set(record: IdempotencyRecord): Promise<void>;
  };
  snapshot(): unknown;
  restore(snap: unknown): void;
}

// Infrastructure port interfaces
export interface StorageObject {
  key: string;
  bytes: Uint8Array;
  mime: string;
  sha256: string;
  bucket: 'uploads' | 'clean' | 'quarantine' | 'exports';
}

export interface SignedDownloadResult {
  url: string;
  expiresAt: string;
  watermark?: {
    viewerName: string;
    viewerId: string;
    downloadedAtIst: string;
    notice: string;
  };
}

export interface StorageAdapter {
  putObject(obj: StorageObject): Promise<void>;
  getObject(key: string): Promise<StorageObject | null>;
  moveToBucket(key: string, target: StorageObject['bucket']): Promise<string>;
  createSignedDownloadUrl(
    key: string,
    ttlSeconds: number,
    watermark?: SignedDownloadResult['watermark']
  ): Promise<SignedDownloadResult>;
  deleteObject(key: string): Promise<void>;
}

export interface ScannerAdapter {
  scanBytes(fileName: string, bytes: Uint8Array): Promise<{ clean: boolean; detail: string }>;
}

export interface EmailMessage {
  id: string;
  to: string;
  subject: string;
  bodyText: string; // Never contains draft content
  queuedAt: string;
}

export interface EmailProvider {
  send(message: Omit<EmailMessage, 'id' | 'queuedAt'>): Promise<EmailMessage>;
  listSent(): EmailMessage[];
}

export interface GitVisibilityChecker {
  checkVisibility(repoUrl: string): Promise<'PUBLIC' | 'PRIVATE' | 'UNKNOWN'>;
}
