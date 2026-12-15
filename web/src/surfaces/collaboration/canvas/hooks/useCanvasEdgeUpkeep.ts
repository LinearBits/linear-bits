import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type { CanvasMode, ProblemPlugin } from '@/core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { saveCanvasPrefs } from '@/store/canvas-layout';
import {
  buildEdges,
  edgeConnectionLabel,
  styleEdges,
  type BgVariant,
  type EdgeOpts,
} from '../layout/layout';

export type UseCanvasEdgeUpkeepOptions = {
  nodes: PanelFlowNode[];
  edges: Edge[];
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  key: string;
  mode: CanvasMode;
  plugin: ProblemPlugin<any, any>;
  edgeOpts: EdgeOpts;
  bg: BgVariant;
  builtKeyRef: MutableRefObject<string>;
  removedEdgesRef: MutableRefObject<Record<string, Set<string>>>;
  collab: { isCollaborating: boolean };
  persist: () => void;
};

/**
 * Keeps the edge set honest: connection labels, the current stroke style, the
 * visualize-mode edges a plugin still claims, and which shell edges the user has
 * deleted. All four read or write the same `edges` array, so they stay together.
 */
export function useCanvasEdgeUpkeep({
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
}: UseCanvasEdgeUpkeepOptions): void {
  const edgeMounted = useRef(false);

  useEffect(() => {
    if (nodes.some((n) => n.dragging)) return;
    if (!edges.some((e) => !(e.data as { label?: string })?.label)) return;
    setEdges((eds) => {
      let changed = false;
      const enriched = eds.map((e) => {
        if ((e.data as { label?: string })?.label) return e;
        changed = true;
        return { ...e, data: { ...e.data, label: edgeConnectionLabel(e, nodes) } };
      });
      if (!changed) return eds;
      return styleEdges(enriched, edgeOpts, nodes);
    });
  }, [nodes, edges, edgeOpts, setEdges]);

  useEffect(() => {
    if (builtKeyRef.current !== key || mode !== 'visualize') return;
    if (collab.isCollaborating) return;
    const shellIds = new Set(buildEdges(plugin, mode).map((e) => e.id));
    const present = new Set(edges.filter((e) => shellIds.has(e.id)).map((e) => e.id));
    const removed = new Set<string>();
    for (const id of shellIds) {
      if (!present.has(id)) removed.add(id);
    }
    const cur = removedEdgesRef.current[key] ?? new Set<string>();
    const same = removed.size === cur.size && [...removed].every((id) => cur.has(id));
    if (same) return;
    removedEdgesRef.current[key] = removed;
    persist();
  }, [edges, plugin, mode, key, persist, collab.isCollaborating, builtKeyRef, removedEdgesRef]);

  useEffect(() => {
    saveCanvasPrefs({ edgeOpts, bg });
  }, [edgeOpts, bg]);

  // Skipped on mount: the freshly built edges already carry the current style,
  // and restyling them would discard the built-in per-edge overrides.
  useEffect(() => {
    if (!edgeMounted.current) {
      edgeMounted.current = true;
      return;
    }
    setEdges((eds) => styleEdges(eds, edgeOpts));
  }, [edgeOpts, setEdges]);
}
