import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { createServerSync, type ServerSync } from '@/store/persistence/sync/syncEngine';
import { SYNC_OK } from '@/lib/network/syncResult';
import {
  fetchDailyChallenge,
  fetchDailyChallengeOutcome,
  pushDailyChallengeCompletion,
} from '@/platform/api/progression';
import { STORAGE_NS } from '@/store/storageKeys';
import { isSyncActive } from '@/store/persistence/sync/syncSession';
import { createAudienceEnvelope } from '@/store/persistence/sync/audienceEnvelope';
import {
  DATE_KEY_RE,
  EMPTY_DAILY_CHALLENGE,
  MAX_DECLINE_ATTEMPTS,
  adoptRemoteDailyChallenge,
  declineCountOf,
  isDailyChallengeData,
  normalizeDailyChallenge,
  remoteDailyChallengeToData,
  type DailyChallengeData,
} from './dailyChallengeModel';

export {
  dailyChallengeDayKey,
  dailyChallengeHistory,
  dailyChallengeStreak,
  mergeDailyChallenge,
  type DailyChallengeData,
  type DailyChallengeDay,
} from './dailyChallengeModel';

const KEY = `${STORAGE_NS}:daily-challenge`;

// Async reads and completion claims must not repopulate this singleton after
// the sync layer clears it for a different authentication audience.
let audienceRevision = 0;
const inFlightCompletions = new Set<string>();

// The durable owner is the stable user id. The exact session key is transient
// and exists only to reject stale reads/claims from a replaced cookie.
let accountAudience: string | null = null;
let requestAudience: string | null = null;

function advanceAudience(): void {
  audienceRevision += 1;
  inFlightCompletions.clear();
}

const envelope = createAudienceEnvelope<DailyChallengeData>({
  key: KEY,
  empty: EMPTY_DAILY_CHALLENGE,
  isData: isDailyChallengeData,
  normalize: normalizeDailyChallenge,
});

function persistDailyChallenge(value: DailyChallengeData): void {
  envelope.persist(accountAudience, value);
}

function load(): DailyChallengeData {
  const stored = envelope.read();
  if (accountAudience !== stored.accountAudience) {
    accountAudience = stored.accountAudience;
    requestAudience = null;
    advanceAudience();
  }
  return stored.data;
}

const dailySync: ServerSync<DailyChallengeData> = createServerSync<DailyChallengeData>({
  key: KEY,
  hydratePriority: 4,
  empty: EMPTY_DAILY_CHALLENGE,
  pull: async (): Promise<DailyChallengeData | null> => {
    const pullAudienceRevision = audienceRevision;
    const { remote, transportFailed } = await fetchDailyChallengeOutcome();
    if (audienceRevision !== pullAudienceRevision) return null;
    if (transportFailed) return null;
    if (!remote) return store.get();
    const merged = adoptRemoteDailyChallenge(store.get(), remoteDailyChallengeToData(remote));
    reportUnacknowledgedDay(merged, remote.date);
    return merged;
  },
  push: async () => SYNC_OK,
  merge: adoptRemoteDailyChallenge,
  persist: persistDailyChallenge,
  onReset: () => {
    accountAudience = null;
    requestAudience = null;
    persistDailyChallenge(store.get());
    advanceAudience();
  },
});

const store: SyncStore<DailyChallengeData> = createSyncStore<DailyChallengeData>(
  KEY,
  load,
  dailySync.save,
);
dailySync.attach(store);

export function useDailyChallenge(): DailyChallengeData {
  return store.use();
}

export function dailyChallengeSnapshot(): DailyChallengeData {
  return store.get();
}

export interface DailyChallengeAudienceTransition {
  discardedAccountData: boolean;
  migratedLocalData: boolean;
}

export function activateDailyChallengeAudience(
  nextAccountAudience: string | null,
  nextRequestAudience: string | null = nextAccountAudience,
): DailyChallengeAudienceTransition {
  const ownerChanged = accountAudience !== nextAccountAudience;
  const requestChanged = requestAudience !== nextRequestAudience;
  if (!ownerChanged && !requestChanged) {
    return { discardedAccountData: false, migratedLocalData: false };
  }

  const previousAccountAudience = accountAudience;
  accountAudience = nextAccountAudience;
  requestAudience = nextRequestAudience;
  advanceAudience();
  if (ownerChanged && previousAccountAudience !== null) {
    store.set({ days: {}, serverStreak: 0 });
  } else if (ownerChanged) {
    persistDailyChallenge(store.get());
  }
  return {
    discardedAccountData: ownerChanged && previousAccountAudience !== null,
    migratedLocalData:
      ownerChanged && previousAccountAudience === null && nextAccountAudience !== null,
  };
}

export function dailyChallengeAudienceIsCurrent(expectedAccountAudience: string | null): boolean {
  return accountAudience === expectedAccountAudience;
}

export function dailyChallengeAudienceWillDiscard(nextAccountAudience: string | null): boolean {
  return accountAudience !== null && accountAudience !== nextAccountAudience;
}

/** Test seam — the store is a module singleton shared by every case in a file. */
export function resetDailyChallengeForTests(): void {
  accountAudience = null;
  requestAudience = null;
  advanceAudience();
  store.set({ days: {}, serverStreak: 0 });
}

/** @internal test-only */
export const dailyChallengeSyncForTests = dailySync;

export interface DailyChallengeRequestGuard {
  accountAudience: string | null;
  requestAudience: string | null;
  isCurrent: () => boolean;
}

