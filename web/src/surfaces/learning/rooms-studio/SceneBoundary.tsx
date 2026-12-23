import { Component, createRef, type ErrorInfo, type ReactNode, type RefObject } from 'react';
import { BoxIcon } from 'lucide-react';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';

interface SceneBoundaryProps {
  /** The room on show: another room clears a failure and gets a fresh try. */
  readonly roomKey: string;
  readonly roomName: string;
  /** Where the learner can carry on, worded as in the no-WebGL fallback. */
  readonly hint: string;
  /**
   * Runs before the scene renders again, after "Try again" or when another room clears
   * a failure, so the owner can reload its code: React.lazy keeps a failed import.
   */
  readonly onRetry: () => void;
  /** Takes focus after a retry, or when another room clears the failure while "Try again" held it. */
  readonly focusAfter: RefObject<HTMLElement | null>;
  readonly children: ReactNode;
}

interface SceneBoundaryState {
  readonly error: Error | null;
}

function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

/**
 * Keeps a scene that fails to render (its code will not download, the scene
 * throws) inside the viewport, so the room's controls, index and guide keep
 * working. The crash is reported, a stale deploy chunk reloads the page once,
 * and the viewport offers a retry. When the crash took the focused control with
 * it, focus moves to "Try again"; once the scene is back, focus moves to
 * `focusAfter` instead of falling to the page.
 */
export class SceneBoundary extends Component<SceneBoundaryProps, SceneBoundaryState> {
  override state: SceneBoundaryState = { error: null };
  private readonly retryRef = createRef<HTMLButtonElement>();
  private refocus = false;

  static getDerivedStateFromError(error: unknown): SceneBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    if (reloadOnceForStaleChunk(error)) return;
    reportCrash(error, {
      where: 'rooms-studio-scene',
      tags: { room: this.props.roomKey },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
  }

  override componentDidUpdate(previous: SceneBoundaryProps, previousState: SceneBoundaryState) {
    const { error } = this.state;
    if (previousState.error !== null && error !== null && previous.roomKey !== this.props.roomKey) {
      this.refocus = this.retryRef.current === document.activeElement;
      this.props.onRetry();
      this.setState({ error: null });
      return;
    }
    if (previousState.error === null && error !== null && focusLost()) {
      this.retryRef.current?.focus({ preventScroll: true });
    } else if (previousState.error !== null && error === null && this.refocus) {
      this.refocus = false;
      this.props.focusAfter.current?.focus({ preventScroll: true });
    }
  }

  private readonly retry = () => {
    const { error } = this.state;
    if (error && reloadOnceForStaleChunk(error)) return;
    this.refocus = true;
    this.props.onRetry();
    this.setState({ error: null });
  };

  override render() {
    if (!this.state.error) return this.props.children;
    const { roomName, hint } = this.props;
    return (
      <div className="rooms-studio__scene-fallback" role="alert">
        <BoxIcon size={40} aria-hidden="true" />
        <strong>{roomName}</strong>
        <span>Could not show the 3D room. {hint}</span>
        <button
          tabIndex={0}
          ref={this.retryRef}
          type="button"
          className="rooms-studio__empty-action"
          onClick={this.retry}
        >
          Try again
        </button>
      </div>
    );
  }
}
