import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { type NodeChange, type OnNodeDrag } from '@xyflow/react';
import { useBoardUpdateNodeInternals } from '@/surfaces/collaboration/board';
import type { CanvasMode } from '@/core';
import {
  createAnimationFrameScheduler,
  type AnimationFrameScheduler,
} from '@/lib/performance/animationFrameScheduler';
import type { Role } from '@/surfaces/collaboration/realtime';
import {
  channelFor,
  reorderedColumnIds,
  type ConsolePreset,
} from '@/surfaces/career/interview/console';
import { canMoveCanvasNodes } from '@/surfaces/collaboration/collab/protocol/subdocPermissions';
import { getHelperLines, type AlignmentGuides } from '../layout/alignmentGuides';
import { isDockedProblemBoard } from '../layout/layoutAlgorithms';
import {
  assignNodeToSlot,
  findLayoutSlotAtPoint,
  relayoutHostSlots,
  unparentOnHostDelete,
} from '../layout/layoutSlots';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { setLayoutDropTarget } from '../layout/layoutDropState';
import { CONSOLE_COL_EPS, consoleDropSlot } from '../consoleColumnTarget';
import type { PanelFlowNode, PanelNodeData } from '../nodes';

export interface ConsoleCell {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Which edge of the target card the dragged panel snaps against. */
  edge: 'before' | 'after';
  /** The drop moves the panel into another column. */
  cross: boolean;
}

export interface UseCanvasNodeInteractionOptions {
  snap: boolean;
  lock: boolean;
  mode: CanvasMode;
  isInterviewCanvas: boolean;
  present: boolean;
  consoleMode: boolean;
  resolvedPreset: ConsolePreset;
  nodesForGuidesRef: MutableRefObject<PanelFlowNode[]>;
  onNodesChange: (changes: NodeChange<PanelFlowNode>[]) => void;
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setAlignGuides: Dispatch<SetStateAction<AlignmentGuides | null>>;
  screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
  applyConsoleLayout: (preset?: ConsolePreset, animate?: boolean) => void;
  applyConsoleLayoutRef: MutableRefObject<(preset?: ConsolePreset, animate?: boolean) => void>;
  focusNode: (id: string) => void;
  workspaceSession: unknown;
  collab: {
    isCollaborating: boolean;
    role: Role | null;
    broadcastDrag: (id: string, x: number, y: number) => void;
  };
}

/**
 * Node change guarding (align guides + slot relayout), console/freeform drag,
 * and console-aware focus. Selection is broadcast by useCanvasDocSync's
 * selection-key effect — one source, so a click never sends two ops.
 */
