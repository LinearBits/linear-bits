import { apiUrl, readJson, requestSignal } from '@linearbits/shared/api';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { canonicalItemId } from '@/lib/content/itemAliases';

/**
 * REST seam for the learner progression loop — daily challenge, XP and badges.
 *
 * Every read returns `null` (never throws, never rejects) so a caller can treat
 * "no backend", "signed out", "offline" and "the server answered something we do
 * not recognise" identically and fall back to the bundled/local path.
 *
 * The server is the sole authority here. It derives XP and badges from rows it
 * owns and ignores anything a client claims, so this module only ever *reads*
 * standings — there is no upload. The one write is the daily completion, and even
 * that is a request for the server to check its own evidence, not a statement of
 * fact: it answers 409 when no passing run stands behind the claim.
 *
 * Lives in `lib` (not `platform`) because the layer firewall forbids
 * lib → platform, and the workstream owns this one file as the single place
 * progression fetching happens.
 */

/**
 * The whole path contract with the Go service. These four strings are pinned by
 * `progression.test.ts` against
 * `backend/internal/domains/learning/learning/{daily,rewards}_api.go`, because the
 * first cut of this module talked to `/api/daily-challenge`,
 * `/api/daily-challenge/complete` and `/api/learning/progression` — routes that
 * service has never served. Nothing errored: every read 404'd into the local
 * fallback and every completion vanished, so the daily challenge and XP looked
 * like they worked and never once reached the server.
 */
const DAILY_PATH = '/api/learning/daily';
const DAILY_COMPLETE_PATH = '/api/learning/daily/complete';
const REWARDS_PATH = '/api/learning/rewards';
const REWARDS_RECOMPUTE_PATH = '/api/learning/rewards/recompute';

/** One row of the server's completion history. Every row IS a completion. */
interface DailyCompletionRemote {
  /** 'YYYY-MM-DD', always a UTC calendar day — the server never takes a client date. */
  date: string;
  itemId: string;
  /** Epoch ms; 0 when the server sent no parseable timestamp. */
  completedAt: number;
}

export interface DailyChallengeRemote {
  date: string;
  /**
   * Today's item, or `''` when the server has no pick — an unseeded catalog
   * answers 200 with an empty id, which means "keep your local pick", not an
   * error.
   */
  itemId: string;
  completedToday: boolean;
  streak: number;
  /** Newest day first, completions only. */
  history: DailyCompletionRemote[];
}

/**
 * What the server said about a claimed daily completion.
 *
 * - `accepted` — recorded (or already recorded); `state` is the fresh standing.
 * - `rejected` — the server checked and disagrees: 409 when no passing run
 *   stands behind the claim, 400 when there is nothing to check it against.
 *   Neither is a transport failure, so an immediate retry is pointless — but a
 *   409 is "not yet", not "never": the rows it looks for (`problem_attempts`,
 *   `problem_submissions`) are pushed on their own queue and usually land after
 *   this POST. The caller must therefore bound its retries rather than either
 *   re-posting forever or giving up on the first refusal; see
 *   `store/persistence/dailyChallenge.ts`.
 * - `unavailable` — the request never landed (offline, signed out, 5xx). Nothing
 *   is known; the caller may try again later.
 */
export type DailyCompletionOutcome =
  | { status: 'accepted'; state: DailyChallengeRemote | null }
  | { status: 'rejected' }
  | { status: 'unavailable' };

/**
 * One badge from the server's catalog. It carries the copy, the unlock date and
 * the distance to the threshold, so a server-backed wall does not have to guess
 * any of them.
 *
 * The response also carries `points`, `recentXp` and `evidence`; they are
 * deliberately not modelled, because nothing renders them yet and a parsed field
 * no surface reads is a field that silently rots.
 */
interface RewardAchievementRemote {
  id: string;
  title: string;
  description: string;
  /** Catalog icon name, e.g. 'flame'. Empty when the row names none. */
  icon: string;
  sortOrder: number;
  /** Epoch ms the badge was unlocked; 0 while it is still locked. */
  earnedAt: number;
  /**
   * How far along the badge's counter the learner is, and what it takes — both
   * from `achievementRules`, the same table that decides the grant, so the wall
   * cannot quote a threshold the server would not honour. Both are absent for a
   * badge no rule governs: there is no honest distance to report for it.
   */
  progress?: number;
  threshold?: number;
}

export interface RewardsRemote {
  xp: number;
  /** `profiles.level`, a generated column: `1 + floor(sqrt(xp / 100))`. */
  level: number;
  /** The whole wall, locked badges included, in catalog order. */
  achievements: RewardAchievementRemote[];
}

