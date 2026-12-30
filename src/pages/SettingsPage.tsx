import React, { useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Check,
  Contrast,
  Lock,
  Moon,
  Palette,
  RotateCcw,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { USERS } from '../data/seed';
import { Role } from '../types';

export const SettingsPage: React.FC = () => {
  const {
    darkMode,
    toggleDarkMode,
    currentUser,
    switchRole,
    navigate,
    resetDemoData,
    pushToast,
  } = useApp();

  const [emailDigest, setEmailDigest] = useState(true);
  const [deadlineAlerts, setDeadlineAlerts] = useState(true);
  const [sealConfirmations, setSealConfirmations] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  const roleCards: Array<{ role: Role; userKey: string; scopeHint: string }> = [
    { role: 'student', userKey: 'aarav', scopeHint: 'Draft specifications, upload revisions, sign authorship confirmations' },
    { role: 'mentor', userKey: 'kavita', scopeHint: 'Review Draft 1 vs Draft 2 diffs, anchor notes, approve & seal milestones' },
    { role: 'convener', userKey: 'siddharth', scopeHint: 'Manage IP Hold releases, RBAC scopes, reports, and evidence packs' },
  ];

  const handleReset = async () => {
    await resetDemoData();
    setConfirmReset(false);
  };

  return (
    <div className="max-w-[960px] w-full mx-auto px-5 sm:px-8 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-2 border-b border-light-outline-variant dark:border-dark-outline-variant pb-5">
        <span className="font-mono text-xs text-electric-violet dark:text-dark-on-primary-container uppercase tracking-wider">
          Preferences &amp; Workspace Controls
        </span>
        <h1 className="font-headline text-3xl sm:text-4xl font-bold text-ink dark:text-dark-on-surface">
          Settings
        </h1>
        <p className="font-body text-sm sm:text-base text-ink-muted dark:text-dark-on-surface-variant">
          Adjust reading theme, switch campus role perspectives, and manage local workspace state.
        </p>
      </header>

      {/* Appearance */}
      <section className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-5">
        <div className="flex items-center gap-2.5">
          <Contrast className="w-5 h-5 text-electric-violet dark:text-dark-primary" />
          <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
            Appearance
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              if (darkMode) toggleDarkMode();
            }}
            className={`text-left p-4 rounded-xl border-2 transition-all flex items-center justify-between gap-3 ${
              !darkMode
                ? 'border-electric-violet bg-paper'
                : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-electric-violet/60'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-mist flex items-center justify-center text-ink">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                  Light Paper
                </p>
                <p className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  #FAF6EE canvas
                </p>
              </div>
            </div>
            {!darkMode && (
              <span className="w-6 h-6 rounded-full bg-electric-violet text-white flex items-center justify-center">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (!darkMode) toggleDarkMode();
            }}
            className={`text-left p-4 rounded-xl border-2 transition-all flex items-center justify-between gap-3 ${
              darkMode
                ? 'border-electric-violet bg-dark-surface-container'
                : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-electric-violet/60'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-dark-background border border-dark-outline-variant flex items-center justify-center text-lime">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                  Dark Ink
                </p>
                <p className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  #0E0D2B canvas
                </p>
              </div>
            </div>
            {darkMode && (
              <span className="w-6 h-6 rounded-full bg-electric-violet text-white flex items-center justify-center">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('design-system')}
          className="self-start inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-sm font-semibold text-ink dark:text-dark-on-surface hover:border-electric-violet transition-colors"
        >
          <Palette className="w-4 h-4 text-electric-violet dark:text-dark-primary" />
          <span>Open Design System Overview</span>
          <ArrowUpRight className="w-4 h-4 text-ink-muted" />
        </button>
      </section>

      {/* Active Role Switcher */}
      <section className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-electric-violet dark:text-dark-primary" />
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Campus Role Perspective
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('signin')}
            className="font-label text-xs font-semibold text-electric-violet dark:text-dark-on-primary-container hover:underline"
          >
            Go to Sign In screen
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {roleCards.map(({ role, userKey, scopeHint }) => {
            const user = USERS[userKey];
            const isActive = currentUser.role === role;
            return (
              <button
                key={role}
                type="button"
                onClick={() => switchRole(role)}
                className={`text-left p-4 rounded-xl border-2 transition-all flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'border-electric-violet bg-electric-violet-tint/60 dark:bg-dark-primary-container/40'
                    : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-electric-violet/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-full ${user.avatarBgClass} ${user.avatarTextClass} font-label text-xs font-bold flex items-center justify-center shrink-0`}
                    >
                      {user.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface truncate">
                        {user.name}
                      </p>
                      <p className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant truncate">
                        {user.roleLabel}
                      </p>
                    </div>
                  </div>
                  {isActive && (
                    <span className="px-2 py-0.5 rounded-full bg-ink text-lime font-label text-[10px] font-semibold">
                      Active
                    </span>
                  )}
                </div>
                <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
                  {scopeHint}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-electric-violet dark:text-dark-primary" />
          <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
            Notifications
          </h2>
        </div>

        <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {[
            {
              label: 'Deadline reminders',
              desc: 'Alert 4 days before mentor reviews or IPO filing milestones.',
              enabled: deadlineAlerts,
              toggle: () => {
                setDeadlineAlerts((v) => !v);
                pushToast('Preference updated', `Deadline reminders ${!deadlineAlerts ? 'enabled' : 'muted'}`, 'info');
              },
            },
            {
              label: 'SHA-256 seal confirmations',
              desc: 'Show toast receipt whenever a draft or approval is hash-chained.',
              enabled: sealConfirmations,
              toggle: () => {
                setSealConfirmations((v) => !v);
                pushToast('Preference updated', `Seal confirmations ${!sealConfirmations ? 'enabled' : 'muted'}`, 'info');
              },
            },
            {
              label: 'Weekly cohort digest',
              desc: 'Summary of department IPR counts and stalled drafts.',
              enabled: emailDigest,
              toggle: () => {
                setEmailDigest((v) => !v);
                pushToast('Preference updated', `Weekly digest ${!emailDigest ? 'enabled' : 'muted'}`, 'info');
              },
            },
          ].map((item) => (
            <div key={item.label} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                  {item.label}
                </p>
                <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  {item.desc}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.enabled}
                onClick={item.toggle}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet ${
                  item.enabled ? 'bg-electric-violet' : 'bg-mist dark:bg-dark-surface-variant'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    item.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy & Local Data Reset */}
      <section className="bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-mint" />
          <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
            Privacy &amp; Local Storage
          </h2>
        </div>

        <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant flex items-start gap-2 leading-relaxed">
          <Lock className="w-4 h-4 mt-0.5 shrink-0 text-electric-violet dark:text-dark-primary" />
          <span>
            Drafts, approvals, scope grants, and the SHA-256 audit chain are stored privately in your browser under DPDP Act 2023 demo defaults. Resetting restores the initial campus dataset.
          </span>
        </p>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="self-start inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full border border-rose/40 text-rose hover:bg-rose-tint dark:hover:bg-rose/15 font-label text-sm font-semibold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Workspace Data</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-rose-tint dark:bg-rose/15 border border-rose/30">
            <span className="font-body text-sm text-ink dark:text-dark-on-surface font-medium">
              Restore all projects, approvals, and audit hashes to defaults?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[38px] px-4 rounded-full bg-rose text-white font-label text-xs font-semibold hover:opacity-90"
              >
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[38px] px-4 rounded-full bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
