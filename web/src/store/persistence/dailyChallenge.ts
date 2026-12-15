import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { createServerSync, type ServerSync } from '@/store/persistence/sync/syncEngine';
import { SYNC_OK } from '@/lib/network/syncResult';
import {
  fetchDailyChallenge,
  fetchDailyChallengeOutcome,
  pushDailyChallengeCompletion,
  type DailyChallengeRemote,
} from '@/platform/api/progression';
import { STORAGE_NS } from '@/store/storageKeys';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { isSyncActive } from '@/store/persistence/sync/syncSession';
import { createAudienceEnvelope } from '@/store/persistence/sync/audienceEnvelope';

/**
 * Daily-challenge identity, streak and history.
 *
 * The pick itself still comes from the catalog (see `selectDailyChallenge`)
 * when the learner is signed out or the backend has no learning daily — this
 * store only records WHICH item was the challenge on a given day and whether it
 * was finished, so the streak survives a reload and reconciles across devices.
 *
 * The registered sync engine is deliberately pull-only: completions are written
 * with their own POST (`pushDailyChallengeCompletion`) because the server stamps
 * the completion with its OWN UTC day and checks its own run evidence — neither
 * of which a whole-blob PUT could express. That is also why this store is exempt
 * from the guest-import snapshot; instead the pull replays an unacknowledged
 * completion for the server's day (see `reportUnacknowledgedDay`), so the
 * guest→account hydrate is what lands a day solved while signed out. Registering
 * also gives this store the shared sign-out `reset` and account-switch replace
 * every other learner store has — without it the previous account's streak
 * stayed visible to the next user of a shared browser.
 */
export interface DailyChallengeDay {
  /** 'YYYY-MM-DD'. */
  date: string;
  itemId: string;
  completed: boolean;
  /**
   * The server has acknowledged this completion. Device-local bookkeeping: a
   * completion earned offline is re-reported until it lands, because the local
   * latch alone would otherwise strand it on this one device forever.
   */
  reported?: boolean;
  /**
   * The server refused this day and we have STOPPED asking — see `declineCount`.
   *
   * The local `completed` latch survives — the learner really did pass the run on
   * this device — but nothing may present that day as agreed with the server.
   */
  declined?: boolean;
  /**
   * How many times the server has refused this day (409/400).
   *
   * A refusal is not permanent, and treating it as one silently broke the whole
   * feature: the 409 means "no passing run of mine stands behind this claim YET",
   * and the rows that would satisfy it — `problem_attempts`, `problem_submissions`
   * — are pushed by `learningEventQueue` on its own debounce-and-backoff, well
   * after the local run latch fires. The first POST after a solve therefore
   * refuses more often than not.
   *
   * So the refusal is retried, but only `MAX_DECLINE_ATTEMPTS` times and only once
   * per replay (a dashboard refresh, or a hydrate) — enough for the evidence to
   * land, still bounded, unlike the pre-fix client that re-posted the same day on
   * every visit for the rest of the learner's life.
   */
  declineCount?: number;
}

export interface DailyChallengeData {
  /** date → the challenge assigned that day. */
  days: Record<string, DailyChallengeDay>;
  /**
   * Streak as last reported by the server. Kept alongside the derived one
   * because the server may answer with a truncated history window, which would
   * make a locally-derived streak shorter than the learner has actually earned.
   */
  serverStreak: number;
  /** Latest completed UTC day that substantiated `serverStreak`. */
  serverStreakDate?: string;
}

const KEY = `${STORAGE_NS}:daily-challenge`;
const EMPTY: DailyChallengeData = { days: {}, serverStreak: 0 };

