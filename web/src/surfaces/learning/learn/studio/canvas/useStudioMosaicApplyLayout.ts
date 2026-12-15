import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Node, ReactFlowInstance } from '@xyflow/react';
import {
  alignWidgetColumnsToParents,
  mosaicWithWidgetRow,
  type BentoDir,
  type BentoRect,
  type BentoSpec,
} from './studioBento';
import {
  STUDIO_WIDGET_ID_SET,
  studioWidgetSetKey,
  studioWidgetsForStage,
} from './studioWidgetNodes';
import {
  studioBentoChromeInset,
  studioContentRect,
  withStudioMaximize,
} from './studioCanvasChrome';
import { applyPuzzleSeamLayout, type PuzzleSeamEntry } from './studioPuzzleSeam';
import { spinePuzzleLink } from './studioPuzzleLink';
import { planWidgetPuzzle } from './studioWidgetPuzzle';
import {
  dualInterlockJoints,
  puzzleHandleId,
  type PuzzleJoint,
} from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import { studioStageTitle } from '../chrome/studioStageTitle';
import { getStudioWorkspaceKind } from './studioProblemCanvasModel';
import { showSideSlot, type StudioSideSlot } from './studioSideSlot';
import {
  flowAxis,
  flowSize,
  mergeGeometry,
  nodeSeamParted,
  panelNode,
  puzzleEdgeFor,
  reuseStableEdges,
  reuseStableNodes,
  type ViewportScale,
} from './studioProblemCanvasLayout';

export interface UseStudioMosaicApplyLayoutOptions {
  bentoDir: BentoDir;
  activeStage: string;
  selectedPatternLessonId: string | null;
  sideSlotForCanvas: StudioSideSlot;
  layoutUnlocked: boolean;
  maximizedId: string | null;
  collapsedId: string | null;
  hiddenIds: ReadonlySet<string>;
  layoutGen: number;
  setMaximizedId: Dispatch<SetStateAction<string | null>>;
  setCollapsedId: Dispatch<SetStateAction<string | null>>;
  setNodes: ReactFlowInstance['setNodes'];
  setEdges: ReactFlowInstance['setEdges'];
  cellsRef: MutableRefObject<Map<string, BentoRect>>;
  seamsRef: MutableRefObject<PuzzleSeamEntry[]>;
  partedSeamIdsRef: MutableRefObject<Set<string>>;
  appliedSizeRef: MutableRefObject<{ width: number; height: number }>;
  appliedAxisRef: MutableRefObject<BentoDir | null>;
  geometryTouchedRef: MutableRefObject<boolean>;
  touchedStageRef: MutableRefObject<string | null>;
  nodesInitialized: boolean;
  rf: ReactFlowInstance;
}

