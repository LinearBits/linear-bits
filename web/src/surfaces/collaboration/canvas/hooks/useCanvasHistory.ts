import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import {
  canvasHistoryActions,
  useCanvasHistoryStore,
  type CanvasHistorySnapshot,
} from '@/store/canvas';
import { isRemoteCanvasGraph } from '@/surfaces/collaboration/collab/sync/remoteCanvasGraph';
import { edgeAppearanceSignature } from '@/lib/canvas/edgeAppearance';
import { styleSig, type PanelNodeStyle } from '../nodes/panelStyle';

/**
 * Node `data` keys that carry panel content or run state rather than layout. They
 * are not part of the history signature, so a snapshot holds whatever they were
 * when the last layout step was recorded; undo/redo keeps the live values so
 * reverting a move cannot roll back drawing, typing or effect edits made since.
 */
const LIVE_DATA_KEYS = ['subDoc', 'effectData', 'runState', 'title', 'locked'] as const;

function withLiveContent(snapNodes: readonly PanelFlowNode[], live: readonly PanelFlowNode[]) {
  const liveById = new Map(live.map((n) => [n.id, n]));
  return snapNodes.map((n) => {
    const current = liveById.get(n.id);
    const data: Record<string, unknown> = { ...n.data };
    if (current) {
      for (const key of LIVE_DATA_KEYS) {
        if (key in current.data) data[key] = current.data[key];
        else delete data[key];
      }
    }
    return { ...n, position: { ...n.position }, data: data as PanelFlowNode['data'] };
  });
}

/**
 * Undo/redo of canvas edits (#82), backed by the zustand history slice in store/canvas.
 * Restores layout (geometry, collapse, accent, style, edges); panel content stays live.
 */
