import { useMemo } from 'react';
import { NativeWhiteboardSurfaceSlot } from '@/components/shared/surfaceSlots';
import { cn } from '@/lib/utils/cn';
import { Skeleton } from '@linearbits/design/ui/Skeleton';
import { useWorkspaceNavigation } from '@/store/workspace';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useSubDocSync } from '@/surfaces/collaboration/collab/sync/useSubDocSync';

export function WhiteboardPanelBody() {
  const sync = useSubDocSync('whiteboard');
  const payload = sync.payload as WhiteboardPayload;
  const collab = useCanvasCollabOptional();
  const { canvasVariant, problemFocused } = useWorkspaceNavigation();
  const interviewConsole = canvasVariant === 'interview' && !problemFocused;
  const applyRemoteViewport =
    !!collab && !collab.isHost && collab.session.interviewRuntime?.hostFollow === true;

  const collaborators = useMemo(() => {
    const map = new Map<
      string,
      { username?: string; pointer?: { x: number; y: number; tool: 'pointer' } }
    >();
    for (const c of sync.remoteCursors) {
      map.set(c.peerId, {
        username: c.name,
        pointer: { x: c.x, y: c.y, tool: 'pointer' },
      });
    }
    return map;
  }, [sync.remoteCursors]);

  return (
    <div className="viz-whiteboard-panel relative flex min-h-0 flex-1 flex-col">
      {/* Interview header already shows SHARED — skip floating Live to free RHS tools. */}
      {sync.isLive && !interviewConsole && (
        <span
          className={cn(
            'viz-whiteboard-live pointer-events-none absolute left-2 top-2 z-10',
            'rounded-full border border-good/35 bg-good/10 px-[5.5px] py-[3px]',
            'text-[length:var(--fs-2xs)] font-medium uppercase tracking-[0.07em] text-good',
          )}
        >
          Live
        </span>
      )}
      <ErrorBoundary
        label="whiteboard"
        fallback={<Skeleton className="min-h-0 flex-1 rounded-[var(--radius)]" />}
      >
        <NativeWhiteboardSurfaceSlot
          dark={sync.dark}
          readOnly={sync.readOnly}
          isCollaborating={sync.isLive}
          flushOnUnmount
          initialData={payload}
          remoteRev={sync.rev}
          applyRemoteViewport={applyRemoteViewport}
          collaborators={collaborators}
          onChange={(next) => sync.setPayload(next)}
          {...(sync.onPointerUpdate !== undefined ? { onPointerUpdate: sync.onPointerUpdate } : {})}
        />
      </ErrorBoundary>
    </div>
  );
}
