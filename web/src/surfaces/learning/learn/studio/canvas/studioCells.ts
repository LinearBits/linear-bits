import type { BentoRect } from './studioBento';

/**
 * Cell-level drag interactions for the studio mosaic. The bento pass lays every
 * panel into a "home cell"; while a panel drags we hit-test its center against
 * those cells so dropping onto a sibling swaps the two panels' geometry.
 */

export interface StudioCell {
  id: string;
  rect: BentoRect;
}

/** Id of the cell containing the point, or null when the point is in a gap. */
export function cellAtPoint(cells: Iterable<StudioCell>, x: number, y: number): string | null {
  for (const cell of cells) {
    const { rect } = cell;
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      return cell.id;
    }
  }
  return null;
}

interface RectNode {
  id: string;
  position: { x: number; y: number };
  width?: number | undefined;
  height?: number | undefined;
}

/**
 * Node whose center sits inside `rect` — the cell's current occupant. Custom
 * layouts move panels off their home cells, so occupancy is geometric, not
 * id-keyed. Returns null for an empty cell.
 */
export function cellOccupant<T extends RectNode>(
  nodes: T[],
  rect: BentoRect,
  excludeId: string,
): T | null {
  for (const node of nodes) {
    if (node.id === excludeId) continue;
    const cx = node.position.x + (node.width ?? 0) / 2;
    const cy = node.position.y + (node.height ?? 0) / 2;
    if (cx >= rect.x && cx <= rect.x + rect.w && cy >= rect.y && cy <= rect.y + rect.h) {
      return node;
    }
  }
  return null;
}

/** Snap one node's geometry to a cell rect, leaving the rest untouched. */
export function snapNodeToRect<T extends RectNode>(nodes: T[], id: string, rect: BentoRect): T[] {
  return nodes.map((node) =>
    node.id === id
      ? { ...node, position: { x: rect.x, y: rect.y }, width: rect.w, height: rect.h }
      : node,
  );
}

/** Snap several nodes to home cells in one pass (puzzle seam re-lock). */
export function snapNodesToRects<T extends RectNode>(
  nodes: T[],
  homes: Iterable<{ id: string; rect: BentoRect }>,
): T[] {
  const byId = new Map<string, BentoRect>();
  for (const home of homes) byId.set(home.id, home.rect);
  if (byId.size === 0) return nodes;
  return nodes.map((node) => {
    const rect = byId.get(node.id);
    return rect
      ? { ...node, position: { x: rect.x, y: rect.y }, width: rect.w, height: rect.h }
      : node;
  });
}

/**
 * Swap geometry between the dragged node and the node whose cell it was dropped
 * on: the dragged node takes the target's current rect, the target takes the
 * dragged node's pre-drag rect. Other nodes are untouched.
 */
export function swapNodeRects<T extends RectNode>(
  nodes: T[],
  draggedId: string,
  targetId: string,
  draggedStartRect: BentoRect,
): T[] {
  if (draggedId === targetId) return nodes;
  const target = nodes.find((node) => node.id === targetId);
  if (!target) return nodes;
  const targetRect: BentoRect = {
    x: target.position.x,
    y: target.position.y,
    w: target.width ?? 0,
    h: target.height ?? 0,
  };
  return nodes.map((node) => {
    if (node.id === draggedId) {
      return {
        ...node,
        position: { x: targetRect.x, y: targetRect.y },
        ...(targetRect.w > 0 ? { width: targetRect.w } : {}),
        ...(targetRect.h > 0 ? { height: targetRect.h } : {}),
      };
    }
    if (node.id === targetId) {
      return {
        ...node,
        position: { x: draggedStartRect.x, y: draggedStartRect.y },
        ...(draggedStartRect.w > 0 ? { width: draggedStartRect.w } : {}),
        ...(draggedStartRect.h > 0 ? { height: draggedStartRect.h } : {}),
      };
    }
    return node;
  });
}
