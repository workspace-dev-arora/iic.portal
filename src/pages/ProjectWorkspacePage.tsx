import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BadgeCheck,
  CheckCircle2,
  Edit3,
  EyeOff,
  FileCode2,
  FileText,
  Globe,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { USERS } from '../data/seed';
import { shortHash } from '../utils/crypto';
import { JourneyPath } from '../components/JourneyPath';

type WorkspaceTab = 'overview' | 'files' | 'milestones' | 'comments' | 'ipr';

export const ProjectWorkspacePage: React.FC<{ isDirectory?: boolean }> = ({ isDirectory = false }) => {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    navigate,
    uploadRevision,
    addProjectComment,
    toggleMilestone,
    currentUser,
    toggleProjectIpHold,
  } = useApp();

  const [tab, setTab] = useState<WorkspaceTab>('files');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [fileName, setFileName] = useState('optical-sensor-mount-rev5.step');
  const [fileSize, setFileSize] = useState('2.6 MB');
  const [rawContent, setRawContent] = useState('');
  const [commentText, setCommentText] = useState('');

  if (isDirectory) {
    return (
      <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              PRIVATE REPOSITORIES &amp; VAULTS
            </span>
            <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface">
              Projects
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform"
          >
            <Plus className="w-4 h-4" />
            <span>New Vault</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setActiveProjectId(p.id);
                navigate('workspace', p.id);
              }}
              className="text-left bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm hover:-translate-y-0.5 transition-transform flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-xs font-semibold ${
                      p.ipHold ? 'bg-ink text-lime' : 'bg-mint-tint text-on-mint'
                    }`}
                  >
                    {p.ipHold ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                    <span>{p.ipHold ? 'IP Hold' : p.publicShowcase ? 'Public Showcase' : 'Hold Lifted'}</span>
                  </span>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                    {p.code}
                  </span>
                </div>
                <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  {p.department}
                </span>
              </div>
              <div>
                <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                  {p.title}
                </h2>
                <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant mt-1">
                  {p.summary}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-mist dark:border-dark-outline-variant text-xs">
                <span className="font-label font-semibold text-ink dark:text-dark-on-surface">
                  Stage {p.stageNumber}/5 · {p.stageLabel}
                </span>
                <span className="font-mono text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
                  {p.files.length} files · {shortHash(p.lastSeal.hash)}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const project = activeProject;
  const teamMembers = project.teamIds.map((id) => USERS[id]).filter(Boolean);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const kb = Math.max(1, Math.round(file.size / 1024));
    setFileSize(kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRawContent(reader.result.slice(0, 4096));
    };
    reader.readAsText(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileName.trim()) return;
    await uploadRevision(project.id, fileName.trim(), fileSize.trim() || '1.0 MB', rawContent);
    setUploadOpen(false);
    setRawContent('');
    setTab('files');
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await addProjectComment(project.id, commentText, 'Workspace');
    setCommentText('');
  };

  return (
    <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant"
      >
        <button
          type="button"
          onClick={() => navigate('projects')}
          className="hover:text-ink dark:hover:text-dark-on-surface"
        >
          Projects
        </button>
        <span aria-hidden="true">/</span>
        <span className="font-mono text-ink dark:text-dark-on-surface">{project.code}</span>
      </nav>

      {/* Project Header Card */}
      <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex flex-col gap-3 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs font-semibold ${
                  project.ipHold ? 'bg-ink text-lime' : 'bg-mint-tint text-on-mint'
                }`}
              >
                {project.ipHold ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                <span>{project.ipHold ? 'Protected until filing' : 'Public sharing unlocked'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-spark-coral-tint text-light-on-secondary-container font-label text-xs font-semibold">
                <Edit3 className="w-3.5 h-3.5" />
                <span>{project.stageLabel} · {project.track.replace('Indian Patent · ', '')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold">
                <EyeOff className="w-3.5 h-3.5" />
                <span>{project.ipHold ? 'Private · IP Hold' : 'Approved Visibility'}</span>
              </span>
            </div>

            <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface leading-tight">
              {project.title}
            </h1>
            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant max-w-prose">
              {project.summary}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <span className="font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                Team
              </span>
              <div className="flex items-center -space-x-2">
                {teamMembers.map((m) => (
                  <span
                    key={m.id}
                    title={`${m.name} (${m.roleLabel})`}
                    className={`w-9 h-9 rounded-full ${m.avatarBgClass} ${m.avatarTextClass} font-label text-xs font-bold flex items-center justify-center ring-2 ring-white dark:ring-dark-surface`}
                  >
                    {m.initials}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {project.ipHold ? (
                <button
                  type="button"
                  disabled={currentUser.role !== 'convener'}
                  onClick={() => toggleProjectIpHold(project.id, false)}
                  title={
                    currentUser.role === 'convener'
                      ? 'Convener override: lift IP Hold'
                      : 'Locked while IP Hold is active'
                  }
                  className={`inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-full font-label text-xs font-semibold ${
                    currentUser.role === 'convener'
                      ? 'bg-light-surface-container-low dark:bg-dark-surface-container border border-mist text-ink dark:text-dark-on-surface hover:bg-amber-tint'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-ink-muted dark:text-dark-on-surface-variant opacity-60 cursor-not-allowed'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{currentUser.role === 'convener' ? 'Lift IP Hold' : 'Public Share Locked'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('showcase', project.id)}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold hover:opacity-90"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>View Public Showcase</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet focus-visible:ring-offset-2"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Revision</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Patent Novelty Warning Banner */}
      {project.ipHold && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-tint border border-amber p-4 flex items-start gap-3 text-on-amber"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-sm font-semibold">Patent novelty warning</span>
            <p className="font-body text-sm leading-relaxed">
              Making this repository public before filing could count as prior art under Indian
              Patent Law and affect novelty. Public sharing remains disabled while IP Hold is
              active.
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div
        className="border-b border-mist dark:border-dark-outline-variant flex items-center gap-2 overflow-x-auto"
        role="tablist"
        aria-label="Project sections"
      >
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'files', label: 'Files', count: project.files.length },
            { id: 'milestones', label: 'Milestones' },
            { id: 'comments', label: 'Comments', count: project.comments.length },
            { id: 'ipr', label: 'IPR' },
          ] as Array<{ id: WorkspaceTab; label: string; count?: number }>
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 py-2 font-label text-sm font-semibold border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
                active
                  ? 'text-electric-violet dark:text-dark-on-primary-container border-electric-violet'
                  : 'text-ink-muted dark:text-dark-on-surface-variant border-transparent hover:text-ink dark:hover:text-dark-on-surface'
              }`}
            >
              <span>{t.label}</span>
              {typeof t.count === 'number' && (
                <span className="px-2 py-0.5 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-xs tabular-nums">
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'files' && (
        <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-mist dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Version history
              </h2>
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
                Every artifact is scanned and hashed on upload.
              </p>
            </div>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              SHA-256 VERIFIED
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-mist dark:border-dark-outline-variant">
                <tr>
                  <th className="py-3 px-6 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    File &amp; Version
                  </th>
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Uploader
                  </th>
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Uploaded
                  </th>
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Scan Status
                  </th>
                  <th className="py-3 px-6 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    SHA-256
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist dark:divide-dark-outline-variant">
                {project.files.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center font-body text-sm text-ink-muted dark:text-dark-on-surface-variant"
                    >
                      No files uploaded yet. Click Upload Revision to seal your first artifact.
                    </td>
                  </tr>
                ) : (
                  project.files.map((f) => {
                    const FileIcon =
                      f.kind === 'zip'
                        ? Archive
                        : f.kind === 'cad'
                        ? FileCode2
                        : FileText;
                    return (
                      <tr
                        key={f.id}
                        className="hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container/60"
                      >
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <FileIcon
                              className={`w-5 h-5 shrink-0 ${
                                f.kind === 'zip'
                                  ? 'text-spark-coral'
                                  : 'text-electric-violet dark:text-dark-primary'
                              }`}
                            />
                            <div>
                              <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                                {f.name}
                              </p>
                              <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                                {f.version} · {f.size}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 font-body text-sm text-ink dark:text-dark-on-surface whitespace-nowrap">
                          {f.uploader}
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                          {f.uploadedAt}
                        </td>
                        <td className="py-4 px-4">
                          {f.scanStatus === 'Clean' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold">
                              <BadgeCheck className="w-3.5 h-3.5" />
                              <span>Clean</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Unverified</span>
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                          {shortHash(f.sha256)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'overview' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Repository Overview
            </h2>
            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
              {project.summary}
            </p>
            <div className="pt-2">
              <JourneyPath stageNumber={project.stageNumber} nextActor={project.nextActor} />
            </div>
          </div>
          <div className="lg:col-span-4 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-3">
            <h3 className="font-headline text-lg font-bold text-ink dark:text-dark-on-surface">
              Metadata
            </h3>
            <dl className="divide-y divide-mist dark:divide-dark-outline-variant text-sm">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-muted dark:text-dark-on-surface-variant">Record ID</dt>
                <dd className="font-mono text-xs text-ink dark:text-dark-on-surface">{project.code}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-muted dark:text-dark-on-surface-variant">Department</dt>
                <dd className="font-label font-semibold text-ink dark:text-dark-on-surface">{project.department}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-muted dark:text-dark-on-surface-variant">Lead Inventor</dt>
                <dd className="font-label font-semibold text-ink dark:text-dark-on-surface">{project.leadInventor}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-muted dark:text-dark-on-surface-variant">Faculty Mentor</dt>
                <dd className="font-label font-semibold text-ink dark:text-dark-on-surface">{project.mentorName}</dd>
              </div>
            </dl>
          </div>
        </section>
      )}

      {tab === 'milestones' && (
        <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Milestones
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
              {project.milestones.filter((m) => m.completed).length} / {project.milestones.length} complete
            </span>
          </div>
          <ul className="divide-y divide-mist dark:divide-dark-outline-variant">
            {project.milestones.map((m) => (
              <li key={m.id} className="py-3.5 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => toggleMilestone(project.id, m.id)}
                  className="flex items-center gap-3 text-left min-w-0"
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 ${
                      m.completed ? 'text-mint' : 'text-mist dark:text-dark-outline'
                    }`}
                  />
                  <div>
                    <p
                      className={`font-label text-sm font-semibold ${
                        m.completed
                          ? 'text-ink-muted dark:text-dark-on-surface-variant line-through'
                          : 'text-ink dark:text-dark-on-surface'
                      }`}
                    >
                      {m.title}
                    </p>
                    <p className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                      {m.owner} · Due {m.dueDate}
                    </p>
                  </div>
                </button>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-label text-xs font-semibold shrink-0 ${
                    m.completed ? 'bg-mint-tint text-on-mint' : 'bg-amber-tint text-on-amber'
                  }`}
                >
                  {m.completed ? 'Done' : 'Pending'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'comments' && (
        <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-5">
          <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
            Team &amp; Mentor Comments
          </h2>
          <form onSubmit={handleCommentSubmit} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a note for your team or faculty mentor..."
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none focus:ring-[3px] focus:ring-electric-violet/25"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-electric-violet text-white font-label text-sm font-semibold shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Post note</span>
            </button>
          </form>

          <div className="flex flex-col gap-3">
            {project.comments.length === 0 ? (
              <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant py-6 text-center">
                No comments yet.
              </p>
            ) : (
              project.comments.map((c) => (
                <article
                  key={c.id}
                  className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant flex items-start gap-3"
                >
                  <span
                    className={`w-9 h-9 rounded-full font-label text-xs font-bold flex items-center justify-center shrink-0 ${
                      c.authorRole === 'mentor'
                        ? 'bg-mint text-on-mint'
                        : c.authorRole === 'convener'
                        ? 'bg-spark-coral text-ink'
                        : 'bg-electric-violet text-white'
                    }`}
                  >
                    {c.authorInitials}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                        {c.authorName}
                      </span>
                      <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                        · {c.timestamp}
                      </span>
                      {c.sectionTag && (
                        <span className="px-2 py-0.5 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] font-semibold">
                          {c.sectionTag}
                        </span>
                      )}
                    </div>
                    <p className="font-body text-sm text-ink dark:text-dark-on-surface mt-1 leading-relaxed">
                      {c.text}
                    </p>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'ipr' && (
        <section className="bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-electric-violet dark:text-dark-on-primary-container">
              <ShieldCheck className="w-4 h-4" />
              <span>{project.code} · {project.track}</span>
            </span>
            <h2 className="font-headline text-2xl font-bold text-ink dark:text-dark-on-surface">
              Continue in Patent Draft Studio
            </h2>
            <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant">
              Draft guided Form 2 specifications, run automated checks, or track inventor signatures.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('ipr', project.id)}
              className="min-h-[44px] px-5 rounded-full border border-mist dark:border-dark-outline-variant font-label text-sm font-semibold text-ink dark:text-dark-on-surface hover:bg-light-surface-container-low"
            >
              Open IPR Request
            </button>
            <button
              type="button"
              onClick={() => navigate('editor', project.id)}
              className="min-h-[44px] px-5 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform"
            >
              Open Draft Editor
            </button>
          </div>
        </section>
      )}

      {/* Upload Revision Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setUploadOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant shadow-xl p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                  Upload Revision
                </h2>
                <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant mt-0.5">
                  A real SHA-256 hash is calculated and appended to the audit chain.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                aria-label="Close upload dialog"
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-light-surface-container-low"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="flex flex-col gap-4">
              <label className="border-2 border-dashed border-mist dark:border-dark-outline-variant rounded-xl p-4 text-center cursor-pointer hover:border-electric-violet transition-colors">
                <input type="file" onChange={handleFilePick} className="sr-only" />
                <Upload className="w-6 h-6 text-electric-violet mx-auto mb-1.5" />
                <span className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface block">
                  Select a local file to hash (optional)
                </span>
                <span className="font-body text-[11px] text-ink-muted dark:text-dark-on-surface-variant">
                  Or enter revision metadata below
                </span>
              </label>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  Filename
                </label>
                <input
                  required
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant font-mono text-xs text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  File size
                </label>
                <input
                  type="text"
                  value={fileSize}
                  onChange={(e) => setFileSize(e.target.value)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant font-mono text-xs text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="min-h-[42px] px-4 rounded-full border border-mist dark:border-dark-outline-variant font-label text-xs font-semibold text-ink dark:text-dark-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-full bg-electric-violet text-white font-label text-xs font-semibold hover:-translate-y-0.5 transition-transform"
                >
                  Hash &amp; Seal Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
