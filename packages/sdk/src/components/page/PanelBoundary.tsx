import { Component, createRef, type ErrorInfo, type ReactNode } from 'react';
import { cn } from './base';
import { firstControl, focusLanding, focusLost, HEADING_CONTROL } from './focusRescue';
import { LoadFailed } from './HubParts';
import { PanelResetContext } from './panelReset';
import { usePageKitHost, type PanelCrashDetails } from './pagePrefs';
import { FOCUSABLE_SELECTOR } from './base';

export interface PanelBoundaryProps {
  readonly children: ReactNode;
  /** Names the panel in the fallback ("Could not show the pipeline.") and the crash report. */
  readonly what?: string | undefined;
  /** The boundary clears itself when any of these values changes (a record id, a tab). */
  readonly resetKeys?: readonly unknown[] | undefined;
  /** No frame: the fallback sits inside a section body or an inspector. */
  readonly bare?: boolean | undefined;
  /** A status instead of an alert: not announced on arrival. */
  readonly quiet?: boolean | undefined;
  /** Replaces the card's title ("Could not show the pipeline."), for another language. */
  readonly title?: string | undefined;
  /** Replaces "The rest of the page still works." */
  readonly hint?: string | undefined;
  /** Replaces "Try again". */
  readonly retryLabel?: string | undefined;
  /**
   * Classes for the failure's wrapper: a grid item's span, a gutter, centring
   * on a canvas page. A custom `fallback`'s wrapper is `display: contents`
   * unless this is given.
   */
  readonly fallbackClassName?: string | undefined;
  /** Draws the failure instead of the standard card; it keeps the focus handling. */
  readonly fallback?: ((retry: () => void, error: Error) => ReactNode) | undefined;
  /**
   * Also moves lost focus to "Try again" (a custom fallback's first button)
   * when the crash comes on the first render or after focus had already fallen
   * to the page: for a surface that fills the screen (a game, a canvas), where
   * the failure is all there is to act on. Focus held by a control elsewhere
   * is still never taken.
   */
  readonly focusOnCrash?: boolean | undefined;
}

interface PanelBoundaryState {
  readonly error: Error | null;
}

function changed(a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean {
  if (a === b) return false;
  if (!a || !b || a.length !== b.length) return true;
  return a.some((value, index) => !Object.is(value, b[index]));
}

const TABBABLE = FOCUSABLE_SELECTOR;

/** Where the failure stood, so a retry can look for focus inside the panel that replaced it. */
interface Spot {
  readonly parent: Element;
  readonly before: ChildNode | null;
  readonly after: ChildNode | null;
}

/** The first tabbable control among the nodes now between `before` and `after`. */
function firstTabbableAt({ parent, before, after }: Spot): HTMLElement | null {
  const start = before?.parentNode === parent ? before.nextSibling : parent.firstChild;
  const end = after?.parentNode === parent ? after : null;
  for (let node = start; node && node !== end; node = node.nextSibling) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.matches(TABBABLE)) return node;
    const inner = node.querySelector<HTMLElement>(TABBABLE);
    if (inner) return inner;
  }
  return null;
}

/**
 * Where focus lands after a retry: the panel's first control, else the
 * enclosing section's heading control, else the inspector's or panel's first
 * control, else the spot itself.
 */
function landingAfterRetry(spot: Spot): HTMLElement | null {
  const inside = firstTabbableAt(spot);
  if (inside) return inside;
  const region = spot.parent.closest('.erp-section,aside,[data-erp-panel]');
  if (region?.classList.contains('erp-section')) {
    const head = Array.from(region.children).find((child) =>
      child.classList.contains('erp-section__head'),
    );
    const control = head?.querySelector<HTMLElement>(HEADING_CONTROL);
    if (control) return control;
    const heading = head?.querySelector<HTMLElement>('h2,h3,h4');
    if (heading) {
      heading.tabIndex = -1;
      return heading;
    }
  } else if (region) {
    const control = firstControl(region);
    if (control) return control;
  }
  if (!(spot.parent instanceof HTMLElement)) return null;
  if (!spot.parent.hasAttribute('tabindex')) spot.parent.tabIndex = -1;
  return spot.parent;
}

