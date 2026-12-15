import { EMPTY_RESPONSE_ERROR_MESSAGE } from '@linearbits/shared/api';
import type { SyncResult } from '@/lib/network/syncResult';
import { platformFetchResult, platformSyncRequest, type PlatformResult } from './platformClient';

/**
 * REST wrappers for the owner-scoped memory-room study state
 * (backend/internal/domains/learning/learning/memory_room_study_api.go): the learner's own
 * sentence per room, the recall log, and the drill scores.
 *
 * Rows the learner cleared travel as tombstones (`deleted`), stamped with the
 * clear time, so last-write-wins can order a clear against an edit made on
 * another device.
 *
 * The path is spelled out in each call on purpose: learningRouteContract.test.ts
 * pins literal request paths against the Go mux.
 */

export interface MemoryRoomStudyNoteRow {
  itemId: string;
  body: string;
  /** Client write time (ISO); the server merges last-write-wins on it. */
  updatedAt: string;
  deleted?: boolean;
}

export interface MemoryRoomRecallAttemptRow {
  itemId: string;
  /** Epoch millis of the session start — the attempt's identity. */
  at: number;
  grades: ('got' | 'missed' | null)[];
  updatedAt: string;
  deleted?: boolean;
}

export interface MemoryRoomDrillScoreRow {
  itemId: string;
  /** Epoch millis the attempt finished; with `kind`, its identity. */
  at: number;
  kind: 'dots' | 'pairs' | 'blitz';
  score: number;
  rounds: number;
  ms?: number;
}

export interface MemoryRoomStudyRows {
  notes: MemoryRoomStudyNoteRow[];
  recall: MemoryRoomRecallAttemptRow[];
  drills: MemoryRoomDrillScoreRow[];
}

export async function pullMemoryRoomStudy(): Promise<PlatformResult<MemoryRoomStudyRows>> {
  const res = await platformFetchResult<Partial<MemoryRoomStudyRows>>(
    '/api/learning/memory-room-study',
  );
  if (!res.ok) return res;
  const body = res.data;
  // A body missing a section is a dropped read, not an empty account: reading
  // it as empty would let the next replace wipe that section from the device.
  if (
    !body ||
    !Array.isArray(body.notes) ||
    !Array.isArray(body.recall) ||
    !Array.isArray(body.drills)
  ) {
    return { ok: false, status: res.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
  }
  return {
    ok: true,
    status: res.status,
    data: { notes: body.notes, recall: body.recall, drills: body.drills },
  };
}

export async function pushMemoryRoomStudy(
  rows: MemoryRoomStudyRows,
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<unknown>('/api/learning/memory-room-study', {
    method: 'PUT',
    body: JSON.stringify(rows),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}
