import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeTypes,
  type Node,
  type NodeTypes,
} from '@xyflow/react';
import { useWorkspaceChrome } from '@/store/workspace';
import {
  type AlignmentGuides,
  CanvasActionsProvider,
  useCanvasStatic,
} from '@/surfaces/collaboration/canvas';
import { AlignmentGuideLayer } from '@/surfaces/collaboration/canvas/ui/AlignmentGuideLayer';
import { PanelNode } from '@/surfaces/collaboration/canvas/nodes/PanelNode';
import { useStudioFlowAlign } from './useStudioFlowAlign';
import { useStudioMosaicPanelState } from './useStudioMosaicPanelState';
import { useStudioMosaicDrag } from './useStudioMosaicDrag';
import { useStudioMosaicApplyLayout } from './useStudioMosaicApplyLayout';
import { useStudioCanvasActions } from './useStudioCanvasActions';
import { cn } from '@/lib/utils/cn';
import { STUDIO_SIDE_SLOT } from './studioSideSlot';
import { type BentoDir, type BentoRect } from './studioBento';

import { PuzzleEdge } from '@/surfaces/collaboration/canvas/edges/PuzzleEdge';
import { CanvasDotBackground } from '@/lib/canvas/canvasDotGrid';

import { type StudioCell } from './studioCells';
import { type PuzzleSeamEntry } from './studioPuzzleSeam';
import { studioStageTitle } from '../chrome/studioStageTitle';
import { StudioAlignBar, StudioCellLayer, StudioRestoreTray } from './studioCanvasOverlayUi';
import { studioLayoutExtent } from './studioProblemCanvasLayout';

const nodeTypes = {
  panel: PanelNode,
} satisfies NodeTypes;

const edgeTypes = {
  puzzle: PuzzleEdge,
} satisfies EdgeTypes;

// Hoisted: xyflow re-binds key listeners and d3-zoom whenever these change identity.
const IDENTITY_VIEWPORT = { x: 0, y: 0, zoom: 1 } as const;
const STUDIO_DELETE_KEYS = ['Backspace', 'Delete'];
const STUDIO_PAN_BUTTONS = [1, 2];

