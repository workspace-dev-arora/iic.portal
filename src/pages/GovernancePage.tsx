import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileCode2,
  KeyRound,
  LogOut,
  Play,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { apiClient, getApiSessionToken, setApiSessionToken } from '../services/apiClient';
import { useApp } from '../context/AppContext';
import { useFirebase } from '../context/FirebaseContext';

interface DemoAccount {
  id: string;
  name: string;
  initials: string;
  email: string;
  departmentId: string;
  dobBand: string;
  isExternal: boolean;
  mfaVerified: boolean;
  roles: string[];
}

interface ReferencePayload {
  institute: {
    id: string;
    name: string;
    code: string;
    currentIicCycle: string;
    stalledThresholdDays: number;
  } | null;
  departments: Array<{ id: string; name: string; code: string }>;
  demoAccounts: DemoAccount[];
}

interface TemplateItem {
  id: string;
  templateKey: string;
  filingType: string;
  stage: number;
  version: number;
  status: string;
  title: string;
  effectiveFrom: string;
  sections: Array<{ key: string; label: string }>;
}

interface FeeRule {
  id: string;
  filingType: string;
  formCode: string;
  label: string;
  concessionFeeInr: number | null;
  standardFeeInr: number | null;
  status: string;
  sourceUrl: string;
  lastVerifiedOn: string;
}

interface DeadlineRule {
  id: string;
  filingType: string;
  triggerEvent: string;
  offsetDays: number;
  label: string;
  status: string;
  sourceUrl: string;
  lastVerifiedOn: string;
}

interface RubricConfig {
  id: string;
  cycle: string;
  active: boolean;
  categories: Array<{ key: string; label: string; weightPct: number }>;
}

interface JobRun {
  id: string;
  jobName: string;
  status: string;
  startedAt: string;
  summary: string;
}

interface ConsentRecord {
  id: string;
  userId: string;
  purpose: string;
  givenAt: string;
  withdrawnAt: string | null;
}

interface DataPrincipalRequest {
  id: string;
  userId: string;
  type: string;
  details: string;
  status: string;
  dueBy: string;
}

const JOB_NAMES = [
  'scan_file',
  'build_dossier',
  'build_export',
  'deadline_reminders',
  'review_sla',
  'stalled_projects',
  'scope_expiry',
  'git_visibility_check',
  'audit_chain_verify',
  'retention_review',
] as const;

type TabId = 'overview' | 'templates' | 'rules' | 'jobs' | 'admin' | 'dpdp';

function isOlderThanSixMonths(isoDate: string): boolean {
  const parsed = new Date(isoDate).getTime();
  if (Number.isNaN(parsed)) return true;
  return Date.now() - parsed > 180 * 86_400_000;
}

function verificationBadgeClass(status: string): string {
  switch (status) {
    case 'OFFICIAL_FAQ':
      return 'bg-mint-tint text-on-mint';
    case 'LAW_FIRM_SOURCE':
      return 'bg-electric-violet-tint text-light-on-primary-container';
    case 'CONFLICTING':
      return 'bg-rose-tint text-on-rose';
    default:
      return 'bg-spark-coral-tint text-light-on-secondary-container';
  }
}

