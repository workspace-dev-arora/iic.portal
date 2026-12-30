import React, { useState } from 'react';
import {
  BadgeCheck,
  Edit3,
  Globe,
  Lock,
  Rocket,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFirebase } from '../context/FirebaseContext';
import { USERS } from '../data/seed';
import { SealStamp } from '../components/SealStamp';

export const SignInPage: React.FC = () => {
  const { signInAs, navigate, pushToast } = useApp();
  const { signInGoogle } = useFirebase();
  const [showAccounts, setShowAccounts] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const user = await signInGoogle();
      pushToast('Signed in with Google', user.email || user.displayName || 'Authenticated', 'success');
      navigate('governance');
    } catch (err) {
      pushToast(
        'Google Sign-In cancelled',
        err instanceof Error ? err.message : 'Unable to complete popup sign-in',
        'warning'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const accountOptions = [USERS.aarav, USERS.kavita, USERS.siddharth];

  return (
    <main className="min-h-screen w-full max-w-[1360px] mx-auto px-4 lg:px-8 py-8 flex items-center">
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Column: Editorial Headline + Floating Collage */}
        <section className="lg:col-span-7 flex flex-col gap-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-ink dark:bg-electric-violet flex items-center justify-center text-lime dark:text-white shrink-0">
                <Rocket className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface leading-none">
                  IIC Launchpad
                </span>
                <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant mt-0.5">
                  Institution&apos;s Innovation Council
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('showcase')}
              className="inline-flex items-center gap-1.5 text-xs font-label font-semibold text-electric-violet dark:text-dark-on-primary-container hover:underline whitespace-nowrap"
            >
              <Globe className="w-4 h-4" />
              <span>Public Showcase</span>
            </button>
          </div>

          <div className="flex flex-col gap-4 max-w-2xl">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] lg:leading-[60px] font-bold tracking-tight text-ink dark:text-dark-on-surface text-balance">
              Where campus ideas become protected work
            </h1>
            <p className="font-body text-base text-ink-muted dark:text-dark-on-surface-variant max-w-prose leading-relaxed">
              Document lab prototypes in private repositories, iterate through guided patent and
              copyright drafts with faculty mentors, and seal every milestone with a verifiable
              timestamp.
            </p>
          </div>

          {/* Floating Collage: 3 Project Cards + 1 Wax Seal */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-2">
            <article className="sm:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 sm:-rotate-1 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-spark-coral-tint text-light-on-secondary-container font-label text-xs font-semibold">
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Draft 2</span>
                </span>
                <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  PAT-019
                </span>
              </div>
              <div>
                <h2 className="font-title text-base font-semibold text-ink dark:text-dark-on-surface">
                  Solar-Powered Millet Dryer
                </h2>
                <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                  Rohan Deshmukh · Mech Engg
                </p>
              </div>
            </article>

            <article className="sm:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 sm:rotate-1 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ink text-lime font-label text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>IP Hold</span>
                </span>
                <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  PAT-042
                </span>
              </div>
              <div>
                <h2 className="font-title text-base font-semibold text-ink dark:text-dark-on-surface">
                  Braille Refreshable Pad
                </h2>
                <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                  Ananya Sharma · ECE
                </p>
              </div>
            </article>

            <article className="sm:col-span-7 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 sm:rotate-1 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>Filed · IPO India</span>
                </span>
                <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  COP-008
                </span>
              </div>
              <div>
                <h2 className="font-title text-base font-semibold text-ink dark:text-dark-on-surface">
                  Kaveri River Silt Sensor
                </h2>
                <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                  Vikram Iyer · Civil Engg
                </p>
              </div>
            </article>

            <div className="sm:col-span-5 flex items-center justify-center">
              <SealStamp
                variant="dashed"
                label="IIC Sealed"
                hash="9f4c...8a2e"
                timestamp="18 Dec 2026"
                className="-rotate-3"
              />
            </div>
          </div>
        </section>

        {/* Right Column: Clean Sign-In Card */}
        <section className="lg:col-span-5 flex justify-center lg:justify-end">
          <div className="w-full max-w-md bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-8 shadow-sm flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Campus SSO</span>
              </span>
              <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface mt-1">
                Open your lab notebook
              </h2>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                Your idea is safe here. Nobody sees it until you say so.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setShowAccounts((v) => !v)}
                className="inline-flex items-center justify-center gap-3 min-h-[48px] w-full px-5 py-3 rounded-full bg-electric-violet text-white font-label text-sm font-semibold transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                <span
                  className="inline-flex items-center gap-1.5 bg-white rounded-full px-2 py-1 shrink-0"
                  aria-hidden="true"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M21.805 10.023H12.2v3.955h5.515c-.238 1.275-.958 2.355-2.04 3.077v2.558h3.3c1.932-1.778 3.046-4.398 3.046-7.508 0-.705-.064-1.384-.216-2.082Z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12.2 22c2.755 0 5.066-.914 6.755-2.387l-3.3-2.558c-.914.613-2.083.975-3.455.975-2.656 0-4.906-1.793-5.71-4.205H3.08v2.64C4.76 19.798 8.21 22 12.2 22Z"
                      fill="#34A853"
                    />
                    <path
                      d="M6.49 13.825a5.98 5.98 0 0 1 0-3.65V7.535H3.08a9.997 9.997 0 0 0 0 8.93l3.41-2.64Z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12.2 5.97c1.498 0 2.842.515 3.902 1.527l2.927-2.927C17.261 2.925 14.95 2 12.2 2 8.21 2 4.76 4.202 3.08 7.535l3.41 2.64C7.294 7.763 9.544 5.97 12.2 5.97Z"
                      fill="#EA4335"
                    />
                  </svg>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
                    <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
                    <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
                    <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
                  </svg>
                </span>
                <span>Continue with college account</span>
              </button>

              <button
                type="button"
                disabled={googleLoading}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center justify-center gap-2.5 min-h-[44px] w-full px-5 py-2.5 rounded-full bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-sm font-semibold hover:border-electric-violet transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M21.805 10.023H12.2v3.955h5.515c-.238 1.275-.958 2.355-2.04 3.077v2.558h3.3c1.932-1.778 3.046-4.398 3.046-7.508 0-.705-.064-1.384-.216-2.082Z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12.2 22c2.755 0 5.066-.914 6.755-2.387l-3.3-2.558c-.914.613-2.083.975-3.455.975-2.656 0-4.906-1.793-5.71-4.205H3.08v2.64C4.76 19.798 8.21 22 12.2 22Z"
                    fill="#34A853"
                  />
                  <path
                    d="M6.49 13.825a5.98 5.98 0 0 1 0-3.65V7.535H3.08a9.997 9.997 0 0 0 0 8.93l3.41-2.64Z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12.2 5.97c1.498 0 2.842.515 3.902 1.527l2.927-2.927C17.261 2.925 14.95 2 12.2 2 8.21 2 4.76 4.202 3.08 7.535l3.41 2.64C7.294 7.763 9.544 5.97 12.2 5.97Z"
                    fill="#EA4335"
                  />
                </svg>
                <span>{googleLoading ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
              </button>

              {showAccounts && (
                <div className="rounded-xl border border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2 flex flex-col gap-1.5">
                  <p className="px-2 py-1 font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant">
                    Select verified campus identity
                  </p>
                  {accountOptions.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => signInAs(u.id)}
                      className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant hover:border-electric-violet transition-colors text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-full ${u.avatarBgClass} ${u.avatarTextClass} font-label text-xs font-bold flex items-center justify-center shrink-0`}
                        >
                          {u.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface truncate">
                            {u.name}
                          </p>
                          <p className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant truncate">
                            {u.email}
                          </p>
                        </div>
                      </div>
                      <span className="font-label text-[11px] font-semibold text-electric-violet dark:text-dark-on-primary-container shrink-0">
                        {u.roleLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-center pt-1">
                <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  Supports @college.ac.in &amp; @edu.in SSO
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant flex items-start gap-3">
              <Users className="w-4 h-4 text-spark-coral shrink-0 mt-0.5" />
              <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
                Students, faculty mentors, and IIC office bearers automatically land in their role
                workspace.
              </p>
            </div>

            <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant border-t border-mist dark:border-dark-outline-variant pt-4 leading-relaxed">
              By continuing, you grant DPDP Act 2023 consent for campus identity verification and IP
              timestamping. Drafts remain locked in IP Hold until you choose to share or file.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
};
