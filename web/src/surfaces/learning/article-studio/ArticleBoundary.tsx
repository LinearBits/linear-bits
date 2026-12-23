import { Component, createRef, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcwIcon, TriangleAlertIcon } from 'lucide-react';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { focusWasLost } from './viewerHooks';
import './articleBoundary.css';
import { FOCUSABLE_SELECTOR } from '@linearbits/shared/ui/focusable';

interface ArticleBoundaryProps {
  readonly children: ReactNode;
  /** Names the region in the notice ("Could not show this simulator.") and the crash report. */
  readonly what: string;
  /** The boundary clears itself when any of these values changes (a slug, a simulator). */
  readonly resetKeys?: readonly unknown[] | undefined;
}

interface ArticleBoundaryState {
  readonly error: Error | null;
}

const TABBABLE = FOCUSABLE_SELECTOR;

/** Where the notice stood, so a retry can put focus back inside the region that replaced it. */
interface Spot {
  readonly parent: HTMLElement;
  readonly before: ChildNode | null;
  readonly after: ChildNode | null;
}

/** The region's first control after a retry, else its parent made focusable. */
function landingAfterRetry({ parent, before, after }: Spot): HTMLElement {
  const start = before?.parentNode === parent ? before.nextSibling : parent.firstChild;
  const end = after?.parentNode === parent ? after : null;
  for (let node = start; node && node !== end; node = node.nextSibling) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.matches(TABBABLE)) return node;
    const inner = node.querySelector<HTMLElement>(TABBABLE);
    if (inner) return inner;
  }
  if (!parent.hasAttribute('tabindex')) parent.tabIndex = -1;
  return parent;
}

function keysChanged(a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) {
  if (a === b) return false;
  if (!a || !b || a.length !== b.length) return true;
  return a.some((value, index) => !Object.is(value, b[index]));
}

/**
 * Keeps a render error inside one region of a reader or studio page (a
 * simulator, a memory room, a preview, the block editor): the region shows a
 * contained notice with a retry while the rest of the page, and any unsaved
 * draft above it, keeps working. The crash is reported, and a stale deploy
 * chunk reloads the page once. When the crash took the focused control with
 * it, focus moves to "Try again", and back into the region after a retry.
 */
export class ArticleBoundary extends Component<ArticleBoundaryProps, ArticleBoundaryState> {
  override state: ArticleBoundaryState = { error: null };
  private readonly noticeRef = createRef<HTMLDivElement>();
  private restoreSpot: Spot | null = null;

  static getDerivedStateFromError(error: unknown): ArticleBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    if (reloadOnceForStaleChunk(error)) return;
    reportCrash(error, {
      where: 'article-studio',
      tags: { panel: this.props.what },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
  }

  override getSnapshotBeforeUpdate(): Element | null {
    const active = document.activeElement;
    return active && active !== document.body ? active : null;
  }

  override componentDidUpdate(
    previous: ArticleBoundaryProps,
    previousState: ArticleBoundaryState,
    focused: Element | null,
  ) {
    const { error } = this.state;
    if (
      previousState.error !== null &&
      error !== null &&
      keysChanged(previous.resetKeys, this.props.resetKeys)
    ) {
      this.setState({ error: null });
      return;
    }
    if (
      previousState.error === null &&
      error !== null &&
      focused !== null &&
      !focused.isConnected &&
      focusWasLost()
    ) {
      this.noticeRef.current?.querySelector('button')?.focus({ preventScroll: true });
    } else if (previousState.error !== null && error === null) {
      const spot = this.restoreSpot;
      this.restoreSpot = null;
      if (spot?.parent.isConnected && focusWasLost()) landingAfterRetry(spot).focus();
    }
  }

  private readonly retry = () => {
    const { error } = this.state;
    if (error && reloadOnceForStaleChunk(error)) return;
    const notice = this.noticeRef.current;
    this.restoreSpot =
      notice?.parentElement && notice.contains(document.activeElement)
        ? {
            parent: notice.parentElement,
            before: notice.previousSibling,
            after: notice.nextSibling,
          }
        : null;
    this.setState({ error: null });
  };

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div ref={this.noticeRef} className="article-boundary" role="alert">
        <TriangleAlertIcon size={18} aria-hidden="true" className="article-boundary__icon" />
        <p>
          <strong>Could not show {this.props.what}.</strong>
          <span>The rest of the page still works.</span>
        </p>
        <button tabIndex={0} type="button" onClick={this.retry}>
          <RotateCcwIcon size={14} aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }
}
