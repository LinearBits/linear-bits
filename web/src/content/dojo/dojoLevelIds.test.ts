import { describe, expect, it } from 'vitest';
import { DOJO_LEVEL_IDS, dojoLevelIdsFor } from './dojoLevelIds';
import { DOJO_GAMES } from './dojoRegistry';
import { VIM_LEVEL_IDS } from '@/surfaces/learning/dojo/games/vim/engine/levels';
import { LEVEL_IDS as BACKTRACK_LEVEL_IDS } from '@/surfaces/learning/dojo/games/backtrack/engine/queens';
import { LEVEL_IDS as TOPOSORT_LEVEL_IDS } from '@/surfaces/learning/dojo/games/toposort/engine/graph';
import { LEVEL_IDS as BINARY_SEARCH_LEVEL_IDS } from '@/surfaces/learning/dojo/games/binary-search/engine/search';
import { LEVEL_IDS as TWO_POINTERS_LEVEL_IDS } from '@/surfaces/learning/dojo/games/two-pointers/engine/pincer';
import { LEVEL_IDS as SLIDING_WINDOW_LEVEL_IDS } from '@/surfaces/learning/dojo/games/sliding-window/engine/window';
import { LEVEL_IDS as BFS_FLOOD_LEVEL_IDS } from '@/surfaces/learning/dojo/games/bfs-flood/engine/flood';
import { LEVEL_IDS as HEAP_LEVEL_IDS } from '@/surfaces/learning/dojo/games/heap/engine/heap';
import { LEVEL_IDS as DP_COINS_LEVEL_IDS } from '@/surfaces/learning/dojo/games/dp-coins/engine/forge';
import { LEVEL_IDS as UNION_FIND_LEVEL_IDS } from '@/surfaces/learning/dojo/games/union-find/engine/dsu';
import { LEVEL_IDS as MONO_STACK_LEVEL_IDS } from '@/surfaces/learning/dojo/games/mono-stack/engine/skyline';
import { LEVEL_IDS as GREEDY_INTERVALS_LEVEL_IDS } from '@/surfaces/learning/dojo/games/greedy-intervals/engine/schedule';
import { LEVEL_IDS as DIJKSTRA_LEVEL_IDS } from '@/surfaces/learning/dojo/games/dijkstra/engine/signal';
import { problemArcadeLevelIdsFor } from '@/content/dojo/problem-arcade/problemArcadeCatalog';

const SHELL_LEVEL_IDS: Record<string, readonly string[]> = {
  vim: VIM_LEVEL_IDS,
  backtrack: BACKTRACK_LEVEL_IDS,
  toposort: TOPOSORT_LEVEL_IDS,
  'binary-search': BINARY_SEARCH_LEVEL_IDS,
  'two-pointers': TWO_POINTERS_LEVEL_IDS,
  'sliding-window': SLIDING_WINDOW_LEVEL_IDS,
  'bfs-flood': BFS_FLOOD_LEVEL_IDS,
  heap: HEAP_LEVEL_IDS,
  'dp-coins': DP_COINS_LEVEL_IDS,
  'union-find': UNION_FIND_LEVEL_IDS,
  'mono-stack': MONO_STACK_LEVEL_IDS,
  'greedy-intervals': GREEDY_INTERVALS_LEVEL_IDS,
  dijkstra: DIJKSTRA_LEVEL_IDS,
};

describe('dojoLevelIds', () => {
  it('covers every dojo game with real level ids', () => {
    for (const game of DOJO_GAMES) {
      const ids = dojoLevelIdsFor(game.id);
      expect(ids.length, game.id).toBe(game.levelCount);
      expect(
        ids.every((id) => !id.startsWith('level-')),
        game.id,
      ).toBe(true);
    }
  });

  it('has no levels for a hash id that names an Object.prototype member', () => {
    for (const id of ['constructor', 'toString', '__proto__']) {
      expect(dojoLevelIdsFor(id)).toEqual([]);
    }
  });

  it('exposes hp-01 / sw-01 style keys (not synthetic level-N)', () => {
    expect(DOJO_LEVEL_IDS.heap?.[0]).toBe('hp-01');
    expect(DOJO_LEVEL_IDS['sliding-window']?.[0]).toBe('sw-01');
  });

  it('stays in lockstep with shell engine LEVEL_IDS', () => {
    for (const [gameId, shellIds] of Object.entries(SHELL_LEVEL_IDS)) {
      expect(dojoLevelIdsFor(gameId), gameId).toEqual([...shellIds]);
    }
  });

  it('derives problem arcade levels and none for retired problem dojo ids', () => {
    const gameId = 'problem-arcade:two-sum-sorted';
    expect(dojoLevelIdsFor(gameId).length).toBeGreaterThan(0);
    expect(dojoLevelIdsFor(gameId)).toEqual(problemArcadeLevelIdsFor(gameId));
    expect(dojoLevelIdsFor('problem:binary-search')).toEqual([]);
    expect(dojoLevelIdsFor('problem-game:binary-search')).toEqual([]);
  });
});
