import { dualSeamOffsets } from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import type { BentoRect } from './studioBento';

/** Dropping a dragged piece within this range of home snaps it back into the seam. */
export const SEAM_SNAP_DISTANCE = 72;

/** One dockable jigsaw seam between two studio nodes. */
export interface PuzzleSeamEntry {
  id: string;
  sourceId: string;
  targetId: string;
  sourceHandle?: string;
  targetHandle?: string;
  /** Canonical home is flush (tab nested); false means parted / show the edge. */
  docked: boolean;
}

/** True when a node position is close enough to its home cell to snap. */
export function nearSeamHome(
  position: { x: number; y: number },
  home: BentoRect,
  distance = SEAM_SNAP_DISTANCE,
): boolean {
  return Math.abs(position.x - home.x) <= distance && Math.abs(position.y - home.y) <= distance;
}

/**
 * Landscape: collapse the bento gap so the tabs nest in the sockets.
 * Portrait: collapse the vertical gap the same way (flush dock).
 * Mutates `wsRect` in place. Returns whether the canonical home is docked
 * and the dual lock centers along the shared seam.
 */
export function applyPuzzleSeamLayout(
  sideRect: BentoRect,
  wsRect: BentoRect,
): { docked: boolean; seamOffsets: [number, number] } {
  if (wsRect.x > sideRect.x) {
    const seamX = sideRect.x + sideRect.w;
    wsRect.w = wsRect.x + wsRect.w - seamX;
    wsRect.x = seamX;
    return { docked: true, seamOffsets: dualSeamOffsets(Math.min(sideRect.h, wsRect.h)) };
  }
  if (wsRect.y > sideRect.y) {
    const seamY = sideRect.y + sideRect.h;
    wsRect.h = wsRect.y + wsRect.h - seamY;
    wsRect.y = seamY;
    return { docked: true, seamOffsets: dualSeamOffsets(Math.min(sideRect.w, wsRect.w)) };
  }
  return { docked: false, seamOffsets: dualSeamOffsets(Math.min(sideRect.h, wsRect.h) || 200) };
}

/**
 * Expand `top` downward so its bottom edge meets `bottom`'s top (flush dock).
 * Mutates `top` in place. Dual offsets align both locks on the horizontal
 * overlap (so a brief→Notes lock stays column-centered).
 */
export function flushVerticalPair(
  top: BentoRect,
  bottom: BentoRect,
): { topOffsets: [number, number]; bottomOffsets: [number, number] } {
  const seamY = bottom.y;
  top.h = Math.max(80, seamY - top.y);
  const overlapLeft = Math.max(top.x, bottom.x);
  const overlapRight = Math.min(top.x + top.w, bottom.x + bottom.w);
  const overlapW = Math.max(0, overlapRight - overlapLeft);
  const local = dualSeamOffsets(overlapW > 0 ? overlapW : Math.min(top.w, bottom.w));
  const topBase = overlapW > 0 ? overlapLeft - top.x : 0;
  const bottomBase = overlapW > 0 ? overlapLeft - bottom.x : 0;
  return {
    topOffsets: [
      Math.max(0, Math.round(topBase + local[0])),
      Math.max(0, Math.round(topBase + local[1])),
    ],
    bottomOffsets: [
      Math.max(0, Math.round(bottomBase + local[0])),
      Math.max(0, Math.round(bottomBase + local[1])),
    ],
  };
}
