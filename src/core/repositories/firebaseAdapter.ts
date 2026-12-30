// Firebase adapter (Auth restricted to allowed email domain, Firestore collections mirroring
// the relational schema, and Cloud Storage). Activated ONLY when configured via ADAPTER_MODE=FIREBASE.

import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  Auth,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  setDoc,
  where,
  Firestore,
} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
  FirebaseStorage,
} from 'firebase/storage';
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
  FileVersionRepository,
  IprDraftRepository,
  IprRequestRepository,
  ProjectRepository,
  RepositoryBundle,
  SignedDownloadResult,
  StorageAdapter,
  StorageObject,
  UserRepository,
} from './interfaces';
import { formatUtcAsIst } from '../time';

export interface FirebaseAdapterConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  firestoreDatabaseId?: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  allowedEmailDomains: string[];
}

export const FIRESTORE_COLLECTIONS = {
  institutes: 'institutes',
  departments: 'departments',
  themes: 'themes',
  users: 'users',
  roleAssignments: 'role_assignments',
  grants: 'grants',
  projects: 'projects',
  projectMembers: 'project_members',
  milestones: 'milestones',
  comments: 'comments',
  files: 'files',
  fileVersions: 'file_versions',
  iprRequests: 'ipr_requests',
  iprInventors: 'ipr_inventors',
  iprDrafts: 'ipr_drafts',
  iprReviews: 'ipr_reviews',
  templateVersions: 'template_versions',
  deadlineRules: 'deadline_rules',
  feeRules: 'fee_rules',
  rubricConfigs: 'rubric_configs',
  approvals: 'approvals',
  auditEvents: 'audit_events',
  consents: 'consents',
  dataPrincipalRequests: 'data_principal_requests',
  notifications: 'notifications',
  notificationPreferences: 'notification_preferences',
  jobs: 'jobs',
  exports: 'exports',
  idempotency: 'idempotency_keys',
} as const;

class FirestoreBaseRepository<T extends { id: string }> implements BaseRepository<T> {
  constructor(
    protected readonly db: Firestore,
    protected readonly collectionName: string
  ) {}

  async getById(id: string): Promise<T | null> {
    const snap = await getDoc(doc(this.db, this.collectionName, id));
    return snap.exists() ? (snap.data() as T) : null;
  }

  async list(): Promise<T[]> {
    const snap = await getDocs(collection(this.db, this.collectionName));
    return snap.docs.map((d) => d.data() as T);
  }

  async insert(item: T): Promise<T> {
    await setDoc(doc(this.db, this.collectionName, item.id), item);
    return item;
  }

  async update(item: T): Promise<T> {
    await setDoc(doc(this.db, this.collectionName, item.id), item, { merge: false });
    return item;
  }

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(this.db, this.collectionName, id));
  }
}

class FirestoreProjectRepository extends FirestoreBaseRepository<Project> implements ProjectRepository {
  private assertIpHold(project: Project) {
    if (project.ipHold && project.visibility !== 'PRIVATE') {
      throw new AppError(
        'IP_HOLD_ACTIVE',
        `Invariant violation: Project ${project.code} has ipHold=true and must stay PRIVATE.`
      );
    }
  }

  override async insert(item: Project): Promise<Project> {
    this.assertIpHold(item);
    return super.insert(item);
  }

  override async update(item: Project): Promise<Project> {
    this.assertIpHold(item);
    return super.update(item);
  }

  async searchByText(instituteId: string, q: string): Promise<Project[]> {
    const term = q.trim().toLowerCase();
    const snap = await getDocs(
      query(collection(this.db, this.collectionName), where('instituteId', '==', instituteId))
    );
    return snap.docs
      .map((d) => d.data() as Project)
      .filter((p) => {
        if (p.deletedAt) return false;
        if (!term) return true;
        return [p.code, p.title, p.abstract, p.domain, ...p.sdgTags, ...p.techTags]
          .join(' ')
          .toLowerCase()
          .includes(term);
      });
  }

