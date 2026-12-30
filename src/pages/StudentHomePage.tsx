import React, { useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  Edit3,
  Lock,
  MessageSquare,
  PlusCircle,
  Rocket,
  Route,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { JourneyPath } from '../components/JourneyPath';
import { shortHash } from '../utils/crypto';
import { Project } from '../types';

export const StudentHomePage: React.FC = () => {
  const {
    currentUser,
    projects,
    auditEvents,
    navigate,
    createProject,
  } = useApp();

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState<Project['department']>('CSE');
  const [track, setTrack] = useState<Project['track']>('Indian Patent · Provisional Track');
  const [summary, setSummary] = useState('');
  const [creating, setCreating] = useState(false);

  const displayedProjects = projects.slice(0, 3);
  const focusProject = projects[0];
  const recentAudit = auditEvents.slice(0, 3);
  const ipHoldCount = projects.filter((p) => p.ipHold).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const created = await createProject({ title, department, track, summary });
      setTitle('');
      setSummary('');
      setCreateOpen(false);
      navigate('workspace', created.id);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-8">
      {/* Greeting Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl lg:text-[48px] lg:leading-[54px] font-bold tracking-tight text-ink dark:text-dark-on-surface">
            Good morning, {currentUser.name.split(' ')[0]}
          </h1>
          <p className="font-body text-base text-ink-muted dark:text-dark-on-surface-variant">
            {projects.length} active lab repositories · {ipHoldCount} protected in IP Hold
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-ink text-lime font-label text-xs font-semibold">
          <Lock className="w-3.5 h-3.5" />
          <span>{ipHoldCount === projects.length ? 'All drafts in IP Hold' : `${ipHoldCount} vaults in IP Hold`}</span>
        </span>
      </section>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* My Projects (8 cols) */}
        <section className="lg:col-span-8 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
              My projects
            </h2>
            <button
              type="button"
              onClick={() => navigate('projects')}
              className="font-label text-sm font-semibold text-electric-violet dark:text-dark-on-primary-container hover:underline px-1 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet rounded-md"
            >
              View all ({projects.length})
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {displayedProjects.map((p) => {
              const barColor =
                p.stageNumber >= 4
                  ? 'bg-mint'
                  : p.stageNumber === 3
                  ? 'bg-electric-violet'
                  : 'bg-spark-coral';
              const badge = p.ipHold
                ? {
                    cls: 'bg-ink text-lime',
                    icon: Lock,
                    label: 'IP Hold',
                  }
                : p.stageNumber === 3
                ? {
                    cls: 'bg-amber-tint text-on-amber',
                    icon: Edit3,
                    label: p.stageLabel,
                  }
                : {
                    cls: 'bg-mint-tint text-on-mint',
                    icon: BadgeCheck,
                    label: 'Sealed',
                  };
              const BadgeIcon = badge.icon;

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate('workspace', p.id)}
                  className="text-left h-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant rounded-2xl p-4 transition-transform duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet"
                >
                  <div className="flex flex-col gap-2 w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-xs font-semibold ${badge.cls}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badge.label}</span>
                      </span>
                      <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                        {p.shortCode}
                      </span>
                    </div>
                    <h3 className="font-title text-base font-semibold text-ink dark:text-dark-on-surface">
                      {p.shortTitle}
                    </h3>
                    <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                      {p.updatedLabel}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 w-full">
                    <div className="flex items-center justify-between font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums">
                      <span>{p.stageLabel}</span>
                      <span>{p.progressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-mist dark:bg-dark-surface-variant overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${p.progressPct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Next Deadline Tile (4 cols) */}
        <section className="lg:col-span-4 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant">
              Next deadline
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold">
              <Calendar className="w-3.5 h-3.5" />
              <span>25 Dec 2026</span>
            </span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col">
              <p className="font-display text-5xl font-bold text-ink dark:text-dark-on-surface tabular-nums leading-none">
                {focusProject.nextActionDays} days
              </p>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant mt-2">
                {focusProject.stageLabel} submission for {focusProject.shortTitle}
              </p>
            </div>
            <svg className="w-20 h-10 text-spark-coral shrink-0" viewBox="0 0 80 40" fill="none" aria-hidden="true">
              <path
                d="M4 34 L18 26 L34 28 L48 16 L62 18 L76 6"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <button
            type="button"
            onClick={() => navigate('editor', focusProject.id)}
            className="inline-flex items-center justify-center min-h-[44px] w-full px-4 py-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-sm font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-variant transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet"
          >
            Open Draft 1 Editor
          </button>
        </section>

        {/* IPR Journey Tile (7 cols) */}
        <section className="lg:col-span-7 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
                IPR Journey
              </h2>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                {focusProject.shortTitle} · {focusProject.track}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('ipr', focusProject.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-spark-coral-tint text-light-on-secondary-container font-label text-xs font-semibold hover:opacity-90"
            >
              <Route className="w-3.5 h-3.5" />
              <span>Stage {focusProject.stageNumber} of 5 · {focusProject.stageLabel}</span>
            </button>
          </div>

          <JourneyPath
            stageNumber={focusProject.stageNumber}
            nextActor={focusProject.stageNumber === 2 ? 'Aarav' : focusProject.nextActor}
            compact
          />
        </section>

        {/* Mentor Feedback Tile (5 cols) */}
        <section className="lg:col-span-5 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
              Mentor feedback
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              2h ago
            </span>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant">
            <span className="w-9 h-9 rounded-full bg-mint text-on-mint font-label text-xs font-bold flex items-center justify-center ring-2 ring-mint shrink-0">
              KR
            </span>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                Dr. Kavita Rao · ECE Mentor
              </span>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
                &ldquo;{focusProject.comments[0]?.text || 'Tighten Claim 3 around the piezoelectric actuator tolerances before stamping Draft 1.'}&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('editor', focusProject.id)}
            className="font-label text-sm font-semibold text-electric-violet dark:text-dark-on-primary-container hover:underline self-start"
          >
            Reply in Draft 1
          </button>
        </section>

        {/* Activity Feed (8 cols) */}
        <section className="lg:col-span-8 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
              Activity feed
            </h2>
            <button
              type="button"
              onClick={() => navigate('audit')}
              className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant hover:text-electric-violet"
            >
              Tamper-evident log
            </button>
          </div>
          <div className="flex flex-col divide-y divide-mist dark:divide-dark-outline-variant">
            {recentAudit.map((ev) => {
              const isSeal = ev.action.toLowerCase().includes('seal') || ev.action.toLowerCase().includes('submit') || ev.action.toLowerCase().includes('sign');
              const isComment = ev.action.toLowerCase().includes('review') || ev.action.toLowerCase().includes('comment');
              return (
                <div key={ev.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        isSeal
                          ? 'bg-mint-tint text-on-mint'
                          : isComment
                          ? 'bg-electric-violet-tint text-light-on-primary-container'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container text-ink dark:text-dark-on-surface'
                      }`}
                    >
                      {isSeal ? (
                        <BadgeCheck className="w-4 h-4" />
                      ) : isComment ? (
                        <MessageSquare className="w-4 h-4" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="font-body text-sm text-ink dark:text-dark-on-surface truncate">
                        {ev.actorName} · {ev.action}
                      </p>
                      <p className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums truncate">
                        {ev.projectCode} · sha256:{shortHash(ev.hash)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant shrink-0 tabular-nums hidden sm:inline">
                    {ev.timestamp.replace(' IST', '')}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ONE Highlighted Tile: Coral "Start a new project" (4 cols) */}
        <section className="lg:col-span-4 bg-spark-coral text-ink rounded-2xl p-6 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-2">
            <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold">
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New Innovation</span>
            </span>
            <h2 className="font-headline text-3xl font-bold text-ink mt-1">
              Start a new project
            </h2>
            <p className="font-body text-sm text-ink/90 leading-relaxed">
              Log a prototype or research idea in IP Hold. Takes under 2 minutes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full px-5 py-2.5 rounded-full bg-ink text-lime font-label text-sm font-semibold transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink"
          >
            <Rocket className="w-4 h-4" />
            <span>Create Project Vault</span>
          </button>
        </section>
      </div>

      {/* Create Project Vault Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-vault-title"
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant shadow-xl p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="create-vault-title"
                  className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface"
                >
                  Create Project Vault
                </h2>
                <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant mt-1">
                  Initialized private in IP Hold with a SHA-256 genesis seal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close dialog"
                className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                  Project title
                </label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Ultrasonic Seed Grading Conveyor"
                  className="min-h-[44px] w-full px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none focus:ring-[3px] focus:ring-electric-violet/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as Project['department'])}
                    className="min-h-[44px] w-full px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none"
                  >
                    <option value="CSE">CSE</option>
                    <option value="ECE">ECE</option>
                    <option value="Mech">Mech</option>
                    <option value="Biotech">Biotech</option>
                    <option value="Design">Design</option>
                    <option value="Civil">Civil</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                    Protection track
                  </label>
                  <select
                    value={track}
                    onChange={(e) => setTrack(e.target.value as Project['track'])}
                    className="min-h-[44px] w-full px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none"
                  >
                    <option value="Indian Patent · Provisional Track">Indian Patent · Provisional</option>
                    <option value="Patent Track">Patent Track</option>
                    <option value="Copyright Track">Copyright Track</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                  Short summary
                </label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe the core technical problem and prototype approach..."
                  className="w-full p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none focus:ring-[3px] focus:ring-electric-violet/25"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[44px] px-5 rounded-full border border-mist dark:border-dark-outline-variant font-label text-sm font-semibold text-ink dark:text-dark-on-surface hover:bg-light-surface-container-low"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] px-6 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform disabled:opacity-60"
                >
                  {creating ? 'Sealing...' : 'Create Vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