export function useCanvasHistory({
  nodes,
  edges,
  historyKey,
  builtKeyRef,
  setNodes,
  setEdges,
}: {
  nodes: PanelFlowNode[];
  edges: Edge[];
  historyKey: string;
  builtKeyRef: MutableRefObject<string>;
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
}) {
  const applyingRef = useRef(false);
  const gestureRef = useRef(false);
  // Undo/redo blank the stack's last signature, so the next nodes update that
  // leaves layout alone (selecting a panel) recorded the restored layout again
  // and cut off the redo branch. Remember what was restored instead.
  const restoredRef = useRef<{ key: string; sig: string } | null>(null);
  /** A peer's change landed since the last snapshot (see `isRemoteCanvasGraph`). */
  const remoteRef = useRef(false);
  const [, bumpHist] = useState(0);
  // Read at call time so undo/redo/resetHistory keep one identity across drag frames.
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const {
    record,
    undo: undoStore,
    redo: redoStore,
    reset: resetStore,
    retire: retireStore,
  } = canvasHistoryActions;

  useEffect(() => () => retireStore(historyKey), [historyKey, retireStore]);

  const historyRef = useRef<CanvasHistorySnapshot[]>([]);
  const histIdxRef = useRef(-1);

  const syncRefs = useCallback(() => {
    const stack = useCanvasHistoryStore.getState().stacks[historyKey];
    historyRef.current = stack?.history ?? [];
    histIdxRef.current = stack?.index ?? -1;
  }, [historyKey]);

  const sigOf = useCallback((ns: PanelFlowNode[], es: Edge[]) => {
    // Length + id/geometry/style fields — avoid JSON.stringify of the full graph.
    let sig = `${ns.length}:${es.length}`;
    for (const n of ns) {
      sig += `|${n.id}:${Math.round(n.position.x)},${Math.round(n.position.y)},${n.width ?? ''},${n.height ?? ''},${n.parentId ?? ''},${n.data.collapsed ? 1 : 0},${n.data.accent ?? ''},${styleSig(n.data.style as PanelNodeStyle | undefined)}`;
    }
    // Ports and the edge toolbar's styling (route, colour, arrows, label…) are
    // undoable edits too: without them a recolour recorded no step, and the next
    // undo restored an older snapshot over it.
    for (const e of es) {
      sig += `|${e.id}:${e.source}>${e.target}:${e.sourceHandle ?? ''}>${e.targetHandle ?? ''}:${edgeAppearanceSignature(e)}`;
    }
    return sig;
  }, []);

  useEffect(() => {
    if (builtKeyRef.current !== historyKey) return;
    if (isRemoteCanvasGraph(nodes) || isRemoteCanvasGraph(edges)) remoteRef.current = true;
    if (nodes.some((n) => n.dragging || n.resizing)) {
      gestureRef.current = true;
      return;
    }
    if (applyingRef.current) {
      applyingRef.current = false;
      gestureRef.current = false;
      if (!remoteRef.current) {
        restoredRef.current = { key: historyKey, sig: sigOf(nodes, edges) };
        return;
      }
    }
    const snapshot = () => {
      const sig = sigOf(nodes, edges);
      const remote = remoteRef.current;
      remoteRef.current = false;
      // A peer's change is not this user's to undo: a snapshot from before it,
      // restored and synced, deleted their panels and undid their moves for
      // everyone. History starts again from the board as it now is.
      if (remote) {
        restoredRef.current = null;
        resetStore(historyKey);
        record(historyKey, sig, nodes, edges);
        syncRefs();
        bumpHist((v) => v + 1);
        return;
      }
      const restored = restoredRef.current;
      if (restored?.key === historyKey && restored.sig === sig) return;
      restoredRef.current = null;
      if (!record(historyKey, sig, nodes, edges)) return;
      syncRefs();
      bumpHist((v) => v + 1);
    };
    if (gestureRef.current) {
      gestureRef.current = false;
      snapshot();
      return;
    }
    const handle = window.setTimeout(snapshot, 50);
    return () => window.clearTimeout(handle);
  }, [nodes, edges, historyKey, builtKeyRef, record, resetStore, sigOf, syncRefs]);

  const flushPendingRemote = useCallback(() => {
    if (!remoteRef.current) return false;
    remoteRef.current = false;
    restoredRef.current = null;
    const liveNodes = nodesRef.current;
    const liveEdges = edgesRef.current;
    resetStore(historyKey);
    record(historyKey, sigOf(liveNodes, liveEdges), liveNodes, liveEdges);
    syncRefs();
    bumpHist((v) => v + 1);
    return true;
  }, [historyKey, record, resetStore, sigOf, syncRefs]);

  const restore = useCallback(
    (snap: CanvasHistorySnapshot | null) => {
      if (!snap) return;
      applyingRef.current = true;
      setNodes((live) => withLiveContent(snap.nodes, live));
      setEdges(snap.edges.map((e) => ({ ...e })));
      syncRefs();
      bumpHist((v) => v + 1);
    },
    [setNodes, setEdges, syncRefs],
  );

  const undo = useCallback(() => {
    if (flushPendingRemote()) return;
    restore(undoStore(historyKey));
  }, [flushPendingRemote, historyKey, undoStore, restore]);

  const redo = useCallback(() => {
    if (flushPendingRemote()) return;
    restore(redoStore(historyKey));
  }, [flushPendingRemote, historyKey, redoStore, restore]);

  const resetHistory = useCallback(() => {
    resetStore(historyKey, sigOf(nodesRef.current, edgesRef.current));
    historyRef.current = [];
    histIdxRef.current = -1;
  }, [historyKey, resetStore, sigOf]);

  useEffect(() => {
    syncRefs();
  }, [syncRefs, historyKey]);

  // Reactive, not just refs. The HUD effect that paints the Undo/Redo buttons
  // reads `histIdxRef.current`, and refs cannot appear in a dependency array —
  // so `bumpHist` re-rendered without re-running the effect, and Redo stayed
  // greyed out after an undo until some unrelated dependency happened to change.
  const canUndo = histIdxRef.current > 0;
  const canRedo = histIdxRef.current < historyRef.current.length - 1;

  return { historyRef, histIdxRef, canUndo, canRedo, undo, redo, resetHistory };
}