  async listByDepartmentAndStatus(
    instituteId: string,
    departmentId?: string,
    status?: Project['status']
  ): Promise<Project[]> {
    const snap = await getDocs(
      query(collection(this.db, this.collectionName), where('instituteId', '==', instituteId))
    );
    return snap.docs
      .map((d) => d.data() as Project)
      .filter((p) => {
        if (p.deletedAt) return false;
        if (departmentId && p.departmentId !== departmentId) return false;
        if (status && p.status !== status) return false;
        return true;
      });
  }

  async softDelete(id: string, deletedAt: string): Promise<void> {
    const existing = await this.getById(id);
    if (!existing) throw new AppError('NOT_FOUND', `Project ${id} not found.`);
    await this.update({ ...existing, deletedAt, updatedAt: deletedAt });
  }

  async hardDeleteForErasure(id: string): Promise<void> {
    await this.delete(id);
  }
}

class FirestoreUserRepository extends FirestoreBaseRepository<User> implements UserRepository {
  async getByEmail(instituteId: string, email: string): Promise<User | null> {
    const snap = await getDocs(
      query(
        collection(this.db, this.collectionName),
        where('instituteId', '==', instituteId),
        where('email', '==', email.trim().toLowerCase())
      )
    );
    const hit = snap.docs.map((d) => d.data() as User).find((u) => !u.deletedAt);
    return hit ?? null;
  }

  async softDelete(id: string, deletedAt: string): Promise<void> {
    const existing = await this.getById(id);
    if (!existing) throw new AppError('NOT_FOUND', `User ${id} not found.`);
    await this.update({ ...existing, deletedAt, status: 'DEACTIVATED', updatedAt: deletedAt });
  }

  async hardDeleteForErasure(id: string): Promise<void> {
    await this.delete(id);
  }
}

class FirestoreFileVersionRepository implements FileVersionRepository {
  constructor(private readonly db: Firestore) {}

  async getById(id: string): Promise<FileVersion | null> {
    const snap = await getDoc(doc(this.db, FIRESTORE_COLLECTIONS.fileVersions, id));
    return snap.exists() ? (snap.data() as FileVersion) : null;
  }

  async listByFile(fileId: string): Promise<FileVersion[]> {
    const snap = await getDocs(
      query(collection(this.db, FIRESTORE_COLLECTIONS.fileVersions), where('fileId', '==', fileId))
    );
    return snap.docs.map((d) => d.data() as FileVersion).sort((a, b) => b.versionNo - a.versionNo);
  }

  async listByProject(projectId: string): Promise<FileVersion[]> {
    const snap = await getDocs(
      query(collection(this.db, FIRESTORE_COLLECTIONS.fileVersions), where('projectId', '==', projectId))
    );
    return snap.docs.map((d) => d.data() as FileVersion);
  }

  async list(): Promise<FileVersion[]> {
    const snap = await getDocs(collection(this.db, FIRESTORE_COLLECTIONS.fileVersions));
    return snap.docs.map((d) => d.data() as FileVersion);
  }

  async insert(item: FileVersion): Promise<FileVersion> {
    await setDoc(doc(this.db, FIRESTORE_COLLECTIONS.fileVersions, item.id), item);
    return item;
  }

  async update(_item: FileVersion): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'file_versions is insert-only.');
  }

  async delete(_id: string): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'file_versions is insert-only.');
  }
}

class FirestoreIprDraftRepository implements IprDraftRepository {
  constructor(private readonly db: Firestore) {}

  async getById(id: string): Promise<IprDraft | null> {
    const snap = await getDoc(doc(this.db, FIRESTORE_COLLECTIONS.iprDrafts, id));
    return snap.exists() ? (snap.data() as IprDraft) : null;
  }

  async listByRequest(requestId: string): Promise<IprDraft[]> {
    const snap = await getDocs(
      query(collection(this.db, FIRESTORE_COLLECTIONS.iprDrafts), where('requestId', '==', requestId))
    );
    return snap.docs
      .map((d) => d.data() as IprDraft)
      .sort((a, b) => b.draftNo - a.draftNo || b.versionNo - a.versionNo);
  }

