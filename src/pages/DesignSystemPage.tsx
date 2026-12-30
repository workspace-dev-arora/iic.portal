import React from 'react';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  BookOpen,
  Clock,
  EyeOff,
  FileCode2,
  Link2,
  Lock,
  Shield,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { JourneyPath } from '../components/JourneyPath';
import { SealStamp } from '../components/SealStamp';

const COLOR_TOKENS: Array<{
  name: string;
  hex: string;
  swatchClass: string;
  textLabel?: string;
  darkCard?: boolean;
}> = [
  { name: 'Paper', hex: '#FAF6EE', swatchClass: 'bg-paper border border-mist' },
  { name: 'Ink', hex: '#12113A', swatchClass: 'bg-ink' },
  { name: 'Electric Violet', hex: '#5B3DF5', swatchClass: 'bg-electric-violet' },
  { name: 'Spark Coral', hex: '#FF6B4A', swatchClass: 'bg-spark-coral' },
  { name: 'Lime', hex: '#D4F55C', swatchClass: 'bg-lime flex items-center justify-center', textLabel: 'On Ink' },
  { name: 'Mint', hex: '#2FCB9A', swatchClass: 'bg-mint' },
  { name: 'Amber', hex: '#FFB020', swatchClass: 'bg-amber' },
  { name: 'Rose', hex: '#E5484D', swatchClass: 'bg-rose' },
  { name: 'Mist', hex: '#E7E1D6', swatchClass: 'bg-mist' },
  {
    name: 'Dark Ink Surface',
    hex: '#0E0D2B / #1B1A45',
    swatchClass: 'bg-dark-surface border border-dark-outline-variant',
    darkCard: true,
  },
];

