/** The account's streak freezes this month (`GET /api/learning/streak-freezes`). */
import { getStreakFreezes, type StreakFreezeSummary } from '../learningMistakeApi';
import {
  accountQuery,
  invalidateAccountQueries,
  platformData,
  useAccountQuery,
  type AccountQuery,
} from '../query/accountQuery';

const streakFreezeQuery: AccountQuery<StreakFreezeSummary | null> = accountQuery(
  ['learning', 'streak-freezes'],
  () => platformData(getStreakFreezes()),
);

/** Null when not `enabled`, while it loads, and when the read failed. */
export function useStreakFreezeSummary(enabled: boolean): StreakFreezeSummary | null {
  const query = useAccountQuery(streakFreezeQuery, { enabled });
  return enabled ? (query.data ?? null) : null;
}

/** Re-reads the balance after a freeze was spent somewhere that keeps its own copy. */
export function refreshStreakFreezeSummary(): void {
  void invalidateAccountQueries(streakFreezeQuery.key);
}
