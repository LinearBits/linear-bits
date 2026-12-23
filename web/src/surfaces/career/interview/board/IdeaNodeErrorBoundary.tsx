import { Component, type ErrorInfo, type ReactNode } from 'react';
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
export class IdeaNodeErrorBoundary extends Component<
  Props,
  { failed: boolean; stale: Error | null }
> {
  override state = { failed: false, stale: null as Error | null };

  static getDerivedStateFromError() {
    return { failed: true, stale: null };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // A chunk from before a deploy: reload once for it (a retry here would ask
    // for the same missing file). Offline, or after that one reload, the card
    // keeps its own fallback instead of taking the app down with it.
    if (isStaleChunkError(error) && reloadOnceForStaleChunk(error)) {
      this.setState({ failed: false, stale: error });
      return;
    }
    reportCrash(error, {
      where: 'idea-board-card',
      tags: { kind: this.props.kind },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
  }

  override componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey)
      this.setState({ failed: false });
  }

  override render() {
    // The page is reloading: show nothing rather than the broken card.
    if (this.state.stale) return null;
    if (!this.state.failed) return this.props.children;
    if (this.props.quiet) return null;
    return (
      <div className="idea-node__error" role="note">
        <span>This card could not be shown.</span>
        <div className="idea-node__error-actions">
          <button tabIndex={0} type="button" onClick={() => this.setState({ failed: false })}>
            Try again
          </button>
          {this.props.onReset ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-node__error-reset"
              onClick={() => {
                this.props.onReset?.();
                this.setState({ failed: false });
              }}
            >
              Reset card
            </button>
          ) : null}
        </div>
      </div>
    );
  }
}
