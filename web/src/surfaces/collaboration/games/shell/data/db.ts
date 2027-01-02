import { platformFetch, platformFetchResult } from '../../platform/api/platformClient';
import type {
  Achievement,
  GameStats,
  LeaderboardEntry,
  MatchHistoryEntry,
  MatchResultInput,
  SubmitMatchResult,
} from './types';

/**
 * Data-access layer for the arcade. Every function is a no-op / empty result
 * when the backend has no Postgres configured, so callers never need to branch.
 */

const DEFAULT_LIMIT = 50;

function safeLimit(limit: number, fallback = DEFAULT_LIMIT): number {
  return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : fallback;
}

function encodePathPart(value: string): string {
  return encodeURIComponent(value);
}

async function fetchArcadeList<T>(path: string, options?: { auth?: boolean }): Promise<T[]> {
  const res = await platformFetchResult<T[]>(path, options);
  if (!res.ok) {
    throw new Error(res.error ?? 'Could not load arcade data');
  }
  return Array.isArray(res.data) ? res.data : [];
}

// ---- stats & history ------------------------------------------------------

export async function getGameStats(profileId: string): Promise<GameStats[]> {
  void profileId;
  return fetchArcadeList<GameStats>('/api/stats/me');
}

export async function getMatchHistory(profileId: string, limit = 25): Promise<MatchHistoryEntry[]> {
  void profileId;
  const params = new URLSearchParams({ limit: String(safeLimit(limit, 25)) });
  return fetchArcadeList<MatchHistoryEntry>(`/api/matches/me?${params}`);
}

export async function submitMatchResult(
  input: MatchResultInput,
): Promise<SubmitMatchResult | null> {
  // The server binds the row to the authenticated caller and rejects anyone who
  // is not a participant, so this request must carry the session.
  return platformFetch<SubmitMatchResult>('/api/matches', {
    method: 'POST',
    auth: true,
    body: JSON.stringify({
      gameId: input.gameId,
      roomCode: input.roomCode ?? null,
      mode: input.mode ?? 'duel',
      participants: input.participants.map((p) => ({
        profile_id: p.profileId,
        display_name: p.displayName,
        placement: p.placement,
        score: p.score ?? 0,
      })),
      metadata: input.metadata ?? {},
    }),
  });
}

// ---- leaderboards ---------------------------------------------------------

export async function leaderboardGame(gameId: string, limit = 50): Promise<LeaderboardEntry[]> {
  const params = new URLSearchParams({ limit: String(safeLimit(limit)) });
  return fetchArcadeList<LeaderboardEntry>(
    `/api/leaderboard/game/${encodePathPart(gameId)}?${params}`,
    { auth: false },
  );
}

export async function leaderboardGlobal(limit = 50): Promise<LeaderboardEntry[]> {
  const params = new URLSearchParams({ limit: String(safeLimit(limit)) });
  return fetchArcadeList<LeaderboardEntry>(`/api/leaderboard/global?${params}`, {
    auth: false,
  });
}

export async function leaderboardRecent(
  sinceIso: string,
  gameId: string | null = null,
  limit = 50,
): Promise<LeaderboardEntry[]> {
  const params = new URLSearchParams({ since: sinceIso, limit: String(safeLimit(limit)) });
  if (gameId) params.set('game', gameId);
  return fetchArcadeList<LeaderboardEntry>(`/api/leaderboard/recent?${params}`, {
    auth: false,
  });
}

// ---- achievements ---------------------------------------------------------

export async function listAchievements(): Promise<Achievement[]> {
  return fetchArcadeList<Achievement>('/api/achievements', { auth: false });
}

export async function listUnlockedAchievementIds(profileId: string): Promise<string[]> {
  void profileId;
  return fetchArcadeList<string>('/api/achievements?unlocked=1');
}