function lastValue<T>(values: readonly T[]): T | undefined {
  return values[values.length - 1];
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Days kept on the device — the strip needs a fortnight and the streak a year of
 * context, so anything older is pruned rather than grown one row per day forever.
 */
const MAX_DAYS = 400;

/**
 * How many times one day's completion may be re-offered to the server before the
 * refusal is taken as final. Three dashboard visits is far longer than the
 * attempt queue's backoff needs, and small enough that a genuinely unprovable day
 * costs three requests total rather than one per visit forever.
 */
const MAX_DECLINE_ATTEMPTS = 3;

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

/** The server owns daily-challenge identity and always uses a UTC calendar day. */
export function dailyChallengeDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isDailyChallengeData(value: unknown): value is DailyChallengeData {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<DailyChallengeData>;
  if (!data.days || typeof data.days !== 'object') return false;
  return Object.values(data.days).every((day) => {
    if (!day || typeof day !== 'object') return false;
    const entry = day as DailyChallengeDay;
    return typeof entry.date === 'string' && typeof entry.itemId === 'string';
  });
}

/** Optional-property helper: a zero count is the default and is never stored. */
function declineCountOf(value: unknown): { declineCount?: number } {
  const count =
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(MAX_DECLINE_ATTEMPTS, Math.max(0, Math.round(value)))
      : 0;
  return count > 0 ? { declineCount: count } : {};
}

function normalize(raw: DailyChallengeData): DailyChallengeData {
  const days: Record<string, DailyChallengeDay> = {};
  const keys = Object.keys(raw.days ?? {})
    .sort()
    .slice(-MAX_DAYS);
  for (const date of keys) {
    const entry = raw.days[date];
    if (!DATE_KEY_RE.test(date) || !entry?.itemId) continue;
    days[date] = {
      date,
      itemId: canonicalItemId(entry.itemId),
      completed: entry.completed === true,
      ...(entry.reported === true ? { reported: true } : {}),
      ...(entry.declined === true ? { declined: true } : {}),
      ...declineCountOf(entry.declineCount),
    };
  }
  const serverStreak =
    typeof raw.serverStreak === 'number' && Number.isFinite(raw.serverStreak)
      ? Math.max(0, Math.round(raw.serverStreak))
      : 0;
  const explicitAnchor =
    typeof raw.serverStreakDate === 'string' &&
    DATE_KEY_RE.test(raw.serverStreakDate) &&
    days[raw.serverStreakDate]?.completed &&
    days[raw.serverStreakDate]?.reported
      ? raw.serverStreakDate
      : undefined;
  // Envelopes written before the anchor field can recover it from an
  // acknowledged completion; an unreported local day cannot substantiate a
  // server floor.
  const inferredAnchor = lastValue(
    Object.values(days)
      .filter((day) => day.completed && day.reported)
      .map((day) => day.date)
      .sort(),
  );
  const serverStreakDate = explicitAnchor ?? inferredAnchor;
  return {
    days,
    serverStreak,
    ...(serverStreak > 0 && serverStreakDate ? { serverStreakDate } : {}),
  };
}

const envelope = createAudienceEnvelope<DailyChallengeData>({
  key: KEY,
  empty: EMPTY,
  isData: isDailyChallengeData,
  normalize,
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

/**
 * The calendar day before `date`, computed on the key itself (UTC) so a learner
 * who travels across timezones cannot skip or double a day in their streak.
 */
function previousDateKey(date: string): string {
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed - 86_400_000).toISOString().slice(0, 10);
}

/**
 * Union: a day completed anywhere is completed everywhere, and a remote pick
 * never overwrites a local one for a day the learner has already finished.
 */
export function mergeDailyChallenge(
  local: DailyChallengeData,
  remote: DailyChallengeData,
): DailyChallengeData {
  const days: Record<string, DailyChallengeDay> = { ...local.days };
  for (const [date, entry] of Object.entries(remote.days)) {
    const mine = days[date];
    const reported = mine?.reported === true || entry.reported === true;
    // An acknowledgement outranks an earlier refusal: the server has since
    // recorded the day, so there is nothing left to be honest about.
    const declined = !reported && (mine?.declined === true || entry.declined === true);
    // The higher count wins, so folding two devices' records together cannot hand
    // the day a fresh budget of retries.
    const attempts = reported ? 0 : Math.max(mine?.declineCount ?? 0, entry.declineCount ?? 0);
    days[date] = {
      date,
      itemId: mine?.completed ? mine.itemId : entry.itemId,
      completed: entry.completed || mine?.completed === true,
      ...(reported ? { reported: true } : {}),
      ...(declined ? { declined: true } : {}),
      ...declineCountOf(attempts),
    };
  }
  const serverStreak = Math.max(local.serverStreak, remote.serverStreak);
  const serverStreakDate = lastValue(
    [local, remote]
      .filter((candidate) => candidate.serverStreak === serverStreak)
      .map((candidate) => candidate.serverStreakDate)
      .filter(
        (date): date is string =>
          typeof date === 'string' &&
          DATE_KEY_RE.test(date) &&
          days[date]?.completed === true &&
          days[date]?.reported === true,
      )
      .sort(),
  );
  return {
    days,
    serverStreak,
    ...(serverStreak > 0 && serverStreakDate ? { serverStreakDate } : {}),
  };
}

/**
 * Fold a FRESH server report in. Same union over days, but the streak is adopted
 * verbatim instead of maxed: the server reports a *current* count, and keeping
 * the larger of the two would make a restarted streak keep announcing the length
 * of the one it replaced.
 */
function adoptRemote(local: DailyChallengeData, remote: DailyChallengeData): DailyChallengeData {
  const merged = mergeDailyChallenge(local, remote);
  return {
    days: merged.days,
    serverStreak: remote.serverStreak,
    ...(remote.serverStreak > 0 && remote.serverStreakDate
      ? { serverStreakDate: remote.serverStreakDate }
      : {}),
  };
}

function remoteToData(remote: DailyChallengeRemote): DailyChallengeData {
  const days: Record<string, DailyChallengeDay> = {};
  // Every row the server returns IS a completion, and one it already knows about
  // needs no re-report.
  for (const entry of remote.history) {
    days[entry.date] = { date: entry.date, itemId: entry.itemId, completed: true, reported: true };
  }
  // An empty itemId is the unseeded-catalog answer: the server has no pick today,
  // so today's row is left alone and the local pick stands.
  if (remote.itemId) {
    const completedToday = remote.completedToday || days[remote.date]?.completed === true;
    days[remote.date] = {
      date: remote.date,
      itemId: remote.itemId,
      completed: completedToday,
      ...(completedToday ? { reported: true } : {}),
    };
  }
  const serverStreakDate = lastValue(
    Object.values(days)
      .filter((day) => day.completed)
      .map((day) => day.date)
      .sort(),
  );
  return {
    days,
    serverStreak: remote.streak,
    ...(remote.streak > 0 && serverStreakDate ? { serverStreakDate } : {}),
  };
}

// Explicitly annotated (here and on `store` below): the pull reads `store`, which
// is itself built from this engine's `save`, and TypeScript cannot infer through
// that cycle — without the annotations both collapse to `any`.
const dailySync: ServerSync<DailyChallengeData> = createServerSync<DailyChallengeData>({
  key: KEY,
  hydratePriority: 4,
  empty: EMPTY,
  pull: async (): Promise<DailyChallengeData | null> => {
    const pullAudienceRevision = audienceRevision;
    const { remote, transportFailed } = await fetchDailyChallengeOutcome();
    if (audienceRevision !== pullAudienceRevision) return null;
    // A dead connection or a 5xx is a failed pull, same as notes/bookmarks/
    // progress: the server may have a day this device has never seen, and
    // reporting success here would let `markLearningHydrated` fire without it
    // ever being fetched. See Learn infra flaw audit item 11.
    if (transportFailed) return null;
    // No learning daily on this backend (or signed out): the local record IS the
    // truth. Returning null would make `hydrateReplace` report a failed pull and
    // stall the whole learner hydrate for every other store.
    if (!remote) return store.get();
    const merged = adoptRemote(store.get(), remoteToData(remote));
    // The completion POST is the only route home for a day finished while signed
    // out, and it used to fire from the dashboard's refresh alone. A guest who
    // solved the daily anywhere else and then signed up lost that day for good
    // the moment the UTC day rolled over — the endpoint stamps its own day, so
    // tomorrow there is nothing left to claim. Hydrate runs on the signup path
    // itself, which is where the replay belongs.
    reportUnacknowledgedDay(merged, remote.date);
    return merged;
  },
  push: async () => SYNC_OK,
  // `pull` has already folded local days in, so the guest→account merge only has
  // to keep that union and the freshly-pulled streak — maxing here would let the
  // pre-merge local value out-rank the number the server just reported.
  merge: adoptRemote,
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

/**
 * Bind the singleton to one concrete authentication audience.
 *
 * Device-local work is preserved on the first guest -> account transition so
 * hydration can claim it. Data already owned by an account is cleared before a
 * different account/session or a local visitor may use the store.
 */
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
    // Never re-point a finished day at a different item — the streak cell has to
    // keep naming the problem the learner actually solved.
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

/**
 * Count one refusal, and latch `declined` once the budget is spent. Only then may
 * a surface say the account disagrees: before that the server has merely not seen
 * the evidence yet, and saying otherwise would be a guess dressed as a fact.
 */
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

/**
 * Report one completion.
 *
 * Three outcomes, three different meanings — collapsing them is what made the
 * old client re-post forever. `accepted` latches `reported` and adopts the state
 * the server answered with (its streak and history are the authority, and its
 * `date` is the UTC day the completion actually landed on, which need not be this
 * device's local day). `rejected` spends one of the day's `MAX_DECLINE_ATTEMPTS`
 * and latches `declined` when they run out. `unavailable` leaves the day
 * untouched so a later refresh can try again at no cost.
 */
function reportCompletion(
  day: string,
  itemId: string,
  authenticated = false,
  guard?: DailyChallengeRequestGuard,
): void {
  // Completions require a signed-in account (401 otherwise). Keep the local latch
  // and wait for sync — same pattern as learning-event flush / review grades.
  // A successful daily GET is also proof that auth is live; it can beat the
  // async learning-sync arm during guest→account migration, so its refresh path
  // passes `authenticated` rather than stranding today's completion until reload.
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
            responseIsCurrent() ? adoptRemote(data, remoteToData(state)) : data,
          );
        }
      },
      () => {},
    )
    .finally(() => {
      inFlightCompletions.delete(requestKey);
    });
}