  async list(): Promise<IprDraft[]> {
    const snap = await getDocs(collection(this.db, FIRESTORE_COLLECTIONS.iprDrafts));
    return snap.docs.map((d) => d.data() as IprDraft);
  }

  async insert(item: IprDraft): Promise<IprDraft> {
    await setDoc(doc(this.db, FIRESTORE_COLLECTIONS.iprDrafts, item.id), item);
    return item;
  }

  async update(item: IprDraft): Promise<IprDraft> {
    const existing = await this.getById(item.id);
    if (!existing) throw new AppError('NOT_FOUND', `IprDraft ${item.id} not found.`);
    if (existing.locked) {
      throw new AppError('IMMUTABLE_RECORD', 'Locked IPR drafts cannot be updated.');
    }
    if (item.optimisticVersion !== existing.optimisticVersion) {
      throw new AppError('CONFLICT', 'Optimistic lock conflict on draft.');
    }
    const next = { ...item, optimisticVersion: existing.optimisticVersion + 1 };
    await setDoc(doc(this.db, FIRESTORE_COLLECTIONS.iprDrafts, item.id), next);
    return next;
  }

  async delete(_id: string): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'ipr_drafts cannot be deleted.');
  }
}

class FirestoreAuditEventRepository implements AuditEventRepository {
  constructor(private readonly db: Firestore) {}

  async getLatest(instituteId: string): Promise<AuditEvent | null> {
    const snap = await getDocs(
      query(
        collection(this.db, FIRESTORE_COLLECTIONS.auditEvents),
        where('instituteId', '==', instituteId),
        orderBy('at', 'desc'),
        limit(1)
      )
    );
    return snap.empty ? null : (snap.docs[0].data() as AuditEvent);
  }

  async listByInstitute(instituteId: string): Promise<AuditEvent[]> {
    const snap = await getDocs(
      query(
        collection(this.db, FIRESTORE_COLLECTIONS.auditEvents),
        where('instituteId', '==', instituteId),
        orderBy('at', 'asc')
      )
    );
    return snap.docs.map((d) => d.data() as AuditEvent);
  }

  async list(): Promise<AuditEvent[]> {
    const snap = await getDocs(collection(this.db, FIRESTORE_COLLECTIONS.auditEvents));
    return snap.docs.map((d) => d.data() as AuditEvent);
  }

  async insert(item: AuditEvent): Promise<AuditEvent> {
    await setDoc(doc(this.db, FIRESTORE_COLLECTIONS.auditEvents, item.id), item);
    return item;
  }

  async update(_item: AuditEvent): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'audit_events is append-only.');
  }

  async delete(_id: string): Promise<never> {
    throw new AppError('IMMUTABLE_RECORD', 'audit_events is append-only.');
  }

  async anonymiseActorForErasure(userId: string): Promise<number> {
    const snap = await getDocs(
      query(collection(this.db, FIRESTORE_COLLECTIONS.auditEvents), where('actorId', '==', userId))
    );
    let count = 0;
    for (const d of snap.docs) {
      const row = d.data() as AuditEvent;
      await setDoc(doc(this.db, FIRESTORE_COLLECTIONS.auditEvents, row.id), {
        ...row,
        actorName: 'Erased User',
        ip: '0.0.0.0',
        anonymised: true,
      });
      count += 1;
    }
    return count;
  }
}

class FirestoreIprRequestRepository
  extends FirestoreBaseRepository<IprRequest>
  implements IprRequestRepository
{
  async listByStageAndExpert(
    instituteId: string,
    stage?: IprRequest['stage'],
    expertId?: string
  ): Promise<IprRequest[]> {
    const snap = await getDocs(
      query(collection(this.db, this.collectionName), where('instituteId', '==', instituteId))
    );
    return snap.docs
      .map((d) => d.data() as IprRequest)
      .filter((r) => (!stage || r.stage === stage) && (!expertId || r.expertId === expertId));
  }

  async listByProject(projectId: string): Promise<IprRequest[]> {
    const snap = await getDocs(
      query(collection(this.db, this.collectionName), where('projectId', '==', projectId))
    );
    return snap.docs.map((d) => d.data() as IprRequest);
  }
}

