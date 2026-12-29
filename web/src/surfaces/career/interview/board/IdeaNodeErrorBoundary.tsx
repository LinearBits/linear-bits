import { useState, type ReactNode } from 'react';
import { ErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { isStaleChunkError, reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';

interface Props {
  /** The card's note: a changed note (a peer's fix, an undo) tries again. */
  resetKey: unknown;
  kind: string;
  /** A badge just disappears; a body says what happened. */
  quiet?: boolean;
  /** Optional callback to reset or repair the note's data */
  onReset?: () => void;
  children: ReactNode;
}

/**
 * Keeps one card's render error inside that card. Card content comes from the
 * shared board, so one malformed value any peer wrote would otherwise take the
 * whole board down for everyone, and keep doing so after every reload.
 */
export function IdeaNodeErrorBoundary({ resetKey, kind, quiet, onReset, children }: Props) {
  const [staleReloading, setStaleReloading] = useState(false);

  return (
    <ErrorBoundary
      resetKeys={[resetKey]}
      onError={(error, info) => {
        // A chunk from before a deploy: reload once for it (a retry here would ask
        // for the same missing file). Offline, or after that one reload, the card
        // keeps its own fallback instead of taking the app down with it.
        if (isStaleChunkError(error) && reloadOnceForStaleChunk(error)) {
          setStaleReloading(true);
          return;
        }
        reportCrash(error, {
          where: 'idea-board-card',
          tags: { kind },
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        });
      }}
      onReset={() => setStaleReloading(false)}
      fallback={({ reset }) => {
        // The page is reloading: show nothing rather than the broken card.
        if (staleReloading || quiet) return null;
        return (
          <div className="idea-node__error" role="note">
            <span>This card could not be shown.</span>
            <div className="idea-node__error-actions">
              <button tabIndex={0} type="button" onClick={reset}>
                Try again
              </button>
              {onReset ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-node__error-reset"
                  onClick={() => {
                    onReset();
                    reset();
                  }}
                >
                  Reset card
                </button>
              ) : null}
            </div>
          </div>
        );
      }}
    >
      {children}
    </ErrorBoundary>
  );
}
