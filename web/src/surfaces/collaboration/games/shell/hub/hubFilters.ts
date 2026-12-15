/**
 * Pure search/filter/ordering for the hub's game collection — shared by the
 * sidebar list, the mobile swipe deck, and the keyboard shortcuts (digit keys
 * stage the nth game of this exact ordering).
 */
import type { GameLocale } from '../locale';
import { localizedGameMeta } from '../gameMeta';
import { gameCapacity, type GameCategory, type GameDef } from '../types';

export interface HubFilters {
  query: string;
  category: 'all' | GameCategory;
  /** Only games playable with the current seated player count. */
  fitsOnly: boolean;
}

export const DEFAULT_HUB_FILTERS: HubFilters = { query: '', category: 'all', fitsOnly: false };

/** The category filter options, in chip order. */
export const HUB_CATEGORY_FILTERS: readonly HubFilters['category'][] = [
  'all',
  'couple',
  'party',
  'board',
];

/** A game's category; uncategorized games are party games. */
function gameCategory(game: GameDef): GameCategory {
  return game.category ?? 'party';
}

export function hubFiltersActive(filters: HubFilters): boolean {
  return filters.query.trim() !== '' || filters.category !== 'all' || filters.fitsOnly;
}

export function gameFits(game: GameDef, playerCount: number): boolean {
  const cap = gameCapacity(game);
  return playerCount >= cap.min && playerCount <= cap.max;
}

/**
 * Whether a game can be staged/suggested right now. Only the ceiling is a hard
 * block — a game may be opened before its minimum is seated, and the stage dock
 * holds the match until the missing players arrive.
 */
export function canOpenGame(game: GameDef, playerCount: number): boolean {
  return playerCount <= gameCapacity(game).max;
}

/**
 * Filter by query/category/fit, then order: favorites first, both groups
 * keeping registry order. Query matches the localized title/tagline plus the
 * stable id, case-insensitively.
 */
export function filterHubGames(
  games: readonly GameDef[],
  filters: HubFilters,
  ctx: {
    playerCount: number;
    locale: GameLocale;
    favorites: ReadonlySet<string>;
  },
): GameDef[] {
  const q = filters.query.trim().toLocaleLowerCase();
  const matched = games.filter((game) => {
    if (filters.category !== 'all' && gameCategory(game) !== filters.category) return false;
    if (filters.fitsOnly && !gameFits(game, ctx.playerCount)) return false;
    if (!q) return true;
    const meta = localizedGameMeta(game, ctx.locale);
    return (
      meta.title.toLocaleLowerCase().includes(q) ||
      meta.tagline.toLocaleLowerCase().includes(q) ||
      game.id.toLocaleLowerCase().includes(q) ||
      game.title.toLocaleLowerCase().includes(q)
    );
  });
  const pinned = matched.filter((g) => ctx.favorites.has(g.id));
  const rest = matched.filter((g) => !ctx.favorites.has(g.id));
  return [...pinned, ...rest];
}

/** Games split by category in chip order, keeping their order; empty groups are left out. */
export function groupGamesByCategory(
  games: readonly GameDef[],
): { category: GameCategory; games: GameDef[] }[] {
  return HUB_CATEGORY_FILTERS.flatMap((category) => {
    if (category === 'all') return [];
    const members = games.filter((game) => gameCategory(game) === category);
    return members.length > 0 ? [{ category, games: members }] : [];
  });
}
