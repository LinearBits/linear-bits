import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import { addEdge, reconnectEdge, type Connection, type Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useBoard } from '@/surfaces/collaboration/board';
import { edgeConnectionLabel, styleEdges, type EdgeOpts } from '../layout/layout';

/**
 * Edge connect / reconnect / validation handlers, extracted from CanvasStage.
 * Connect wires a new removable edge; reconnect drags an endpoint (dropping in
 * empty space deletes it); isValidConnection blocks self-loops and duplicates.
 */
export function useCanvasEdgeConnection({
  nodes,
  edges,
  edgeOpts,
  setEdges,
}: {
  nodes: PanelFlowNode[];
  edges: Edge[];
  edgeOpts: EdgeOpts;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
}) {
  const { deleteElements } = useBoard();
  // Read at connect time through a ref: `nodes` changes every drag frame, and a
  // fresh onConnect makes React Flow push it into its store on each one.
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  // Connect mode: dragging from a handle wires a new (removable, styled) edge.
  const onConnect = useCallback(
    (c: Connection) => {
      if (c.source === c.target) return;
      const label = edgeConnectionLabel(c, nodesRef.current);
      setEdges((eds) =>
        styleEdges(addEdge({ ...c, type: 'removable', data: { label } }, eds), edgeOpts),
      );
    },
    [setEdges, edgeOpts],
  );

  // Edge reconnection: drag an edge endpoint to a new handle (drop in empty space deletes it).
  const reconnectOk = useRef(true);
  // The edge being dragged is not a duplicate of itself: counting it rejected a
  // drop back on the same node, and the rejected reconnect then deleted it.
  const reconnectingId = useRef<string | null>(null);
  const onReconnectStart = useCallback((_e: unknown, edge: Edge) => {
    reconnectOk.current = false;
    reconnectingId.current = edge.id;
  }, []);
  const onReconnect = useCallback(
    (oldEdge: Edge, newConn: Connection) => {
      reconnectOk.current = true;
      const currentNodes = nodesRef.current;
      const oldAutoLabel = edgeConnectionLabel(oldEdge, currentNodes);
      const currentLabel = typeof oldEdge.data?.label === 'string' ? oldEdge.data.label : undefined;
      const refreshedEdge =
        currentLabel === undefined || currentLabel === '' || currentLabel === oldAutoLabel
          ? {
              ...oldEdge,
              data: { ...oldEdge.data, label: edgeConnectionLabel(newConn, currentNodes) },
            }
          : oldEdge;
      setEdges((els) =>
        styleEdges(
          reconnectEdge(
            refreshedEdge,
            newConn,
            els.map((e) => (e.id === oldEdge.id ? refreshedEdge : e)),
          ),
          edgeOpts,
        ),
      );
    },
    [setEdges, edgeOpts],
  );
  const onReconnectEnd = useCallback(
    (_e: unknown, edge: Edge) => {
      if (!reconnectOk.current) void deleteElements({ edges: [{ id: edge.id }] });
      reconnectOk.current = true;
      reconnectingId.current = null;
    },
    [deleteElements],
  );

  const isValidConnection = useCallback(
    (c: Connection | Edge) =>
      c.source !== c.target &&
      !edges.some(
        (e) => e.id !== reconnectingId.current && e.source === c.source && e.target === c.target,
      ),
    [edges],
  );

  /** True between onReconnectStart and onReconnectEnd (React Flow fires onConnectEnd inside it). */
  const isReconnecting = useCallback(() => reconnectingId.current !== null, []);

  return {
    onConnect,
    onReconnectStart,
    onReconnect,
    onReconnectEnd,
    isValidConnection,
    isReconnecting,
  };
}