export class FirebaseStorageAdapter implements StorageAdapter {
  constructor(private readonly storage: FirebaseStorage) {}

  async putObject(obj: StorageObject): Promise<void> {
    await uploadBytes(ref(this.storage, obj.key), obj.bytes, {
      contentType: obj.mime,
      customMetadata: { sha256: obj.sha256, bucket: obj.bucket },
    });
  }

  async getObject(key: string): Promise<StorageObject | null> {
    try {
      const buf = await getBytes(ref(this.storage, key));
      return {
        key,
        bytes: new Uint8Array(buf),
        mime: 'application/octet-stream',
        sha256: '',
        bucket: 'clean',
      };
    } catch {
      return null;
    }
  }

  async moveToBucket(key: string, target: StorageObject['bucket']): Promise<string> {
    const existing = await this.getObject(key);
    if (!existing) throw new AppError('NOT_FOUND', `Object ${key} not found in Firebase Storage.`);
    const newKey = key.replace(/^(uploads|clean|quarantine|exports)\//, `${target}/`);
    await this.putObject({ ...existing, key: newKey, bucket: target });
    await this.deleteObject(key);
    return newKey;
  }

  async createSignedDownloadUrl(
    key: string,
    ttlSeconds: number,
    watermark?: SignedDownloadResult['watermark']
  ): Promise<SignedDownloadResult> {
    const url = await getDownloadURL(ref(this.storage, key));
    return {
      url,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      watermark: watermark
        ? { ...watermark, downloadedAtIst: watermark.downloadedAtIst || formatUtcAsIst(new Date().toISOString()) }
        : undefined,
    };
  }

  async deleteObject(key: string): Promise<void> {
    await deleteObject(ref(this.storage, key));
  }
}

export interface FirebaseAdapterBundle {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: StorageAdapter;
  repositories: RepositoryBundle;
  signInWithInstitutionalGoogle(): Promise<{ uid: string; email: string; displayName: string; idToken: string }>;
  signOut(): Promise<void>;
}

export function createFirebaseAdapter(config: FirebaseAdapterConfig): FirebaseAdapterBundle {
  if (!config.apiKey || !config.projectId) {
    throw new AppError(
      'VALIDATION_FAILED',
      'Firebase adapter requires VITE_FIREBASE_API_KEY and VITE_FIREBASE_PROJECT_ID.'
    );
  }

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  const auth = getAuth(app);
  const db = config.firestoreDatabaseId
    ? getFirestore(app, config.firestoreDatabaseId)
    : getFirestore(app);
  const storage = new FirebaseStorageAdapter(getStorage(app));

  const repositories: RepositoryBundle = {
    institutes: new FirestoreBaseRepository<Institute>(db, FIRESTORE_COLLECTIONS.institutes),
    departments: new FirestoreBaseRepository<Department>(db, FIRESTORE_COLLECTIONS.departments),
    themes: new FirestoreBaseRepository<Theme>(db, FIRESTORE_COLLECTIONS.themes),
    users: new FirestoreUserRepository(db, FIRESTORE_COLLECTIONS.users),
    roleAssignments: new FirestoreBaseRepository<RoleAssignment>(db, FIRESTORE_COLLECTIONS.roleAssignments),
    grants: new FirestoreBaseRepository<Grant>(db, FIRESTORE_COLLECTIONS.grants),
    projects: new FirestoreProjectRepository(db, FIRESTORE_COLLECTIONS.projects),
    projectMembers: new FirestoreBaseRepository<ProjectMember>(db, FIRESTORE_COLLECTIONS.projectMembers),
    milestones: new FirestoreBaseRepository<Milestone>(db, FIRESTORE_COLLECTIONS.milestones),
    comments: new FirestoreBaseRepository<Comment>(db, FIRESTORE_COLLECTIONS.comments),
    files: new FirestoreBaseRepository<FileRecord>(db, FIRESTORE_COLLECTIONS.files),
    fileVersions: new FirestoreFileVersionRepository(db),
    iprRequests: new FirestoreIprRequestRepository(db, FIRESTORE_COLLECTIONS.iprRequests),
    iprInventors: new FirestoreBaseRepository<IprInventor>(db, FIRESTORE_COLLECTIONS.iprInventors),
    iprDrafts: new FirestoreIprDraftRepository(db),
    iprReviews: new FirestoreBaseRepository<IprReview>(db, FIRESTORE_COLLECTIONS.iprReviews),
    templateVersions: new FirestoreBaseRepository<TemplateVersion>(db, FIRESTORE_COLLECTIONS.templateVersions),
    deadlineRules: new FirestoreBaseRepository<DeadlineRule>(db, FIRESTORE_COLLECTIONS.deadlineRules),
    feeRules: new FirestoreBaseRepository<FeeRule>(db, FIRESTORE_COLLECTIONS.feeRules),
    rubricConfigs: new FirestoreBaseRepository<RubricConfig>(db, FIRESTORE_COLLECTIONS.rubricConfigs),
    approvals: new FirestoreBaseRepository<Approval>(db, FIRESTORE_COLLECTIONS.approvals),
    auditEvents: new FirestoreAuditEventRepository(db),
    consents: new FirestoreBaseRepository<ConsentRecord>(db, FIRESTORE_COLLECTIONS.consents),
    dataPrincipalRequests: new FirestoreBaseRepository<DataPrincipalRequest>(
      db,
      FIRESTORE_COLLECTIONS.dataPrincipalRequests
    ),
    notifications: new FirestoreBaseRepository<NotificationRecord>(db, FIRESTORE_COLLECTIONS.notifications),
    notificationPreferences: new FirestoreBaseRepository<NotificationPreference>(
      db,
      FIRESTORE_COLLECTIONS.notificationPreferences
    ),
    jobs: new FirestoreBaseRepository<JobRun>(db, FIRESTORE_COLLECTIONS.jobs),
    exports: new FirestoreBaseRepository<EvidenceExport>(db, FIRESTORE_COLLECTIONS.exports),
    idempotency: {
      async get(key: string) {
        const snap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.idempotency, key));
        return snap.exists() ? (snap.data() as IdempotencyRecord) : null;
      },
      async set(record: IdempotencyRecord) {
        await setDoc(doc(db, FIRESTORE_COLLECTIONS.idempotency, record.key), record);
      },
    },
    snapshot() {
      // Firestore transactions use server-side atomic writes rather than memory snapshots.
      return null;
    },
    restore() {
      // No-op for Firestore adapter.
    },
  };

  return {
    app,
    auth,
    db,
    storage,
    repositories,
    async signInWithInstitutionalGoogle() {
      const provider = new GoogleAuthProvider();
      if (config.allowedEmailDomains[0]) {
        provider.setCustomParameters({ hd: config.allowedEmailDomains[0] });
      }
      const cred = await signInWithPopup(auth, provider);
      const email = (cred.user.email || '').toLowerCase();
      const domain = email.split('@')[1] || '';
      if (!config.allowedEmailDomains.map((d) => d.toLowerCase()).includes(domain)) {
        await firebaseSignOut(auth);
        throw new AppError(
          'FORBIDDEN',
          `Email domain @${domain || 'unknown'} is not permitted for this institute.`
        );
      }
      const idToken = await cred.user.getIdToken();
      return {
        uid: cred.user.uid,
        email,
        displayName: cred.user.displayName || email,
        idToken,
      };
    },
    async signOut() {
      await firebaseSignOut(auth);
    },
  };
}
