import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-dark-background p-6">
          <div className="max-w-lg w-full bg-white dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 shadow-md flex flex-col gap-4">
            <div className="flex items-center gap-3 text-rose">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="font-headline text-xl font-bold text-ink dark:text-dark-on-surface">
                Something interrupted the workspace
              </h1>
            </div>
            <p className="font-mono text-xs text-ink-muted dark:text-dark-on-surface-variant break-all bg-light-surface-container-low dark:bg-dark-surface-container p-3 rounded-xl">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="self-start inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-electric-violet text-white font-label text-sm font-semibold hover:opacity-90"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
