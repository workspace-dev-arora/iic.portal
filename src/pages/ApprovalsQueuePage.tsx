import React, { useState } from 'react';
import {
  BadgeCheck,
  Check,
  Clock,
  Globe,
  KeyRound,
  LockOpen,
  MessageSquare,
  Plus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ApprovalsQueuePage: React.FC = () => {
  const {
    approvals,
    pendingApprovalsCount,
    scopes,
    resolveApproval,
    addScopeGrant,
    revokeScopeGrant,
    navigate,
  } = useApp();

  const [commentingId, setCommentingId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [grantOpen, setGrantOpen] = useState(false);

  const [roleName, setRoleName] = useState('External Reviewer');
  const [personName, setPersonName] = useState('');
  const [scopeInput, setScopeInput] = useState('Claims RO, Drawings RO');
  const [durationDays, setDurationDays] = useState('14');

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    const scopeList = scopeInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await addScopeGrant({
      roleName,
      personName: personName.trim(),
      scopes: scopeList.length > 0 ? scopeList : ['Metadata RO'],
      startDate: 'Today',
      endDate: `+${durationDays} days`,
      status: Number(durationDays) <= 30 ? 'Expiring soon' : 'Active',
      expiresLabel: `expires in ${durationDays} days`,
    });
    setPersonName('');
    setGrantOpen(false);
  };

  return (
    <div className="p-4 lg:p-8 max-w-[1280px] w-full mx-auto flex flex-col gap-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
            GOVERNANCE &amp; ACCESS CONTROL
          </span>
          <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface">
            Approvals Queue &amp; Scope Manager
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('review')}
            className="min-h-[40px] px-4 rounded-full border border-mist dark:border-dark-outline-variant bg-white dark:bg-dark-surface font-label text-xs font-semibold text-ink dark:text-dark-on-surface hover:bg-light-surface-container-low"
          >
            Open Expert Review
          </button>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-spark-coral-tint text-light-on-secondary-container font-label text-xs font-semibold tabular-nums">
            <Clock className="w-3.5 h-3.5" />
            <span>{pendingApprovalsCount} pending decision{pendingApprovalsCount === 1 ? '' : 's'}</span>
          </span>
        </div>
      </div>

      {/* Two-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Approvals Queue */}
        <section aria-label="Approvals queue" className="xl:col-span-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Pending requests
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Sorted by urgency
            </span>
          </div>

          {approvals.map((req) => {
            const typeBadge =
              req.type === 'Public showcase request'
                ? {
                    cls: 'bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container',
                    icon: Globe,
                  }
                : req.type === 'IP Hold release'
                ? {
                    cls: 'bg-spark-coral-tint text-light-on-secondary-container',
                    icon: LockOpen,
                  }
                : {
                    cls: 'bg-amber-tint text-on-amber',
                    icon: KeyRound,
                  };
            const TypeIcon = typeBadge.icon;

            return (
              <article
                key={req.id}
                className={`bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-4 shadow-sm flex flex-col gap-3 ${
                  req.status !== 'pending' ? 'opacity-75' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-xs font-semibold ${typeBadge.cls}`}
                  >
                    <TypeIcon className="w-3.5 h-3.5" />
                    <span>{req.type}</span>
                  </span>
                  <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
                    {req.projectCode} · {req.ago}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="font-headline text-base font-bold text-ink dark:text-dark-on-surface">
                    {req.title}
                  </h3>
                  <p className="font-body text-sm text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
                    Requested by <strong className="text-ink dark:text-dark-on-surface">{req.requestedBy} ({req.department})</strong>.{' '}
                    {req.description}
                  </p>
                </div>

                {req.decisionNote && (
                  <p className="text-xs font-body bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 rounded-xl text-ink dark:text-dark-on-surface">
                    Note: {req.decisionNote}
                  </p>
                )}

                {req.status === 'pending' ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => resolveApproval(req.id, 'approved', commentDraft || undefined)}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold hover:opacity-90"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveApproval(req.id, 'rejected', commentDraft || undefined)}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-rose-tint text-on-rose font-label text-xs font-semibold hover:opacity-90"
                      >
                        <X className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCommentingId(commentingId === req.id ? null : req.id)
                        }
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Comment</span>
                      </button>
                    </div>

                    {commentingId === req.id && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder="Optional rationale logged with your decision..."
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-xs text-ink dark:text-dark-on-surface focus:border-electric-violet focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCommentingId(null);
                          }}
                          className="px-3 rounded-xl bg-ink text-lime font-label text-xs font-semibold"
                        >
                          Save note
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="pt-1">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-xs font-semibold ${
                        req.status === 'approved'
                          ? 'bg-mint-tint text-on-mint'
                          : 'bg-rose-tint text-on-rose'
                      }`}
                    >
                      {req.status === 'approved' ? (
                        <BadgeCheck className="w-3.5 h-3.5" />
                      ) : (
                        <X className="w-3.5 h-3.5" />
                      )}
                      <span className="capitalize">{req.status} · Recorded in audit chain</span>
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* RIGHT: Scope Manager Table */}
        <section
          aria-label="Scope manager"
          className="xl:col-span-6 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl shadow-sm overflow-hidden flex flex-col"
        >
          <div className="p-4 border-b border-mist dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Scope manager
              </h2>
              <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                Time-bounded access grants across roles
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGrantOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-electric-violet text-white font-label text-xs font-semibold hover:-translate-y-0.5 transition-transform shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Grant scope</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-mist dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Role
                  </th>
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Scope
                  </th>
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Start &amp; End
                  </th>
                  <th className="py-3 px-4 font-label text-xs font-semibold text-ink-muted dark:text-dark-on-surface-variant">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist dark:divide-dark-outline-variant">
                {scopes.map((sc) => (
                  <tr key={sc.id}>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                        {sc.roleName}
                      </p>
                      <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                        {sc.personName}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {sc.scopes.map((chip) => (
                          <span
                            key={chip}
                            className="px-2 py-0.5 rounded-full bg-electric-violet-tint dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-xs font-semibold whitespace-nowrap"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {sc.startDate}
                      <br />
                      {sc.endDate}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        {sc.status === 'Active' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-mint-tint text-on-mint font-label text-xs font-semibold whitespace-nowrap">
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>Active</span>
                          </span>
                        ) : sc.status === 'Expiring soon' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-tint text-on-amber font-label text-xs font-semibold whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{sc.expiresLabel || 'expires in 14 days'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-tint text-on-rose font-label text-xs font-semibold whitespace-nowrap">
                            <X className="w-3.5 h-3.5" />
                            <span>Revoked</span>
                          </span>
                        )}
                        {sc.status !== 'Revoked' && (
                          <button
                            type="button"
                            onClick={() => revokeScopeGrant(sc.id)}
                            className="font-label text-[11px] font-semibold text-ink-muted hover:text-rose underline px-1"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Grant Scope Modal */}
      {grantOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setGrantOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant shadow-xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                  Grant time-bounded scope
                </h2>
                <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                  Logged immutably in the SHA-256 audit chain.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrantOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-light-surface-container-low"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGrantSubmit} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  Role title
                </label>
                <input
                  required
                  type="text"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  Person / Organization
                </label>
                <input
                  required
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="e.g., Adv. Kiran Joshi"
                  className="min-h-[42px] px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  Scopes (comma-separated)
                </label>
                <input
                  type="text"
                  value={scopeInput}
                  onChange={(e) => setScopeInput(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs font-semibold text-ink dark:text-dark-on-surface">
                  Duration (days)
                </label>
                <select
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant text-sm text-ink dark:text-dark-on-surface"
                >
                  <option value="7">7 days</option>
                  <option value="14">14 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGrantOpen(false)}
                  className="min-h-[42px] px-4 rounded-full border border-mist dark:border-dark-outline-variant font-label text-xs font-semibold text-ink dark:text-dark-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-full bg-electric-violet text-white font-label text-xs font-semibold"
                >
                  Create grant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
