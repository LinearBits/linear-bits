import {
  useCallback,
  type DragEvent,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type { CanvasMode, ProblemPlugin } from '../../../../core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { createPanelByType } from '@/core/panelRegistry';
import { createEffectByType } from '../nodes/EffectNode';
import { EFFECT_DND_KEY } from '../effectDndKey';
import {
  edgesForKind,
  isMultiInstancePanel,
  nodeForKind,
  styleEdges,
  type EdgeOpts,
} from '../layout/layout';
import {
  readAnimationDrop,
  readArticleDrop,
  readBundleDrop,
  readProblemDrop,
  readSceneDrop,
} from '@/lib/dnd/problemDnD';
import { sizeOf } from '../tokens';

/** MIME type for dragging a removed panel back onto the canvas. */
export const DND_KEY = 'application/algomove';

/**
 * Node + edges to insert for an added kind — shared by the click path (addKind)
 * and the drop path so multi-instance panels behave identically in both.
 * Multi-instance kinds always spawn a fresh node (unique id); singleton kinds
 * dedupe against the current nodes and return null when already present.
 *
 * Singleton presence is by panel *kind* (and id), not id alone: interview seed
 * nodes historically used unique ids (`notes-1-…`), so an id-only check let the
 * Add menu stack a second notes/session/review on top of the seeded one.
 */
export function insertionForKind({
  plugin,
  mode,
  kind,
  position,
  nodes,
  edges,
  edgeOpts,
  /** Interview console: every channel is a singleton, even whiteboard/code. */
  forceSingleton = false,
}: {
  plugin: ProblemPlugin<any, any>;
  mode: CanvasMode;
  kind: string;
  position: { x: number; y: number };
  nodes: { id: string; data?: { kind?: string } }[];
  edges: Edge[];
  edgeOpts: EdgeOpts;
  forceSingleton?: boolean;
}): { node: PanelFlowNode; newEdges: Edge[] } | null {
  if (!kind) return null;
  const multi = !forceSingleton && isMultiInstancePanel(kind);
  const kindPresent = nodes.some((n) => n.id === kind || n.data?.kind === kind);
  if (!multi && kindPresent) return null;
  let node: PanelFlowNode;
  if (multi) {
    node = createPanelByType(kind, position) as PanelFlowNode;
    node.width = sizeOf(kind).w;
  } else {
    node = nodeForKind(plugin, kind, position);
  }
  const present = new Set<string>();
  for (const n of nodes) present.add(n.id);
  present.add(node.id);

  const existingEdges = new Set(edges.map((e) => e.id));
  const newEdges = styleEdges(edgesForKind(plugin, mode, kind, present), edgeOpts).filter(
    (ne) => !existingEdges.has(ne.id),
  );
  return { node, newEdges };
}

/**
 * Canvas drag-and-drop, extracted from CanvasStage: drop a removed panel (or an
 * effect from the palette) back onto the pane at the pointer, wiring its edges.
 */
export function useCanvasDnD({
  plugin,
  mode,
  historyKey,
  edgeOpts,
  edges,
  screenToFlowPosition,
  setNodes,
  setEdges,
  setDragOver,
  nodesRef,
  removedRef,
  onProblemDrop,
  onSceneDrop,
  onAnimationDrop,
  onArticleDrop,
  onBundleDrop,
  forceSingleton = false,
  canModify,
}: {
  plugin: ProblemPlugin<any, any>;
  mode: CanvasMode;
  historyKey: string;
  edgeOpts: EdgeOpts;
  edges: Edge[];
  screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  setDragOver: Dispatch<SetStateAction<boolean>>;
  nodesRef: MutableRefObject<PanelFlowNode[]>;
  removedRef: MutableRefObject<Record<string, Set<string>>>;
  /** Scaffold: problem dragged from browse onto the canvas. */
  onProblemDrop?: (itemId: string, position: { x: number; y: number }) => void;
  /** Scaffold: scene dragged onto the canvas. */
  onSceneDrop?: (sceneId: string, position: { x: number; y: number }) => void;
  /** Scaffold: animation dragged onto the canvas. */
  onAnimationDrop?: (problemId: string, position: { x: number; y: number }) => void;
  /** Scaffold: concept article dragged onto the canvas. */
  onArticleDrop?: (articleId: string, position: { x: number; y: number }) => void;
  /** Scaffold: 1-click topic bundle dragged onto the canvas. */
  onBundleDrop?: (bundleTopicId: string, position: { x: number; y: number }) => void;
  /** Interview console: treat every channel as a singleton. */
  forceSingleton?: boolean;
  /** False for a locked guest or a read-only embed: dropping adds nothing. */
  canModify?: boolean;
}) {
  const onDragOver = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOver((prev) => (prev ? prev : true));
    },
    [setDragOver],
  );

  const onDragLeave = useCallback(() => setDragOver(false), [setDragOver]);

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (canModify === false) return;
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });

      const problemId = readProblemDrop(e.dataTransfer);
      if (problemId) {
        onProblemDrop?.(problemId, position);
        return;
      }

      const sceneId = readSceneDrop(e.dataTransfer);
      if (sceneId) {
        onSceneDrop?.(sceneId, position);
        return;
      }

      const animationProblemId = readAnimationDrop(e.dataTransfer);
      if (animationProblemId) {
        onAnimationDrop?.(animationProblemId, position);
        return;
      }

      const articleId = readArticleDrop(e.dataTransfer);
      if (articleId) {
        onArticleDrop?.(articleId, position);
        return;
      }

      const bundleTopicId = readBundleDrop(e.dataTransfer);
      if (bundleTopicId) {
        onBundleDrop?.(bundleTopicId, position);
        return;
      }

      const effectId = e.dataTransfer.getData(EFFECT_DND_KEY);
      if (effectId) {
        const node = createEffectByType(effectId, position);
        setNodes((nds) => [...nds, node as unknown as PanelFlowNode]);
        return;
      }

      const kind = e.dataTransfer.getData(DND_KEY);
      const insertion = insertionForKind({
        plugin,
        mode,
        kind,
        position,
        nodes: nodesRef.current,
        edges,
        edgeOpts,
        forceSingleton,
      });
      if (!insertion) return;
      removedRef.current[historyKey]?.delete(kind);
      setNodes((nds) => [...nds, insertion.node]);
      if (insertion.newEdges.length) setEdges((eds) => [...eds, ...insertion.newEdges]);
    },

    [
      plugin,
      mode,
      historyKey,
      edgeOpts,
      edges,
      screenToFlowPosition,
      setNodes,
      setEdges,
      setDragOver,
      nodesRef,
      removedRef,
      onProblemDrop,
      onSceneDrop,
      onAnimationDrop,
      onArticleDrop,
      onBundleDrop,
      forceSingleton,
      canModify,
    ],
  );

  return { onDragOver, onDragLeave, onDrop };
}
