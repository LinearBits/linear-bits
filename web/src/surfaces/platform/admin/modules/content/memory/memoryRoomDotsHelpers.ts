import { clampMemoryRoomPercent } from '@/lib/memory/memoryRoomAnnotations';
import { type AdminMemoryRoomPlacement } from './memoryRoomsApi';

export type Point = Readonly<{ x: number; y: number }>;

/** Draft coordinates by fact id. A fact absent here keeps the scene's own dot. */
export type PlacementDraft = Readonly<Record<string, Point>>;

/** Arrow key → direction, in whole percentage points before the Shift divisor. */
export const NUDGE: Readonly<Record<string, Point>> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

export const COARSE_STEP = 1;
export const FINE_STEP = 0.1;

/** Fallback box shape for a plate whose dimensions are not known yet. */
export const FALLBACK_ASPECT: Point = { x: 16, y: 9 };

/**
 * One decimal place, clamped to the plate.
 *
 * On a 1600px-wide painting 0.1% is under two pixels — finer than an operator
 * can aim and finer than the dot itself, so anything past it is a record of a
 * trembling hand rather than a reading of the picture.
 */
export function roundPercent(value: number): number {
  return clampMemoryRoomPercent(value);
}

export function formatPoint(point: Point): string {
  return `${point.x.toFixed(1)}%, ${point.y.toFixed(1)}%`;
}

/** Draft → the write payload's array, in the scene's own read-path order. */
export function toPlacementList(
  facts: readonly { id: string }[],
  placements: PlacementDraft,
): AdminMemoryRoomPlacement[] {
  const list: AdminMemoryRoomPlacement[] = [];
  for (const fact of facts) {
    const point = placements[fact.id];
    if (point) list.push({ factId: fact.id, x: point.x, y: point.y });
  }
  return list;
}

export function fromPlacementList(placements: readonly AdminMemoryRoomPlacement[]): PlacementDraft {
  const draft: Record<string, Point> = {};
  for (const placement of placements) {
    draft[placement.factId] = { x: placement.x, y: placement.y };
  }
  return draft;
}

/** Order-independent identity for a placement set, for the dirty check. */
export function placementsKey(placements: readonly AdminMemoryRoomPlacement[]): string {
  return JSON.stringify(
    [...placements]
      .sort((a, b) => a.factId.localeCompare(b.factId))
      .map((placement) => [placement.factId, placement.x, placement.y]),
  );
}
