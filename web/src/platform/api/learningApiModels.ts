import { EMPTY_RESPONSE_ERROR_MESSAGE } from '@linearbits/shared/api';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { isRecord } from '@/lib/utils/isRecord';
import {
  getPlatformFetchAudienceKey,
  platformFetchResult,
  type PlatformResult,
} from './platformClient';
import { usageLimitMessage, usageLimitUpgradeNote } from './usageLimitApi';
import type {
  ActivityDayRow,
  AssessmentRow,
  AttemptRow,
  EnrollmentRow,
  GradeCheckpointResponse,
  LessonReadRow,
  NoteRow,
  ProblemProgressRow,
  ReviewCardRow,
} from '@linearbits/shared/api/learningRows';

/** Learner-state rows shared with the mobile app; declared once in `@linearbits/shared`. */
export type {
  ActivityDayRow,
  AssessmentRow,
  AttemptRow,
  EnrollmentRow,
  GradeCheckpointResponse,
  LessonReadRow,
  NoteRow,
  ProblemProgressRow,
  ReviewCardRow,
};

export type PremiumLearningOperation = 'printable-packs' | 'timed-assessments';

const PREMIUM_OPERATION_NOUNS: Record<PremiumLearningOperation, string> = {
  'printable-packs': 'printable packs',
  'timed-assessments': 'timed assessments',
};

const PREMIUM_OPERATION_FALLBACK: Record<PremiumLearningOperation, string> = {
  'printable-packs': 'Printable packs could not be authorized. Refresh your plan and try again.',
  'timed-assessments':
    'Timed assessments could not be authorized. Refresh your plan and try again.',
};

/**
 * What to tell the learner when an authorize call refused them. A spent
 * per-period allowance (migration 299) names the count and the refill; a guest
 * asked to sign in is told so (a finite allowance has to be counted against an
 * account); anything else keeps the generic retry line.
 */
export function premiumOperationRefusalMessage(
  operation: PremiumLearningOperation,
  result: PlatformResult<unknown>,
): string {
  if (!result.ok && result.usageLimit) {
    return `${usageLimitMessage(result.usageLimit, PREMIUM_OPERATION_NOUNS[operation])}${usageLimitUpgradeNote(result.usageLimit)}`;
  }
  if (!result.ok && result.status === 401) {
    return `Sign in free to use ${PREMIUM_OPERATION_NOUNS[operation]}.`;
  }
  return PREMIUM_OPERATION_FALLBACK[operation];
}

interface WireTombstone {
  itemId?: unknown;
  kind?: unknown;
  language?: unknown;
  problemId?: unknown;
  section?: unknown;
  deletedAt?: unknown;
}

function wireTombstones(body: unknown): WireTombstone[] {
  const list = (body as { tombstones?: unknown } | null | undefined)?.tombstones;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (row): row is WireTombstone =>
      !!row &&
      typeof row === 'object' &&
      typeof (row as WireTombstone).deletedAt === 'string' &&
      Date.parse((row as WireTombstone).deletedAt as string) > 0,
  );
}

export function noteTombstoneRows(body: unknown): NoteRow[] {
  return wireTombstones(body).flatMap((row) =>
    typeof row.itemId === 'string' && (row.kind === 'note' || row.kind === 'edge_cases')
      ? [
          {
            itemId: row.itemId,
            kind: row.kind,
            body: '',
            updatedAt: row.deletedAt as string,
            deletedAt: row.deletedAt as string,
          },
        ]
      : [],
  );
}

export function isEnrollmentRow(value: unknown): value is EnrollmentRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<EnrollmentRow>;
  return (
    typeof row.courseId === 'string' &&
    row.courseId.length > 0 &&
    typeof row.enrolledAt === 'string' &&
    Date.parse(row.enrolledAt) > 0 &&
    typeof row.updatedAt === 'string' &&
    Date.parse(row.updatedAt) > 0 &&
    typeof row.progress === 'number' &&
    Number.isFinite(row.progress) &&
    row.progress >= 0 &&
    row.progress <= 1 &&
    (row.lastItemId === undefined || typeof row.lastItemId === 'string') &&
    (row.completedAt === undefined ||
      (typeof row.completedAt === 'string' && Date.parse(row.completedAt) > 0))
  );
}

