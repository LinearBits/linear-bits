import { getPatternLesson, normalizePatternLessonId } from '@/content/patternLessons';
import { getDojoGame } from '@/content/dojo/dojoRegistry';
import { hasOwn } from '@/lib/runtime/hasOwn';

/**
 * Pattern / topic / course-lesson id → dojo game id.
 * Exact matches are listed for clarity; mismatches bridge lesson ids to games.
 * Course items like `pattern-two-pointers` are normalized by stripping `pattern-`.
 */
export const PATTERN_TO_DOJO: Readonly<Record<string, string>> = {
  'binary-search': 'binary-search',
  'two-pointers': 'two-pointers',
  'sliding-window': 'sliding-window',
  'union-find': 'union-find',
  dijkstra: 'dijkstra',
  heap: 'heap',
  'heap-top-k': 'heap',
  backtracking: 'backtrack',
  'topological-sort': 'toposort',
  dp: 'dp-coins',
  greedy: 'greedy-intervals',
  bfs: 'bfs-flood',
  stack: 'mono-stack',
  'monotonic-stack': 'mono-stack',
  intervals: 'greedy-intervals',
  sorting: 'merge-sort',
  trie: 'trie',
  'hash-map': 'hash-map',
  'linked-list': 'linked-list',
  tree: 'tree-walk',
  'prefix-sum': 'prefix-sum',
  'bit-manipulation': 'bitwise',
  math: 'digit-math',
  string: 'string-scan',
  matrix: 'matrix-walk',
  simulation: 'matrix-walk',
  design: 'design-desk',
  voting: 'voting',
  'grid-dp': 'grid-dp',
  'interval-dp': 'interval-dp',
  bitmask: 'bitmask',
  'segment-tree': 'segment-tree',
  bridges: 'bridges',
  'state-machine': 'state-machine',
  'binary-search-answer': 'search-answer',
  quickselect: 'quickselect',
  'sweep-line': 'sweep-line',
  deque: 'deque',
  'meet-in-the-middle': 'meet-middle',
  kadane: 'pulse-wave',
  'max-subarray': 'pulse-wave',
  'pulse-wave': 'pulse-wave',
  'floyd-cycle': 'orbit-chase',
  'cycle-detection': 'orbit-chase',
  'orbit-chase': 'orbit-chase',
  fenwick: 'fenwick-loom',
  'binary-indexed-tree': 'fenwick-loom',
  'fenwick-loom': 'fenwick-loom',
  'rabin-karp': 'hash-needle',
  'rolling-hash': 'hash-needle',
  'hash-needle': 'hash-needle',
  'a-star': 'star-scout',
  astar: 'star-scout',
  'star-scout': 'star-scout',
};

export interface PatternDojoLink {
  patternId: string;
  gameId: string;
  gameTitle: string;
  /** True when a PatternLesson exists for this pattern id. */
  hasLesson: boolean;
  lessonTitle?: string;
}

function normalizeKey(raw: string): string {
  let key = normalizePatternLessonId(raw) || raw.trim().toLowerCase();
  if (key.startsWith('pattern-')) key = key.slice('pattern-'.length);
  return key;
}

/** Resolve a pattern / card / course-lesson id to a dojo game id. */
export function dojoGameIdForPattern(patternId: string | null | undefined): string | undefined {
  if (!patternId?.trim()) return undefined;
  const key = normalizeKey(patternId);
  const mapped = hasOwn(PATTERN_TO_DOJO, key) ? PATTERN_TO_DOJO[key] : undefined;
  if (!mapped) return undefined;
  return getDojoGame(mapped) ? mapped : undefined;
}

/** First mapped pattern ref wins (problem mastheads pass refs in display order). */
export function dojoGameIdForPatternRefs(
  refs: ReadonlyArray<{ id: string } | string> | null | undefined,
): string | undefined {
  if (!refs?.length) return undefined;
  for (const ref of refs) {
    const id = typeof ref === 'string' ? ref : ref.id;
    const gameId = dojoGameIdForPattern(id);
    if (gameId) return gameId;
  }
  return undefined;
}

/** Catalog of every pattern/topic id that opens a dojo. */
export function listPatternDojoLinks(): PatternDojoLink[] {
  return Object.entries(PATTERN_TO_DOJO).flatMap(([patternId, gameId]) => {
    const game = getDojoGame(gameId);
    if (!game) return [];
    const lesson = getPatternLesson(patternId);
    return [
      {
        patternId,
        gameId,
        gameTitle: game.title,
        hasLesson: !!lesson,
        ...(lesson ? { lessonTitle: lesson.title } : {}),
      },
    ];
  });
}
