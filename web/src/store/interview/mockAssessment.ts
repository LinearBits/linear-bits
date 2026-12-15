/**
 * Timed multi-problem assessment — pure session logic.
 *
 * The flagship study plan advertises a timed mock: choose any four problems from
 * this week and complete them in 70 minutes. This is the runner behind it.
 *
 * Nothing here grades anything: the canonical suite in the Run Studio is still
 * the only judge, and it already latches `runPassedAt` on the progress store
 * when a learner's own code clears every case. A verdict is therefore just
 * "did that latch move inside this session's window", which is why the mock can
 * span four problems without forking a single line of run/judge machinery.
 *
 * Kept free of React and content imports so the clock, the selection rule and
 * the report are unit-testable on their own — the HUD is a thin shell over them.
 */

/** A catalog problem considered for a mock, plus what makes it gradable. */
export interface MockCandidate {
  itemId: string;
  title: string;
  /** Authored executable checks. Zero means no canonical suite — ungradable. */
  runnerCaseCount: number;
  /** Pattern/topic label for the "what to review" list. */
  topic?: string;
}

export interface MockAssessmentSession {
  /** Stable plan identity for this local mock session. */
  id: string;
  title: string;
  itemIds: string[];
  durationMs: number;
  /** Epoch ms the clock started. */
  startedAt: number;
  /** 0-based position in `itemIds`. */
  index: number;
  /** Accumulated wall time per problem, keyed by item id. */
  timeByItem: Record<string, number>;
  /** Epoch ms the current problem was opened — closed out on every move. */
  segmentStartedAt: number;
  /** Set once the session is over; null while it is live. */
  submittedAt: number | null;
  /** True when the clock ran out rather than the learner pressing submit. */
  autoSubmitted: boolean;
  /** Canonical run outcomes observed during this sitting, keyed by problem id. */
  evidenceByItem: Record<string, MockProblemEvidence>;
  /** Trusted checks, including short-lived settled tombstones, keyed by problem id. */
  pendingVerificationByItem: Record<string, MockPendingVerification[]>;
}

export interface MockPendingVerification {
  /** Opaque capability required to settle this exact verification request. */
  token: string;
  /** Timestamp of the local attempt being verified. */
  attemptedAt: number;
  /** Wall-clock deadline after which a lost request can no longer lock the report. */
  expiresAt: number;
  /** Retained until expiry so a stale tab cannot resurrect an already-settled request. */
  settled: boolean;
}

/** Default assessment shape, matching the printed plan copy. */
export const MOCK_PROBLEM_COUNT = 4;
export const MOCK_DURATION_MINUTES = 70;

/** Score at or above which the mock counts as passed (3 of 4 problems). */
const MOCK_PASS_PCT = 75;

/**
 * Pick the problems for a mock.
 *
 * Only ~2 in 3 catalog problems carry a canonical suite, and a problem nothing
 * can grade would silently score zero no matter how good the answer — so the
 * ungradable ones are dropped rather than shown and marked wrong.
 */
export function selectMockProblems(
  candidates: readonly MockCandidate[],
  count = MOCK_PROBLEM_COUNT,
): MockCandidate[] {
  const wanted = Math.max(1, Math.floor(count));
  const seen = new Set<string>();
  const picked: MockCandidate[] = [];
  for (const candidate of candidates) {
    if (candidate.runnerCaseCount <= 0) continue;
    const id = candidate.itemId.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    picked.push({ ...candidate, itemId: id });
    if (picked.length === wanted) break;
  }
  return picked;
}

export interface StartMockInput {
  id: string;
  title: string;
  problems: readonly MockCandidate[];
  durationMinutes?: number;
  now?: number;
}

export function startMockAssessment({
  id,
  title,
  problems,
  durationMinutes = MOCK_DURATION_MINUTES,
  now = Date.now(),
}: StartMockInput): MockAssessmentSession | null {
  const itemIds = problems.map((p) => p.itemId.trim()).filter(Boolean);
  if (itemIds.length === 0) return null;
  const minutes =
    Number.isFinite(durationMinutes) && durationMinutes > 0
      ? durationMinutes
      : MOCK_DURATION_MINUTES;
  return {
    id,
    title,
    itemIds,
    durationMs: Math.round(minutes * 60_000),
    startedAt: now,
    index: 0,
    timeByItem: {},
    segmentStartedAt: now,
    submittedAt: null,
    autoSubmitted: false,
    evidenceByItem: {},
    pendingVerificationByItem: {},
  };
}

/** Milliseconds left on the one global clock, never negative. */
export function mockRemainingMs(session: MockAssessmentSession, now: number): number {
  const end = session.submittedAt ?? now;
  return Math.max(0, session.durationMs - Math.max(0, end - session.startedAt));
}

export function mockExpired(session: MockAssessmentSession, now: number): boolean {
  return session.submittedAt === null && mockRemainingMs(session, now) <= 0;
}

