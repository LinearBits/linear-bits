/**
 * Practice counters that add up across devices (gap analysis C10): the pending
 * increments a PUT /api/progress push carries, and how its ack settles them.
 * progress.ts owns the counters themselves; this module never imports it.
 */
import type { SyncResult } from '@/lib/network/syncResult';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { isRecord } from '@/lib/utils/isRecord';
import { pushProgress, type ProblemProgressRow } from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { learningEventQueueScope } from './learningEventQueue';
import { nonNegativeInt } from './normalize';
import { readStorageJson, removeStorageValue, writeStorageJson, type StorageKey } from './storage';

const KEY = STORAGE_KEYS.PROGRESS;

/**
 * Practice this device has not yet had acknowledged, per problem, under the id
 * the next push sends it with (`attemptsDelta`, `correctDelta`, `incrementId`
 * on a PUT /api/progress row). Absolute counters merge with greatest(), so two
 * devices that practised offline kept only the larger count; the server adds
 * an increment under its per-push latch (one attempt, one correct) and answers
 * what it added in `applied`, and the rest waits here under a fresh id. A
 * retried id adds nothing, so a lost ack cannot count twice.
 *
 * Kept per account scope and never for a guest, whose practice reaches an
 * account through the one-time guest import of its absolute counters.
 */
export interface PendingProgressIncrement {
  id: string;
  attempts: number;
  correct: number;
}

export type ProgressPushRow = ProblemProgressRow & {
  attemptsDelta?: number;
  correctDelta?: number;
  incrementId?: string;
};

/** The guest scope learningEventQueue binds before sign-in. */
const GUEST_INCREMENT_SCOPE = 'guest';
const MAX_PENDING_DELTA = 10_000;

function incrementsKeyFor(scope: string): StorageKey {
  return `${KEY}:increments:${scope}` as StorageKey;
}

function isPendingIncrement(value: unknown): value is PendingProgressIncrement {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    Number.isInteger(value.attempts) &&
    Number.isInteger(value.correct) &&
    (value.attempts as number) >= 0 &&
    (value.correct as number) >= 0
  );
}

export function readPendingIncrements(scope: string): Record<string, PendingProgressIncrement> {
  if (scope === GUEST_INCREMENT_SCOPE) return {};
  const raw = readStorageJson<unknown>(incrementsKeyFor(scope), {});
  const pending: Record<string, PendingProgressIncrement> = {};
  if (!isRecord(raw)) return pending;
  for (const [problemId, value] of Object.entries(raw)) {
    if (isPendingIncrement(value)) pending[problemId] = value;
  }
  return pending;
}

function writePendingIncrements(
  scope: string,
  pending: Record<string, PendingProgressIncrement>,
): void {
  if (scope === GUEST_INCREMENT_SCOPE) return;
  if (Object.keys(pending).length === 0) removeStorageValue(incrementsKeyFor(scope));
  else writeStorageJson(incrementsKeyFor(scope), pending);
}

/** A lowercase v4 UUID, the only increment id the server accepts. */
function newIncrementId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Counts one attempt toward this account's next push. */
export function addPendingIncrement(problemId: string, correct: boolean): void {
  const scope = learningEventQueueScope();
  if (scope === GUEST_INCREMENT_SCOPE) return;
  const pending = readPendingIncrements(scope);
  const prev = pending[problemId];
  pending[problemId] = {
    id: prev?.id ?? newIncrementId(),
    attempts: Math.min(MAX_PENDING_DELTA, (prev?.attempts ?? 0) + 1),
    correct: Math.min(MAX_PENDING_DELTA, (prev?.correct ?? 0) + (correct ? 1 : 0)),
  };
  writePendingIncrements(scope, pending);
}

/** Attaches each row's pending increment to the push. */
export function withPendingIncrements(
  rows: ProblemProgressRow[],
  scope: string,
): ProgressPushRow[] {
  const pending = readPendingIncrements(scope);
  return rows.map((row) => {
    const inc = pending[row.problemId];
    if (!inc || inc.attempts + inc.correct === 0) return row;
    return { ...row, attemptsDelta: inc.attempts, correctDelta: inc.correct, incrementId: inc.id };
  });
}

/**
 * Takes what the server added off each sent increment and reports whether any
 * remains for a stored row (the push is then still pending). An increment the
 * ack does not answer (a server that merges absolutes only) or that the server
 * could add nothing of (a counter at its cap) is dropped: the absolute merge
 * covers it. A row dropped as locked keeps its increment and id for the retry.
 */
export function settleProgressIncrements(
  scope: string,
  pushedRows: ProgressPushRow[],
  result: SyncResult,
): boolean {
  if (!result.ok) return false;
  const sent = pushedRows.filter((row) => row.incrementId);
  if (sent.length === 0) return false;
  const ack = isRecord(result.value) ? result.value : undefined;
  const stored = Array.isArray(ack?.problems) ? (ack.problems as ProblemProgressRow[]) : [];
  const storedIds = new Set(stored.map((row) => canonicalItemId(row.problemId.trim())));
  const applied = new Map<string, { attempts: number; correct: number }>();
  for (const entry of Array.isArray(ack?.applied) ? ack.applied : []) {
    if (isRecord(entry) && typeof entry.incrementId === 'string') {
      applied.set(entry.incrementId, {
        attempts: nonNegativeInt(entry.attempts),
        correct: nonNegativeInt(entry.correct),
      });
    }
  }
  const pending = readPendingIncrements(scope);
  let remaining = false;
  for (const row of sent) {
    const inc = pending[row.problemId];
    if (!inc || inc.id !== row.incrementId || !storedIds.has(row.problemId)) continue;
    const added = applied.get(inc.id);
    if (!added || added.attempts + added.correct === 0) {
      delete pending[row.problemId];
      continue;
    }
    const attempts = Math.max(0, inc.attempts - added.attempts);
    const correct = Math.max(0, inc.correct - added.correct);
    if (attempts + correct === 0) {
      delete pending[row.problemId];
      continue;
    }
    pending[row.problemId] = { id: newIncrementId(), attempts, correct };
    remaining = true;
  }
  writePendingIncrements(scope, pending);
  return remaining;
}

/**
 * One progress push with this account's pending increments attached. While any
 * increment remains after the ack, the push reports `counters_short_pending`
 * so the sync engine pushes again; `report` reads the rest of the ack.
 */
export async function pushWithIncrements(
  rows: ProblemProgressRow[],
  opts: Parameters<typeof pushProgress>[1],
  report: (rows: ProblemProgressRow[], result: SyncResult) => SyncResult,
): Promise<SyncResult> {
  const scope = learningEventQueueScope();
  const sent = withPendingIncrements(rows, scope);
  const result = await pushProgress(sent, opts);
  const incrementsLeft = settleProgressIncrements(scope, sent, result);
  const reported = report(sent, result);
  if (reported.ok && incrementsLeft) {
    return { ok: false, retryable: true, status: result.status, code: 'counters_short_pending' };
  }
  return reported;
}
