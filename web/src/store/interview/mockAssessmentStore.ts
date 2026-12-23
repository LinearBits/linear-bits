import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  buildMockReport,
  mockExpired,
  moveToMockProblem,
  selectMockProblems,
  startMockAssessment,
  submitMockAssessment,
  type MockAssessmentReport,
  type MockAssessmentSession,
  type MockCandidate,
  type MockPendingVerification,
  type StartMockInput,
} from './mockAssessment';
import {
  EMPTY_MOCK_STORE_STATE,
  MOCK_VERIFICATION_TTL_MS,
  prunePendingVerificationMap,
  reportEvidence,
  type MockStoreState,
} from './mockAssessmentPersistence';
import {
  activateAudience,
  clearMockAssessmentForAccountCleanup,
  clearOwnedSession,
  commitState,
  getRawMockState,
  identityForAudience,
  isEphemeralAudience,
  mockAssessmentAudienceForAuth,
  mockAssessmentSnapshot,
  nextOpaqueToken,
  nextRevision,
  ownedState,
  reconcileFromStorage,
  resetMockAssessmentForTests,
  setOwnedState,
  subscribeMockState,
  type MockAssessmentAudience,
} from './mockAssessmentState';

export {
  MOCK_VERIFICATION_TTL_MS,
  mockAssessmentAudienceForAuth,
  mockAssessmentSnapshot,
  clearMockAssessmentForAccountCleanup,
  resetMockAssessmentForTests,
  type MockAssessmentAudience,
};

/**
 * Live state for the timed multi-problem assessment.
 *
 * Persisted to localStorage on every transition: an assessment runs for over an
 * hour across four problem surfaces, so a refresh, a crash or an accidental
 * back-navigation must not vaporise the clock. The learner's *code* is not in
 * here — the Run Studio already persists a draft per problem, which is what
 * makes moving between problems lossless.
 *
 * Module-scope rather than a provider because the composition root is owned
 * elsewhere; the bar, the report and any host chrome all read the same session.
 */
export interface BeginMockInput extends Omit<StartMockInput, 'problems'> {
  /** Everything eligible; ungradable problems are filtered out for you. */
  candidates: readonly MockCandidate[];
  count?: number;
}

/**
 * Start an assessment. Returns false when nothing in the pool carries a
 * canonical suite — the host should say so rather than open a mock that cannot
 * score anything.
 */
export function beginMockAssessment(
  audience: MockAssessmentAudience | null,
  { candidates, count, ...rest }: BeginMockInput,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  if (!audience) return false;
  activateAudience(audience, runtime);
  reconcileFromStorage(runtime);
  const identity = identityForAudience(audience);
  const current = getRawMockState(runtime);
  if (!identity || (current.ownerUserId === identity.userId && current.value.session)) return false;
  const problems = selectMockProblems(candidates, count);
  const session = startMockAssessment({ ...rest, problems });
  if (!session) return false;
  commitState(
    {
      ownerUserId: identity.userId,
      revision: nextRevision(runtime),
      sessionKey: nextOpaqueToken('session', runtime),
      value: { session, problems },
      clearedSessionKey: null,
    },
    runtime,
  );
  return true;
}

export function goToMockProblem(
  audience: MockAssessmentAudience | null,
  index: number,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  if (!audience || !current?.session) return;
  setOwnedState(
    audience,
    {
      ...current,
      session: moveToMockProblem(current.session, index, now),
    },
    runtime,
  );
}

export function nextMockProblem(
  audience: MockAssessmentAudience | null,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  if (!audience || !current?.session) return;
  goToMockProblem(audience, current.session.index + 1, now, runtime);
}

export function prevMockProblem(
  audience: MockAssessmentAudience | null,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  if (!audience || !current?.session) return;
  goToMockProblem(audience, current.session.index - 1, now, runtime);
}

export function recordMockAssessmentOutcome(
  audience: MockAssessmentAudience | null,
  itemId: string,
  outcome: 'attempted' | 'passed',
  at = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  const session = current?.session;
  const id = itemId.trim();
  if (
    !audience ||
    !session ||
    !id ||
    !session.itemIds.includes(id) ||
    !Number.isFinite(at) ||
    at < session.startedAt ||
    at > session.startedAt + session.durationMs
  ) {
    return;
  }
  const previous = session.evidenceByItem[id];
  if (
    session.submittedAt !== null &&
    (outcome !== 'passed' || at > session.submittedAt || previous?.lastAttemptAt !== at)
  ) {
    return;
  }
  const evidence = {
    ...previous,
    lastAttemptAt: Math.max(previous?.lastAttemptAt ?? at, at),
    ...(outcome === 'passed' ? { runPassedAt: Math.max(previous?.runPassedAt ?? at, at) } : {}),
  };
  setOwnedState(
    audience,
    {
      ...current,
      session: {
        ...session,
        evidenceByItem: { ...session.evidenceByItem, [id]: evidence },
      },
    },
    runtime,
  );
}

