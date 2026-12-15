import {
  dualInterlockJoints,
  puzzleHandleId,
  type PuzzleJoint,
} from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import type { BentoRect } from './studioBento';
import { flushVerticalPair, type PuzzleSeamEntry } from './studioPuzzleSeam';

export interface WidgetVerticalLock {
  /** Flow node id that owns the bottom tab (problem / workspace). */
  sourceId: string;
  /** Widget that receives the top socket. */
  targetId: string;
  sourceRect: BentoRect;
  targetRect: BentoRect;
}

/**
 * Vertical locks for a bottom mosaic widget (historically Notes):
 * - Side-by-side: widget under brief/problem (workspace stays full height).
 * - Stacked / brief hidden: widget docks under workspace.
 */
export function widgetVerticalLocks(opts: {
  visibleWidgets: readonly string[];
  rects: Map<string, BentoRect>;
  wsRect: BentoRect | null;
  problemRect?: BentoRect | null;
  /** Actual flow id for the side column (`problem`). */
  problemNodeId?: string | null;
  /** When false, skip hero→widget fallback (hero collapsed / maximized). */
  workspaceEnabled: boolean;
  /** When false, skip problem↔widget (side collapsed / maximized / absent). */
  problemEnabled: boolean;
}): WidgetVerticalLock[] {
  const {
    visibleWidgets,
    rects,
    wsRect,
    problemRect = null,
    problemNodeId = null,
    workspaceEnabled,
    problemEnabled,
  } = opts;
  const locks: WidgetVerticalLock[] = [];
  const notes = visibleWidgets.includes('notes') ? rects.get('notes') : undefined;
  if (!notes) return locks;

  // Side-by-side: shared top edge (hero may be taller than the brief).
  const sideBySide = !!problemRect && !!wsRect && Math.abs(problemRect.y - wsRect.y) <= 1;

  const notesLockedToProblem = !!problemEnabled && sideBySide && !!problemRect && !!problemNodeId;
  if (notesLockedToProblem && problemRect && problemNodeId) {
    locks.push({
      sourceId: problemNodeId,
      targetId: 'notes',
      sourceRect: problemRect,
      targetRect: notes,
    });
  } else if (workspaceEnabled && wsRect) {
    locks.push({
      sourceId: 'workspace',
      targetId: 'notes',
      sourceRect: wsRect,
      targetRect: notes,
    });
  }

  return locks;
}

export interface WidgetPuzzlePlan {
  /** Joints per node id (widgets + problem/workspace bottom tabs). */
  jointsById: Map<string, PuzzleJoint[]>;
  /** Seams to register (vertical column locks only). */
  seams: PuzzleSeamEntry[];
}

function pushJoint(map: Map<string, PuzzleJoint[]>, id: string, joint: PuzzleJoint): void {
  const list = map.get(id) ?? [];
  list.push(joint);
  map.set(id, list);
}

/**
 * Dock bottom widgets under their column parent. Mutates widget rects and locked
 * parent rects in place. Caller passes the stage allowlist (currently empty).
 */
export function planWidgetPuzzle(opts: {
  visibleWidgets: readonly string[];
  rects: Map<string, BentoRect>;
  wsRect: BentoRect | null;
  problemRect?: BentoRect | null;
  problemNodeId?: string | null;
  /** When false, skip all vertical locks (maximize). */
  verticalEnabled: boolean;
  /** Hero not collapsed — widget can dock under workspace when stacked. */
  workspaceEnabled?: boolean;
  /** Side column not collapsed — widget can dock under problem. */
  problemEnabled?: boolean;
}): WidgetPuzzlePlan {
  const {
    visibleWidgets,
    rects,
    wsRect,
    problemRect = null,
    problemNodeId = null,
    verticalEnabled,
    workspaceEnabled = true,
    problemEnabled = true,
  } = opts;
  const jointsById = new Map<string, PuzzleJoint[]>();
  const seams: PuzzleSeamEntry[] = [];

  if (verticalEnabled) {
    const locks = widgetVerticalLocks({
      visibleWidgets,
      rects,
      wsRect,
      problemRect,
      problemNodeId,
      workspaceEnabled,
      problemEnabled,
    });
    for (const lock of locks) {
      const { topOffsets, bottomOffsets } = flushVerticalPair(lock.sourceRect, lock.targetRect);
      // Panel-local dual locks so each piece's joints sit on its own edge.
      const sourceJoints = dualInterlockJoints('bottom', 'top', topOffsets).source;
      const targetJoints = dualInterlockJoints('bottom', 'top', bottomOffsets).target;
      for (const joint of sourceJoints) pushJoint(jointsById, lock.sourceId, joint);
      for (const joint of targetJoints) pushJoint(jointsById, lock.targetId, joint);
      seams.push({
        id: `widget-v:${lock.sourceId}->${lock.targetId}`,
        sourceId: lock.sourceId,
        targetId: lock.targetId,
        sourceHandle: puzzleHandleId('tab', 'bottom'),
        targetHandle: puzzleHandleId('socket', 'top'),
        docked: true,
      });
    }
  }

  return { jointsById, seams };
}
