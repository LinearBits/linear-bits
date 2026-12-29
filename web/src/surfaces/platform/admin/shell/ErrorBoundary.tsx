import { useState, type ReactNode } from 'react';
import { RotateCcwIcon } from 'lucide-react';
import { ErrorBoundary as BaseErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { ErrorDisplay } from '@linearbits/design/ui/StatePanels';
import { getAdminUrl } from '@/lib/adminUrl';
import { isRecoverableBootError, reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { btnCls } from '@admin/shell/forms/adminFormUi';

type Props = { children: ReactNode };

/**
 * Catches render/runtime errors from a module so a single crash keeps the shell
 * (sidebar, nav) intact and offers recovery instead of a blank white screen.
 * Reset it by changing its `key` (AdminShell keys it on the route path).
 */
export function ErrorBoundary({ children }: Props) {
  const [reloading, setReloading] = useState(false);
  const [reloadSpent, setReloadSpent] = useState(false);

  return (
    <BaseErrorBoundary
      onError={(error, info) => {
        console.error('Admin module error:', error, info.componentStack);
        reportCrash(error, {
          where: 'admin-boundary',
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        });
        if (reloadOnceForStaleChunk(error)) {
          setReloading(true);
        }
      }}
      onReset={() => {
        setReloading(false);
        setReloadSpent(false);
      }}
      fallback={({ error, reset }) => {
        if (reloading) {
          return (
            <div
              className="flex h-full flex-col items-center justify-center gap-3 bg-studio p-8 text-center"
              role="status"
              aria-live="polite"
            >
              <h2 className="heading-section text-ink">Updating the console…</h2>
              <p className="max-w-md text-xs text-foreground-light">
                A newer build is available. Reloading to restore this module.
              </p>
            </div>
          );
        }
        const handleRetry = () => {
          // Every module is a `React.lazy` import and React caches a rejected lazy
          // promise for good: after a deploy, clearing state alone rethrows the same
          // "failed to fetch dynamically imported module" on the very next render.
          if (reloadOnceForStaleChunk(error)) {
            setReloading(true);
            return;
          }
          // The reload is budget-limited (one attempt per 30s), so a second click
          // inside that window would clear state into an identical rethrow and look
          // like a dead button.
          if (isRecoverableBootError(error)) {
            setReloadSpent(true);
            return;
          }
          reset();
        };
        return (
          <div className="flex h-full items-center justify-center bg-studio p-6">
            <ErrorDisplay
              tone="destructive"
              title="This module hit an error"
              errorMessage={error.message || 'Unexpected error'}
              className="w-full max-w-lg border-border-destructive bg-surface-100"
            >
              {reloadSpent ? (
                <p className="mb-2.5 text-xs text-warn" role="status">
                  A reload was already attempted — this module cannot load from this build. Try
                  again in a moment, or go back to all modules.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button tabIndex={0} type="button" className={btnCls} onClick={handleRetry}>
                  <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Try again
                </button>
                <a className={btnCls} href={getAdminUrl()}>
                  Back to all modules
                </a>
              </div>
            </ErrorDisplay>
          </div>
        );
      }}
    >
      {children}
    </BaseErrorBoundary>
  );
}
