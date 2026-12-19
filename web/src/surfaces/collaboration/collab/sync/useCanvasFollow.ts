import { useEffect, useRef } from 'react';
import { useBoard } from '@/surfaces/collaboration/board';
import { useCanvasCollab, useCanvasPresence } from '../CanvasCollabProvider';
import { safeCoord, safeZoom } from '../state/presenceSanitizers';

/**
 * Figma-style follow mode: while a peer is followed, mirror their viewport
 * (pan + zoom) onto the local canvas as they move. Call once inside the canvas,
 * from a small leaf ({@link CanvasFollowBridge}) — it re-renders on every
 * presence flush.
 *
 * Interview "follow me": when the host enables it, every guest auto-pins the
 * host as the followed peer (releasing only the auto-pin, not a manual follow).
 */
function useCanvasFollow(): void {
  const { players, isHost, session, isCollaborating, broadcastViewport } = useCanvasCollab();
  const { followId, setFollowId, peers } = useCanvasPresence();
  const { setViewport, getViewport } = useBoard();

  const hostFollow = session.interviewRuntime?.hostFollow === true;
  const hostId = players.find((p) => p.role === 'host')?.id ?? null;
  const autoPinned = useRef(false);
  const prevHostId = useRef<string | null>(hostId);

  // `isCollaborating` is a trigger too: a relay blip resets presence (and the
  // follow with it) while the host's id and "follow me" stay exactly as they
  // were, so without it the pin was never put back after the reconnect.
  useEffect(() => {
    if (isHost || !isCollaborating) return;
    if (hostFollow && hostId) {
      setFollowId(hostId);
      autoPinned.current = true;
    } else if (autoPinned.current) {
      // Release only the auto-pin — if the guest manually followed someone else
      // in the meantime, leave that selection intact. When the host left
      // (hostId null), clear the auto-pin unconditionally.
      const pinnedTo = hostId;
      autoPinned.current = false;
      setFollowId((cur) => (pinnedTo == null || cur === pinnedTo ? null : cur));
    }
  }, [hostFollow, hostId, isHost, isCollaborating, setFollowId]);

  // Manual follow of the host: unpin when the host peer disappears.
  useEffect(() => {
    const previous = prevHostId.current;
    prevHostId.current = hostId;
    if (previous && !hostId) {
      setFollowId((cur) => (cur === previous ? null : cur));
    }
  }, [hostId, setFollowId]);

  // The stage sends its viewport only as it pans, so someone who starts
  // following (a newcomer, a guest pinned by "follow me") waited for the next
  // pan before moving at all. A roster change or follow-me turning on sends
  // where this screen is now. Refs, not deps: this re-renders on every
  // presence flush, and a send per flush would bounce between peers.
  const rosterSize = players.length;
  const sendRef = useRef({ getViewport, broadcastViewport });
  sendRef.current = { getViewport, broadcastViewport };
  useEffect(() => {
    if (!isCollaborating) return;
    const { getViewport: current, broadcastViewport: send } = sendRef.current;
    const view = current();
    send({ x: view.x, y: view.y, zoom: view.zoom });
  }, [isCollaborating, rosterSize, hostFollow]);

  const vp = peers.find((p) => p.id === followId)?.viewport;
  const x = vp?.x;
  const y = vp?.y;
  const zoom = vp?.zoom;

  useEffect(() => {
    if (!followId || !safeCoord(x) || !safeCoord(y) || !safeZoom(zoom)) return;
    void setViewport({ x, y, zoom }, { duration: 120 });
  }, [followId, x, y, zoom, setViewport]);
}

/** Null-rendering host for {@link useCanvasFollow}, so presence flushes stay off the canvas body. */
export function CanvasFollowBridge(): null {
  useCanvasFollow();
  return null;
}
