import { createElement, type ReactNode } from 'react';
import { ErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';

interface Props {
  /** Host node id — a change resets the boundary so a recovered panel re-mounts. */
  resetKey: string;
  children?: ReactNode;
}

/**
 * Isolates a single panel body. A throw in any one of the ~27 dispatched bodies
 * (viz / quiz / code / typing / composite) renders a local fallback instead of
 * blanking or crashing the whole ReactFlow canvas.
 */
export function PanelBodyErrorBoundary({ resetKey, children }: Props): ReactNode {
  return createElement(ErrorBoundary, {
    resetKeys: [resetKey],
    onError: (error, info) => {
      // Log unconditionally: gating on DEV meant a panel that died in production
      // left no trace anywhere — the fallback is silent by design.
      console.error('Panel body crashed:', error, info.componentStack);
      // React swallows the throw, so no window handler and no vendor SDK global
      // integration ever sees it — this is the only chance to report it.
      reportCrash(error, {
        where: 'panel-body',
        tags: { panel: resetKey },
        extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
      });
      reloadOnceForStaleChunk(error);
    },
    fallback: createElement(
      'div',
      {
        className: 'grid h-full w-full place-items-center bg-bg p-4 text-center text-sm text-ink3',
        role: 'alert',
      },
      'This panel hit an error. Reopen it to retry.',
    ),
    children,
  });
}
