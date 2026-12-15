import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type { CanvasMode, Frame, Player, ProblemPlugin } from '@/core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import {
  modeNodeIds,
  standaloneNodeIds,
  type BgVariant,
  type EdgeOpts,
  type LayoutDir,
  type LayoutVisualizeOptions,
} from '../layout/layout';
import { matchesSavedNodeLayout, snapNodeLayout } from '../nodes/nodeSnapshot';
import { useCanvasAutoRestore } from './useCanvasAutoRestore';
import { useCanvasEdgeUpkeep } from './useCanvasEdgeUpkeep';
import { useCanvasHistory } from './useCanvasHistory';
import { useCanvasOrganize } from './useCanvasOrganize';
import { useCanvasViewport } from './useCanvasViewport';
import type { Saved } from './useCanvasLayoutPersistence';

export type UseCanvasLifecycleOptions = {
  nodes: PanelFlowNode[];
  edges: Edge[];
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  key: string;
  pluginId: string;
  mode: CanvasMode;
  plugin: ProblemPlugin<any, any>;
  standalone: boolean;
  edgeOpts: EdgeOpts;
  bg: BgVariant;
  dir: LayoutDir;
  layoutRef: MutableRefObject<Record<string, Saved>>;
  removedRef: MutableRefObject<Record<string, Set<string>>>;
  removedEdgesRef: MutableRefObject<Record<string, Set<string>>>;
  viewportRef: MutableRefObject<Record<string, { x: number; y: number; zoom: number }>>;
  setViewport: (
    viewport: { x: number; y: number; zoom: number },
    options?: { duration?: number },
  ) => void;
  persist: () => void;
  buildFor: (m: CanvasMode, k: string) => { nodes: PanelFlowNode[]; edges: Edge[] };
  layoutOpts: () => LayoutVisualizeOptions;
  fitCanvas: (duration?: number) => void;
  fitCanvasSignal: number;
  wrapperRef: RefObject<HTMLDivElement | null>;
  collab: { isCollaborating: boolean; isHost?: boolean };
  displayFrames: Frame<any>[];
  player: Player;
  nodesInitialized: boolean;
  /** Lone problem workbench: ignore a saved zoom and stay pinned at 1:1. */
  pinViewport?: boolean;
};

type LayoutSnapshotOptions = {
  nodes: PanelFlowNode[];
  key: string;
  builtKeyRef: MutableRefObject<string>;
  isCollaborating: boolean;
  plugin: ProblemPlugin<any, any>;
  mode: CanvasMode;
  standalone: boolean;
  layoutRef: MutableRefObject<Record<string, Saved>>;
  removedRef: MutableRefObject<Record<string, Set<string>>>;
  removedEdgesRef: MutableRefObject<Record<string, Set<string>>>;
  persist: () => void;
};

type LayoutWrite = {
  key: string;
  nodeCount: number;
  removedSig: string;
  edgesSig: string;
  snap: Saved;
  plugin: ProblemPlugin<any, any>;
  mode: CanvasMode;
  standalone: boolean;
};

const setSig = (set: Set<string> | undefined) => (set ? [...set].sort().join(',') : '');

/**
 * Snapshot the built canvas's layout into the per-key refs and persist it.
 *
 * `nodes` changes far more often than the layout does — every solo keystroke in
 * a code/notes panel rewrites that node's sub-doc, and every selection click
 * replaces it — and each persist rebuilds and rewrites the whole multi-canvas
 * store synchronously. So the write is skipped when it would store exactly what
 * this effect stored last time AND nobody has replaced those entries since
 * (organize, auto-restore and presets delete or reassign them, and a later
 * persist from another writer would otherwise save the gap).
 */
