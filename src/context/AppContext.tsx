import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ApprovalRequest,
  AuditEvent,
  NotificationItem,
  Project,
  ProjectFile,
  Role,
  RouteId,
  ScopeGrant,
  ToastMessage,
  UserProfile,
} from '../types';
import {
  buildInitialAuditChain,
  INITIAL_APPROVALS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROJECTS,
  INITIAL_SCOPES,
  USERS,
} from '../data/seed';
import { computeEventHash, formatIstTimestamp, sha256Hex } from '../utils/crypto';

const STORAGE_KEY = 'iic_launchpad_state_v1';

interface PersistedState {
  darkMode: boolean;
  currentUserId: string;
  activeProjectId: string;
  projects: Project[];
  approvals: ApprovalRequest[];
  scopes: ScopeGrant[];
  auditEvents: AuditEvent[];
  notifications: NotificationItem[];
}

interface AppContextValue {
  route: RouteId;
  navigate: (route: RouteId, projectId?: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  currentUser: UserProfile;
  switchRole: (role: Role) => void;
  signInAs: (userId: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  projects: Project[];
  activeProjectId: string;
  activeProject: Project;
  setActiveProjectId: (id: string) => void;
  approvals: ApprovalRequest[];
  pendingApprovalsCount: number;
  scopes: ScopeGrant[];
  auditEvents: AuditEvent[];
  notifications: NotificationItem[];
  unreadCount: number;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  toasts: ToastMessage[];
  pushToast: (title: string, description?: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;

  // Actions
  createProject: (input: {
    title: string;
    department: Project['department'];
    track: Project['track'];
    summary: string;
  }) => Promise<Project>;
  uploadRevision: (projectId: string, fileName: string, sizeLabel: string, rawContent?: string) => Promise<void>;
  addProjectComment: (projectId: string, text: string, sectionTag?: string) => Promise<void>;
  toggleMilestone: (projectId: string, milestoneId: string) => void;
  verifyDeadline: (projectId: string, deadlineId: string) => Promise<void>;
  confirmInventor: (projectId: string, userId: string) => Promise<void>;
  sendGentleNudge: (projectId: string) => Promise<void>;
  updateDraftSection: (projectId: string, sectionId: string, content: string) => void;
  saveDraftSnapshot: (projectId: string) => void;
  submitDraftForReview: (projectId: string, nextStageLabel?: Project['stageLabel']) => Promise<void>;
  toggleReviewChecklist: (projectId: string, itemId: string) => void;
  addAnchoredComment: (projectId: string, sectionId: string, text: string) => Promise<void>;
  submitReviewerDecision: (projectId: string, decision: 'approve' | 'return', comment: string) => Promise<void>;
  resolveApproval: (approvalId: string, decision: 'approved' | 'rejected', note?: string) => Promise<void>;
  addScopeGrant: (grant: Omit<ScopeGrant, 'id'>) => Promise<void>;
  revokeScopeGrant: (scopeId: string) => Promise<void>;
  toggleProjectIpHold: (projectId: string, ipHold: boolean) => Promise<void>;
  tamperAuditEventForDemo: (eventId: string, newDetails: string) => void;
  restoreAuditChain: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  lastSavedAt: number;
}

const AppContext = createContext<AppContextValue | null>(null);

function parseHashRoute(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')[0];
  const valid: RouteId[] = [
    'signin',
    'home',
    'projects',
    'workspace',
    'ipr',
    'editor',
    'review',
    'approvals',
    'reports',
    'audit',
    'showcase',
    'governance',
    'design-system',
    'settings',
  ];
  if (valid.includes(raw as RouteId)) return raw as RouteId;
  return 'home';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<RouteId>(() => parseHashRoute());
  const [darkMode, setDarkMode] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>('aarav');
  const [activeProjectId, setActiveProjectId] = useState<string>('proj-braille');
  const [searchQuery, setSearchQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>(INITIAL_APPROVALS);
  const [scopes, setScopes] = useState<ScopeGrant[]>(INITIAL_SCOPES);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number>(Date.now());

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'info') => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load persisted state or compute real SHA-256 genesis audit chain
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed: PersistedState = JSON.parse(raw);
          if (active) {
            setDarkMode(Boolean(parsed.darkMode));
            setCurrentUserId(USERS[parsed.currentUserId] ? parsed.currentUserId : 'aarav');
            setActiveProjectId(parsed.activeProjectId || 'proj-braille');
            if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
              setProjects(parsed.projects);
            }
            if (Array.isArray(parsed.approvals)) setApprovals(parsed.approvals);
            if (Array.isArray(parsed.scopes)) setScopes(parsed.scopes);
            if (Array.isArray(parsed.notifications)) setNotifications(parsed.notifications);
            if (Array.isArray(parsed.auditEvents) && parsed.auditEvents.length > 0) {
              setAuditEvents(parsed.auditEvents);
            } else {
              const chain = await buildInitialAuditChain();
              if (active) setAuditEvents(chain);
            }
          }
        } else {
          const chain = await buildInitialAuditChain();
          if (active) setAuditEvents(chain);
        }
      } catch {
        const chain = await buildInitialAuditChain();
        if (active) setAuditEvents(chain);
      } finally {
        if (active) setHydrated(true);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  // Persist to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedState = {
        darkMode,
        currentUserId,
        activeProjectId,
        projects,
        approvals,
        scopes,
        auditEvents,
        notifications,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [hydrated, darkMode, currentUserId, activeProjectId, projects, approvals, scopes, auditEvents, notifications]);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Hash navigation sync
  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((nextRoute: RouteId, projectId?: string) => {
    if (projectId) setActiveProjectId(projectId);
    setRoute(nextRoute);
    if (window.location.hash !== `#/${nextRoute}`) {
      window.location.hash = `#/${nextRoute}`;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const currentUser = USERS[currentUserId] || USERS.aarav;

  const appendAuditEvent = useCallback(
    async (projectCode: string, action: string, details: string, actorOverride?: UserProfile) => {
      const actor = actorOverride || currentUser;
      const timestamp = formatIstTimestamp(new Date());
      const latestParent = await new Promise<string>((resolve) => {
        setAuditEvents((prev) => {
          resolve(prev[0]?.hash || 'GENESIS');
          return prev;
        });
      });
      const createdHash = await computeEventHash({
        parentHash: latestParent,
        projectCode,
        actorName: actor.name,
        action,
        timestamp,
        details,
      });
      const newEvent: AuditEvent = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        projectCode,
        actorName: actor.name,
        actorInitials: actor.initials,
        actorRole: actor.role,
        action,
        timestamp,
        parentHash: latestParent,
        hash: createdHash,
        details,
      };
      setAuditEvents((prev) => [newEvent, ...prev]);
      return createdHash;
    },
    [currentUser]
  );

  const switchRole = useCallback(
    (role: Role) => {
      const nextId = role === 'student' ? 'aarav' : role === 'mentor' ? 'kavita' : 'siddharth';
      setCurrentUserId(nextId);
      const user = USERS[nextId];
      pushToast(`Switched to ${user.name}`, `${user.roleLabel} workspace active`, 'info');
      if (role === 'convener' && (route === 'home' || route === 'editor')) {
        navigate('reports');
      } else if (role === 'mentor' && route === 'home') {
        navigate('review');
      } else if (role === 'student' && route === 'reports') {
        navigate('home');
      }
    },
    [navigate, pushToast, route]
  );

  const signInAs = useCallback(
    (userId: string) => {
      const user = USERS[userId] || USERS.aarav;
      setCurrentUserId(user.id);
      pushToast(`Signed in as ${user.name}`, user.roleLabel, 'success');
      if (user.role === 'convener') navigate('reports');
      else if (user.role === 'mentor') navigate('review');
      else navigate('home');
    },
    [navigate, pushToast]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  const pendingApprovalsCount = useMemo(
    () => approvals.filter((a) => a.status === 'pending').length,
    [approvals]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const createProject = useCallback(
    async (input: {
      title: string;
      department: Project['department'];
      track: Project['track'];
      summary: string;
    }) => {
      const num = 50 + projects.length;
      const prefix = input.track === 'Copyright Track' ? 'COP' : 'PAT';
      const code = `IIC-2026-${prefix}-0${num}`;
      const shortCode = `${prefix}-0${num}`;
      const genesisHash = await sha256Hex(`${code}|${input.title}|${Date.now()}`);
      const newProject: Project = {
        id: `proj-${Date.now()}`,
        code,
        shortCode,
        title: input.title.trim(),
        shortTitle: input.title.trim(),
        department: input.department,
        track: input.track,
        stageNumber: 1,
        stageLabel: 'Idea',
        progressPct: 15,
        ipHold: true,
        publicShowcase: false,
        stalledDays: 0,
        updatedLabel: 'Just created · IP Hold active',
        summary: input.summary.trim() || 'Private lab prototype vault initialized in IP Hold.',
        nextActor: currentUser.name,
        nextActionTitle: 'Complete initial invention disclosure',
        nextActionDue: '04 Jan 2027',
        nextActionDays: 14,
        nextActionDetail: 'Upload block diagram or bench log to unlock Draft 1 editor.',
        leadInventor: currentUser.name,
        mentorName: 'Dr. Kavita Rao',
        teamIds: [currentUser.id, 'kavita'],
        files: [],
        milestones: [
          {
            id: `ms-${Date.now()}-1`,
            title: 'IP Hold vault initialized',
            dueDate: 'Today',
            owner: currentUser.name,
            completed: true,
            verified: true,
          },
          {
            id: `ms-${Date.now()}-2`,
            title: 'Upload initial disclosure schematic',
            dueDate: '04 Jan 2027',
            owner: currentUser.name,
            completed: false,
            verified: false,
          },
        ],
        comments: [],
        inventors: [
          {
            userId: currentUser.id,
            name: currentUser.name,
            initials: currentUser.initials,
            roleTitle: `Lead Inventor · ${input.department}`,
            role: currentUser.role,
            status: 'Confirmed',
            signedAt: 'Today',
          },
        ],
        deadlines: [
          {
            id: `dl-${Date.now()}`,
            label: 'Initial disclosure submission',
            date: '04 Jan 2027',
            note: 'Idea checkpoint',
            verified: false,
          },
        ],
        lastSeal: {
          fileName: 'vault-genesis-manifest.json',
          hash: genesisHash,
          timestamp: formatIstTimestamp(new Date()),
          label: 'IDEA',
        },
        draftSections: INITIAL_PROJECTS[0].draftSections.map((s) => ({
          ...s,
          content: s.id === 'title' ? input.title.trim() : '',
          previousContent: '',
        })),
        anchoredComments: [],
        reviewChecklist: [
          { id: `rc-${Date.now()}-1`, label: 'Disclosure abstract under 150 words', checked: false },
          { id: `rc-${Date.now()}-2`, label: 'Team inventors confirmed', checked: true },
        ],
      };

      setProjects((prev) => [newProject, ...prev]);
      setActiveProjectId(newProject.id);
      await appendAuditEvent(code, 'Created IP Hold Vault', `Initialized private repository for "${newProject.title}".`);
      pushToast('Project vault created', `${code} locked in IP Hold`, 'success');
      return newProject;
    },
    [appendAuditEvent, currentUser, projects.length, pushToast]
  );

  const uploadRevision = useCallback(
    async (projectId: string, fileName: string, sizeLabel: string, rawContent?: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const digest = await sha256Hex(`${fileName}|${sizeLabel}|${rawContent || Date.now()}`);
      const nextMinor = target.files.length + 1;
      const newFile: ProjectFile = {
        id: `file-${Date.now()}`,
        name: fileName,
        version: `v1.${nextMinor}`,
        size: sizeLabel,
        uploader: currentUser.name,
        uploadedAt: formatIstTimestamp(new Date()).replace(' IST', ''),
        scanStatus: 'Clean',
        sha256: digest,
        kind: fileName.endsWith('.zip')
          ? 'zip'
          : fileName.endsWith('.pdf')
          ? 'pdf'
          : fileName.endsWith('.step') || fileName.endsWith('.stl')
          ? 'cad'
          : 'doc',
      };
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                updatedLabel: 'Updated just now',
                files: [newFile, ...p.files],
                lastSeal: {
                  fileName,
                  hash: digest,
                  timestamp: formatIstTimestamp(new Date()),
                  label: p.stageLabel.toUpperCase(),
                },
              }
            : p
        )
      );
      await appendAuditEvent(target.code, `Uploaded ${fileName}`, `Revision ${newFile.version} scanned Clean and hashed.`);
      pushToast('Revision uploaded & sealed', `SHA-256 ${digest.slice(0, 4)}...${digest.slice(-4)}`, 'success');
    },
    [appendAuditEvent, currentUser.name, projects, pushToast]
  );

  const addProjectComment = useCallback(
    async (projectId: string, text: string, sectionTag?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const newComment = {
        id: `cm-${Date.now()}`,
        authorId: currentUser.id,
        authorName: currentUser.name,
        authorInitials: currentUser.initials,
        authorRole: currentUser.role,
        timestamp: 'Just now',
        text: trimmed,
        sectionTag,
      };
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, comments: [newComment, ...p.comments] } : p))
      );
      await appendAuditEvent(target.code, 'Posted workspace comment', trimmed.slice(0, 80));
      pushToast('Comment added', sectionTag ? `Tagged under ${sectionTag}` : undefined, 'info');
    },
    [appendAuditEvent, currentUser, projects, pushToast]
  );

  const toggleMilestone = useCallback((projectId: string, milestoneId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) =>
                m.id === milestoneId ? { ...m, completed: !m.completed } : m
              ),
            }
          : p
      )
    );
  }, []);

  const verifyDeadline = useCallback(
    async (projectId: string, deadlineId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const dl = target.deadlines.find((d) => d.id === deadlineId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                deadlines: p.deadlines.map((d) =>
                  d.id === deadlineId ? { ...d, verified: !d.verified } : d
                ),
              }
            : p
        )
      );
      if (dl && !dl.verified) {
        await appendAuditEvent(target.code, 'Verified filing deadline', `${dl.label} (${dl.date}) confirmed.`);
        pushToast('Deadline verified', `${dl.label} marked Verified`, 'success');
      }
    },
    [appendAuditEvent, projects, pushToast]
  );

  const confirmInventor = useCallback(
    async (projectId: string, userId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const inv = target.inventors.find((i) => i.userId === userId);
      if (!inv || inv.status === 'Confirmed') return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                inventors: p.inventors.map((i) =>
                  i.userId === userId ? { ...i, status: 'Confirmed', signedAt: 'Today' } : i
                ),
              }
            : p
        )
      );
      await appendAuditEvent(
        target.code,
        'Signed Inventor Confirmation',
        `${inv.name} confirmed authorship and IP Hold terms.`
      );
      pushToast('Confirmation sealed', `${inv.name} signed the record`, 'success');
    },
    [appendAuditEvent, projects, pushToast]
  );

  const sendGentleNudge = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      await appendAuditEvent(
        target.code,
        'Sent mentor review reminder',
        `Gentle nudge dispatched to ${target.nextActor}.`
      );
      setNotifications((prev) => [
        {
          id: `n-${Date.now()}`,
          title: `Reminder sent to ${target.nextActor}`,
          detail: `${target.code} · ${target.nextActionTitle}`,
          time: 'Just now',
          read: false,
          route: 'ipr',
          projectId,
        },
        ...prev,
      ]);
      pushToast('Reminder sent', `Notified ${target.nextActor} gently`, 'success');
    },
    [appendAuditEvent, projects, pushToast]
  );

  const updateDraftSection = useCallback((projectId: string, sectionId: string, content: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              draftSections: p.draftSections.map((s) => (s.id === sectionId ? { ...s, content } : s)),
            }
          : p
      )
    );
    setLastSavedAt(Date.now());
  }, []);

  const saveDraftSnapshot = useCallback(
    (projectId: string) => {
      setLastSavedAt(Date.now());
      const target = projects.find((p) => p.id === projectId);
      pushToast('Draft saved to vault', target ? `${target.code} · Private IP Hold` : 'Saved locally', 'success');
    },
    [projects, pushToast]
  );

  const submitDraftForReview = useCallback(
    async (projectId: string, nextStageLabel?: Project['stageLabel']) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const combined = target.draftSections.map((s) => `${s.title}: ${s.content}`).join('\n');
      const digest = await sha256Hex(`${target.code}|${combined}|${Date.now()}`);
      const nextStageNum = Math.min(5, Math.max(target.stageNumber, 2)) as Project['stageNumber'];
      const label = nextStageLabel || (nextStageNum >= 3 ? 'Draft 2' : 'Draft 1');

      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                stageNumber: label === 'Draft 2' ? 3 : p.stageNumber,
                stageLabel: label,
                progressPct: Math.max(p.progressPct, label === 'Draft 2' ? 65 : 50),
                updatedLabel: 'Submitted for review · Just now',
                lastSeal: {
                  fileName: `${label.toLowerCase().replace(/\s+/g, '-')}-submission.pdf`,
                  hash: digest,
                  timestamp: formatIstTimestamp(new Date()),
                  label: label.toUpperCase(),
                },
              }
            : p
        )
      );
      await appendAuditEvent(
        target.code,
        `Submitted ${label} for Review`,
        `Sealed specification package (${digest.slice(0, 8)}...) routed to ${target.mentorName}.`
      );
      pushToast('Draft sealed & submitted', `SHA-256 ${digest.slice(0, 4)}...${digest.slice(-4)}`, 'success');
    },
    [appendAuditEvent, projects, pushToast]
  );

  const toggleReviewChecklist = useCallback((projectId: string, itemId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              reviewChecklist: p.reviewChecklist.map((c) =>
                c.id === itemId ? { ...c, checked: !c.checked } : c
              ),
            }
          : p
      )
    );
  }, []);

  const addAnchoredComment = useCallback(
    async (projectId: string, sectionId: string, text: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target || !text.trim()) return;
      const nextMarker = target.anchoredComments.length + 1;
      const newNote = {
        id: `anc-${Date.now()}`,
        marker: nextMarker,
        sectionId,
        authorName: currentUser.name,
        authorInitials: currentUser.initials,
        authorRole: currentUser.role,
        timestamp: formatIstTimestamp(new Date()).replace(' IST', ''),
        status: 'Open' as const,
        text: text.trim(),
      };
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, anchoredComments: [newNote, ...p.anchoredComments] } : p
        )
      );
      await appendAuditEvent(target.code, 'Added anchored review note', text.trim().slice(0, 80));
      pushToast('Review comment anchored', `Marker #${nextMarker} linked to ${sectionId}`, 'info');
    },
    [appendAuditEvent, currentUser, projects, pushToast]
  );

  const submitReviewerDecision = useCallback(
    async (projectId: string, decision: 'approve' | 'return', comment: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const digest = await sha256Hex(`${target.code}|${decision}|${comment}|${Date.now()}`);
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          if (decision === 'approve') {
            const nextNum = Math.min(4, p.stageNumber + 1) as Project['stageNumber'];
            const nextLabel: Project['stageLabel'] =
              nextNum === 4 ? 'Filing-ready' : nextNum === 3 ? 'Draft 2' : 'Draft 1';
            return {
              ...p,
              stageNumber: nextNum,
              stageLabel: nextLabel,
              progressPct: nextNum === 4 ? 90 : 72,
              nextActor: nextNum === 4 ? 'Prof. Siddharth Nair' : 'Aarav Mehta',
              nextActionTitle:
                nextNum === 4 ? 'Ready for IIC screening sign-off' : 'Prepare final claims polish',
              lastSeal: {
                fileName: `${nextLabel.toLowerCase()}-approved.pdf`,
                hash: digest,
                timestamp: formatIstTimestamp(new Date()),
                label: 'APPROVED',
              },
              reviewChecklist: p.reviewChecklist.map((c) => ({ ...c, checked: true })),
            };
          }
          return {
            ...p,
            updatedLabel: 'Returned for revision',
            nextActor: p.leadInventor,
            nextActionTitle: 'Address reviewer revision note',
            nextActionDetail: comment,
          };
        })
      );
      await appendAuditEvent(
        target.code,
        decision === 'approve' ? 'Approved & Sealed Draft 2' : 'Returned Draft for Revision',
        comment
      );
      pushToast(
        decision === 'approve' ? 'Draft 2 approved & sealed' : 'Returned for revision',
        `Recorded in immutable audit chain (${digest.slice(0, 4)}...${digest.slice(-4)})`,
        decision === 'approve' ? 'success' : 'warning'
      );
    },
    [appendAuditEvent, projects, pushToast]
  );

  const resolveApproval = useCallback(
    async (approvalId: string, decision: 'approved' | 'rejected', note?: string) => {
      const req = approvals.find((a) => a.id === approvalId);
      if (!req) return;

      setApprovals((prev) =>
        prev.map((a) =>
          a.id === approvalId ? { ...a, status: decision, decisionNote: note } : a
        )
      );

      if (decision === 'approved') {
        if (req.type === 'IP Hold release') {
          setProjects((prev) =>
            prev.map((p) => (p.id === req.projectId ? { ...p, ipHold: false } : p))
          );
        } else if (req.type === 'Public showcase request') {
          setProjects((prev) =>
            prev.map((p) =>
              p.id === req.projectId ? { ...p, publicShowcase: true, ipHold: false } : p
            )
          );
        } else if (req.type === 'Scope request' && req.scopeToGrant) {
          const newScope: ScopeGrant = {
            id: `sc-${Date.now()}`,
            roleName: req.scopeToGrant.roleName,
            personName: req.scopeToGrant.personName,
            scopes: req.scopeToGrant.scopes,
            startDate: 'Today',
            endDate: `+${req.scopeToGrant.days} days`,
            status: 'Expiring soon',
            expiresLabel: `expires in ${req.scopeToGrant.days} days`,
          };
          setScopes((prev) => [newScope, ...prev]);
        }
      }

      await appendAuditEvent(
        req.projectCode,
        `${decision === 'approved' ? 'Approved' : 'Rejected'} ${req.type}`,
        note || `${req.title} decision logged by ${currentUser.name}.`
      );
      pushToast(
        `${req.type} ${decision}`,
        `${req.projectCode} · logged in audit chain`,
        decision === 'approved' ? 'success' : 'warning'
      );
    },
    [appendAuditEvent, approvals, currentUser.name, pushToast]
  );

  const addScopeGrant = useCallback(
    async (grant: Omit<ScopeGrant, 'id'>) => {
      const created: ScopeGrant = { ...grant, id: `sc-${Date.now()}` };
      setScopes((prev) => [created, ...prev]);
      await appendAuditEvent(
        'SYSTEM-RBAC',
        'Granted time-bounded scope',
        `${grant.personName} (${grant.roleName}): ${grant.scopes.join(', ')}`
      );
      pushToast('Scope granted', `${grant.personName} · ${grant.endDate}`, 'success');
    },
    [appendAuditEvent, pushToast]
  );

  const revokeScopeGrant = useCallback(
    async (scopeId: string) => {
      const target = scopes.find((s) => s.id === scopeId);
      if (!target) return;
      setScopes((prev) =>
        prev.map((s) => (s.id === scopeId ? { ...s, status: 'Revoked', expiresLabel: 'Revoked' } : s))
      );
      await appendAuditEvent('SYSTEM-RBAC', 'Revoked scope grant', `${target.personName} (${target.roleName})`);
      pushToast('Scope revoked', `${target.personName} access removed`, 'warning');
    },
    [appendAuditEvent, pushToast, scopes]
  );

  const toggleProjectIpHold = useCallback(
    async (projectId: string, ipHold: boolean) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, ipHold } : p))
      );
      await appendAuditEvent(
        target.code,
        ipHold ? 'Enabled IP Hold lock' : 'Lifted IP Hold lock',
        ipHold ? 'Public sharing disabled.' : 'Public sharing unlocked by authorized decision.'
      );
      pushToast(
        ipHold ? 'IP Hold enabled' : 'IP Hold lifted',
        `${target.code} visibility updated`,
        ipHold ? 'info' : 'warning'
      );
    },
    [appendAuditEvent, projects, pushToast]
  );

  const tamperAuditEventForDemo = useCallback(
    (eventId: string, newDetails: string) => {
      setAuditEvents((prev) =>
        prev.map((e) => (e.id === eventId ? { ...e, details: newDetails } : e))
      );
      pushToast('Tamper simulated', 'Run Verify to inspect hash mismatch', 'error');
    },
    [pushToast]
  );

  const restoreAuditChain = useCallback(async () => {
    const chain = await buildInitialAuditChain();
    setAuditEvents(chain);
    pushToast('Audit chain restored', 'All SHA-256 links recomputed cleanly', 'success');
  }, [pushToast]);

  const resetDemoData = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY);
    setDarkMode(false);
    setCurrentUserId('aarav');
    setActiveProjectId('proj-braille');
    setProjects(INITIAL_PROJECTS);
    setApprovals(INITIAL_APPROVALS);
    setScopes(INITIAL_SCOPES);
    setNotifications(INITIAL_NOTIFICATIONS);
    const chain = await buildInitialAuditChain();
    setAuditEvents(chain);
    pushToast('Workspace reset', 'Restored initial IIC Launchpad records', 'info');
  }, [pushToast]);

  const value: AppContextValue = {
    route,
    navigate,
    darkMode,
    toggleDarkMode,
    currentUser,
    switchRole,
    signInAs,
    searchQuery,
    setSearchQuery,
    projects,
    activeProjectId,
    activeProject,
    setActiveProjectId,
    approvals,
    pendingApprovalsCount,
    scopes,
    auditEvents,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    markNotificationRead,
    toasts,
    pushToast,
    dismissToast,
    createProject,
    uploadRevision,
    addProjectComment,
    toggleMilestone,
    verifyDeadline,
    confirmInventor,
    sendGentleNudge,
    updateDraftSection,
    saveDraftSnapshot,
    submitDraftForReview,
    toggleReviewChecklist,
    addAnchoredComment,
    submitReviewerDecision,
    resolveApproval,
    addScopeGrant,
    revokeScopeGrant,
    toggleProjectIpHold,
    tamperAuditEventForDemo,
    restoreAuditChain,
    resetDemoData,
    lastSavedAt,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
