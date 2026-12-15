import { describe, expect, it } from 'vitest';
import { allPatternLessons } from '@/content/patternLessons';
import { DOJO_GAMES } from './dojoRegistry';
import {
  dojoGameIdForPattern,
  dojoGameIdForPatternRefs,
  listPatternDojoLinks,
  PATTERN_TO_DOJO,
} from './patternDojoMap';

describe('patternDojoMap', () => {
  it('maps exact pattern ids to live dojos', () => {
    expect(dojoGameIdForPattern('binary-search')).toBe('binary-search');
    expect(dojoGameIdForPattern('two-pointers')).toBe('two-pointers');
    expect(dojoGameIdForPattern('sliding-window')).toBe('sliding-window');
    expect(dojoGameIdForPattern('union-find')).toBe('union-find');
    expect(dojoGameIdForPattern('dijkstra')).toBe('dijkstra');
    expect(dojoGameIdForPattern('heap')).toBe('heap');
  });

  it('bridges mismatched pattern lesson ids', () => {
    expect(dojoGameIdForPattern('backtracking')).toBe('backtrack');
    expect(dojoGameIdForPattern('topological-sort')).toBe('toposort');
    expect(dojoGameIdForPattern('dp')).toBe('dp-coins');
    expect(dojoGameIdForPattern('greedy')).toBe('greedy-intervals');
    expect(dojoGameIdForPattern('bfs')).toBe('bfs-flood');
    expect(dojoGameIdForPattern('stack')).toBe('mono-stack');
    expect(dojoGameIdForPattern('intervals')).toBe('greedy-intervals');
    expect(dojoGameIdForPattern('sorting')).toBe('merge-sort');
    expect(dojoGameIdForPattern('tree')).toBe('tree-walk');
    expect(dojoGameIdForPattern('string')).toBe('string-scan');
    expect(dojoGameIdForPattern('math')).toBe('digit-math');
    expect(dojoGameIdForPattern('bit-manipulation')).toBe('bitwise');
    expect(dojoGameIdForPattern('matrix')).toBe('matrix-walk');
    expect(dojoGameIdForPattern('simulation')).toBe('matrix-walk');
    expect(dojoGameIdForPattern('design')).toBe('design-desk');
    expect(dojoGameIdForPattern('prefix-sum')).toBe('prefix-sum');
    expect(dojoGameIdForPattern('voting')).toBe('voting');
    expect(dojoGameIdForPattern('trie')).toBe('trie');
    expect(dojoGameIdForPattern('hash-map')).toBe('hash-map');
    expect(dojoGameIdForPattern('linked-list')).toBe('linked-list');
  });

  it('resolves algorithm-patterns course lesson ids (pattern-* prefix)', () => {
    expect(dojoGameIdForPattern('pattern-two-pointers')).toBe('two-pointers');
    expect(dojoGameIdForPattern('pattern-sliding-window')).toBe('sliding-window');
    expect(dojoGameIdForPattern('pattern-binary-search')).toBe('binary-search');
    expect(dojoGameIdForPattern('pattern-bfs')).toBe('bfs-flood');
    expect(dojoGameIdForPattern('pattern-backtracking')).toBe('backtrack');
    expect(dojoGameIdForPattern('pattern-dp')).toBe('dp-coins');
    expect(dojoGameIdForPattern('pattern-greedy')).toBe('greedy-intervals');
    expect(dojoGameIdForPattern('pattern-union-find')).toBe('union-find');
    expect(dojoGameIdForPattern('pattern-dijkstra')).toBe('dijkstra');
    expect(dojoGameIdForPattern('pattern-topological-sort')).toBe('toposort');
    expect(dojoGameIdForPattern('pattern-heap-top-k')).toBe('heap');
    expect(dojoGameIdForPattern('pattern-monotonic-stack')).toBe('mono-stack');
    expect(dojoGameIdForPattern('pattern-intervals')).toBe('greedy-intervals');
  });

  it('returns undefined for unmapped patterns', () => {
    expect(dojoGameIdForPattern('vim')).toBeUndefined();
    // Range Sentinel is live now, so the segment-tree topic resolves.
    expect(dojoGameIdForPattern('segment-tree')).toBe('segment-tree');
    expect(dojoGameIdForPattern('sql')).toBeUndefined();
    expect(dojoGameIdForPattern('dfs')).toBeUndefined();
    expect(dojoGameIdForPattern('mst')).toBeUndefined();
    expect(dojoGameIdForPattern('cycle-detection')).toBe('orbit-chase');
    expect(dojoGameIdForPattern('kadane')).toBe('pulse-wave');
    expect(dojoGameIdForPattern('fenwick')).toBe('fenwick-loom');
    expect(dojoGameIdForPattern('rabin-karp')).toBe('hash-needle');
    expect(dojoGameIdForPattern('a-star')).toBe('star-scout');
    expect(dojoGameIdForPattern('2-coloring')).toBeUndefined();
    expect(dojoGameIdForPattern('')).toBeUndefined();
    expect(dojoGameIdForPattern(undefined)).toBeUndefined();
  });

  it('picks the first mapped ref for a problem', () => {
    expect(
      dojoGameIdForPatternRefs([{ id: 'sorting' }, { id: 'two-pointers' }, { id: 'dp' }]),
    ).toBe('merge-sort');
    expect(dojoGameIdForPatternRefs([{ id: 'array' }, { id: 'two-pointers' }, { id: 'dp' }])).toBe(
      'two-pointers',
    );
    expect(dojoGameIdForPatternRefs(['array', 'recursion'])).toBeUndefined();
    expect(dojoGameIdForPatternRefs(['array', 'hash-map'])).toBe('hash-map');
    expect(dojoGameIdForPatternRefs(['backtracking'])).toBe('backtrack');
  });

  it('only resolves catalog games', () => {
    const catalog = new Set(DOJO_GAMES.map((g) => g.id));
    for (const id of Object.keys(PATTERN_TO_DOJO)) {
      const gameId = dojoGameIdForPattern(id);
      expect(gameId).toBeTruthy();
      expect(catalog.has(gameId!)).toBe(true);
    }
  });

  it('lists lesson-backed and topic-only dojo links', () => {
    const links = listPatternDojoLinks();
    const lessonIds = new Set(allPatternLessons().map((l) => l.id));
    const withLesson = links.filter((l) => l.hasLesson);
    const topicOnly = links.filter((l) => !l.hasLesson);

    expect(withLesson.map((l) => l.patternId).sort()).toEqual(
      [
        'backtracking',
        'bfs',
        'binary-search',
        'cycle-detection',
        'dijkstra',
        'dp',
        'greedy',
        'sliding-window',
        'sorting',
        'topological-sort',
        'two-pointers',
        'union-find',
      ].sort(),
    );
    expect(topicOnly.map((l) => l.patternId).sort()).toEqual(
      [
        'a-star',
        'astar',
        'binary-indexed-tree',
        'binary-search-answer',
        'bit-manipulation',
        'bitmask',
        'bridges',
        'deque',
        'design',
        'fenwick',
        'fenwick-loom',
        'floyd-cycle',
        'grid-dp',
        'hash-map',
        'hash-needle',
        'heap',
        'heap-top-k',
        'interval-dp',
        'intervals',
        'kadane',
        'linked-list',
        'math',
        'matrix',
        'max-subarray',
        'meet-in-the-middle',
        'monotonic-stack',
        'orbit-chase',
        'prefix-sum',
        'pulse-wave',
        'quickselect',
        'rabin-karp',
        'rolling-hash',
        'segment-tree',
        'simulation',
        'stack',
        'star-scout',
        'state-machine',
        'string',
        'sweep-line',
        'tree',
        'trie',
        'voting',
      ].sort(),
    );

    for (const link of withLesson) {
      expect(lessonIds.has(link.patternId)).toBe(true);
      expect(link.lessonTitle).toBeTruthy();
    }
  });
});