export function useCanvasNodeInteraction({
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
}: UseCanvasNodeInteractionOptions) {
  const runtime = useAppRuntime();
  const updateNodeInternals = useBoardUpdateNodeInternals();
  // Remember which docked column a console panel started in: a drop over a card
  // in another column moves the panel there; drawing and code stay home.
  const dragStartColXRef = useRef<number | null>(null);
  const [consoleDropCell, setConsoleDropCell] = useState<ConsoleCell | null>(null);

  const handleNodesChange = useCallback(
    (changes: NodeChange<PanelFlowNode>[]) => {
      let removeSet: Set<string> | null = null;
      let posChange: Extract<NodeChange<PanelFlowNode>, { type: 'position' }> | null = null;
      let posChangeCount = 0;
      let hasDragStop = false;
      let relayoutIds: Set<string> | null = null;

      for (const c of changes) {
        if (c.type === 'remove') {
          if (!removeSet) removeSet = new Set();
          removeSet.add(c.id);
        } else if (c.type === 'position') {
          if (c.dragging === true && c.position) {
            posChange = c as Extract<NodeChange<PanelFlowNode>, { type: 'position' }>;
            posChangeCount++;
          } else if (c.dragging === false) {
            hasDragStop = true;
          }
        } else if (c.type === 'dimensions') {
          if (!relayoutIds) relayoutIds = new Set();
          relayoutIds.add(c.id);
        }
      }

      if (removeSet) {
        setNodes((nds) => unparentOnHostDelete(nds, removeSet!));
      }

      // Magnetic alignment: for a lone dragging node, snap its position to other
      // nodes' edges/centers and surface the guide lines. Multi-node drags and
      // grid-snapped drags are left to their own behavior.
      if (!snap && posChangeCount === 1 && posChange) {
        const dragged = nodesForGuidesRef.current.find((n) => n.id === posChange.id);
        if (!dragged?.data?.locked) {
          const helper = getHelperLines(posChange, nodesForGuidesRef.current);
          if (posChange.position) {
            if (helper.x != null) posChange.position.x = helper.x;
            if (helper.y != null) posChange.position.y = helper.y;
          }
          setAlignGuides(
            helper.guides.vertical.length || helper.guides.horizontal.length ? helper.guides : null,
          );
        }
      } else if (hasDragStop) {
        setAlignGuides(null);
      }

      onNodesChange(changes);
      // snapFill is sticky "explicit height" mode: drags keep the tiled size and
      // NodeResizer edits track through it, so only hosts need slot relayout here.
      if (!relayoutIds) return;
      setNodes((nds) => {
        let next = nds;
        let changed = false;
        for (const id of relayoutIds!) {
          const host = next.find((n) => n.id === id);
          if (host?.data.layoutSlots?.some(Boolean)) {
            next = relayoutHostSlots(next, id);
            changed = true;
          }
        }
        return changed ? next : nds;
      });
    },
    [onNodesChange, setNodes, snap, nodesForGuidesRef, setAlignGuides],
  );

  // `findLayoutSlotAtPoint` calls `document.elementsFromPoint`, which forces a
  // synchronous style + layout flush and a full hit-test of the element stack.
  // React Flow fires `onNodeDrag` once per pointermove (~120/s), so probe at
  // most once a frame and let the newest sample win — the intermediate ones
  // only ever produced a drop target that was replaced before it painted.
  // Created in the effect, not during render: a cancelled scheduler stays dead,
  // so StrictMode's simulated unmount would otherwise disable the probe for good.
  const slotProbePoint = useRef<{ x: number; y: number } | null>(null);
  const slotProbe = useRef<AnimationFrameScheduler | null>(null);
  useEffect(() => {
    const probe = createAnimationFrameScheduler(() => {
      const point = slotProbePoint.current;
      if (point) setLayoutDropTarget(runtime, findLayoutSlotAtPoint(point.x, point.y));
    });
    slotProbe.current = probe;
    return () => {
      probe.cancel();
      slotProbe.current = null;
    };
  }, [runtime]);

  const onNodeDragStart = useCallback<OnNodeDrag<PanelFlowNode>>((_e, node) => {
    dragStartColXRef.current = node.position?.x ?? null;
  }, []);

  const { isCollaborating, broadcastDrag } = collab;
  const onNodeDrag = useCallback<OnNodeDrag<PanelFlowNode>>(
    (e, node) => {
      if (lock || mode !== 'visualize') return;
      const clientX = 'clientX' in e ? e.clientX : (e.touches[0]?.clientX ?? 0);
      const clientY = 'clientY' in e ? e.clientY : (e.touches[0]?.clientY ?? 0);
      // Console dock: highlight the sibling cell the panel would snap into.
      if (isInterviewCanvas && !present) {
        const p = screenToFlowPosition({ x: clientX, y: clientY });
        const slot = consoleDropSlot(nodesForGuidesRef.current, node, p, dragStartColXRef.current);
        const next: ConsoleCell | null = slot
          ? {
              x: slot.target.position?.x ?? 0,
              y: slot.target.position?.y ?? 0,
              w: slot.target.width ?? 0,
              h: slot.target.height ?? 0,
              edge: slot.after ? 'after' : 'before',
              cross: slot.crossColumn,
            }
          : null;
        // Fires per pointermove: keep the old object while the slot is unchanged
        // so the stage does not re-render on every move over the same card.
        setConsoleDropCell((prev) =>
          prev &&
          next &&
          prev.x === next.x &&
          prev.y === next.y &&
          prev.w === next.w &&
          prev.h === next.h &&
          prev.edge === next.edge &&
          prev.cross === next.cross
            ? prev
            : next,
        );
      } else {
        slotProbePoint.current = { x: clientX, y: clientY };
        slotProbe.current?.schedule();
      }
      // Stream live positions so collaborators see the node move in real time
      // (throttled per-kind inside the provider).
      if (isCollaborating && node) {
        broadcastDrag(node.id, node.position.x, node.position.y);
      }
    },
    [
      lock,
      mode,
      isCollaborating,
      broadcastDrag,
      isInterviewCanvas,
      present,
      screenToFlowPosition,
      nodesForGuidesRef,
    ],
  );

  const onNodeDragStop = useCallback<OnNodeDrag<PanelFlowNode>>(
    (e, node, dragged) => {
      // Drop the pending probe first: a frame queued by the last pointermove
      // would otherwise land after this and re-raise a target on a finished drag.
      slotProbePoint.current = null;
      setLayoutDropTarget(runtime, null);
      setConsoleDropCell(null);
      setAlignGuides(null);
      if (lock || mode !== 'visualize') return;
      if (
        !canMoveCanvasNodes({
          role: collab.role,
          session: workspaceSession as never,
          isCollaborating: collab.isCollaborating,
        })
      ) {
        return;
      }
      const data = node.data as PanelNodeData | undefined;
      if (data?.locked) return;
      const clientX = 'clientX' in e ? e.clientX : (e.changedTouches[0]?.clientX ?? 0);
      const clientY = 'clientY' in e ? e.clientY : (e.changedTouches[0]?.clientY ?? 0);

      // Console dock: the grid is authoritative — a dropped panel never floats.
      // Drop it beside a card to snap into that slot (in any supporting
      // column); anywhere else it snaps home.
      if (isInterviewCanvas && !present) {
        const p = screenToFlowPosition({ x: clientX, y: clientY });
        const slot = consoleDropSlot(nodesForGuidesRef.current, node, p, dragStartColXRef.current);
        if (slot) {
          const { target, after, crossColumn } = slot;
          const colX = target.position?.x ?? 0;
          const column = nodesForGuidesRef.current
            .filter(
              (n) =>
                !n.hidden &&
                channelFor(n.data?.kind) &&
                Math.abs((n.position?.x ?? -9999) - colX) < CONSOLE_COL_EPS,
            )
            .sort((a, b) => (a.position?.y ?? 0) - (b.position?.y ?? 0));
          const ids = reorderedColumnIds(
            column.map((n) => n.id),
            node.id,
            target.id,
            after,
          );
          const order = new Map(ids.map((id, i) => [id, i] as const));
          // Follow the column's own (template) member, not a visitor, so the
          // panel stays put when another visitor leaves later.
          const anchor =
            column.find((n) => n.id !== node.id && !(n.data as PanelNodeData).dockWith) ?? target;
          setNodes((nds) =>
            nds.map((n) => {
              if (!order.has(n.id)) return n;
              const data: PanelNodeData = {
                ...n.data,
                dockOrder: order.get(n.id)!,
                dockPreset: resolvedPreset,
              };
              if (n.id === node.id && crossColumn) data.dockWith = anchor.id;
              return { ...n, data };
            }),
          );
        }
        requestAnimationFrame(() => applyConsoleLayout());
        return;
      }

      // A hand-moved problem board leaves the docked tiling for good (until Tidy),
      // so the drop survives a refresh instead of being re-tiled away.
      if (isDockedProblemBoard(nodesForGuidesRef.current)) {
        const moved = new Set((dragged?.length ? dragged : [node]).map((n) => n.id));
        setNodes((nds) =>
          nds.map((n) => (moved.has(n.id) ? { ...n, data: { ...n.data, freeform: true } } : n)),
        );
      }

      const hit = findLayoutSlotAtPoint(clientX, clientY);
      if (!hit || hit.hostId === node.id) return;
      setNodes((nds) =>
        assignNodeToSlot(nds as PanelFlowNode[], hit.hostId, hit.slotIndex, node.id),
      );
      // Outside the updater: updaters must stay pure (StrictMode runs them twice).
      requestAnimationFrame(() => {
        updateNodeInternals(hit.hostId);
        updateNodeInternals(node.id);
      });
    },
    [
      runtime,
      lock,
      mode,
      collab.role,
      collab.isCollaborating,
      workspaceSession,
      setNodes,
      updateNodeInternals,
      isInterviewCanvas,
      present,
      screenToFlowPosition,
      applyConsoleLayout,
      resolvedPreset,
      nodesForGuidesRef,
      setAlignGuides,
    ],
  );

  // Console "focus" = maximize the channel (the grid owns geometry); the
  // freeform focus pans/zooms, which would knock the pinned viewport off-grid.
  const menuFocusNode = useCallback(
    (id: string) => {
      if (!consoleMode) {
        focusNode(id);
        return;
      }
      setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          selected: n.id === id,
          data: {
            ...n.data,
            maximized: n.id === id,
            unplugged: n.id === id ? false : (n.data as { unplugged?: boolean }).unplugged,
          },
        })),
      );
      requestAnimationFrame(() => applyConsoleLayoutRef.current());
    },
    [consoleMode, focusNode, setNodes, applyConsoleLayoutRef],
  );

  return {
    consoleDropCell,
    handleNodesChange,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
    menuFocusNode,
  };
}
