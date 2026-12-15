import { useCallback, type Dispatch, type MouseEvent, type SetStateAction } from 'react';
import { type Node } from '@xyflow/react';
import { useBoard } from '@/surfaces/collaboration/board';
import { togglePanelCollapse } from '../nodes/panelCollapse';
import type { PanelFlowNode, PanelNodeData } from '@/lib/canvas/panelFlowTypes';
import { ACCENTS } from '../layout/layout';

/**
 * Per-node mutation handlers, extracted from CanvasStage. These depend only on the
 * ReactFlow node/edge setters, so they're the cleanly-separable slice of the node
 * actions (the focus/navigation callbacks stay in CanvasStage — they need the full
 * layout/plugin context). Used by the node context menu and node-header controls.
 */
export function useCanvasNodeMutations({
  setNodes,
}: {
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
}) {
  const { deleteElements } = useBoard();

  const onNodeClick = useCallback(
    (e: MouseEvent, n: Node) => {
      const t = e.target as HTMLElement;
      if (t.closest('.nodrag') || t.closest('button, input, textarea, .cm-editor')) return;
      // Keep untouched nodes' identity so a click doesn't re-render every panel.
      setNodes((nds) =>
        nds.map((node) => {
          const want = node.id === n.id;
          return !!node.selected === want ? node : { ...node, selected: want };
        }),
      );
    },
    [setNodes],
  );

  const recolorNode = useCallback(
    (id: string) =>
      setNodes((nds) =>
        nds.map((n) => {
          if (n.id !== id) return n;
          const cur = ACCENTS.indexOf((n.data.accent as string) ?? '');
          const accent = ACCENTS[(cur + 1) % ACCENTS.length]!;
          return { ...n, data: { ...n.data, accent } };
        }),
      ),
    [setNodes],
  );
  const minimizeNode = useCallback(
    (id: string) =>
      setNodes((nds) =>
        nds.map((n) => (n.id === id ? togglePanelCollapse(n as PanelFlowNode) : n)),
      ),
    [setNodes],
  );
  // Deletes through xyflow rather than filtering state directly, so the context
  // menu takes the same path as pressing Delete: `onBeforeDelete` still protects
  // locked panels, `onNodesDelete` records the removal (otherwise the panel came
  // straight back on the next auto-restore), and slotted children are unparented
  // instead of being orphaned inside a host that no longer exists.
  const removeNode = useCallback(
    (id: string) => {
      void deleteElements({ nodes: [{ id }] });
    },
    [deleteElements],
  );

  const toggleNodeLock = useCallback(
    (id: string) =>
      setNodes((nds) =>
        nds.map((n) => {
          if (n.id !== id) return n;
          const d = n.data as PanelNodeData;
          const next = !d.locked;
          return { ...n, draggable: !next, data: { ...d, locked: next } };
        }),
      ),
    [setNodes],
  );

  return { onNodeClick, recolorNode, minimizeNode, removeNode, toggleNodeLock };
}
