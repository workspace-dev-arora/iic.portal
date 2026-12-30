import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  Contrast,
  FolderOpen,
  Globe,
  Home,
  Landmark,
  Link2,
  Lock,
  LogOut,
  Menu,
  Palette,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Role, RouteId } from '../types';
import { USERS } from '../data/seed';
import { shortHash } from '../utils/crypto';

interface NavItem {
  id: RouteId;
  label: string;
  icon: React.FC<{ className?: string }>;
  matchRoutes?: RouteId[];
  showCount?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'projects', label: 'Projects', icon: FolderOpen, matchRoutes: ['projects', 'workspace'] },
  { id: 'ipr', label: 'IPR', icon: ShieldCheck, matchRoutes: ['ipr', 'editor'] },
  { id: 'approvals', label: 'Approvals', icon: CheckCircle2, matchRoutes: ['approvals', 'review'], showCount: true },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'audit', label: 'Audit', icon: Link2 },
  { id: 'showcase', label: 'Showcase', icon: Globe },
  { id: 'governance', label: 'Governance', icon: Landmark },
  { id: 'design-system', label: 'Design System', icon: Palette },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    navigate,
    darkMode,
    toggleDarkMode,
    currentUser,
    switchRole,
    searchQuery,
    setSearchQuery,
    projects,
    pendingApprovalsCount,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    markNotificationRead,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) setRoleOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchFocused(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.leadInventor.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.lastSeal.hash.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const roleChoices: Array<{ role: Role; userId: string }> = [
    { role: 'student', userId: 'aarav' },
    { role: 'mentor', userId: 'kavita' },
    { role: 'convener', userId: 'siddharth' },
  ];

  const renderSidebarContent = (onSelect?: () => void) => (
    <div className="flex flex-col justify-between h-full">
      <div className="flex flex-col gap-6">
        {/* Brand Mark */}
        <button
          type="button"
          onClick={() => {
            navigate('home');
            onSelect?.();
          }}
          className="flex items-center gap-3 px-2 pt-1 text-left focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet rounded-xl"
        >
          <div className="w-10 h-10 rounded-xl bg-ink dark:bg-electric-violet flex items-center justify-center text-lime dark:text-white shrink-0">
            <Rocket className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-[19px] font-bold text-ink dark:text-dark-on-surface leading-none whitespace-nowrap">
              IIC Launchpad
            </span>
            <span className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant mt-1 whitespace-nowrap">
              IP &amp; Innovation Lab
            </span>
          </div>
        </button>

        {/* Primary Navigation */}
        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.matchRoutes
              ? item.matchRoutes.includes(route)
              : route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  navigate(item.id);
                  onSelect?.();
                }}
                className={`w-full flex items-center justify-between min-h-[44px] px-3 rounded-xl font-label text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet ${
                  active
                    ? 'bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                    : 'text-ink-muted dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.showCount && pendingApprovalsCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full bg-spark-coral-tint text-light-on-secondary-container font-label text-xs font-semibold tabular-nums">
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Vault Reassurance Note */}
      <div className="p-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant flex flex-col gap-2 mt-6">
        <div className="flex items-center gap-2 text-ink dark:text-dark-on-surface">
          <Lock className="w-4 h-4 text-electric-violet dark:text-dark-primary shrink-0" />
          <span className="font-label text-xs font-semibold">IP Hold Default</span>
        </div>
        <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
          Your idea is safe here. Nobody sees it until you say so.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-paper dark:bg-dark-background text-ink dark:text-dark-on-background">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-60 shrink-0 min-h-screen sticky top-0 h-screen overflow-y-auto bg-white dark:bg-dark-surface border-r border-mist dark:border-dark-outline-variant flex-col p-4">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white dark:bg-dark-surface border-r border-mist dark:border-dark-outline-variant p-4 h-full overflow-y-auto">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white dark:bg-dark-surface border-b border-mist dark:border-dark-outline-variant px-4 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search */}
            <div ref={searchRef} className="relative flex items-center w-full max-w-96 min-w-0">
              <Search className="w-4 h-4 text-ink-muted dark:text-dark-on-surface-variant absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search projects, SHA-256 seals, or inventors"
                placeholder="Search projects, SHA-256, or inventors..."
                className="min-h-[42px] w-full pl-10 pr-4 py-2 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface placeholder:text-ink-muted dark:placeholder:text-dark-on-surface-variant focus:border-electric-violet focus:outline-none focus:ring-[3px] focus:ring-electric-violet/25"
              />
              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant shadow-xl p-2 z-50">
                  {searchResults.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-ink-muted dark:text-dark-on-surface-variant text-center">
                      No matches for “{searchQuery}”
                    </p>
                  ) : (
                    <ul className="divide-y divide-mist/60 dark:divide-dark-outline-variant">
                      {searchResults.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => {
                              navigate('workspace', p.id);
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface truncate">
                                {p.title}
                              </p>
                              <p className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant truncate">
                                {p.code} · {p.leadInventor} · {shortHash(p.lastSeal.hash)}
                              </p>
                            </div>
                            <span className="text-xs font-label font-semibold text-electric-violet dark:text-dark-on-primary-container shrink-0">
                              Open
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Global Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleDarkMode}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-variant transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet"
            >
              <Contrast className="w-4 h-4" />
              <span className="hidden sm:inline">{darkMode ? 'Light Paper' : 'Dark Ink'}</span>
            </button>

            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Notifications, ${unreadCount} unread`}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet shrink-0"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-spark-coral text-ink font-label text-[11px] font-bold tabular-nums"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant shadow-xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-mist dark:border-dark-outline-variant flex items-center justify-between">
                    <span className="font-headline text-sm font-bold text-ink dark:text-dark-on-surface">
                      Notifications
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="font-label text-xs font-semibold text-electric-violet dark:text-dark-on-primary-container hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-mist/60 dark:divide-dark-outline-variant">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          navigate(n.route, n.projectId);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors flex flex-col gap-0.5 ${
                          !n.read ? 'bg-electric-violet-tint/40 dark:bg-dark-primary-container/25' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface truncate">
                            {n.title}
                          </span>
                          <span className="font-mono text-[10px] text-ink-muted dark:text-dark-on-surface-variant shrink-0">
                            {n.time}
                          </span>
                        </div>
                        <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-snug">
                          {n.detail}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div ref={roleRef} className="relative">
              <button
                type="button"
                onClick={() => setRoleOpen((o) => !o)}
                className="inline-flex items-center gap-2 min-h-[42px] pl-1.5 pr-3 rounded-full bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet whitespace-nowrap shrink-0"
              >
                <span
                  className={`w-8 h-8 rounded-full ${currentUser.avatarBgClass} ${currentUser.avatarTextClass} font-label text-xs font-bold flex items-center justify-center ring-2 ${currentUser.ringClass} shrink-0`}
                >
                  {currentUser.initials}
                </span>
                <span className="hidden md:flex flex-col items-start text-left leading-tight">
                  <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                    {currentUser.name}
                  </span>
                  <span className="font-body text-[11px] text-ink-muted dark:text-dark-on-surface-variant">
                    {currentUser.roleLabel}
                  </span>
                </span>
                <ChevronDown className="w-4 h-4 text-ink-muted dark:text-dark-on-surface-variant shrink-0" />
              </button>

              {roleOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant shadow-xl p-2 z-50">
                  <p className="px-3 py-1.5 font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant">
                    SWITCH WORKSPACE ROLE
                  </p>
                  {roleChoices.map(({ role, userId }) => {
                    const u = USERS[userId];
                    const selected = currentUser.id === u.id;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => {
                          switchRole(role);
                          setRoleOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors ${
                          selected
                            ? 'bg-electric-violet-tint dark:bg-dark-primary-container'
                            : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-full ${u.avatarBgClass} ${u.avatarTextClass} font-label text-xs font-bold flex items-center justify-center shrink-0`}
                        >
                          {u.initials}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface truncate">
                            {u.name}
                          </span>
                          <span className="font-body text-[11px] text-ink-muted dark:text-dark-on-surface-variant">
                            {u.roleLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                  <div className="my-1.5 border-t border-mist dark:border-dark-outline-variant" />
                  <button
                    type="button"
                    onClick={() => {
                      setRoleOpen(false);
                      navigate('signin');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-label font-semibold text-ink-muted dark:text-dark-on-surface-variant hover:bg-rose-tint hover:text-on-rose transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Open Sign In Screen</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
};
