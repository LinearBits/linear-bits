/**
 * One-shot guest→account learner-state import via POST /api/learning/guest-import.
 * Snapshots local offline stores before hydrate so the server can upsert atomically
 * instead of relying solely on N sequential converge-pushes.
 */
import { randomId } from '@linearbits/shared/randomId';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { guestImportLearnerState, type SyncResult } from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { utf8Bytes } from '@/store/persistence/sync/requestBudget';
import { activitySnapshot, activityToRows } from '@/store/persistence/activity';
import { assessmentsSnapshot, assessmentsToRows } from '@/store/persistence/assessments';
import { bookmarksSnapshot } from '@/store/persistence/bookmarks';
import { enrollmentsSnapshot, enrollmentsToRows } from '@/store/persistence/enrollments';
import { notesSnapshot, notesToRows } from '@/store/persistence/notes';
import { problemTagsSnapshot, problemTagsToRows } from '@/store/persistence/problemTags';
import { progressSnapshot, progressStatsToRows } from '@/store/persistence/progress';
import { readingSnapshot, readingToRows } from '@/store/persistence/reading';
import { srsCardsToRows, srsSnapshot } from '@/store/persistence/srs';
import { memoryLanguageGuestProgressSnapshot } from '@/store/persistence/memoryLanguageGuestProgress';
import {
  memoryRoomChoicesSnapshot,
  memoryRoomChoicesToRows,
} from '@/store/persistence/memoryRoomChoices';
import {
  problemMemoryCardsSnapshot,
  problemMemoryCardsToRows,
} from '@/store/persistence/problemMemoryCards';
import {
  flushTypeAlongProgress,
  typeAlongProgressSnapshot,
  typeAlongProgressToRows,
} from '@/store/persistence/typeAlongProgress';
import { importPendingPublicRecall } from '@/store/acquisition/publicProblemActivation';
import { replayGuestCheckpointAnswers } from '@/store/persistence/guestCheckpointAnswers';
import { pingActivity } from '@/platform/api/learningActivityApi';

function hasEntries(payload: Record<string, unknown>): boolean {
  return Object.values(payload).some((value) => {
    if (Array.isArray(value)) return value.length > 0;
    if (!value || typeof value !== 'object') return false;
    const completed = (value as { completedQuestionIds?: unknown }).completedQuestionIds;
    return Array.isArray(completed) && completed.length > 0;
  });
}

/**
 * Budget for the import body. This endpoint shares the 2 MiB transport ceiling
 * with every other pad route, and 413 is not retryable — so an oversized import
 * leaves `useLearningSync` reporting the migration incomplete, toasting on every
 * load and never marking hydrate done, even though the per-engine hydrate that
 * runs straight after carries the very same rows up.
 */
const MAX_IMPORT_BYTES = 1_500_000;

interface GuestImportState {
  warnedOversizedImport: boolean;
  lastTrimmedSections: string[];
}

const GUEST_IMPORT_STATE_TOKEN = createRuntimeToken<GuestImportState>(
  'store/guestImportLearning/state',
);

function stateOf(runtime: AppRuntime): GuestImportState {
  return runtime.get(GUEST_IMPORT_STATE_TOKEN, (rt) => {
    const state: GuestImportState = {
      warnedOversizedImport: false,
      lastTrimmedSections: [],
    };
    rt.onAccountReset(() => {
      state.warnedOversizedImport = false;
      state.lastTrimmedSections = [];
    });
    return state;
  });
}

/** Sections dropped to fit the import budget. Consumed once by the sync toast. */
export function takeGuestImportTrimmedSections(
  runtime: AppRuntime = currentAppRuntime(),
): string[] {
  const state = stateOf(runtime);
  const dropped = state.lastTrimmedSections;
  state.lastTrimmedSections = [];
  return dropped;
}

/**
 * Drop the heaviest sections until the body fits.
 *
 * Every section has its own registered sync engine, so a dropped one is not lost
 * — it degrades to the hydrate merge + converge push that code drafts, the learn
 * profile, the daily challenge and XP already rely on. Losing atomicity for the
 * largest section beats losing the entire import to a 413.
 */
export function trimGuestImportPayload(
  payload: Record<string, unknown>,
  runtime: AppRuntime = currentAppRuntime(),
): Record<string, unknown> {
  const size = (value: unknown): number => utf8Bytes(JSON.stringify(value ?? null));
  if (size(payload) <= MAX_IMPORT_BYTES) return payload;
  const heaviestFirst = Object.keys(payload)
    .map((key) => ({ key, bytes: size(payload[key]) }))
    .sort((left, right) => right.bytes - left.bytes);
  const trimmed = { ...payload };
  const dropped: string[] = [];
  for (const { key } of heaviestFirst) {
    delete trimmed[key];
    dropped.push(key);
    if (size(trimmed) <= MAX_IMPORT_BYTES) break;
  }
  const state = stateOf(runtime);
  if (state) state.lastTrimmedSections = dropped;
  if (!state?.warnedOversizedImport) {
    if (state) state.warnedOversizedImport = true;
    console.warn(
      `[storage] Guest import exceeds the ${MAX_IMPORT_BYTES}-byte cap; ` +
        `${dropped.join(', ')} will migrate through hydrate instead.`,
    );
  }
  return trimmed;
}

