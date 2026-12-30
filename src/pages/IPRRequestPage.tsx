import React from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  Gavel,
  Hourglass,
  Lock,
  Radio,
  Route,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { JourneyPath } from '../components/JourneyPath';
import { SealStamp } from '../components/SealStamp';
import { shortHash } from '../utils/crypto';

export const IPRRequestPage: React.FC = () => {
  const {
    activeProject,
    navigate,
    submitDraftForReview,
    sendGentleNudge,
    verifyDeadline,
    confirmInventor,
  } = useApp();

  const p = activeProject;
  const confirmedCount = p.inventors.filter((i) => i.status === 'Confirmed').length;

  return (
    <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col gap-3">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant"
        >
          <button
            type="button"
            onClick={() => navigate('projects')}
            className="hover:text-ink dark:hover:text-dark-on-surface"
          >
            IPR Requests
          </button>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-ink dark:text-dark-on-surface">{p.code}</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>{p.ipHold ? 'Protected until filing' : 'IP Hold lifted'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold">
                <Gavel className="w-3.5 h-3.5" />
                <span>{p.track}</span>
              </span>
            </div>
            <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface">
              {p.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('workspace', p.id)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-sm font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet"
            >
              <FileText className="w-4 h-4" />
              <span>Open Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => submitDraftForReview(p.id, 'Draft 2')}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
            >
              <Upload className="w-4 h-4" />
              <span>Submit Draft 2</span>
            </button>
          </div>
        </div>
      </div>

      {/* Large Journey Path Card */}
      <section
        aria-label="IPR Filing Journey"
        className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Route className="w-5 h-5 text-spark-coral" />
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              The Journey Path
            </h2>
          </div>
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
            Stage {p.stageNumber} of 5 · Updated 18 Dec 2026
          </span>
        </div>

        <JourneyPath stageNumber={p.stageNumber} nextActor={p.nextActor} />
      </section>

      {/* Next-Action Coral Card */}
      <section
        aria-label="Next action"
        className="rounded-2xl bg-spark-coral-tint dark:bg-dark-secondary-container border border-spark-coral p-6 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-full bg-spark-coral text-ink flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-xs font-semibold uppercase tracking-wide text-light-on-secondary-container dark:text-dark-on-secondary-container">
                Next action
              </span>
              <span className="font-mono text-xs text-light-on-secondary-container dark:text-dark-on-secondary-container">
                · Due {p.nextActionDue}
              </span>
            </div>
            <h2 className="font-headline text-2xl font-bold text-light-on-secondary-container dark:text-dark-on-secondary-container">
              {p.nextActionTitle}
            </h2>
            <p className="font-body text-sm text-light-on-secondary-container dark:text-dark-on-secondary-container leading-relaxed">
              {p.nextActionDetail}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('editor', p.id)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-ink text-lime font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform"
          >
            <span>Open Draft Editor</span>
          </button>
          <button
            type="button"
            onClick={() => sendGentleNudge(p.id)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-sm font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
          >
            <BellRing className="w-4 h-4" />
            <span>Send gentle nudge</span>
          </button>
        </div>
      </section>

      {/* Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Stage Summary */}
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Stage summary · {p.stageLabel}
              </h2>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold tabular-nums">
                <span>2 of 3 checks done</span>
              </span>
            </div>

            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
              Your invention disclosure and initial piezoelectric actuator drawings are sealed. Once{' '}
              {p.mentorName} signs off on the novelty note, you can submit Draft 2 with full
              provisional claims.
            </p>

            <ul className="flex flex-col gap-2.5 pt-1">
              <li className="flex items-center gap-3 font-body text-sm text-ink dark:text-dark-on-surface">
                <CheckCircle2 className="w-[18px] h-[18px] text-mint shrink-0" />
                <span>Invention disclosure &amp; block diagram sealed</span>
              </li>
              <li className="flex items-center gap-3 font-body text-sm text-ink dark:text-dark-on-surface">
                <CheckCircle2 className="w-[18px] h-[18px] text-mint shrink-0" />
                <span>Student co-inventors confirmed ({confirmedCount}/{p.inventors.length})</span>
              </li>
              <li className="flex items-center gap-3 font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                <Radio className="w-[18px] h-[18px] text-spark-coral shrink-0" />
                <span>Faculty mentor prior-art review in progress</span>
              </li>
            </ul>
          </section>

          {/* Filing Deadlines */}
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Filing deadlines
              </h2>
              <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                Click badge to verify date with IIC
              </span>
            </div>

            <div className="divide-y divide-mist dark:divide-dark-outline-variant">
              {p.deadlines.map((dl) => (
                <div
                  key={dl.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                      {dl.label}
                    </span>
                    <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                      {dl.date} · {dl.note}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => verifyDeadline(p.id, dl.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs font-semibold transition-colors ${
                      dl.verified
                        ? 'bg-mint-tint text-on-mint'
                        : 'bg-amber-tint text-on-amber hover:opacity-90'
                    }`}
                  >
                    {dl.verified ? (
                      <>
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>Verified</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Unverified</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right 5 Cols */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Inventor Confirmation */}
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Inventor confirmation
              </h2>
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                {confirmedCount} / {p.inventors.length} signed
              </span>
            </div>

            <ul className="flex flex-col gap-3">
              {p.inventors.map((inv) => {
                const avatarStyle =
                  inv.role === 'mentor'
                    ? 'bg-mint text-on-mint ring-mint'
                    : inv.role === 'convener'
                    ? 'bg-spark-coral text-ink ring-spark-coral'
                    : 'bg-electric-violet text-white ring-electric-violet';
                return (
                  <li key={inv.userId} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full font-label text-xs font-bold flex items-center justify-center ring-2 shrink-0 ${avatarStyle}`}
                      >
                        {inv.initials}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface truncate">
                          {inv.name}
                        </span>
                        <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant truncate">
                          {inv.roleTitle}
                        </span>
                      </div>
                    </div>

                    {inv.status === 'Confirmed' ? (
                      <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>Confirmed</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => confirmInventor(p.id, inv.userId)}
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-xs font-semibold hover:opacity-90 ${
                          inv.status === 'Reviewing'
                            ? 'bg-amber-tint text-on-amber'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container text-ink-muted dark:text-dark-on-surface-variant border border-mist dark:border-dark-outline-variant'
                        }`}
                      >
                        {inv.status === 'Reviewing' && <Hourglass className="w-3 h-3" />}
                        <span>{inv.status}</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Draft Seal Card */}
          <section
            aria-label="Cryptographic Draft Seal"
            className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col items-center text-center gap-4"
          >
            <div className="flex items-center justify-between w-full">
              <span className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Draft Seal
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold">
                <BadgeCheck className="w-3.5 h-3.5" />
                <span>Timestamped</span>
              </span>
            </div>

            <SealStamp variant="jagged" label="SEALED" subLabel={p.lastSeal.label} />

            <div className="w-full rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant p-3 flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                {p.lastSeal.fileName}
              </span>
              <span className="font-mono text-sm font-medium text-ink dark:text-dark-on-surface tabular-nums">
                sha256:{shortHash(p.lastSeal.hash)}
              </span>
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                {p.lastSeal.timestamp}
              </span>
            </div>

            <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Your idea is safe here. Nobody sees it until you say so.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
