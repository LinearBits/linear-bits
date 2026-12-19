import { describe, expect, it } from 'vitest';
import type { MemoryRoomDoor } from '@/surfaces/learning/learn/memory-rooms/useMemoryRoomWalk';
import type { Item } from '@/content/types';
import {
  difficultyStep,
  doorForItem,
  fillByTags,
  hasTagMatch,
  kinTags,
  recipeSteps,
  relationCounts,
  sameComplexity,
  roomAvailability,
  splitTags,
} from './similarKinship';

const door = (itemId: string): MemoryRoomDoor => ({
  itemId,
  pluginId: itemId,
  title: `Room ${itemId}`,
  difficulty: 'Easy',
  courseId: 'c',
  courseTitle: 'Course',
  topicId: 't',
  topicTitle: 'Topic',
  ordinal: 3,
  roomKey: itemId,
});

describe('splitTags', () => {
  it('splits shared and one-sided tags case-insensitively, without duplicates', () => {
    expect(splitTags(['array', 'Two-Pointers', 'array'], ['two-pointers', 'hash-map'])).toEqual({
      shared: ['Two pointers'],
      onlyLeft: ['Array'],
      onlyRight: ['Hash MAP'],
    });
  });
});

describe('difficultyStep', () => {
  it('names the step between two difficulties', () => {
    expect(difficultyStep('Easy', 'Easy')).toBe('Same difficulty');
    expect(difficultyStep('Easy', 'Medium')).toBe('One step harder');
    expect(difficultyStep('Hard', 'Easy')).toBe('Two steps easier');
    expect(difficultyStep(undefined, 'Hard')).toBeNull();
  });
});

describe('doorForItem', () => {
  it('prefers the house door', () => {
    const house = door('a');
    expect(doorForItem({ breadcrumb: () => ({}) }, () => house, 'a')).toBe(house);
  });

  it('builds a door from the catalog breadcrumb when the problem has no room', () => {
    const built = doorForItem(
      {
        breadcrumb: () => ({
          course: { id: 'algo', title: 'Algorithms' } as never,
          topic: { id: 'arr', title: 'Arrays' } as never,
          item: { id: 'b', pluginId: 'b-plugin', title: 'Bee', difficulty: 'Hard' } as never,
        }),
      },
      () => undefined,
      'b',
    );
    expect(built).toMatchObject({
      itemId: 'b',
      pluginId: 'b-plugin',
      title: 'Bee',
      courseTitle: 'Algorithms',
      topicTitle: 'Arrays',
      ordinal: 0,
    });
  });
});

describe('roomAvailability', () => {
  it('tells an open room from a withheld one and from no room at all', () => {
    const house = (id: string) => (id === 'none' ? undefined : door(id));
    const entitled = (id: string) => (id === 'open' ? door(id) : undefined);
    expect(roomAvailability('open', entitled, house)).toBe('open');
    expect(roomAvailability('locked', entitled, house)).toBe('locked');
    expect(roomAvailability('none', entitled, house)).toBe('none');
  });
});

