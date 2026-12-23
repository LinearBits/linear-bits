import { useState } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';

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
    <div className="page-status-scroll p-8 text-center">
      <div className="max-w-md space-y-3">
        <h1 className="text-xl font-semibold text-ink">{feature} is unavailable</h1>
        {/* Visitor-facing: "Site Config" is the name of an operator console
            the reader cannot open, and "an admin" invites them to chase someone. */}
        <p className="text-sm text-muted-foreground">
          {reason === 'config-unavailable'
            ? "We couldn't reach the server to verify access. Check your connection and try again."
            : 'It may be paused for maintenance. Try again later.'}
        </p>
        <div className="flex items-center justify-center gap-4">
          {reason === 'config-unavailable' && onRetry && (
            <button
              tabIndex={retrying ? -1 : 0}
              type="button"
              onClick={() => void handleRetry()}
              disabled={retrying}
              className="text-sm font-medium text-accent hover:underline disabled:opacity-60"
            >
              {retrying ? 'Retrying…' : 'Try again'}
            </button>
          )}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="text-sm font-medium text-accent hover:underline"
          >
            Back to home
          </button>
        </div>
      </div>
    </div>
  );
}
