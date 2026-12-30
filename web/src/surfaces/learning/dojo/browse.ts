import { DOJO_GAME_DEFINITIONS, type DojoGameMeta } from '@/content/dojo/dojoRegistry';
import type { DojoGameStats } from './useDojoHubStats';

/**
 * The Dojo Hub's browse model: realm (category) grouping, the suggested learning
 * order that drives the "Up next" recommendation, and the pure filter, count and
 * ranking derivations the hub browser renders from per-game stats.
 */

export interface DojoRealm {
  id: string;
  title: string;
}

export const DOJO_REALMS: DojoRealm[] = [
  { id: 'warmup', title: 'Warm-up' },
  { id: 'linear', title: 'Linear' },
  { id: 'graph', title: 'Graphs' },
  { id: 'strategy', title: 'Strategy' },
];

/** Realm per game id, derived from the canonical definition registry. */
export const GAME_REALM: Record<string, string> = Object.fromEntries(
  DOJO_GAME_DEFINITIONS.map((game) => [game.id, game.realm]),
);

/**
 * Suggested learning order — also the hub grid's default sort. Sorted on a copy;
 * the registry is not authored in `order` sequence, so an in-place sort would
 * reorder the exported array for every other consumer.
 */
export const DOJO_PATH_ORDER: string[] = [...DOJO_GAME_DEFINITIONS]
  .sort((a, b) => a.order - b.order)
  .map((game) => game.id);

const PATH_RANK = new Map(DOJO_PATH_ORDER.map((id, index) => [id, index]));

export type DojoStatusFilter = 'all' | 'not-started' | 'in-progress' | 'mastered';

export const DOJO_STATUS_OPTIONS: { id: DojoStatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'not-started', label: 'Not started' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'mastered', label: 'Mastered' },
];

type DojoStatsByGame = Readonly<Record<string, DojoGameStats>>;

function gameStatus(stats: DojoGameStats): Exclude<DojoStatusFilter, 'all'> {
  if (stats.mastered) return 'mastered';
  return stats.completed > 0 ? 'in-progress' : 'not-started';
}

function realmOf(game: DojoGameMeta): string {
  return GAME_REALM[game.id] ?? 'other';
}

/** The hub grid's default order: along the learning path, games off it last. */
export function orderByPath(games: readonly DojoGameMeta[]): DojoGameMeta[] {
  const rank = (game: DojoGameMeta) => PATH_RANK.get(game.id) ?? DOJO_PATH_ORDER.length;
  return [...games].sort((a, b) => rank(a) - rank(b));
}

export type DojoSort = 'path' | 'title' | 'remaining';

export function sortHubGames(
  games: DojoGameMeta[],
  sort: DojoSort,
  byGame: DojoStatsByGame,
): DojoGameMeta[] {
  if (sort === 'path') return games;
  if (sort === 'title') return [...games].sort((a, b) => a.title.localeCompare(b.title));
  const remaining = (game: DojoGameMeta) => {
    const stats = statsFor(game, byGame);
    return stats.total - stats.completed;
  };
  return [...games].sort((a, b) => remaining(a) - remaining(b));
}

/**
 * The game the hub recommends next.
 *
 * The learner's current pattern leads: the catalog game behind the problem
 * they last opened, while it is still unmastered. Without one (a guest, or a
 * problem with no game) it is the first unmastered interview pattern along the
 * path. Warm-up drills (the editor keyboard game) are not an interview pattern,
 * so they are only suggested once every pattern game is mastered.
 */
export function upNextGame(
  ordered: readonly DojoGameMeta[],
  byGame: DojoStatsByGame,
  currentPatternGameId?: string | null,
): DojoGameMeta | undefined {
  const unmastered = (game: DojoGameMeta) => !byGame[game.id]?.mastered;
  const current = currentPatternGameId
    ? ordered.find((game) => game.id === currentPatternGameId)
    : undefined;
  if (current && unmastered(current)) return current;
  return (
    ordered.find((game) => realmOf(game) !== 'warmup' && unmastered(game)) ??
    ordered.find(unmastered)
  );
}

