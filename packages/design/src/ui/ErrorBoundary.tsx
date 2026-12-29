import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface ErrorBoundaryFallbackProps {
  readonly error: Error;
  readonly reset: () => void;
}

export type ErrorBoundaryFallback =
  | ReactNode
  | ((props: ErrorBoundaryFallbackProps) => ReactNode);

export interface ErrorBoundaryProps {
  readonly children: ReactNode;
  /** Rendered when a descendant throws. A function receives `{ error, reset }`. */
  readonly fallback: ErrorBoundaryFallback;
  /**
   * When any element changes (by `Object.is`) while an error is shown, the
   * boundary clears its error and tries rendering `children` again.
   */
  readonly resetKeys?: readonly unknown[] | undefined;
  /** Invoked inside `componentDidCatch` so hosts can report crashes uniformly. */
  readonly onError?: ((error: Error, info: ErrorInfo) => void) | undefined;
  /** Invoked when the fallback triggers `reset()` or `resetKeys` clear an error. */
  readonly onReset?: ((error: Error) => void) | undefined;
}

interface ErrorBoundaryState {
  readonly error: Error | null;
}

function keysChanged(
  prev: readonly unknown[] | undefined,
  next: readonly unknown[] | undefined,
): boolean {
  if (prev === next) return false;
  if (!prev || !next || prev.length !== next.length) return true;
  return prev.some((value, index) => !Object.is(value, next[index]));
}

/**
 * Shared React error boundary primitive for surfaces, panels, and widgets.
 * Hosts supply `onError` (e.g. wired to `reportCrash`) and their surface-local
 * `fallback` so every boundary gets consistent error coercion, `resetKeys`
 * recovery, and error reporting without reimplementing a React class component.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.error !== null && keysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      const previousError = this.state.error;
      this.setState({ error: null });
      this.props.onReset?.(previousError);
    }
  }

  private readonly reset = (): void => {
    const previousError = this.state.error;
    this.setState({ error: null });
    if (previousError) this.props.onReset?.(previousError);
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    const { fallback } = this.props;
    return typeof fallback === 'function' ? fallback({ error, reset: this.reset }) : fallback;
  }
}