interface PersonalMemoryCardRow {
  title: string;
  body: string;
  updatedAt: string;
}

interface SceneMemoryCardRow extends Record<string, unknown> {
  updatedAt: string;
}

export interface ProblemMemoryCardRow {
  problemId: string;
  personal?: PersonalMemoryCardRow;
  scene?: SceneMemoryCardRow;
  deletedSection?: 'personal' | 'scene';
  deletedAt?: string;
}

/** Cleared-section records from a memory-card GET or PUT ack. */
export function problemMemoryCardTombstoneRows(body: unknown): ProblemMemoryCardRow[] {
  return wireTombstones(body).flatMap((row) =>
    typeof row.problemId === 'string' && (row.section === 'personal' || row.section === 'scene')
      ? [
          {
            problemId: row.problemId,
            deletedSection: row.section,
            deletedAt: row.deletedAt as string,
          },
        ]
      : [],
  );
}

export function listPullResult<TBody, TItem>(
  res: PlatformResult<TBody>,
  pick: (body: TBody) => TItem[] | null | undefined,
): PlatformResult<TItem[]> {
  if (!res.ok) return res;
  const items = res.data != null ? pick(res.data) : undefined;
  if (!Array.isArray(items)) {
    return { ok: false, status: res.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
  }
  return { ok: true, status: res.status, data: items };
}

const SYNC_PAGE_LIMIT = 1500;
const SYNC_MAX_PAGES = 8;

export async function pullPagedRows<TItem>(args: {
  path: string;
  pick: (body: Record<string, unknown>) => TItem[] | null | undefined;
  cursorOf: (item: TItem) => string | undefined;
  keyOf: (item: TItem) => string;
  pageLimit?: number;
  maxRows?: number;
  maxPages?: number;
  fallbackToItemCursor?: boolean;
}): Promise<PlatformResult<TItem[]>> {
  const audience = getPlatformFetchAudienceKey();
  const all: TItem[] = [];
  const seenRows = new Set<string>();
  const seenCursors = new Set<string>();
  const pageLimit = args.pageLimit ?? SYNC_PAGE_LIMIT;
  let before: string | undefined;
  let beforeId: string | undefined;
  const maxPages = Math.min(args.maxPages ?? SYNC_MAX_PAGES, SYNC_MAX_PAGES);
  for (let page = 0; page < maxPages; page++) {
    if (getPlatformFetchAudienceKey() !== audience) {
      return { ok: false, status: 0, error: `${args.path} pagination audience changed` };
    }
    const qs = new URLSearchParams({ limit: String(pageLimit) });
    if (before) qs.set('before', before);
    if (before && beforeId) qs.set('beforeId', beforeId);
    const res = await platformFetchResult<
      Record<string, unknown> & { nextBefore?: string; nextBeforeId?: string }
    >(`${args.path}?${qs.toString()}`);
    if (getPlatformFetchAudienceKey() !== audience) {
      return { ok: false, status: 0, error: `${args.path} pagination audience changed` };
    }
    if (!res.ok) return res;
    const items = res.data != null ? args.pick(res.data) : undefined;
    if (!Array.isArray(items)) {
      return { ok: false, status: res.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
    }
    for (const item of items) {
      if (args.maxRows !== undefined && all.length >= args.maxRows) break;
      const key = args.keyOf(item);
      if (seenRows.has(key)) continue;
      seenRows.add(key);
      all.push(item);
    }
    if (args.maxRows !== undefined && all.length >= args.maxRows) {
      return { ok: true, status: res.status, data: all };
    }
    const explicitNext =
      typeof res.data?.nextBefore === 'string' && res.data.nextBefore
        ? res.data.nextBefore
        : undefined;
    const explicitNextId =
      typeof res.data?.nextBeforeId === 'string' && res.data.nextBeforeId
        ? res.data.nextBeforeId
        : undefined;
    if (!explicitNext && args.fallbackToItemCursor === false) {
      return { ok: true, status: res.status, data: all };
    }
    const lastItem = items[items.length - 1];
    const next = explicitNext ? explicitNext : lastItem ? args.cursorOf(lastItem) : undefined;
    const nextId = explicitNext ? explicitNextId : lastItem ? args.keyOf(lastItem) : undefined;
    if (!next) return { ok: true, status: res.status, data: all };
    const cursorKey = JSON.stringify([next, nextId ?? '']);
    const currentCursorKey = before ? JSON.stringify([before, beforeId ?? '']) : '';
    if (cursorKey === currentCursorKey || seenCursors.has(cursorKey)) {
      return { ok: false, status: 502, error: `${args.path} pagination cursor did not advance` };
    }
    if (!explicitNext && items.length < pageLimit) {
      return { ok: true, status: res.status, data: all };
    }
    seenCursors.add(cursorKey);
    before = next;
    beforeId = nextId;
  }
  if (args.maxRows !== undefined) return { ok: true, status: 200, data: all };
  return { ok: false, status: 500, error: `${args.path} pagination exceeded its safety cap` };
}

export const CURSOR_PAGE_LIMIT = 200;
export const COLLECTION_MAX_ROWS = 2000;

export async function pullCursorPagedRows<TItem>(args: {
  path: string;
  field: string;
  pageLimit: number;
  keyOf: (item: TItem) => string;
  extraRows?: (body: unknown) => TItem[];
  maxRows: number;
}): Promise<PlatformResult<TItem[]>> {
  const audience = getPlatformFetchAudienceKey();
  const all: TItem[] = [];
  const seenRows = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor = '';
  const maxPages = Math.ceil(args.maxRows / args.pageLimit) + 1;
  for (let page = 0; page < maxPages; page++) {
    if (getPlatformFetchAudienceKey() !== audience) {
      return { ok: false, status: 0, error: `${args.path} pagination audience changed` };
    }
    const qs = new URLSearchParams({ limit: String(args.pageLimit), paged: '1' });
    if (cursor) qs.set('cursor', cursor);
    const res = await platformFetchResult<Record<string, unknown> & { nextCursor?: string }>(
      `${args.path}?${qs.toString()}`,
    );
    if (getPlatformFetchAudienceKey() !== audience) {
      return { ok: false, status: 0, error: `${args.path} pagination audience changed` };
    }
    if (!res.ok) return res;
    const rows = res.data?.[args.field];
    if (!Array.isArray(rows)) {
      return { ok: false, status: res.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
    }
    for (const row of rows as TItem[]) {
      if (seenRows.size >= args.maxRows) break;
      const key = args.keyOf(row);
      if (seenRows.has(key)) continue;
      seenRows.add(key);
      all.push(row);
    }
    if (args.extraRows) all.push(...args.extraRows(res.data));
    const nextCursor = typeof res.data?.nextCursor === 'string' ? res.data.nextCursor : '';
    if (!nextCursor || seenRows.size >= args.maxRows) {
      return { ok: true, status: res.status, data: all };
    }
    if (nextCursor === cursor || seenCursors.has(nextCursor)) {
      return { ok: false, status: 502, error: `${args.field} pagination cursor did not advance` };
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }
  return { ok: false, status: 500, error: `${args.field} pagination exceeded its safety cap` };
}

export interface PushAttemptsAck {
  ok: boolean;
  conflicted?: string[];
  locked?: string[];
}

export interface SceneTopicResponse {
  id: string;
  title: string;
  blurb: string;
  entries: unknown[];
}

export interface FsrsParamsResponse {
  contractVersion: number;
  policyVersion: string;
  w: number[] | null;
  scope: string;
  source?: string;
}

export function deleteStampParam(deletedAt?: string): string {
  return deletedAt && Number.isFinite(Date.parse(deletedAt))
    ? new Date(deletedAt).toISOString()
    : new Date().toISOString();
}

export interface NoteArchiveAck {
  itemId: string;
  kind: string;
  archivedAt: string | null;
}

export interface CodeDraftRow {
  itemId: string;
  language: string;
  code: string;
  updatedAt: string;
}

export function bookmarkAcknowledgement(result: SyncResult): SyncResult {
  if (!result.ok) return result;
  const acknowledged = (result.value as { itemIds?: unknown } | undefined)?.itemIds;
  if (
    !Array.isArray(acknowledged) ||
    !acknowledged.every((id) => typeof id === 'string' && id.trim().length > 0)
  ) {
    return syncFailure(502, 'invalid bookmark acknowledgement');
  }
  return { ...result, value: acknowledged as string[] };
}

export interface ProblemTagRow {
  itemId: string;
  tags: string[];
}

export interface RecallCheck {
  contentVersion: string;
  levels: { id: string; prompt: string; options: { id: string; label: string }[] }[];
  progress: { completedLevelIds: string[]; completed: boolean };
}

export interface RecallCheckGrade {
  correct: boolean;
  explanation: string;
  saved?: boolean;
  progress: RecallCheck['progress'];
}

export {
  TRUSTED_JUDGE_TIMEOUT_MS,
  invalidTrustedRunResponse,
  judgeErrorCode,
  readTrustedJudgeRejection,
  releasableJudgeCode,
  reportTrustedJudgeOutage,
  retryAfterMs,
  retryAfterSeconds,
  trustedJudgeRejectionMessage,
  validOpaqueRunToken,
} from './trustedRunModels';
export type {
  RunChallengeReleaseResponse,
  RunChallengeResponse,
  TrustedJudgeRejection,
  TrustedJudgeResponse,
  TrustedJudgeResult,
  VerifyTrustedRunResponse,
} from './trustedRunModels';

export const GUEST_IMPORT_TIMEOUT_MS = 65_000;

export interface MemoryLanguageProgressRow {
  version: string;
  completedQuestionIds: string[];
  revision: number;
  updatedAt?: string;
}

export interface MemoryLanguageProgressResponse {
  progress: MemoryLanguageProgressRow;
}

export function readTombstoneRows(body: unknown): LessonReadRow[] {
  return wireTombstones(body).flatMap((row) =>
    typeof row.itemId === 'string'
      ? [
          {
            itemId: row.itemId,
            readAt: row.deletedAt as string,
            deletedAt: row.deletedAt as string,
          },
        ]
      : [],
  );
}

export interface MemoryRoomChoiceRow {
  itemId: string;
  roomId: string;
  chosenAt: string;
}

export interface MemoryScenePreferenceRow {
  problemId: string;
  sceneId: string;
  reaction: string;
  isDefault: boolean;
  updatedAt: string;
}

export type ContentReactionEntityType = 'scene' | 'animation' | 'game';
const CONTENT_REACTION_IDS = ['locks-in', 'over-the-top', 'hard-to-picture'] as const;
export type ContentReactionId = (typeof CONTENT_REACTION_IDS)[number];

export interface ContentReactionCounts {
  'locks-in': number;
  'over-the-top': number;
  'hard-to-picture': number;
}

export interface ContentReactionSnapshot {
  counts: ContentReactionCounts;
  score: number;
  mine: ContentReactionId | null;
}

export function emptyContentReactionCounts(): ContentReactionCounts {
  return { 'locks-in': 0, 'over-the-top': 0, 'hard-to-picture': 0 };
}

function isContentReactionId(value: unknown): value is ContentReactionId {
  return typeof value === 'string' && (CONTENT_REACTION_IDS as readonly string[]).includes(value);
}

export function parseContentReactionSnapshot(value: unknown): ContentReactionSnapshot | null {
  if (!isRecord(value)) return null;
  const counts = emptyContentReactionCounts();
  if (isRecord(value.counts)) {
    for (const id of CONTENT_REACTION_IDS) {
      const raw = value.counts[id];
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) counts[id] = Math.trunc(raw);
    }
  }
  const score =
    typeof value.score === 'number' && Number.isFinite(value.score) ? Math.trunc(value.score) : 0;
  const mine = isContentReactionId(value.mine) ? value.mine : null;
  return { counts, score, mine };
}

export type SyncedRecordCollection = 'scratch-pads' | 'run-history' | 'typealong-records';

export interface SyncedRecordRow {
  key: string;
  body: unknown;
  updatedAt: string;
}

export interface SyncedRecordDeleteRow {
  key: string;
  updatedAt: string;
}

export interface SyncedRecordsBody {
  records: SyncedRecordRow[];
}

export interface TypeAlongProgressRow {
  itemId: string;
  bestProgress: number;
  required: boolean;
  updatedAt?: string;
}
