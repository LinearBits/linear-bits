import { memo, useEffect, useRef } from 'react';
import { useConnection, type ConnectionState } from '@xyflow/react';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { PeerWire } from '@/surfaces/collaboration/collab/protocol/collabProtocol';

/** This screen's in-progress wire, rounded to whole flow units (null when idle). */
function selectWire(c: ConnectionState): PeerWire | null {
  if (!c.inProgress) return null;
  return {
    fx: Math.round(c.from.x),
    fy: Math.round(c.from.y),
    tx: Math.round(c.to.x),
    ty: Math.round(c.to.y),
    valid: c.isValid,
  };
}

const WireBroadcaster = memo(function WireBroadcaster({
  broadcast,
}: {
  broadcast: (wire: PeerWire | null) => void;
}) {
  // `useConnection` compares the slice shallowly, so a still pointer sends nothing.
  const wire = useConnection(selectWire);
  const sent = useRef(false);
  const broadcastRef = useRef(broadcast);
  broadcastRef.current = broadcast;
  useEffect(() => {
    if (wire) {
      sent.current = true;
      broadcastRef.current(wire);
    } else if (sent.current) {
      sent.current = false;
      broadcastRef.current(null);
    }
  }, [wire]);
  // Leaving mid-drag (session ended, stage unmounted) clears it for everyone.
  useEffect(
    () => () => {
      if (sent.current) broadcastRef.current(null);
    },
    [],
  );
  return null;
});

/**
 * Streams the wire this user is dragging between panels to collaborators, who
 * see it live in this user's colour (CanvasCollabOverlays). Renders nothing
 * and subscribes to nothing outside a live session.
 */
export function ConnectionPresenceBridge() {
  const collab = useCanvasCollabOptional();
  const broadcast = collab?.isCollaborating ? collab.broadcastConnecting : undefined;
  return broadcast ? <WireBroadcaster broadcast={broadcast} /> : null;
}
