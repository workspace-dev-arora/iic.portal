import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  GitCompareArrows,
  Hourglass,
  Lock,
  MessageSquarePlus,
  Undo2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeWordDiff, shortHash } from '../utils/crypto';

export const ExpertReviewerPage: React.FC = () => {
  const {
    activeProject,
    navigate,
    toggleReviewChecklist,
    addAnchoredComment,
    submitReviewerDecision,
    pushToast,
  } = useApp();

  const [sectionTab, setSectionTab] = useState<'abstract' | 'claims' | 'description'>('abstract');
  const [decisionComment, setDecisionComment] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [showAddNote, setShowAddNote] = useState(false);

  const p = activeProject;
  const activeSection = useMemo(
    () => p.draftSections.find((s) => s.id === sectionTab) || p.draftSections[3],
    [p.draftSections, sectionTab]
  );

  const beforeText =
    activeSection.previousContent ||
    'No previous baseline recorded for this section yet.';
  const afterText =
    activeSection.content ||
    'Draft 2 content has not been entered for this section yet.';

  const diffTokens = useMemo(() => computeWordDiff(beforeText, afterText), [beforeText, afterText]);
  const sectionComments = p.anchoredComments.filter((c) => c.sectionId === sectionTab || sectionTab === 'abstract');
  const checkedCount = p.reviewChecklist.filter((c) => c.checked).length;

  const handleDecision = async (decision: 'approve' | 'return') => {
    if (!decisionComment.trim()) {
      pushToast(
        'Decision comment required',
        'Please note what is approved or what must be revised before continuing.',
        'warning'
      );
      return;
    }
    await submitReviewerDecision(p.id, decision, decisionComment.trim());
    setDecisionComment('');
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    await addAnchoredComment(p.id, sectionTab, newNoteText.trim());
    setNewNoteText('');
    setShowAddNote(false);
  };

  return (
    <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col gap-2">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant"
        >
          <button
            type="button"
            onClick={() => navigate('approvals')}
            className="hover:text-ink dark:hover:text-dark-on-surface"
          >
            Approvals
          </button>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-ink dark:text-dark-on-surface">{p.code}</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>Protected until filing</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-spark-coral-tint text-light-on-secondary-container font-label text-xs font-semibold">
                <GitCompareArrows className="w-3.5 h-3.5" />
                <span>Draft 1 → Draft 2 Review</span>
              </span>
            </div>
            <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface">
              {p.title}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-tint text-on-rose font-label text-xs font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-rose" aria-hidden="true" />
              <span>Removed</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-lime text-on-lime font-label text-xs font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-ink" aria-hidden="true" />
              <span>Added</span>
            </span>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div
        className="border-b border-mist dark:border-dark-outline-variant flex items-center gap-2 overflow-x-auto"
        role="tablist"
        aria-label="Changed sections"
      >
        {(
          [
            { id: 'abstract', label: 'Abstract (2 changes)' },
            { id: 'claims', label: 'Claims (4 changes)' },
            { id: 'description', label: 'Detailed Description (1 change)' },
          ] as const
        ).map((t) => {
          const active = sectionTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSectionTab(t.id)}
              className={`min-h-[44px] px-4 py-2 font-label text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                active
                  ? 'text-electric-violet dark:text-dark-on-primary-container border-electric-violet'
                  : 'text-ink-muted dark:text-dark-on-surface-variant border-transparent hover:text-ink dark:hover:text-dark-on-surface'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Cols: Diff + Anchored Comments */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <section aria-label="Side-by-side draft comparison" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Baseline */}
            <article className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-mist dark:border-dark-outline-variant">
                <div className="flex flex-col">
                  <span className="font-headline text-sm font-bold text-ink dark:text-dark-on-surface">
                    Draft 1 · Baseline
                  </span>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                    sha256:9f4c...8a2e · 18 Dec
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                  Previous
                </span>
              </div>

              <p className="font-body text-sm text-ink dark:text-dark-on-surface leading-relaxed">
                {diffTokens
                  .filter((tok) => tok.type !== 'add')
                  .map((tok, i) =>
                    tok.type === 'remove' ? (
                      <del key={i} className="bg-rose-tint text-on-rose px-1 rounded mr-1">
                        {tok.value}
                      </del>
                    ) : (
                      <span key={i} className="mr-1">
                        {tok.value}
                      </span>
                    )
                  )}
              </p>
            </article>

            {/* Current */}
            <article className="bg-white dark:bg-dark-surface border-2 border-electric-violet/40 dark:border-dark-primary rounded-2xl p-4 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-mist dark:border-dark-outline-variant">
                <div className="flex flex-col">
                  <span className="font-headline text-sm font-bold text-ink dark:text-dark-on-surface">
                    Draft 2 · Submitted
                  </span>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                    sha256:{shortHash(p.lastSeal.hash)} · 20 Dec
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold">
                  Current
                </span>
              </div>

              <p className="font-body text-sm text-ink dark:text-dark-on-surface leading-relaxed">
                {diffTokens
                  .filter((tok) => tok.type !== 'remove')
                  .map((tok, i) =>
                    tok.type === 'add' ? (
                      <ins
                        key={i}
                        className="no-underline bg-lime text-on-lime px-1 rounded font-medium mr-1"
                      >
                        {tok.value}
                      </ins>
                    ) : (
                      <span key={i} className="mr-1">
                        {tok.value}
                      </span>
                    )
                  )}
              </p>
            </article>
          </section>

          {/* Anchored Comments */}
          <section aria-label="Anchored review comments" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Anchored comments ({sectionComments.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddNote((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant font-label text-xs font-semibold text-ink dark:text-dark-on-surface hover:bg-light-surface-container"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Add anchored note</span>
              </button>
            </div>

            {showAddNote && (
              <form
                onSubmit={handleAddNote}
                className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 flex flex-col gap-3"
              >
                <textarea
                  rows={2}
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder={`Leave an anchored comment on ${activeSection.title}...`}
                  className="w-full p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddNote(false)}
                    className="px-4 py-1.5 rounded-full font-label text-xs font-semibold text-ink-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-full bg-electric-violet text-white font-label text-xs font-semibold"
                  >
                    Anchor comment
                  </button>
                </div>
              </form>
            )}

            {sectionComments.map((c) => (
              <article
                key={c.id}
                className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-electric-violet text-white font-mono text-xs">
                      #{c.marker}
                    </span>
                    <span
                      className={`w-7 h-7 rounded-full font-label text-xs font-bold flex items-center justify-center ${
                        c.authorRole === 'mentor'
                          ? 'bg-mint text-on-mint'
                          : 'bg-electric-violet text-white'
                      }`}
                    >
                      {c.authorInitials}
                    </span>
                    <span className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                      {c.authorName}
                    </span>
                    <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                      · {c.timestamp}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-xs font-semibold ${
                      c.status === 'Resolved'
                        ? 'bg-mint-tint text-on-mint'
                        : 'bg-amber-tint text-on-amber'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <p className="font-body text-sm text-ink dark:text-dark-on-surface leading-relaxed">
                  {c.text}
                </p>
              </article>
            ))}
          </section>
        </div>

        {/* Right 4 Cols: Checklist & Decision */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface">
                Stage checklist
              </h2>
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                {checkedCount} / {p.reviewChecklist.length}
              </span>
            </div>

            <ul className="flex flex-col gap-2.5">
              {p.reviewChecklist.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggleReviewChecklist(p.id, item.id)}
                    className="w-full text-left flex items-start gap-2.5 font-body text-xs text-ink dark:text-dark-on-surface hover:opacity-80"
                  >
                    {item.checked ? (
                      <CheckCircle2 className="w-[18px] h-[18px] text-mint shrink-0 mt-0.5" />
                    ) : (
                      <Hourglass className="w-[18px] h-[18px] text-amber shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm flex flex-col gap-4">
            <h2 className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface">
              Reviewer decision
            </h2>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="review-comment"
                className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface"
              >
                Decision comment <span className="text-rose">*</span>
              </label>
              <textarea
                id="review-comment"
                required
                rows={4}
                value={decisionComment}
                onChange={(e) => setDecisionComment(e.target.value)}
                placeholder="Required: note what is approved or what must be revised before sealing Draft 2..."
                className="w-full rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant p-3 font-body text-sm text-ink dark:text-dark-on-surface placeholder:text-ink-muted focus:border-electric-violet focus:outline-none focus:ring-[3px] focus:ring-electric-violet/25"
              />
              <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                Required for both Approve and Return. Recorded in the audit log.
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handleDecision('approve')}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                <BadgeCheck className="w-4 h-4" />
                <span>Approve &amp; seal Draft 2</span>
              </button>

              <button
                type="button"
                onClick={() => handleDecision('return')}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-rose-tint border border-rose text-on-rose font-label text-sm font-semibold hover:opacity-90 transition-opacity"
              >
                <Undo2 className="w-4 h-4" />
                <span>Return for revision</span>
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
