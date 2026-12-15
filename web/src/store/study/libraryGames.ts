import type { LucideIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import {
  problemArcadeCatalogGame,
  problemHandsOnGame,
  type ProblemHandsOnGame,
} from '@/store/dojo/problemHandsOnGame';
import {
  dojoCompletedCount,
  dojoScopedStarTotal,
  getDojoProgressStore,
  type DojoProgress,
} from '@/store/dojo/dojoProgress';

/** A library row's hands-on game, with what the cell needs to paint it. */
export interface LibraryGame extends ProblemHandsOnGame {
  /** The catalog game's own name (Letter Press, Bit Smith…). */
  title: string;
  /** What the game drills, for the hover card. */
  concept: string;
  icon: LucideIcon | null;
  c1: string;
  c2: string;
}

export interface LibraryGameProgress {
  completed: number;
  total: number;
  stars: number;
  maxStars: number;
}

export type LibraryGameStage = 'unplayed' | 'playing' | 'cleared';

const MAX_STARS_PER_LEVEL = 3;

// Same fallbacks the dojo dialog uses for a game with no registry entry.
const ARCADE_TONE = { c1: '#0ea5e9', c2: '#7c3aed' } as const;

const gamesByPlugin = new Map<string, LibraryGame | null>();

/**
 * The game a library row offers, or null for lessons, quizzes and the rare
 * problem without one. Resolved from the generated arcade index, so it is
 * cached per plugin for the life of the page.
 */
export function libraryGameFor(
  item: Pick<Item, 'kind' | 'pluginId' | 'title'>,
): LibraryGame | null {
  if (item.kind !== 'problem' || !item.pluginId) return null;
  const cached = gamesByPlugin.get(item.pluginId);
  if (cached !== undefined) return cached;
  const handsOn = problemHandsOnGame({ pluginId: item.pluginId, title: item.title });
  let game: LibraryGame | null = null;
  if (handsOn) {
    const meta = problemArcadeCatalogGame(item.pluginId);
    game = {
      ...handsOn,
      title: meta?.title ?? 'Game Dojo',
      concept: meta?.concept ?? '',
      icon: meta?.icon ?? null,
      c1: meta?.c1 ?? ARCADE_TONE.c1,
      c2: meta?.c2 ?? ARCADE_TONE.c2,
    };
  }
  gamesByPlugin.set(item.pluginId, game);
  return game;
}

export function libraryGameProgress(
  game: LibraryGame,
  progress: DojoProgress,
): LibraryGameProgress {
  return {
    completed: dojoCompletedCount(game.levelIds, progress),
    total: game.levelIds.length,
    stars: dojoScopedStarTotal(game.levelIds, progress),
    maxStars: game.levelIds.length * MAX_STARS_PER_LEVEL,
  };
}

/** Progress as stored right now; the store is created on first read. */
export function readLibraryGameProgress(game: LibraryGame): LibraryGameProgress {
  return libraryGameProgress(game, getDojoProgressStore(game.gameId).read());
}

export function libraryGameStage(progress: LibraryGameProgress): LibraryGameStage {
  if (progress.completed <= 0) return 'unplayed';
  return progress.completed >= progress.total ? 'cleared' : 'playing';
}

/** 0‥1 share of levels cleared; the sort key for the Game column. */
export function libraryGameShare(progress: LibraryGameProgress): number {
  return progress.total > 0 ? progress.completed / progress.total : 0;
}

export function libraryGameLevelsLabel(progress: LibraryGameProgress): string {
  return `${progress.completed} of ${progress.total} levels`;
}