describe('fillByTags', () => {
  const problem = (id: string, tags: string[], difficulty = 'Easy'): Item =>
    ({ id, pluginId: id, kind: 'problem', title: id, tags, difficulty }) as Item;

  it('does not call sorting-only problems the same interval pattern', () => {
    const source = problem('merge-intervals-core', ['intervals', 'sorting', 'greedy']);
    const out = fillByTags(
      [
        source,
        problem('group-anagrams', ['sorting']),
        problem('count-intervals', ['intervals', 'sorting']),
      ],
      source,
      [],
      8,
    );
    expect(out).toEqual([]);
  });

  it('does not call BFS problems the same pattern as DP coin change', () => {
    const source = problem('imp-59-coin-change', ['dynamic-programming', 'breadth-first-search']);
    const out = fillByTags(
      [source, problem('bfs-shortest-reach', ['graph', 'breadth-first-search'])],
      source,
      [],
      8,
    );
    expect(out).toEqual([]);
  });

  it('groups two-pointer array problems as a technique without claiming the same pattern', () => {
    const source = problem('prep-arrays-reverse-array', ['array', 'two-pointers']);
    const out = fillByTags(
      [source, problem('prep-arrays-find-intersection-of-two-sorted', ['array', 'two-pointers'])],
      source,
      [],
      8,
    );
    expect(out.map((neighbour) => [neighbour.itemId, neighbour.relation])).toEqual([
      ['prep-arrays-find-intersection-of-two-sorted', 'technique'],
    ]);
  });

  it('requires more than a shared broad method tag', () => {
    const source = problem('src', ['two-pointers', 'array']);
    expect(
      fillByTags([problem('other-domain', ['two-pointers', 'linked-list'])], source, [], 8),
    ).toEqual([]);
  });

  it('does not call region sizing the same pattern as grid path backtracking', () => {
    const source = problem('prep-matrices-max-region', ['grid', 'dfs']);
    const out = fillByTags(
      [source, problem('prep-matrices-word-search-on-board', ['grid', 'dfs'])],
      source,
      [],
      8,
    );
    expect(out).toEqual([]);
  });

  it('does not call shared graph and grid topics the same technique', () => {
    const source = problem('dijkstra-grid', ['graph', 'grid', 'dijkstra', 'heap']);
    expect(fillByTags([problem('bfs-grid', ['graph', 'grid', 'bfs'])], source, [], 8)).toEqual([]);
  });

  it('tops a short list up with specific pattern kin, skipping broad and known tags', () => {
    const source = problem('src', ['dijkstra', 'graph', 'grid']);
    const items = [
      source,
      problem('known', ['dijkstra']),
      problem('one-plain-tag', ['graph']),
      problem('two-plain-tags', ['graph', 'grid']),
      problem('pattern-hard', ['dijkstra'], 'Hard'),
      problem('pattern-easy', ['dijkstra'], 'Easy'),
      { ...problem('reading', ['dijkstra']), kind: 'reading' } as Item,
    ];
    const existing = [
      { itemId: 'known', title: 'known', relation: 'echo', relationLabel: 'x' } as const,
    ];
    const out = fillByTags(items, source, existing, 4);
    expect(out.map((n) => [n.itemId, n.relation])).toEqual([
      ['known', 'echo'],
      ['pattern-easy', 'pattern'],
      ['pattern-hard', 'pattern'],
    ]);
  });

  it('skips fills whose relation the caller did not allow', () => {
    const source = problem('src', ['dijkstra', 'graph', 'grid']);
    const items = [
      source,
      problem('pattern-easy', ['dijkstra'], 'Easy'),
      problem('two-plain-tags', ['graph', 'grid']),
    ];
    const out = fillByTags(items, source, [], 4, ['technique']);
    expect(out).toEqual([]);
  });

  it('leaves a full list alone', () => {
    const full = [{ itemId: 'a', title: 'a', relation: 'pattern', relationLabel: 'x' } as const];
    expect(
      fillByTags([problem('b', ['two-pointers'])], problem('s', ['two-pointers']), full, 1),
    ).toEqual(full);
  });

  it('answers hasTagMatch consistently with fillByTags(..., 1)', () => {
    const specific = problem('src', ['graph', 'dijkstra']);
    const catalog = [
      specific,
      problem('plain', ['graph']),
      problem('match', ['dijkstra', 'graph']),
    ];
    expect(hasTagMatch(catalog, specific)).toBe(true);
    expect(hasTagMatch([specific, problem('plain', ['graph'])], specific)).toBe(false);
    expect(hasTagMatch(catalog, problem('empty', []))).toBe(false);
  });
});

describe('kinTags', () => {
  it('combines plugin tags with catalog skills without course and topic ids', () => {
    expect(
      kinTags({
        tags: [],
        skillIds: ['arrays', 'array', 'two-pointers'],
        courseId: 'arrays',
        topicId: 'search',
      }),
    ).toEqual(['array', 'two-pointers']);
    expect(
      kinTags({
        tags: ['array'],
        skillIds: ['arrays', 'array', 'two-pointers'],
        courseId: 'arrays',
        topicId: 'search',
      }),
    ).toEqual(['array', 'two-pointers']);
  });
});

describe('relationCounts', () => {
  it('counts relations in list order', () => {
    expect(
      relationCounts([{ relation: 'pattern' }, { relation: 'echo' }, { relation: 'pattern' }]),
    ).toEqual([
      ['pattern', 2],
      ['echo', 1],
    ]);
  });
});

describe('sameComplexity', () => {
  it('ignores case and spacing, and needs both sides', () => {
    expect(sameComplexity('O(N log N)', 'o(n log n)')).toBe(true);
    expect(sameComplexity('O(n)', 'O(n^2)')).toBe(false);
    expect(sameComplexity(undefined, 'O(n)')).toBe(false);
  });
});

describe('recipeSteps', () => {
  it('splits an arrow chain and keeps prose whole', () => {
    expect(recipeSteps('sort → two pointers -> collect')).toEqual([
      'sort',
      'two pointers',
      'collect',
    ]);
    expect(recipeSteps('Walk both ends inward.')).toEqual(['Walk both ends inward.']);
    expect(recipeSteps('  ')).toEqual([]);
  });
});
