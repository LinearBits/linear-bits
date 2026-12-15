import { STORAGE_KEYS } from '@/store/storageKeys';
import type {
  MockAssessmentSession,
  MockCandidate,
  MockPendingVerification,
} from './mockAssessment';

export const MOCK_ASSESSMENT_STORAGE_KEY = STORAGE_KEYS.MOCK_ASSESSMENT;
const PERSISTENCE_VERSION = 3 as const;
export const MOCK_VERIFICATION_TTL_MS = 10 * 60_000;

interface MockAssessmentOwner {
  userId: string;
}

export interface PersistedMock {
  version: typeof PERSISTENCE_VERSION;
  owner: MockAssessmentOwner;
  revision: string;
  /** Unique storage identity; plan ids are reusable and cannot serve as generations. */
  sessionKey: string | null;
  session: MockAssessmentSession | null;
  problems: MockCandidate[];
  /** A durable remove-wins marker for the exact session that was cleared. */
  clearedSessionKey: string | null;
}

export interface MockStoreState {
  session: MockAssessmentSession | null;
  /** Kept beside the session so a report survives a reload with real titles. */
  problems: MockCandidate[];
}

export const EMPTY_MOCK_STORE_STATE: MockStoreState = { session: null, problems: [] };

export interface StoredMockState {
  ownerUserId: string | null;
  revision: string | null;
  sessionKey: string | null;
  value: MockStoreState;
  clearedSessionKey: string | null;
}

export const EMPTY_STORED_MOCK_STATE: StoredMockState = {
  ownerUserId: null,
  revision: null,
  sessionKey: null,
  value: EMPTY_MOCK_STORE_STATE,
  clearedSessionKey: null,
};

function validateOwner(raw: unknown): MockAssessmentOwner | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const owner = raw as Partial<MockAssessmentOwner>;
  if (typeof owner.userId !== 'string' || !owner.userId) return null;
  return { userId: owner.userId };
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function validateItemIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const itemIds: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const itemId = value.trim();
    if (!itemId || seen.has(itemId)) continue;
    seen.add(itemId);
    itemIds.push(itemId);
  }
  return itemIds;
}

function validateTimeByItem(
  raw: unknown,
  itemIds: readonly string[],
  elapsedCap: number,
): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const entries: Array<[string, number]> = [];
  let remaining = Math.max(0, elapsedCap);
  for (const itemId of itemIds) {
    const value = source[itemId];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    const bounded = Math.min(value, remaining);
    if (bounded <= 0) continue;
    entries.push([itemId, bounded]);
    remaining -= bounded;
  }
  return Object.fromEntries(entries);
}

function validateEvidence(
  raw: unknown,
  itemIds: readonly string[],
  startedAt: number,
  endedAt: number,
): MockAssessmentSession['evidenceByItem'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const allowed = new Set(itemIds);
  const entries: Array<[string, MockAssessmentSession['evidenceByItem'][string]]> = [];
  for (const [itemId, value] of Object.entries(raw)) {
    if (!allowed.has(itemId) || !value || typeof value !== 'object') continue;
    const candidate = value as { runPassedAt?: unknown; lastAttemptAt?: unknown };
    const validTimestamp = (timestamp: unknown): timestamp is number =>
      typeof timestamp === 'number' &&
      Number.isFinite(timestamp) &&
      timestamp >= startedAt &&
      timestamp <= endedAt;
    const runPassedAt = validTimestamp(candidate.runPassedAt) ? candidate.runPassedAt : undefined;
    const lastAttemptAt = validTimestamp(candidate.lastAttemptAt)
      ? candidate.lastAttemptAt
      : undefined;
    if (runPassedAt === undefined && lastAttemptAt === undefined) continue;
    entries.push([
      itemId,
      {
        ...(runPassedAt !== undefined ? { runPassedAt } : {}),
        ...(lastAttemptAt !== undefined ? { lastAttemptAt } : {}),
      },
    ]);
  }
  return Object.fromEntries(entries);
}

