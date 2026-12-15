import { useCallback, useRef, useState, type RefObject } from 'react';
import type { Edge, FitViewOptions, OnEdgesChange } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab';
import { useCanvasEdgeConnection } from './edges';
import { useConnectDropToCreate } from './edges/useConnectDropToCreate';
import { useRemoveNodeKeepingFlow } from './edges/useRemoveNodeKeepingFlow';
import {
  useCanvasCommandPalette,
  useCanvasDeleteHandlers,
  useCanvasDnD,
  useCanvasKeyboardShortcuts,
  useCanvasNodeInteraction,
  useCanvasNodeMutations,
  useCanvasStageMenus,
  type useCanvasLayoutPersistence,
  type useCanvasLifecycle,
  type useCanvasStageWorkspace,
  type useInterviewConsoleBoard,
} from './hooks';
import type { UseCanvasNodeInteractionOptions } from './hooks/useCanvasNodeInteraction';
import { type AlignmentGuides } from './layout/alignmentGuides';
import { useCanvasStageFlowHandlers } from './useCanvasStageFlowHandlers';

type DnDOptions = Parameters<typeof useCanvasDnD>[0];
type InteractionOptions = UseCanvasNodeInteractionOptions;
type LayoutPersistence = ReturnType<typeof useCanvasLayoutPersistence>;
type Lifecycle = ReturnType<typeof useCanvasLifecycle>;
type Workspace = ReturnType<typeof useCanvasStageWorkspace>;
type ConsoleBoard = ReturnType<typeof useInterviewConsoleBoard>;

interface UseCanvasStageEditingOptions {
  plugin: DnDOptions['plugin'];
  mode: DnDOptions['mode'];
  historyKey: string;
  isInterviewCanvas: boolean;
  present: boolean;
  canModifyCanvas: boolean;
  snap: boolean;
  edgeOpts: DnDOptions['edgeOpts'];
  graph: {
    nodes: PanelFlowNode[];
    edges: Edge[];
    setNodes: InteractionOptions['setNodes'];
    setEdges: DnDOptions['setEdges'];
    onNodesChange: InteractionOptions['onNodesChange'];
    onEdgesChange: OnEdgesChange<Edge>;
  };
  wrapperRef: RefObject<HTMLDivElement | null>;
  flow: {
    fitView: (options?: FitViewOptions) => void;
    screenToFlowPosition: InteractionOptions['screenToFlowPosition'];
  };
  fitViewDuration: number;
  layout: Pick<LayoutPersistence, 'removedRef' | 'removedEdgesRef'>;
  lifecycle: Pick<
    Lifecycle,
    'nodesRef' | 'undo' | 'redo' | 'reset' | 'suppressAutoRestoreForKey' | 'persistViewport'
  >;
  consoleBoard: Pick<
    ConsoleBoard,
    'consoleMode' | 'resolvedPreset' | 'applyConsoleLayout' | 'applyConsoleLayoutRef' | 'fitCanvas'
  >;
  workspace: Pick<
    Workspace,
    | 'lock'
    | 'setLock'
    | 'setHandTool'
    | 'focusNode'
    | 'onProblemDrop'
    | 'onFillCanvas'
    | 'onCanvasSnap'
  >;
  toggleFocusCanvas: () => void;
  enterProblemInMode: (id: string, mode: 'visualize') => void;
  collab: CanvasCollabApi;
  workspaceSession: unknown;
}

const noopShortcut = () => {};

/**
 * Every way the learner edits the board — keyboard shortcuts, drag-and-drop,
 * the command palette and context menus, edge connection, node drag/guides and
 * deletes — composed into the handler set the stage hands React Flow.
 */
