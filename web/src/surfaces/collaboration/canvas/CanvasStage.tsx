import '@/components/shared/canvas-console.css';
import { useInputFrameCounts } from '@/lib/canvas';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { useAppHeader } from '@/shell/chrome';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import type { Frame, ProblemPlugin } from '../../../core/types';
import { usePlayer, type Player } from '../../../core/usePlayer';
import type { Item } from '../../../content';
import {
  useWorkspaceAppearance,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';
import { loadCanvasPrefs } from '@/store/canvas-layout';
import { CanvasActionsProvider, CanvasFrameProvider, CanvasStaticProvider } from './CanvasContext';
import { FIT_VIEW_DURATION_MS } from './ui';
import { STANDALONE_INTERVIEW_CANVAS_KEY, type BgVariant } from './layout/layout';
import {
  useCanvasLayoutPersistence,
  useCanvasLifecycle,
  useCanvasStageWorkspace,
  useCanvasPresentation,
  useInterviewConsoleBoard,
  useInterviewConsoleEffects,
} from './hooks';
import { STUB_ITEM, STUB_PLUGIN } from './canvasStageModel';
import { useCanvasStageBuildFor } from './useCanvasStageBuildFor';
import { useCanvasStageContextValues } from './useCanvasStageContextValues';
import { useCanvasStageEditing } from './useCanvasStageEditing';
import { useCanvasStageFlowApi } from './useCanvasStageFlowApi';
import { useCanvasStageGraph } from './useCanvasStageGraph';
import { useCanvasStageWiringReport } from './useCanvasStageWiringReport';
import { CanvasStageBoard, CanvasStageWiringError } from './CanvasStageBoard';
import { CanvasStageChrome } from './CanvasStageChrome';
import { CanvasStageFlow } from './CanvasStageFlow';
import { CanvasStageFlowLayers } from './CanvasStageFlowLayers';
import { CanvasCollabProvider, useCanvasCollab } from '@/surfaces/collaboration/collab';
import { LiveStageMicroPill } from '@/surfaces/collaboration/collab/LiveStageMicroPill';
import { useCanvasHostActivity } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { StudioSessionProvider } from '@/surfaces/career/interview/console';
import { InterviewControlsBridge } from '@/surfaces/career/interview/InterviewControlsBridge';
import { useWorkspaceSession } from './useWorkspaceSession';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';

// Module-level so the standalone canvas, which passes none of these, keeps the
// same identities across renders. A fresh `[]` re-armed the workflow runner on
// every render, and its rebuild re-rendered the canvas through the replay
// store: an idle standalone canvas re-rendered several times a second forever.
// Fresh default setters likewise rebuilt the static canvas context every render.
const EMPTY_FRAMES: Frame<any>[] = [];
const NOOP_SET_INPUT_ID = (_id: string) => {};
const NOOP_SET_CUSTOM_INPUT = (_value: unknown) => {};
const NOOP_TIDY = () => {};

interface CanvasStageProps {
  standalone?: boolean;
  plugin?: ProblemPlugin<any, any>;
  item?: Item;
  inputId?: string;
  setInputId?: (id: string) => void;
  customInput?: unknown;
  setCustomInput?: (v: unknown) => void;
  baseFrames?: Frame<any>[];
  player?: Player;
}

function Inner({
  standalone = false,
  plugin: pluginProp,
  item: itemProp,
  inputId = '',
  setInputId = NOOP_SET_INPUT_ID,
  customInput = null,
  setCustomInput = NOOP_SET_CUSTOM_INPUT,
  baseFrames: baseFramesProp,
  player: playerProp,
}: CanvasStageProps) {
  const plugin = pluginProp ?? STUB_PLUGIN;
  const item = itemProp ?? STUB_ITEM;
  const internalPlayer = usePlayer(1);
  const player = playerProp ?? internalPlayer;
  const baseFrames = baseFramesProp ?? EMPTY_FRAMES;
  // Canvas is an immersive surface — collapse the global header to its compact
  // variant so the flow diagram gets the room; brand/nav/auth stay one click away.
  useAppHeader({
    title: standalone ? 'Collaboration board' : item.title,
    variant: 'compact',
  });
  useCanvasStageWiringReport(standalone, pluginProp, itemProp);
  const { theme, palette, themePreset, layoutPreset, setLayoutPreset } = useWorkspaceAppearance();
  const {
    present,
    dir,
    setSidePanelTab,
    setCanvasAdd,
    setCanvasProject,
    setCanvasHud,
    fitCanvasSignal,
    requestFitCanvas,
    toggleFocusCanvas,
    setPresent,
    setRightOpen,
    setRightTab,
  } = useWorkspaceChrome();
  const { mode, setMode, enterProblemInMode } = useWorkspaceNavigation();
  const pluginId = plugin.meta.id;
  const isInterviewCanvas = standalone;
  const key = standalone ? STANDALONE_INTERVIEW_CANVAS_KEY : `${pluginId}:${mode}`;
  useCollabSurfaceRegistration({
    surface: 'canvas',
    title: itemProp?.title ?? (standalone ? 'Interview Canvas' : 'Visual Canvas'),
    url:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/learn/workspace',
    ...(itemProp?.id ? { itemId: itemProp.id } : {}),
  });
  // Real-time collaboration state — needed up here so the initial seed can
  // choose between the SETUP board (prep cards) and the live board.
  const collab = useCanvasCollab();
  const { hostCandidateActivity } = useCanvasHostActivity();
  const workspaceSession = useWorkspaceSession();
  const collabActiveRef = useRef(collab.isCollaborating);
  collabActiveRef.current = collab.isCollaborating;
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  useEffect(() => {
    setSelectedNode(null);
  }, [pluginId]);
  const inputFrameCounts = useInputFrameCounts(plugin, inputId);
  const savedCanvasPrefs = useRef(loadCanvasPrefs()).current;
  const [edgeOpts, setEdgeOpts] = useState(savedCanvasPrefs.edgeOpts);
  const [bg, setBg] = useState<BgVariant>(savedCanvasPrefs.bg);
  const [snap, setSnap] = useState(false);

  // Per-(plugin, mode) persistence: dragged positions/resizes + which panels were trash-removed.
  const layout = useCanvasLayoutPersistence();
  const { layoutRef, removedRef, removedEdgesRef, viewportRef, persist } = layout;

  const wrapperRef = useRef<HTMLDivElement>(null);
  const flow = useCanvasStageFlowApi(wrapperRef);
  const { fitView, setCenter, setViewport, screenToFlowPosition, viewportSize } = flow;
  const reducedMotion = useReducedMotion();
  const fitViewDuration = reducedMotion ? 0 : FIT_VIEW_DURATION_MS;
  useCanvasPresentation(wrapperRef);

  const { layoutOpts, buildFor } = useCanvasStageBuildFor({
    plugin,
    itemId: item.id,
    mode,
    standalone,
    isInterviewCanvas,
    layoutPreset,
    viewportSize,
    dir,
    edgeOpts,
    collabActiveRef,
    layoutRef,
    removedRef,
    removedEdgesRef,
  });

  const buildInitialGraph = useCallback(() => buildFor(mode, key), [buildFor, mode, key]);

  const {
    nodes,
    setNodes,
    storedNodes,
    setStoredNodes,
    onNodesChange,
    edges,
    setEdges,
    onEdgesChange,
    canModifyCanvas,
    onPanePointerMove,
    displayFrames,
  } = useCanvasStageGraph({
    buildInitial: buildInitialGraph,
    baseFrames,
    collab,
    workspaceSession,
    screenToFlowPosition,
  });

  const consoleBoard = useInterviewConsoleBoard({
    isInterviewCanvas,
    present,
    canModifyCanvas,
    nodes,
    setNodes,
    wrapperRef,
    collabActiveRef,
    collab,
    viewportSize,
    fitViewDuration,
  });
  const {
    consoleMode,
    candidateView,
    prepMode,
    prepModeRef,
    applyConsoleLayout,
    applyConsoleLayoutRef,
    fitCanvas,
    nodesInitialized,
    dockedWorkbench,
  } = consoleBoard;

  // History and persistence keep the stored nodes, never the module gate.
  const lifecycle = useCanvasLifecycle({
    nodes: storedNodes,
    edges,
    setNodes: setStoredNodes,
    setEdges,
    key,
    pluginId,
    mode,
    plugin,
    standalone,
    edgeOpts,
    bg,
    dir,
    layoutRef,
    removedRef,
    removedEdgesRef,
    viewportRef,
    setViewport,
    persist,
    buildFor,
    layoutOpts,
    fitCanvas,
    fitCanvasSignal,
    wrapperRef,
    collab,
    displayFrames,
    player,
    nodesInitialized,
    pinViewport: dockedWorkbench,
  });
  const {
    nodesRef,
    builtKeyRef,
    canUndo,
    canRedo,
    undo,
    redo,
    restoreProblemStarterPanels,
    reset,
  } = lifecycle;

  const workspace = useCanvasStageWorkspace({
    plugin,
    item,
    mode,
    key,
    standalone,
    canModifyCanvas,
    isCollaborating: collab.isCollaborating,
    nodes,
    edges,
    setNodes,
    setEdges,
    edgeOpts,
    setEdgeOpts,
    bg,
    setBg,
    snap,
    setSnap,
    layoutRef,
    removedRef,
    removedEdgesRef,
    nodesRef,
    canUndo,
    canRedo,
    builtKeyRef,
    undo,
    redo,
    reset,
    persist,
    buildFor,
    layoutOpts,
    fitView,
    fitCanvas,
    setCenter,
    screenToFlowPosition,
    wrapperRef,
    player,
    theme,
    palette,
    themePreset,
    dir,
    inputId,
    setLayoutPreset,
    setSidePanelTab,
    setCanvasAdd,
    setCanvasProject,
    setCanvasHud,
    setMode,
    setPresent,
    setRightOpen,
    setRightTab,
    requestFitCanvas,
    enterProblemInMode,
  });
  const {
    lock,
    setLock,
    handTool,
    scrollPan,
    selectedPatternLessonId,
    canvasActions,
    onMinimapClick,
    onMinimapNodeClick,
  } = workspace;

  const {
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
    onPaneDoubleClick,
    onToggleLock,
  } = useCanvasStageEditing({
    plugin,
    mode,
    historyKey: key,
    isInterviewCanvas,
    present,
    canModifyCanvas,
    snap,
    edgeOpts,
    graph: { nodes, edges, setNodes, setEdges, onNodesChange, onEdgesChange },
    wrapperRef,
    flow,
    fitViewDuration,
    layout,
    lifecycle,
    consoleBoard,
    workspace,
    toggleFocusCanvas,
    enterProblemInMode,
    collab,
    workspaceSession,
  });

  const { staticValue, frameValue } = useCanvasStageContextValues(
    {
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    },
    displayFrames,
    player,
  );

  const interviewCollab = useMemo(
    () => ({
      isCollaborating: collab.isCollaborating,
      isHost: collab.isHost,
      players: collab.players,
      hostCandidateActivity,
    }),
    [collab.isCollaborating, collab.isHost, collab.players, hostCandidateActivity],
  );

  const { narrowViewport, onPrepDropCapture } = useInterviewConsoleEffects({
    consoleMode,
    candidateView,
    prepMode,
    lock,
    canModifyCanvas,
    nodes,
    nodesInitialized,
    setNodes,
    setViewport,
    applyConsoleLayout,
    applyConsoleLayoutRef,
    wrapperRef,
    prepModeRef,
    collab: interviewCollab,
  });

  const handleUnlock = useCallback(() => setLock(false), [setLock]);
  const resolveViewportCenter = useCallback(() => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  }, [screenToFlowPosition]);
  const edgeDefaults = useMemo(
    () => ({ arrow: edgeOpts.arrow, animated: edgeOpts.animated }),
    [edgeOpts.arrow, edgeOpts.animated],
  );
  // Tidy rebuilds the layout; a seat that may not edit the board would only
  // split its own view from the room's (the doc sync never sends it).
  const tidy = canModifyCanvas ? reset : NOOP_TIDY;

  // Non-standalone canvases must be wired with a real plugin + item. Keep hooks
  // above happy with the stub, but never show a silent empty board in production.
  if (!standalone && (!pluginProp || !itemProp)) {
    return <CanvasStageWiringError />;
  }

  return (
    <CanvasStaticProvider value={staticValue}>
      <CanvasFrameProvider value={frameValue}>
        <CanvasActionsProvider value={canvasActions}>
          <CanvasStageChrome
            consoleMode={consoleMode}
            lock={lock}
            showRightSidebar={!present && mode === 'visualize' && !isInterviewCanvas}
            onToggleLock={onToggleLock}
            onTidy={tidy}
          >
            <CanvasStageBoard
              stageRef={wrapperRef}
              consoleMode={consoleMode}
              present={present}
              dragOver={dragOver}
              onPointerMove={onPanePointerMove}
              onDoubleClick={onPaneDoubleClick}
              onDropCapture={onPrepDropCapture}
              consoleDropCell={consoleDropCell}
              lock={lock}
              onUnlock={handleUnlock}
              menu={menu}
              setMenu={setMenu}
              cmdMenu={cmdMenu}
              setCmdMenu={setCmdMenu}
              commandSections={commandSections}
              showPrepFallback={prepMode && !candidateView && narrowViewport}
              isEmpty={nodes.length === 0}
              canRestoreStarters={!standalone && mode === 'visualize' && canModifyCanvas}
              onRestoreStarters={restoreProblemStarterPanels}
            >
              <CanvasStageFlow
                nodes={nodes}
                edges={edges}
                handlers={flowHandlers}
                fitViewOptions={flowFitViewOptions}
                colorMode={theme}
                consoleMode={consoleMode}
                docked={dockedWorkbench}
                lock={lock}
                handTool={handTool}
                canModifyCanvas={canModifyCanvas}
                scrollPan={scrollPan}
                snap={snap}
                pathType={edgeOpts.pathType}
                edgeDefaults={edgeDefaults}
                present={present}
              >
                <CanvasStageFlowLayers
                  bg={bg}
                  present={present}
                  consoleMode={consoleMode}
                  docked={dockedWorkbench}
                  toolbarInHeader={!present && mode === 'visualize' && !isInterviewCanvas}
                  isInterviewCanvas={isInterviewCanvas}
                  lock={lock}
                  alignGuides={alignGuides}
                  onToggleLock={onToggleLock}
                  onTidy={tidy}
                  onMinimapClick={onMinimapClick}
                  onMinimapNodeClick={onMinimapNodeClick}
                />
              </CanvasStageFlow>
            </CanvasStageBoard>
            {!present && !consoleMode ? (
              <LiveStageMicroPill
                embedded
                showFollowState={false}
                resolveViewportCenter={resolveViewportCenter}
              />
            ) : null}
          </CanvasStageChrome>
        </CanvasActionsProvider>
      </CanvasFrameProvider>
    </CanvasStaticProvider>
  );
}

export function CanvasStage(props: CanvasStageProps) {
  return (
    <CanvasCollabProvider>
      <StudioSessionProvider>
        <InterviewControlsBridge />
        <ReactFlowProvider>
          <div className="h-full min-h-0 w-full">
            <Inner {...props} />
          </div>
        </ReactFlowProvider>
      </StudioSessionProvider>
    </CanvasCollabProvider>
  );
}
