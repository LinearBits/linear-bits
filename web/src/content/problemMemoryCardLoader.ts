import algorithmsIndex from '@linearbits/course-algorithms/memory-card-index';
import dataStructuresIndex from '@linearbits/course-data-structures/memory-card-index';
import designIndex from '@linearbits/course-design/memory-card-index';
/**
 * Lazy access to the reviewed memory cards, one family file at a time.
 *
 * `problemMemoryCards.ts` merges all sixteen family files (~160 KB gzip) for the
 * hub pages that render whole families. A single problem needs one card, so this
 * module keeps only the id → family index and imports the family that holds it.
 * `problemMemoryCardLoader.test.ts` fails when the index and the family files
 * disagree, so a new card must be listed here too.
 */
import type { ProblemMemoryCard } from './memoryCards/types';
import { hasOwn } from '@/lib/runtime/hasOwn';

type CardTable = Readonly<Record<string, ProblemMemoryCard>>;

const FAMILY_LOADERS = {
  strings: () => import('./memoryCards/strings').then((module) => module.CARDS_STRINGS),
  'hash-maps': () => import('./memoryCards/hash-maps').then((module) => module.CARDS_HASH_MAPS),
  'linked-lists': () =>
    import('./memoryCards/linked-lists').then((module) => module.CARDS_LINKED_LISTS),
  'stacks-queues': () =>
    import('./memoryCards/stacks-queues').then((module) => module.CARDS_STACKS_QUEUES),
  trees: () => import('./memoryCards/trees').then((module) => module.CARDS_TREES),
  tries: () => import('./memoryCards/tries').then((module) => module.CARDS_TRIES),
  'heaps-matrices': () =>
    import('./memoryCards/heaps-matrices').then((module) => module.CARDS_HEAPS_MATRICES),
  database: () => import('./memoryCards/database').then((module) => module.CARDS_DATABASE),
  'graphs-search': () =>
    import('./memoryCards/graphs-search').then((module) => module.CARDS_GRAPHS_SEARCH),
  patterns: () => import('./memoryCards/patterns').then((module) => module.CARDS_PATTERNS),
  sorting: () => import('./memoryCards/sorting').then((module) => module.CARDS_SORTING),
  intervals: () => import('./memoryCards/intervals').then((module) => module.CARDS_INTERVALS),
  'prefix-sums': () =>
    import('./memoryCards/prefix-sums').then((module) => module.CARDS_PREFIX_SUMS),
  math: () => import('./memoryCards/math').then((module) => module.CARDS_MATH),
  streams: () => import('./memoryCards/streams').then((module) => module.CARDS_STREAMS),
  design: () => import('./memoryCards/design').then((module) => module.CARDS_DESIGN),
} as const satisfies Readonly<Record<string, () => Promise<CardTable>>>;

export type ProblemMemoryCardFamily = keyof typeof FAMILY_LOADERS;

/** Card ids per family file. */
export const PROBLEM_MEMORY_CARD_IDS: Readonly<Record<ProblemMemoryCardFamily, readonly string[]>> =
  {
    ...dataStructuresIndex,
    ...algorithmsIndex,
    ...designIndex,
  };

/** Plugin ids that resolve to a card filed under its catalog item id. */
export const PROBLEM_MEMORY_CARD_PLUGIN_ALIASES: Readonly<Record<string, string>> = {
  'prep-strings-is-palindrome': 'valid-palindrome-core',
  'prep-hash-maps-get-all-element-counts': 'frequency-counts-core',
  'prep-stacks-queues-validate-parentheses': 'validate-parentheses-core',
  'prep-tries-implement-trie-methods': 'trie-methods-core',
  'prep-matrices-search-in-sorted-matrix': 'sorted-matrix-search-core',
  'prep-database-department-top-three-salaries': 'department-salaries-core',
  'imp-26-subsets': 'subsets',
  'imp-7-is-graph-bipartite': 'is-bipartite',
  'imp-24-number-of-islands': 'number-of-islands',
  'imp-0-08-topological-sort-with-dfs': 'topological-sort',
  'imp-20-course-schedule': 'course-schedule',
  'imp-6-find-shortest-path-with-dijkstra-s': 'dijkstra',
  'prep-sliding-window-minimum-window-substring': 'minimum-window-substring-core',
  'prep-sorting-3sum': 'three-sum-core',
  'prep-intervals-merge-intervals': 'merge-intervals-core',
  'prep-prefix-sum-subarray-sum-equals-k': 'subarray-sum-k-core',
  'prep-math-powx-n': 'powx-n-core',
  'prep-streams-io-file-line-iterator': 'file-line-iterator-core',
  'prep-design-lru-cache': 'lru-cache-core',
};

let familyById: ReadonlyMap<string, ProblemMemoryCardFamily> | null = null;

function familyFor(id: string): ProblemMemoryCardFamily | undefined {
  if (!familyById) {
    const index = new Map<string, ProblemMemoryCardFamily>();
    for (const [family, ids] of Object.entries(PROBLEM_MEMORY_CARD_IDS)) {
      for (const cardId of ids) index.set(cardId, family as ProblemMemoryCardFamily);
    }
    familyById = index;
  }
  return familyById.get(id);
}

const familyLoads = new Map<ProblemMemoryCardFamily, Promise<CardTable>>();

function loadFamily(family: ProblemMemoryCardFamily): Promise<CardTable> {
  let pending = familyLoads.get(family);
  if (!pending) {
    pending = FAMILY_LOADERS[family]();
    familyLoads.set(family, pending);
    // A failed chunk load stays retryable.
    pending.catch(() => {
      if (familyLoads.get(family) === pending) familyLoads.delete(family);
    });
  }
  return pending;
}

/**
 * The reviewed card for the first id that has one, accepting catalog item ids
 * or plugin ids — the async twin of `problemMemoryCardFor`.
 */
export async function loadProblemMemoryCard(
  ...ids: readonly (string | undefined)[]
): Promise<ProblemMemoryCard | undefined> {
  for (const id of ids) {
    if (!id) continue;
    const alias = hasOwn(PROBLEM_MEMORY_CARD_PLUGIN_ALIASES, id)
      ? PROBLEM_MEMORY_CARD_PLUGIN_ALIASES[id]
      : undefined;
    for (const key of alias ? [id, alias] : [id]) {
      const family = familyFor(key);
      if (!family) continue;
      const table = await loadFamily(family);
      if (hasOwn(table, key)) return table[key];
    }
  }
  return undefined;
}
