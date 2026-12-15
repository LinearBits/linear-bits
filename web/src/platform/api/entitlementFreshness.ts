/**
 * Age rules for a cached entitlement snapshot.
 *
 * `/api/billing/me` is fetched once per provider mount, so a subscription that
 * lapses (or is refunded, or downgraded) server-side keeps every premium gate
 * open until the tab is reloaded. These thresholds turn "we fetched this at T"
 * into a verdict the gates can act on without pinning the paywall to a poll.
 */

/** Beyond this the snapshot is worth re-fetching on the next focus/online. */
export const ENTITLEMENT_MAX_AGE_MS = 15 * 60_000;

/**
 * Beyond this it is no longer trusted at all. Sized far longer than MAX_AGE on
 * purpose: an offline learner must keep the content they paid for for a whole
 * working day, and a stale-but-in-grace snapshot is already being revalidated.
 */
export const ENTITLEMENT_GRACE_MS = 12 * 60 * 60_000;

/** Floor between triggered revalidations so tab-flipping cannot hammer the API. */
export const ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS = 60_000;

export type EntitlementFreshness =
  /** Nothing has been fetched yet (cold boot, anonymous, or no backend). */
  | 'unknown'
  /** Fetched recently enough to act on directly. */
  | 'fresh'
  /** Past its useful life but inside the grace window — trusted, revalidating. */
  | 'stale'
  /** Past grace, or the session was definitively found gone — fail closed. */
  | 'expired';

export interface FreshnessInput {
  /** Epoch ms of the last successful `/api/billing/me`, or null if never. */
  checkedAt: number | null;
  now: number;
  /** True once an authoritative `/api/auth/me` re-check found no session. */
  sessionExpired: boolean;
}

export function entitlementFreshness({
  checkedAt,
  now,
  sessionExpired,
}: FreshnessInput): EntitlementFreshness {
  if (sessionExpired) return 'expired';
  if (checkedAt === null) return 'unknown';
  const age = now - checkedAt;
  // A clock that jumped backwards (NTP correction, a manual change) makes the
  // snapshot look as if it came from the future. Reading that as age zero kept
  // it "fresh" until the wall clock caught up — hours with no revalidation. Its
  // real age is unknown, so trust it (no paywall flash) but check it again.
  if (age < 0) return 'stale';
  if (age < ENTITLEMENT_MAX_AGE_MS) return 'fresh';
  if (age < ENTITLEMENT_GRACE_MS) return 'stale';
  return 'expired';
}

/**
 * Whether a premium answer derived from this snapshot may still unlock content.
 * `unknown` (never fetched) and `expired` fail closed. `stale` stays allowed so
 * a lunch break does not flash the paywall at a paying subscriber.
 */
export function freshnessAllowsUnlock(freshness: EntitlementFreshness): boolean {
  return freshness === 'fresh' || freshness === 'stale';
}

export interface RevalidationInput {
  freshness: EntitlementFreshness;
  /** Epoch ms of the last revalidation attempt (successful or not). */
  lastAttemptAt: number | null;
  now: number;
  /** True while an attempt is already in flight. */
  inflight: boolean;
}

/**
 * Gate for the focus/online/401 triggers. Fresh snapshots need nothing, and a
 * dozen mounted gates all reacting to one `visibilitychange` must produce one
 * request, not a dozen.
 */
export function shouldRevalidate({
  freshness,
  lastAttemptAt,
  now,
  inflight,
}: RevalidationInput): boolean {
  if (inflight) return false;
  if (freshness === 'fresh') return false;
  if (lastAttemptAt === null) return true;
  const sinceAttempt = now - lastAttemptAt;
  // An attempt "in the future" means the clock moved back; waiting for the
  // interval to elapse would block every revalidation until it caught up.
  return sinceAttempt < 0 || sinceAttempt >= ENTITLEMENT_REVALIDATE_MIN_INTERVAL_MS;
}
