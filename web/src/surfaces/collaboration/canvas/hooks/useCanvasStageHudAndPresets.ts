import { useCallback, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import type { Edge, Node } from '@xyflow/react';
import { useBoard } from '@/surfaces/collaboration/board';
import { getPanelConfig } from '@/core/panelRegistry';
import { isExtensionEnabled, packOwnerOf } from '@/lib/extensions/contributions';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { buildMinimalProjectState, sanitizeLoadedNodes } from '@/store/project-state';
import type { ShareState } from '@/store/navigation';
import { upsertCustomLayoutPreset, type CustomLayoutPreset } from '@/store/canvas-layout';
import { snapNodeLayout } from '../nodes/nodeSnapshot';
import { EFFECT_DND_KEY } from '../effectDndKey';
import { EFFECTS } from '@/effects/registry';
import { createEffectByType, type PanelFlowNode } from '../nodes';
import { applyAlign, applyDistribute, type AlignKind } from '../layout/align';
import {
  applyCanvasSnap,
  fillPresetOptions,
  FIT_PADDING_FOCUS,
  isMultiInstancePanel,
  kindTitle,
  modeNodeIds,
  presetRemoved,
  standaloneNodeIds,
  styleEdges,
  tileCanvasNodes,
  visibleFlowRect,
  type CanvasFillPreset,
  type CanvasSnapRegion,
  type FlowRect,
  type LayoutPreset,
} from '../layout/layout';
import type { CanvasMode } from '@/core';
import { FIT_VIEW_DURATION_MS } from '../ui/canvasTokens';
import { DND_KEY, insertionForKind } from './useCanvasDnD';
import type { Saved } from './useCanvasLayoutPersistence';
import type { UseCanvasStageWorkspaceOptions } from './useCanvasStageWorkspace';

interface UseCanvasStageHudAndPresetsArgs extends UseCanvasStageWorkspaceOptions {
  edgesRef: MutableRefObject<Edge[]>;
  handTool: boolean;
  setHandTool: (value: boolean) => void;
  addProblem: (id: string, pos?: { x: number; y: number }) => void;
  addScene: (id: string, pos?: { x: number; y: number }) => void;
  addAnimation: (id: string, pos?: { x: number; y: number }) => void;
  addArticle: (id: string, pos?: { x: number; y: number }) => void;
  addUnifiedTopicBundle: (id: string, pos?: { x: number; y: number }) => void;
  openAddAssetModal: (pos?: { x: number; y: number }) => void;
}

const noop = () => {};

export function useCanvasStageHudAndPresets({
  plugin,
  item,
  mode,
  key,
  standalone,
  canModifyCanvas,
  isCollaborating,
  nodes,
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
  edgesRef,
  canUndo,
  canRedo,
  builtKeyRef,
  undo,
  redo,
  reset,
  persist,
  buildFor,
  fitView,
  fitCanvas,
  screenToFlowPosition,
  wrapperRef,
  player,
  theme,
  palette,
  themePreset,
  dir,
  inputId,
  setLayoutPreset,
  setCanvasAdd,
  setCanvasProject,
  setCanvasHud,
  setMode,
  setPresent,
  setRightOpen,
  setRightTab,
  requestFitCanvas,
  handTool,
  setHandTool,
  addProblem,
  addScene,
  addAnimation,
  addArticle,
  addUnifiedTopicBundle,
  openAddAssetModal,
}: UseCanvasStageHudAndPresetsArgs) {
  const applyPreset = useCallback(
    (preset: LayoutPreset) => {
      // A preset rebuilds the board, which a view-only seat's sync never sends:
      // the board it saw split from the room's (see the HUD gating below).
      if (!canModifyCanvas) return;
      setLayoutPreset(preset);
      removedRef.current[key] = new Set(presetRemoved(plugin, mode, preset));
      delete layoutRef.current[key];
      const built = buildFor(mode, key);
      builtKeyRef.current = key;
      setNodes(built.nodes);
      setEdges(built.edges);
      // Callers that keep editing in the same turn (applyWorkflowPreset's
      // ensurePanels) must see the rebuilt board, not the one it replaced.
      nodesRef.current = built.nodes;
      edgesRef.current = built.edges;
      persist();
      if (preset === 'Theater' || preset === 'Demo') {
        setRightOpen(true);
        setRightTab('canvas');
      }
      if (preset === 'Demo') {
        setPresent(true);
      }
      requestFitCanvas();
      requestAnimationFrame(() => fitCanvas());
    },
    [
      canModifyCanvas,
      plugin,
      mode,
      key,
      buildFor,
      setNodes,
      setEdges,
      persist,
      fitCanvas,
      setLayoutPreset,
      setRightOpen,
      setRightTab,
      setPresent,
      requestFitCanvas,
      removedRef,
      layoutRef,
      builtKeyRef,
      nodesRef,
      edgesRef,
    ],
  );

  const saveCustomPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nodesSnap: Saved = {};
      for (const n of nodesRef.current) {
        nodesSnap[n.id] = snapNodeLayout(n);
      }
      layoutRef.current[key] = nodesSnap;
      const preset: CustomLayoutPreset = {
        id: `custom-${Date.now()}`,
        name: trimmed,
        removed: [...(removedRef.current[key] ?? [])],
        nodes: nodesSnap,
        removedEdges: [...(removedEdgesRef.current[key] ?? [])],
      };
      upsertCustomLayoutPreset(preset);
      persist();
    },
    [key, layoutRef, removedRef, removedEdgesRef, nodesRef, persist],
  );

  const applyCustomPreset = useCallback(
    (preset: CustomLayoutPreset) => {
      if (!canModifyCanvas) return;
      removedRef.current[key] = new Set(preset.removed);
      layoutRef.current[key] = { ...preset.nodes };
      removedEdgesRef.current[key] = new Set(preset.removedEdges ?? []);
      const built = buildFor(mode, key);
      builtKeyRef.current = key;
      setNodes(built.nodes);
      setEdges(built.edges);
      persist();
      requestFitCanvas();
      requestAnimationFrame(() => fitCanvas());
    },
    [
      canModifyCanvas,
      mode,
      key,
      buildFor,
      setNodes,
      setEdges,
      persist,
      fitCanvas,
      requestFitCanvas,
      removedRef,
      layoutRef,
      removedEdgesRef,
      builtKeyRef,
    ],
  );

  // Keyed on id+kind content, not `nodes` identity: positions change every drag
  // frame and a fresh addableKinds would re-publish the chrome to every panel.
  // A plain delimited string (no JSON round-trip): this runs on every CanvasStage
  // render — each playback frame, drag frame and presence flush.
  const { config: siteConfig, configTrusted: siteConfigTrusted } = useSiteConfig();
  let nodeKindKey = '';
  for (const n of nodes) {
    nodeKindKey += `${n.id}\u0001${(n.data as { kind?: string } | undefined)?.kind ?? ''}\u0002`;
  }
  const addableKinds = useMemo(() => {
    const presentIds = new Set<string>();
    const presentKinds = new Set<string>();
    for (const entry of nodeKindKey.split('\u0002')) {
      if (!entry) continue;
      const separator = entry.indexOf('\u0001');
      const id = entry.slice(0, separator);
      const kind = entry.slice(separator + 1);
      presentIds.add(id);
      if (kind) presentKinds.add(kind);
    }
    const siteFlags = {
      isFlagEnabled: (key: string) =>
        isExtendedFeatureFlagEnabled(siteConfig, key, { configTrusted: siteConfigTrusted }),
    };
    const ids = standalone ? standaloneNodeIds() : modeNodeIds(plugin, mode);
    return ids
      .filter((id) => {
        const panelCfg = getPanelConfig(id);
        if (panelCfg && !isExtensionEnabled(packOwnerOf('panels', id), panelCfg.flag, siteFlags)) {
          return false;
        }
        // Multi-instance panels (problem-card, scene-card, animation-card, whiteboard, collab-code)
        // are always addable to create fresh instances.
        if (isMultiInstancePanel(id)) return true;
        return !presentIds.has(id) && !presentKinds.has(id);
      })
      .map((id) => ({ id, title: kindTitle(plugin, id) }));
  }, [nodeKindKey, plugin, mode, siteConfig, siteConfigTrusted, standalone]);

  const addKind = useCallback(
    (kind: string, flowPosition?: { x: number; y: number }) => {
      if (!canModifyCanvas) return;
      const r = wrapperRef.current?.getBoundingClientRect();
      const center = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 240, y: 240 };
      const position = flowPosition ?? screenToFlowPosition(center);
      const insertion = insertionForKind({
        plugin,
        mode,
        kind,
        position,
        nodes: nodesRef.current,
        edges: edgesRef.current,
        edgeOpts,
        forceSingleton: false,
      });
      if (!insertion) return;
      removedRef.current[key]?.delete(kind);
      setNodes((nds) => [...nds, insertion.node]);
      if (insertion.newEdges.length) setEdges((eds) => [...eds, ...insertion.newEdges]);
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          fitView({
            padding: FIT_PADDING_FOCUS,
            duration: FIT_VIEW_DURATION_MS,
            nodes: [{ id: insertion.node.id }],
          }),
        ),
      );
    },
    [
      plugin,
      mode,
      key,
      canModifyCanvas,
      edgeOpts,
      screenToFlowPosition,
      setNodes,
      setEdges,
      fitView,
      nodesRef,
      edgesRef,
      removedRef,
      wrapperRef,
    ],
  );

  const addEffect = useCallback(
    (effectId: string, flowPosition?: { x: number; y: number }) => {
      if (!canModifyCanvas) return;
      const r = wrapperRef.current?.getBoundingClientRect();
      const center = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 240, y: 240 };
      const position = flowPosition ?? screenToFlowPosition(center);
      const node = createEffectByType(effectId, position);
      setNodes((nds) => [...nds, node as unknown as PanelFlowNode]);
    },
    [canModifyCanvas, screenToFlowPosition, setNodes, wrapperRef],
  );

  useEffect(() => {
    setCanvasAdd({
      addableKinds,
      addableEffects: EFFECTS.map((e) => ({ id: e.meta.id, title: e.meta.title })),
      dndKey: DND_KEY,
      effectDndKey: EFFECT_DND_KEY,
      onAddKind: addKind,
      onAddEffect: addEffect,
      onAddProblem: addProblem,
      onAddScene: addScene,
      onAddAnimation: addAnimation,
      onAddArticle: addArticle,
      onAddBundle: addUnifiedTopicBundle,
      openAddAssetModal,
    });
    return () => setCanvasAdd(null);
  }, [
    addableKinds,
    addKind,
    addEffect,
    addProblem,
    addScene,
    addAnimation,
    addArticle,
    addUnifiedTopicBundle,
    openAddAssetModal,
    setCanvasAdd,
  ]);

  const shareSnapshot = useCallback(
    (): ShareState => ({
      ...(standalone
        ? { focus: 'canvas' as const }
        : {
            item: item.id,
            ...(inputId ? { input: inputId } : {}),
            focus: 'problem' as const,
          }),
      mode,
      theme,
      palette,
      themePreset,
      dir,
    }),
    [standalone, item.id, inputId, mode, theme, palette, themePreset, dir],
  );

  const getProjectState = useCallback(
    () =>
      buildMinimalProjectState(
        shareSnapshot(),
        mode,
        nodesRef.current as Node[],
        edgesRef.current,
        {
          removedPanels: [...(removedRef.current[key] ?? [])],
          removedEdges: [...(removedEdgesRef.current[key] ?? [])],
          speed: player.speed,
        },
      ),
    [shareSnapshot, mode, key, player.speed, nodesRef, edgesRef, removedRef, removedEdgesRef],
  );

  // `usePlayer` returns a new object (and a new `setSpeed`) on every render.
  // Depending on it gave `applyProjectState` a new identity each render, so the
  // effect below republished `canvasProject` into the chrome context, which
  // re-rendered this canvas and minted the next player: an idle canvas
  // re-rendered the whole workspace chrome continuously.
  const playerRef = useRef(player);
  playerRef.current = player;

  const applyProjectState = useCallback(
    (state: ReturnType<typeof buildMinimalProjectState>) => {
      // A saved or shared canvas replaces the whole board, and in a live room
      // that board is everyone's. (Outside a room, a read-only embed still
      // shows a shared canvas through here.)
      if (isCollaborating) return false;
      if (state.removedPanels) removedRef.current[key] = new Set(state.removedPanels);
      if (state.removedEdges) removedEdgesRef.current[key] = new Set(state.removedEdges);
      if (state.nodes.length > 0) {
        const loadedNodes = sanitizeLoadedNodes(state.nodes) as PanelFlowNode[];
        setNodes(loadedNodes);
        setEdges(styleEdges(state.edges, edgeOpts, loadedNodes));
      }
      if (state.speed != null) playerRef.current.setSpeed(state.speed);
      persist();
      requestFitCanvas();
      return true;
    },
    [
      isCollaborating,
      key,
      edgeOpts,
      persist,
      setNodes,
      setEdges,
      requestFitCanvas,
      removedRef,
      removedEdgesRef,
    ],
  );

  const applyWorkflowPreset = useCallback(
    (preset: { mode: CanvasMode; layoutPreset: LayoutPreset; ensurePanels?: string[] }) => {
      if (!canModifyCanvas) return;
      if (preset.mode !== mode) setMode(preset.mode);
      if (preset.ensurePanels?.length) {
        const removed = removedRef.current[key] ?? new Set<string>();
        for (const id of preset.ensurePanels) removed.delete(id);
        removedRef.current[key] = removed;
      }
      applyPreset(preset.layoutPreset);
      preset.ensurePanels?.forEach((id) => {
        if (!nodesRef.current.some((n) => n.id === id)) addKind(id);
      });
    },
    [canModifyCanvas, mode, key, setMode, applyPreset, addKind, nodesRef, removedRef],
  );

  const boardKey = `${key}|${item.id}`;
  useEffect(() => {
    setCanvasProject({ boardKey, getProjectState, applyProjectState, applyWorkflowPreset });
    return () => setCanvasProject(null);
  }, [boardKey, getProjectState, applyProjectState, applyWorkflowPreset, setCanvasProject]);

  const align = useCallback(
    (a: AlignKind) => {
      if (!canModifyCanvas) return;
      setNodes((nds) => applyAlign(nds as PanelFlowNode[], a));
    },
    [canModifyCanvas, setNodes],
  );
  const distribute = useCallback(
    (d: 'h' | 'v') => {
      if (!canModifyCanvas) return;
      setNodes((nds) => applyDistribute(nds as PanelFlowNode[], d));
    },
    [canModifyCanvas, setNodes],
  );
  let selCount = 0;
  for (const n of nodes) if (n.selected) selCount += 1;

  const { getViewport } = useBoard();
  const visibleRect = useCallback((): FlowRect => {
    const r = wrapperRef.current?.getBoundingClientRect();
    return visibleFlowRect(getViewport(), r?.width ?? 800, r?.height ?? 600);
  }, [getViewport, wrapperRef]);

  // Brief transform/size transition on all nodes so programmatic layout reads
  // as a glide instead of a teleport (see [data-canvas-tiling] in theme.css).
  // One timer: a second snap inside the window must not have the first one's
  // timeout strip the attribute mid-glide.
  const tilingTimerRef = useRef(0);
  useEffect(() => () => window.clearTimeout(tilingTimerRef.current), []);
  const animateTiling = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return;
    el.setAttribute('data-canvas-tiling', '');
    window.clearTimeout(tilingTimerRef.current);
    tilingTimerRef.current = window.setTimeout(() => el.removeAttribute('data-canvas-tiling'), 400);
  }, [wrapperRef]);

  const onCanvasSnap = useCallback(
    (region: CanvasSnapRegion) => {
      if (!canModifyCanvas) return;
      animateTiling();
      setNodes((nds) => applyCanvasSnap(nds as PanelFlowNode[], region, visibleRect()));
    },
    [canModifyCanvas, animateTiling, setNodes, visibleRect],
  );

  const onFillCanvas = useCallback(
    (preset: CanvasFillPreset = 'auto') => {
      if (!canModifyCanvas) return;
      animateTiling();
      setNodes((nds) =>
        tileCanvasNodes(nds as PanelFlowNode[], visibleRect(), fillPresetOptions(preset)),
      );
    },
    [canModifyCanvas, animateTiling, setNodes, visibleRect],
  );

  useEffect(() => {
    setCanvasHud({
      edgeOpts,
      setEdgeOpts,
      bg,
      setBg,
      snap,
      setSnap,
      handTool,
      setHandTool,
      onPreset: applyPreset,
      onSaveCustomPreset: saveCustomPreset,
      onApplyCustomPreset: applyCustomPreset,
      onTidy: canModifyCanvas ? reset : noop,
      onCanvasSnap,
      canCanvasSnap: selCount === 1 && canModifyCanvas,
      onFillCanvas,
      // A view-only seat (spectator, locked or move-restricted guest) gets no
      // arrange or history controls: the doc sync never sends their result, so
      // the board they saw split from the room's until the next remote edit.
      tools: {
        selCount: canModifyCanvas ? selCount : 0,
        onAlign: align,
        onDistribute: distribute,
        canUndo: canModifyCanvas && canUndo,
        canRedo: canModifyCanvas && canRedo,
        onUndo: canModifyCanvas ? undo : noop,
        onRedo: canModifyCanvas ? redo : noop,
      },
    });
    return () => setCanvasHud(null);
  }, [
    edgeOpts,
    setEdgeOpts,
    bg,
    setBg,
    snap,
    setSnap,
    handTool,
    setHandTool,
    applyPreset,
    saveCustomPreset,
    applyCustomPreset,
    reset,
    onCanvasSnap,
    onFillCanvas,
    canModifyCanvas,
    selCount,
    align,
    distribute,
    undo,
    redo,
    setCanvasHud,
    canUndo,
    canRedo,
  ]);

  return {
    addKind,
    onCanvasSnap,
    onFillCanvas,
  };
}