export function useCanvasLayoutSnapshot({
  nodes,
  key,
  builtKeyRef,
  isCollaborating,
  plugin,
  mode,
  standalone,
  layoutRef,
  removedRef,
  removedEdgesRef,
  persist,
}: LayoutSnapshotOptions): void {
  const lastWriteRef = useRef<LayoutWrite | null>(null);
  useEffect(() => {
    if (builtKeyRef.current !== key) return;
    if (isCollaborating) return;
    // Mid-gesture geometry is persisted once, when the drag/resize settles.
    if (nodes.some((n) => n.dragging || n.resizing)) return;
    const last = lastWriteRef.current;
    const removedSig = setSig(removedRef.current[key]);
    const edgesSig = setSig(removedEdgesRef.current[key]);
    if (
      last?.key === key &&
      last.plugin === plugin &&
      last.mode === mode &&
      last.standalone === standalone &&
      last.nodeCount === nodes.length &&
      last.removedSig === removedSig &&
      last.edgesSig === edgesSig &&
      layoutRef.current[key] === last.snap &&
      nodes.every((n) => matchesSavedNodeLayout(n, last.snap[n.id]))
    ) {
      return;
    }
    const snap: Saved = {};
    nodes.forEach((n) => {
      snap[n.id] = snapNodeLayout(n);
    });
    const presentIds = new Set<string>();
    for (const n of nodes) {
      presentIds.add(n.id);
      if (n.data?.kind) presentIds.add(n.data.kind);
    }
    const nodeIds = standalone ? standaloneNodeIds() : modeNodeIds(plugin, mode);
    const removed = new Set(nodeIds.filter((id) => !presentIds.has(id)));
    const nextRemovedSig = setSig(removed);
    // onEdgesDelete only mutates removedEdgesRef and never persists; this
    // effect's next run still carries the deletion to storage.
    layoutRef.current[key] = snap;
    removedRef.current[key] = removed;
    lastWriteRef.current = {
      key,
      nodeCount: nodes.length,
      removedSig: nextRemovedSig,
      edgesSig,
      snap,
      plugin,
      mode,
      standalone,
    };
    persist();
  }, [
    nodes,
    key,
    builtKeyRef,
    plugin,
    mode,
    persist,
    isCollaborating,
    standalone,
    layoutRef,
    removedRef,
    removedEdgesRef,
  ]);
}

/**
 * CanvasStage's lifecycle, composed from one hook per concern: viewport and fit,
 * edge upkeep, async auto-layout, empty-canvas restore, and undo history. What
 * remains here is what genuinely spans them — the rebuild on plugin/mode/key
 * change, and the layout snapshot that every one of those concerns writes into.
 */
