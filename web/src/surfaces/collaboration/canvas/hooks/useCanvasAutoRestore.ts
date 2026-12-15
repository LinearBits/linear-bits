import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type { CanvasMode, ProblemPlugin } from '@/core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { EdgeOpts, LayoutDir, LayoutVisualizeOptions } from '../layout/layout';
import { buildCanvasFrame } from '../frame';
import type { Saved } from './useCanvasLayoutPersistence';

export type UseCanvasAutoRestoreOptions = {
  nodes: PanelFlowNode[];
  nodesRef: MutableRefObject<PanelFlowNode[]>;
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  key: string;
  mode: CanvasMode;
  plugin: ProblemPlugin<any, any>;
  standalone: boolean;
  edgeOpts: EdgeOpts;
  dir: LayoutDir;
  layoutRef: MutableRefObject<Record<string, Saved>>;
  removedRef: MutableRefObject<Record<string, Set<string>>>;
  removedEdgesRef: MutableRefObject<Record<string, Set<string>>>;
  builtKeyRef: MutableRefObject<string>;
  layoutOpts: () => LayoutVisualizeOptions;
  fitCanvas: (duration?: number) => void;
  resetHistory: () => void;
  persist: () => void;
  collab: { isCollaborating: boolean };
};

/**
 * A problem canvas that comes up empty is almost always a stale saved layout
 * rather than a deliberately cleared board, so the starter panels are seeded
 * back. Once per canvas key: a user who then clears it on purpose keeps an empty
 * board, and `suppressAutoRestoreForKey` lets deliberate clears say so up front.
 */
export function useCanvasAutoRestore({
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
}: UseCanvasAutoRestoreOptions): {
  restoreProblemStarterPanels: () => void;
  suppressAutoRestoreForKey: () => void;
} {
  const autoRestoredProblemCanvasRef = useRef(new Set<string>());

  const restoreProblemStarterPanels = useCallback(() => {
    if (standalone || mode !== 'visualize') return;
    delete layoutRef.current[key];
    removedRef.current[key] = new Set();
    removedEdgesRef.current[key] = new Set();
    const built = buildCanvasFrame(plugin, mode, {
      seedProblemCanvas: true,
      layoutOpts: layoutOpts(),
      dir,
      edgeOpts,
    });
    if (built.nodes.length === 0) return;
    builtKeyRef.current = key;
    resetHistory();
    setNodes(built.nodes);
    setEdges(built.edges);
    persist();
    requestAnimationFrame(() => fitCanvas());
  }, [
    standalone,
    mode,
    key,
    plugin,
    layoutOpts,
    dir,
    edgeOpts,
    resetHistory,
    setNodes,
    setEdges,
    persist,
    fitCanvas,
    builtKeyRef,
    layoutRef,
    removedRef,
    removedEdgesRef,
  ]);

  const suppressAutoRestoreForKey = useCallback(() => {
    if (!standalone && mode === 'visualize') autoRestoredProblemCanvasRef.current.add(key);
  }, [standalone, mode, key]);

  useEffect(() => {
    if (standalone || mode !== 'visualize' || nodes.length > 0) return;
    if (autoRestoredProblemCanvasRef.current.has(key)) return;
    const id = window.setTimeout(() => {
      if (
        collab.isCollaborating ||
        nodesRef.current.length > 0 ||
        autoRestoredProblemCanvasRef.current.has(key)
      )
        return;
      autoRestoredProblemCanvasRef.current.add(key);
      restoreProblemStarterPanels();
    }, 60);
    return () => window.clearTimeout(id);
  }, [
    standalone,
    mode,
    key,
    nodes.length,
    nodesRef,
    collab.isCollaborating,
    restoreProblemStarterPanels,
  ]);

  return { restoreProblemStarterPanels, suppressAutoRestoreForKey };
}
