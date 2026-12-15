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
import {
  modeNodeIds,
  standaloneNodeIds,
  type EdgeOpts,
  type LayoutDir,
  type LayoutVisualizeOptions,
} from '../layout/layout';
import { organizeCurrentCanvasFrameAsync } from '../frame';
import type { Saved } from './useCanvasLayoutPersistence';

export type UseCanvasOrganizeOptions = {
  nodesRef: MutableRefObject<PanelFlowNode[]>;
  /** The board's edges now, read when tidy runs (the ones a user drew survive it). */
  edges: Edge[];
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
  layoutOpts: () => LayoutVisualizeOptions;
  fitCanvas: (duration?: number) => void;
};

/**
 * Auto-layout ("tidy"), which is the one canvas operation that leaves the main
 * thread. ELK/dagre can outlive the graph they were asked about, so every request
 * carries a generation token and a resolved run applies only if it is still the
 * newest — and switching canvases or unmounting invalidates whatever is in flight.
 */
export function useCanvasOrganize({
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
}: UseCanvasOrganizeOptions): { reset: () => void } {
  /** Bumped per async layout request; a resolved run only applies if it still matches. */
  const organizeGenerationRef = useRef(0);
  // Read at tidy time: depending on `edges` gave `reset` a new identity per edge change.
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  useEffect(() => {
    return () => {
      organizeGenerationRef.current += 1;
    };
  }, [key]);

  const reset = useCallback(() => {
    const present = nodesRef.current;
    // `removedRef` is keyed by panel *kind*, but multi-instance panels carry a
    // minted instance id (`${kind}-${n}-${stamp}`). Comparing kinds against
    // instance ids recorded every such panel as removed even while it was on the
    // canvas, and the persisted set then hid it on the next open.
    const presentKinds = new Set(
      present.map((n) => (n.data as { kind?: string } | undefined)?.kind ?? n.id),
    );
    const nodeIds = standalone ? standaloneNodeIds() : modeNodeIds(plugin, mode);
    removedRef.current[key] = new Set(nodeIds.filter((id) => !presentKinds.has(id)));
    removedEdgesRef.current[key] = new Set();
    delete layoutRef.current[key];
    const layoutInput = { layoutOpts: layoutOpts(), dir, edgeOpts };
    const generation = (organizeGenerationRef.current += 1);
    organizeCurrentCanvasFrameAsync(plugin, mode, present, layoutInput, edgesRef.current)
      .then((tidy) => {
        if (organizeGenerationRef.current !== generation) return;
        // Laid out from the board as it was when tidy started. Replacing the
        // board with it dropped what landed while ELK ran: a peer's new panel
        // (then deleted for the whole room) or an edge just drawn. Lay the
        // result over the board as it is now instead.
        const laid = new Map(tidy.nodes.map((node) => [node.id, node]));
        const asked = new Map(present.map((node) => [node.id, node.data]));
        setNodes((current) =>
          current.map((node) => {
            const next = laid.get(node.id);
            if (!next) return node;
            // Data edited meanwhile wins over the copy the layout was given.
            return asked.get(node.id) === node.data ? next : { ...next, data: node.data };
          }),
        );
        const tidyEdgeIds = new Set(tidy.edges.map((edge) => edge.id));
        setEdges((current) => {
          const onBoard = new Set(nodesRef.current.map((node) => node.id));
          const joins = (edge: Edge) => onBoard.has(edge.source) && onBoard.has(edge.target);
          const drawn = current.filter((edge) => !tidyEdgeIds.has(edge.id) && joins(edge));
          return [...tidy.edges.filter(joins), ...drawn];
        });
        requestAnimationFrame(() => {
          if (organizeGenerationRef.current === generation) fitCanvas();
        });
      })
      .catch((error: unknown) => {
        if (import.meta.env.DEV) console.warn('[canvas] tidy layout failed', error);
      });
  }, [
    plugin,
    mode,
    key,
    edgeOpts,
    dir,
    nodesRef,
    setNodes,
    setEdges,
    fitCanvas,
    layoutOpts,
    standalone,
    layoutRef,
    removedRef,
    removedEdgesRef,
  ]);

  const prevDirRef = useRef(dir);
  useEffect(() => {
    if (prevDirRef.current === dir) return;
    prevDirRef.current = dir;
    reset();
  }, [dir, reset]);

  return { reset };
}
