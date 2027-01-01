import { useState } from 'react';
import { CloudOffIcon, PauseCircleIcon, RefreshCwIcon } from 'lucide-react';
import { useWorkspaceNavigation } from '@/store/workspace';

/** Plural feature labels ("Pro features", "Certifications") take "are"; product names ("Jobs", "Games") take "is". */
const PLURAL_FEATURE_LABELS = new Set(['Pro features', 'Certifications', 'Interviews']);

function unavailableHeading(feature: string): string {
  const trimmed = feature.trim();
  if (PLURAL_FEATURE_LABELS.has(trimmed)) return `${trimmed} are unavailable`;
  return `${trimmed} is unavailable`;
}

export function FeatureDisabled({
  feature,
  reason = 'paused',
  onRetry,
}: {
  feature: string;
  /** `config-unavailable` when a fail-closed surface could not load site config. */
  reason?: 'paused' | 'config-unavailable';
  onRetry?: () => void | Promise<void>;
}) {
  const { goHome } = useWorkspaceNavigation();
  const [retrying, setRetrying] = useState(false);
  const unavailable = reason === 'config-unavailable';

  const handleRetry = async () => {
    if (!onRetry || retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="page-status-scroll flex items-center justify-center p-6 sm:p-8">
      <div className="w-full max-w-md rounded-lg border border-edge bg-panel p-6 text-center shadow-theme-sm">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 grid size-10 place-items-center rounded-lg border border-edge bg-panel2 text-warn"
        >
          {unavailable ? (
            <CloudOffIcon className="size-5" strokeWidth={1.75} />
          ) : (
            <PauseCircleIcon className="size-5" strokeWidth={1.75} />
          )}
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          {unavailableHeading(feature)}
        </h1>
        {/* Visitor-facing: "Site Config" is the name of an operator console
            the reader cannot open, and "an admin" invites them to chase someone. */}
        <p className="mt-2 text-sm leading-relaxed text-ink2">
          {unavailable
            ? "We couldn't reach the server to verify access. Check your connection and try again."
            : 'It may be paused for maintenance. Try again later.'}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {unavailable && onRetry && (
            <button
              tabIndex={retrying ? -1 : 0}
              type="button"
              onClick={() => void handleRetry()}
              disabled={retrying}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--radius)] bg-accent px-4 text-sm font-medium text-[var(--accent-contrast)] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 pointer-coarse:min-h-11"
            >
              <RefreshCwIcon
                aria-hidden="true"
                className={`size-3.5${retrying ? ' animate-spin' : ''}`}
              />
              {retrying ? 'Retrying…' : 'Try again'}
            </button>
          )}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className={
              unavailable && onRetry
                ? 'inline-flex min-h-9 items-center justify-center rounded-[var(--radius)] border border-edge bg-panel2 px-4 text-sm font-medium text-ink transition hover:bg-panelup focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11'
                : 'inline-flex min-h-9 items-center justify-center rounded-[var(--radius)] bg-accent px-4 text-sm font-medium text-[var(--accent-contrast)] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11'
            }
          >
            Back to home
          </button>
        </div>
      </div>
    </div>
  );
}
