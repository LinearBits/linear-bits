import { platformFetchResult } from '@/platform';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  isMemoryRoomPercentOnPlate,
  setMemoryRoomAnnotations,
  type MemoryRoomAnnotation,
  type MemoryRoomHotspotPlacement,
} from '@/lib/memory/memoryRoomAnnotations';

type AnnotationsResponse = { annotations?: unknown };

function toPlacement(value: unknown): MemoryRoomHotspotPlacement | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const factId = typeof row.factId === 'string' ? row.factId.trim() : '';
  const x = Number(row.x);
  const y = Number(row.y);
  // Coordinates outside the plate are the one failure that is worse than no
  // dot at all — a marker pinned to the frame edge reads as a real reading.
  if (!factId || !isMemoryRoomPercentOnPlate(x) || !isMemoryRoomPercentOnPlate(y)) return null;
  return { factId, x, y };
}

function toAnnotation(value: unknown): MemoryRoomAnnotation | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const itemId = typeof row.itemId === 'string' ? row.itemId.trim() : '';
  const roomId = typeof row.roomId === 'string' ? row.roomId.trim() : '';
  const assetKey = typeof row.assetKey === 'string' ? row.assetKey.trim() : '';
  if (!itemId || !roomId || !assetKey) return null;
  const placements = Array.isArray(row.placements)
    ? row.placements
        .map(toPlacement)
        .filter((placement): placement is MemoryRoomHotspotPlacement => Boolean(placement))
    : [];
  return {
    itemId,
    roomId,
    assetKey,
    placements,
    specGrammar: typeof row.specGrammar === 'string' ? row.specGrammar : 'v2.0',
    plateAligned: row.plateAligned === true,
    note: typeof row.note === 'string' && row.note.trim() ? row.note.trim() : null,
  };
}

/**
 * Fetch the public memory-room-annotation mirror once and seed the shared map.
 *
 * Fire-and-forget from boot, exactly like the override mirror: a failure leaves
 * every room's dots at their grammar-derived positions, which is a usable page
 * rather than an empty one. The rows are validated here rather than trusted —
 * this endpoint is unauthenticated and proxy-cached, so it is the widest
 * surface in the feature.
 */
export async function loadMemoryRoomAnnotations(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  try {
    const res = await platformFetchResult<AnnotationsResponse>('/api/memory-room-annotations');
    if (!res.ok || !res.data) return;
    const raw = Array.isArray(res.data.annotations) ? res.data.annotations : [];
    const rows = raw.map(toAnnotation).filter((row): row is MemoryRoomAnnotation => Boolean(row));
    setMemoryRoomAnnotations(rows, runtime);
  } catch {
    // Leave the map as it was: derived dots, clearly labelled as derived.
  }
}
