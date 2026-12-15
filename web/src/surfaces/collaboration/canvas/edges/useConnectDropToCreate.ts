import { useCallback, useEffect, useRef } from 'react';
import type { Connection, Edge, FinalConnectionState, Node } from '@xyflow/react';
import { isRemoteCanvasGraph } from '@/surfaces/collaboration/collab/sync/remoteCanvasGraph';

/**
 * The add menu places its pick at the drop point (grid snap may nudge it); a
 * panel further away is someone else's, not the pick.
 */
const MAX_PICK_DISTANCE = 96;
/** After the add menu closes, a pick this late still counts (async adds). */
const CLOSE_GRACE_MS = 300;

interface PendingWire {
  fromId: string;
  fromHandle: string | null;
  fromType: 'source' | 'target';
  flow: { x: number; y: number };
  /** Panels that existed when the wire was dropped (plus ones ruled out since). */
  known: ReadonlySet<string>;
}

export interface UseConnectDropToCreateOptions {
  enabled: boolean;
  nodes: readonly Node[];
  edges: readonly Edge[];
  /** Whether the gesture that just ended was an edge reconnect (React Flow reports both). */
  isReconnecting: () => boolean;
  screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
  openCommandMenu: (target: { x: number; y: number }) => void;
  /** Whether the add menu is open. */
  menuOpen: boolean;
  onConnect: (connection: Connection) => void;
}

/**
 * Whether the drop landed on bare canvas. Hit-tested at the point: a touch
 * event's target is where the touch started (the port), not where it ended.
 */
function droppedOnPane(event: MouseEvent | TouchEvent, point: { x: number; y: number }): boolean {
  const hit =
    typeof document.elementFromPoint === 'function'
      ? document.elementFromPoint(point.x, point.y)
      : null;
  const target = hit ?? (event.target as Element | null);
  return !!target?.classList?.contains('react-flow__pane');
}

function clientPoint(event: MouseEvent | TouchEvent): { x: number; y: number } | null {
  if ('changedTouches' in event) {
    const t = event.changedTouches[0];
    return t ? { x: t.clientX, y: t.clientY } : null;
  }
  return { x: event.clientX, y: event.clientY };
}

/**
 * React Flow's "add node on edge drop": a wire released over empty canvas opens
 * the add menu right there, and the panel picked from it is wired to the port
 * the drag started from. Nothing is created until the user picks; closing the
 * menu drops the pending wire.
 */
export function useConnectDropToCreate({
  enabled,
  nodes,
  edges,
  isReconnecting,
  screenToFlowPosition,
  openCommandMenu,
  menuOpen,
  onConnect,
}: UseConnectDropToCreateOptions) {
  const pending = useRef<PendingWire | null>(null);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (!enabled || isReconnecting()) return;
      if (state.isValid || state.toHandle || !state.fromNode || !state.fromHandle) return;
      const point = clientPoint(event);
      if (!point || !droppedOnPane(event, point)) return;
      pending.current = {
        fromId: state.fromNode.id,
        fromHandle: state.fromHandle.id ?? null,
        fromType: state.fromHandle.type,
        flow: screenToFlowPosition(point),
        known: new Set(nodesRef.current.map((n) => n.id)),
      };
      openCommandMenu(point);
      // The menu may refuse to open (presenting, locked): forget the wire then.
      const wire = pending.current;
      setTimeout(() => {
        if (pending.current === wire && !menuOpenRef.current) pending.current = null;
      }, CLOSE_GRACE_MS);
    },
    [enabled, isReconnecting, screenToFlowPosition, openCommandMenu],
  );

  useEffect(() => {
    const wire = pending.current;
    if (!wire) return;
    // The panel the wire started from is gone (removed, or by a peer).
    if (!nodes.some((n) => n.id === wire.fromId)) {
      pending.current = null;
      return;
    }
    const added = nodes.filter((n) => !wire.known.has(n.id));
    if (!added.length) return;
    // A peer's panels arriving while the menu is open are never the pick.
    if (isRemoteCanvasGraph(nodes)) {
      wire.known = new Set([...wire.known, ...added.map((n) => n.id)]);
      return;
    }
    // Several at once (Fill canvas, a template): no single pick to wire.
    if (added.length > 1 || !enabledRef.current) {
      pending.current = null;
      return;
    }
    const picked = added[0]!;
    if (
      Math.hypot(picked.position.x - wire.flow.x, picked.position.y - wire.flow.y) >
      MAX_PICK_DISTANCE
    ) {
      // Someone else's panel (auto-restore); keep waiting for the pick.
      wire.known = new Set([...wire.known, picked.id]);
      return;
    }
    pending.current = null;
    const connection: Connection =
      wire.fromType === 'source'
        ? {
            source: wire.fromId,
            sourceHandle: wire.fromHandle,
            target: picked.id,
            targetHandle: null,
          }
        : {
            source: picked.id,
            sourceHandle: null,
            target: wire.fromId,
            targetHandle: wire.fromHandle,
          };
    // The panel's own insertion may already have wired the pair.
    const wired = edgesRef.current.some(
      (e) => e.source === connection.source && e.target === connection.target,
    );
    if (!wired && connection.source !== connection.target) onConnect(connection);
  }, [nodes, onConnect]);

  useEffect(() => {
    if (menuOpen || !pending.current) return;
    const timer = setTimeout(() => {
      pending.current = null;
    }, CLOSE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [menuOpen]);

  return { onConnectEnd };
}
