import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Bold,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  CloudCheck,
  Contrast,
  Edit3,
  FilePenLine,
  Hash,
  Info,
  Italic,
  List,
  Lock,
  Redo2,
  Save,
  Send,
  ThumbsDown,
  ThumbsUp,
  Undo2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  countReferenceNumerals,
  countWords,
  detectPromotionalTerms,
} from '../utils/crypto';

export const PatentDraftEditorPage: React.FC = () => {
  const {
    activeProject,
    navigate,
    toggleDarkMode,
    currentUser,
    updateDraftSection,
    saveDraftSnapshot,
    submitDraftForReview,
    pushToast,
    lastSavedAt,
  } = useApp();

  const sections = activeProject.draftSections;
  const [activeSectionId, setActiveSectionId] = useState<string>('abstract');
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeSection = useMemo(
    () => sections.find((s) => s.id === activeSectionId) || sections[0],
    [sections, activeSectionId]
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsAgo(Math.max(1, Math.floor((Date.now() - lastSavedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lastSavedAt]);

  const wordCount = countWords(activeSection.content);
  const overWordLimit = wordCount > activeSection.wordLimit;
  const refNumeralCount = countReferenceNumerals(activeSection.content);
  const promoTerms = detectPromotionalTerms(activeSection.content);
  const blockingCount = (overWordLimit ? 1 : 0) + (promoTerms.length > 0 ? 1 : 0);

  const completedSectionsCount = sections.filter((s) => {
    if (s.isFigCount) return (s.figCount || 0) >= (s.figTarget || 3);
    return countWords(s.content) > 0;
  }).length;
  const readinessPct = Math.round((completedSectionsCount / sections.length) * 100);

  const handleSelectSection = (id: string) => {
    setActiveSectionId(id);
    setUndoStack([]);
    setRedoStack([]);
  };

  const applyContentChange = (nextVal: string) => {
    setUndoStack((prev) => [...prev.slice(-20), activeSection.content]);
    setRedoStack([]);
    updateDraftSection(activeProject.id, activeSection.id, nextVal);
  };

  const handleInsertText = (insertion: string, wrap = false) => {
    const el = textareaRef.current;
    if (!el) {
      applyContentChange(`${activeSection.content}${insertion}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = activeSection.content.slice(start, end);
    const replacement = wrap ? `${insertion}${selected || 'term'}${insertion}` : insertion;
    const next =
      activeSection.content.slice(0, start) + replacement + activeSection.content.slice(end);
    applyContentChange(next);
    window.setTimeout(() => {
      el.focus();
      const pos = start + replacement.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevVal = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, activeSection.content]);
    setUndoStack((u) => u.slice(0, -1));
    updateDraftSection(activeProject.id, activeSection.id, prevVal);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextVal = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, activeSection.content]);
    setRedoStack((r) => r.slice(0, -1));
    updateDraftSection(activeProject.id, activeSection.id, nextVal);
  };

  const handleRunChecks = () => {
    if (blockingCount === 0) {
      pushToast('All blocking checks passed', `${wordCount}/${activeSection.wordLimit} words · ${refNumeralCount} ref. numerals`, 'success');
    } else {
      pushToast(
        `${blockingCount} blocking issue${blockingCount > 1 ? 's' : ''} found`,
        promoTerms.length > 0
          ? `Remove promotional term: "${promoTerms[0]}"`
          : `Trim section under ${activeSection.wordLimit} words`,
        'error'
      );
    }
  };

  const handleSubmitForReview = async () => {
    if (blockingCount > 0) {
      pushToast(
        'Cannot submit yet',
        promoTerms.length > 0
          ? `Replace "${promoTerms[0]}" with measurable technical language first.`
          : `Reduce ${activeSection.title} below ${activeSection.wordLimit} words.`,
        'error'
      );
      return;
    }
    await submitDraftForReview(activeProject.id, 'Draft 2');
    navigate('review', activeProject.id);
  };

  const handleQuickReplacePromo = () => {
    if (promoTerms.length === 0) return;
    const next = activeSection.content.replace(
      /\baffordable\b/gi,
      'low-power, reduced-part-count'
    );
    applyContentChange(next);
    pushToast('Promotional term replaced', 'Updated to measurable technical wording', 'success');
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper dark:bg-dark-background text-ink dark:text-dark-on-background">
      {/* Sticky Top Studio Header */}
      <header className="sticky top-0 z-20 bg-white dark:bg-dark-surface border-b border-mist dark:border-dark-outline-variant px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('ipr', activeProject.id)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold hover:bg-light-surface-container shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>IPR Request</span>
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-ink dark:bg-electric-violet flex items-center justify-center text-lime dark:text-white shrink-0">
              <FilePenLine className="w-4 h-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-headline text-sm sm:text-base font-bold text-ink dark:text-dark-on-surface truncate">
                  {activeProject.title}
                </span>
                <span className="hidden sm:inline font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant shrink-0">
                  {activeProject.code}
                </span>
              </div>
              <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant truncate">
                Patent First Draft · Guided Form 2 Specification
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold whitespace-nowrap">
            <Lock className="w-3.5 h-3.5" />
            <span>Protected until filing</span>
          </span>
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle dark mode"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface"
          >
            <Contrast className="w-4 h-4" />
          </button>
          <div className="hidden sm:inline-flex items-center gap-2 min-h-[40px] pl-1.5 pr-3 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant">
            <span
              className={`w-7 h-7 rounded-full ${currentUser.avatarBgClass} ${currentUser.avatarTextClass} font-label text-xs font-bold flex items-center justify-center`}
            >
              {currentUser.initials}
            </span>
            <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface whitespace-nowrap">
              {currentUser.name}
            </span>
          </div>
        </div>
      </header>

      {/* 3-Column Split-Screen Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* LEFT PANEL: Section List */}
        <aside
          aria-label="Patent specification sections"
          className="lg:col-span-3 bg-white dark:bg-dark-surface border-b lg:border-b-0 lg:border-r border-mist dark:border-dark-outline-variant p-4 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between px-2">
            <h2 className="font-headline text-base font-bold text-ink dark:text-dark-on-surface">
              Draft 1 Sections
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
              {completedSectionsCount} / {sections.length} done
            </span>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Specification sections">
            {sections.map((s) => {
              const isSelected = s.id === activeSection.id;
              const wc = countWords(s.content);
              const done = s.isFigCount ? (s.figCount || 0) >= (s.figTarget || 3) : wc > 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-current={isSelected ? 'step' : undefined}
                  onClick={() => handleSelectSection(s.id)}
                  className={`w-full text-left flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl transition-colors ${
                    isSelected
                      ? 'bg-electric-violet-tint dark:bg-dark-primary-container border border-electric-violet/30 dark:border-dark-primary'
                      : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {isSelected ? (
                      <Edit3 className="w-4 h-4 text-spark-coral shrink-0" />
                    ) : done ? (
                      <CheckCircle2 className="w-4 h-4 text-mint shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-ink-muted dark:text-dark-on-surface-variant shrink-0" />
                    )}
                    <span className="flex flex-col min-w-0">
                      <span
                        className={`font-label text-sm font-semibold truncate ${
                          isSelected
                            ? 'text-light-on-primary-container dark:text-dark-on-primary-container'
                            : done
                            ? 'text-ink dark:text-dark-on-surface'
                            : 'text-ink-muted dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {s.title}
                      </span>
                      {isSelected && (
                        <span className="font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container tabular-nums">
                          {wc} / {s.wordLimit} words
                        </span>
                      )}
                    </span>
                  </span>
                  {!isSelected && (
                    <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums shrink-0">
                      {s.isFigCount ? `${s.figCount}/${s.figTarget} figs` : `${wc} / ${s.wordLimit}`}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Readiness Card */}
          <div className="mt-auto p-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                Draft 1 readiness
              </span>
              <span className="font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums">
                {readinessPct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-mist dark:bg-dark-surface-variant overflow-hidden">
              <div
                className="h-full bg-spark-coral rounded-full transition-all"
                style={{ width: `${readinessPct}%` }}
              />
            </div>
            <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
              Complete Abstract, Detailed Description &amp; Claims to unlock Mentor Review.
            </p>
          </div>
        </aside>

        {/* CENTRE PANEL: Rich-Text Editor */}
        <main className="lg:col-span-5 p-6 flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                SECTION {activeSection.index}
              </span>
              <h1 className="font-display text-3xl font-bold text-ink dark:text-dark-on-surface">
                {activeSection.title}
              </h1>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-xs tabular-nums ${
                overWordLimit
                  ? 'bg-rose-tint text-on-rose'
                  : 'bg-mint-tint text-on-mint'
              }`}
            >
              {overWordLimit ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {wordCount} / {activeSection.wordLimit} words
              </span>
            </span>
          </div>

          <div className="flex-1 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-[420px]">
            {/* Formatting Toolbar */}
            <div
              role="toolbar"
              aria-label="Text formatting"
              className="px-3 py-2 border-b border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                aria-label="Bold"
                onClick={() => handleInsertText('**', true)}
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-ink dark:text-dark-on-surface hover:bg-white dark:hover:bg-dark-surface-variant"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Italic"
                onClick={() => handleInsertText('_', true)}
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-ink dark:text-dark-on-surface hover:bg-white dark:hover:bg-dark-surface-variant"
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Bulleted list"
                onClick={() => handleInsertText('\n• ')}
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-ink dark:text-dark-on-surface hover:bg-white dark:hover:bg-dark-surface-variant"
              >
                <List className="w-4 h-4" />
              </button>
              <span className="w-px h-5 bg-mist dark:bg-dark-outline-variant mx-1" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleInsertText(` (${10 + (refNumeralCount + 1) * 2})`)}
                className="h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-electric-violet dark:text-dark-on-primary-container font-label text-xs font-semibold hover:bg-white dark:hover:bg-dark-surface-variant whitespace-nowrap"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Insert Ref. Numeral</span>
              </button>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Undo"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-ink-muted dark:text-dark-on-surface-variant hover:bg-white dark:hover:bg-dark-surface-variant disabled:opacity-40"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Redo"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-ink-muted dark:text-dark-on-surface-variant hover:bg-white dark:hover:bg-dark-surface-variant disabled:opacity-40"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 flex-1 flex flex-col gap-4">
              <label htmlFor="section-editor" className="sr-only">
                {activeSection.title} text editor
              </label>
              <textarea
                id="section-editor"
                ref={textareaRef}
                rows={13}
                value={activeSection.content}
                onChange={(e) => applyContentChange(e.target.value)}
                placeholder={`Write your ${activeSection.title.toLowerCase()} here following the format rule on the right...`}
                className="w-full flex-1 resize-none border-0 bg-transparent p-0 font-body text-base text-ink dark:text-dark-on-surface placeholder:text-ink-muted/60 focus:ring-0 focus:outline-none leading-relaxed"
              />

              {/* Live Promotional Term Alert */}
              {promoTerms.length > 0 && (
                <div className="rounded-xl bg-rose-tint border border-rose p-3 flex flex-wrap items-center justify-between gap-2 text-on-rose">
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="font-body text-xs leading-relaxed">
                      <span className="font-label font-semibold">Promotional term detected:</span>{' '}
                      Replace <span className="font-mono font-semibold">&ldquo;{promoTerms[0]}&rdquo;</span>{' '}
                      with measurable technical language (e.g.,{' '}
                      <span className="font-mono">&ldquo;low-power, reduced-part-count&rdquo;</span>).
                    </p>
                  </div>
                  {promoTerms.includes('affordable') && (
                    <button
                      type="button"
                      onClick={handleQuickReplacePromo}
                      className="px-3 py-1 rounded-full bg-ink text-lime font-label text-[11px] font-semibold shrink-0 hover:opacity-90"
                    >
                      Apply fix
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>

        {/* RIGHT PANEL: Guidance & Automated Checks */}
        <aside
          aria-label="Guidance and automated checks"
          className="lg:col-span-4 bg-light-surface-container-low dark:bg-dark-surface-container-low border-t lg:border-t-0 lg:border-l border-mist dark:border-dark-outline-variant p-6 flex flex-col gap-4"
        >
          {/* Format Rule */}
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-electric-violet dark:text-dark-primary">
              <BookOpen className="w-4 h-4 shrink-0" />
              <h2 className="font-headline text-sm font-bold text-ink dark:text-dark-on-surface">
                {activeSection.formatRuleTitle}
              </h2>
            </div>
            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
              {activeSection.formatRuleBody}
            </p>
          </section>

          {/* Good Example */}
          <section className="rounded-2xl bg-mint-tint border border-mint p-4 text-on-mint flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <ThumbsUp className="w-4 h-4 shrink-0" />
              <h3 className="font-label text-sm font-semibold">Good example</h3>
            </div>
            <p className="font-body text-xs leading-relaxed">{activeSection.goodExample}</p>
          </section>

          {/* Bad Example */}
          <section className="rounded-2xl bg-rose-tint border border-rose p-4 text-on-rose flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <ThumbsDown className="w-4 h-4 shrink-0" />
              <h3 className="font-label text-sm font-semibold">Bad example</h3>
            </div>
            <p className="font-body text-xs leading-relaxed">{activeSection.badExample}</p>
          </section>

          {/* Automated Checks */}
          <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-sm font-bold text-ink dark:text-dark-on-surface">
                Automated checks
              </h2>
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                {blockingCount} blocking
              </span>
            </div>

            <ul className="flex flex-col gap-2.5">
              <li className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  {overWordLimit ? (
                    <Ban className="w-4 h-4 text-rose shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-mint shrink-0 mt-0.5" />
                  )}
                  <span className="font-body text-xs text-ink dark:text-dark-on-surface">
                    Word count ≤ {activeSection.wordLimit} words
                  </span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full font-label text-xs font-semibold ${
                    overWordLimit ? 'bg-rose-tint text-on-rose' : 'bg-mint-tint text-on-mint'
                  }`}
                >
                  {overWordLimit ? 'Blocking' : 'Pass'}
                </span>
              </li>

              <li className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      refNumeralCount > 0 ? 'text-mint' : 'text-amber'
                    }`}
                  />
                  <span className="font-body text-xs text-ink dark:text-dark-on-surface">
                    Reference numerals in ()
                  </span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full font-label text-xs font-semibold tabular-nums ${
                    refNumeralCount > 0 ? 'bg-mint-tint text-on-mint' : 'bg-amber-tint text-on-amber'
                  }`}
                >
                  {refNumeralCount > 0 ? `Pass (${refNumeralCount})` : 'Add refs'}
                </span>
              </li>

              <li className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  {promoTerms.length > 0 ? (
                    <Ban className="w-4 h-4 text-rose shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-mint shrink-0 mt-0.5" />
                  )}
                  <span className="font-body text-xs text-ink dark:text-dark-on-surface">
                    No promotional adjectives
                  </span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full font-label text-xs font-semibold ${
                    promoTerms.length > 0 ? 'bg-rose-tint text-on-rose' : 'bg-mint-tint text-on-mint'
                  }`}
                >
                  {promoTerms.length > 0 ? 'Blocking' : 'Pass'}
                </span>
              </li>

              <li className="flex items-start justify-between gap-2 pt-2 border-t border-mist dark:border-dark-outline-variant">
                <div className="flex items-start gap-2 min-w-0">
                  <Info className="w-4 h-4 text-amber shrink-0 mt-0.5" />
                  <span className="font-body text-xs text-ink dark:text-dark-on-surface">
                    {activeSection.advisoryNote}
                  </span>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold">
                  Advisory
                </span>
              </li>
            </ul>
          </section>
        </aside>
      </div>

      {/* Sticky Bottom Action Bar */}
      <footer className="sticky bottom-0 z-20 bg-white dark:bg-dark-surface border-t border-mist dark:border-dark-outline-variant px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-ink-muted dark:text-dark-on-surface-variant">
          <CloudCheck className="w-4 h-4 text-mint" />
          <span className="font-body text-xs">
            Saved {secondsAgo}s ago · Private IP Hold
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => saveDraftSnapshot(activeProject.id)}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-sm font-semibold hover:bg-light-surface-container"
          >
            <Save className="w-4 h-4" />
            <span>Save draft</span>
          </button>

          <button
            type="button"
            onClick={handleRunChecks}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-full bg-white dark:bg-dark-surface border border-electric-violet text-electric-violet dark:text-dark-on-primary-container font-label text-sm font-semibold hover:bg-electric-violet-tint dark:hover:bg-dark-primary-container"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Run checks</span>
          </button>

          <button
            type="button"
            onClick={handleSubmitForReview}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
          >
            <Send className="w-4 h-4" />
            <span>Submit for review</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