/** Build the guest-import body from current local learner stores. */
export function buildGuestImportPayload(
  runtime: AppRuntime = currentAppRuntime(),
): Record<string, unknown> {
  const progress = progressStatsToRows(progressSnapshot().stats);
  const reviews = srsCardsToRows(srsSnapshot());
  const notes = notesToRows(notesSnapshot());
  const bookmarks = bookmarksSnapshot().itemIds;
  const problemTags = problemTagsToRows(problemTagsSnapshot());
  const enrollments = enrollmentsToRows(enrollmentsSnapshot());
  const reads = readingToRows(readingSnapshot());
  const assessments = assessmentsToRows(assessmentsSnapshot());
  const activity = activityToRows(activitySnapshot());
  const memoryLanguage = memoryLanguageGuestProgressSnapshot(runtime);
  flushTypeAlongProgress();
  const typeAlong = typeAlongProgressToRows(typeAlongProgressSnapshot());
  const memoryCards = problemMemoryCardsToRows(problemMemoryCardsSnapshot());
  const memoryRoomChoices = memoryRoomChoicesToRows(memoryRoomChoicesSnapshot());

  const payload: Record<string, unknown> = {};
  if (progress.length) payload.progress = progress;
  if (reviews.length) payload.reviews = reviews;
  if (notes.length) payload.notes = notes;
  if (bookmarks.length) payload.bookmarks = bookmarks;
  if (problemTags.length) payload.problemTags = problemTags;
  if (enrollments.length) payload.enrollments = enrollments;
  if (reads.length) payload.reads = reads;
  if (assessments.length) payload.assessments = assessments;
  if (activity.length) payload.activity = activity;
  if (memoryLanguage) payload.memoryLanguage = memoryLanguage;
  if (typeAlong.length) payload.typeAlong = typeAlong;
  if (memoryCards.length) payload.memoryCards = memoryCards;
  if (memoryRoomChoices.length) payload.memoryRoomChoices = memoryRoomChoices;
  return trimGuestImportPayload(payload, runtime);
}

function guestImportIdempotencyKey(): string {
  try {
    const existing = sessionStorage.getItem(STORAGE_KEYS.GUEST_IMPORT_IDEMPOTENCY);
    if (existing && existing.length >= 8) return existing;
    const next = randomId();
    sessionStorage.setItem(STORAGE_KEYS.GUEST_IMPORT_IDEMPOTENCY, next);
    return next;
  } catch {
    return randomId();
  }
}

function forgetGuestImportIdempotencyKey(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEYS.GUEST_IMPORT_IDEMPOTENCY);
  } catch {
    // Storage may be unavailable — the next import mints a fresh key.
  }
}

/**
 * Push local guest learner state to the signed-in account. No-op when there is
 * nothing to import. Failures are non-fatal — callers still run hydrate merge.
 * An import the server refused for good comes back ok, with its 409 code
 * (`guest_import_used` / `guest_import_closed`), so the caller can say so.
 */
export async function importGuestLearningState(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<SyncResult | null> {
  const payload = buildGuestImportPayload(runtime);
  let imported: SyncResult | null = null;
  let spent: SyncResult | null = null;
  if (hasEntries(payload)) {
    imported = await guestImportLearnerState(payload, guestImportIdempotencyKey());
    if (!imported.ok && imported.code === 'conflict') {
      // The key was recorded with an earlier body (its response was lost, then
      // local state changed). The server upserts are latched, so importing the
      // current body under a fresh key is safe; retry once.
      forgetGuestImportIdempotencyKey();
      imported = await guestImportLearnerState(payload, guestImportIdempotencyKey());
    }
    if (imported.code === 'guest_import_used' || imported.code === 'guest_import_closed') {
      // Final, not a failure to retry: the account already imported a guest
      // device or is past its first 14 days. The hydrate merge keeps this
      // browser's work.
      spent = { ...imported, ok: true };
      forgetGuestImportIdempotencyKey();
    } else if (imported.ok) {
      forgetGuestImportIdempotencyKey();
    } else {
      return imported;
    }
  }
  // Append-only recall evidence has its own trusted endpoint rather than the
  // snapshot upsert. The stable attempt id makes a migration retry idempotent.
  const recall = await importPendingPublicRecall();
  // The attempt push is Pro-only; the activation ping is for every account, so
  // a Free signup who walked a public room still counts as activated (281).
  if (recall !== null) void pingActivity('recall');
  // The import cannot carry a guest's checkpoint score; the grader regrades the
  // kept answers instead. An attempt that never reached it fails the migration,
  // which retries.
  const replayed = await replayGuestCheckpointAnswers();
  if (replayed && !replayed.ok) return replayed;
  if (recall && !recall.ok) return recall;
  return spent ?? recall ?? imported;
}