/**
 * Offer the server its OWN day back when this device holds a completion it has
 * never acknowledged.
 *
 * Only `serverDate` is eligible. The completion endpoint stamps its current UTC
 * day and refuses a client-chosen one, so re-posting a completion earned on an
 * earlier day would move that work onto today and manufacture a streak day the
 * learner never earned. Those days stay local: honest, and strictly better than
 * a fabricated streak.
 *
 * A day the server has already refused is offered again — up to
 * MAX_DECLINE_ATTEMPTS in total — because the rows that satisfy the evidence
 * check are pushed asynchronously and routinely land after the first POST.
 *
 * The POST is made as authenticated regardless of the sync flag: the daily GET
 * that produced `serverDate` succeeded, which is itself proof the session is
 * live, and it can resolve before the async learning-sync arm flips that flag.
 */
function reportUnacknowledgedDay(data: DailyChallengeData, serverDate: string): void {
  const day = data.days[serverDate];
  if (!day?.completed || day.reported === true || day.declined === true) return;
  reportCompletion(day.date, day.itemId, true);
}

/**
 * Latch a completed daily. Idempotent: a second call for the same day is a no-op
 * locally and never re-posts, so re-opening a solved challenge cannot inflate a
 * streak or re-award XP.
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
  // No learning daily on this backend (or signed out): there is nothing to report
  // to either, so unacknowledged completions simply wait for one to appear.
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
    return adoptRemote(data, remoteToData(remote));
  });
  if (!applied) return false;
  reportUnacknowledgedDay(store.get(), remote.date);
  return true;
}

/**
 * Consecutive completed days ending today — with the same grace rule as the
 * study-day streak: an as-yet-unfinished today does not break yesterday's run.
 */
