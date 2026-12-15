import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodePositionChange,
} from '@xyflow/react';
import {
  getHelperLines,
  type AlignmentGuides,
  type PanelFlowNode,
} from '@/surfaces/collaboration/canvas';
import {
  cellAtPoint,
  cellOccupant,
  snapNodeToRect,
  snapNodesToRects,
  swapNodeRects,
  type StudioCell,
} from './studioCells';
import { nearSeamHome, type PuzzleSeamEntry } from './studioPuzzleSeam';
import type { BentoRect } from './studioBento';
import { nodeSeamParted, puzzleEdgeFor, puzzleStackZ } from './studioProblemCanvasLayout';
import { lockedSpinePartnerNudge } from './studioLockedResize';
import type { StudioCellDragState } from './useStudioMosaicPanelState';
import type { BentoDir } from './studioBento';

const GUIDE_SNAP_DISTANCE = 6;

export interface UseStudioMosaicDragOptions {
  layoutUnlocked: boolean;
  maximizedId: string | null;
  activeStage: string;
  /** Locked-spine seam axis (LR landscape vs TB stack). */
  spineAxis: BentoDir;
  hidePanel: (id: string) => void;
  setGuides: Dispatch<SetStateAction<AlignmentGuides | null>>;
  setCellDrag: Dispatch<SetStateAction<StudioCellDragState | null>>;
  seamsRef: MutableRefObject<PuzzleSeamEntry[]>;
  partedSeamIdsRef: MutableRefObject<Set<string>>;
  cellsRef: MutableRefObject<Map<string, BentoRect>>;
  cellDragRef: MutableRefObject<StudioCellDragState | null>;
  dragStartRectRef: MutableRefObject<BentoRect | null>;
  geometryTouchedRef: MutableRefObject<boolean>;
  touchedStageRef: MutableRefObject<string | null>;
  setNodes: ReturnType<typeof useReactFlow>['setNodes'];
  setEdges: ReturnType<typeof useReactFlow>['setEdges'];
  onNodesChange: (changes: NodeChange<Node>[]) => void;
}

