import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import { type Edge, type Node } from '@xyflow/react';
import type { CanvasMode, Player, ProblemPlugin } from '@/core';
import type { Item } from '@/content';
import type {
  CanvasAddPanel,
  CanvasHudProps,
  CanvasProjectApi,
  RightSidebarTab,
} from '@/store/workspace/workspace';
import { togglePanelCollapse, type PanelFlowNode } from '../nodes';
import {
  edgesForKind,
  FIT_PADDING_FOCUS,
  nextPracticePanel,
  nodeForKind,
  sidePanelTabs,
  styleEdges,
  type BgVariant,
  type EdgeOpts,
  type LayoutPreset,
} from '../layout/layout';
import { FIT_VIEW_DURATION_MS } from '../ui/canvasTokens';
import type { Saved } from './useCanvasLayoutPersistence';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { useCanvasStageAssets } from './useCanvasStageAssets';
import { useCanvasStageHudAndPresets } from './useCanvasStageHudAndPresets';

export type UseCanvasStageWorkspaceOptions = {
  plugin: ProblemPlugin<any, any>;
  item: Item;
  mode: CanvasMode;
  key: string;
  standalone: boolean;
  /** False when the local client (a locked-out/restricted guest) may not mutate the graph. */
  canModifyCanvas: boolean;
  /** In a live room the board is shared: opening a saved canvas would replace it for everyone. */
  isCollaborating: boolean;
  nodes: PanelFlowNode[];
  edges: Edge[];
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  edgeOpts: EdgeOpts;
  setEdgeOpts: Dispatch<SetStateAction<EdgeOpts>>;
  bg: BgVariant;
  setBg: Dispatch<SetStateAction<BgVariant>>;
  snap: boolean;
  setSnap: Dispatch<SetStateAction<boolean>>;
  layoutRef: MutableRefObject<Record<string, Saved>>;
  removedRef: MutableRefObject<Record<string, Set<string>>>;
  removedEdgesRef: MutableRefObject<Record<string, Set<string>>>;
  nodesRef: MutableRefObject<PanelFlowNode[]>;
  /** Reactive, so the HUD effect re-runs. History REFS cannot be dependencies,
   *  which is why Redo stayed greyed out after an undo. */
  canUndo: boolean;
  canRedo: boolean;
  builtKeyRef: MutableRefObject<string>;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  persist: () => void;
  buildFor: (m: CanvasMode, k: string) => { nodes: PanelFlowNode[]; edges: Edge[] };
  layoutOpts: () => { preset?: LayoutPreset; viewport?: { width: number; height: number } };
  fitView: (options?: {
    padding?: number;
    duration?: number;
    maxZoom?: number;
    nodes?: { id: string }[];
  }) => void;
  fitCanvas: (duration?: number) => void;
  setCenter: (x: number, y: number, options?: { duration?: number }) => void;
  screenToFlowPosition: (position: { x: number; y: number }) => { x: number; y: number };
  wrapperRef: RefObject<HTMLDivElement | null>;
  player: Player;
  theme: string;
  palette: string;
  themePreset: string;
  dir: string;
  inputId: string;
  setLayoutPreset: (preset: LayoutPreset) => void;
  setSidePanelTab: (tab: string) => void;
  setCanvasAdd: (value: CanvasAddPanel | null) => void;
  setCanvasProject: (value: CanvasProjectApi | null) => void;
  setCanvasHud: (value: CanvasHudProps | null) => void;
  setMode: (mode: CanvasMode) => void;
  setPresent: (present: boolean) => void;
  setRightOpen: (open: boolean) => void;
  setRightTab: (tab: RightSidebarTab) => void;
  requestFitCanvas: () => void;
  enterProblemInMode: (itemId: string, mode: CanvasMode) => void;
};