type Json = Record<string, unknown>;

function isJson(value: unknown): value is Json {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function asDateKey(value: unknown): string {
  const raw = asString(value).slice(0, 10);
  return DATE_KEY_RE.test(raw) ? raw : '';
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/**
 * A count that has to be distinguishable from "absent" — `asCount` folds a
 * missing field into 0, which is a real progress value and a nonsense threshold.
 */
function asPositiveInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

/** Epoch ms from either a number or an ISO timestamp; 0 when neither parses. */
function asEpochMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return 0;
}

/**
 * One request, no retry, no throw. Aborts on the shared 15s deadline and sends
 * the session cookie so an anonymous learner simply gets a 401. `null` means the
 * request never landed at all; a returned response may still be a 4xx, which is
 * an *answer* and is the caller's to interpret.
 */
async function progressionRequest(path: string, init: RequestInit = {}): Promise<Response | null> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  try {
    const res = await fetch(apiUrl(path), {
      ...init,
      headers,
      credentials: 'include',
      signal: requestSignal(init.signal),
    });
    if (res.status === 401) publishSessionUnauthorized(path);
    return res;
  } catch {
    // Offline, aborted, CORS, DNS — all the same to the caller: use the local path.
    return null;
  }
}

/**
 * `readJson` tolerates a broken body but not a broken stream: `res.text()`
 * rejects when the deadline aborts or the connection drops mid-body. That is a
 * request that never landed, so it folds into the same `null` — the readers in
 * this module promise callers (and fire-and-forget speculation) no throw.
 */
async function readBody<T>(res: Response): Promise<T | null> {
  try {
    return await readJson<T>(res);
  } catch {
    return null;
  }
}

async function progressionFetch<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  const res = await progressionRequest(path, init);
  if (!res || !res.ok || res.status === 204) return null;
  return await readBody<T>(res);
}

function toDailyHistory(value: unknown): DailyCompletionRemote[] {
  if (!Array.isArray(value)) return [];
  const entries: DailyCompletionRemote[] = [];
  for (const raw of value) {
    if (!isJson(raw)) continue;
    const date = asDateKey(raw.date);
    const itemId = asString(raw.itemId);
    if (!date || !itemId) continue;
    entries.push({
      date,
      itemId: canonicalItemId(itemId),
      completedAt: asEpochMs(raw.completedAt),
    });
  }
  return entries;
}

/**
 * Both daily endpoints answer with the same state body, so they share one
 * reader. A body that names no day is not a state we recognise.
 */
function toDaily(body: unknown): DailyChallengeRemote | null {
  if (!isJson(body)) return null;
  const date = asDateKey(body.date);
  if (!date) return null;
  return {
    date,
    // Deliberately NOT a rejection: an empty id is the server's way of saying it
    // has no pool to pick from today.
    itemId: asString(body.itemId),
    completedToday: body.completed === true,
    streak: asCount(body.streak),
    history: toDailyHistory(body.history),
  };
}

/**
 * `progressionFetch`'s `null` deliberately folds four different causes into
 * one signal — "no backend", "signed out", "offline" and "an unrecognised
 * body" all read the same to a caller that just wants the local fallback. The
 * account-hydrate gate needs a narrower question: is the LOCAL record still
 * safe to call loaded truth, or did the request never really get an answer
 * and deserve the same failed-hydrate retry every other store gets (see Learn
 * infra flaw audit item 11)? "No backend" and "signed out" answer clearly
 * (204, 404, or a 401 the caller has no session to retry from) — genuinely
 * nothing to load, and reporting a failure would stall hydrate on a backend
 * that will never seed one. A thrown request or a 5xx is the opposite: the
 * server may well have a day to report and simply did not get to answer.
 */
export interface DailyChallengeFetchOutcome {
  remote: DailyChallengeRemote | null;
  /** True only for a dead connection or a 5xx — never for "no backend"/"signed out". */
  transportFailed: boolean;
}

/**
 * Answers to the signed-in-hint reads (`speculateProgressionReads`) that settled
 * before `/api/auth/me` did. Each is handed to exactly one read, and only after
 * the first audience adopted its generation; any other audience change drops it.
 */
const SPECULATIVE_TTL_MS = 10_000;
type SpeculativeAnswer<T> = { audience: number; at: number; value: T };

interface ProgressionRequestState {
  audienceGeneration: number;
  /** False until AuthProvider publishes this page's first audience. */
  audienceSet: boolean;
  dailyChallengeFlight: {
    audience: number;
    promise: Promise<DailyChallengeFetchOutcome>;
  } | null;
  rewardsFlight: { audience: number; promise: Promise<RewardsRemote | null> } | null;
  speculativeDaily: SpeculativeAnswer<DailyChallengeFetchOutcome> | null;
  speculativeRewards: SpeculativeAnswer<RewardsRemote> | null;
}

