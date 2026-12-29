import type { ReactNode } from 'react';
import { AlertTriangleIcon, RotateCcwIcon } from 'lucide-react';
import { ErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { reportCrash } from '@/lib/telemetry/crashReporter';

type Props = {
  kind: string;
  title: string;
  children: ReactNode;
};

export function AdminPanelErrorBoundary({ kind, title, children }: Props) {
  return (
    <ErrorBoundary
      onError={(error, info) => {
        console.error(`Admin panel ${kind} error:`, error, info.componentStack);
        reportCrash(error, {
          where: 'admin-panel-boundary',
          tags: { panel: kind },
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        });
      }}
      fallback={({ error, reset }) => (
        <div
          className="flex min-h-36 flex-col overflow-hidden rounded-[var(--radius)] border border-border-destructive bg-surface-100 text-ink"
          role="alert"
          aria-label={`${title} panel error`}
        >
          <div className="flex items-center gap-2 border-b border-border-muted px-3.5 py-2.5">
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-bad text-[var(--bad-contrast)]"
            >
              <AlertTriangleIcon className="size-3" strokeWidth={2} />
            </span>
            <p className="m-0 truncate text-xs font-semibold text-ink">{title} could not render</p>
          </div>
          <div className="border-b border-border-destructive bg-badbg/50 px-3.5 py-2 text-bad">
            <pre className="m-0 max-h-24 overflow-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words">
              {error.message || 'Unexpected panel error'}
            </pre>
          </div>
          <div className="flex items-center justify-end bg-surface-75 px-3.5 py-2">
            <button
              tabIndex={0}
              type="button"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[var(--radius)] border border-border-control bg-control px-2.5 text-xs font-medium text-ink transition-colors hover:border-border-control-hover hover:bg-surface-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
              onClick={reset}
            >
              <RotateCcwIcon className="h-3.5 w-3.5" /> Try panel again
            </button>
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
