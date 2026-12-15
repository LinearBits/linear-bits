import { useEffect, useRef } from 'react';
import { track, type AnalyticsFeature } from '@/lib/analytics/track';
import type { UnlockAsk } from './unlockOutcome';

/**
 * Reports that a readable surface was shown with something on it withheld.
 *
 * Takes the ASK, not the catalog reason: the funnel question is which of the
 * three CTAs the viewer was actually shown, and a plan denial that a token
 * would have cleared is a different event from one that only a subscription
 * clears.
 *
 * `'token'` deliberately reports NOTHING. A viewer whose allowance already
 * covers the price was not walled — they were offered a button that opens the
 * thing on the spot — and counting that as a lock would inflate the wall count
 * and drown out the two denials this metric exists to separate. (The analytics
 * contract cannot carry a third `reason` value either: `AnalyticsParams.reason`
 * in lib/analytics/track.ts is `'sign-in' | 'plan'`. Widening it there is what
 * would let offers be counted on their own.)
 *
 * Fires once per (surface, ask) pair for as long as the component stays
 * mounted, which is the granularity the read tier actually asks about: "how
 * often does a reader get in and meet a lock, and what would clear it?"
 *
 * Deliberately NOT on every locked affordance. A scene book page carries a
 * dozen locked plates and a problem page several locked slots; emitting per
 * slot would turn one visit into a dozen events and make the count a measure of
 * page density rather than of demand. It is called from the two surface-level
 * announcements instead — the read-tier ribbon and the drill notice.
 *
 * Re-fires when the ask changes, because a sign-in denial becoming a plan
 * denial is a different lock being met, not the same one redrawn. It does not
 * re-fire on rerender.
 */
export function useLockViewEvent(ask: UnlockAsk | null, feature?: AnalyticsFeature): void {
  const reported = useRef<UnlockAsk | null>(null);
  useEffect(() => {
    if (!ask || reported.current === ask) return;
    reported.current = ask;
    if (ask === 'token') return;
    track('lock_view', { reason: ask, ...(feature ? { feature } : {}) });
  }, [ask, feature]);
}
