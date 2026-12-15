import { useCallback, type MutableRefObject } from 'react';
import type { Edge, Node } from '@xyflow/react';
import type { PanelNodeData } from '../nodes';

/** xyflow delete guards and removal bookkeeping for a canvas mode key. */
export function useCanvasDeleteHandlers({
  key,
  canModifyCanvas,
  removedRef,
  removedEdgesRef,
  suppressAutoRestoreForKey,
}: {
  key: string;
  canModifyCanvas: boolean;
  removedRef: MutableRefObject<Record<string, Set<string>>>;
  removedEdgesRef: MutableRefObject<Record<string, Set<string>>>;
  suppressAutoRestoreForKey: () => void;
}) {
  const onBeforeDelete = useCallback(
    async ({ nodes: del }: { nodes: Node[]; edges: Edge[] }) =>
      canModifyCanvas && !del.some((n) => (n.data as PanelNodeData | undefined)?.locked),
    [canModifyCanvas],
  );

  const onNodesDelete = useCallback(
    (deleted: Node[]) => {
      suppressAutoRestoreForKey();
      const set = (removedRef.current[key] ??= new Set());
      for (const n of deleted) {
        set.add((n.data as PanelNodeData | undefined)?.kind ?? n.id);
      }
    },
    [key, removedRef, suppressAutoRestoreForKey],
  );

  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      const set = (removedEdgesRef.current[key] ??= new Set());
      for (const e of deleted) set.add(e.id);
    },
    [key, removedEdgesRef],
  );

  return { onBeforeDelete, onNodesDelete, onEdgesDelete };
}
