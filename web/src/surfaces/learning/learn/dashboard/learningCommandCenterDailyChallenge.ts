import { useMemo } from 'react';
import type { Catalog } from '@/content/catalog';
import type { ProgressData } from '@/store/persistence';
import { dailyChallengeDayKey } from '@/store/persistence/dailyChallenge';
import { useMinuteTick } from '@/store/study';
import {
  PREMIUM_CONTENT,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { selectDailyChallenge } from './learningTools';
import { useDailyChallengeView } from '@/hooks/useProgression';

/**
 * The daily challenge the run queue deals, plus the one it would deal if the
 * learner could open it. A locked item must never be dealt as the challenge.
 */
export function useCommandCenterDailyChallenge(
  catalog: Catalog,
  progress: ProgressData,
  isPracticeBlocked: (itemId: string) => boolean,
) {
  // The pre-existing per-device pick, kept as the offline / signed-out fallback.
  // Same clock as useDueCount so day boundaries roll past midnight.
  const minute = useMinuteTick();
  // selectDailyChallenge does two full catalog filters and only needs to re-run at day
  // rollover (or on a real progress/lock change) — keying the memo on `minute` directly
  // re-ran both passes every 60s the dashboard tab was open. `dayKey` is cheap to
  // recompute every render; useMemo's dependency compare skips the expensive call below
  // whenever its string value hasn't changed.
  // The UTC day, like the daily store and the streak: a local-day pick latched
  // the new UTC day to yesterday's problem for learners west of Greenwich.
  const dayKey = dailyChallengeDayKey(new Date(Math.max(Date.now(), minute * 60_000)));
  const localDailyId = useMemo(
    () =>
      selectDailyChallenge(catalog, progress, new Date(Math.max(Date.now(), minute * 60_000)), {
        isPracticeBlocked,
      })?.id,
    // `minute` deliberately excluded — dayKey already captures the only rollover that
    // matters (see comment above); including minute would re-add the every-60s rescan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, progress, isPracticeBlocked, dayKey],
  );
  const daily = useDailyChallengeView(
    localDailyId,
    (itemId) => !isPracticeBlocked(itemId) && catalog.getItem(itemId) !== undefined,
  );
  // When the practiceable pool is empty, ask again without the lock filter: a
  // challenge that EXISTS but is withheld is a sign-in/upgrade ask, not the
  // "No challenge available yet" dead end it used to render as. Held until
  // entitlements RESOLVE — before that every verdict reads locked, and this
  // would flash the unlock pitch at a subscriber on every cold load.
  const { resolved: accessResolved } = usePremiumFeature(PREMIUM_CONTENT);
  const withheldDailyId = useMemo(
    () =>
      accessResolved && localDailyId === undefined
        ? selectDailyChallenge(catalog, progress, new Date(Math.max(Date.now(), minute * 60_000)))
            ?.id
        : undefined,
    // Same dayKey-for-minute substitution as localDailyId above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accessResolved, catalog, progress, localDailyId, dayKey],
  );
  return { daily, withheldDailyId };
}
