import type { AnalyticsParams, AnalyticsPattern } from '@/lib/analytics/track';
import { track } from '@/lib/analytics/track';
import { pagePath, replaceAppUrl } from '@/lib/navigation/appRoute';
import {
  FREE_PRACTICE_RECALL_CONTRACT,
  type FreePracticeRecallId,
} from '@/lib/freePracticeContract';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';

export const VERSION = 1 as const;
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface PublicProblemActivation {
  version: typeof VERSION;
  itemId: FreePracticeRecallId;
  pattern: AnalyticsPattern;
  recallAnswer: string;
  recallOutcome: 'correct' | 'wrong';
  recallCompletedAt: string;
  returnPath: string;
  localProgressRecorded: boolean;
  recallImported: boolean;
  signInCompletedAt?: string;
  accountCreatedAt?: string;
  firstRunCompletedAt?: string;
}

interface PublicProblemActivationState {
  memoryPending: PublicProblemActivation | null;
}

const PUBLIC_PROBLEM_ACTIVATION_TOKEN = createRuntimeToken<PublicProblemActivationState>(
  'store/acquisition/publicProblemActivationState',
);

function stateOf(runtime: AppRuntime): PublicProblemActivationState {
  return runtime.get(PUBLIC_PROBLEM_ACTIVATION_TOKEN, (rt) => {
    const state: PublicProblemActivationState = { memoryPending: null };
    onAccountDeparture(rt, () => {
      state.memoryPending = null;
    });
    return state;
  });
}

export function isPublicItemId(value: string): value is FreePracticeRecallId {
  return Object.prototype.hasOwnProperty.call(FREE_PRACTICE_RECALL_CONTRACT, value);
}

function normalized(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function recallOutcome(
  answer: string,
  expected: string,
  acceptedAnswers: readonly string[] = [],
): 'correct' | 'wrong' {
  const actual = normalized(answer);
  if (!actual) return 'wrong';
  // The whole answer has to be the expected phrase. A sentence that only
  // mentions it ("not two pointers", "arrays, with two pointers moving inward")
  // is not that phrase.
  return [expected, ...acceptedAnswers].some((candidate) => {
    const target = normalized(candidate);
    return target.length > 0 && actual === target;
  })
    ? 'correct'
    : 'wrong';
}

export function recallStorageKey(itemId: string): string {
  return STORAGE_KEYS.PUBLIC_PROBLEM_RECALL(itemId);
}

function parsePending(value: unknown): PublicProblemActivation | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<PublicProblemActivation>;
  if (
    row.version !== VERSION ||
    typeof row.itemId !== 'string' ||
    !isPublicItemId(row.itemId) ||
    row.pattern !== FREE_PRACTICE_RECALL_CONTRACT[row.itemId].pattern ||
    typeof row.recallAnswer !== 'string' ||
    (row.recallOutcome !== 'correct' && row.recallOutcome !== 'wrong') ||
    typeof row.recallCompletedAt !== 'string' ||
    typeof row.returnPath !== 'string' ||
    typeof row.localProgressRecorded !== 'boolean' ||
    typeof row.recallImported !== 'boolean'
  ) {
    return null;
  }
  const completedAt = Date.parse(row.recallCompletedAt);
  if (!Number.isFinite(completedAt) || Date.now() - completedAt > MAX_AGE_MS) return null;
  if (completedAt > Date.now() + 5 * 60 * 1000) return null;
  const returnPath = `${pagePath('workspace')}?item=${encodeURIComponent(row.itemId)}&focus=problem&recall=public`;
  if (row.returnPath !== returnPath) return null;
  for (const stamp of [row.signInCompletedAt, row.accountCreatedAt, row.firstRunCompletedAt]) {
    if (stamp !== undefined && (typeof stamp !== 'string' || !Number.isFinite(Date.parse(stamp)))) {
      return null;
    }
  }
  return row as PublicProblemActivation;
}

export function readSessionJson(key: string): unknown {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

export function writePending(
  value: PublicProblemActivation,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (runtime) stateOf(runtime).memoryPending = value;
  try {
    sessionStorage.setItem(STORAGE_KEYS.PENDING_PUBLIC_PROBLEM_ACTIVATION, JSON.stringify(value));
  } catch {
    // A provided runtime copy still preserves an in-page account handoff.
  }
}

export function readPublicProblemActivation(
  runtime: AppRuntime = currentAppRuntime(),
): PublicProblemActivation | null {
  const stored = parsePending(readSessionJson(STORAGE_KEYS.PENDING_PUBLIC_PROBLEM_ACTIVATION));
  const memoryPending = stateOf(runtime).memoryPending;
  const pending = stored ?? parsePending(memoryPending);
  if (pending && runtime) stateOf(runtime).memoryPending = pending;
  return pending;
}

/** Emit the gate conversion once, retain account creation, and restore the exact Run destination. */
export function completePublicProblemSignIn(
  created: boolean,
  method: AnalyticsParams['method'] | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const pending = readPublicProblemActivation(runtime);
  if (!pending) return;
  let next = pending;
  if (!pending.signInCompletedAt) {
    track('coding_signin_gate_complete', {
      ...(method ? { method } : {}),
      pattern: pending.pattern,
      surface: 'learning_problem',
    });
    next = { ...next, signInCompletedAt: new Date().toISOString() };
  }
  if (created && !pending.accountCreatedAt) {
    next = { ...next, accountCreatedAt: new Date().toISOString() };
  }
  if (next !== pending) writePending(next, runtime);
  const currentItem =
    typeof location === 'undefined'
      ? null
      : (new URLSearchParams(location.search).get('item')?.trim() ?? null);
  if (
    typeof location !== 'undefined' &&
    (location.pathname !== pagePath('workspace') || currentItem !== pending.itemId)
  ) {
    replaceAppUrl(pending.returnPath);
  }
}

/** Latch only the first trusted judged completion for the retained public problem. */
export function completePublicProblemFirstRun(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): PublicProblemActivation | null {
  const pending = readPublicProblemActivation(runtime);
  if (
    !pending ||
    pending.itemId !== itemId ||
    !pending.accountCreatedAt ||
    pending.firstRunCompletedAt
  ) {
    return null;
  }
  const completed = { ...pending, firstRunCompletedAt: new Date().toISOString() };
  writePending(completed, runtime);
  return completed;
}

/** Drop the one-account handoff, including the learner's raw recall answer. */
export function clearPublicProblemActivation(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) stateOf(runtime).memoryPending = null;
  try {
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_PUBLIC_PROBLEM_ACTIVATION);
    for (const itemId of Object.keys(FREE_PRACTICE_RECALL_CONTRACT)) {
      sessionStorage.removeItem(recallStorageKey(itemId));
    }
  } catch {
    // ignore
  }
}

/** @internal */
export function resetPublicProblemActivationForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  clearPublicProblemActivation(runtime);
}
