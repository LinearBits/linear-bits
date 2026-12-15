import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  isMemoryRoomPublishStatus,
  memoryRoomHiddenFor,
  type MemoryRoomPublishStatus,
} from '@/lib/memory/memoryRoomPublishStatus';

export {
  MEMORY_ROOM_PUBLISH_STATUSES,
  MEMORY_ROOM_STATUS_ACTION,
  MEMORY_ROOM_STATUS_LABEL,
  memoryRoomHiddenFor,
  validateMemoryRoomReason,
  type MemoryRoomPublishStatus,
} from '@/lib/memory/memoryRoomPublishStatus';

export type AdminMemoryRoomOverride = {
  itemId: string;
  roomId: string;
  publishStatus: MemoryRoomPublishStatus;
  /** Operator note carried with the current status; internal, never shown to learners. */
  statusNote: string | null;
  statusChangedAt: string;
  /** Derived from `publishStatus` server-side; kept for the learner-facing mirror. */
  hidden: boolean;
  isDefault: boolean;
  sortOrder: number | null;
  version: number;
  updatedAt: string;
  updatedBy: string | null;
};

export type AdminMemoryRoomWrite = {
  roomId: string;
  publishStatus: MemoryRoomPublishStatus;
  statusNote: string | null;
  isDefault: boolean;
  sortOrder: number | null;
  expectedVersion: number;
};

/**
 * A status this build does not know reads as `unpublished`, never `published`:
 * guessing "live" for an unrecognized state would show an operator a room as
 * reaching learners when the server is withholding it.
 */
function normalizeOverride(row: AdminMemoryRoomOverride): AdminMemoryRoomOverride {
  const publishStatus = isMemoryRoomPublishStatus(row.publishStatus)
    ? row.publishStatus
    : 'unpublished';
  return { ...row, publishStatus, hidden: memoryRoomHiddenFor(publishStatus) };
}

export async function fetchAdminMemoryRoomOverrides(): Promise<AdminMemoryRoomOverride[]> {
  const res = await platformFetchStatus<{ overrides: AdminMemoryRoomOverride[] }>(
    '/api/admin/memory-rooms',
  );
  if (!res.ok) throw new Error(res.error);
  return Array.isArray(res.data.overrides) ? res.data.overrides.map(normalizeOverride) : [];
}

export async function saveAdminMemoryRoomOverrides(
  itemId: string,
  rooms: AdminMemoryRoomWrite[],
  reason: string,
) {
  const res = await platformAuthRequest<{ overrides: AdminMemoryRoomOverride[] }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}`,
    { method: 'PUT', body: JSON.stringify({ rooms, reason }) },
  );
  if (!res.ok) return res;
  return {
    ...res,
    data: {
      overrides: Array.isArray(res.data.overrides) ? res.data.overrides.map(normalizeOverride) : [],
    },
  };
}

/**
 * Move one room through the lifecycle without submitting the item's whole
 * gallery — what the review desk acts through, and what makes the audit log
 * read `publish`/`review`/`unpublish` instead of a generic `update`.
 */
export async function setAdminMemoryRoomPublishStatus(
  itemId: string,
  roomId: string,
  input: {
    publishStatus: MemoryRoomPublishStatus;
    statusNote: string | null;
    reason: string;
    expectedVersion: number;
  },
) {
  const res = await platformAuthRequest<{ override: AdminMemoryRoomOverride }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}/${encodeURIComponent(roomId)}/status`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  if (!res.ok || !res.data.override) return res;
  return { ...res, data: { override: normalizeOverride(res.data.override) } };
}

/**
 * Clear every override for an item. The operator's reason is written to the
 * audit log, and the server answers 409 when the item's rows no longer match
 * the versions the panel acted on.
 */
export function resetAdminMemoryRoomOverrides(
  itemId: string,
  input: { reason: string; expectedVersions: Record<string, number> },
) {
  return platformAuthRequest<{ ok: boolean }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}`,
    { method: 'DELETE', body: JSON.stringify(input) },
  );
}

/**
 * Operator-placed decode dots on one plate.
 *
 * The room SPEC says what is in the room; nothing derivable says where in a
 * given painting each thing ended up. Someone has to look at the plate, which
 * is why these coordinates are authored here rather than generated.
 */
export type AdminMemoryRoomPlacement = {
  /** Fact id from the room spec this dot points at. */
  factId: string;
  /** Percentage across the plate, 0-100. */
  x: number;
  /** Percentage down the plate, 0-100. */
  y: number;
};

export type AdminMemoryRoomAnnotation = {
  itemId: string;
  roomId: string;
  /**
   * The immutable, content-hashed catalog key of the exact plate these
   * coordinates were read off. Part of the row's identity: a republished
   * painting gets a new key and therefore starts with no dots, because a dot in
   * the wrong place still looks authoritative.
   */
  assetKey: string;
  placements: AdminMemoryRoomPlacement[];
  specGrammar: string;
  plateAligned: boolean;
  /** Internal note about this plate; withheld from the learner-facing mirror. */
  note: string | null;
  version: number;
  updatedAt: string;
  updatedBy: string | null;
};

export type AdminMemoryRoomAnnotationWrite = {
  assetKey: string;
  placements: AdminMemoryRoomPlacement[];
  specGrammar: string;
  plateAligned: boolean;
  note: string | null;
  reason: string;
  /** 0 means "no row for this plate revision yet". */
  expectedVersion: number;
};

function normalizeAnnotation(row: AdminMemoryRoomAnnotation): AdminMemoryRoomAnnotation {
  return {
    ...row,
    placements: Array.isArray(row.placements) ? row.placements : [],
    note: row.note ?? null,
    plateAligned: row.plateAligned === true,
  };
}

/**
 * Every plate revision, not just the current one — the rows an operator needs
 * to see are precisely the ones a re-render orphaned. The public mirror carries
 * neither `version` nor `note`, so a CAS write has to read from here.
 */
export async function fetchAdminMemoryRoomAnnotations(): Promise<AdminMemoryRoomAnnotation[]> {
  const res = await platformFetchStatus<{ annotations: AdminMemoryRoomAnnotation[] }>(
    '/api/admin/memory-rooms/annotations',
  );
  if (!res.ok) throw new Error(res.error);
  return Array.isArray(res.data.annotations) ? res.data.annotations.map(normalizeAnnotation) : [];
}

export function saveAdminMemoryRoomAnnotations(
  itemId: string,
  roomId: string,
  input: AdminMemoryRoomAnnotationWrite,
) {
  return platformAuthRequest<{ annotation: AdminMemoryRoomAnnotation }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}/${encodeURIComponent(roomId)}/annotations`,
    { method: 'PUT', body: JSON.stringify(input) },
  );
}

/**
 * Clear a room's dots — every plate revision of them.
 *
 * The reason rides in the query string because a DELETE has no body to carry
 * it, and this destroys work nobody can regenerate, so it is audited exactly
 * like a write.
 */
export function clearAdminMemoryRoomAnnotations(itemId: string, roomId: string, reason: string) {
  return platformAuthRequest<{ ok: boolean }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}/${encodeURIComponent(roomId)}/annotations?reason=${encodeURIComponent(reason)}`,
    { method: 'DELETE' },
  );
}
