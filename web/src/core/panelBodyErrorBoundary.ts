import { Component, createElement, type ErrorInfo, type ReactNode } from 'react';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';

interface Props {
  /** Host node id — a change resets the boundary so a recovered panel re-mounts. */
  resetKey: string;
  children?: ReactNode;
}
interface State {
  failed: boolean;
}

/**
 * Isolates a single panel body. A throw in any one of the ~27 dispatched bodies
 * (viz / quiz / code / typing / composite) renders a local fallback instead of
 * blanking or crashing the whole ReactFlow canvas.
 */
export class PanelBodyErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Log unconditionally: gating on DEV meant a panel that died in production
    // left no trace anywhere — the fallback is silent by design.
    console.error('Panel body crashed:', error, info.componentStack);
    // React swallows the throw, so no window handler and no vendor SDK global
    // integration ever sees it — this is the only chance to report it.
    reportCrash(error, {
      where: 'panel-body',
      tags: { panel: this.props.resetKey },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
    reloadOnceForStaleChunk(error);
  }

  override componentDidUpdate(prev: Props): void {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return createElement(
        'div',
        {
          className:
            'grid h-full w-full place-items-center bg-bg p-4 text-center text-sm text-ink3',
          role: 'alert',
        },
        'This panel hit an error. Reopen it to retry.',
      );
    }
    return this.props.children;
  }
}
