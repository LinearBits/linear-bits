import type { AssessmentsPull } from '@linearbits/shared/api/learningRows';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { platformFetchResult, platformSyncRequest, type PlatformResult } from './platformClient';
import {
  deleteStampParam,
  emptyContentReactionCounts,
  GUEST_IMPORT_TIMEOUT_MS,
  listPullResult,
  parseContentReactionSnapshot,
  problemMemoryCardTombstoneRows,
  readTombstoneRows,
  type ActivityDayRow,
  type AssessmentRow,
  type ContentReactionEntityType,
  type ContentReactionId,
  type ContentReactionSnapshot,
  type LessonReadRow,
  type MemoryLanguageProgressResponse,
  type MemoryLanguageProgressRow,
  type MemoryRoomChoiceRow,
  type MemoryScenePreferenceRow,
  type ProblemMemoryCardRow,
  type SyncedRecordCollection,
  type SyncedRecordDeleteRow,
  type SyncedRecordRow,
  type SyncedRecordsBody,
  type TypeAlongProgressRow,
} from './learningApiModels';

/** Idempotent guest→account learner-state import. */
export async function guestImportLearnerState(
  payload: Record<string, unknown>,
  idempotencyKey?: string,
): Promise<SyncResult> {
  return platformSyncRequest('/api/learning/guest-import', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: GUEST_IMPORT_TIMEOUT_MS,
    ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
  });
}

export async function pullMemoryLanguageProgress(
  version: string,
): Promise<PlatformResult<MemoryLanguageProgressResponse>> {
  return platformFetchResult(
    `/api/learning/memory-language-progress?version=${encodeURIComponent(version)}`,
    { cache: 'no-store' },
  );
}

export async function pushMemoryLanguageProgress(
  progress: Pick<MemoryLanguageProgressRow, 'version' | 'completedQuestionIds' | 'revision'>,
  opts: { keepalive?: boolean } = {},
): Promise<PlatformResult<MemoryLanguageProgressResponse>> {
  return platformFetchResult(
    `/api/learning/memory-language-progress?version=${encodeURIComponent(progress.version)}`,
    { method: 'PUT', body: JSON.stringify(progress), keepalive: opts.keepalive ?? false },
  );
}

/** Educator personalization surfaces (content-editor gated on server). */
export async function pullCalibration(): Promise<PlatformResult<Record<string, unknown>>> {
  return platformFetchResult('/api/learning/calibration');
}

export async function pullMisconceptions(
  itemId: string,
): Promise<PlatformResult<Record<string, unknown>>> {
  const id = itemId.trim();
  if (!id) return { ok: false, status: 400, error: 'itemId required' };
  return platformFetchResult(`/api/learning/misconceptions?itemId=${encodeURIComponent(id)}`);
}

export async function pullPrereqAudit(): Promise<PlatformResult<Record<string, unknown>>> {
  return platformFetchResult('/api/learning/prereq-audit');
}

/** Reads plus the server's delete records, as rows carrying `deletedAt`. */
export async function pullReads(): Promise<PlatformResult<LessonReadRow[]>> {
  const res = await platformFetchResult<{ reads: LessonReadRow[] }>('/api/reads');
  return listPullResult(res, (body) =>
    Array.isArray(body.reads) ? [...body.reads, ...readTombstoneRows(body)] : body.reads,
  );
}

