/**
 * A guest's checkpoint answers, kept on this device until sign-in.
 *
 * The grader stores nothing for a guest (`saved: false`) and the guest import
 * drops assessment rows, because a client-supplied score is not evidence. What
 * the server can trust is the answers themselves: after sign-in each kept
 * attempt is posted to the grader under the account. A grade the account saves
 * replaces the local record; one it cannot (the checkpoint changed, or the
 * account cannot save) leaves "unverified — retake to save", never a pass.
 */
import { gradeCheckpoint } from '@/platform/api/learningApi';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readStorageJson, removeStorageValue, writeStorageJson } from './storage';
import { acceptServerCheckpointRecord, markCheckpointUnverified } from './assessments';

const KEY = STORAGE_KEYS.GUEST_CHECKPOINT_ANSWERS;
export const GUEST_CHECKPOINT_ANSWERS_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_GUEST_CHECKPOINT_ANSWERS = 50;
const MAX_ANSWERS_PER_CHECKPOINT = 200;
const MAX_ID_CHARS = 200;

interface KeptAttempt {
  answers: Record<string, string>;
  contentVersion?: string;
  /** Score the guest saw, so the best attempt is the one kept. */
  pct: number;
  at: number;
}

type KeptAttempts = Record<string, KeptAttempt>;

function shortString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_CHARS;
}

function readAttempt(value: unknown): KeptAttempt | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<KeptAttempt>;
  if (!raw.answers || typeof raw.answers !== 'object' || Array.isArray(raw.answers)) return null;
  const answers = Object.entries(raw.answers).filter(
    (entry): entry is [string, string] => shortString(entry[0]) && shortString(entry[1]),
  );
  if (answers.length === 0 || answers.length > MAX_ANSWERS_PER_CHECKPOINT) return null;
  if (typeof raw.pct !== 'number' || !Number.isFinite(raw.pct)) return null;
  if (typeof raw.at !== 'number' || !Number.isFinite(raw.at)) return null;
  return {
    answers: Object.fromEntries(answers),
    ...(shortString(raw.contentVersion) ? { contentVersion: raw.contentVersion } : {}),
    pct: Math.min(100, Math.max(0, Math.round(raw.pct))),
    at: raw.at,
  };
}

/** An own property, so a prototype-named checkpoint id cannot poison the map. */
function setOwn(kept: KeptAttempts, id: string, attempt: KeptAttempt): void {
  Object.defineProperty(kept, id, {
    value: attempt,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function readKept(now = Date.now()): KeptAttempts {
  const raw = readStorageJson<Record<string, unknown>>(
    KEY,
    {},
    (value): value is Record<string, unknown> =>
      !!value && typeof value === 'object' && !Array.isArray(value),
  );
  const kept: KeptAttempts = {};
  for (const [id, value] of Object.entries(raw)) {
    const attempt = readAttempt(value);
    if (shortString(id) && attempt && now - attempt.at <= GUEST_CHECKPOINT_ANSWERS_TTL_MS) {
      setOwn(kept, id, attempt);
    }
  }
  return kept;
}

function writeKept(kept: KeptAttempts): void {
  const newestFirst = Object.entries(kept)
    .sort(([, left], [, right]) => right.at - left.at)
    .slice(0, MAX_GUEST_CHECKPOINT_ANSWERS);
  if (newestFirst.length === 0) removeStorageValue(KEY);
  else writeStorageJson(KEY, Object.fromEntries(newestFirst));
}

/** Keep a guest's graded attempt for replay at sign-in; the best score per checkpoint wins. */
export function keepGuestCheckpointAnswers(input: {
  checkpointId: string;
  answers: Record<string, string>;
  contentVersion?: string | undefined;
  pct: number;
}): void {
  const attempt = readAttempt({
    answers: input.answers,
    contentVersion: input.contentVersion,
    pct: input.pct,
    at: Date.now(),
  });
  if (!shortString(input.checkpointId) || !attempt) return;
  const kept = readKept();
  const previous = hasOwn(kept, input.checkpointId) ? kept[input.checkpointId] : undefined;
  if (previous && previous.pct > attempt.pct) return;
  setOwn(kept, input.checkpointId, attempt);
  writeKept(kept);
}

/** Worth another try on the next sign-in sync: the grader never answered for this account. */
function retryLater(status: number, reason?: string): boolean {
  return (
    reason === 'audience-changed' ||
    status === 0 ||
    status === 401 ||
    status === 429 ||
    status >= 500
  );
}

/**
 * Grade every kept attempt under the signed-in account. Returns a failure when
 * some attempt could not reach the grader, so the migration retries it; every
 * attempt the grader answered for leaves the device either way.
 */
export async function replayGuestCheckpointAnswers(): Promise<SyncResult | null> {
  let failure: SyncResult | null = null;
  for (const [checkpointId, attempt] of Object.entries(readKept())) {
    const graded = await gradeCheckpoint({
      checkpointId,
      answers: attempt.answers,
      ...(attempt.contentVersion ? { expectedContentVersion: attempt.contentVersion } : {}),
    });
    if (!graded.ok && retryLater(graded.status, graded.reason)) {
      failure ??= syncFailure(graded.status, graded.error);
      if (graded.reason === 'audience-changed') return failure;
      continue;
    }
    const kept = readKept();
    delete kept[checkpointId];
    writeKept(kept);
    const grade = graded.ok ? graded.data : null;
    if (
      grade &&
      grade.saved !== false &&
      grade.checkpointId === checkpointId &&
      Number.isFinite(grade.bestPct) &&
      Number.isFinite(grade.attempts)
    ) {
      const passedAt = grade.passedAt ? Date.parse(grade.passedAt) : NaN;
      acceptServerCheckpointRecord(checkpointId, {
        bestPct: grade.bestPct,
        attempts: grade.attempts,
        ...(Number.isFinite(passedAt) && passedAt > 0 ? { passedAt } : {}),
      });
    } else if (attempt.pct > 0) {
      markCheckpointUnverified(checkpointId, attempt.pct);
    }
  }
  return failure;
}