/**
 * Keeps a render error inside one panel: the panel shows a contained failure
 * card with a retry while the rest of the page keeps working. The crash is
 * reported, and a stale deploy chunk reloads the page once. The failure clears
 * when a `resetKeys` value or the screen (`PanelResetContext`) changes. When
 * the crash took the focused control with it, focus moves to "Try again" (or a
 * custom fallback's first button), and back into the panel after a retry;
 * `focusOnCrash` also covers a crash on the first render or with focus already
 * lost.
 */
class PanelBoundaryImpl extends Component<
  PanelBoundaryProps & {
    readonly onCrash?: ((error: Error, details: PanelCrashDetails) => void) | undefined;
    readonly onRetry?: ((error: Error) => boolean) | undefined;
  },
  PanelBoundaryState
> {
  static override contextType = PanelResetContext;
  declare context: string | undefined;
  override state: PanelBoundaryState = { error: null };
  private readonly fallbackRef = createRef<HTMLDivElement>();
  private seenReset: string | undefined = undefined;
  private restoreSpot: Spot | null = null;

  static getDerivedStateFromError(error: Error): PanelBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onCrash?.(error, {
      what: this.props.what ?? 'unnamed',
      componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '',
    });
  }

  override componentDidMount() {
    this.seenReset = this.context;
    if (this.state.error !== null && this.props.focusOnCrash && focusLost()) this.focusFallback();
  }

  private focusFallback() {
    const box = this.fallbackRef.current;
    const target =
      box?.querySelector<HTMLElement>('button:not([disabled])') ??
      box?.querySelector<HTMLElement>(TABBABLE);
    target?.focus({ preventScroll: true });
  }

  override getSnapshotBeforeUpdate(): Element | null {
    const active = document.activeElement;
    return active && active !== document.body ? active : null;
  }

  override componentDidUpdate(
    previous: PanelBoundaryProps,
    previousState: PanelBoundaryState,
    focused: Element | null,
  ) {
    const screenChanged = !Object.is(this.seenReset, this.context);
    this.seenReset = this.context;
    const { error } = this.state;
    // Only an error from an earlier render clears: one caught in this very
    // update (a new key that crashes) stays, or it would throw and report twice.
    if (
      previousState.error !== null &&
      error !== null &&
      (screenChanged || changed(previous.resetKeys, this.props.resetKeys))
    ) {
      this.setState({ error: null });
      return;
    }
    if (
      previousState.error === null &&
      error !== null &&
      (this.props.focusOnCrash || (focused !== null && !focused.isConnected)) &&
      focusLost()
    ) {
      this.focusFallback();
    } else if (previousState.error !== null && error === null) {
      const spot = this.restoreSpot;
      this.restoreSpot = null;
      const landing = spot?.parent.isConnected && focusLost() ? landingAfterRetry(spot) : null;
      if (landing) focusLanding(landing);
    }
  }

  private readonly retry = () => {
    const { error } = this.state;
    if (error && this.props.onRetry?.(error)) return;
    const box = this.fallbackRef.current;
    this.restoreSpot =
      box?.parentElement && box.contains(document.activeElement)
        ? { parent: box.parentElement, before: box.previousSibling, after: box.nextSibling }
        : null;
    this.setState({ error: null });
  };

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const {
      fallback,
      what,
      bare = false,
      quiet = false,
      title,
      hint = 'The rest of the page still works.',
      retryLabel,
      fallbackClassName,
    } = this.props;
    if (fallback) {
      return (
        <div
          ref={this.fallbackRef}
          tabIndex={-1}
          className={cn('outline-none', fallbackClassName ?? 'contents')}
        >
          {fallback(this.retry, error)}
        </div>
      );
    }
    return (
      <div ref={this.fallbackRef} tabIndex={-1} className={cn('outline-none', fallbackClassName)}>
        <LoadFailed
          title={title ?? (what ? `Could not show ${what}.` : 'This panel could not be shown.')}
          hint={hint}
          onRetry={this.retry}
          retryLabel={retryLabel}
          bare={bare}
          quiet={quiet}
        />
      </div>
    );
  }
}

/**
 * Keeps a render error inside one panel (see `PanelBoundaryImpl`); the crash
 * goes to the host's `onPanelCrash`.
 */
export function PanelBoundary(props: PanelBoundaryProps) {
  const { onPanelCrash, onPanelRetry } = usePageKitHost();
  return <PanelBoundaryImpl {...props} onCrash={onPanelCrash} onRetry={onPanelRetry} />;
}