export function beginMockAssessmentVerification(
  audience: MockAssessmentAudience | null,
  itemId: string,
  at: number,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): string | null {
  const current = ownedState(audience, runtime);
  const session = current?.session;
  const id = itemId.trim();
  if (
    !audience ||
    !session ||
    session.submittedAt !== null ||
    !id ||
    !Number.isFinite(at) ||
    !Number.isFinite(now) ||
    session.evidenceByItem[id]?.lastAttemptAt !== at
  ) {
    return null;
  }
  const expiresAt = Math.min(now + MOCK_VERIFICATION_TTL_MS, at + MOCK_VERIFICATION_TTL_MS);
  if (expiresAt <= at) return null;
  const token = nextOpaqueToken('verification', runtime);
  const pendingVerificationByItem = prunePendingVerificationMap(
    session.pendingVerificationByItem,
    now,
  );
  const entry: MockPendingVerification = {
    token,
    attemptedAt: at,
    expiresAt,
    settled: false,
  };
  setOwnedState(
    audience,
    {
      ...current,
      session: {
        ...session,
        pendingVerificationByItem: {
          ...pendingVerificationByItem,
          [id]: [...(pendingVerificationByItem[id] ?? []), entry].sort((left, right) =>
            left.token.localeCompare(right.token),
          ),
        },
      },
    },
    runtime,
  );
  return token;
}

export function resolveMockAssessmentVerification(
  audience: MockAssessmentAudience | null,
  itemId: string,
  token: string,
  passed: boolean,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  const session = current?.session;
  const id = itemId.trim();
  const verificationToken = token.trim();
  const entries = session?.pendingVerificationByItem[id] ?? [];
  const pending = entries.find((entry) => entry.token === verificationToken && !entry.settled);
  if (!audience || !session || !id || !verificationToken || !pending) return;
  const pendingVerificationByItem = prunePendingVerificationMap(
    {
      ...session.pendingVerificationByItem,
      [id]: entries.map((entry) =>
        entry.token === verificationToken ? { ...entry, settled: true } : entry,
      ),
    },
    now,
  );
  const previous = session.evidenceByItem[id];
  const withinSubmittedWindow =
    session.submittedAt === null || pending.attemptedAt <= session.submittedAt;
  const evidenceByItem =
    passed && pending.expiresAt > now && withinSubmittedWindow && previous
      ? {
          ...session.evidenceByItem,
          [id]: {
            ...previous,
            lastAttemptAt: Math.max(
              previous.lastAttemptAt ?? pending.attemptedAt,
              pending.attemptedAt,
            ),
            runPassedAt: Math.max(previous.runPassedAt ?? pending.attemptedAt, pending.attemptedAt),
          },
        }
      : session.evidenceByItem;
  setOwnedState(
    audience,
    {
      ...current,
      session: { ...session, evidenceByItem, pendingVerificationByItem },
    },
    runtime,
  );
}

export function mockAssessmentHasPendingVerification(
  session: MockAssessmentSession,
  now = Date.now(),
): boolean {
  return Object.values(session.pendingVerificationByItem).some((entries) =>
    entries.some((entry) => !entry.settled && entry.expiresAt > now),
  );
}

export function expireMockAssessmentVerifications(
  audience: MockAssessmentAudience | null,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  if (!audience || !current?.session) return;
  // Writers keep each item's entries non-empty and token-sorted, so pruning can
  // only change the map by dropping an expired entry.
  const anyExpired = Object.values(current.session.pendingVerificationByItem).some(
    (entries) =>
      entries.length === 0 ||
      entries.some((entry) => !(Number.isFinite(entry.expiresAt) && entry.expiresAt > now)),
  );
  if (!anyExpired) return;
  const pendingVerificationByItem = prunePendingVerificationMap(
    current.session.pendingVerificationByItem,
    now,
  );
  setOwnedState(
    audience,
    {
      ...current,
      session: { ...current.session, pendingVerificationByItem },
    },
    runtime,
  );
}

/**
 * End the assessment and grade it.
 *
 * Grading reads outcomes recorded by the Run Studio during this sitting. A mock
 * never runs code of its own, so it cannot disagree with the judge.
 */
