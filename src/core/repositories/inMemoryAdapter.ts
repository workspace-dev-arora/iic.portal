import { AppError } from '../errors';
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
import {
  AuditEventRepository,
  BaseRepository,
  EmailMessage,
  EmailProvider,
  FileVersionRepository,
  GitVisibilityChecker,
  IprDraftRepository,
  IprRequestRepository,
  ProjectRepository,
  RepositoryBundle,
  ScannerAdapter,
  SignedDownloadResult,
  StorageAdapter,
  StorageObject,
  UserRepository,
} from './interfaces';
import { formatUtcAsIst } from '../time';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

class InMemoryBaseRepository<T extends { id: string }> implements BaseRepository<T> {
  protected store = new Map<string, T>();

  constructor(private readonly entityName: string) {}

  async getById(id: string): Promise<T | null> {
    const found = this.store.get(id);
    return found ? clone(found) : null;
  }

  async list(): Promise<T[]> {
    return Array.from(this.store.values()).map(clone);
  }

  async insert(item: T): Promise<T> {
    if (this.store.has(item.id)) {
      throw new AppError('CONFLICT', `${this.entityName} ${item.id} already exists.`);
    }
    this.store.set(item.id, clone(item));
    return clone(item);
  }

  async update(item: T): Promise<T> {
    if (!this.store.has(item.id)) {
      throw new AppError('NOT_FOUND', `${this.entityName} ${item.id} not found.`);
    }
    this.store.set(item.id, clone(item));
    return clone(item);
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }

  exportRaw(): Array<[string, T]> {
    return Array.from(this.store.entries()).map(([k, v]) => [k, clone(v)]);
  }

  importRaw(entries: Array<[string, T]>): void {
    this.store = new Map(entries.map(([k, v]) => [k, clone(v)]));
  }
}

class InMemoryProjectRepository extends InMemoryBaseRepository<Project> implements ProjectRepository {
  constructor() {
    super('Project');
  }

  private assertIpHoldConstraint(project: Project): void {
    if (project.ipHold && project.visibility !== 'PRIVATE') {
      throw new AppError(
        'IP_HOLD_ACTIVE',
        `Invariant violation: Project ${project.code} has ipHold=true and cannot have visibility ${project.visibility}.`
      );
    }
  }

  override async insert(item: Project): Promise<Project> {
    this.assertIpHoldConstraint(item);
    return super.insert(item);
  }

  override async update(item: Project): Promise<Project> {
    this.assertIpHoldConstraint(item);
    return super.update(item);
  }

  async searchByText(instituteId: string, query: string): Promise<Project[]> {
    const q = query.trim().toLowerCase();
    return (await this.list()).filter((p) => {
      if (p.instituteId !== instituteId || p.deletedAt) return false;
      if (!q) return true;
      const haystack = [
        p.code,
        p.title,
        p.abstract,
        p.domain,
        ...p.sdgTags,
        ...p.techTags,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  async listByDepartmentAndStatus(
    instituteId: string,
    departmentId?: string,
    status?: Project['status']
  ): Promise<Project[]> {
    return (await this.list()).filter((p) => {
      if (p.instituteId !== instituteId || p.deletedAt) return false;
      if (departmentId && p.departmentId !== departmentId) return false;
      if (status && p.status !== status) return false;
      return true;
    });
  }

  async softDelete(id: string, deletedAt: string): Promise<void> {
    const existing = this.store.get(id);
    if (!existing) throw new AppError('NOT_FOUND', `Project ${id} not found.`);
    existing.deletedAt = deletedAt;
    existing.updatedAt = deletedAt;
  }

  async hardDeleteForErasure(id: string): Promise<void> {
    this.store.delete(id);
  }
}

class InMemoryUserRepository extends InMemoryBaseRepository<User> implements UserRepository {
  constructor() {
    super('User');
  }

  async getByEmail(instituteId: string, email: string): Promise<User | null> {
    const target = email.trim().toLowerCase();
    for (const u of this.store.values()) {
      if (u.instituteId === instituteId && u.email.toLowerCase() === target && !u.deletedAt) {
        return clone(u);
      }
    }
    return null;
  }

  async softDelete(id: string, deletedAt: string): Promise<void> {
    const existing = this.store.get(id);
    if (!existing) throw new AppError('NOT_FOUND', `User ${id} not found.`);
    existing.deletedAt = deletedAt;
    existing.status = 'DEACTIVATED';
    existing.updatedAt = deletedAt;
  }

  async hardDeleteForErasure(id: string): Promise<void> {
    this.store.delete(id);
  }
}

class InMemoryFileVersionRepository implements FileVersionRepository {
  private store = new Map<string, FileVersion>();

  async getById(id: string): Promise<FileVersion | null> {
    const v = this.store.get(id);
    return v ? clone(v) : null;
  }

  async listByFile(fileId: string): Promise<FileVersion[]> {
    return Array.from(this.store.values())
      .filter((v) => v.fileId === fileId)
      .sort((a, b) => b.versionNo - a.versionNo)
      .map(clone);
  }

  async listByProject(projectId: string): Promise<FileVersion[]> {
    return Array.from(this.store.values())
      .filter((v) => v.projectId === projectId)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map(clone);
  }

  async list(): Promise<FileVersion[]> {
    return Array.from(this.store.values()).map(clone);
  }

  async insert(item: FileVersion): Promise<FileVersion> {
    if (this.store.has(item.id)) {
      throw new AppError('CONFLICT', `FileVersion ${item.id} already exists.`);
    }
    this.store.set(item.id, clone(item));
    return clone(item);
  }

  async update(_item: FileVersion): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'file_versions is insert-only and cannot be updated.');
  }

  async delete(_id: string): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'file_versions is insert-only and cannot be deleted.');
  }