export const DesignSystemPage: React.FC = () => {
  const { pushToast, toggleDarkMode, darkMode } = useApp();

  const copyHex = (name: string, hex: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(hex.split('/')[0].trim()).catch(() => undefined);
    }
    pushToast(`Copied ${name} token`, hex, 'info');
  };

  return (
    <div className="max-w-[1200px] w-full mx-auto px-5 sm:px-8 py-8 flex flex-col gap-12">
      {/* Hero Banner */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-ink text-lime font-label text-xs font-semibold">
            <BookOpen className="w-4 h-4" />
            <span>IIC Launchpad · Design System v1.0</span>
          </div>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
          >
            <span>Preview {darkMode ? 'Light Paper' : 'Dark Ink'} mode</span>
          </button>
        </div>

        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-ink dark:text-dark-on-surface text-balance">
          Lab notebook warmth meets cryptographic IP trust.
        </h1>
        <p className="font-body text-base sm:text-lg text-ink-muted dark:text-dark-on-surface-variant max-w-2xl leading-relaxed text-pretty">
          Built on an 8px grid with warm Paper surfaces, bold Bricolage Grotesque headings, DM Sans UI copy, and JetBrains Mono for SHA-256 seals.
        </p>
      </section>

      {/* Section 1: Signature Patterns */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-ink dark:text-dark-on-surface">
            1. Signature Patterns
          </h2>
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
            JOURNEY · SEAL · VAULT
          </span>
        </div>

        {/* The Journey Path Card */}
        <article className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-title text-lg font-semibold text-ink dark:text-dark-on-surface">
                The Journey Path
              </h3>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant mt-0.5">
                5-checkpoint IPR progression for{' '}
                <span className="font-semibold text-ink dark:text-dark-on-surface">
                  Solar-Powered Millet Dryer (IIC-2026-PAT-019)
                </span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-spark-coral-tint text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-xs font-semibold">
              <Clock className="w-3.5 h-3.5" />
              <span>Stage 3 of 5 · Active</span>
            </span>
          </div>

          <JourneyPath
            stageNumber={3}
            nextActor="Dr. Kavita Rao"
            dates={{
              1: '02 Nov 2026',
              2: '19 Nov 2026',
              4: 'Pending IIC',
              5: 'IPO India',
            }}
          />
        </article>

        {/* The Seal & The Vault State Side-by-Side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <article className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-center gap-6">
            <SealStamp
              variant="dashed"
              label="IIC Sealed"
              hash="9f4c8b2e19a0d77f41d08a2e"
              timestamp="18 Dec 2026"
            />
            <div className="flex flex-col gap-2 min-w-0">
              <h3 className="font-title text-lg font-semibold text-ink dark:text-dark-on-surface">
                The SHA-256 Seal
              </h3>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed text-pretty">
                Stamped whenever a draft is submitted or confirmed. Proves authorship and timestamp integrity without exposing contents.
              </p>
              <div className="flex items-center gap-2 pt-1 min-w-0">
                <Link2 className="w-4 h-4 text-mint shrink-0" />
                <span className="font-mono text-xs text-ink dark:text-dark-on-surface break-all tabular-nums">
                  sha256:9f4c8b2e...41d08a2e
                </span>
              </div>
            </div>
          </article>

          <article className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-2">
                <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>IP Hold · Protected until filing</span>
                </div>
                <h3 className="font-title text-lg font-semibold text-ink dark:text-dark-on-surface">
                  Low-Cost Braille Refreshable Pad
                </h3>
              </div>
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-ink dark:text-dark-on-surface shrink-0">
                <Shield className="w-5 h-5" />
              </span>
            </div>
            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
              Your idea is safe here. Nobody sees it until you say so. Public repository links stay locked until patent filing is confirmed.
            </p>
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                Visibility: Vault Only
              </span>
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-ink-muted dark:text-dark-on-surface-variant font-label text-xs font-semibold opacity-60 cursor-not-allowed whitespace-nowrap"
              >
                <EyeOff className="w-4 h-4" />
                <span>Public Share Locked</span>
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* Section 2: Colour Tokens */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-ink dark:text-dark-on-surface">
            2. Colour Tokens
          </h2>
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
            CLICK ANY SWATCH TO COPY HEX
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {COLOR_TOKENS.map((token) => (
            <button
              key={token.name}
              type="button"
              onClick={() => copyHex(token.name, token.hex)}
              className={`text-left rounded-2xl p-3 border flex flex-col gap-2 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet ${
                token.darkCard
                  ? 'bg-dark-background border-dark-outline-variant'
                  : 'bg-white dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              <div className={`h-16 w-full rounded-xl ${token.swatchClass}`}>
                {token.textLabel && (
                  <span className="font-label text-xs font-semibold text-on-lime">
                    {token.textLabel}
                  </span>
                )}
              </div>
              <span
                className={`font-label text-xs font-semibold ${
                  token.darkCard ? 'text-dark-on-surface' : 'text-ink dark:text-dark-on-surface'
                }`}
              >
                {token.name}
              </span>
              <span
                className={`font-mono text-[11px] ${
                  token.darkCard
                    ? 'text-dark-on-surface-variant'
                    : 'text-ink-muted dark:text-dark-on-surface-variant'
                }`}
              >
                {token.hex}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Section 3: Typography Scale */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-ink dark:text-dark-on-surface">
            3. Typography Scale
          </h2>
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
            BRICOLAGE · DM SANS · JETBRAINS MONO
          </span>
        </div>

        <div className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-6">
          <div className="flex flex-col gap-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant pb-5">
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Display XL · Bricolage Grotesque · 72px / 700
            </span>
            <p className="font-display text-5xl sm:text-[68px] font-bold tracking-tight leading-none text-ink dark:text-dark-on-surface">
              Campus IP
            </p>
          </div>
          <div className="flex flex-col gap-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant pb-5">
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Display MD · Bricolage Grotesque · 48px / 700
            </span>
            <p className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-ink dark:text-dark-on-surface">
              From lab bench to patent office.
            </p>
          </div>
          <div className="flex flex-col gap-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant pb-5">
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Body LG · DM Sans · 16px / 1.625 line-height
            </span>
            <p className="font-body text-base text-ink dark:text-dark-on-surface max-w-2xl leading-relaxed">
              Students document prototypes in private repositories, iterate through guided patent claims with faculty mentors, and seal every milestone with a verifiable hash.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Mono MD · JetBrains Mono · 14px / tabular-nums
            </span>
            <p className="font-mono text-sm text-electric-violet dark:text-dark-on-primary-container tabular-nums break-all">
              IIC-2026-PAT-042 · sha256:9f4c8b2e19a0d77f · 18 Dec 2026 14:32 IST
            </p>
          </div>
        </div>
      </section>

      {/* Section 4: Key Components & Bento Stat Tiles */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-ink dark:text-dark-on-surface">
            4. Key Components &amp; Bento Tiles
          </h2>
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
            BUTTONS · CHIPS · AVATARS · BENTO
          </span>
        </div>

        {/* Bento Stat Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          <article className="h-full bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4 transition-transform hover:-translate-y-0.5">
            <header className="flex items-center justify-between gap-2">
              <h3 className="font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                Patents Filed (AY 2026)
              </h3>
              <Award className="w-5 h-5 text-electric-violet dark:text-dark-primary" />
            </header>
            <div className="flex items-end justify-between gap-4">
              <p className="font-headline text-5xl font-bold text-ink dark:text-dark-on-surface tabular-nums">
                42
              </p>
              <svg className="w-24 h-10 text-mint" viewBox="0 0 96 40" fill="none" aria-hidden="true">
                <path
                  d="M4 32 L22 28 L38 30 L56 18 L74 20 L92 6"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </article>

          <article className="h-full bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4 transition-transform hover:-translate-y-0.5">
            <header className="flex items-center justify-between gap-2">
              <h3 className="font-label text-sm font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                Active Vault Holds
              </h3>
              <Lock className="w-5 h-5 text-spark-coral" />
            </header>
            <div className="flex items-end justify-between gap-4">
              <p className="font-headline text-5xl font-bold text-ink dark:text-dark-on-surface tabular-nums">
                19
              </p>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold whitespace-nowrap">
                <Clock className="w-3.5 h-3.5" />
                <span>6 awaiting mentor</span>
              </span>
            </div>
          </article>

          <article className="h-full bg-ink text-paper rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4 transition-transform hover:-translate-y-0.5">
            <header className="flex items-center justify-between gap-2">
              <h3 className="font-label text-sm font-semibold text-dark-on-surface-variant">
                Grants &amp; Copyrights
              </h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-lime text-on-lime font-label text-xs font-semibold whitespace-nowrap">
                All-time high
              </span>
            </header>
            <div className="flex items-end justify-between gap-4">
              <p className="font-headline text-5xl font-bold text-lime tabular-nums">128</p>
              <span className="font-mono text-xs text-dark-on-surface-variant">+34% YoY</span>
            </div>
          </article>
        </div>

        {/* Buttons, Chips & Role Avatars Card */}
        <div className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              BUTTONS (44PX TOUCH TARGET · 3PX VIOLET FOCUS)
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => pushToast('Primary action triggered', 'Stamp & Submit Draft', 'success')}
                className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-electric-violet text-white font-label text-sm font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                Stamp &amp; Submit Draft
              </button>
              <button
                type="button"
                onClick={() => pushToast('Secondary action triggered', 'Save to Vault', 'info')}
                className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-white dark:bg-dark-surface text-ink dark:text-dark-on-surface border border-mist dark:border-dark-outline-variant font-label text-sm font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                Save to Vault
              </button>
              <button
                type="button"
                onClick={() => pushToast('Tertiary action triggered', 'View Starter Format', 'info')}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-full bg-transparent text-ink-muted dark:text-dark-on-surface-variant font-label text-sm font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container hover:text-ink dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                View Starter Format
              </button>
              <button
                type="button"
                onClick={() => pushToast('Destructive action preview', 'No filing was withdrawn', 'warning')}
                className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-rose text-white font-label text-sm font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                Withdraw Filing
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                STATUS CHIPS (ICON + LABEL)
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-mint-tint text-on-mint dark:bg-mint/20 dark:text-mint font-label text-xs font-semibold">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>Sealed &amp; Verified</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Unverified</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-electric-violet-tint text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold">
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>Starter Format</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-tint text-rose font-label text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>IP Hold</span>
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                AVATARS WITH ROLE RINGS
              </span>
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-full bg-electric-violet text-white font-label text-xs font-bold flex items-center justify-center ring-2 ring-electric-violet-container">
                    AM
                  </span>
                  <div className="text-left">
                    <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">Student</p>
                    <p className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant">Violet ring</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-full bg-mint text-on-mint font-label text-xs font-bold flex items-center justify-center ring-2 ring-mint/40">
                    KR
                  </span>
                  <div className="text-left">
                    <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">Mentor</p>
                    <p className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant">Mint ring</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-full bg-spark-coral text-ink font-label text-xs font-bold flex items-center justify-center ring-2 ring-spark-coral/40">
                    SN
                  </span>
                  <div className="text-left">
                    <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">Convener</p>
                    <p className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant">Coral ring</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