export function StudioCanvasInner({
  presentSpineIds,
  activeStage,
  setActiveStage,
  completedNodeIds,
  onCompleteStage,
  setSelectedPatternLessonId,
  embedded,
  onLayoutReady,
}: {
  presentSpineIds: Set<string>;
  activeStage: string;
  setActiveStage: (stage: string) => void;
  completedNodeIds: ReadonlySet<string>;
  onCompleteStage: (stageId: string) => void;
  setSelectedPatternLessonId: (id: string | null) => void;
  embedded: boolean;
  onLayoutReady?: () => void;
}) {
  const { dir, setCanvasAdd } = useWorkspaceChrome();
  // Stage spine registers via studioSpineStore → book masthead / float rail.
  const bentoDir: BentoDir = dir === 'LR' ? 'LR' : 'TB';
  // Problem Studio stays pinned by default — Arrange is opt-in via Unlock.
  const [guides, setGuides] = useState<AlignmentGuides | null>(null);
  const [cellDrag, setCellDrag] = useState<{
    draggedId: string;
    /** Cell the panel occupied at drag start — dropping back there is a no-op. */
    startCellId: string | null;
    cells: StudioCell[];
    hoverId: string | null;
    hoverOccupied: boolean;
  } | null>(null);
  /** Home cells from the latest bento pass — drop targets for cell-to-cell swaps. */
  const cellsRef = useRef<Map<string, BentoRect>>(new Map());
  /** Geometry of the node being dragged, captured at drag start (swap restores it). */
  const dragStartRectRef = useRef<BentoRect | null>(null);
  const cellDragRef = useRef<typeof cellDrag>(null);
  /** Puzzle seams of the current layout (spine + widget row). */
  const seamsRef = useRef<PuzzleSeamEntry[]>([]);
  const partedSeamIdsRef = useRef<Set<string>>(new Set());
  const appliedSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const appliedAxisRef = useRef<BentoDir | null>(null);
  /** User resized a mosaic node — keep custom sizes across viewport reflows even when locked. */
  const geometryTouchedRef = useRef(false);
  /** Stage the touch flag was acquired on — stage switches drop custom boxes. */
  const touchedStageRef = useRef<string | null>(null);
  const rf = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const nodesInitialized = useNodesInitialized({ includeHiddenNodes: false });
  const { selectedPatternLessonId = null } = useCanvasStatic();

  const {
    layoutUnlocked,
    maximizedId,
    setMaximizedId,
    collapsedId,
    setCollapsedId,
    hiddenIds,
    layoutGen,
    onFit,
    onResetLayout,
    hidePanel,
    onToggleLayout,
    onToggleMaximizePanel,
    onMaximizePanel,
    onRestoreMaximizedPanel,
    onToggleCollapsePanel,
    openPatternLesson,
    problemHostsChrome,
    restorableIds,
    restorePanels,
  } = useStudioMosaicPanelState({
    activeStage,
    sideSlotId: STUDIO_SIDE_SLOT.id,
    setSelectedPatternLessonId,
    cellDragRef,
    setCellDrag,
    dragStartRectRef,
    setGuides,
  });

  const { flowWrapRef, canvasSize } = useStudioMosaicApplyLayout({
    bentoDir,
    activeStage,
    selectedPatternLessonId,
    sideSlotForCanvas: STUDIO_SIDE_SLOT,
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
  });

  const layoutExtent = useMemo(() => studioLayoutExtent(canvasSize), [canvasSize]);

  const { onNodesChangeGuarded, onBeforeDelete, onNodeDragStart, onNodeDrag, onNodeDragStop } =
    useStudioMosaicDrag({
      layoutUnlocked,
      maximizedId,
      activeStage,
      spineAxis: bentoDir,
      hidePanel,
      setGuides,
      setCellDrag,
      seamsRef,
      partedSeamIdsRef,
      cellsRef,
      cellDragRef,
      dragStartRectRef,
      geometryTouchedRef,
      touchedStageRef,
      setNodes,
      setEdges,
      onNodesChange,
    });

  const { actions } = useStudioCanvasActions({
    presentSpineIds,
    activeStage,
    setActiveStage,
    completedNodeIds,
    onCompleteStage,
    setSelectedPatternLessonId,
    setMaximizedId,
    setCollapsedId,
    setCanvasAdd,
    layoutUnlocked,
    onToggleLayout,
    onResetLayout,
    onFit,
    problemHostsChrome,
    hidePanel,
    openPatternLesson,
    onToggleMaximizePanel,
    onMaximizePanel,
    onRestoreMaximizedPanel,
    onToggleCollapsePanel,
  });

  const { alignSelection, distributeSelection } = useStudioFlowAlign(setNodes);
  useEffect(() => {
    if (nodes.length === 0) return;
    onLayoutReady?.();
  }, [nodes.length, onLayoutReady]);

  const selectedCount = nodes.reduce(
    (count, node) => count + (node.selected && !node.hidden ? 1 : 0),
    0,
  );

  return (
    <CanvasActionsProvider value={actions}>
      <div className="learning-studio-canvas relative flex h-full w-full flex-col">
        <div ref={flowWrapRef} className="relative min-h-0 flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChangeGuarded}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={IDENTITY_VIEWPORT}
            minZoom={layoutUnlocked ? 0.48 : 1}
            maxZoom={layoutUnlocked ? 1.35 : 1}
            nodesConnectable={false}
            nodesDraggable={layoutUnlocked}
            nodesFocusable={layoutUnlocked}
            disableKeyboardA11y={!layoutUnlocked}
            nodeExtent={layoutExtent}
            translateExtent={layoutExtent}
            deleteKeyCode={layoutUnlocked ? STUDIO_DELETE_KEYS : null}
            onBeforeDelete={onBeforeDelete}
            onNodeDragStart={onNodeDragStart}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            elementsSelectable
            selectionOnDrag={layoutUnlocked}
            // Locked mosaic fills the stage exactly — block pan/zoom drift so
            // panels stay fitted. Arrange mode re-enables freer navigation.
            panOnDrag={layoutUnlocked ? STUDIO_PAN_BUTTONS : false}
            panOnScroll={layoutUnlocked}
            zoomOnScroll={false}
            zoomOnPinch={layoutUnlocked}
            zoomOnDoubleClick={false}
            preventScrolling={false}
            onlyRenderVisibleElements
            className={cn('algo-canvas learning-studio-canvas__flow', embedded && 'h-full')}
          >
            <CanvasDotBackground />
            <AlignmentGuideLayer guides={guides} />
            <StudioCellLayer drag={cellDrag} />
          </ReactFlow>
          {layoutUnlocked && selectedCount >= 2 ? (
            <StudioAlignBar
              onAlign={alignSelection}
              onDistribute={distributeSelection}
              canDistribute={selectedCount >= 3}
            />
          ) : null}
          {layoutUnlocked ? (
            <div className="studio-arrange-hint nodrag nowheel" role="status">
              Arrange mode — drag panels to move or swap cells · drag edges to resize · Delete hides
            </div>
          ) : null}
          {restorableIds.length > 0 ? (
            <StudioRestoreTray
              ids={restorableIds}
              titleFor={studioStageTitle}
              onRestore={(id) => restorePanels([id])}
              onRestoreAll={() => restorePanels(restorableIds)}
            />
          ) : null}
        </div>
      </div>
    </CanvasActionsProvider>
  );
}
