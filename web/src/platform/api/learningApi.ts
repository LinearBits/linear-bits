import type { LearningRecommendation, SkillMastery } from '@linearbits/shared';
import type { PadEchoCluster, PadEchoHit } from '@/lib/echoes';
import type { AssessmentsPull } from '@linearbits/shared/api/learningRows';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import {
  getPlatformFetchAudienceKey,
  platformFetchResult,
  platformSyncRequest,
  type PlatformResult,
} from './platformClient';
import {
  bookmarkAcknowledgement,
  COLLECTION_MAX_ROWS,
  CURSOR_PAGE_LIMIT,
  deleteStampParam,
  emptyContentReactionCounts,
  GUEST_IMPORT_TIMEOUT_MS,
  isEnrollmentRow,
  listPullResult,
  noteTombstoneRows,
  parseContentReactionSnapshot,
  problemMemoryCardTombstoneRows,
  pullCursorPagedRows,
  pullPagedRows,
  readTombstoneRows,
  type ActivityDayRow,
  type AssessmentRow,
  type AttemptRow,
  type CodeDraftRow,
  type ContentReactionEntityType,
  type ContentReactionId,
  type ContentReactionSnapshot,
  type EnrollmentRow,
  type GradeCheckpointResponse,
  type LessonReadRow,
  type MemoryLanguageProgressResponse,
  type MemoryLanguageProgressRow,
  type MemoryRoomChoiceRow,
  type MemoryScenePreferenceRow,
  type NoteArchiveAck,
  type NoteRow,
  type PremiumLearningOperation,
  type ProblemMemoryCardRow,
  type ProblemProgressRow,
  type ProblemTagRow,
  type PushAttemptsAck,
  type RecallCheck,
  type RecallCheckGrade,
  type ReviewCardRow,
  type SyncedRecordCollection,
  type SyncedRecordDeleteRow,
  type SyncedRecordRow,
  type SyncedRecordsBody,
  type TypeAlongProgressRow,
} from './learningApiModels';

export {
  CONTENT_REACTION_ENTITY_TYPES,
  GUEST_IMPORT_TIMEOUT_MS,
  parseContentReactionSnapshot,
  premiumOperationRefusalMessage,
  problemMemoryCardTombstoneRows,
  type ActivityDayRow,
  type AssessmentRow,
  type AttemptRow,
  type CodeDraftRow,
  type ContentReactionCounts,
  type ContentReactionEntityType,
  type ContentReactionId,
  type ContentReactionSnapshot,
  type EnrollmentRow,
  type FsrsParamsResponse,
  type GradeCheckpointResponse,
  type LessonReadRow,
  type MemoryLanguageProgressResponse,
  type MemoryLanguageProgressRow,
  type MemoryRoomChoiceRow,
  type MemoryScenePreferenceRow,
  type NoteArchiveAck,
  type NoteRow,
  type PersonalMemoryCardRow,
  type PremiumLearningOperation,
  type ProblemMemoryCardRow,
  type ProblemProgressRow,
  type ProblemTagRow,
  type PushAttemptsAck,
  type RecallCheck,
  type ReviewCardRow,
  type RunChallengeResponse,
  type SceneMemoryCardRow,
  type SceneTopicResponse,
  type SyncedRecordCollection,
  type SyncedRecordDeleteRow,
  type SyncedRecordRow,
  trustedJudgeRejectionMessage,
  type TrustedJudgeRejection,
  type TrustedJudgeResponse,
  type TrustedJudgeResult,
  type TypeAlongProgressRow,
  type VerifyTrustedRunResponse,
} from './learningApiModels';

export type { LearningRecommendation, PadEchoCluster, PadEchoHit, SkillMastery };

export function authorizePremiumLearningOperation(
  operation: PremiumLearningOperation,
  targetId?: string,
): Promise<PlatformResult<{ authorized: true; operation: PremiumLearningOperation }>> {
  return platformFetchResult(
    `/api/learning/premium-operations/${encodeURIComponent(operation)}/authorize`,
    {
      method: 'POST',
      ...(targetId ? { body: JSON.stringify({ targetId }) } : {}),
    },
  );
}

