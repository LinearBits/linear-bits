import { useEffect, useReducer, useRef } from 'react';
import type { Course } from '@/content/types';
import { courseCompletionProgress } from '@/content/courseCompletion';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
 * One request book per runtime, keyed by `account:course`. WorkspaceRoot and
 * LearnMapPage both run this hook, and each used to keep its own in-flight set
 * and backoff: both POSTed the same completion at once, and a remount started
 * the refusal count over.
 */
interface CourseCompletionState {
  inFlight: Set<string>;
  /** In flight while that course's evidence changed: its answer may be stale. */
  recheckAfterFlight: Set<string>;
  backoffs: Map<string, Backoff>;
  retryTimers: Map<string, ReturnType<typeof setTimeout>>;
  /** Mounted hooks per account; an answer for an account nobody shows is dropped. */
  mountedAccounts: Map<string, number>;
  rechecks: Set<() => void>;
}

const COURSE_COMPLETION_TOKEN = createRuntimeToken<CourseCompletionState>(
  'hooks/useCourseCompletionLatch',
);

function clearPendingCourseRequests(state: CourseCompletionState): void {
  for (const timer of state.retryTimers.values()) clearTimeout(timer);
  state.retryTimers.clear();
  state.inFlight.clear();
  state.recheckAfterFlight.clear();
  state.backoffs.clear();
}

function completionState(runtime: AppRuntime): CourseCompletionState {
  return runtime.get(COURSE_COMPLETION_TOKEN, (rt) => {
    const state: CourseCompletionState = {
      inFlight: new Set(),
      recheckAfterFlight: new Set(),
      backoffs: new Map(),
      retryTimers: new Map(),
      mountedAccounts: new Map(),
      rechecks: new Set(),
    };
    rt.onAccountReset(() => {
      clearPendingCourseRequests(state);
    });
    return state;
  });
}

function accountShown(state: CourseCompletionState, accountId: string): boolean {
  return (state.mountedAccounts.get(accountId) ?? 0) > 0;
}

function recheckAll(state: CourseCompletionState): void {
  for (const recheck of [...state.rechecks]) recheck();
}

function scheduleRetry(
  state: CourseCompletionState,
  key: string,
  accountId: string,
  refused: boolean,
): void {
  const prior = state.backoffs.get(key) ?? { refusals: 0, failures: 0, retryAt: 0 };
  const next = {
    refusals: refused ? prior.refusals + 1 : prior.refusals,
    failures: prior.failures + 1,
    retryAt: Infinity,
  };
  state.backoffs.set(key, next);
  if (next.refusals >= REFUSAL_LIMIT) return;
  const delay = retryDelayMs(next.failures);
  next.retryAt = Date.now() + delay;
  const existing = state.retryTimers.get(key);
  if (existing) clearTimeout(existing);
  state.retryTimers.set(
    key,
    setTimeout(() => {
      state.retryTimers.delete(key);
      if (accountShown(state, accountId)) recheckAll(state);
    }, delay),
  );
}

/**
 * Ask the server to latch one course. `evidenceChanged` says the caller re-ran
 * because progress moved (not because it just mounted or was told to recheck),
 * so a request already in flight may answer for old evidence.
 */
function requestCompletion(
  state: CourseCompletionState,
  accountId: string,
  courseId: string,
  evidenceChanged: boolean,
): void {
  const key = `${accountId}:${courseId}`;
  if (state.inFlight.has(key)) {
    if (evidenceChanged) state.recheckAfterFlight.add(key);
    return;
  }
  if (Date.now() < (state.backoffs.get(key)?.retryAt ?? 0)) return;
  state.inFlight.add(key);
  void completeEnrollment(courseId)
    .then((res) => {
      if (!accountShown(state, accountId)) return;
      if (res.ok && res.data?.completedAt) {
        state.backoffs.delete(key);
        upsertEnrollment(courseId, {
          progress: res.data.progress,
          completedAt: Date.parse(res.data.completedAt),
        });
        return;
      }
      // Evidence changed while this was in flight: the answer is stale and
      // the recheck below asks again.
      if (state.recheckAfterFlight.has(key)) return;
      scheduleRetry(state, key, accountId, !res.ok && isRefusal(res));
    })
    .catch(() => {
      if (accountShown(state, accountId) && !state.recheckAfterFlight.has(key)) {
        scheduleRetry(state, key, accountId, false);
      }
    })
    .finally(() => {
      state.inFlight.delete(key);
      if (state.recheckAfterFlight.delete(key) && accountShown(state, accountId)) recheckAll(state);
    });
}

/** Test helper: forget every request, backoff and timer on the given runtime. */
export function resetCourseCompletionRequestsForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = completionState(runtime);
  clearPendingCourseRequests(state);
  state.mountedAccounts.clear();
  state.rechecks.clear();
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
  const runtime = useAppRuntime();
  const state = completionState(runtime);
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
    state.rechecks.add(recheck);
    return () => {
      state.rechecks.delete(recheck);
    };
  }, [state]);

  useEffect(() => {
    if (!accountId) return;
    state.mountedAccounts.set(accountId, (state.mountedAccounts.get(accountId) ?? 0) + 1);
    return () => {
      const left = (state.mountedAccounts.get(accountId) ?? 1) - 1;
      if (left > 0) state.mountedAccounts.set(accountId, left);
      else state.mountedAccounts.delete(accountId);
    };
  }, [accountId, state]);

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
      requestCompletion(state, accountId, course.id, evidenceChanged);
    }
  }, [courses, isComplete, byCourse, accountId, recheckVersion, state]);
}