export function useCanvasLifecycle({
  nodes,
  edges,
  setNodes,
  setEdges,
  key,
  pluginId,
  mode,
  plugin,
  standalone,
  edgeOpts,
  bg,
  dir,
  layoutRef,
  removedRef,
  removedEdgesRef,
  viewportRef,
  setViewport,
  persist,
  buildFor,
  layoutOpts,
  fitCanvas,
  fitCanvasSignal,
  wrapperRef,
  collab,
  displayFrames,
  player,
  nodesInitialized,
  pinViewport = false,
}: UseCanvasLifecycleOptions) {
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const prevKeyRef = useRef(key);
  const prevModeRef = useRef<CanvasMode>(mode);
  const builtKeyRef = useRef(key);
  const mounted = useRef(false);

  const { persistViewport } = useCanvasViewport({
    key,
    nodesInitialized,
    pinViewport,
    viewportRef,
    setViewport,
    fitCanvas,
    fitCanvasSignal,
    wrapperRef,
    collab,
    persist,
  });

  useCanvasEdgeUpkeep({
    nodes,
    edges,
    setEdges,
    key,
    mode,
    plugin,
    edgeOpts,
    bg,
    builtKeyRef,
    removedEdgesRef,
    collab,
    persist,
  });

  useEffect(() => {
    if (player.index >= displayFrames.length && displayFrames.length > 0) {
      player.goTo(displayFrames.length - 1);
    }
  }, [displayFrames.length, player, player.index, player.goTo]);

  const { historyRef, histIdxRef, canUndo, canRedo, undo, redo, resetHistory } = useCanvasHistory({
    nodes,
    edges,
    historyKey: key,
    builtKeyRef,
    setNodes,
    setEdges,
  });

  const rebuildRef = useRef({
    buildFor,
    fitCanvas,
    isCollaborating: collab.isCollaborating,
    isHost: collab.isHost === true,
    layoutRef,
    plugin,
    removedRef,
    resetHistory,
    setEdges,
    setNodes,
    standalone,
  });
  rebuildRef.current = {
    buildFor,
    fitCanvas,
    isCollaborating: collab.isCollaborating,
    isHost: collab.isHost === true,
    layoutRef,
    plugin,
    removedRef,
    resetHistory,
    setEdges,
    setNodes,
    standalone,
  };

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const current = rebuildRef.current;
    // Only the host moves a room to another board: a guest's rebuilt board was
    // written over everyone's. Their switch is applied when they leave.
    if (current.isCollaborating && !current.isHost) return;
    // In a room the nodes are the room's, not this user's layout for the canvas
    // being left (useCanvasLayoutSnapshot skips them for the same reason).
    if (!current.isCollaborating) {
      const present = nodesRef.current;
      const presentIds = new Set<string>();
      for (const n of present) {
        presentIds.add(n.id);
        if (n.data?.kind) presentIds.add(n.data.kind);
      }
      const snap: Saved = {};
      present.forEach((n) => {
        snap[n.id] = snapNodeLayout(n);
      });
      current.layoutRef.current[prevKeyRef.current] = snap;
      const prevNodeIds = current.standalone
        ? standaloneNodeIds()
        : modeNodeIds(current.plugin, prevModeRef.current);
      current.removedRef.current[prevKeyRef.current] = new Set(
        prevNodeIds.filter((id) => !presentIds.has(id)),
      );
    }
    prevKeyRef.current = key;
    prevModeRef.current = mode;

    const built = current.buildFor(mode, key);
    builtKeyRef.current = key;
    current.resetHistory();
    current.setNodes(built.nodes);
    current.setEdges(built.edges);
    const id = requestAnimationFrame(() => current.fitCanvas());
    return () => cancelAnimationFrame(id);
    // `key` matters for the standalone canvas: switching the plain canvas into
    // the interview variant changes only the key (plugin/mode stay fixed) and
    // must rebuild so the interview board seeds.
  }, [pluginId, mode, key]);

  // A guest who switched canvases in a room gets that canvas once they leave.
  useEffect(() => {
    if (collab.isCollaborating || builtKeyRef.current === key) return;
    const current = rebuildRef.current;
    prevKeyRef.current = key;
    prevModeRef.current = mode;
    const built = current.buildFor(mode, key);
    builtKeyRef.current = key;
    current.resetHistory();
    current.setNodes(built.nodes);
    current.setEdges(built.edges);
    const id = requestAnimationFrame(() => current.fitCanvas());
    return () => cancelAnimationFrame(id);
  }, [collab.isCollaborating, key, mode]);

  useCanvasLayoutSnapshot({
    nodes,
    key,
    builtKeyRef,
    isCollaborating: collab.isCollaborating,
    plugin,
    mode,
    standalone,
    layoutRef,
    removedRef,
    removedEdgesRef,
    persist,
  });

  const { restoreProblemStarterPanels, suppressAutoRestoreForKey } = useCanvasAutoRestore({
    nodes,
    nodesRef,
    setNodes,
    setEdges,
    key,
    mode,
    plugin,
    standalone,
    edgeOpts,
    dir,
    layoutRef,
    removedRef,
    removedEdgesRef,
    builtKeyRef,
    layoutOpts,
    fitCanvas,
    resetHistory,
    persist,
    collab,
  });

  const { reset } = useCanvasOrganize({
    nodesRef,
    edges,
    setNodes,
    setEdges,
    key,
    mode,
    plugin,
    standalone,
    edgeOpts,
    dir,
    layoutRef,
    removedRef,
    removedEdgesRef,
    layoutOpts,
    fitCanvas,
  });

  return {
    nodesRef,
    builtKeyRef,
    historyRef,
    histIdxRef,
    canUndo,
    canRedo,
    undo,
    redo,
    resetHistory,
    restoreProblemStarterPanels,
    suppressAutoRestoreForKey,
    reset,
    persistViewport,
  };
}
