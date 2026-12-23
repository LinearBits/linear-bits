import type { LearningRecommendation, SkillMastery } from '@linearbits/shared';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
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
  isEnrollmentRow,
  listPullResult,
  noteTombstoneRows,
  pullCursorPagedRows,
  pullPagedRows,
  type AttemptRow,
  type CodeDraftRow,
  type EnrollmentRow,
  type GradeCheckpointResponse,
  type NoteArchiveAck,
  type NoteRow,
  type PremiumLearningOperation,
  type ProblemProgressRow,
  type ProblemTagRow,
  type PushAttemptsAck,
  type RecallCheck,
  type RecallCheckGrade,
  type ReviewCardRow,
} from './learningApiModels';

export {
  GUEST_IMPORT_TIMEOUT_MS,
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
  type PremiumLearningOperation,
  type ProblemMemoryCardRow,
  type ProblemProgressRow,
  type ProblemTagRow,
  type RecallCheck,
  type ReviewCardRow,
  type RunChallengeResponse,
  type SyncedRecordCollection,
  type SyncedRecordDeleteRow,
  type SyncedRecordRow,
  trustedJudgeRejectionMessage,
  type TrustedJudgeRejection,
  type TypeAlongProgressRow,
  type VerifyTrustedRunResponse,
} from './learningApiModels';

export {
  deleteProblemMemoryCardSection,
  deleteRead,
  fetchContentReaction,
  guestImportLearnerState,
  pullActivity,
  pullAssessments,
  pullCalibration,
  pullMemoryLanguageProgress,
  pullMemoryRoomChoices,
  pullMemoryScenePreferences,
  pullMisconceptions,
  pullPrereqAudit,
  pullProblemMemoryCards,
  pullReads,
  pullSyncedRecords,
  pullTypeAlongProgress,
  pushActivity,
  pushAssessments,
  pushMemoryLanguageProgress,
  pushMemoryRoomChoices,
  pushMemoryScenePreferences,
  pushProblemMemoryCards,
  pushReads,
  pushSyncedRecords,
  pushTypeAlongProgress,
  setContentReaction,
} from './learningEngagementApi';

export type { LearningRecommendation, SkillMastery };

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

// In-flight dedupe and short mistake window, scoped per AppRuntime and cleared on account reset.
interface LearningApiFlightsState {
  readonly pendingProgressPulls: Map<string, Promise<PlatformResult<ProblemProgressRow[]>>>;
  readonly recentMistakePulls: Map<
    string,
    { at: number; request: Promise<PlatformResult<AttemptRow[]>> }
  >;
  readonly pendingReviewPulls: Map<string, Promise<PlatformResult<ReviewCardRow[]>>>;
}

const LEARNING_API_FLIGHTS_TOKEN = createRuntimeToken<LearningApiFlightsState>(
  'platform/api/learningApi/flights',
);

function learningFlightsFor(runtime: AppRuntime): LearningApiFlightsState {
  return runtime.get(LEARNING_API_FLIGHTS_TOKEN, (rt) => {
    const state: LearningApiFlightsState = {
      pendingProgressPulls: new Map(),
      recentMistakePulls: new Map(),
      pendingReviewPulls: new Map(),
    };
    rt.onAccountReset(() => {
      state.pendingProgressPulls.clear();
      state.recentMistakePulls.clear();
      state.pendingReviewPulls.clear();
    });
    return state;
  });
}

function requestProgressPages(): Promise<PlatformResult<ProblemProgressRow[]>> {
  return pullPagedRows<ProblemProgressRow>({
    path: '/api/progress',
    pick: (body) => body.problems as ProblemProgressRow[] | undefined,
    cursorOf: (row) => row.updatedAt,
    keyOf: (row) => row.problemId,
  });
}

/**
 * Pull progress rows (keyset-paginated). `ok: false` is a transport/HTTP failure;
 * `ok: true` with `data: []` is a successful empty account (not an error).
 */
export function pullProgress(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<ProblemProgressRow[]>> {
  const { pendingProgressPulls } = learningFlightsFor(runtime);
  const audience = getPlatformFetchAudienceKey();
  const pending = pendingProgressPulls.get(audience);
  if (pending) return pending;
  const request = requestProgressPages().finally(() => {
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

export async function pushAttempts(
  attempts: AttemptRow[],
  runtime: AppRuntime = currentAppRuntime(),
): Promise<SyncResult> {
  const result = await platformSyncRequest<PushAttemptsAck>('/api/progress/attempts', {
    method: 'POST',
    body: JSON.stringify({ attempts }),
  });
  if (result.ok && runtime) learningFlightsFor(runtime).recentMistakePulls.clear();
  return result;
}

const MISTAKE_WINDOW_MAX_PAGES = 2;
const MISTAKE_WINDOW_TTL_MS = 30_000;

function requestMistakePages(limit: number): Promise<PlatformResult<AttemptRow[]>> {
  return pullPagedRows<AttemptRow>({
    path: '/api/progress/mistakes',
    pick: (body) => body.mistakes as AttemptRow[] | undefined,
    cursorOf: (row) => row.createdAt,
    keyOf: (row) => row.id,
    pageLimit: limit,
    maxRows: limit,
    maxPages: MISTAKE_WINDOW_MAX_PAGES,
    fallbackToItemCursor: false,
  });
}

export function pullMistakes(
  limit = 50,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<AttemptRow[]>> {
  const { recentMistakePulls } = learningFlightsFor(runtime);
  const key = `${getPlatformFetchAudienceKey()}\0${limit}`;
  const now = Date.now();
  const recent = recentMistakePulls.get(key);
  if (recent && now - recent.at < MISTAKE_WINDOW_TTL_MS) return recent.request;
  const request = requestMistakePages(limit).then((result) => {
    if (!result.ok && recentMistakePulls.get(key)?.request === request) {
      recentMistakePulls.delete(key);
    }
    return result;
  });
  recentMistakePulls.set(key, { at: now, request });
  return request;
}

/** @internal Vitest helper — forget settled mistake windows between cases. */
export function resetMistakePullsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  learningFlightsFor(runtime).recentMistakePulls.clear();
}

/* ------------------------------------------------------------- reviews (FSRS) */

function requestReviewPages(): Promise<PlatformResult<ReviewCardRow[]>> {
  return pullPagedRows<ReviewCardRow>({
    path: '/api/reviews',
    pick: (body) => body.cards as ReviewCardRow[] | undefined,
    cursorOf: (row) => row.updatedAt,
    keyOf: (row) => row.problemId,
  });
}

export function pullReviews(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<ReviewCardRow[]>> {
  const { pendingReviewPulls } = learningFlightsFor(runtime);
  const audience = getPlatformFetchAudienceKey();
  const pending = pendingReviewPulls.get(audience);
  if (pending) return pending;
  const request = requestReviewPages().finally(() => {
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
  return archived
    ? platformFetchResult<NoteArchiveAck>(
        `/api/notes/${encodeURIComponent(id)}/archive?${params}`,
        { method: 'POST' },
      )
    : platformFetchResult<NoteArchiveAck>(
        `/api/notes/${encodeURIComponent(id)}/restore?${params}`,
        { method: 'POST' },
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