function validatePendingVerifications(
  raw: unknown,
  itemIds: readonly string[],
  evidenceByItem: MockAssessmentSession['evidenceByItem'],
  startedAt: number,
  attemptEnd: number,
  now: number,
): MockAssessmentSession['pendingVerificationByItem'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const entries: Array<[string, MockPendingVerification[]]> = [];
  for (const itemId of itemIds) {
    const candidates = source[itemId];
    if (!Array.isArray(candidates)) continue;
    const byToken = new Map<string, MockPendingVerification>();
    for (const value of candidates) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const pending = value as Partial<MockPendingVerification>;
      const token = typeof pending.token === 'string' ? pending.token.trim() : '';
      if (!token || token.length > 256 || byToken.has(token)) continue;
      const boundedExpiresAt =
        typeof pending.expiresAt === 'number' && Number.isFinite(pending.expiresAt)
          ? Math.min(pending.expiresAt, pending.attemptedAt! + MOCK_VERIFICATION_TTL_MS)
          : Number.NaN;
      if (
        typeof pending.attemptedAt !== 'number' ||
        !Number.isFinite(pending.attemptedAt) ||
        pending.attemptedAt < startedAt ||
        pending.attemptedAt > attemptEnd ||
        (evidenceByItem[itemId]?.lastAttemptAt ?? Number.NEGATIVE_INFINITY) < pending.attemptedAt ||
        !Number.isFinite(boundedExpiresAt) ||
        boundedExpiresAt <= pending.attemptedAt ||
        boundedExpiresAt <= now ||
        typeof pending.settled !== 'boolean'
      ) {
        continue;
      }
      byToken.set(token, {
        token,
        attemptedAt: pending.attemptedAt,
        expiresAt: boundedExpiresAt,
        settled: pending.settled,
      });
    }
    const pending = [...byToken.values()].sort((left, right) =>
      left.token.localeCompare(right.token),
    );
    if (pending.length > 0) entries.push([itemId, pending]);
  }
  return Object.fromEntries(entries);
}

function validateProblems(raw: unknown, itemIds: readonly string[]): MockCandidate[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(itemIds);
  const byId = new Map<string, MockCandidate>();
  for (const value of raw) {
    if (!value || typeof value !== 'object') continue;
    const candidate = value as Partial<Record<keyof MockCandidate, unknown>>;
    if (typeof candidate.itemId !== 'string') continue;
    const itemId = candidate.itemId.trim();
    if (!allowed.has(itemId) || byId.has(itemId)) continue;
    const title =
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title.trim()
        : itemId;
    const runnerCaseCount =
      typeof candidate.runnerCaseCount === 'number' && Number.isFinite(candidate.runnerCaseCount)
        ? Math.max(0, Math.floor(candidate.runnerCaseCount))
        : 0;
    const topic =
      typeof candidate.topic === 'string' && candidate.topic.trim()
        ? candidate.topic.trim()
        : undefined;
    byId.set(itemId, { itemId, title, runnerCaseCount, ...(topic ? { topic } : {}) });
  }
  return itemIds.flatMap((itemId) => {
    const problem = byId.get(itemId);
    return problem ? [problem] : [];
  });
}

/**
 * Storage is untrusted input even when we wrote it: a half-written record or a
 * hand-edited key must not put NaN into the clock, where it would silently make
 * every remaining/elapsed reading meaningless instead of failing.
 */