export function dailyChallengeStreak(data: DailyChallengeData, now: Date = new Date()): number {
  let cursor = dailyChallengeDayKey(now);
  if (!data.days[cursor]?.completed) cursor = previousDateKey(cursor);
  let streak = 0;
  let includesServerAnchor = false;
  while (cursor && data.days[cursor]?.completed) {
    streak += 1;
    if (cursor === data.serverStreakDate && data.days[cursor]?.reported) {
      includesServerAnchor = true;
    }
    cursor = previousDateKey(cursor);
  }
  // The server's number is a FLOOR, not an override: it covers days this device's
  // history window does not reach. Once the local run is broken the streak is
  // genuinely over, and a stale server value must not resurrect it.
  return includesServerAnchor ? Math.max(streak, data.serverStreak) : streak;
}

/** The last `span` days, newest first — one cell per day, present or not. */
export function dailyChallengeHistory(
  data: DailyChallengeData,
  span = 14,
  now: Date = new Date(),
): DailyChallengeDay[] {
  const out: DailyChallengeDay[] = [];
  let cursor = dailyChallengeDayKey(now);
  for (let index = 0; index < span && cursor; index += 1) {
    out.push(data.days[cursor] ?? { date: cursor, itemId: '', completed: false });
    cursor = previousDateKey(cursor);
  }
  return out;
}