  exportRaw(): Array<[string, FileVersion]> {
    return Array.from(this.store.entries()).map(([k, v]) => [k, clone(v)]);
  }

  importRaw(entries: Array<[string, FileVersion]>): void {
    this.store = new Map(entries.map(([k, v]) => [k, clone(v)]));
  }
}

class InMemoryIprDraftRepository implements IprDraftRepository {
  private store = new Map<string, IprDraft>();

  async getById(id: string): Promise<IprDraft | null> {
    const d = this.store.get(id);
    return d ? clone(d) : null;
  }

  async listByRequest(requestId: string): Promise<IprDraft[]> {
    return Array.from(this.store.values())
      .filter((d) => d.requestId === requestId)
      .sort((a, b) => b.draftNo - a.draftNo || b.versionNo - a.versionNo)
      .map(clone);
  }

  async list(): Promise<IprDraft[]> {
    return Array.from(this.store.values()).map(clone);
  }

  async insert(item: IprDraft): Promise<IprDraft> {
    if (this.store.has(item.id)) {
      throw new AppError('CONFLICT', `IprDraft ${item.id} already exists.`);
    }
    this.store.set(item.id, clone(item));
    return clone(item);
  }

  async update(item: IprDraft): Promise<IprDraft> {
    const existing = this.store.get(item.id);
    if (!existing) {
      throw new AppError('NOT_FOUND', `IprDraft ${item.id} not found.`);
    }
    if (existing.locked) {
      throw new AppError('IMMUTABLE_RECORD', 'Locked IPR drafts are immutable and cannot be modified.');
    }
    if (item.optimisticVersion !== existing.optimisticVersion) {
      throw new AppError(
        'CONFLICT',
        'Optimistic lock conflict: another co-inventor saved a newer version of this draft.'
      );
    }
    const next = { ...clone(item), optimisticVersion: existing.optimisticVersion + 1 };
    this.store.set(item.id, next);
    return clone(next);
  }

  async delete(_id: string): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'ipr_drafts cannot be deleted.');
  }

  exportRaw(): Array<[string, IprDraft]> {
    return Array.from(this.store.entries()).map(([k, v]) => [k, clone(v)]);
  }

  importRaw(entries: Array<[string, IprDraft]>): void {
    this.store = new Map(entries.map(([k, v]) => [k, clone(v)]));
  }
}

class InMemoryAuditEventRepository implements AuditEventRepository {
  private rows: AuditEvent[] = [];

  async getLatest(instituteId: string): Promise<AuditEvent | null> {
    for (let i = this.rows.length - 1; i >= 0; i--) {
      if (this.rows[i].instituteId === instituteId) return clone(this.rows[i]);
    }
    return null;
  }

