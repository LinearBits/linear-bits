import {
  useCallback,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Edge, Node } from '@xyflow/react';
import { useBoard } from '@/surfaces/collaboration/board';
import type { EdgeOpts } from '@/lib/canvas/layoutPrefs';
import { styleEdges } from '../layout/edgeStyles';
import { bridgeEdgesFor, canBridgeNode } from './edgeBridge';

const pairKey = (e: Pick<Edge, 'source' | 'target'>) => `${e.source}\u0000${e.target}`;

/**
 * "Remove, keep connections" (React Flow's delete-middle-node pattern): the
 * panel's feeders get wired straight to what it fed. The delete still runs
 * through the board's guarded path (locked panels, read-only seats, removal
 * bookkeeping); the bridges are only added once it reports the panel went.
 */
export function useRemoveNodeKeepingFlow({
  nodesRef,
  edges,
  edgeOpts,
  setEdges,
  beforeRemove,
}: {
  nodesRef: MutableRefObject<Node[]>;
  edges: Edge[];
  edgeOpts: EdgeOpts;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  /** Runs right before the delete (the stage suppresses auto-restore here). */
  beforeRemove?: () => void;
}) {
  const { deleteElements } = useBoard();
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  const canBridge = useCallback((id: string) => canBridgeNode(id, edgesRef.current), []);

  const removeNodeKeepingFlow = useCallback(
    async (id: string) => {
      const bridges = bridgeEdgesFor(id, nodesRef.current, edgesRef.current);
      beforeRemove?.();
      const { deletedNodes } = await deleteElements({ nodes: [{ id }] });
      if (!bridges.length || !deletedNodes.some((n) => n.id === id)) return;
      setEdges((eds) => {
        const wired = new Set(eds.map(pairKey));
        const takenIds = new Set(eds.map((e) => e.id));
        // A panel a peer removed while the delete ran gets no wire to nowhere.
        const live = new Set(nodesRef.current.map((n) => n.id));
        const add: Edge[] = [];
        for (const b of bridges) {
          if (wired.has(pairKey(b)) || !live.has(b.source) || !live.has(b.target)) continue;
          wired.add(pairKey(b));
          let nextId = b.id;
          const base = `e-${b.source}-${b.target}`;
          for (let n = 2; takenIds.has(nextId); n++) nextId = `${base}-${n}`;
          takenIds.add(nextId);
          add.push(nextId === b.id ? b : { ...b, id: nextId });
        }
        return add.length ? [...eds, ...styleEdges(add, edgeOpts, nodesRef.current)] : eds;
      });
    },
    [beforeRemove, deleteElements, edgeOpts, nodesRef, setEdges],
  );

  return { canBridge, removeNodeKeepingFlow };
}
