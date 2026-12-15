import { describe, expect, it } from 'vitest';
import { DOJO_GAMES, type DojoGameMeta } from '@/content/dojo/dojoRegistry';
import {
  countByRealm,
  countByStatus,
  DOJO_PATH_ORDER,
  filterHubGames,
  GAME_REALM,
  hubFacetCounts,
  hubTotals,
  orderByPath,
  queryTerms,
  rankDeviceLeaderboard,
  statsFor,
  upNextGame,
} from './browse';
import type { DojoGameStats } from './useDojoHubStats';

function game(id: string): DojoGameMeta {
  return DOJO_GAMES.find((entry) => entry.id === id)!;
}

function stats(completed: number, total: number, stars = completed): DojoGameStats {
  return { completed, total, stars, maxStars: total * 3, mastered: completed >= total };
}

const [first, second, third, fourth] = DOJO_PATH_ORDER.map(game) as [
  DojoGameMeta,
  DojoGameMeta,
  DojoGameMeta,
  DojoGameMeta,
];
const offPath: DojoGameMeta = { ...first, id: 'off-path', title: 'Off Path Trainer' };

describe('dojo hub browse model', () => {
  it('orders games along the learning path, games off it last', () => {
    expect(orderByPath([offPath, third, first, second]).map((entry) => entry.id)).toEqual([
      first.id,
      second.id,
      third.id,
      'off-path',
    ]);
  });

  it('recommends the first unmastered interview pattern along the path', () => {
    const ordered = [second, third, fourth];
    expect(upNextGame(ordered, {})).toBe(second);
    expect(upNextGame(ordered, { [second.id]: stats(2, 2), [third.id]: stats(1, 2) })).toBe(third);
    expect(
      upNextGame(ordered, {
        [second.id]: stats(1, 1),
        [third.id]: stats(1, 1),
        [fourth.id]: stats(1, 1),
      }),
    ).toBeUndefined();
  });

  it('never leads interview prep with the warm-up drill', () => {
    expect(GAME_REALM[first.id]).toBe('warmup');
    const ordered = [first, second, third];
    expect(upNextGame(ordered, {})).toBe(second);
    // Warm-up is offered only once every pattern game is mastered.
    expect(upNextGame(ordered, { [second.id]: stats(1, 1), [third.id]: stats(1, 1) })).toBe(first);
  });

  it("leads with the learner's current pattern while it is unmastered", () => {
    const ordered = [first, second, third, fourth];
    expect(upNextGame(ordered, {}, fourth.id)).toBe(fourth);
    expect(upNextGame(ordered, { [fourth.id]: stats(1, 1) }, fourth.id)).toBe(second);
    expect(upNextGame(ordered, {}, 'not-a-game')).toBe(second);
    expect(upNextGame(ordered, {}, null)).toBe(second);
  });

  it('filters by every search term, by realm, and by status', () => {
    const games = [first, second, third, offPath];
    const byGame = { [first.id]: stats(1, 3), [second.id]: stats(3, 3) };
    const all = { terms: [] as string[], realm: 'all', status: 'all' as const };
    const ids = (filter: Parameters<typeof filterHubGames>[1]) =>
      filterHubGames(games, filter, byGame).map((entry) => entry.id);

    expect(queryTerms('  Off   PATH ')).toEqual(['off', 'path']);
    expect(ids({ ...all, terms: queryTerms('off path') })).toEqual(['off-path']);
    expect(ids({ ...all, terms: queryTerms('off nowhere') })).toEqual([]);
    expect(ids({ ...all, realm: 'other' })).toEqual(['off-path']);
    expect(ids({ ...all, realm: GAME_REALM[third.id]! })).toContain(third.id);
    expect(ids({ ...all, status: 'in-progress' })).toEqual([first.id]);
    expect(ids({ ...all, status: 'mastered' })).toEqual([second.id]);
    // A game without stats is never counted as not started, only listed under all.
    expect(ids({ ...all, status: 'not-started' })).toEqual([]);
  });

  it('counts realms, statuses and totals over the offered games', () => {
    const games = [first, second, offPath];
    const byGame = { [first.id]: stats(0, 4), [second.id]: stats(4, 4, 10) };

    const realms = countByRealm(games);
    expect(realms.all).toBe(3);
    expect(realms.other).toBe(1);
    expect(countByStatus(games, byGame)).toEqual({
      all: 3,
      'not-started': 1,
      'in-progress': 0,
      mastered: 1,
    });
    expect(hubTotals(games, byGame)).toEqual({
      totalStars: 10,
      totalMaxStars: 24 + offPath.levelCount * 3,
      masteredCount: 1,
      gameCount: 3,
    });
    expect(statsFor(offPath, byGame)).toEqual({
      completed: 0,
      total: offPath.levelCount,
      stars: 0,
      maxStars: offPath.levelCount * 3,
      mastered: false,
    });
    expect(statsFor(second, byGame)).toBe(byGame[second.id]);
  });

  it('ranks started games by completion and then stars, eight at most', () => {
    const byGame = {
      [first.id]: stats(1, 4, 3),
      [second.id]: stats(2, 4, 2),
      [third.id]: stats(2, 4, 6),
      [fourth.id]: stats(0, 4),
    };
    const rows = rankDeviceLeaderboard([first, second, third, fourth], byGame);
    expect(rows.map((row) => [row.id, row.pct, row.stars])).toEqual([
      [third.id, 50, 6],
      [second.id, 50, 2],
      [first.id, 25, 3],
    ]);

    const many = DOJO_GAMES.slice(0, 10);
    const started = Object.fromEntries(many.map((entry) => [entry.id, stats(1, 2)]));
    expect(rankDeviceLeaderboard(many, started)).toHaveLength(8);
  });
});

describe('hubFacetCounts', () => {
  it('counts each chip with the other active filters applied', () => {
    const games = [first, second, third, fourth];
    const byGame = { [first.id]: stats(3, 3), [second.id]: stats(1, 3) };
    const realm = GAME_REALM[first.id] ?? 'all';
    const counts = hubFacetCounts(games, { terms: [], realm: 'all', status: 'mastered' }, byGame);
    // With Mastered on, a realm chip promises only the mastered games in it.
    const clicked = filterHubGames(games, { terms: [], realm, status: 'mastered' }, byGame);
    expect(counts.realm[realm]).toBe(clicked.length);
    expect(counts.realm.all).toBe(1);
    // The status group ignores the status filter itself.
    expect(counts.status.all).toBe(games.length);

    const inRealm = hubFacetCounts(games, { terms: [], realm, status: 'all' }, byGame);
    expect(inRealm.status.all).toBe(games.filter((g) => (GAME_REALM[g.id] ?? '') === realm).length);
  });
});