function guardIsCurrent(guard: DailyChallengeRequestGuard): boolean {
  return (
    accountAudience === guard.accountAudience &&
    requestAudience === guard.requestAudience &&
    guard.isCurrent()
  );
}

/** Record which item is today's challenge (server pick, or the local fallback). */
export function setDailyChallengePick(
  date: string,
  itemId: string,
  guard?: DailyChallengeRequestGuard,
): void {
  const day = date.trim();
  const id = itemId.trim();
  if (!DATE_KEY_RE.test(day) || !id) return;
  store.update((data) => {
    if (guard && !guardIsCurrent(guard)) return data;
    const existing = data.days[day];
    if (existing && (existing.completed || existing.itemId === id)) return data;
    return { ...data, days: { ...data.days, [day]: { date: day, itemId: id, completed: false } } };
  });
}

function markReported(day: string, shouldApply: () => boolean): void {
  store.update((data) => {
    if (!shouldApply()) return data;
    const entry = data.days[day];
    if (!entry || entry.reported === true) return data;
    const { declined: _declined, declineCount: _declineCount, ...rest } = entry;
    return { ...data, days: { ...data.days, [day]: { ...rest, reported: true } } };
  });
}

function markDeclined(day: string, shouldApply: () => boolean): void {
  store.update((data) => {
    if (!shouldApply()) return data;
    const entry = data.days[day];
    if (!entry || entry.reported === true || entry.declined === true) return data;
    const attempts = Math.min(MAX_DECLINE_ATTEMPTS, (entry.declineCount ?? 0) + 1);
    return {
      ...data,
      days: {
        ...data.days,
        [day]: {
          ...entry,
          ...(attempts >= MAX_DECLINE_ATTEMPTS ? { declined: true } : {}),
          ...declineCountOf(attempts),
        },
      },
    };
  });
}

function reportCompletion(
  day: string,
  itemId: string,
  authenticated = false,
  guard?: DailyChallengeRequestGuard,
): void {
  if (!authenticated && !isSyncActive()) return;
  if (!authenticated && guard?.requestAudience === null) return;
  const requestAudienceRevision = audienceRevision;
  const expectedRequestAudience = guard ? guard.requestAudience : requestAudience;
  if (requestAudience !== expectedRequestAudience || (guard && !guardIsCurrent(guard))) return;
  const requestKey = `${requestAudienceRevision}:${expectedRequestAudience ?? 'local'}:${day}:${itemId}`;
  if (inFlightCompletions.has(requestKey)) return;
  inFlightCompletions.add(requestKey);
  let request: ReturnType<typeof pushDailyChallengeCompletion>;
  try {
    request = pushDailyChallengeCompletion(itemId);
  } catch {
    inFlightCompletions.delete(requestKey);
    return;
  }
  void request
    .then(
      (outcome) => {
        const responseIsCurrent = (): boolean =>
          audienceRevision === requestAudienceRevision &&
          requestAudience === expectedRequestAudience &&
          (!guard || guardIsCurrent(guard));
        if (!responseIsCurrent()) return;
        if (outcome.status === 'rejected') {
          markDeclined(day, responseIsCurrent);
          return;
        }
        if (outcome.status !== 'accepted') return;
        markReported(day, responseIsCurrent);
        const state = outcome.state;
        if (state) {
          store.update((data) =>
            responseIsCurrent()
              ? adoptRemoteDailyChallenge(data, remoteDailyChallengeToData(state))
              : data,
          );
        }
      },
      () => {},
    )
    .finally(() => {
      inFlightCompletions.delete(requestKey);
    });
}

function reportUnacknowledgedDay(data: DailyChallengeData, serverDate: string): void {
  const day = data.days[serverDate];
  if (!day?.completed || day.reported === true || day.declined === true) return;
  reportCompletion(day.date, day.itemId, true);
}

/**
 * Latch a completed daily. Idempotent: a second call for the same day is a no-op
 * locally and never re-posts.
 */
export function markDailyChallengeComplete(
  date: string,
  itemId: string,
  guard?: DailyChallengeRequestGuard,
): void {
  const day = date.trim();
  const id = itemId.trim();
  if (!DATE_KEY_RE.test(day) || !id) return;
  let completed = false;
  store.update((data) => {
    if (guard && !guardIsCurrent(guard)) return data;
    if (data.days[day]?.completed) return data;
    completed = true;
    return {
      ...data,
      days: { ...data.days, [day]: { date: day, itemId: id, completed: true } },
    };
  });
  if (!completed) return;
  reportCompletion(day, id, false, guard);
}

/** Pull the server's pick, streak and history. Safe to call when signed out. */
export async function refreshDailyChallenge(
  shouldApply: () => boolean = () => true,
  expectedRequestAudience: string | null = requestAudience,
): Promise<boolean> {
  const requestAudienceRevision = audienceRevision;
  if (requestAudience !== expectedRequestAudience || !shouldApply()) return false;
  const remote = await fetchDailyChallenge();
  if (
    !remote ||
    audienceRevision !== requestAudienceRevision ||
    requestAudience !== expectedRequestAudience ||
    !shouldApply()
  ) {
    return false;
  }
  let applied = false;
  store.update((data) => {
    if (
      audienceRevision !== requestAudienceRevision ||
      requestAudience !== expectedRequestAudience ||
      !shouldApply()
    ) {
      return data;
    }
    applied = true;
    return adoptRemoteDailyChallenge(data, remoteDailyChallengeToData(remote));
  });
  if (!applied) return false;
  reportUnacknowledgedDay(store.get(), remote.date);
  return true;
}