export function useCanvasStageEditing({
  plugin,
  mode,
  historyKey,
  isInterviewCanvas,
  present,
  canModifyCanvas,
  snap,
  edgeOpts,
  graph: { nodes, edges, setNodes, setEdges, onNodesChange, onEdgesChange },
  wrapperRef,
  flow: { fitView, screenToFlowPosition },
  fitViewDuration,
  layout: { removedRef, removedEdgesRef },
  lifecycle: { nodesRef, undo, redo, reset, suppressAutoRestoreForKey, persistViewport },
  consoleBoard: {
    consoleMode,
    resolvedPreset,
    applyConsoleLayout,
    applyConsoleLayoutRef,
    fitCanvas,
  },
  workspace: { lock, setLock, setHandTool, focusNode, onProblemDrop, onFillCanvas, onCanvasSnap },
  toggleFocusCanvas,
  enterProblemInMode,
  collab,
  workspaceSession,
}: UseCanvasStageEditingOptions) {
  const [dragOver, setDragOver] = useState(false);
  // Live alignment guides while a single node is dragged (null = none showing).
  const [alignGuides, setAlignGuides] = useState<AlignmentGuides | null>(null);
  const nodesForGuidesRef = useRef<PanelFlowNode[]>(nodes);
  nodesForGuidesRef.current = nodes;

  useCanvasKeyboardShortcuts({
    fitView,
    // Undo restores a whole-graph snapshot: a client that may not edit the
    // board must not be able to rewrite it through the shortcut.
    undo: canModifyCanvas ? undo : noopShortcut,
    redo: canModifyCanvas ? redo : noopShortcut,
    toggleFocusCanvas,
    nodesRef,
    // The board Lock pins every panel, keys included (a click still selects one).
    ...(canModifyCanvas && !lock ? { setNodes } : {}),
    ...(consoleMode || present ? {} : { setHandTool }),
  });

  const { onDragOver, onDragLeave, onDrop } = useCanvasDnD({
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
    forceSingleton: isInterviewCanvas,
    canModify: canModifyCanvas,
  });

  const {
    menu,
    setMenu,
    cmdMenu,
    setCmdMenu,
    openCommandMenu,
    onPaneDoubleClick,
    commandSections,
    tidyCanvas,
  } = useCanvasCommandPalette({
    present,
    lock,
    consoleMode,
    canModify: canModifyCanvas,
    isInterviewCanvas,
    wrapperRef,
    nodesRef,
    screenToFlowPosition,
    fitCanvas,
    reset,
    onFillCanvas,
    enterProblemInMode,
    onProblemDrop,
    collab,
  });

  // Edge connect / reconnect / validation.
  const {
    onConnect,
    onReconnectStart,
    onReconnect,
    onReconnectEnd,
    isValidConnection,
    isReconnecting,
  } = useCanvasEdgeConnection({ nodes, edges, edgeOpts, setEdges });

  // A wire dropped on empty canvas opens the add menu there; the pick is wired in.
  const { onConnectEnd } = useConnectDropToCreate({
    enabled: canModifyCanvas && !lock && !present && !consoleMode,
    nodes,
    edges,
    isReconnecting,
    screenToFlowPosition,
    openCommandMenu,
    menuOpen: cmdMenu !== null,
    onConnect,
  });
  const {
    consoleDropCell,
    handleNodesChange,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
    menuFocusNode,
  } = useCanvasNodeInteraction({
    snap,
    lock,
    mode,
    isInterviewCanvas,
    present,
    consoleMode,
    resolvedPreset,
    nodesForGuidesRef,
    onNodesChange,
    setNodes,
    setAlignGuides,
    screenToFlowPosition,
    applyConsoleLayout,
    applyConsoleLayoutRef,
    focusNode,
    workspaceSession,
    collab,
  });

  const {
    onNodeClick,
    recolorNode,
    minimizeNode,
    removeNode: removeNodeRaw,
    toggleNodeLock,
  } = useCanvasNodeMutations({ setNodes });

  const removeNode = useCallback(
    (id: string) => {
      suppressAutoRestoreForKey();
      removeNodeRaw(id);
    },
    [removeNodeRaw, suppressAutoRestoreForKey],
  );

  // "Remove, keep connections": feeders get wired straight to what it fed.
  const { canBridge, removeNodeKeepingFlow: removeKeepingFlowAsync } = useRemoveNodeKeepingFlow({
    nodesRef,
    edges,
    edgeOpts,
    setEdges,
    beforeRemove: suppressAutoRestoreForKey,
  });
  const removeNodeKeepingFlow = useCallback(
    (id: string) => {
      void removeKeepingFlowAsync(id);
    },
    [removeKeepingFlowAsync],
  );

  const { onNodeContextMenu, onPaneContextMenu } = useCanvasStageMenus({
    wrapperRef,
    focusNode: menuFocusNode,
    fitView,
    reset: tidyCanvas,
    consoleMode,
    canModify: canModifyCanvas,
    lock,
    setLock,
    setMenu,
    setNodes,
    recolorNode,
    minimizeNode,
    removeNode,
    removeNodeKeepingFlow,
    canBridge,
    toggleNodeLock,
    onCanvasSnap,
    onFillCanvas,
  });

  const {
    onFlowNodeDoubleClick,
    onFlowPaneClick,
    onFlowMove,
    onFlowMoveEnd,
    flowFitViewOptions,
    onConsoleBarBrowse,
    onStudioSidebarBrowse,
    onStudioSidebarChange,
    onToggleLock,
  } = useCanvasStageFlowHandlers({
    consoleMode,
    fitViewDuration,
    collab,
    wrapperRef,
    focusNode,
    persistViewport,
    applyConsoleLayout,
    setLock,
    setMenu,
    setCmdMenu,
    openCommandMenu,
  });

  const { onBeforeDelete, onNodesDelete, onEdgesDelete } = useCanvasDeleteHandlers({
    key: historyKey,
    canModifyCanvas,
    removedRef,
    removedEdgesRef,
    suppressAutoRestoreForKey,
  });

  // React Flow's event props, spread onto the instance as-is.
  const flowHandlers = {
    onNodesChange: handleNodesChange,
    onEdgesChange,
    onConnect,
    onConnectEnd,
    onReconnect,
    onReconnectStart,
    onReconnectEnd,
    onDrop,
    onDragOver,
    onDragLeave,
    onNodeClick,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
    onNodeDoubleClick: onFlowNodeDoubleClick,
    onNodeContextMenu,
    onPaneContextMenu,
    onSelectionContextMenu: onPaneContextMenu,
    onPaneClick: onFlowPaneClick,
    onMove: onFlowMove,
    onMoveEnd: onFlowMoveEnd,
    onNodesDelete,
    onEdgesDelete,
    onBeforeDelete,
    isValidConnection,
  };

  return {
    flowHandlers,
    flowFitViewOptions,
    dragOver,
    alignGuides,
    consoleDropCell,
    menu,
    setMenu,
    cmdMenu,
    setCmdMenu,
    commandSections,
    openCommandMenu,
    onPaneDoubleClick,
    onConsoleBarBrowse,
    onStudioSidebarBrowse,
    onStudioSidebarChange,
    onToggleLock,
  };
}