/**
 * Close out the time spent on the current problem. Called on every move and on
 * submit so the per-problem breakdown is complete without a per-render ticker.
 */
function closeSegment(session: MockAssessmentSession, now: number): Record<string, number> {
  const current = session.itemIds[session.index];
  if (!current) return session.timeByItem;
  const spent = Math.max(0, now - session.segmentStartedAt);
  if (spent === 0) return session.timeByItem;
  return { ...session.timeByItem, [current]: (session.timeByItem[current] ?? 0) + spent };
}

/**
 * Move to another problem. Drafts live in the Run Studio's own per-item store,
 * so moving never touches the learner's code — only the clock bookkeeping.
 */
export function moveToMockProblem(
  session: MockAssessmentSession,
  index: number,
  now = Date.now(),
): MockAssessmentSession {
  if (session.submittedAt !== null) return session;
  if (now >= session.startedAt + session.durationMs) return session;
  const total = session.itemIds.length;
  const next = Math.min(Math.max(0, Math.floor(index)), Math.max(0, total - 1));
  if (next === session.index) return session;
  return {
    ...session,
    timeByItem: closeSegment(session, now),
    index: next,
    segmentStartedAt: now,
  };
}

export function submitMockAssessment(
  session: MockAssessmentSession,
  { now = Date.now(), auto = false }: { now?: number; auto?: boolean } = {},
): MockAssessmentSession {
  if (session.submittedAt !== null) return session;
  // Nothing may extend the assessment beyond its scheduled window. The timer
  // ticks once per second, so a manual click can otherwise land just after the
  // deadline before the expiry effect observes it.
  const at = Math.max(session.startedAt, Math.min(now, session.startedAt + session.durationMs));
  const deadlineReached = now >= session.startedAt + session.durationMs;
  return {
    ...session,
    timeByItem: closeSegment(session, at),
    submittedAt: at,
    autoSubmitted: auto || deadlineReached,
  };
}

export type MockVerdict =
  /** Cleared every canonical case inside the session window. */
  | 'passed'
  /** Ran or attempted it, never cleared the suite. */
  | 'attempted'
  /** Never opened. */
  | 'untouched';

/** What the progress store knows about one problem — see store/persistence/progress. */
export interface MockProblemEvidence {
  runPassedAt?: number | undefined;
  lastAttemptAt?: number | undefined;
}

export function mockProblemVerdict(
  evidence: MockProblemEvidence | undefined,
  session: MockAssessmentSession,
): MockVerdict {
  if (!evidence) return 'untouched';
  const deadline = session.submittedAt ?? session.startedAt + session.durationMs;
  // Evidence from before the session (or after it closed) belongs to a
  // different sitting — a problem solved last week is not solved in this mock.
  const inWindow = (at: number | undefined): boolean =>
    typeof at === 'number' && at >= session.startedAt && at <= deadline;
  if (inWindow(evidence.runPassedAt)) return 'passed';
  if (inWindow(evidence.lastAttemptAt)) return 'attempted';
  return 'untouched';
}

interface MockProblemResult {
  itemId: string;
  title: string;
  topic?: string;
  verdict: MockVerdict;
  timeSpentMs: number;
}

export interface MockAssessmentReport {
  id: string;
  title: string;
  results: MockProblemResult[];
  solved: number;
  total: number;
  scorePct: number;
  passed: boolean;
  /** Wall time actually used, capped at the budget. */
  elapsedMs: number;
  autoSubmitted: boolean;
  /** Topics behind the problems that were not solved, de-duplicated in order. */
  review: string[];
}

export function buildMockReport(
  session: MockAssessmentSession,
  problems: readonly MockCandidate[],
  evidence: Record<string, MockProblemEvidence | undefined>,
): MockAssessmentReport {
  const byId = new Map(problems.map((p) => [p.itemId, p]));
  const results: MockProblemResult[] = session.itemIds.map((itemId) => {
    const problem = byId.get(itemId);
    return {
      itemId,
      title: problem?.title ?? itemId,
      ...(problem?.topic ? { topic: problem.topic } : {}),
      verdict: mockProblemVerdict(evidence[itemId], session),
      timeSpentMs: session.timeByItem[itemId] ?? 0,
    };
  });
  const total = results.length;
  const solved = results.filter((r) => r.verdict === 'passed').length;
  const scorePct = total === 0 ? 0 : Math.round((solved / total) * 100);
  const review: string[] = [];
  for (const result of results) {
    if (result.verdict === 'passed') continue;
    const topic = result.topic ?? result.title;
    if (!review.includes(topic)) review.push(topic);
  }
  const end = session.submittedAt ?? session.startedAt + session.durationMs;
  return {
    id: session.id,
    title: session.title,
    results,
    solved,
    total,
    scorePct,
    passed: scorePct >= MOCK_PASS_PCT,
    elapsedMs: Math.min(session.durationMs, Math.max(0, end - session.startedAt)),
    autoSubmitted: session.autoSubmitted,
    review,
  };
}
