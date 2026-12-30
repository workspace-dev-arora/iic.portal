import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((t) => {
        const styles =
          t.variant === 'success'
            ? 'bg-mint-tint border-mint text-on-mint'
            : t.variant === 'warning'
            ? 'bg-amber-tint border-amber text-on-amber'
            : t.variant === 'error'
            ? 'bg-rose-tint border-rose text-on-rose'
            : 'bg-ink border-ink text-paper dark:bg-dark-surface dark:border-dark-primary dark:text-dark-on-surface';

        const Icon =
          t.variant === 'success'
            ? CheckCircle2
            : t.variant === 'warning'
            ? AlertTriangle
            : t.variant === 'error'
            ? XCircle
            : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg flex items-start gap-3 ${styles}`}
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-label text-sm font-semibold leading-tight">{t.title}</p>
              {t.description && (
                <p className="font-body text-xs opacity-90 mt-0.5 break-words">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100 p-0.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-violet"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
