import { useState } from 'react';
import { useEdgesState, useNodesState, type Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab';
import { canMoveCanvasNodes } from '@/surfaces/collaboration/collab/protocol';
import { useCanvasDocSync } from '@/surfaces/collaboration/collab/sync';
import { useInterviewBoardPersistence } from '@/surfaces/career/interview/useInterviewBoardPersistence';
import type { Frame } from '../../../core/types';
import { useWorkflowRunner } from './useWorkflowRunner';
import { isEmbedReadOnly } from '@/lib/canvas/embedCanvas';
import { useGatedExtensionPanels } from './hooks/useGatedExtensionPanels';
import { usePaneCursorBroadcast } from './hooks/usePaneCursorBroadcast';

interface UseCanvasStageGraphOptions {
  /** Builds the boot node+edge set; read once, on first render. */
  buildInitial: () => { nodes: PanelFlowNode[]; edges: Edge[] };
  baseFrames: Frame<any>[];
  collab: CanvasCollabApi;
  workspaceSession: Parameters<typeof canMoveCanvasNodes>[0]['session'];
  screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
}

/**
 * The board graph: local node/edge state seeded once, shared with collab peers,
 * and run through the workflow runner to produce the frames the panels show.
 */
export function useCanvasStageGraph({
  buildInitial,
  baseFrames,
  collab,
  workspaceSession,
  screenToFlowPosition,
}: UseCanvasStageGraphOptions) {
  const [initial] = useState(buildInitial);
  const [storedNodes, setStoredNodes, onNodesChange] = useNodesState(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initial.edges);

  // Real-time collaboration: publish/apply the shared document, mirror a
  // followed peer's viewport. Inert (no network) until a session is joined.
  // Single source of truth for "may this client mutate the shared graph"
  // (add/delete/connect). Gates every add surface + the ReactFlow mutation
  // props so a locked-out or move-restricted guest cannot alter the board.
  // Embed `ro=1` / embed mode also locks mutations for public iframes.
  const canModifyCanvas =
    !isEmbedReadOnly() &&
    canMoveCanvasNodes({
      role: collab.role,
      session: workspaceSession,
      isCollaborating: collab.isCollaborating,
    });
  useCanvasDocSync({
    nodes: storedNodes,
    edges,
    setNodes: setStoredNodes,
    setEdges,
    canModifyCanvas,
  });
  useInterviewBoardPersistence();
  const onPanePointerMove = usePaneCursorBroadcast({
    isCollaborating: collab.isCollaborating,
    broadcastCursor: collab.broadcastCursor,
    screenToFlowPosition,
  });

  const displayFrames = useWorkflowRunner({ baseFrames, nodes: storedNodes, edges });
  // Every consumer but the stored layout (history, persistence, collab) sees
  // panels of a switched-off module hidden and inert, and writes back through
  // the gate so it is never stored.
  const [nodes, setNodes] = useGatedExtensionPanels(storedNodes, setStoredNodes);

  return {
    nodes,
    setNodes,
    /** The stored nodes, without the module gate: for history and persistence. */
    storedNodes,
    setStoredNodes,
    onNodesChange,
    edges,
    setEdges,
    onEdgesChange,
    canModifyCanvas,
    onPanePointerMove,
    displayFrames,
  };
}