  async listByInstitute(instituteId: string): Promise<AuditEvent[]> {
    return this.rows.filter((r) => r.instituteId === instituteId).map(clone);
  }

  async list(): Promise<AuditEvent[]> {
    return this.rows.map(clone);
  }

  async insert(item: AuditEvent): Promise<AuditEvent> {
    this.rows.push(clone(item));
    return clone(item);
  }

  async update(_item: AuditEvent): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'audit_events is append-only and cannot be updated.');
  }

  async delete(_id: string): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'audit_events is append-only and cannot be deleted.');
  }

  async anonymiseActorForErasure(userId: string): Promise<number> {
    let count = 0;
    for (const row of this.rows) {
      if (row.actorId === userId && !row.anonymised) {
        row.actorName = 'Erased User';
        row.ip = '0.0.0.0';
        row.anonymised = true;
        count += 1;
      }
    }
    return count;
  }

  // Test-only helper to verify tamper detection (never exposed via API or service layer).
  tamperRowForTest(id: string, mutate: (row: AuditEvent) => void): boolean {
    const found = this.rows.find((r) => r.id === id);
    if (!found) return false;
    mutate(found);
    return true;
  }

  exportRaw(): AuditEvent[] {
    return clone(this.rows);
  }

  importRaw(rows: AuditEvent[]): void {
    this.rows = clone(rows);
  }
}

class InMemoryIprRequestRepository
  extends InMemoryBaseRepository<IprRequest>
  implements IprRequestRepository
{
  constructor() {
    super('IprRequest');
  }

  async listByStageAndExpert(
    instituteId: string,
    stage?: IprRequest['stage'],
    expertId?: string
  ): Promise<IprRequest[]> {
    return (await this.list()).filter((r) => {
      if (r.instituteId !== instituteId) return false;
      if (stage && r.stage !== stage) return false;
      if (expertId && r.expertId !== expertId) return false;
      return true;
    });
  }

  async listByProject(projectId: string): Promise<IprRequest[]> {
    return (await this.list()).filter((r) => r.projectId === projectId);
  }
}