export function useCanvasStageWorkspace(options: UseCanvasStageWorkspaceOptions) {
  const {
    plugin,
    item,
    mode,
    key,
    standalone,
    canModifyCanvas,
    edges,
    setNodes,
    setEdges,
    edgeOpts,
    removedRef,
    nodesRef,
    layoutOpts,
    fitView,
    fitCanvas,
    setCenter,
    screenToFlowPosition,
    wrapperRef,
    setSidePanelTab,
    requestFitCanvas,
    enterProblemInMode,
  } = options;
  const [lock, setLock] = useState(false);
  const [handTool, setHandTool] = useState(false);
  const [scrollPan] = useState(false);
  // Read at call time, like nodesRef: depending on `edges` re-published the
  // chrome's canvasAdd/canvasProject on every (remote) edge update.
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const [selectedPatternLessonId, setSelectedPatternLessonId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPatternLessonId(null);
  }, [item.id]);

  const assets = useCanvasStageAssets({
    standalone,
    canModifyCanvas,
    wrapperRef,
    screenToFlowPosition,
    nodesRef,
    setNodes,
    setEdges,
    fitView,
    fitCanvas,
    requestFitCanvas,
    enterProblemInMode,
  });

  const { addKind, onCanvasSnap, onFillCanvas } = useCanvasStageHudAndPresets({
    ...options,
    edgesRef,
    handTool,
    setHandTool,
    addProblem: assets.addProblem,
    addScene: assets.addScene,
    addAnimation: assets.addAnimation,
    addArticle: assets.addArticle,
    addUnifiedTopicBundle: assets.addUnifiedTopicBundle,
    openAddAssetModal: assets.openAddAssetModal,
  });

  const focusNode = useCallback(
    (id: string) => {
      const n = nodesRef.current.find((x) => x.id === id);
      if (n) fitView({ padding: FIT_PADDING_FOCUS, duration: FIT_VIEW_DURATION_MS, nodes: [n] });
    },
    [fitView, nodesRef],
  );

  const onMinimapClick = useCallback(
    (_e: React.MouseEvent, position: { x: number; y: number }) => {
      const selected = nodesRef.current.filter((n) => n.selected);
      if (selected.length) {
        fitView({
          padding: FIT_PADDING_FOCUS,
          duration: FIT_VIEW_DURATION_MS,
          nodes: selected,
          maxZoom: 1.0,
        });
        return;
      }
      setCenter(position.x, position.y, { duration: FIT_VIEW_DURATION_MS });
    },
    [fitView, setCenter, nodesRef],
  );

  const onMinimapNodeClick = useCallback(
    (_e: React.MouseEvent, node: Node) => {
      setNodes((nds) =>
        nds.map((n) => {
          const want = n.id === node.id;
          return !!n.selected === want ? n : { ...n, selected: want };
        }),
      );
      focusNode(node.id);
    },
    [focusNode, setNodes],
  );

  const ensureAndFocusPanel = useCallback(
    (id: string, nearId?: string) => {
      const zoom = () => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => focusNode(id));
        });
      };

      const applySelectRelayout = (nds: PanelFlowNode[]) =>
        nds.map((n) => {
          if (n.id === id && n.data.collapsed) return togglePanelCollapse(n);
          const want = n.id === id;
          return !!n.selected === want ? n : { ...n, selected: want };
        });

      const existing = nodesRef.current.find((n) => n.id === id);
      if (existing) {
        setNodes((nds) => applySelectRelayout(nds as PanelFlowNode[]));
        zoom();
        return;
      }

      removedRef.current[key]?.delete(id);
      const near = nearId ? nodesRef.current.find((n) => n.id === nearId) : undefined;
      const position = near
        ? { x: near.position.x + (near.width ?? 360) + 40, y: near.position.y }
        : { x: 0, y: 0 };
      const node = nodeForKind(plugin, id, position);
      const present = new Set([...nodesRef.current.map((n) => n.id), id]);
      const newEdges = styleEdges(edgesForKind(plugin, mode, id, present), edgeOpts).filter(
        (ne) => !edgesRef.current.some((ee) => ee.id === ne.id),
      );
      setNodes((nds) =>
        applySelectRelayout([...(nds as PanelFlowNode[]), { ...node, selected: true }]),
      );
      if (newEdges.length) setEdges((eds) => [...eds, ...newEdges]);
      zoom();
    },
    [plugin, mode, key, edgeOpts, setNodes, setEdges, focusNode, nodesRef, removedRef],
  );

  const spawnConnectedPanel = useCallback(
    (panelId: string, fromId: string) => ensureAndFocusPanel(panelId, fromId),
    [ensureAndFocusPanel],
  );

  const openPatternLesson = useCallback(
    (patternId: string | null) => {
      const next = patternId?.trim() ? normalizePatternLessonId(patternId) : null;
      setSelectedPatternLessonId(next);

      if (!next) {
        setNodes((nds) => nds.filter((n) => n.id !== 'pattern-lesson') as PanelFlowNode[]);
        setEdges((eds) =>
          eds.filter((e) => e.source !== 'pattern-lesson' && e.target !== 'pattern-lesson'),
        );
        return;
      }

      const anchor = nodesRef.current.find((n) => n.selected)?.id ?? nodesRef.current[0]?.id;
      spawnConnectedPanel('pattern-lesson', anchor ?? 'problem');
    },
    [nodesRef, setEdges, setNodes, spawnConnectedPanel],
  );

  const advancePractice = useCallback(
    (fromId: string) => {
      const nextId = nextPracticePanel(plugin, mode, fromId);
      if (!nextId) return;
      if (sidePanelTabs(plugin, mode).some((t) => t.id === nextId)) setSidePanelTab(nextId);
      else ensureAndFocusPanel(nextId, fromId);
    },
    [plugin, mode, ensureAndFocusPanel, setSidePanelTab],
  );

  const canvasActions = useMemo(
    () => ({
      focusPanel: focusNode,
      advancePractice,
      spawnConnectedPanel,
      openPatternLesson,
      layoutVisualizeOptions: layoutOpts,
      canModifyCanvas,
    }),
    [
      focusNode,
      advancePractice,
      spawnConnectedPanel,
      layoutOpts,
      openPatternLesson,
      canModifyCanvas,
    ],
  );

  return {
    selectedPatternLessonId,
    lock,
    setLock,
    handTool,
    setHandTool,
    scrollPan,
    ...assets,
    addKind,
    canvasActions,
    focusNode,
    onMinimapClick,
    onMinimapNodeClick,
    onCanvasSnap,
    onFillCanvas,
  };
}