export async function pushReads(
  reads: LessonReadRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const result = await platformSyncRequest<{ reads: LessonReadRow[] }>('/api/reads', {
    method: 'PUT',
    body: JSON.stringify({ reads }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
  if (!result.ok) return result;
  const acknowledged = (result.value as { reads?: unknown } | undefined)?.reads;
  const requested = new Set(reads.map((read) => read.itemId));
  if (
    !Array.isArray(acknowledged) ||
    !acknowledged.every(
      (read) =>
        read &&
        typeof read.itemId === 'string' &&
        requested.has(read.itemId) &&
        typeof read.readAt === 'string' &&
        Date.parse(read.readAt) > 0,
    )
  ) {
    return syncFailure(502, 'invalid lesson-read acknowledgement');
  }
  const superseded = readTombstoneRows(result.value).filter((row) => requested.has(row.itemId));
  return { ...result, value: [...(acknowledged as LessonReadRow[]), ...superseded] };
}

export async function deleteRead(itemId: string, deletedAt?: string): Promise<SyncResult> {
  const id = itemId.trim();
  if (!id) return syncFailure(400, 'item id is required');
  const params = new URLSearchParams({ at: deleteStampParam(deletedAt) });
  return platformSyncRequest<{ ok: boolean }>(`/api/reads/${encodeURIComponent(id)}?${params}`, {
    method: 'DELETE',
  });
}

/**
 * Graded checkpoint rows, plus the problems (plugin ids) whose Recall Dojo the
 * server counts toward course completion; their own rows never leave the server.
 */
export async function pullAssessments(): Promise<PlatformResult<AssessmentsPull>> {
  const res = await platformFetchResult<{
    results: AssessmentRow[];
    completedRecallProblemIds?: unknown;
  }>('/api/assessments');
  const rows = listPullResult(res, (body) => body.results);
  if (!rows.ok) return rows;
  const recall = res.ok ? res.data?.completedRecallProblemIds : undefined;
  return {
    ...rows,
    data: {
      results: rows.data ?? [],
      completedRecallProblemIds: Array.isArray(recall)
        ? recall.filter((id): id is string => typeof id === 'string')
        : [],
    },
  };
}

export async function pushAssessments(
  results: AssessmentRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ results: AssessmentRow[] }>('/api/assessments', {
    method: 'PUT',
    body: JSON.stringify({ results }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

export async function pullActivity(): Promise<PlatformResult<ActivityDayRow[]>> {
  const res = await platformFetchResult<{ days: ActivityDayRow[] }>('/api/activity');
  return listPullResult(res, (body) => body.days);
}

export async function pushActivity(
  days: ActivityDayRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ days: ActivityDayRow[] }>('/api/activity', {
    method: 'PUT',
    body: JSON.stringify({ days }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

/* ------------------------------------------------------------- problem memory cards */

/** Cards plus cleared-section records, as rows carrying `deletedSection`. */
export async function pullProblemMemoryCards(): Promise<PlatformResult<ProblemMemoryCardRow[]>> {
  const res = await platformFetchResult<{ cards: ProblemMemoryCardRow[] }>(
    '/api/problem-memory-cards',
  );
  return listPullResult(res, (body) =>
    Array.isArray(body.cards)
      ? [...body.cards, ...problemMemoryCardTombstoneRows(body)]
      : body.cards,
  );
}

/**
 * Clear one section of a memory card on the server. The PUT is upsert-only,
 * so a section left out of it was never cleared there.
 */
export async function deleteProblemMemoryCardSection(
  problemId: string,
  section: 'personal' | 'scene',
  deletedAt?: string,
): Promise<SyncResult> {
  const id = problemId.trim();
  if (!id) return syncFailure(400, 'problem id is required');
  const params = new URLSearchParams({ section, at: deleteStampParam(deletedAt) });
  return platformSyncRequest<{ ok: boolean }>(
    `/api/problem-memory-cards/${encodeURIComponent(id)}?${params}`,
    { method: 'DELETE' },
  );
}

export async function pushProblemMemoryCards(
  cards: ProblemMemoryCardRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ cards: ProblemMemoryCardRow[] }>('/api/problem-memory-cards', {
    method: 'PUT',
    body: JSON.stringify({ cards }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

export async function pullMemoryRoomChoices(): Promise<PlatformResult<MemoryRoomChoiceRow[]>> {
  const res = await platformFetchResult<{ choices: MemoryRoomChoiceRow[] }>(
    '/api/memory-room-choices',
  );
  return listPullResult(res, (body) => body.choices);
}

export async function pushMemoryRoomChoices(
  choices: MemoryRoomChoiceRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ choices: MemoryRoomChoiceRow[] }>('/api/memory-room-choices', {
    method: 'PUT',
    body: JSON.stringify({ choices }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

export async function pullMemoryScenePreferences(): Promise<
  PlatformResult<MemoryScenePreferenceRow[]>
> {
  const res = await platformFetchResult<{ preferences: MemoryScenePreferenceRow[] }>(
    '/api/memory-scene-preferences',
  );
  return listPullResult(res, (body) => body.preferences);
}

export async function pushMemoryScenePreferences(
  preferences: MemoryScenePreferenceRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ preferences: MemoryScenePreferenceRow[] }>(
    '/api/memory-scene-preferences',
    {
      method: 'PUT',
      body: JSON.stringify({ preferences }),
      ...(opts?.keepalive ? { keepalive: true } : {}),
    },
  );
}

export async function fetchContentReaction(
  entityType: ContentReactionEntityType,
  entityId: string,
  signal?: AbortSignal,
  options: { fresh?: boolean } = {},
): Promise<PlatformResult<ContentReactionSnapshot>> {
  // Vitest forbids real network calls. A test that needs a specific snapshot
  // mocks this function; every other render gets an empty community total.
  if (import.meta.env.VITEST) {
    return {
      ok: true,
      status: 200,
      data: { counts: emptyContentReactionCounts(), score: 0, mine: null },
    };
  }
  const res = await platformFetchResult<unknown>(
    `/api/content-reactions/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
    options.fresh
      ? // A request with a signal is never shared by the platform client, so
        // this read cannot ride on one sent before an earlier (or later) vote.
        { cache: 'no-store', signal: signal ?? new AbortController().signal }
      : signal
        ? { signal }
        : {},
  );
  if (!res.ok) return res;
  const snapshot = parseContentReactionSnapshot(res.data);
  if (!snapshot) return { ok: false, status: res.status, error: 'invalid reaction snapshot' };
  return { ok: true, status: res.status, data: snapshot };
}

export async function setContentReaction(
  entityType: ContentReactionEntityType,
  entityId: string,
  reaction: ContentReactionId,
  signal?: AbortSignal,
): Promise<PlatformResult<ContentReactionSnapshot>> {
  if (import.meta.env.VITEST) {
    return { ok: false, status: 401, error: 'sign in required' };
  }
  const res = await platformFetchResult<unknown>(
    `/api/content-reactions/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ reaction }),
      ...(signal ? { signal } : {}),
    },
  );
  if (!res.ok) return res;
  const snapshot = parseContentReactionSnapshot(res.data);
  if (!snapshot) return { ok: false, status: res.status, error: 'invalid reaction snapshot' };
  return { ok: true, status: res.status, data: snapshot };
}

// One literal route per collection: learningRouteContract.test.ts matches
// these against the Go mux.
export async function pullSyncedRecords(
  collection: SyncedRecordCollection,
): Promise<PlatformResult<SyncedRecordRow[]>> {
  const res = await (collection === 'scratch-pads'
    ? platformFetchResult<SyncedRecordsBody>('/api/learning/scratch-pads')
    : collection === 'run-history'
      ? platformFetchResult<SyncedRecordsBody>('/api/learning/run-history')
      : platformFetchResult<SyncedRecordsBody>('/api/learning/typealong-records'));
  return listPullResult(res, (body) => body.records);
}

export async function pushSyncedRecords(
  collection: SyncedRecordCollection,
  records: SyncedRecordRow[],
  deleted: SyncedRecordDeleteRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const body = JSON.stringify({ records, deleted });
  const keepalive = opts?.keepalive ? { keepalive: true } : {};
  switch (collection) {
    case 'scratch-pads':
      return platformSyncRequest('/api/learning/scratch-pads', {
        method: 'PUT',
        body,
        ...keepalive,
      });
    case 'run-history':
      return platformSyncRequest('/api/learning/run-history', {
        method: 'PUT',
        body,
        ...keepalive,
      });
    case 'typealong-records':
      return platformSyncRequest('/api/learning/typealong-records', {
        method: 'PUT',
        body,
        ...keepalive,
      });
  }
}

export async function pullTypeAlongProgress(): Promise<PlatformResult<TypeAlongProgressRow[]>> {
  const res = await platformFetchResult<{ progress: TypeAlongProgressRow[] }>(
    '/api/typealong-progress',
  );
  return listPullResult(res, (body) => body.progress);
}

export async function pushTypeAlongProgress(
  progress: TypeAlongProgressRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ progress: TypeAlongProgressRow[] }>('/api/typealong-progress', {
    method: 'PUT',
    body: JSON.stringify({ progress }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}