export function validatePersistedMock(raw: unknown): PersistedMock | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<PersistedMock>;
  if (value.version !== PERSISTENCE_VERSION) return null;
  const owner = validateOwner(value.owner);
  if (!owner || typeof value.revision !== 'string' || !value.revision) return null;
  const storageSessionKey =
    typeof value.sessionKey === 'string' && value.sessionKey ? value.sessionKey : null;
  const clearedSessionKey =
    typeof value.clearedSessionKey === 'string' && value.clearedSessionKey
      ? value.clearedSessionKey
      : null;
  const rawSession = value.session;
  if (rawSession === null) {
    if (!clearedSessionKey || storageSessionKey !== null) return null;
    return {
      version: PERSISTENCE_VERSION,
      owner,
      revision: value.revision,
      sessionKey: null,
      session: null,
      problems: [],
      clearedSessionKey,
    };
  }
  if (!storageSessionKey || clearedSessionKey !== null) return null;
  if (!rawSession || typeof rawSession !== 'object') return null;
  const session = rawSession as Partial<MockAssessmentSession>;
  const itemIds = validateItemIds(session.itemIds);
  if (itemIds.length === 0) return null;
  if (typeof session.startedAt !== 'number' || !Number.isFinite(session.startedAt)) return null;
  if (typeof session.durationMs !== 'number' || !Number.isFinite(session.durationMs)) return null;
  if (session.durationMs <= 0) return null;
  const startedAt = session.startedAt;
  const durationMs = session.durationMs;
  const deadline = startedAt + durationMs;
  if (!Number.isFinite(deadline)) return null;
  const index = Math.min(Math.max(0, Math.floor(finite(session.index, 0))), itemIds.length - 1);
  if (
    session.submittedAt !== null &&
    session.submittedAt !== undefined &&
    (typeof session.submittedAt !== 'number' || !Number.isFinite(session.submittedAt))
  ) {
    return null;
  }
  const submittedAt =
    typeof session.submittedAt === 'number'
      ? Math.max(startedAt, Math.min(session.submittedAt, deadline))
      : null;
  const endedAt = submittedAt ?? Math.max(startedAt, Math.min(Date.now(), deadline));
  const segmentStartedAt = Math.max(
    startedAt,
    Math.min(finite(session.segmentStartedAt, startedAt), endedAt),
  );
  const elapsedCap = (submittedAt ?? segmentStartedAt) - startedAt;
  const evidenceByItem = validateEvidence(session.evidenceByItem, itemIds, startedAt, endedAt);
  const pendingVerificationByItem = validatePendingVerifications(
    session.pendingVerificationByItem,
    itemIds,
    evidenceByItem,
    startedAt,
    submittedAt ?? deadline,
    Date.now(),
  );
  return {
    version: PERSISTENCE_VERSION,
    owner,
    revision: value.revision,
    sessionKey: storageSessionKey,
    session: {
      id: typeof session.id === 'string' && session.id.trim() ? session.id.trim() : 'mock',
      title:
        typeof session.title === 'string' && session.title.trim()
          ? session.title.trim()
          : 'Timed assessment',
      itemIds,
      durationMs,
      startedAt,
      index,
      submittedAt,
      autoSubmitted: submittedAt !== null && session.autoSubmitted === true,
      segmentStartedAt,
      timeByItem: validateTimeByItem(session.timeByItem, itemIds, elapsedCap),
      evidenceByItem,
      pendingVerificationByItem,
    },
    problems: validateProblems(value.problems, itemIds),
    clearedSessionKey: null,
  };
}

export function prunePendingVerificationMap(
  pendingByItem: MockAssessmentSession['pendingVerificationByItem'],
  now: number,
): MockAssessmentSession['pendingVerificationByItem'] {
  return Object.fromEntries(
    Object.entries(pendingByItem).flatMap(([itemId, entries]) => {
      const live = entries
        .filter((entry) => Number.isFinite(entry.expiresAt) && entry.expiresAt > now)
        .sort((left, right) => left.token.localeCompare(right.token));
      return live.length > 0 ? [[itemId, live] as const] : [];
    }),
  );
}

function mergePendingVerificationMaps(
  left: MockAssessmentSession['pendingVerificationByItem'],
  right: MockAssessmentSession['pendingVerificationByItem'],
  now: number,
): MockAssessmentSession['pendingVerificationByItem'] {
  const itemIds = new Set([...Object.keys(left), ...Object.keys(right)]);
  const merged: MockAssessmentSession['pendingVerificationByItem'] = {};
  for (const itemId of [...itemIds].sort()) {
    const byToken = new Map<string, MockPendingVerification>();
    for (const entry of [...(left[itemId] ?? []), ...(right[itemId] ?? [])]) {
      if (entry.expiresAt <= now) continue;
      const previous = byToken.get(entry.token);
      byToken.set(
        entry.token,
        previous
          ? {
              token: entry.token,
              attemptedAt: Math.min(previous.attemptedAt, entry.attemptedAt),
              expiresAt: Math.min(previous.expiresAt, entry.expiresAt),
              settled: previous.settled || entry.settled,
            }
          : entry,
      );
    }
    const entries = [...byToken.values()].sort((a, b) => a.token.localeCompare(b.token));
    if (entries.length > 0) merged[itemId] = entries;
  }
  return merged;
}

function compareSessionPosition(left: MockAssessmentSession, right: MockAssessmentSession): number {
  if (left.submittedAt !== null || right.submittedAt !== null) {
    if (left.submittedAt === null) return -1;
    if (right.submittedAt === null) return 1;
    if (left.submittedAt !== right.submittedAt) return right.submittedAt - left.submittedAt;
  }
  if (left.segmentStartedAt !== right.segmentStartedAt) {
    return left.segmentStartedAt - right.segmentStartedAt;
  }
  if (left.index !== right.index) return left.index - right.index;
  return JSON.stringify(left).localeCompare(JSON.stringify(right));
}

function preferredProblem(left: MockCandidate | undefined, right: MockCandidate | undefined) {
  if (!left) return right;
  if (!right) return left;
  return JSON.stringify(left).localeCompare(JSON.stringify(right)) >= 0 ? left : right;
}

