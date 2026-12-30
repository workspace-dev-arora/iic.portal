// Single DI container wiring all repositories, adapters, engines, and services.
// Selects IN_MEMORY (default) or FIREBASE via one config flag (`adapterMode`).

import { AuditService } from './audit/auditService';
import { DomainEventBus } from './events';
import { AuthService } from './foundation/authService';
import { JobScheduler } from './foundation/jobs';
import { NotificationService } from './foundation/notificationService';
import { FilePipelineService } from './modules/moduleA/filePipeline';
import { ProjectService } from './modules/moduleA/projectService';
import { IprService } from './modules/moduleB/iprService';
import { TemplateEngine } from './modules/moduleB/templateEngine';
import { AdminService } from './modules/moduleC/adminService';
import { createFirebaseAdapter, FirebaseAdapterConfig } from './repositories/firebaseAdapter';
import {
  ConsoleEmailProvider,
  createInMemoryRepositories,
  InMemoryStorageAdapter,
  MockGitVisibilityChecker,
  MockVirusScanner,
} from './repositories/inMemoryAdapter';
import {
  EmailProvider,
  GitVisibilityChecker,
  RepositoryBundle,
  ScannerAdapter,
  StorageAdapter,
} from './repositories/interfaces';
import { seedDatabase } from './seed/seedData';
import { UnitOfWork } from './tx/unitOfWork';

export type AdapterMode = 'IN_MEMORY' | 'FIREBASE';

export interface CoreConfig {
  adapterMode: AdapterMode;
  firebase?: FirebaseAdapterConfig;
  clock?: () => Date;
  skipSeed?: boolean;
}

export interface CoreContainer {
  adapterMode: AdapterMode;
  repos: RepositoryBundle;
  storage: StorageAdapter;
  scanner: ScannerAdapter;
  email: EmailProvider;
  gitChecker: GitVisibilityChecker;
  events: DomainEventBus;
  audit: AuditService;
  uow: UnitOfWork;
  auth: AuthService;
  notifications: NotificationService;
  filePipeline: FilePipelineService;
  projects: ProjectService;
  templates: TemplateEngine;
  ipr: IprService;
  admin: AdminService;
  jobs: JobScheduler;
  ready: Promise<void>;
  __inMemoryAuditTamper?: (id: string, mutate: (row: import('./types').AuditEvent) => void) => boolean;
}

export function createCoreContainer(config: CoreConfig = { adapterMode: 'IN_MEMORY' }): CoreContainer {
  const clock = config.clock ?? (() => new Date());
  let repos: RepositoryBundle;
  let storage: StorageAdapter;
  let inMemoryAuditTamper: CoreContainer['__inMemoryAuditTamper'];

  if (config.adapterMode === 'FIREBASE' && config.firebase) {
    const fb = createFirebaseAdapter(config.firebase);
    repos = fb.repositories;
    storage = fb.storage;
  } else {
    const mem = createInMemoryRepositories();
    repos = mem;
    storage = new InMemoryStorageAdapter();
    inMemoryAuditTamper = (id, mutate) => mem.__auditRepo.tamperRowForTest(id, mutate);
  }

  const scanner = new MockVirusScanner();
  const email = new ConsoleEmailProvider();
  const gitChecker = new MockGitVisibilityChecker();
  const events = new DomainEventBus();
  const audit = new AuditService(repos.auditEvents, clock);
  const uow = new UnitOfWork(repos, audit, clock);
  const auth = new AuthService(repos, audit, clock);
  const notifications = new NotificationService(repos, email, clock);
  const filePipeline = new FilePipelineService(repos, storage, scanner, notifications, uow, events, clock);
  const projects = new ProjectService(repos, notifications, uow, events, gitChecker, clock);
  const templates = new TemplateEngine(repos, clock);
  const ipr = new IprService(repos, templates, notifications, uow, events, clock);
  const admin = new AdminService(repos, projects, ipr, notifications, uow, clock);
  const jobs = new JobScheduler(repos, audit, notifications, events, gitChecker, clock);

  const ready =
    config.adapterMode === 'IN_MEMORY' && !config.skipSeed
      ? seedDatabase(repos, audit, clock)
      : Promise.resolve();

  return {
    adapterMode: config.adapterMode,
    repos,
    storage,
    scanner,
    email,
    gitChecker,
    events,
    audit,
    uow,
    auth,
    notifications,
    filePipeline,
    projects,
    templates,
    ipr,
    admin,
    jobs,
    ready,
    __inMemoryAuditTamper: inMemoryAuditTamper,
  };
}
