import { type ReactNode } from 'react';
import { AlertTriangleIcon } from 'lucide-react';
import { ErrorBoundary as BaseErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { isStaleChunkError, reloadOnceForStaleChunk } from '../runtime/staleChunkRecovery';
import { reportCrash } from '../telemetry';

export interface ShellErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
  readonly resetKey?: string | number;
  readonly label?: string;
}

export function ShellErrorBoundary({
  children,
  fallback,
  resetKey,
  label = 'surface',
}: ShellErrorBoundaryProps) {
  return (
    <BaseErrorBoundary
      resetKeys={resetKey !== undefined ? [resetKey] : undefined}
      onError={(error, info) => {
        reportCrash(error, {
          source: label,
          ...(info.componentStack ? { extra: { componentStack: info.componentStack } } : {}),
        });
        if (isStaleChunkError(error)) {
          reloadOnceForStaleChunk(String(resetKey ?? label));
        }
      }}
      fallback={({ error, reset }) =>
        fallback ?? (
          <div
            role="alert"
            className="mx-auto my-8 flex max-w-md flex-col gap-3 rounded-xl border border-bad/40 bg-panel p-5 text-sm text-ink"
          >
            <div className="flex items-center gap-2 font-semibold text-bad">
              <AlertTriangleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Unable to render {label}</span>
            </div>
            <p className="text-xs text-ink2">{error.message}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={reset}
                className="rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel"
              >
                Try again
              </button>
            </div>
          </div>
        )
      }
    >
      {children}
    </BaseErrorBoundary>
  );
}