export function useStudioMosaicDrag({
  layoutUnlocked,
  maximizedId,
  activeStage,
  spineAxis,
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
}: UseStudioMosaicDragOptions) {
  const rf = useReactFlow();

  const syncSeamParted = useCallback(
    (partedIds: Set<string>, pulseNodeIds: ReadonlySet<string> = new Set()) => {
      const seams = seamsRef.current;
      if (seams.length === 0) return;
      const same =
        partedIds.size === partedSeamIdsRef.current.size &&
        [...partedIds].every((id) => partedSeamIdsRef.current.has(id));
      if (same && pulseNodeIds.size === 0) return;
      partedSeamIdsRef.current = partedIds;
      setEdges(seams.filter((seam) => partedIds.has(seam.id)).map(puzzleEdgeFor));
      const involved = new Set<string>();
      for (const seam of seams) {
        involved.add(seam.sourceId);
        involved.add(seam.targetId);
      }
      setNodes((current) =>
        current.map((n) => {
          if (!involved.has(n.id)) return n;
          const parted = nodeSeamParted(n.id, seams, partedIds);
          const zIndex = puzzleStackZ(n.id, parted);
          return {
            ...n,
            ...(typeof zIndex === 'number' ? { zIndex } : {}),
            data: {
              ...n.data,
              puzzleParted: parted,
              ...(pulseNodeIds.has(n.id) ? { puzzlePulse: Date.now() } : {}),
            },
          };
        }),
      );
    },
    [partedSeamIdsRef, seamsRef, setEdges, setNodes],
  );

  const partSeamsForNode = useCallback(
    (nodeId: string) => {
      const next = new Set(partedSeamIdsRef.current);
      for (const seam of seamsRef.current) {
        if (seam.sourceId === nodeId || seam.targetId === nodeId) next.add(seam.id);
      }
      syncSeamParted(next);
    },
    [partedSeamIdsRef, seamsRef, syncSeamParted],
  );

  const relockSeamsForNode = useCallback(
    (nodeId: string, pulse = false) => {
      const involving = seamsRef.current.filter(
        (seam) => seam.sourceId === nodeId || seam.targetId === nodeId,
      );
      if (involving.length === 0) return false;
      const flowNodes = rf.getNodes();
      const next = new Set(partedSeamIdsRef.current);
      const pulseIds = new Set<string>(pulse ? [nodeId] : []);
      let changed = false;
      for (const seam of involving) {
        if (!seam.docked) {
          if (!next.has(seam.id)) {
            next.add(seam.id);
            changed = true;
          }
          continue;
        }
        const partnerId = seam.sourceId === nodeId ? seam.targetId : seam.sourceId;
        const partner = flowNodes.find((candidate) => candidate.id === partnerId);
        const partnerHome = cellsRef.current.get(partnerId);
        const partnerHomeOk =
          !!partner && !!partnerHome && nearSeamHome(partner.position, partnerHome);
        if (partnerHomeOk) {
          if (next.has(seam.id)) {
            next.delete(seam.id);
            changed = true;
          }
          if (pulse) {
            pulseIds.add(seam.sourceId);
            pulseIds.add(seam.targetId);
          }
        } else if (!next.has(seam.id)) {
          next.add(seam.id);
          changed = true;
        }
      }
      if (changed || pulseIds.size > 0) syncSeamParted(next, pulseIds);
      return changed;
    },
    [cellsRef, partedSeamIdsRef, rf, seamsRef, syncSeamParted],
  );

  const onNodesChangeGuarded = useCallback(
    (changes: NodeChange<Node>[]) => {
      const kept = changes.filter((change) => change.type !== 'remove');
      for (const change of changes) {
        if (change.type === 'remove') hidePanel(change.id);
      }
      const fromResizer = layoutUnlocked
        ? kept.some((change) => change.type === 'dimensions' && change.resizing === true)
        : false;
      if (fromResizer) {
        geometryTouchedRef.current = true;
        touchedStageRef.current = activeStage;
      }
      if (layoutUnlocked && !maximizedId) {
        const dragging = kept.filter(
          (change): change is NodePositionChange =>
            change.type === 'position' && !!change.dragging && !!change.position,
        );
        if (dragging.length === 1) {
          const change = dragging[0]!;
          const helper = getHelperLines(
            change,
            rf.getNodes() as PanelFlowNode[],
            GUIDE_SNAP_DISTANCE,
          );
          if (change.position) {
            if (helper.x !== undefined) change.position.x = helper.x;
            if (helper.y !== undefined) change.position.y = helper.y;
          }
          setGuides(
            helper.guides.vertical.length > 0 || helper.guides.horizontal.length > 0
              ? helper.guides
              : null,
          );
        } else if (kept.some((change) => change.type === 'position' && !change.dragging)) {
          setGuides(null);
        }
      }
      // Locked mosaic: keep Brief ↔ workspace seam flush while resizing.
      let next = kept;
      if (!layoutUnlocked && !maximizedId) {
        const nudges = lockedSpinePartnerNudge(rf.getNodes(), kept, spineAxis);
        if (nudges.length > 0) next = [...kept, ...nudges];
      }
      onNodesChange(next);
    },
    [
      activeStage,
      geometryTouchedRef,
      hidePanel,
      layoutUnlocked,
      maximizedId,
      onNodesChange,
      spineAxis,
      rf,
      setGuides,
      touchedStageRef,
    ],
  );

  const onBeforeDelete = useCallback(
    async ({ nodes: doomed }: { nodes: Node[]; edges: Edge[] }) => {
      doomed.forEach((node) => hidePanel(node.id));
      return false;
    },
    [hidePanel],
  );

  const onNodeDragStart = useCallback(
    (_event: unknown, node: Node) => {
      if (!layoutUnlocked || maximizedId) return;
      if ((node.data as { collapsed?: boolean })?.collapsed) return;
      const flowNodes = rf.getNodes();
      const grabbed = flowNodes.find((candidate) => candidate.id === node.id);
      const draggedCount = flowNodes.filter(
        (candidate) => candidate.selected && candidate.draggable !== false,
      ).length;
      if (grabbed?.selected && draggedCount > 1) return;
      const startRect = {
        x: node.position.x,
        y: node.position.y,
        w: node.width ?? node.measured?.width ?? 0,
        h: node.height ?? node.measured?.height ?? 0,
      };
      dragStartRectRef.current = startRect;
      const collapsedIds = new Set(
        flowNodes
          .filter((candidate) => !!(candidate.data as { collapsed?: boolean })?.collapsed)
          .map((candidate) => candidate.id),
      );
      const cells: StudioCell[] = [...cellsRef.current.entries()]
        .filter(([id]) => !collapsedIds.has(id))
        .map(([id, rect]) => ({ id, rect }));
      const startCellId = cellAtPoint(
        cells,
        startRect.x + startRect.w / 2,
        startRect.y + startRect.h / 2,
      );
      const next = { draggedId: node.id, startCellId, cells, hoverId: null, hoverOccupied: false };
      cellDragRef.current = next;
      setCellDrag(next);
    },
    [cellDragRef, cellsRef, dragStartRectRef, layoutUnlocked, maximizedId, rf, setCellDrag],
  );

  const onNodeDrag = useCallback(
    (_event: unknown, node: Node) => {
      if (seamsRef.current.length > 0) {
        const touchesSeam = seamsRef.current.some(
          (seam) => seam.sourceId === node.id || seam.targetId === node.id,
        );
        if (touchesSeam) {
          const home = cellsRef.current.get(node.id);
          if (
            home &&
            (Math.abs(node.position.x - home.x) > 8 || Math.abs(node.position.y - home.y) > 8)
          ) {
            partSeamsForNode(node.id);
          }
          if (!layoutUnlocked) return;
        }
      }
      const drag = cellDragRef.current;
      if (!drag || drag.draggedId !== node.id) return;
      const width = node.width ?? node.measured?.width ?? 0;
      const height = node.height ?? node.measured?.height ?? 0;
      const hit = cellAtPoint(
        drag.cells,
        node.position.x + width / 2,
        node.position.y + height / 2,
      );
      const hoverId = hit === drag.startCellId ? null : hit;
      const hoverCell = hoverId ? drag.cells.find((cell) => cell.id === hoverId) : undefined;
      const hoverOccupied =
        !!hoverCell &&
        !!cellOccupant(
          rf
            .getNodes()
            .filter(
              (candidate) =>
                !candidate.hidden && !(candidate.data as { collapsed?: boolean })?.collapsed,
            ),
          hoverCell.rect,
          node.id,
        );
      if (drag.hoverId !== hoverId || drag.hoverOccupied !== hoverOccupied) {
        const next = { ...drag, hoverId, hoverOccupied };
        cellDragRef.current = next;
        setCellDrag(next);
      }
    },
    [cellDragRef, cellsRef, layoutUnlocked, partSeamsForNode, rf, seamsRef, setCellDrag],
  );

  const onNodeDragStop = useCallback(
    (_event: unknown, node: Node | undefined) => {
      setGuides(null);
      if (node && seamsRef.current.length > 0) {
        const involving = seamsRef.current.filter(
          (seam) => seam.sourceId === node.id || seam.targetId === node.id,
        );
        if (involving.length > 0) {
          const home = cellsRef.current.get(node.id);
          if (home) {
            if (!nearSeamHome(node.position, home)) {
              partSeamsForNode(node.id);
              if (!layoutUnlocked) return;
            } else if (!layoutUnlocked) {
              setNodes((current) => snapNodesToRects(current, [{ id: node.id, rect: home }]));
              relockSeamsForNode(node.id, true);
              return;
            } else {
              relockSeamsForNode(node.id, true);
            }
          }
        }
      }
      const drag = cellDragRef.current;
      const startRect = dragStartRectRef.current;
      cellDragRef.current = null;
      dragStartRectRef.current = null;
      setCellDrag(null);
      if (!drag || !node || drag.draggedId !== node.id || !drag.hoverId || !startRect) return;
      const cell = drag.cells.find((candidate) => candidate.id === drag.hoverId);
      if (!cell) return;
      setNodes((current) => {
        const occupant = cellOccupant(
          current.filter(
            (candidate) =>
              !candidate.hidden && !(candidate.data as { collapsed?: boolean })?.collapsed,
          ),
          cell.rect,
          node.id,
        );
        if (!occupant) return snapNodeToRect(current, node.id, cell.rect);
        const startCell = drag.startCellId
          ? drag.cells.find((candidate) => candidate.id === drag.startCellId)
          : undefined;
        if (!startCell) return swapNodeRects(current, node.id, occupant.id, startRect);
        return snapNodeToRect(
          snapNodeToRect(current, node.id, cell.rect),
          occupant.id,
          startCell.rect,
        );
      });
    },
    [
      cellDragRef,
      cellsRef,
      dragStartRectRef,
      layoutUnlocked,
      partSeamsForNode,
      relockSeamsForNode,
      seamsRef,
      setCellDrag,
      setGuides,
      setNodes,
    ],
  );

  return {
    onNodesChangeGuarded,
    onBeforeDelete,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
  };
}
