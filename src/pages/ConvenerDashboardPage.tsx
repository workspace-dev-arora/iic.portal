import React from 'react';
import { EyeOff, FolderArchive, PackageCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CONVENER_DEPT_DATA, MENTOR_LOAD_DATA } from '../data/seed';
import { downloadTextFile, formatIstTimestamp, shortHash } from '../utils/crypto';

export const ConvenerDashboardPage: React.FC = () => {
  const { projects, auditEvents, pushToast } = useApp();

  const totalActive = 38 + projects.length;
  const filingsCount = 12 + projects.filter((p) => p.stageNumber >= 4).length;
  const stalledCount = 4 + projects.filter((p) => p.stalledDays > 14).length;

  const deptRows = CONVENER_DEPT_DATA.map((row) => {
    const liveDelta = projects.filter((p) => p.department === row.dept).length;
    const count = row.baseCount + liveDelta;
    return { ...row, count, widthPct: Math.min(100, Math.round((count / 20) * 100)) };
  });

  const pipelineRows = [
    { label: '1. Idea', count: 17 + projects.filter((p) => p.stageNumber === 1).length, color: 'bg-ink dark:bg-dark-on-surface', width: '100%' },
    { label: '2. Draft 1', count: 10 + projects.filter((p) => p.stageNumber === 2).length, color: 'bg-spark-coral', width: '65%' },
    { label: '3. Draft 2', count: 6 + projects.filter((p) => p.stageNumber === 3).length, color: 'bg-electric-violet', width: '42%' },
    { label: '4. Filing-ready', count: 3 + projects.filter((p) => p.stageNumber === 4).length, color: 'bg-amber', width: '24%' },
    { label: '5. Filed', count: 1 + projects.filter((p) => p.stageNumber === 5).length, color: 'bg-mint', width: '14%' },
  ];

  const handleGenerateEvidencePack = () => {
    const dossier = {
      packId: `IIC-NAAC-Q4-2026`,
      generatedAt: formatIstTimestamp(new Date()),
      privacyCompliance: 'Zero private IPR draft content included. Metadata & cryptographic seals only.',
      summary: {
        activeProjects: totalActive,
        iprFilingsThisQuarter: filingsCount,
        stalledProjects: stalledCount,
        sealedAuditEvents: auditEvents.length,
      },
      records: projects.map((p) => ({
        code: p.code,
        department: p.department,
        track: p.track,
        stage: p.stageLabel,
        ipHoldActive: p.ipHold,
        lastSealHash: p.lastSeal.hash,
        lastSealShort: shortHash(p.lastSeal.hash),
        lastSealTimestamp: p.lastSeal.timestamp,
      })),
      auditChainHead: auditEvents[0]?.hash || 'GENESIS',
    };
    downloadTextFile(
      'IIC-Launchpad-Evidence-Pack-Q4-2026.json',
      JSON.stringify(dossier, null, 2),
      'application/json'
    );
    pushToast(
      'Evidence pack exported',
      'Downloaded IIC-Launchpad-Evidence-Pack-Q4-2026.json (no private drafts exposed)',
      'success'
    );
  };

  return (
    <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-6">
      {/* Header & Privacy Notice */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
            Q4 2026 · CAMPUS INNOVATION OVERVIEW
          </span>
          <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface">
            Convener Dashboard
          </h1>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink-muted dark:text-dark-on-surface-variant">
          <EyeOff className="w-4 h-4 shrink-0" />
          <span className="font-label text-xs font-semibold">
            IPR draft content is hidden for your role
          </span>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* KPI 1 */}
        <article className="md:col-span-4 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant">
              Active projects
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold">
              +6 this month
            </span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <span className="font-display text-5xl font-bold text-ink dark:text-dark-on-surface tabular-nums leading-none">
              {totalActive}
            </span>
            <svg viewBox="0 0 80 28" className="w-20 h-7 text-electric-violet dark:text-dark-primary shrink-0" aria-hidden="true">
              <polyline fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points="2,22 16,19 30,21 44,13 58,10 78,4" />
            </svg>
          </div>
        </article>

        {/* KPI 2 */}
        <article className="md:col-span-4 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant">
              IPR filings this quarter
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold">
              9 Pat · 5 Copy
            </span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <span className="font-display text-5xl font-bold text-ink dark:text-dark-on-surface tabular-nums leading-none">
              {filingsCount}
            </span>
            <svg viewBox="0 0 80 28" className="w-20 h-7 text-mint shrink-0" aria-hidden="true">
              <polyline fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points="2,24 18,22 32,16 48,15 64,9 78,5" />
            </svg>
          </div>
        </article>

        {/* KPI 3 */}
        <article className="md:col-span-4 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant">
              Stalled projects
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold">
              &gt; 14d idle
            </span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <span className="font-display text-5xl font-bold text-ink dark:text-dark-on-surface tabular-nums leading-none">
              {stalledCount}
            </span>
            <svg viewBox="0 0 80 28" className="w-20 h-7 text-spark-coral shrink-0" aria-hidden="true">
              <polyline fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points="2,10 18,12 34,16 50,15 66,20 78,22" />
            </svg>
          </div>
        </article>

        {/* Projects by Department */}
        <section
          aria-label="Projects by department"
          className="md:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Projects by department
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
              {totalActive} total
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {deptRows.map((d) => (
              <div key={d.dept} className="flex items-center gap-3">
                <span className="w-16 font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  {d.dept}
                </span>
                <div className="flex-1 h-6 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                  <div className={`h-full rounded-lg ${d.colorClass}`} style={{ width: `${d.widthPct}%` }} />
                </div>
                <span className="w-8 text-right font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums">
                  {d.count}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* IPR Pipeline Funnel */}
        <section
          aria-label="IPR pipeline funnel by stage"
          className="md:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              IPR pipeline funnel
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              By stage
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {pipelineRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container"
              >
                <span className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                  {row.label}
                </span>
                <div className="flex items-center gap-3">
                  <div className="w-32 sm:w-36 h-2.5 rounded-full bg-mist dark:bg-dark-surface-variant overflow-hidden">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: row.width }} />
                  </div>
                  <span className="w-6 text-right font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums">
                    {row.count}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Mentor Load List */}
        <section
          aria-label="Mentor load"
          className="md:col-span-7 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Mentor load
            </h2>
            <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Active mentees &amp; review queue
            </span>
          </div>

          <div className="divide-y divide-mist dark:divide-dark-outline-variant">
            {MENTOR_LOAD_DATA.map((m) => (
              <div key={m.name} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-mint text-on-mint font-label text-xs font-bold flex items-center justify-center ring-2 ring-mint shrink-0">
                    {m.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface truncate">
                      {m.name}
                    </p>
                    <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                      {m.dept} · {m.activeProjects} active projects
                    </p>
                  </div>
                </div>
                {m.reviewsDue > 0 ? (
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold tabular-nums">
                    {m.reviewsDue} review{m.reviewsDue > 1 ? 's' : ''} due
                  </span>
                ) : (
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold">
                    On track
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Highlighted Tile: Generate Evidence Pack */}
        <section
          aria-label="Generate evidence pack"
          className="md:col-span-5 rounded-2xl bg-spark-coral text-ink p-6 shadow-sm flex flex-col justify-between gap-6"
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold">
                <FolderArchive className="w-3.5 h-3.5" />
                <span>NAAC / IIC Quarterly</span>
              </span>
              <span className="font-mono text-xs font-medium">Q4 2026</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-ink mt-1">
              Generate evidence pack
            </h2>
            <p className="font-body text-sm text-ink/90 leading-relaxed">
              Compile timestamped SHA-256 seals, filing receipts, and mentor sign-offs into one
              audit-ready dossier without exposing private drafts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerateEvidencePack}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-ink text-lime font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink"
          >
            <PackageCheck className="w-4 h-4" />
            <span>Generate evidence pack</span>
          </button>
        </section>
      </div>
    </div>
  );
};