export const GovernancePage: React.FC = () => {
  const { pushToast } = useApp();
  const { firebaseUser, connected, projectId, databaseId, signInGoogle, signOutGoogle } = useFirebase();

  const [tab, setTab] = useState<TabId>('overview');
  const [reference, setReference] = useState<ReferencePayload | null>(null);
  const [activeEmail, setActiveEmail] = useState<string>('');
  const [activeRoles, setActiveRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [feeRules, setFeeRules] = useState<FeeRule[]>([]);
  const [deadlineRules, setDeadlineRules] = useState<DeadlineRule[]>([]);
  const [rubrics, setRubrics] = useState<RubricConfig[]>([]);
  const [jobs, setJobs] = useState<JobRun[]>([]);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [dpdpRequests, setDpdpRequests] = useState<DataPrincipalRequest[]>([]);

  // Forms
  const [breakGlassResourceId, setBreakGlassResourceId] = useState('ipr-pat-d1');
  const [breakGlassReason, setBreakGlassReason] = useState('Emergency compliance verification approved by Convener');
  const [csvText, setCsvText] = useState(
    'name,email,departmentCode,role\nRiya Kulkarni,riya.k@college.ac.in,CSE,STUDENT_OWNER'
  );
  const [csvPreview, setCsvPreview] = useState<Array<{ rowNo: number; valid: boolean; errors: string[]; email: string }> | null>(null);
  const [newTplTitle, setNewTplTitle] = useState('');
  const [dpdpDetails, setDpdpDetails] = useState('Requesting export of all personal records stored under DPDP Act 2023.');
  const [auditVerifyStatus, setAuditVerifyStatus] = useState<{ valid: boolean; checkedCount: number } | null>(null);

  const loadAuthenticatedData = useCallback(async () => {
    if (!getApiSessionToken()) return;
    setLoading(true);
    try {
      const [me, tplRes, ruleRes, rubricRes, jobRes, consentRes, dpdpRes, verifyRes] =
        await Promise.all([
          apiClient.get<{ actor: { user: { email: string }; roleAssignments: Array<{ role: string }> } }>('/auth/me'),
          apiClient.get<{ items: TemplateItem[] }>('/templates'),
          apiClient.get<{ feeRules: FeeRule[]; deadlineRules: DeadlineRule[] }>('/rules'),
          apiClient.get<{ items: RubricConfig[] }>('/admin/rubrics'),
          apiClient.get<{ items: JobRun[] }>('/admin/jobs'),
          apiClient.get<{ items: ConsentRecord[] }>('/consents'),
          apiClient.get<{ items: DataPrincipalRequest[] }>('/dpdp/requests'),
          apiClient.get<{ valid: boolean; checkedCount: number }>('/audit/verify'),
        ]);
      setActiveEmail(me.actor.user.email);
      setActiveRoles(me.actor.roleAssignments.map((r) => r.role));
      setTemplates(tplRes.items);
      setFeeRules(ruleRes.feeRules);
      setDeadlineRules(ruleRes.deadlineRules);
      setRubrics(rubricRes.items);
      setJobs(jobRes.items);
      setConsents(consentRes.items);
      setDpdpRequests(dpdpRes.items);
      setAuditVerifyStatus(verifyRes);
    } catch (err) {
      pushToast('API load failed', err instanceof Error ? err.message : 'Unable to reach /api/v1', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const performDevLogin = useCallback(
    async (email: string, mfaClaim = true) => {
      setLoading(true);
      try {
        const res = await apiClient.post<{
          token: string;
          actor: { user: { name: string; email: string }; roleAssignments: Array<{ role: string }> };
        }>('/auth/login', {
          email,
          mfaClaim,
          isDevRoleSwitch: true,
        });
        setApiSessionToken(res.token);
        setActiveEmail(res.actor.user.email);
        setActiveRoles(res.actor.roleAssignments.map((r) => r.role));
        pushToast(`API session: ${res.actor.user.name}`, res.actor.user.email, 'success');
        await loadAuthenticatedData();
      } catch (err) {
        pushToast('Role switch failed', err instanceof Error ? err.message : 'Sign-in rejected', 'error');
      } finally {
        setLoading(false);
      }
    },
    [loadAuthenticatedData, pushToast]
  );

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        const ref = await apiClient.get<ReferencePayload>('/reference');
        if (!mounted) return;
        setReference(ref);
        if (!getApiSessionToken()) {
          const superAcc = ref.demoAccounts.find((a) => a.roles.includes('SUPER_ADMIN')) ?? ref.demoAccounts[0];
          if (superAcc) {
            await performDevLogin(superAcc.email, true);
          }
        } else {
          await loadAuthenticatedData();
        }
      } catch (err) {
        if (mounted) {
          pushToast('Reference fetch failed', err instanceof Error ? err.message : 'Check backend server', 'error');
        }
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, [loadAuthenticatedData, performDevLogin, pushToast]);

  const handleRunJob = async (jobName: string) => {
    try {
      const run = await apiClient.post<JobRun>(`/admin/jobs/${jobName}/run`);
      pushToast(`Job completed: ${jobName}`, run.summary || run.status, 'success');
      await loadAuthenticatedData();
    } catch (err) {
      pushToast(`Job failed: ${jobName}`, err instanceof Error ? err.message : 'Permission denied', 'error');
    }
  };

  const handleBreakGlass = async () => {
    try {
      await apiClient.post('/admin/grants/break-glass', {
        resourceType: 'IPR_REQUEST',
        resourceId: breakGlassResourceId.trim(),
        permission: 'ipr.draft.read',
        reason: breakGlassReason.trim(),
        ttlHours: 2,
      });
      pushToast('Break-glass grant created', `Logged in audit chain & Convener notified`, 'warning');
      await loadAuthenticatedData();
    } catch (err) {
      pushToast('Break-glass rejected', err instanceof Error ? err.message : 'Requires SUPER_ADMIN role', 'error');
    }
  };

  const handleCsvPreview = async () => {
    try {
      const res = await apiClient.post<{ rows: Array<{ rowNo: number; valid: boolean; errors: string[]; email: string }> }>(
        '/admin/users/import-preview',
        { csvText }
      );
      setCsvPreview(res.rows);
      pushToast('CSV validated', `${res.rows.filter((r) => r.valid).length}/${res.rows.length} rows valid`, 'info');
    } catch (err) {
      pushToast('Preview failed', err instanceof Error ? err.message : 'Invalid CSV', 'error');
    }
  };

  const handleCsvApply = async () => {
    try {
      const res = await apiClient.post<{ importedCount: number }>('/admin/users/import', { csvText });
      pushToast('Users imported', `${res.importedCount ?? 0} account(s) processed`, 'success');
      setCsvPreview(null);
      const ref = await apiClient.get<ReferencePayload>('/reference');
      setReference(ref);
    } catch (err) {
      pushToast('Import failed', err instanceof Error ? err.message : 'Check role and CSV rows', 'error');
    }
  };

  const handleCreateTemplate = async () => {
    if (!newTplTitle.trim()) return;
    try {
      await apiClient.post('/templates', {
        templateKey: 'PATENT_DRAFT_1',
        filingType: 'PATENT',
        stage: 1,
        title: newTplTitle.trim(),
        sections: [
          {
            key: 'title',
            label: 'Title of Invention',
            type: 'SHORT_TEXT',
            required: true,
            limits: { maxWords: 15 },
            helpText: 'Concise technical title without marketing claims.',
            goodExample: 'Refreshable tactile Braille actuator matrix',
            badExample: 'Revolutionary smart Braille pad',
            sourceRef: 'Indian Patent Form 2',
            validators: ['required', 'max_words'],
          },
        ],
      });
      setNewTplTitle('');
      pushToast('Draft template created', 'Ready to publish as immutable version', 'success');
      await loadAuthenticatedData();
    } catch (err) {
      pushToast('Template error', err instanceof Error ? err.message : 'Requires IPR_COORDINATOR or SUPER_ADMIN', 'error');
    }
  };

  const handleDpdpRequest = async (type: 'ACCESS' | 'ERASURE') => {
    try {
      await apiClient.post('/dpdp/requests', { type, details: dpdpDetails });
      pushToast(`DPDP ${type} request logged`, '90-day statutory response clock started', 'success');
      await loadAuthenticatedData();
    } catch (err) {
      pushToast('Request failed', err instanceof Error ? err.message : 'Unable to submit request', 'error');
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const user = await signInGoogle();
      pushToast('Google account linked', user.email || user.displayName || 'Authenticated', 'success');
    } catch (err) {
      pushToast('Google Sign-In failed', err instanceof Error ? err.message : 'Popup closed or blocked', 'error');
    }
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'overview', label: 'Roles & Firebase' },
    { id: 'templates', label: 'Templates' },
    { id: 'rules', label: 'Fees & Deadlines' },
    { id: 'jobs', label: 'Background Jobs' },
    { id: 'admin', label: 'Break-Glass & CSV' },
    { id: 'dpdp', label: 'DPDP Privacy' },
  ];

  return (
    <div className="w-full max-w-[1360px] mx-auto px-4 lg:px-8 py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold">
            <Scale className="w-3.5 h-3.5" />
            <span>Governance &amp; /api/v1 Console</span>
          </div>
          <h1 className="font-headline text-3xl font-bold text-ink dark:text-dark-on-surface">
            Institutional Controls &amp; Cloud Sync
          </h1>
          <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
            Manage the 10-role policy matrix, versioned IPR rules, background workers, DPDP workflows, and Firebase connection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold hover:border-electric-violet"
          >
            <FileCode2 className="w-4 h-4" />
            <span>OpenAPI 3.0</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => void loadAuthenticatedData()}
            disabled={loading}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-electric-violet text-white font-label text-xs font-semibold hover:opacity-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Live State</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-mist dark:border-dark-outline-variant pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 min-h-[38px] rounded-full font-label text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-ink dark:bg-electric-violet text-white'
                : 'bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant text-ink-muted dark:text-dark-on-surface-variant hover:border-electric-violet'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview: Firebase + 10-Role Switcher */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Firebase Status Card */}
          <section className="lg:col-span-5 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-electric-violet" />
                <h2 className="font-title text-lg font-bold text-ink dark:text-dark-on-surface">
                  Firebase Cloud Firestore
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-label text-xs font-semibold ${
                  connected ? 'bg-mint-tint text-on-mint' : 'bg-spark-coral-tint text-light-on-secondary-container'
                }`}
              >
                {connected === null ? 'Checking...' : connected ? 'Connected' : 'Check Config'}
              </span>
            </div>

            <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant p-4 flex flex-col gap-2 font-mono text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Project ID</span>
                <span className="text-ink dark:text-dark-on-surface font-semibold truncate">{projectId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Database ID</span>
                <span className="text-ink dark:text-dark-on-surface truncate">{databaseId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">API Session</span>
                <span className="text-ink dark:text-dark-on-surface truncate">
                  {activeEmail || 'Not signed in'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Audit Chain</span>
                <span className="text-ink dark:text-dark-on-surface">
                  {auditVerifyStatus
                    ? `${auditVerifyStatus.valid ? 'Verified' : 'Broken'} (${auditVerifyStatus.checkedCount} rows)`
                    : '—'}
                </span>
              </div>
            </div>

            {firebaseUser ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-mist dark:border-dark-outline-variant">
                <div className="min-w-0">
                  <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface truncate">
                    {firebaseUser.displayName || 'Google User'}
                  </p>
                  <p className="font-mono text-[11px] text-ink-muted truncate">{firebaseUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-full border border-mist text-xs font-label font-semibold text-ink-muted hover:text-on-rose hover:bg-rose-tint"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-full bg-ink dark:bg-electric-violet text-white font-label text-xs font-semibold hover:opacity-95"
              >
                <UserCheck className="w-4 h-4" />
                <span>Sign in with Google (Firebase Auth)</span>
              </button>
            )}

            <p className="font-body text-xs text-ink-muted leading-relaxed">
              SHA-256 digests and server timestamps are internal tamper-evident integrity records, not legal proof of invention or priority.
            </p>
          </section>

          {/* 10-Role Dev Role Switcher */}
          <section className="lg:col-span-7 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-electric-violet" />
                <h2 className="font-title text-lg font-bold text-ink dark:text-dark-on-surface">
                  10-Role Dev Role Switcher (/api/v1/auth/login)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">
                Token held in JS memory only
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(reference?.demoAccounts ?? []).map((acc) => {
                const isActive = activeEmail === acc.email;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => void performDevLogin(acc.email, acc.mfaVerified)}
                    className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                      isActive
                        ? 'border-electric-violet bg-electric-violet-tint/50 dark:bg-dark-primary-container/30'
                        : 'border-mist dark:border-dark-outline-variant hover:border-electric-violet'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-ink text-lime font-label text-xs font-bold flex items-center justify-center shrink-0">
                        {acc.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface truncate">
                          {acc.name}
                        </p>
                        <p className="font-mono text-[11px] text-ink-muted truncate">
                          {acc.roles.join(', ') || 'PROJECT_TEAM'}
                        </p>
                      </div>
                    </div>
                    {isActive && <CheckCircle2 className="w-4 h-4 text-electric-violet shrink-0" />}
                  </button>
                );
              })}
            </div>
            {activeRoles.length > 0 && (
              <p className="font-mono text-[11px] text-ink-muted">
                Active roles: {activeRoles.join(' · ')}
              </p>
            )}
          </section>
        </div>
      )}

      {/* Templates */}
      {tab === 'templates' && (
        <div className="flex flex-col gap-5">
          <div className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface block mb-1.5">
                New Patent Draft 1 Template Title
              </label>
              <input
                type="text"
                value={newTplTitle}
                onChange={(e) => setNewTplTitle(e.target.value)}
                placeholder="e.g. Indian Patent Form 2 — 2027 Revision"
                className="w-full min-h-[40px] px-3.5 rounded-xl border border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleCreateTemplate()}
              className="min-h-[40px] px-5 rounded-full bg-electric-violet text-white font-label text-xs font-semibold whitespace-nowrap"
            >
              Create Draft Version
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((tpl) => (
              <article
                key={tpl.id}
                className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-ink-muted">
                    {tpl.filingType} · Stage {tpl.stage} · v{tpl.version}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                      tpl.status === 'PUBLISHED'
                        ? 'bg-mint-tint text-on-mint'
                        : 'bg-spark-coral-tint text-light-on-secondary-container'
                    }`}
                  >
                    {tpl.status}
                  </span>
                </div>
                <h3 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
                  {tpl.title}
                </h3>
                <p className="font-body text-xs text-ink-muted">
                  Effective {tpl.effectiveFrom} · {tpl.sections.length} structured section(s)
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Fees & Deadlines */}
      {tab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Statutory Fee Rules (Configurable)
            </h2>
            {feeRules.map((f) => {
              const stale = isOlderThanSixMonths(f.lastVerifiedOn);
              return (
                <div key={f.id} className="p-3.5 rounded-xl border border-mist dark:border-dark-outline-variant flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                      {f.filingType} · {f.formCode} — {f.label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full font-label text-[10px] font-semibold ${verificationBadgeClass(f.status)}`}>
                      {f.status}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-ink-muted">
                    Concession: {f.concessionFeeInr != null ? `₹${f.concessionFeeInr}` : 'Nil'} · Standard: {f.standardFeeInr != null ? `₹${f.standardFeeInr}` : 'Nil'} · Verified {f.lastVerifiedOn}
                  </p>
                  {stale && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-on-rose">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Rule older than 6 months — legal review recommended
                    </span>
                  )}
                </div>
              );
            })}
          </section>

          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Deadline Rules (IST)
            </h2>
            {deadlineRules.map((d) => {
              const stale = isOlderThanSixMonths(d.lastVerifiedOn);
              return (
                <div key={d.id} className="p-3.5 rounded-xl border border-mist dark:border-dark-outline-variant flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                      {d.filingType} · {d.label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full font-label text-[10px] font-semibold ${verificationBadgeClass(d.status)}`}>
                      {d.status}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-ink-muted">
                    Trigger: {d.triggerEvent} (+{d.offsetDays} days) · Verified {d.lastVerifiedOn}
                  </p>
                  {stale && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-on-rose">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Older than 6 months — verify against official rules
                    </span>
                  )}
                </div>
              );
            })}
          </section>

          <section className="lg:col-span-2 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Versioned IIC Rubric Configuration
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rubrics.map((r) => (
                <div key={r.id} className="p-3.5 rounded-xl border border-mist dark:border-dark-outline-variant">
                  <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                    Cycle {r.cycle} {r.active ? '(Active)' : ''}
                  </p>
                  <p className="font-mono text-[11px] text-ink-muted mt-1">
                    {r.categories.map((c) => `${c.label}: ${c.weightPct}%`).join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Jobs */}
      {tab === 'jobs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Trigger Background Worker Jobs
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {JOB_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => void handleRunJob(name)}
                  className="flex items-center justify-between px-3.5 min-h-[42px] rounded-xl border border-mist dark:border-dark-outline-variant hover:border-electric-violet text-left font-mono text-xs text-ink dark:text-dark-on-surface"
                >
                  <span>{name}</span>
                  <Play className="w-3.5 h-3.5 text-electric-violet shrink-0" />
                </button>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Recent Job Runs
            </h2>
            <div className="flex flex-col gap-2 max-h-96 overflow-y-auto">
              {jobs.length === 0 ? (
                <p className="font-body text-xs text-ink-muted">No jobs executed yet in this session.</p>
              ) : (
                jobs.map((j) => (
                  <div key={j.id} className="p-3 rounded-xl border border-mist dark:border-dark-outline-variant text-xs">
                    <div className="flex justify-between font-mono font-semibold">
                      <span>{j.jobName}</span>
                      <span className="text-on-mint">{j.status}</span>
                    </div>
                    <p className="font-body text-ink-muted mt-1">{j.summary}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Break-Glass & CSV */}
      {tab === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-spark-coral" />
              <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
                SUPER_ADMIN Break-Glass Grant
              </h2>
            </div>
            <p className="font-body text-xs text-ink-muted">
              Time-bounded IPR draft access grant. Always audit-logged and notifies the Convener.
            </p>
            <input
              type="text"
              value={breakGlassResourceId}
              onChange={(e) => setBreakGlassResourceId(e.target.value)}
              placeholder="IPR Request ID (e.g. ipr-pat-d1)"
              className="min-h-[40px] px-3.5 rounded-xl border border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm font-mono"
            />
            <textarea
              value={breakGlassReason}
              onChange={(e) => setBreakGlassReason(e.target.value)}
              rows={3}
              className="p-3 rounded-xl border border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm"
            />
            <button
              type="button"
              onClick={() => void handleBreakGlass()}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-full bg-spark-coral text-ink font-label text-xs font-semibold"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Issue Audited 2-Hour Grant</span>
            </button>
          </section>

          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Upload className="w-5 h-5 text-electric-violet" />
              <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
                Bulk CSV User Import (Preview-then-Apply)
              </h2>
            </div>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={4}
              className="p-3 rounded-xl border border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs font-mono"
            />
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => void handleCsvPreview()}
                className="min-h-[40px] px-4 rounded-full border border-mist dark:border-dark-outline-variant font-label text-xs font-semibold"
              >
                Preview Validation
              </button>
              <button
                type="button"
                onClick={() => void handleCsvApply()}
                className="min-h-[40px] px-5 rounded-full bg-electric-violet text-white font-label text-xs font-semibold"
              >
                Apply Import
              </button>
            </div>
            {csvPreview && (
              <div className="rounded-xl border border-mist p-3 text-xs font-mono flex flex-col gap-1">
                {csvPreview.map((row) => (
                  <div key={row.rowNo} className={row.valid ? 'text-on-mint' : 'text-on-rose'}>
                    Row {row.rowNo} ({row.email}): {row.valid ? 'VALID' : row.errors.join('; ')}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* DPDP Privacy */}
      {tab === 'dpdp' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Submit DPDP Act 2023 Request (90-Day Clock)
            </h2>
            <textarea
              value={dpdpDetails}
              onChange={(e) => setDpdpDetails(e.target.value)}
              rows={3}
              className="p-3 rounded-xl border border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm"
            />
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => void handleDpdpRequest('ACCESS')}
                className="min-h-[40px] px-4 rounded-full bg-electric-violet text-white font-label text-xs font-semibold"
              >
                Request Data Access
              </button>
              <button
                type="button"
                onClick={() => void handleDpdpRequest('ERASURE')}
                className="min-h-[40px] px-4 rounded-full border border-mist text-on-rose bg-rose-tint font-label text-xs font-semibold"
              >
                Request Erasure
              </button>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              {dpdpRequests.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-mist text-xs">
                  <div className="flex justify-between font-mono font-semibold">
                    <span>{r.type} · {r.status}</span>
                    <span>Due {r.dueBy}</span>
                  </div>
                  <p className="font-body text-ink-muted mt-1">{r.details}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-title text-base font-bold text-ink dark:text-dark-on-surface">
              Active &amp; Withdrawn Consent Records
            </h2>
            {consents.length === 0 ? (
              <p className="font-body text-xs text-ink-muted">No consent records found for this scope.</p>
            ) : (
              consents.map((c) => (
                <div key={c.id} className="p-3 rounded-xl border border-mist text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="font-semibold">{c.purpose}</span>
                    <span className={c.withdrawnAt ? 'text-on-rose' : 'text-on-mint'}>
                      {c.withdrawnAt ? 'WITHDRAWN' : 'ACTIVE'}
                    </span>
                  </div>
                  <p className="text-ink-muted mt-1">User {c.userId} · Given {c.givenAt.slice(0, 10)}</p>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
};
