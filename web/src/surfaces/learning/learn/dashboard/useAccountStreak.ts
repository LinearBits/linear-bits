import { useMemo } from 'react';
import { learningStreakDayMap, type LearningStreak } from '@/platform/api/learningActivityApi';
import { useLearningStreak } from '@/platform/api/queries/learningStreakQueries';
import { useAuthOptional } from '@/platform/session/authContext';

export interface AccountStreakView {
  /** Active days for heatmaps and weekly counts: the server's once it answers. */
  days: Record<string, number>;
  streak: number;
  /** The server record, when this is a signed-in account and it answered. */
  server: LearningStreak | null;
}

/**
 * The streak a surface shows. For a signed-in account the server owns it
 * (`GET /api/learning/streak`: every learning write records a day, freezes
 * applied), so its days and streak replace the browser's once it answers.
 * Guests, and an account whose read has not answered, see the local record.
 */
export function useAccountStreak(
  localDays: Record<string, number>,
  localStreak: number,
): AccountStreakView {
  const auth = useAuthOptional();
  const signedIn = Boolean(
    auth && !auth.loading && auth.configured && auth.userId && !auth.isAnonymous,
  );
  const server = useLearningStreak(signedIn) ?? null;
  const serverDays = useMemo(() => (server ? learningStreakDayMap(server) : null), [server]);
  if (server && serverDays) return { days: serverDays, streak: server.streak, server };
  return { days: localDays, streak: localStreak, server: null };
}