export function useStudioMosaicApplyLayout({
  bentoDir,
  activeStage,
  selectedPatternLessonId,
  sideSlotForCanvas,
  layoutUnlocked,
  maximizedId,
  collapsedId,
  hiddenIds,
  layoutGen,
  setMaximizedId,
  setCollapsedId,
  setNodes,
  setEdges,
  cellsRef,
  seamsRef,
  partedSeamIdsRef,
  appliedSizeRef,
  appliedAxisRef,
  geometryTouchedRef,
  touchedStageRef,
  nodesInitialized,
  rf,
}: UseStudioMosaicApplyLayoutOptions) {
  const flowWrapRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState(() => flowSize(null));
  const [fitGeneration, setFitGeneration] = useState(0);
  const lastForcedGen = useRef(0);
  const lastFittedGeneration = useRef(0);
  const pendingFitDuration = useRef(0);

  const requestFit = useCallback((duration = 0) => {
    pendingFitDuration.current = duration;
    setFitGeneration((generation) => generation + 1);
  }, []);

  const applyLayout = useCallback(
    (force = false) => {
      const size = flowSize(flowWrapRef.current);
      const prevApplied = appliedSizeRef.current;
      setCanvasSize((current) =>
        current.width === size.width && current.height === size.height ? current : size,
      );
      const axis = flowAxis(size, bentoDir);
      if (
        force ||
        (appliedAxisRef.current != null && appliedAxisRef.current !== axis) ||
        (touchedStageRef.current != null && touchedStageRef.current !== activeStage)
      ) {
        geometryTouchedRef.current = false;
        touchedStageRef.current = null;
      }
      const mobileSingleStage = size.width < 720;
      const workspaceKind = getStudioWorkspaceKind(
        activeStage,
        selectedPatternLessonId,
        mobileSingleStage,
      );
      const sideId = sideSlotForCanvas.id;
      const sideKind = sideSlotForCanvas.kind;
      const sideVisible = !mobileSingleStage && showSideSlot(activeStage) && !hiddenIds.has(sideId);
      const visibleWidgets = mobileSingleStage ? [] : studioWidgetsForStage(activeStage, hiddenIds);
      const specs: BentoSpec[] = sideVisible
        ? [
            { id: sideId, role: 'problem' },
            { id: 'workspace', role: 'hero' },
          ]
        : [{ id: 'workspace', role: 'hero' }];
      const mosaicIds = new Set<string>(['workspace', ...visibleWidgets]);
      if (sideVisible) mosaicIds.add(sideId);
      if (collapsedId && STUDIO_WIDGET_ID_SET.has(collapsedId)) setCollapsedId(null);
      const effectiveMaximized = maximizedId && mosaicIds.has(maximizedId) ? maximizedId : null;
      if (maximizedId && !effectiveMaximized) setMaximizedId(null);
      if (collapsedId && !mosaicIds.has(collapsedId) && !STUDIO_WIDGET_ID_SET.has(collapsedId)) {
        setCollapsedId(null);
      }
      const collapseEligible =
        collapsedId && !STUDIO_WIDGET_ID_SET.has(collapsedId) && mosaicIds.has(collapsedId)
          ? collapsedId
          : null;
      const effectiveCollapsed = effectiveMaximized || !collapseEligible ? null : collapseEligible;
      const chromeInset = studioBentoChromeInset(size);
      const rects = mosaicWithWidgetRow(specs, visibleWidgets, size, bentoDir, chromeInset, {
        collapsedId: sideVisible ? effectiveCollapsed : null,
      });
      const sideCollapsed = sideVisible && effectiveCollapsed === sideId;
      const heroCollapsed = effectiveCollapsed === 'workspace';
      const wsRect = rects.get('workspace')!;
      const sideRect = sideVisible ? rects.get(sideId)! : null;
      const spineLink = spinePuzzleLink({
        activeStage,
        sideSlot: sideSlotForCanvas,
        hiddenIds,
        collapsedId: effectiveCollapsed,
        maximizedId: effectiveMaximized,
      });
      const puzzleLinked = spineLink.linked && sideRect != null;
      let puzzleSeamOffsets: [number, number] | undefined;
      let seamDocked = false;
      if (puzzleLinked && sideRect) {
        const seam = applyPuzzleSeamLayout(sideRect, wsRect);
        seamDocked = seam.docked;
        puzzleSeamOffsets = seam.seamOffsets;
      }
      alignWidgetColumnsToParents({
        rects,
        problemRect: sideRect,
        heroRect: wsRect,
        widgetIds: visibleWidgets,
      });
      const widgetPlan =
        !effectiveMaximized && visibleWidgets.length > 0
          ? planWidgetPuzzle({
              visibleWidgets,
              rects,
              wsRect,
              problemRect: sideRect,
              problemNodeId: sideVisible ? sideId : null,
              verticalEnabled: true,
              workspaceEnabled: !heroCollapsed,
              problemEnabled: sideVisible && !sideCollapsed,
            })
          : { jointsById: new Map<string, PuzzleJoint[]>(), seams: [] as PuzzleSeamEntry[] };
      const spineSocketSide = axis === 'LR' ? 'left' : 'top';
      const spineTabSide = axis === 'LR' ? 'right' : 'bottom';
      const wsJoints: PuzzleJoint[] = [];
      const sideJoints: PuzzleJoint[] = [];
      if (puzzleLinked && puzzleSeamOffsets) {
        const { source, target } = dualInterlockJoints(
          spineTabSide,
          spineSocketSide,
          puzzleSeamOffsets,
        );
        sideJoints.push(...source);
        wsJoints.push(...target);
      }
      const widgetWsJoints = widgetPlan.jointsById.get('workspace');
      if (widgetWsJoints) wsJoints.push(...widgetWsJoints);
      const workspaceNeedsJoints = wsJoints.length > 0;
      const widgetSideJoints = sideVisible ? widgetPlan.jointsById.get(sideId) : undefined;
      if (widgetSideJoints) sideJoints.push(...widgetSideJoints);
      const sideNeedsJoints = sideJoints.length > 0;
      const registry: PuzzleSeamEntry[] = [];
      if (puzzleLinked) {
        registry.push({
          id: `spine:${sideId}->workspace`,
          sourceId: sideId,
          targetId: 'workspace',
          ...(sideNeedsJoints || workspaceNeedsJoints
            ? {
                sourceHandle: puzzleHandleId('tab', spineTabSide),
                targetHandle: puzzleHandleId('socket', spineSocketSide),
              }
            : {}),
          docked: seamDocked,
        });
      }
      registry.push(...widgetPlan.seams);
      const partedIds = new Set(registry.filter((seam) => !seam.docked).map((seam) => seam.id));
      if (layoutUnlocked && !force) {
        for (const seamId of partedSeamIdsRef.current) {
          if (registry.some((seam) => seam.id === seamId)) partedIds.add(seamId);
        }
      }
      const fresh: Node[] = [];
      if (sideVisible && sideRect) {
        const sideHasPuzzle = puzzleLinked || sideNeedsJoints;
        fresh.push(
          panelNode(
            sideId,
            sideKind,
            sideRect,
            axis,
            layoutUnlocked,
            sideCollapsed,
            studioStageTitle(sideKind),
            {
              puzzlePorts: sideHasPuzzle,
              ...(sideNeedsJoints
                ? {
                    puzzleJoints: sideJoints,
                    puzzleParted: nodeSeamParted(sideId, registry, partedIds),
                  }
                : {}),
            },
          ),
        );
      }
      fresh.push(
        panelNode(
          'workspace',
          workspaceKind,
          wsRect,
          axis,
          layoutUnlocked,
          heroCollapsed,
          workspaceKind === 'pattern-lesson' ? 'Pattern playbook' : studioStageTitle(workspaceKind),
          {
            puzzlePorts: puzzleLinked || workspaceNeedsJoints,
            ...(workspaceNeedsJoints
              ? {
                  puzzleJoints: wsJoints,
                  puzzleParted: nodeSeamParted('workspace', registry, partedIds),
                }
              : {}),
          },
        ),
      );
      for (const widgetId of visibleWidgets) {
        const widgetRect = rects.get(widgetId);
        if (!widgetRect) continue;
        const joints = widgetPlan.jointsById.get(widgetId);
        fresh.push(
          panelNode(
            widgetId,
            widgetId,
            widgetRect,
            axis,
            layoutUnlocked,
            false,
            studioStageTitle(widgetId),
            {
              ...(joints && joints.length > 0
                ? {
                    puzzlePorts: true,
                    puzzleJoints: joints,
                    puzzleParted: nodeSeamParted(widgetId, registry, partedIds),
                  }
                : {}),
            },
          ),
        );
      }
      const cells = new Map<string, BentoRect>();
      if (sideVisible && sideRect) cells.set(sideId, { ...sideRect });
      cells.set('workspace', { ...wsRect });
      for (const widgetId of visibleWidgets) {
        const widgetRect = rects.get(widgetId);
        if (widgetRect) cells.set(widgetId, { ...widgetRect });
      }
      cellsRef.current = cells;
      const laidOut = withStudioMaximize(fresh, effectiveMaximized, studioContentRect(size));
      setNodes((previous) => {
        const prevMaximized = previous.some(
          (n) => !!(n.data as { maximized?: boolean } | undefined)?.maximized,
        );
        const prevCollapsed = previous.some(
          (n) => !!(n.data as { collapsed?: boolean } | undefined)?.collapsed,
        );
        const prevWorkspaceKind = (
          previous.find((n) => n.id === 'workspace')?.data as { kind?: string } | undefined
        )?.kind;
        const prevHadSide = previous.some((n) => n.id === sideId);
        const prevWidgetKey = studioWidgetSetKey(
          previous.filter((n) => STUDIO_WIDGET_ID_SET.has(n.id)).map((n) => n.id),
        );
        const nextWidgetKey = studioWidgetSetKey(visibleWidgets);
        const workspaceKindChanged =
          prevWorkspaceKind != null && prevWorkspaceKind !== workspaceKind;
        const sideVisibilityChanged = prevHadSide !== sideVisible;
        const widgetVisibilityChanged = prevWidgetKey !== nextWidgetKey;
        const axisFlipped = appliedAxisRef.current != null && appliedAxisRef.current !== axis;
        const allowPreserve =
          layoutUnlocked &&
          geometryTouchedRef.current &&
          !force &&
          !effectiveMaximized &&
          !prevMaximized &&
          !effectiveCollapsed &&
          !prevCollapsed &&
          !widgetVisibilityChanged &&
          !axisFlipped;
        const viewportScale: ViewportScale | null =
          prevApplied.width > 0 &&
          prevApplied.height > 0 &&
          (prevApplied.width !== size.width || prevApplied.height !== size.height)
            ? { x: size.width / prevApplied.width, y: size.height / prevApplied.height }
            : null;
        return reuseStableNodes(
          previous,
          allowPreserve
            ? mergeGeometry(
                laidOut,
                previous,
                true,
                workspaceKindChanged || sideVisibilityChanged,
                viewportScale,
              )
            : laidOut,
        );
      });
      appliedSizeRef.current = size;
      appliedAxisRef.current = axis;
      seamsRef.current = registry;
      partedSeamIdsRef.current = partedIds;
      const nextEdges = registry.filter((seam) => partedIds.has(seam.id)).map(puzzleEdgeFor);
      setEdges((previous) => reuseStableEdges(previous, nextEdges));
      if (!layoutUnlocked || effectiveMaximized || effectiveCollapsed) {
        geometryTouchedRef.current = false;
        touchedStageRef.current = null;
      }
      if (force || effectiveMaximized || effectiveCollapsed || !layoutUnlocked) {
        const duration = effectiveMaximized || effectiveCollapsed ? 180 : force ? 280 : 0;
        // A locked resize frame asks for an instant fit to where the view already is.
        const viewport = duration === 0 ? rf.getViewport() : null;
        if (!viewport || viewport.x !== 0 || viewport.y !== 0 || viewport.zoom !== 1) {
          requestFit(duration);
        }
      }
    },
    [
      activeStage,
      appliedAxisRef,
      appliedSizeRef,
      bentoDir,
      cellsRef,
      collapsedId,
      geometryTouchedRef,
      hiddenIds,
      layoutUnlocked,
      maximizedId,
      partedSeamIdsRef,
      requestFit,
      rf,
      seamsRef,
      selectedPatternLessonId,
      setCollapsedId,
      setEdges,
      setMaximizedId,
      setNodes,
      sideSlotForCanvas,
      touchedStageRef,
    ],
  );

  // Stabilize against applyLayout identity churn — only layoutGen should re-run.
  const applyLayoutRef = useRef(applyLayout);
  applyLayoutRef.current = applyLayout;
  useEffect(() => {
    const force = layoutGen > 0;
    applyLayoutRef.current(force && layoutGen !== lastForcedGen.current);
    if (force) lastForcedGen.current = layoutGen;
  }, [layoutGen]);

  useEffect(() => {
    if (
      !nodesInitialized ||
      fitGeneration === 0 ||
      fitGeneration === lastFittedGeneration.current
    ) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      const visibleNodes = rf.getNodes().filter((node) => !node.hidden);
      if (visibleNodes.length === 0) return;
      lastFittedGeneration.current = fitGeneration;
      void rf.setViewport({ x: 0, y: 0, zoom: 1 }, { duration: pendingFitDuration.current });
    });
    return () => cancelAnimationFrame(frame);
  }, [fitGeneration, nodesInitialized, rf]);

  // Rebuilt with every applyLayout on purpose: stage, maximize, collapse and
  // hidden-panel changes only set state, and a new observer's first report is
  // what lays the canvas out again for them.
  useEffect(() => {
    const element = flowWrapRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    let lastW = 0;
    let lastH = 0;
    const observer = new ResizeObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const size = flowSize(flowWrapRef.current);
        if (size.width === lastW && size.height === lastH) return;
        lastW = size.width;
        lastH = size.height;
        applyLayout(false);
      });
    });
    observer.observe(element);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [applyLayout]);

  return { flowWrapRef, canvasSize, applyLayout };
}