const PROGRESSION_REQUEST_TOKEN = createRuntimeToken<ProgressionRequestState>(
  'platform/api/progression',
);

function progressionStateFor(runtime: AppRuntime): ProgressionRequestState {
  return runtime.get(PROGRESSION_REQUEST_TOKEN, (rt) => {
    const state: ProgressionRequestState = {
      audienceGeneration: 0,
      audienceSet: false,
      dailyChallengeFlight: null,
      rewardsFlight: null,
      speculativeDaily: null,
      speculativeRewards: null,
    };
    rt.onAccountReset(() => {
      state.audienceGeneration += 1;
      state.audienceSet = false;
      state.dailyChallengeFlight = null;
      state.rewardsFlight = null;
      state.speculativeDaily = null;
      state.speculativeRewards = null;
    });
    return state;
  });
}

function speculativeIsLive<T>(
  state: ProgressionRequestState,
  answer: SpeculativeAnswer<T> | null,
): answer is SpeculativeAnswer<T> {
  return (
    !!answer &&
    answer.audience === state.audienceGeneration &&
    Date.now() - answer.at <= SPECULATIVE_TTL_MS
  );
}

/**
 * Drop in-flight daily and rewards reads for the previous viewer. Call this
 * beside `setPlatformFetchAudience`: a replaced cookie can belong to the same
 * profile id, so every call starts a new generation even when the label matches.
 *
 * The one exception is `confirmsSpeculation`: the page's FIRST audience, a real
 * account read by a `/me` that did not follow a sign-in or a replaced cookie.
 * Then no session change has been observed since boot, so the reads the
 * signed-in hint started with the boot cookie are this account's and keep their
 * generation. Any audience published before it (anon, a guest, a sign-in)
 * forfeits that.
 */
export function setProgressionRequestAudience(
  _audience: string,
  opts?: { confirmsSpeculation?: boolean },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = progressionStateFor(runtime);
  const adopt = opts?.confirmsSpeculation === true && !state.audienceSet;
  state.audienceSet = true;
  if (adopt) return;
  state.audienceGeneration += 1;
  state.speculativeDaily = null;
  state.speculativeRewards = null;
}

/**
 * Start the daily and rewards GETs while `/api/auth/me` is still in flight for a
 * returning account. Answers that settle first are parked for the confirming
 * audience (see `setProgressionRequestAudience`) instead of being re-requested.
 */
export function speculateProgressionReads(runtime: AppRuntime = currentAppRuntime()): void {
  const state = progressionStateFor(runtime);
  if (state.audienceSet) return;
  const audience = state.audienceGeneration;
  const park = () => !state.audienceSet && audience === state.audienceGeneration;
  if (!speculativeIsLive(state, state.speculativeDaily)) {
    void fetchDailyChallengeOutcome(runtime).then((value) => {
      if (park() && value.remote) state.speculativeDaily = { audience, at: Date.now(), value };
    });
  }
  if (!speculativeIsLive(state, state.speculativeRewards)) {
    void fetchRewards(runtime).then((value) => {
      if (park() && value) state.speculativeRewards = { audience, at: Date.now(), value };
    });
  }
}

function requestDailyChallengeOutcome(): Promise<DailyChallengeFetchOutcome> {
  return progressionRequest(DAILY_PATH).then((res) => {
    if (!res) return { remote: null, transportFailed: true };
    if (res.status >= 500) return { remote: null, transportFailed: true };
    if (!res.ok || res.status === 204) return { remote: null, transportFailed: false };
    return readBody<unknown>(res).then((body) => {
      const remote = toDaily(body);
      // A 200 this module cannot read is exactly the "unreadable success"
      // pattern the rest of the client now rejects elsewhere: safer to retry
      // than to let the caller read it as "no daily today".
      return { remote, transportFailed: remote === null };
    });
  });
}

