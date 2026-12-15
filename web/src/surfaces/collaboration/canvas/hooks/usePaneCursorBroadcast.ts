import { useCallback, useEffect, useRef, type PointerEvent } from 'react';
import type { XYPosition } from '@xyflow/react';
import { PRESENCE_MS } from '@/surfaces/collaboration/collab/protocol/collabProtocol';

interface PaneCursorBroadcastOptions {
  isCollaborating: boolean;
  broadcastCursor: (x: number, y: number) => void;
  screenToFlowPosition: (point: XYPosition) => XYPosition;
}

/**
 * Pane pointermove handler that shares the local cursor with peers.
 *
 * The cursor goes out at most once per PRESENCE_MS, while pointermove fires
 * several times inside each window and every screen-to-flow projection reads the
 * pane's bounding rect. So the window is checked first, and only a sample that
 * will be sent is projected. A move inside the window is held: the next move
 * after the window sends the newest position, and if the pointer rests first,
 * the held one goes out a window after the last move, so peers see where the
 * cursor stopped.
 */
export function usePaneCursorBroadcast({
  isCollaborating,
  broadcastCursor,
  screenToFlowPosition,
}: PaneCursorBroadcastOptions) {
  const lastSentAt = useRef(0);
  const held = useRef<XYPosition | null>(null);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dropHeld = useCallback(() => {
    if (restTimer.current !== null) clearTimeout(restTimer.current);
    restTimer.current = null;
    held.current = null;
  }, []);

  // Leaving the session or unmounting discards a held position instead of sending it late.
  useEffect(() => dropHeld, [isCollaborating, dropHeld]);

  const send = useCallback(
    (client: XYPosition) => {
      const point = screenToFlowPosition(client);
      broadcastCursor(point.x, point.y);
      // Stamped after the send. The broadcaster throttles on its own Date.now()
      // read; stamping first could open this gate a millisecond ahead of that one,
      // and the sample let through would be projected only to be dropped.
      lastSentAt.current = Date.now();
    },
    [broadcastCursor, screenToFlowPosition],
  );

  const sendHeld = useCallback(() => {
    restTimer.current = null;
    const client = held.current;
    held.current = null;
    if (client) send(client);
  }, [send]);

  return useCallback(
    (event: PointerEvent) => {
      if (!isCollaborating) return;
      const client = { x: event.clientX, y: event.clientY };
      if (Date.now() - lastSentAt.current >= PRESENCE_MS) {
        dropHeld();
        send(client);
        return;
      }
      held.current = client;
      // Restarted by every held move, so it only fires once the pointer rests. The
      // extra millisecond keeps Date.now() flooring from firing inside the window.
      if (restTimer.current !== null) clearTimeout(restTimer.current);
      restTimer.current = setTimeout(sendHeld, PRESENCE_MS + 1);
    },
    [isCollaborating, dropHeld, send, sendHeld],
  );
}
