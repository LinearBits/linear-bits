/** The account's server-owned day streak (`GET /api/learning/streak`). */
import { fetchLearningStreak, type LearningStreak } from '../learningActivityApi';
import {
  accountQuery,
  invalidateAccountQueries,
  platformData,
  useAccountQuery,
  type AccountQuery,
} from '../query/accountQuery';

const STREAK_KEY = ['learning', 'streak'] as const;

/** Short-lived: any learning write can add today, and the dashboard refocuses often. */
export const learningStreakQuery: AccountQuery<LearningStreak | null> = accountQuery(
  STREAK_KEY,
  (signal) => platformData(fetchLearningStreak(signal)),
  { staleTime: 30_000 },
);

/**
 * The signed-in account's streak: undefined while it loads (or for a guest,
 * who has no server record), null when the read failed.
 */
export function useLearningStreak(signedIn: boolean): LearningStreak | null | undefined {
  const query = useAccountQuery(learningStreakQuery, { enabled: signedIn });
  if (!signedIn) return undefined;
  if (query.isError) return null;
  return query.data ?? undefined;
}

/** After a write that changes the streak (a freeze, an activity), read it again. */
export function refreshLearningStreak(): Promise<void> {
  return invalidateAccountQueries(STREAK_KEY);
}