export function createInMemoryRepositories(): RepositoryBundle & {
  __auditRepo: InMemoryAuditEventRepository;
} {
  const institutes = new InMemoryBaseRepository<Institute>('Institute');
  const departments = new InMemoryBaseRepository<Department>('Department');
  const themes = new InMemoryBaseRepository<Theme>('Theme');
  const users = new InMemoryUserRepository();
  const roleAssignments = new InMemoryBaseRepository<RoleAssignment>('RoleAssignment');
  const grants = new InMemoryBaseRepository<Grant>('Grant');
  const projects = new InMemoryProjectRepository();
  const projectMembers = new InMemoryBaseRepository<ProjectMember>('ProjectMember');
  const milestones = new InMemoryBaseRepository<Milestone>('Milestone');
  const comments = new InMemoryBaseRepository<Comment>('Comment');
  const files = new InMemoryBaseRepository<FileRecord>('FileRecord');
  const fileVersions = new InMemoryFileVersionRepository();
  const iprRequests = new InMemoryIprRequestRepository();
  const iprInventors = new InMemoryBaseRepository<IprInventor>('IprInventor');
  const iprDrafts = new InMemoryIprDraftRepository();
  const iprReviews = new InMemoryBaseRepository<IprReview>('IprReview');
  const templateVersions = new InMemoryBaseRepository<TemplateVersion>('TemplateVersion');
  const deadlineRules = new InMemoryBaseRepository<DeadlineRule>('DeadlineRule');
  const feeRules = new InMemoryBaseRepository<FeeRule>('FeeRule');
  const rubricConfigs = new InMemoryBaseRepository<RubricConfig>('RubricConfig');
  const approvals = new InMemoryBaseRepository<Approval>('Approval');
  const auditEvents = new InMemoryAuditEventRepository();
  const consents = new InMemoryBaseRepository<ConsentRecord>('ConsentRecord');
  const dataPrincipalRequests = new InMemoryBaseRepository<DataPrincipalRequest>('DataPrincipalRequest');
  const notifications = new InMemoryBaseRepository<NotificationRecord>('NotificationRecord');
  const notificationPreferences = new InMemoryBaseRepository<NotificationPreference>('NotificationPreference');
  const jobs = new InMemoryBaseRepository<JobRun>('JobRun');
  const exportsRepo = new InMemoryBaseRepository<EvidenceExport>('EvidenceExport');
  let idempotencyMap = new Map<string, IdempotencyRecord>();

  return {
    institutes,
    departments,
    themes,
    users,
    roleAssignments,
    grants,
    projects,
    projectMembers,
    milestones,
    comments,
    files,
    fileVersions,
    iprRequests,
    iprInventors,
    iprDrafts,
    iprReviews,
    templateVersions,
    deadlineRules,
    feeRules,
    rubricConfigs,
    approvals,
    auditEvents,
    consents,
    dataPrincipalRequests,
    notifications,
    notificationPreferences,
    jobs,
    exports: exportsRepo,
    __auditRepo: auditEvents,
    idempotency: {
      async get(key: string) {
        const hit = idempotencyMap.get(key);
        return hit ? clone(hit) : null;
      },
      async set(record: IdempotencyRecord) {
        idempotencyMap.set(record.key, clone(record));
      },
    },
    snapshot() {
      return {
        institutes: institutes.exportRaw(),
        departments: departments.exportRaw(),
        themes: themes.exportRaw(),
        users: users.exportRaw(),
        roleAssignments: roleAssignments.exportRaw(),
        grants: grants.exportRaw(),
        projects: projects.exportRaw(),
        projectMembers: projectMembers.exportRaw(),
        milestones: milestones.exportRaw(),
        comments: comments.exportRaw(),
        files: files.exportRaw(),
        fileVersions: fileVersions.exportRaw(),
        iprRequests: iprRequests.exportRaw(),
        iprInventors: iprInventors.exportRaw(),
        iprDrafts: iprDrafts.exportRaw(),
        iprReviews: iprReviews.exportRaw(),
        templateVersions: templateVersions.exportRaw(),
        deadlineRules: deadlineRules.exportRaw(),
        feeRules: feeRules.exportRaw(),
        rubricConfigs: rubricConfigs.exportRaw(),
        approvals: approvals.exportRaw(),
        auditEvents: auditEvents.exportRaw(),
        consents: consents.exportRaw(),
        dataPrincipalRequests: dataPrincipalRequests.exportRaw(),
        notifications: notifications.exportRaw(),
        notificationPreferences: notificationPreferences.exportRaw(),
        jobs: jobs.exportRaw(),
        exports: exportsRepo.exportRaw(),
        idempotency: Array.from(idempotencyMap.entries()).map(([k, v]) => [k, clone(v)]),
      };
    },
    restore(raw: unknown) {
      const s = raw as Record<string, unknown>;
      institutes.importRaw(s.institutes as Array<[string, Institute]>);
      departments.importRaw(s.departments as Array<[string, Department]>);
      themes.importRaw(s.themes as Array<[string, Theme]>);
      users.importRaw(s.users as Array<[string, User]>);
      roleAssignments.importRaw(s.roleAssignments as Array<[string, RoleAssignment]>);
      grants.importRaw(s.grants as Array<[string, Grant]>);
      projects.importRaw(s.projects as Array<[string, Project]>);
      projectMembers.importRaw(s.projectMembers as Array<[string, ProjectMember]>);
      milestones.importRaw(s.milestones as Array<[string, Milestone]>);
      comments.importRaw(s.comments as Array<[string, Comment]>);
      files.importRaw(s.files as Array<[string, FileRecord]>);
      fileVersions.importRaw(s.fileVersions as Array<[string, FileVersion]>);
      iprRequests.importRaw(s.iprRequests as Array<[string, IprRequest]>);
      iprInventors.importRaw(s.iprInventors as Array<[string, IprInventor]>);
      iprDrafts.importRaw(s.iprDrafts as Array<[string, IprDraft]>);
      iprReviews.importRaw(s.iprReviews as Array<[string, IprReview]>);
      templateVersions.importRaw(s.templateVersions as Array<[string, TemplateVersion]>);
      deadlineRules.importRaw(s.deadlineRules as Array<[string, DeadlineRule]>);
      feeRules.importRaw(s.feeRules as Array<[string, FeeRule]>);
      rubricConfigs.importRaw(s.rubricConfigs as Array<[string, RubricConfig]>);
      approvals.importRaw(s.approvals as Array<[string, Approval]>);
      auditEvents.importRaw(s.auditEvents as AuditEvent[]);
      consents.importRaw(s.consents as Array<[string, ConsentRecord]>);
      dataPrincipalRequests.importRaw(s.dataPrincipalRequests as Array<[string, DataPrincipalRequest]>);
      notifications.importRaw(s.notifications as Array<[string, NotificationRecord]>);
      notificationPreferences.importRaw(s.notificationPreferences as Array<[string, NotificationPreference]>);
      jobs.importRaw(s.jobs as Array<[string, JobRun]>);
      exportsRepo.importRaw(s.exports as Array<[string, EvidenceExport]>);
      idempotencyMap = new Map(s.idempotency as Array<[string, IdempotencyRecord]>);
    },
  };
}