export async function fetchDailyChallengeOutcome(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<DailyChallengeFetchOutcome> {
  const state = progressionStateFor(runtime);
  const audience = state.audienceGeneration;
  if (state.dailyChallengeFlight?.audience === audience) return state.dailyChallengeFlight.promise;
  if (state.audienceSet && speculativeIsLive(state, state.speculativeDaily)) {
    const { value } = state.speculativeDaily;
    state.speculativeDaily = null;
    return value;
  }
  const tracked = requestDailyChallengeOutcome();
  state.dailyChallengeFlight = { audience, promise: tracked };
  void tracked.finally(() => {
    if (state.dailyChallengeFlight?.promise === tracked) state.dailyChallengeFlight = null;
  });
  return tracked;
}

/**
 * Today's server-selected challenge, streak and completion history. Collapses
 * every non-answer to `null` — callers that only want "is there a day to
 * show" should use this. A caller that must tell a genuine transport failure
 * apart from "no daily on this backend" (the account-hydrate gate) should use
 * `fetchDailyChallengeOutcome` instead.
 */
export async function fetchDailyChallenge(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<DailyChallengeRemote | null> {
  return (await fetchDailyChallengeOutcome(runtime)).remote;
}

/**
 * Claim today's daily as done.
 *
 * No date is sent, and that is the contract: the completion always lands on the
 * server's own UTC day, so a client cannot backfill a streak. A caller holding an
 * older unreported completion therefore has no route home for it — posting it
 * would move that work onto today.
 */
export async function pushDailyChallengeCompletion(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<DailyCompletionOutcome> {
  const id = asString(itemId);
  // A claim that names no item is exactly the 400 the server would answer with,
  // and no retry can supply the missing id.
  if (!id) return { status: 'rejected' };
  if (runtime) progressionStateFor(runtime).speculativeDaily = null;
  const res = await progressionRequest(DAILY_COMPLETE_PATH, {
    method: 'POST',
    body: JSON.stringify({ itemId: id }),
  });
  if (!res) return { status: 'unavailable' };
  if (res.status === 409 || res.status === 400) return { status: 'rejected' };
  if (!res.ok) return { status: 'unavailable' };
  return { status: 'accepted', state: toDaily(await readBody<unknown>(res)) };
}

function toAchievements(value: unknown): RewardAchievementRemote[] {
  if (!Array.isArray(value)) return [];
  const badges: RewardAchievementRemote[] = [];
  for (const raw of value) {
    if (!isJson(raw)) continue;
    const id = asString(raw.id);
    if (!id) continue;
    // Both or neither: a progress with no threshold has nothing to be a
    // fraction of, and a threshold with no progress would render "?/50".
    const threshold = asPositiveInt(raw.threshold);
    const progress = asPositiveInt(raw.progress);
    badges.push({
      id,
      title: asString(raw.title) || id,
      description: asString(raw.description),
      icon: asString(raw.icon),
      sortOrder: asCount(raw.sortOrder),
      earnedAt: asEpochMs(raw.earnedAt),
      ...(threshold !== null && progress !== null ? { progress, threshold } : {}),
    });
  }
  return badges.sort((left, right) => left.sortOrder - right.sortOrder);
}

function toRewards(body: unknown): RewardsRemote | null {
  if (!isJson(body)) return null;
  // The wall is what makes this a rewards body. A bare `xp` with no catalog is
  // some other endpoint's payload, and rendering it would blank the badge list.
  if (typeof body.xp !== 'number' || !Array.isArray(body.achievements)) return null;
  return {
    xp: asCount(body.xp),
    level: Math.max(1, asCount(body.level)),
    achievements: toAchievements(body.achievements),
  };
}

/** The account's confirmed XP, level and badge wall. Grants nothing. */
export async function fetchRewards(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<RewardsRemote | null> {
  const state = progressionStateFor(runtime);
  const audience = state.audienceGeneration;
  if (state.rewardsFlight?.audience === audience) return state.rewardsFlight.promise;
  if (state.audienceSet && speculativeIsLive(state, state.speculativeRewards)) {
    const { value } = state.speculativeRewards;
    state.speculativeRewards = null;
    return value;
  }
  const tracked = progressionFetch<unknown>(REWARDS_PATH).then((body) => toRewards(body));
  state.rewardsFlight = { audience, promise: tracked };
  void tracked.finally(() => {
    if (state.rewardsFlight?.promise === tracked) state.rewardsFlight = null;
  });
  return tracked;
}

/** @internal test-only */
export function resetProgressionRequestFlightsForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = progressionStateFor(runtime);
  state.dailyChallengeFlight = null;
  state.rewardsFlight = null;
  state.audienceSet = false;
  state.speculativeDaily = null;
  state.speculativeRewards = null;
}

/**
 * Ask the server to re-derive the learner's standing from its own evidence and
 * return it. Idempotent by construction on the server side, so it is safe to
 * call after a solve; the request carries no body because nothing a client sends
 * can reach a grant.
 */
export async function recomputeRewards(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<RewardsRemote | null> {
  if (runtime) progressionStateFor(runtime).speculativeRewards = null;
  return toRewards(await progressionFetch<unknown>(REWARDS_RECOMPUTE_PATH, { method: 'POST' }));
}