function mergeEvidence(
  left: MockAssessmentSession['evidenceByItem'],
  right: MockAssessmentSession['evidenceByItem'],
  itemIds: readonly string[],
): MockAssessmentSession['evidenceByItem'] {
  return Object.fromEntries(
    itemIds.flatMap((itemId) => {
      const first = left[itemId];
      const second = right[itemId];
      const runPassedAt = Math.max(
        first?.runPassedAt ?? Number.NEGATIVE_INFINITY,
        second?.runPassedAt ?? Number.NEGATIVE_INFINITY,
      );
      const lastAttemptAt = Math.max(
        first?.lastAttemptAt ?? Number.NEGATIVE_INFINITY,
        second?.lastAttemptAt ?? Number.NEGATIVE_INFINITY,
      );
      if (!Number.isFinite(runPassedAt) && !Number.isFinite(lastAttemptAt)) return [];
      return [
        [
          itemId,
          {
            ...(Number.isFinite(runPassedAt) ? { runPassedAt } : {}),
            ...(Number.isFinite(lastAttemptAt) ? { lastAttemptAt } : {}),
          },
        ] as const,
      ];
    }),
  );
}

export function mergeSameSession(local: MockStoreState, incoming: MockStoreState): MockStoreState {
  const left = local.session!;
  const right = incoming.session!;
  const base = compareSessionPosition(left, right) >= 0 ? left : right;
  const mergedTime = Object.fromEntries(
    base.itemIds.map((itemId) => [
      itemId,
      Math.max(left.timeByItem[itemId] ?? 0, right.timeByItem[itemId] ?? 0),
    ]),
  );
  const elapsedCap = (base.submittedAt ?? base.segmentStartedAt) - base.startedAt;
  const evidenceEnd = base.submittedAt ?? base.startedAt + base.durationMs;
  const evidenceByItem = mergeEvidence(
    validateEvidence(left.evidenceByItem, base.itemIds, base.startedAt, evidenceEnd),
    validateEvidence(right.evidenceByItem, base.itemIds, base.startedAt, evidenceEnd),
    base.itemIds,
  );
  const pendingVerificationByItem = validatePendingVerifications(
    mergePendingVerificationMaps(
      left.pendingVerificationByItem,
      right.pendingVerificationByItem,
      Date.now(),
    ),
    base.itemIds,
    evidenceByItem,
    base.startedAt,
    evidenceEnd,
    Date.now(),
  );
  const localProblems = new Map(local.problems.map((problem) => [problem.itemId, problem]));
  const incomingProblems = new Map(incoming.problems.map((problem) => [problem.itemId, problem]));
  return {
    session: {
      ...base,
      timeByItem: validateTimeByItem(mergedTime, base.itemIds, elapsedCap),
      evidenceByItem,
      pendingVerificationByItem,
    },
    problems: base.itemIds.flatMap((itemId) => {
      const problem = preferredProblem(localProblems.get(itemId), incomingProblems.get(itemId));
      return problem ? [problem] : [];
    }),
  };
}

export function persistedEnvelope(current: StoredMockState): PersistedMock | null {
  if (!current.ownerUserId || !current.revision) return null;
  return {
    version: PERSISTENCE_VERSION,
    owner: { userId: current.ownerUserId },
    revision: current.revision,
    sessionKey: current.sessionKey,
    session: current.value.session,
    problems: current.value.problems,
    clearedSessionKey: current.clearedSessionKey,
  };
}

function latestReportTimestamp(
  session: MockAssessmentSession,
  ...timestamps: Array<number | undefined>
): number | undefined {
  const end = session.submittedAt ?? session.startedAt + session.durationMs;
  return timestamps.reduce<number | undefined>((latest, at) => {
    if (typeof at !== 'number' || !Number.isFinite(at) || at < session.startedAt || at > end) {
      return latest;
    }
    return latest === undefined ? at : Math.max(latest, at);
  }, undefined);
}

export function reportEvidence(session: MockAssessmentSession) {
  return Object.fromEntries(
    session.itemIds.map((itemId) => {
      const scoped = session.evidenceByItem[itemId];
      const runPassedAt = latestReportTimestamp(session, scoped?.runPassedAt);
      const lastAttemptAt = latestReportTimestamp(session, scoped?.lastAttemptAt);
      return [
        itemId,
        runPassedAt !== undefined || lastAttemptAt !== undefined
          ? {
              ...(runPassedAt !== undefined ? { runPassedAt } : {}),
              ...(lastAttemptAt !== undefined ? { lastAttemptAt } : {}),
            }
          : undefined,
      ];
    }),
  );
}
