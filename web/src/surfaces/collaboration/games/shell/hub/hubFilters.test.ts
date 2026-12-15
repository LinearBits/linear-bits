import { describe, expect, it } from 'vitest';
import { ALL_GAMES } from '../registry';
import {
  DEFAULT_HUB_FILTERS,
  canOpenGame,
  filterHubGames,
  gameFits,
  groupGamesByCategory,
  hubFiltersActive,
} from './hubFilters';
import { getGame } from '../registry';

const ctx = { playerCount: 2, locale: 'en' as const, favorites: new Set<string>() };

describe('filterHubGames', () => {
  it('passes everything through with default filters, keeping registry order', () => {
    expect(filterHubGames(ALL_GAMES, DEFAULT_HUB_FILTERS, ctx).map((g) => g.id)).toEqual(
      ALL_GAMES.map((g) => g.id),
    );
  });

  it('filters by category', () => {
    const board = filterHubGames(ALL_GAMES, { ...DEFAULT_HUB_FILTERS, category: 'board' }, ctx);
    expect(board.length).toBeGreaterThan(0);
    expect(board.every((g) => g.category === 'board')).toBe(true);
  });

  it('fitsOnly keeps games playable at the current player count', () => {
    const fitting = filterHubGames(
      ALL_GAMES,
      { ...DEFAULT_HUB_FILTERS, fitsOnly: true },
      {
        ...ctx,
        playerCount: 5,
      },
    );
    expect(fitting.every((g) => gameFits(g, 5))).toBe(true);
    expect(fitting.some((g) => g.id === 'tic-tac-toe')).toBe(false);
  });

  it('searches localized titles case-insensitively', () => {
    const hits = filterHubGames(ALL_GAMES, { ...DEFAULT_HUB_FILTERS, query: 'JIGSAW' }, ctx);
    expect(hits.map((g) => g.id)).toContain('jigsaw');
    const arabic = filterHubGames(
      ALL_GAMES,
      { ...DEFAULT_HUB_FILTERS, query: 'أحجية' },
      { ...ctx, locale: 'ar' as never },
    );
    expect(arabic.map((g) => g.id)).toContain('jigsaw');
  });

  it('pins favorites first without dropping the rest', () => {
    const last = ALL_GAMES[ALL_GAMES.length - 1]!;
    const out = filterHubGames(ALL_GAMES, DEFAULT_HUB_FILTERS, {
      ...ctx,
      favorites: new Set([last.id]),
    });
    expect(out[0]!.id).toBe(last.id);
    expect(out).toHaveLength(ALL_GAMES.length);
  });
});

describe('canOpenGame', () => {
  const ticTacToe = getGame('tic-tac-toe')!;
  const mindMeld = getGame('mind-meld')!;

  it('lets a solo host open a game that needs more players', () => {
    expect(gameFits(ticTacToe, 1)).toBe(false);
    expect(canOpenGame(ticTacToe, 1)).toBe(true);
  });

  it('still blocks a room that exceeds the game ceiling', () => {
    expect(canOpenGame(ticTacToe, 3)).toBe(false);
    expect(canOpenGame(mindMeld, 3)).toBe(true);
  });
});

describe('hubFiltersActive', () => {
  it('detects non-default filters', () => {
    expect(hubFiltersActive(DEFAULT_HUB_FILTERS)).toBe(false);
    expect(hubFiltersActive({ ...DEFAULT_HUB_FILTERS, query: 'x' })).toBe(true);
    expect(hubFiltersActive({ ...DEFAULT_HUB_FILTERS, fitsOnly: true })).toBe(true);
  });
});

describe('groupGamesByCategory', () => {
  it('splits games by category in chip order and keeps every game once', () => {
    const groups = groupGamesByCategory(ALL_GAMES);
    expect(groups.map((g) => g.category)).toEqual(['couple', 'party', 'board']);
    expect(groups.flatMap((g) => g.games.map((game) => game.id)).sort()).toEqual(
      ALL_GAMES.map((g) => g.id).sort(),
    );
    for (const group of groups) {
      expect(group.games.every((g) => (g.category ?? 'party') === group.category)).toBe(true);
    }
  });

  it('leaves out empty categories and keeps the given order', () => {
    const board = ALL_GAMES.filter((g) => g.category === 'board').reverse();
    const groups = groupGamesByCategory(board);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.games.map((g) => g.id)).toEqual(board.map((g) => g.id));
  });
});
