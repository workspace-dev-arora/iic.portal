import React, { useState } from 'react';
import {
  BadgeCheck,
  ClipboardCheck,
  Link2,
  Link2Off,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ChainVerificationResult,
  shortHash,
  verifyAuditChain,
} from '../utils/crypto';

export const AuditLogPage: React.FC = () => {
  const {
    auditEvents,
    tamperAuditEventForDemo,
    restoreAuditChain,
    pushToast,
  } = useApp();

  const [verification, setVerification] = useState<ChainVerificationResult>({
    valid: true,
    checkedCount: auditEvents.length,
  });
  const [verifying, setVerifying] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const result = await verifyAuditChain(auditEvents);
      setVerification(result);
      if (result.valid) {
        pushToast(
          'Chain verified',
          `All ${result.checkedCount} SHA-256 digests match their parent hashes.`,
          'success'
        );
      } else {
        pushToast(
          'Tamper detected!',
          `Broken hash linkage found on record ${result.brokenEventId}.`,
          'error'
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleSimulateTamper = () => {
    const oldest = auditEvents[auditEvents.length - 1];
    if (!oldest) return;
    tamperAuditEventForDemo(oldest.id, 'ALTERED RECORD: Timestamp payload modified post-seal');
    setVerification({
      valid: false,
      checkedCount: auditEvents.length,
      brokenEventId: oldest.id,
      expectedHash: oldest.hash,
      actualHash: 'e41d0000000000000000000000000000000000000000000000000000000099b0',
    });
  };

  const handleRestore = async () => {
    await restoreAuditChain();
    setVerification({ valid: true, checkedCount: 4 });
  };

  return (
    <div className="p-4 lg:p-8 max-w-[1200px] w-full mx-auto flex flex-col gap-6">
      {/* Page Title */}
      <div className="flex flex-col gap-1">
        <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
          IMMUTABLE TAMPER-EVIDENT LEDGER
        </span>
        <h1 className="font-display text-3xl lg:text-[32px] font-bold text-ink dark:text-dark-on-surface">
          Cryptographic Audit Log
        </h1>
      </div>

      {/* Top Banner */}
      <section
        aria-label="Chain verification status"
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
          verification.valid
            ? 'bg-mint-tint border-mint text-on-mint'
            : 'bg-rose-tint border-rose text-on-rose rose-glow'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
              verification.valid ? 'bg-mint text-on-mint' : 'bg-rose text-white'
            }`}
          >
            {verification.valid ? (
              <BadgeCheck className="w-6 h-6" />
            ) : (
              <ShieldAlert className="w-6 h-6" />
            )}
          </div>
          <div className="flex flex-col">
            <h2 className="font-headline text-xl font-bold">
              {verification.valid ? 'Chain verified' : 'Integrity mismatch detected'}
            </h2>
            <p className="font-body text-sm opacity-90">
              {verification.valid ? (
                <>
                  All <span className="font-mono font-semibold tabular-nums">{auditEvents.length}</span> sealed
                  events match their parent SHA-256 hashes from genesis.
                </>
              ) : (
                <>
                  Recomputed SHA-256 digest failed for event{' '}
                  <span className="font-mono font-semibold">{verification.brokenEventId}</span>.
                  Evidence-pack export blocked until restored.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!verification.valid && (
            <button
              type="button"
              onClick={handleRestore}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-white border border-rose text-on-rose font-label text-xs font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restore chain</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-ink text-lime font-label text-sm font-semibold hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-electric-violet disabled:opacity-70"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>{verifying ? 'Verifying...' : 'Verify'}</span>
          </button>
        </div>
      </section>

      {/* Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 7 COLS: Live Hash Chain */}
        <section aria-label="Verified event chain" className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Production chain · {auditEvents.length} records
            </h2>
            <span className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant">
              Latest first
            </span>
          </div>

          {auditEvents.map((ev, idx) => {
            const isBroken = verification.brokenEventId === ev.id;
            const isExpanded = expandedId === ev.id;
            const avatarCls =
              ev.actorRole === 'mentor'
                ? 'bg-mint text-on-mint'
                : ev.actorRole === 'convener'
                ? 'bg-spark-coral text-ink'
                : 'bg-electric-violet text-white';

            return (
              <React.Fragment key={ev.id}>
                <article
                  onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                  className={`cursor-pointer bg-white dark:bg-dark-surface rounded-2xl p-4 shadow-sm transition-all flex flex-col gap-3 ${
                    isBroken
                      ? 'border-2 border-rose rose-glow bg-rose-tint text-on-rose'
                      : 'border border-mist dark:border-dark-outline-variant hover:border-electric-violet/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full font-label text-xs font-bold flex items-center justify-center shrink-0 ${avatarCls}`}
                      >
                        {ev.actorInitials}
                      </span>
                      <div className="min-w-0">
                        <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                          {ev.actorName} · {ev.action}
                        </p>
                        <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                          Record: <span className="font-mono">{ev.projectCode}</span> · {ev.timestamp}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums shrink-0">
                      {shortHash(ev.hash)}
                    </span>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-mist dark:border-dark-outline-variant flex flex-col gap-1.5 font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant break-all">
                      <p className="font-body text-xs text-ink dark:text-dark-on-surface mb-1">
                        {ev.details}
                      </p>
                      <p>
                        <strong className="text-ink dark:text-dark-on-surface">SHA-256:</strong>{' '}
                        {ev.hash}
                      </p>
                      <p>
                        <strong className="text-ink dark:text-dark-on-surface">Parent:</strong>{' '}
                        {ev.parentHash}
                      </p>
                    </div>
                  )}
                </article>

                {idx < auditEvents.length - 1 && (
                  <div className="flex justify-center py-1" aria-hidden="true">
                    <div className="flex flex-col items-center">
                      <span className={`w-0.5 h-3 ${isBroken ? 'bg-rose' : 'bg-mint'}`} />
                      <span
                        className={`w-8 h-8 rounded-full border flex items-center justify-center ${
                          isBroken
                            ? 'bg-rose-tint border-rose text-rose'
                            : 'bg-mint-tint border-mint text-on-mint'
                        }`}
                      >
                        {isBroken ? (
                          <Link2Off className="w-4 h-4" />
                        ) : (
                          <Link2 className="w-4 h-4" />
                        )}
                      </span>
                      <span className={`w-0.5 h-3 ${isBroken ? 'bg-rose' : 'bg-mint'}`} />
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </section>

        {/* RIGHT 5 COLS: Tamper-Detection Demo */}
        <aside
          aria-label="Broken link tamper-detection demo"
          className="lg:col-span-5 bg-white dark:bg-dark-surface border border-mist dark:border-dark-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
              Tamper-detection demo
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-tint text-on-rose font-label text-xs font-semibold">
              Broken link
            </span>
          </div>

          <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant leading-relaxed">
            Simulated state when a sealed record is altered after timestamping: the mismatched link
            glows rose and blocks evidence-pack export.
          </p>

          <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-mist dark:border-dark-outline-variant p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-label text-sm font-semibold text-ink dark:text-dark-on-surface">
                Aarav Mehta · Submitted Draft 2
              </p>
              <p className="font-body text-xs text-ink-muted dark:text-dark-on-surface-variant">
                Record: <span className="font-mono">DEMO-PAT-099</span>
              </p>
            </div>
            <span className="px-2 py-0.5 rounded bg-white dark:bg-dark-surface font-mono text-xs text-ink dark:text-dark-on-surface tabular-nums">
              7a3f...01c8
            </span>
          </div>

          <div className="flex justify-center py-0.5">
            <div className="flex flex-col items-center">
              <span className="w-0.5 h-3 bg-rose" aria-hidden="true" />
              <span
                className="w-10 h-10 rounded-full bg-rose-tint border-2 border-rose text-rose rose-glow flex items-center justify-center"
                title="Broken cryptographic link"
              >
                <Link2Off className="w-5 h-5" />
              </span>
              <span className="w-0.5 h-3 bg-rose" aria-hidden="true" />
            </div>
          </div>

          <div className="rounded-xl bg-rose-tint border-2 border-rose rose-glow p-3.5 text-on-rose flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-sm font-semibold">Hash mismatch detected</span>
              <span className="px-2 py-0.5 rounded bg-white font-mono text-xs text-on-rose tabular-nums">
                e41d...99b0
              </span>
            </div>
            <p className="font-body text-xs leading-relaxed">
              Expected parent hash <span className="font-mono font-semibold">9f4c...8a2e</span>,
              found <span className="font-mono font-semibold">e41d...99b0</span> on{' '}
              <span className="font-mono">DEMO-PAT-099</span>.
            </p>
          </div>

          <div className="pt-2 border-t border-mist dark:border-dark-outline-variant flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSimulateTamper}
              className="flex-1 min-h-[40px] px-4 rounded-full bg-rose-tint border border-rose text-on-rose font-label text-xs font-semibold hover:opacity-90"
            >
              Test tamper on live chain
            </button>
            <button
              type="button"
              onClick={handleRestore}
              className="min-h-[40px] px-4 rounded-full border border-mist dark:border-dark-outline-variant text-ink dark:text-dark-on-surface font-label text-xs font-semibold hover:bg-light-surface-container-low"
            >
              Reset
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
