import { useEffect, useReducer, useRef } from 'react';
import type { Course } from '@/content/types';
import { courseCompletionProgress } from '@/content/courseCompletion';
import { completeEnrollment } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { upsertEnrollment, useEnrollments } from '@/store/persistence/enrollments';

/** Refusals in a row before a course stops asking for the rest of the session. */
const REFUSAL_LIMIT = 3;
const MAX_RETRY_DELAY_MS = 5 * 60_000;

function retryDelayMs(failures: number): number {
  return Math.min(5_000 * 4 ** (failures - 1), MAX_RETRY_DELAY_MS);
}

/** 4xx other than timeout/rate limit: the server looked and said no. */
function isRefusal(res: { status: number; reason?: string }): boolean {
  return (
    res.status >= 400 &&
    res.status < 500 &&
    res.status !== 408 &&
    res.status !== 429 &&
    res.reason === undefined
  );
}

type Backoff = { refusals: number; failures: number; retryAt: number };

/**
 * One request book per page, keyed by `account:course`. WorkspaceRoot and
 * LearnMapPage both run this hook, and each used to keep its own in-flight set
 * and backoff: both POSTed the same completion at once, and a remount started
 * the refusal count over.
 */
const inFlight = new Set<string>();
/** In flight while that course's evidence changed: its answer may be stale. */
const recheckAfterFlight = new Set<string>();
const backoffs = new Map<string, Backoff>();
const retryTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** Mounted hooks per account; an answer for an account nobody shows is dropped. */
const mountedAccounts = new Map<string, number>();
const rechecks = new Set<() => void>();

function accountShown(accountId: string): boolean {
  return (mountedAccounts.get(accountId) ?? 0) > 0;
}

function recheckAll(): void {
  for (const recheck of [...rechecks]) recheck();
}

function scheduleRetry(key: string, accountId: string, refused: boolean): void {
  const prior = backoffs.get(key) ?? { refusals: 0, failures: 0, retryAt: 0 };
  const next = {
    refusals: refused ? prior.refusals + 1 : prior.refusals,
    failures: prior.failures + 1,
    retryAt: Infinity,
  };
  backoffs.set(key, next);
  if (next.refusals >= REFUSAL_LIMIT) return;
  const delay = retryDelayMs(next.failures);
  next.retryAt = Date.now() + delay;
  const existing = retryTimers.get(key);
  if (existing) clearTimeout(existing);
  retryTimers.set(
    key,
    setTimeout(() => {
      retryTimers.delete(key);
      if (accountShown(accountId)) recheckAll();
    }, delay),
  );
}

/**
 * Ask the server to latch one course. `evidenceChanged` says the caller re-ran
 * because progress moved (not because it just mounted or was told to recheck),
 * so a request already in flight may answer for old evidence.
 */
function requestCompletion(accountId: string, courseId: string, evidenceChanged: boolean): void {
  const key = `${accountId}:${courseId}`;
  if (inFlight.has(key)) {
    if (evidenceChanged) recheckAfterFlight.add(key);
    return;
  }
  if (Date.now() < (backoffs.get(key)?.retryAt ?? 0)) return;
  inFlight.add(key);
  void completeEnrollment(courseId)
    .then((res) => {
      if (!accountShown(accountId)) return;
      if (res.ok && res.data?.completedAt) {
        backoffs.delete(key);
        upsertEnrollment(courseId, {
          progress: res.data.progress,
          completedAt: Date.parse(res.data.completedAt),
        });
        return;
      }
      // Evidence changed while this was in flight: the answer is stale and
      // the recheck below asks again.
      if (recheckAfterFlight.has(key)) return;
      scheduleRetry(key, accountId, !res.ok && isRefusal(res));
    })
    .catch(() => {
      if (accountShown(accountId) && !recheckAfterFlight.has(key)) {
        scheduleRetry(key, accountId, false);
      }
    })
    .finally(() => {
      inFlight.delete(key);
      if (recheckAfterFlight.delete(key) && accountShown(accountId)) recheckAll();
    });
}

/** Test helper: forget every request, backoff and timer. */
export function resetCourseCompletionRequestsForTests(): void {
  for (const timer of retryTimers.values()) clearTimeout(timer);
  retryTimers.clear();
  inFlight.clear();
  recheckAfterFlight.clear();
  backoffs.clear();
  mountedAccounts.clear();
  rechecks.clear();
}

/**
 * Latch course completion only after the server verifies required items.
 * Guest practice stays local. `isComplete` is the learning-state resolver's
 * verdict, which already follows the server's course evidence (a passed
 * Recall Dojo completes a problem).
 */
export function useCourseCompletionLatch(
  courses: readonly Course[],
  isComplete: (itemId: string) => boolean,
  enabled = true,
): void {
  const auth = useAuthOptional();
  const { canMark, pending } = usePersonalizationAccess({ source: 'course-completion' });
  const accountId =
    enabled && canMark && !pending && auth?.profile && !auth.isAnonymous && !auth.impersonating
      ? auth.userId
      : null;
  const [recheckVersion, recheck] = useReducer((version: number) => version + 1, 0);
  const { byCourse } = useEnrollments();
  /** The evidence this mount last asked with, to tell a progress change from a recheck. */
  const lastEvidence = useRef<readonly unknown[] | null>(null);

  useEffect(() => {
    rechecks.add(recheck);
    return () => {
      rechecks.delete(recheck);
    };
  }, []);

  useEffect(() => {
    if (!accountId) return;
    mountedAccounts.set(accountId, (mountedAccounts.get(accountId) ?? 0) + 1);
    return () => {
      const left = (mountedAccounts.get(accountId) ?? 1) - 1;
      if (left > 0) mountedAccounts.set(accountId, left);
      else mountedAccounts.delete(accountId);
    };
  }, [accountId]);

  useEffect(() => {
    const evidence = [accountId, courses, isComplete, byCourse] as const;
    const previous = lastEvidence.current;
    lastEvidence.current = evidence;
    if (!accountId) return;
    const evidenceChanged =
      previous !== null &&
      previous[0] === accountId &&
      evidence.some((value, index) => index > 0 && value !== previous[index]);

    for (const course of courses) {
      if (courseCompletionProgress(course, isComplete) < 1) continue;
      const existing = byCourse[course.id];
      if (existing?.completedAt != null && existing.progress >= 1) continue;
      requestCompletion(accountId, course.id, evidenceChanged);
    }
  }, [courses, isComplete, byCourse, accountId, recheckVersion]);
}