export function finishMockAssessment({
  audience,
  now = Date.now(),
  auto = false,
  runtime,
}: {
  audience: MockAssessmentAudience | null;
  now?: number;
  auto?: boolean;
  runtime?: AppRuntime;
}): MockAssessmentReport | null {
  const current = ownedState(audience, runtime);
  const live = current?.session;
  if (!audience || !live || live.submittedAt !== null) return null;
  const submitted = submitMockAssessment(live, { now, auto });
  const report = buildMockReport(submitted, current.problems, reportEvidence(submitted));
  setOwnedState(audience, { ...current, session: submitted }, runtime);
  return report;
}

/** Auto-submit when the clock has run out. No-op while time remains. */
export function expireMockAssessment(
  audience: MockAssessmentAudience | null,
  now = Date.now(),
  runtime: AppRuntime = currentAppRuntime(),
): MockAssessmentReport | null {
  const current = ownedState(audience, runtime);
  if (!current?.session || !mockExpired(current.session, now)) return null;
  return finishMockAssessment({
    audience,
    now,
    auto: true,
    ...{ runtime },
  });
}

/** Clear the session after the learner has read the report. */
export function dismissMockAssessment(
  audience: MockAssessmentAudience | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  if (!audience || !current?.session) return;
  if (mockAssessmentHasPendingVerification(current.session)) return;
  clearOwnedSession(audience, runtime);
}

/** Clear only the assessment owned by this audience. */
export function clearMockAssessment(
  audience: MockAssessmentAudience | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const current = ownedState(audience, runtime);
  if (!audience || !current?.session) return;
  clearOwnedSession(audience, runtime);
}

export interface MockAssessmentApi extends MockStoreState {
  /** The graded summary, or null while the assessment is still live. */
  report: MockAssessmentReport | null;
  next: () => void;
  prev: () => void;
  goTo: (index: number) => void;
  submit: () => void;
  dismiss: () => void;
  /** Drop a live assessment without grading it (a mis-start, a wrong plan). */
  abandon: () => void;
}

export function useMockAssessmentHasSession(audience: MockAssessmentAudience | null): boolean {
  const runtime = useAppRuntime();
  useEffect(() => activateAudience(audience, runtime), [audience, runtime]);
  const subscribe = useCallback(
    (listener: () => void) => subscribeMockState(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => {
    const identity = audience ? identityForAudience(audience) : null;
    const current = getRawMockState(runtime);
    return (
      !!identity &&
      identity.persist === !isEphemeralAudience(runtime) &&
      current.ownerUserId === identity.userId &&
      current.value.session !== null
    );
  }, [audience, runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useMockAssessment(audience: MockAssessmentAudience | null): MockAssessmentApi {
  const runtime = useAppRuntime();
  useEffect(() => activateAudience(audience, runtime), [audience, runtime]);
  const subscribe = useCallback(
    (listener: () => void) => subscribeMockState(listener, runtime),
    [runtime],
  );
  const getVisibleSnapshot = useMemo(
    () => () => {
      const identity = audience ? identityForAudience(audience) : null;
      const current = getRawMockState(runtime);
      return identity &&
        identity.persist === !isEphemeralAudience(runtime) &&
        current.ownerUserId === identity.userId
        ? current.value
        : EMPTY_MOCK_STORE_STATE;
    },
    [audience, runtime],
  );
  const snapshot = useSyncExternalStore(subscribe, getVisibleSnapshot, getVisibleSnapshot);
  const submitted = snapshot.session?.submittedAt != null;

  const next = useCallback(
    () => nextMockProblem(audience, undefined, runtime),
    [audience, runtime],
  );
  const prev = useCallback(
    () => prevMockProblem(audience, undefined, runtime),
    [audience, runtime],
  );
  const goTo = useCallback(
    (index: number) => goToMockProblem(audience, index, undefined, runtime),
    [audience, runtime],
  );
  const submit = useCallback(
    () => void finishMockAssessment({ audience, runtime }),
    [audience, runtime],
  );
  const dismiss = useCallback(() => dismissMockAssessment(audience, runtime), [audience, runtime]);
  const abandon = useCallback(() => clearMockAssessment(audience, runtime), [audience, runtime]);

  const report = useMemo(
    () =>
      submitted && snapshot.session
        ? buildMockReport(snapshot.session, snapshot.problems, reportEvidence(snapshot.session))
        : null,
    [submitted, snapshot.session, snapshot.problems],
  );

  return { ...snapshot, report, next, prev, goTo, submit, dismiss, abandon };
}
