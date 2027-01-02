import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type DuelDifficultyTier = 'chill' | 'interview' | 'staff';

export interface DojoDuelStats {
  readonly bestScore: number;
  readonly bestStreak: number;
  readonly duelsPlayed: number;
  readonly wins: number;
  readonly fastestAvgMs: number | null;
  readonly lastPlayedAt: number | null;
}

const KEY = STORAGE_KEYS.DOJO_DUEL_STATS;
const EMPTY: DojoDuelStats = {
  bestScore: 0,
  bestStreak: 0,
  duelsPlayed: 0,
  wins: 0,
  fastestAvgMs: null,
  lastPlayedAt: null,
};

function isDuelStats(value: unknown): value is DojoDuelStats {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<DojoDuelStats>;
  return typeof v.bestScore === 'number' && typeof v.duelsPlayed === 'number';
}

function load(): DojoDuelStats {
  const raw = readStorageJson<DojoDuelStats>(KEY, EMPTY, isDuelStats);
  return {
    bestScore: Math.max(0, Math.round(raw.bestScore || 0)),
    bestStreak: Math.max(0, Math.round(raw.bestStreak || 0)),
    duelsPlayed: Math.max(0, Math.round(raw.duelsPlayed || 0)),
    wins: Math.max(0, Math.round(raw.wins || 0)),
    fastestAvgMs:
      typeof raw.fastestAvgMs === 'number' && raw.fastestAvgMs > 0
        ? Math.round(raw.fastestAvgMs)
        : null,
    lastPlayedAt: typeof raw.lastPlayedAt === 'number' ? raw.lastPlayedAt : null,
  };
}

const store = createSyncStore<DojoDuelStats>(KEY, load);

export function useDojoDuelStats(): DojoDuelStats {
  return store.use();
}

export function recordDojoDuelResult(params: {
  score: number;
  maxStreak: number;
  won: boolean;
  avgReactionMs: number | null;
}): { isNewBestScore: boolean; stats: DojoDuelStats } {
  const prev = store.get();
  const isNewBestScore = params.score > prev.bestScore && params.score > 0;
  const nextFastest =
    params.avgReactionMs !== null && params.avgReactionMs > 0
      ? prev.fastestAvgMs === null
        ? Math.round(params.avgReactionMs)
        : Math.min(prev.fastestAvgMs, Math.round(params.avgReactionMs))
      : prev.fastestAvgMs;

  const stats: DojoDuelStats = {
    bestScore: Math.max(prev.bestScore, Math.round(params.score)),
    bestStreak: Math.max(prev.bestStreak, Math.round(params.maxStreak)),
    duelsPlayed: prev.duelsPlayed + 1,
    wins: prev.wins + (params.won ? 1 : 0),
    fastestAvgMs: nextFastest,
    lastPlayedAt: Date.now(),
  };
  store.set(stats);
  return { isNewBestScore, stats };
}