/** A game's stats, or the empty stats of a game never played on this device. */
export function statsFor(game: DojoGameMeta, byGame: DojoStatsByGame): DojoGameStats {
  return (
    byGame[game.id] ?? {
      completed: 0,
      total: game.levelCount,
      stars: 0,
      maxStars: game.levelCount * 3,
      mastered: false,
    }
  );
}

/** Star and mastery totals across the games this viewport offers. */
export function hubTotals(games: readonly DojoGameMeta[], byGame: DojoStatsByGame) {
  return {
    totalStars: games.reduce((sum, game) => sum + (byGame[game.id]?.stars ?? 0), 0),
    totalMaxStars: games.reduce(
      (sum, game) => sum + (byGame[game.id]?.maxStars ?? game.levelCount * 3),
      0,
    ),
    masteredCount: games.filter((game) => byGame[game.id]?.mastered).length,
    gameCount: games.length,
  };
}

/** How many games each realm filter shows, with `all` for the whole list. */
export function countByRealm(games: readonly DojoGameMeta[]): Record<string, number> {
  const counts: Record<string, number> = { all: games.length };
  for (const game of games) {
    const id = realmOf(game);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

/** How many games each status filter shows; a game without stats counts only in `all`. */
export function countByStatus(
  games: readonly DojoGameMeta[],
  byGame: DojoStatsByGame,
): Record<DojoStatusFilter, number> {
  const counts: Record<DojoStatusFilter, number> = {
    all: games.length,
    'not-started': 0,
    'in-progress': 0,
    mastered: 0,
  };
  for (const game of games) {
    const stats = byGame[game.id];
    if (stats) counts[gameStatus(stats)] += 1;
  }
  return counts;
}

/** Lower-cased search terms; a game has to match every one of them. */
export function queryTerms(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

function matchesTerms(game: DojoGameMeta, terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = `${game.title} ${game.tagline} ${game.concept}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/** The games that pass the search, realm and status filters, in the order given. */
export function filterHubGames(
  ordered: readonly DojoGameMeta[],
  filter: { terms: readonly string[]; realm: string; status: DojoStatusFilter },
  byGame: DojoStatsByGame,
): DojoGameMeta[] {
  return ordered.filter((game) => {
    if (!matchesTerms(game, filter.terms)) return false;
    if (filter.realm !== 'all' && realmOf(game) !== filter.realm) return false;
    if (filter.status !== 'all') {
      const stats = byGame[game.id];
      if (!stats || gameStatus(stats) !== filter.status) return false;
    }
    return true;
  });
}

/**
 * Chip counts for the hub: each group counted with the OTHER active filters
 * applied, so a chip promises what clicking it shows. The realm chips counted
 * every game while a status filter or search was on.
 */
export function hubFacetCounts(
  games: readonly DojoGameMeta[],
  filter: { terms: readonly string[]; realm: string; status: DojoStatusFilter },
  byGame: DojoStatsByGame,
): { realm: Record<string, number>; status: Record<DojoStatusFilter, number> } {
  return {
    realm: countByRealm(filterHubGames(games, { ...filter, realm: 'all' }, byGame)),
    status: countByStatus(filterHubGames(games, { ...filter, status: 'all' }, byGame), byGame),
  };
}

/** This device's eight best started games, by completion percentage and then stars. */
export function rankDeviceLeaderboard(games: readonly DojoGameMeta[], byGame: DojoStatsByGame) {
  return games
    .map((game) => {
      const stats = byGame[game.id];
      const pct = stats && stats.total > 0 ? Math.round((100 * stats.completed) / stats.total) : 0;
      return {
        id: game.id,
        title: game.title,
        pct,
        stars: stats?.stars ?? 0,
        completed: stats?.completed ?? 0,
      };
    })
    .filter((row) => row.completed > 0)
    .sort((a, b) => b.pct - a.pct || b.stars - a.stars)
    .slice(0, 8);
}