// In-flight dedupe only (never a resolved cache — progress genuinely changes and a
// later call must see it). The registered progressSync engine and dojoProgressSync's
// own first-enable hydration both call this; when they land close together (e.g. a
// dojo game opened right after boot) this collapses them into one paginated pull
// instead of two.
const pendingProgressPulls = new Map<string, Promise<PlatformResult<ProblemProgressRow[]>>>();

/**
 * Pull progress rows (keyset-paginated). `ok: false` is a transport/HTTP failure;
 * `ok: true` with `data: []` is a successful empty account (not an error).
 */
export function pullProgress(): Promise<PlatformResult<ProblemProgressRow[]>> {
  const audience = getPlatformFetchAudienceKey();
  const pending = pendingProgressPulls.get(audience);
  if (pending) return pending;
  const request = pullPagedRows<ProblemProgressRow>({
    path: '/api/progress',
    pick: (body) => body.problems as ProblemProgressRow[] | undefined,
    cursorOf: (row) => row.updatedAt,
    keyOf: (row) => row.problemId,
  }).finally(() => {
    if (pendingProgressPulls.get(audience) === request) pendingProgressPulls.delete(audience);
  });
  pendingProgressPulls.set(audience, request);
  return request;
}

export async function pushProgress(
  rows: ProblemProgressRow[],
  opts?: { keepalive?: boolean; signal?: AbortSignal },
): Promise<SyncResult> {
  return platformSyncRequest<{ problems: ProblemProgressRow[] }>('/api/progress', {
    method: 'PUT',
    body: JSON.stringify({ problems: rows }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
    ...(opts?.signal ? { signal: opts.signal } : {}),
  });
}

export async function pushAttempts(attempts: AttemptRow[]): Promise<SyncResult> {
  const result = await platformSyncRequest<PushAttemptsAck>('/api/progress/attempts', {
    method: 'POST',
    body: JSON.stringify({ attempts }),
  });
  // A delivered attempt may be a new mistake; the next window read must see it.
  if (result.ok) recentMistakePulls.clear();
  return result;
}

/**
 * Pages one mistake window may read. The server pages raw rows and filters
 * locked ones afterwards, so a window can come back short; two pages fill it
 * for nearly everyone, and the old eight-page budget turned every hydrate of
 * a mostly-filtered account into a 400-row crawl for a log that keeps 50.
 */
const MISTAKE_WINDOW_MAX_PAGES = 2;
/**
 * How long a settled mistake window answers repeat reads. One page load
 * hydrates the progress store more than once (boot, sign-in resume, the
 * re-pull after a push), and each paged the same window from scratch. The log
 * is local-first — the server rows only top it up — so a window this fresh is
 * as good as a new one. Never across audiences; cleared when attempts land.
 */
const MISTAKE_WINDOW_TTL_MS = 30_000;
const recentMistakePulls = new Map<
  string,
  { at: number; request: Promise<PlatformResult<AttemptRow[]>> }
>();

export function pullMistakes(limit = 50): Promise<PlatformResult<AttemptRow[]>> {
  const key = `${getPlatformFetchAudienceKey()}\0${limit}`;
  const now = Date.now();
  const recent = recentMistakePulls.get(key);
  if (recent && now - recent.at < MISTAKE_WINDOW_TTL_MS) return recent.request;
  const request = pullPagedRows<AttemptRow>({
    path: '/api/progress/mistakes',
    pick: (body) => body.mistakes as AttemptRow[] | undefined,
    cursorOf: (row) => row.createdAt,
    keyOf: (row) => row.id,
    pageLimit: limit,
    maxRows: limit,
    maxPages: MISTAKE_WINDOW_MAX_PAGES,
    fallbackToItemCursor: false,
  }).then((result) => {
    // A failed read is never reused: the next hydrate must retry it.
    if (!result.ok && recentMistakePulls.get(key)?.request === request) {
      recentMistakePulls.delete(key);
    }
    return result;
  });
  recentMistakePulls.set(key, { at: now, request });
  return request;
}

/** @internal Vitest helper — forget settled mistake windows between cases. */
export function resetMistakePullsForTests(): void {
  recentMistakePulls.clear();
}

/* ------------------------------------------------------------- reviews (FSRS) */

/**
 * Pull FSRS review cards (keyset-paginated). Distinguishes transport failure
 * (`ok: false`) from an empty deck (`ok: true`, `data: []`).
 */
const pendingReviewPulls = new Map<string, Promise<PlatformResult<ReviewCardRow[]>>>();

export function pullReviews(): Promise<PlatformResult<ReviewCardRow[]>> {
  // In-flight dedupe only, like `pullProgress`: overlapping hydrates share one
  // paged read, and a later call still sees cards graded since.
  const audience = getPlatformFetchAudienceKey();
  const pending = pendingReviewPulls.get(audience);
  if (pending) return pending;
  const request = pullPagedRows<ReviewCardRow>({
    path: '/api/reviews',
    pick: (body) => body.cards as ReviewCardRow[] | undefined,
    cursorOf: (row) => row.updatedAt,
    keyOf: (row) => row.problemId,
  }).finally(() => {
    if (pendingReviewPulls.get(audience) === request) pendingReviewPulls.delete(audience);
  });
  pendingReviewPulls.set(audience, request);
  return request;
}

export async function pushReviews(
  cards: ReviewCardRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ cards: ReviewCardRow[] }>('/api/reviews', {
    method: 'PUT',
    body: JSON.stringify({ cards }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

export async function pullDueReviews(
  limit = 50,
  at?: Date,
): Promise<PlatformResult<ReviewCardRow[]>> {
  const q = new URLSearchParams({ limit: String(limit) });
  if (at) q.set('at', at.toISOString());
  const res = await platformFetchResult<{ cards: ReviewCardRow[] }>(
    `/api/reviews/due?${q.toString()}`,
  );
  return listPullResult(res, (body) => body.cards);
}

export {
  peekSkillMasteryCache,
  pullFsrsParamsDetail,
  pullRecommendations,
  pullSceneTopic,
  pullSimilarItems,
  pullSkillMastery,
  resetSimilarItemsCacheForTests,
  resetSkillMasteryCacheForTests,
} from './learningPersonalizationApi';

/* ------------------------------------------------------------- notes / bookmarks / enrollments */

/** Notes plus the server's delete records, as rows carrying `deletedAt`. */
export async function pullNotes(): Promise<PlatformResult<NoteRow[]>> {
  return pullCursorPagedRows<NoteRow>({
    path: '/api/notes',
    field: 'notes',
    pageLimit: CURSOR_PAGE_LIMIT,
    maxRows: COLLECTION_MAX_ROWS,
    keyOf: (row) => `${row.itemId}\0${row.kind}`,
    extraRows: noteTombstoneRows,
  });
}

export async function pushNotes(
  notes: NoteRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const result = await platformSyncRequest<{ notes: NoteRow[] }>('/api/notes', {
    method: 'PUT',
    body: JSON.stringify({ notes }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
  if (!result.ok) return result;
  const acknowledged = (result.value as { notes?: unknown } | undefined)?.notes;
  // Rows the server did not store because a newer delete covers them. They are
  // answered, not pending: the store drops its copy when it applies the ack.
  const superseded = noteTombstoneRows(result.value);
  const requested = new Set(notes.map((row) => `${row.itemId}\0${row.kind}`));
  if (
    !Array.isArray(acknowledged) ||
    !acknowledged.every(
      (row) =>
        row &&
        typeof row.itemId === 'string' &&
        (row.kind === 'note' || row.kind === 'edge_cases') &&
        typeof row.body === 'string' &&
        typeof row.updatedAt === 'string' &&
        Date.parse(row.updatedAt) > 0,
    ) ||
    acknowledged.some((row) => !requested.delete(`${row.itemId}\0${row.kind}`)) ||
    superseded.some((row) => !requested.delete(`${row.itemId}\0${row.kind}`))
  ) {
    return syncFailure(502, 'invalid note acknowledgement');
  }
  // A 200 that omits a requested row (a locked problem the server stripped)
  // is not a full ack. Clearing the unpushed marker would let the next load
  // replace this device's copy of that note.
  if (requested.size > 0) {
    return { ok: false, retryable: true, status: result.status, code: 'locked_rows_pending' };
  }
  return { ...result, value: [...(acknowledged as NoteRow[]), ...superseded] };
}

/** Delete a single note/edge_cases row. `kind` defaults to `note`. */
export async function deleteNote(
  itemId: string,
  kind: 'note' | 'edge_cases' = 'note',
  deletedAt?: string,
): Promise<SyncResult> {
  const id = itemId.trim();
  if (!id) return syncFailure(400, 'item id is required');
  const params = new URLSearchParams({ kind, at: deleteStampParam(deletedAt) });
  return platformSyncRequest<{ ok: boolean }>(`/api/notes/${encodeURIComponent(id)}?${params}`, {
    method: 'DELETE',
  });
}

/**
 * Archive (or restore) one note in the notes library. Archive never deletes
 * and never touches the body or its stamp. 404 when the server has no such row.
 */
export async function setNoteArchived(
  itemId: string,
  kind: 'note' | 'edge_cases',
  archived: boolean,
): Promise<PlatformResult<NoteArchiveAck>> {
  const id = itemId.trim();
  if (!id) return { ok: false, status: 400, error: 'item id is required' };
  const params = new URLSearchParams({ kind });
  // Two literal paths rather than one interpolated verb, so the route-contract
  // test can pin each against its Go registration.
  return archived
    ? platformFetchResult<NoteArchiveAck>(
        `/api/notes/${encodeURIComponent(id)}/archive?${params}`,
        {
          method: 'POST',
        },
      )
    : platformFetchResult<NoteArchiveAck>(
        `/api/notes/${encodeURIComponent(id)}/restore?${params}`,
        {
          method: 'POST',
        },
      );
}

export async function pullDrafts(): Promise<PlatformResult<CodeDraftRow[]>> {
  return pullCursorPagedRows<CodeDraftRow>({
    path: '/api/drafts',
    field: 'drafts',
    pageLimit: CURSOR_PAGE_LIMIT,
    maxRows: COLLECTION_MAX_ROWS,
    keyOf: (row) => `${row.itemId}\0${row.language}`,
  });
}

export async function pushDrafts(
  drafts: CodeDraftRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ drafts: CodeDraftRow[] }>('/api/drafts', {
    method: 'PUT',
    body: JSON.stringify({ drafts }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

export async function pullBookmarks(): Promise<PlatformResult<string[]>> {
  const res = await platformFetchResult<{ itemIds: string[] }>('/api/bookmarks');
  return listPullResult(res, (body) => body.itemIds);
}

/**
 * Apply saves/un-saves to the account's stored set and get the resulting set
 * back. Ids this device never mentions are left alone, so a tab holding an old
 * list cannot delete bookmarks saved elsewhere (the reason there is no
 * full-list PUT). Idempotent.
 */
export async function pushBookmarkDelta(
  delta: { add: string[]; remove: string[] },
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const result = await platformSyncRequest<{ itemIds: string[] }>('/api/bookmarks', {
    method: 'PATCH',
    body: JSON.stringify(delta),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
  return bookmarkAcknowledgement(result);
}

export async function pullProblemTags(): Promise<PlatformResult<ProblemTagRow[]>> {
  const res = await platformFetchResult<{ items: ProblemTagRow[] }>('/api/problem-tags');
  return listPullResult(res, (body) => body.items);
}

export async function pushProblemTags(
  items: ProblemTagRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  return platformSyncRequest<{ items: ProblemTagRow[] }>('/api/problem-tags', {
    method: 'PUT',
    body: JSON.stringify({ items }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
}

/**
 * Add/remove individual tags per item against the account's stored tags and get
 * the resulting rows back — the per-tag counterpart of `pushBookmarkDelta`.
 */
export async function pushProblemTagDelta(
  delta: { add: ProblemTagRow[]; remove: ProblemTagRow[] },
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const result = await platformSyncRequest<{ items: ProblemTagRow[] }>('/api/problem-tags', {
    method: 'PATCH',
    body: JSON.stringify(delta),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
  if (!result.ok) return result;
  const acknowledged = (result.value as { items?: unknown } | undefined)?.items;
  if (!Array.isArray(acknowledged)) {
    return syncFailure(502, 'invalid problem tag acknowledgement');
  }
  return { ...result, value: acknowledged as ProblemTagRow[] };
}

export async function pullEnrollments(): Promise<PlatformResult<EnrollmentRow[]>> {
  const res = await platformFetchResult<{ enrollments: EnrollmentRow[] }>('/api/enrollments');
  return listPullResult(res, (body) => body.enrollments);
}

export async function pushEnrollments(
  enrollments: EnrollmentRow[],
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const result = await platformSyncRequest<{ enrollments: EnrollmentRow[] }>('/api/enrollments', {
    method: 'PUT',
    body: JSON.stringify({ enrollments }),
    ...(opts?.keepalive ? { keepalive: true } : {}),
  });
  if (!result.ok) return result;
  const acknowledged = (result.value as { enrollments?: unknown } | undefined)?.enrollments;
  const requested = new Set(enrollments.map((row) => row.courseId));
  if (
    !Array.isArray(acknowledged) ||
    acknowledged.length !== requested.size ||
    !acknowledged.every(isEnrollmentRow) ||
    acknowledged.some((row) => !requested.delete(row.courseId)) ||
    requested.size > 0
  ) {
    return syncFailure(502, 'invalid enrollment acknowledgement');
  }
  return { ...result, value: acknowledged as EnrollmentRow[] };
}

/** Server-authoritative course clear — verifies evidence then latches completed_at. */
export async function completeEnrollment(courseId: string): Promise<PlatformResult<EnrollmentRow>> {
  const id = courseId.trim();
  if (!id) return { ok: false, status: 400, error: 'courseId required' };
  return platformFetchResult<{ enrollment: EnrollmentRow }>(
    `/api/enrollments/${encodeURIComponent(id)}/complete`,
    { method: 'POST' },
  ).then((res) => {
    if (!res.ok) return res;
    const enrollment = res.data?.enrollment;
    if (
      !isEnrollmentRow(enrollment) ||
      enrollment.courseId !== id ||
      enrollment.progress !== 1 ||
      !enrollment.completedAt
    ) {
      return { ok: false, status: 502, error: 'invalid enrollment response' };
    }
    return { ok: true, status: res.status, data: enrollment };
  });
}

export function pullRecallCheck(
  itemId: string,
  signal?: AbortSignal,
): Promise<PlatformResult<RecallCheck>> {
  return platformFetchResult(`/api/learning/recall-dojo/${encodeURIComponent(itemId)}`, {
    ...(signal ? { signal } : {}),
    cache: 'no-store',
  });
}

export function gradeRecallCheck(
  itemId: string,
  attempt: { contentVersion: string; levelId: string; optionId: string },
  signal?: AbortSignal,
): Promise<PlatformResult<RecallCheckGrade>> {
  return platformFetchResult(`/api/learning/recall-dojo/${encodeURIComponent(itemId)}/grade`, {
    method: 'POST',
    body: JSON.stringify(attempt),
    ...(signal ? { signal } : {}),
  });
}

export async function gradeCheckpoint(input: {
  checkpointId: string;
  answers: Record<string, string>;
  expectedContentVersion?: string;
}): Promise<PlatformResult<GradeCheckpointResponse>> {
  return platformFetchResult<GradeCheckpointResponse>('/api/learning/grade-checkpoint', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Document-scoped Hocuspocus token (empty token when server auth is optional).
 * `guestToken` is the interview invite token, which the server requires from
 * anyone who is not the session owner.
 */
export async function mintCollabToken(
  documentName: string,
  guestToken?: string,
  signal?: AbortSignal,
): Promise<PlatformResult<{ token: string; optional?: boolean }>> {
  return platformFetchResult<{ token: string; optional?: boolean }>('/api/collab/token', {
    method: 'POST',
    body: JSON.stringify({ documentName, ...(guestToken ? { guestToken } : {}) }),
    ...(signal ? { signal } : {}),
  });
}

/** Server FSRS grade + rating event log. */
export async function gradeReview(input: {
  problemId: string;
  rating: number;
  due: string;
  intervalDays: number;
  reps: number;
  fsrs?: unknown;
  ratedAt?: string;
}): Promise<PlatformResult<{ ok: boolean; rating: number; card: ReviewCardRow }>> {
  return platformFetchResult<{ ok: boolean; rating: number; card: ReviewCardRow }>(
    '/api/reviews/grade',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export { createRunChallenge, judgeTrustedRun, releaseRunChallenge } from './trustedRunApi';
export { trustedJudgeAvailability, verifyTrustedRunResult } from './trustedRunApi';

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
