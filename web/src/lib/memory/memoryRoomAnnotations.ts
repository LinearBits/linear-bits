/**
 * Operator-placed dots on a memory-room plate.
 *
 * The room SPEC says what is in the room; it cannot say where in a given
 * painting each thing ended up. Those coordinates are the one part of a decode
 * nobody can derive — someone has to look at the plate — so they live in the
 * database rather than in generated content, keyed by the plate revision they
 * were placed against. A republished painting therefore does not inherit dots
 * that were placed on the old one.
 *
 * Same shape as `memoryRoomOverrides`: a pure in-memory map with no I/O of its
 * own, seeded at boot from the public mirror by
 * `src/shell/config/loadMemoryRoomAnnotations.ts`. `lib` cannot reach `platform`
 * to fetch, and that separation is what keeps this module testable.
 */

import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { bumpMemoryRoomOverlays } from './memoryRoomOverlayStore';

export type MemoryRoomHotspotPlacement = Readonly<{
  /** Fact id from the room spec this dot points at. */
  factId: string;
  /** Percentage across the plate, 0–100. */
  x: number;
  /** Percentage down the plate, 0–100. */
  y: number;
}>;

/** True when a coordinate sits on the plate rather than off the frame. */
export function isMemoryRoomPercentOnPlate(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

/**
 * One decimal place, clamped to the plate. On a 1600px-wide painting 0.1% is
 * under two pixels — finer than an operator can aim.
 */
export function clampMemoryRoomPercent(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

export type MemoryRoomAnnotation = Readonly<{
  itemId: string;
  roomId: string;
  /**
   * The immutable published asset key the placements were made against. A
   * mismatch means the painting has been re-rendered since, so the coordinates
   * describe a picture nobody is looking at any more.
   */
  assetKey: string;
  placements: readonly MemoryRoomHotspotPlacement[];
  /** Grammar generation of the spec the fact ids belong to. */
  specGrammar: string;
  /** True once an operator has confirmed the plate matches the spec. */
  plateAligned: boolean;
  note: string | null;
}>;

function key(itemId: string, roomId: string): string {
  return `${itemId}\0${roomId}`;
}

interface MemoryRoomAnnotationsState {
  annotationsByRoom: Map<string, MemoryRoomAnnotation>;
}

const MEMORY_ROOM_ANNOTATIONS_TOKEN = createRuntimeToken<MemoryRoomAnnotationsState>(
  'lib/memory/memoryRoomAnnotations',
);

function annotationsState(runtime: AppRuntime): MemoryRoomAnnotationsState {
  return runtime.get(MEMORY_ROOM_ANNOTATIONS_TOKEN, () => ({
    annotationsByRoom: new Map(),
  }));
}

function indexAnnotations(
  rows: readonly MemoryRoomAnnotation[],
): Map<string, MemoryRoomAnnotation> {
  const byRoom = new Map<string, MemoryRoomAnnotation>();
  for (const row of rows) byRoom.set(key(row.itemId, row.roomId), row);
  return byRoom;
}

function memoryRoomAnnotation(
  itemId: string,
  roomId: string,
  runtime: AppRuntime = currentAppRuntime(),
): MemoryRoomAnnotation | undefined {
  return annotationsState(runtime).annotationsByRoom.get(key(itemId, roomId));
}

/**
 * Placements for a room, as `{ factId: {x, y} }`, but ONLY when they were made
 * against the painting currently published.
 *
 * Returning stale coordinates would be worse than returning none: a dot in the
 * wrong place still looks authoritative.
 */
export function memoryRoomPlacements(
  itemId: string,
  roomId: string,
  assetKey: string | undefined,
  runtime: AppRuntime = currentAppRuntime(),
):
  | Readonly<{
      placements: Readonly<Record<string, { x: number; y: number }>>;
      plateAligned: boolean;
    }>
  | undefined {
  const row = memoryRoomAnnotation(itemId, roomId, runtime);
  if (!row || !assetKey || row.assetKey !== assetKey || !row.placements.length) return undefined;
  const placements: Record<string, { x: number; y: number }> = {};
  for (const placement of row.placements) {
    placements[placement.factId] = { x: placement.x, y: placement.y };
  }
  // `plateAligned` travels WITH the placements: it is the operator's separate
  // verdict that this painting matches the spec, and it is only meaningful for
  // the plate revision the coordinates were read off — which is the revision
  // this function has just checked.
  return { placements, plateAligned: row.plateAligned };
}

/** Replace the whole annotation map. Called by the boot loader after a fetch. */
export function setMemoryRoomAnnotations(
  rows: readonly MemoryRoomAnnotation[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  annotationsState(runtime).annotationsByRoom = indexAnnotations(rows);
  bumpMemoryRoomOverlays(runtime);
}