export class InMemoryStorageAdapter implements StorageAdapter {
  private readonly objects = new Map<string, StorageObject>();

  async putObject(obj: StorageObject): Promise<void> {
    this.objects.set(obj.key, {
      ...obj,
      bytes: new Uint8Array(obj.bytes),
    });
  }

  async getObject(key: string): Promise<StorageObject | null> {
    const obj = this.objects.get(key);
    return obj ? { ...obj, bytes: new Uint8Array(obj.bytes) } : null;
  }

  async moveToBucket(key: string, target: StorageObject['bucket']): Promise<string> {
    const existing = this.objects.get(key);
    if (!existing) throw new AppError('NOT_FOUND', `Storage object ${key} not found.`);
    const newKey = key.replace(/^(uploads|clean|quarantine|exports)\//, `${target}/`);
    this.objects.delete(key);
    this.objects.set(newKey, { ...existing, key: newKey, bucket: target });
    return newKey;
  }

  async createSignedDownloadUrl(
    key: string,
    ttlSeconds: number,
    watermark?: SignedDownloadResult['watermark']
  ): Promise<SignedDownloadResult> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
    const token = encodeURIComponent(btoa(`${key}:${expiresAt}`).slice(0, 24));
    return {
      url: `/api/v1/files/signed-download?key=${encodeURIComponent(key)}&token=${token}`,
      expiresAt,
      watermark: watermark
        ? {
            ...watermark,
            downloadedAtIst: watermark.downloadedAtIst || formatUtcAsIst(new Date().toISOString()),
          }
        : undefined,
    };
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

export class MockVirusScanner implements ScannerAdapter {
  async scanBytes(fileName: string, bytes: Uint8Array): Promise<{ clean: boolean; detail: string }> {
    const textPreview = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.length, 4096)));
    // Detect standard EICAR test string or explicit test marker
    if (
      textPreview.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ||
      textPreview.includes('MOCK_MALWARE_SIGNATURE') ||
      fileName.toLowerCase().includes('eicar')
    ) {
      return { clean: false, detail: 'EICAR / malware signature detected by ClamAV mock scanner.' };
    }
    return { clean: true, detail: 'Clean (ClamAV mock scan passed).' };
  }
}

export class ConsoleEmailProvider implements EmailProvider {
  private readonly sent: EmailMessage[] = [];

  async send(message: Omit<EmailMessage, 'id' | 'queuedAt'>): Promise<EmailMessage> {
    const entry: EmailMessage = {
      ...message,
      id: `mail_${this.sent.length + 1}_${Date.now()}`,
      queuedAt: new Date().toISOString(),
    };
    this.sent.push(entry);
    return entry;
  }

  listSent(): EmailMessage[] {
    return [...this.sent];
  }
}

export class MockGitVisibilityChecker implements GitVisibilityChecker {
  async checkVisibility(repoUrl: string): Promise<'PUBLIC' | 'PRIVATE' | 'UNKNOWN'> {
    const lower = repoUrl.toLowerCase();
    if (lower.includes('private')) return 'PRIVATE';
    if (lower.includes('github.com') || lower.includes('gitlab.com')) return 'PUBLIC';
    return 'UNKNOWN';
  }
}
