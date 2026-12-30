import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Contrast,
  Globe,
  Layers,
  Lock,
  Rocket,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { USERS } from '../data/seed';
import { SealStamp } from '../components/SealStamp';
import { Project, ShowcaseAsset } from '../types';

const TAG_STYLE_CYCLE = [
  'bg-mint-tint text-on-mint dark:bg-mint/20 dark:text-mint',
  'bg-electric-violet-tint text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container',
  'bg-lime text-on-lime',
  'bg-spark-coral-tint text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container',
  'bg-light-surface-container-low text-ink dark:bg-dark-surface-container dark:text-dark-on-surface',
];

const AssetGraphicFallback: React.FC<{ kind?: ShowcaseAsset['svgKind'] }> = ({ kind }) => {
  if (kind === 'controller') {
    return (
      <svg
        viewBox="0 0 180 100"
        className="w-full h-full max-w-[200px] text-ink dark:text-dark-on-secondary-container"
        aria-hidden="true"
      >
        <rect
          x="35"
          y="16"
          width="110"
          height="68"
          rx="8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <rect
          x="52"
          y="30"
          width="32"
          height="40"
          rx="4"
          fill="#D4F55C"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="116" cy="50" r="16" fill="#FF6B4A" />
      </svg>
    );
  }
  if (kind === 'chart') {
    return (
      <svg
        viewBox="0 0 180 100"
        className="w-full h-full max-w-[200px] text-on-mint dark:text-mint"
        aria-hidden="true"
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points="20,76 55,64 90,52 125,36 160,24"
        />
        <circle cx="55" cy="64" r="4" fill="currentColor" />
        <circle cx="90" cy="52" r="4" fill="currentColor" />
        <circle cx="125" cy="36" r="4" fill="currentColor" />
        <circle cx="160" cy="24" r="6" fill="#5B3DF5" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 180 100"
      className="w-full h-full max-w-[200px] text-ink dark:text-dark-on-primary-container"
      aria-hidden="true"
    >
      <rect
        x="20"
        y="20"
        width="140"
        height="60"
        rx="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <circle cx="55" cy="50" r="14" fill="#2FCB9A" />
      <line
        x1="82"
        y1="42"
        x2="140"
        y2="42"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <line
        x1="82"
        y1="58"
        x2="122"
        y2="58"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

const GalleryCard: React.FC<{ asset: ShowcaseAsset; onInspect: (asset: ShowcaseAsset) => void }> = ({
  asset,
  onInspect,
}) => {
  const [imageError, setImageError] = useState(false);
  const showImage = Boolean(asset.imageUrl) && !imageError;

  return (
    <figure className="group bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl overflow-hidden shadow-sm transition-transform duration-200 hover:-translate-y-0.5 flex flex-col">
      <button
        type="button"
        onClick={() => onInspect(asset)}
        className={`relative h-52 w-full overflow-hidden flex items-center justify-center focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet ${
          showImage ? 'bg-light-surface-container-low dark:bg-dark-surface-container' : asset.accentBg
        }`}
      >
        {showImage ? (
          <img
            src={asset.imageUrl}
            alt={asset.title}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6">
            <AssetGraphicFallback kind={asset.svgKind} />
          </div>
        )}
        <span className="sr-only">Inspect {asset.title}</span>
      </button>
      <figcaption className="p-4 flex flex-col gap-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <span className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
          {asset.title}
        </span>
        <span className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
          {asset.caption}
        </span>
      </figcaption>
    </figure>
  );
};

export const PublicShowcasePage: React.FC = () => {
  const { projects, activeProjectId, setActiveProjectId, navigate, darkMode, toggleDarkMode } = useApp();

  const publicProjects = useMemo(
    () => projects.filter((p) => p.publicShowcase && !p.ipHold),
    [projects]
  );

  const selectedProject: Project | undefined = useMemo(() => {
    const match = publicProjects.find((p) => p.id === activeProjectId);
    if (match) return match;
    return publicProjects.find((p) => p.shortCode === 'COP-011') || publicProjects[0];
  }, [publicProjects, activeProjectId]);

  const [showDirectory, setShowDirectory] = useState(false);
  const [lightboxAsset, setLightboxAsset] = useState<ShowcaseAsset | null>(null);

  const abstractParagraphs = useMemo(() => {
    if (!selectedProject) return [];
    const source = selectedProject.publicAbstract || selectedProject.summary;
    return source.split(/\n+/).filter(Boolean);
  }, [selectedProject]);

  const teamMembers = useMemo(() => {
    if (!selectedProject) return [];
    return selectedProject.teamIds
      .map((id) => USERS[id])
      .filter((u): u is NonNullable<typeof u> => Boolean(u));
  }, [selectedProject]);

  const showcaseAssets: ShowcaseAsset[] = useMemo(() => {
    if (!selectedProject) return [];
    if (selectedProject.showcaseAssets && selectedProject.showcaseAssets.length > 0) {
      return selectedProject.showcaseAssets;
    }
    return [
      {
        id: 'fallback-1',
        title: 'Primary Prototype Module',
        caption: 'Approved line diagram summarizing the public architecture.',
        accentBg: 'bg-electric-violet-tint dark:bg-dark-primary-container',
        svgKind: 'sensor',
      },
      {
        id: 'fallback-2',
        title: 'Field Enclosure Concept',
        caption: 'Weather-sealed enclosure layout cleared for showcase display.',
        accentBg: 'bg-spark-coral-tint dark:bg-dark-secondary-container',
        svgKind: 'controller',
      },
      {
        id: 'fallback-3',
        title: 'Campus Benchmark Trend',
        caption: 'Verified performance trajectory from testbed runs.',
        accentBg: 'bg-mint-tint dark:bg-mint/15',
        svgKind: 'chart',
      },
    ];
  }, [selectedProject]);

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setShowDirectory(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper dark:bg-dark-background text-ink dark:text-dark-on-background paper-grain">
      {/* Public Visitor Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-dark-surface/95 backdrop-blur border-b border-light-outline-variant dark:border-dark-outline-variant px-5 lg:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-3 min-w-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet rounded-lg"
        >
          <div className="w-9 h-9 rounded-xl bg-ink dark:bg-electric-violet flex items-center justify-center text-lime dark:text-white shrink-0">
            <Rocket className="w-5 h-5" />
          </div>
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface whitespace-nowrap">
              IIC Launchpad
            </span>
            <span className="hidden sm:inline font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant whitespace-nowrap">
              Public Showcase
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowDirectory((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant hover:text-ink dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container whitespace-nowrap transition-colors"
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>All Projects ({publicProjects.length})</span>
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Switch to light paper theme' : 'Switch to dark ink theme'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-ink dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-variant transition-colors"
          >
            <Contrast className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate('signin')}
            className="inline-flex items-center justify-center min-h-[40px] px-4 sm:px-5 rounded-full bg-electric-violet hover:bg-electric-violet/90 text-white font-label text-sm font-semibold whitespace-nowrap transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet"
          >
            Campus Sign In
          </button>
        </div>
      </header>

      {/* Expandable Public Projects Switcher */}
      {showDirectory && (
        <div className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
          <div className="max-w-[1120px] mx-auto px-6 py-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-mint" />
                <h2 className="font-headline text-base font-bold text-ink dark:text-dark-on-surface">
                  Published Cohort Releases
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowDirectory(false)}
                aria-label="Close project list"
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-ink dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {publicProjects.map((proj) => {
                const isActive = proj.id === selectedProject?.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => handleSelectProject(proj.id)}
                    className={`text-left p-4 rounded-xl border transition-all flex flex-col gap-2 ${
                      isActive
                        ? 'bg-ink text-paper border-ink dark:bg-electric-violet dark:border-electric-violet'
                        : 'bg-white dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-electric-violet'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-xs font-medium ${
                          isActive ? 'text-lime dark:text-white' : 'text-electric-violet dark:text-dark-on-primary-container'
                        }`}
                      >
                        {proj.shortCode} · {proj.department}
                      </span>
                      <ArrowRight className={`w-3.5 h-3.5 ${isActive ? 'text-lime dark:text-white' : 'text-ink-muted'}`} />
                    </div>
                    <p
                      className={`font-title text-sm font-semibold leading-snug ${
                        isActive ? 'text-paper' : 'text-ink dark:text-dark-on-surface'
                      }`}
                    >
                      {proj.title}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Projects under IP Hold remain hidden from the public showcase until creator &amp; IIC release approval.</span>
            </p>
          </div>
        </div>
      )}

      {/* Editorial Main */}
      <main className="flex-1 max-w-[1120px] w-full mx-auto px-6 py-12 flex flex-col gap-12">
        {!selectedProject ? (
          <div className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-10 text-center flex flex-col items-center gap-3">
            <Lock className="w-8 h-8 text-ink-muted" />
            <h1 className="font-headline text-2xl font-bold">No projects currently published</h1>
            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant max-w-md">
              All active lab inventions are currently held in private IP Hold vaults. Sign in with your campus account to review drafts.
            </p>
            <button
              type="button"
              onClick={() => navigate('signin')}
              className="mt-2 inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-electric-violet text-white font-label text-sm font-semibold"
            >
              Go to Campus Sign In
            </button>
          </div>
        ) : (
          <>
            {/* Quick switcher breadcrumb bar when multiple public projects exist */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('home')}
                className="inline-flex items-center gap-1.5 font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant hover:text-ink dark:hover:text-dark-on-surface"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to workspace</span>
              </button>
              {publicProjects.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto">
                  {publicProjects.map((proj) => {
                    const active = proj.id === selectedProject.id;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => handleSelectProject(proj.id)}
                        className={`px-3 py-1.5 rounded-full font-mono text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-ink text-lime dark:bg-electric-violet dark:text-white'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container text-ink-muted dark:text-dark-on-surface-variant hover:text-ink dark:hover:text-dark-on-surface'
                        }`}
                      >
                        {proj.shortCode}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* HERO: Big Editorial Type + Verified by IIC Seal */}
            <section
              aria-label="Project hero"
              className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-light-outline-variant dark:border-dark-outline-variant"
            >
              <div className="flex flex-col gap-4 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-mint-tint text-on-mint dark:bg-mint/20 dark:text-mint font-label text-xs font-semibold">
                    <Globe className="w-3.5 h-3.5" />
                    <span>Public Showcase · {selectedProject.track.replace(' Track', '')} {selectedProject.stageLabel}</span>
                  </span>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                    {selectedProject.shortCode} · Cohort 2026
                  </span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.06] text-ink dark:text-dark-on-surface text-balance">
                  {selectedProject.title}
                </h1>

                <p className="font-body text-base sm:text-lg text-ink-muted dark:text-dark-on-surface-variant max-w-2xl leading-relaxed text-pretty">
                  {selectedProject.summary}
                </p>
              </div>

              <div className="shrink-0 flex flex-col items-center gap-1 self-start md:self-end">
                <SealStamp variant="verified-badge" />
                <span className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                  {selectedProject.department} · Cleared
                </span>
              </div>
            </section>

            {/* ABSTRACT & IMPACT TAGS */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 flex flex-col gap-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-electric-violet dark:text-dark-primary" />
                  <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
                    Public Abstract
                  </h2>
                </div>
                {abstractParagraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className={`font-body text-base sm:text-[17px] leading-relaxed text-pretty ${
                      idx === 0
                        ? 'text-ink dark:text-dark-on-surface'
                        : 'text-ink-muted dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {paragraph}
                  </p>
                ))}

                {/* Clean Disclosure Verification Footer Card */}
                <div className="mt-2 p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldCheck className="w-5 h-5 text-mint shrink-0" />
                    <div className="min-w-0">
                      <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                        Release integrity recorded
                      </p>
                      <p className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant truncate tabular-nums">
                        {selectedProject.lastSeal.fileName} · {selectedProject.lastSeal.hash.slice(0, 12)}...
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                    {selectedProject.lastSeal.timestamp}
                  </span>
                </div>
              </div>

              <aside className="lg:col-span-5 flex flex-col gap-6">
                {/* Impact Tags */}
                <div className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-3">
                  <h2 className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface">
                    Impact tags
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {(selectedProject.impactTags && selectedProject.impactTags.length > 0
                      ? selectedProject.impactTags
                      : ['SDG Aligned', 'Campus Testbed', selectedProject.department]
                    ).map((tag, i) => (
                      <span
                        key={tag}
                        className={`px-3 py-1 rounded-full font-label text-xs font-semibold ${
                          TAG_STYLE_CYCLE[i % TAG_STYLE_CYCLE.length]
                        }`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Team (Names Hidden for Under-18 Members) */}
                <div className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-3">
                  <h2 className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface">
                    Project team
                  </h2>
                  <ul className="flex flex-col gap-3">
                    {teamMembers.map((member) => (
                      <li key={member.id} className="flex items-center gap-3">
                        <span
                          className={`w-9 h-9 rounded-full ${member.avatarBgClass} ${member.avatarTextClass} font-label text-xs font-bold flex items-center justify-center shrink-0`}
                        >
                          {member.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface truncate">
                            {member.name}
                          </p>
                          <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant truncate">
                            {member.role === 'mentor' ? 'Faculty Mentor' : member.name === selectedProject.leadInventor ? 'Lead Inventor' : 'Contributor'} · {member.department}
                          </p>
                        </div>
                      </li>
                    ))}

                    {selectedProject.hasMinorMember && (
                      <li className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-ink-muted dark:text-dark-on-surface-variant flex items-center justify-center shrink-0">
                          <UserCheck className="w-4 h-4" />
                        </span>
                        <div>
                          <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                            Team Member (Under 18)
                          </p>
                          <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                            Name hidden · Minor privacy protection
                          </p>
                        </div>
                      </li>
                    )}
                  </ul>

                  <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant leading-relaxed">
                    {selectedProject.hasMinorMember
                      ? 'Note: Names of contributors under 18 are withheld in accordance with IIC Launchpad’s minor-protection policy.'
                      : 'All named contributors signed consent for public exhibition.'}
                  </p>
                </div>
              </aside>
            </section>

            {/* GALLERY */}
            <section id="gallery" aria-label="Project gallery" className="flex flex-col gap-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
                  Gallery
                </h2>
                <span className="font-body text-xs font-medium text-ink-muted dark:text-dark-on-surface-variant">
                  Approved public visuals · Click to inspect
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {showcaseAssets.map((asset) => (
                  <GalleryCard key={asset.id} asset={asset} onInspect={setLightboxAsset} />
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Lightbox Modal for Gallery Asset Inspection */}
      {lightboxAsset && (
        <div
          className="fixed inset-0 z-50 bg-ink/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxAsset(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxAsset.title}
        >
          <div
            className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h3 className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface">
                {lightboxAsset.title}
              </h3>
              <button
                type="button"
                onClick={() => setLightboxAsset(null)}
                aria-label="Close preview"
                className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-ink dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className={`w-full aspect-[4/3] flex items-center justify-center ${lightboxAsset.imageUrl ? 'bg-ink/5' : lightboxAsset.accentBg}`}>
              {lightboxAsset.imageUrl ? (
                <img
                  src={lightboxAsset.imageUrl}
                  alt={lightboxAsset.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-3/4 h-3/4 flex items-center justify-center">
                  <AssetGraphicFallback kind={lightboxAsset.svgKind} />
                </div>
              )}
            </div>
            <div className="px-5 py-4 text-sm font-body text-ink-muted dark:text-dark-on-surface-variant">
              {lightboxAsset.caption}
            </div>
          </div>
        </div>
      )}

      {/* Public Footer */}
      <footer className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface py-5 px-6 text-center">
        <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
          Published with creator consent via IIC Launchpad · No private drafts or unreleased IP data are exposed on this page.
        </p>
      </footer>
    </div>
  );
};
