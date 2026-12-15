import { describe, expect, it } from 'vitest';
import { problemMemoryCardFor } from './problemMemoryCards';
import { CARDS_DATABASE } from './memoryCards/database';
import { CARDS_DESIGN } from './memoryCards/design';
import { CARDS_GRAPHS_SEARCH } from './memoryCards/graphs-search';
import { CARDS_HASH_MAPS } from './memoryCards/hash-maps';
import { CARDS_HEAPS_MATRICES } from './memoryCards/heaps-matrices';
import { CARDS_INTERVALS } from './memoryCards/intervals';
import { CARDS_LINKED_LISTS } from './memoryCards/linked-lists';
import { CARDS_MATH } from './memoryCards/math';
import { CARDS_PATTERNS } from './memoryCards/patterns';
import { CARDS_PREFIX_SUMS } from './memoryCards/prefix-sums';
import { CARDS_SORTING } from './memoryCards/sorting';
import { CARDS_STACKS_QUEUES } from './memoryCards/stacks-queues';
import { CARDS_STREAMS } from './memoryCards/streams';
import { CARDS_STRINGS } from './memoryCards/strings';
import { CARDS_TREES } from './memoryCards/trees';
import { CARDS_TRIES } from './memoryCards/tries';
import {
  loadProblemMemoryCard,
  PROBLEM_MEMORY_CARD_IDS,
  PROBLEM_MEMORY_CARD_PLUGIN_ALIASES,
} from './problemMemoryCardLoader';

const FAMILIES = {
  database: CARDS_DATABASE,
  design: CARDS_DESIGN,
  'graphs-search': CARDS_GRAPHS_SEARCH,
  'hash-maps': CARDS_HASH_MAPS,
  'heaps-matrices': CARDS_HEAPS_MATRICES,
  intervals: CARDS_INTERVALS,
  'linked-lists': CARDS_LINKED_LISTS,
  math: CARDS_MATH,
  patterns: CARDS_PATTERNS,
  'prefix-sums': CARDS_PREFIX_SUMS,
  sorting: CARDS_SORTING,
  'stacks-queues': CARDS_STACKS_QUEUES,
  streams: CARDS_STREAMS,
  strings: CARDS_STRINGS,
  trees: CARDS_TREES,
  tries: CARDS_TRIES,
};

describe('loadProblemMemoryCard', () => {
  it('indexes exactly the ids each family file holds', () => {
    expect(Object.keys(PROBLEM_MEMORY_CARD_IDS).sort()).toEqual(Object.keys(FAMILIES).sort());
    for (const [family, cards] of Object.entries(FAMILIES)) {
      expect([...PROBLEM_MEMORY_CARD_IDS[family as keyof typeof FAMILIES]].sort(), family).toEqual(
        Object.keys(cards).sort(),
      );
    }
  });

  it('resolves every card and plugin alias exactly as the merged table does', async () => {
    const ids = [
      ...Object.values(PROBLEM_MEMORY_CARD_IDS).flat(),
      ...Object.keys(PROBLEM_MEMORY_CARD_PLUGIN_ALIASES),
    ];
    for (const id of ids) {
      const expected = problemMemoryCardFor(id);
      expect(expected, id).toBeDefined();
      await expect(loadProblemMemoryCard(id), id).resolves.toBe(expected);
    }
  });

  it('takes the first id with a card and ignores unknown or prototype keys', async () => {
    await expect(loadProblemMemoryCard(undefined, 'no-such-card', 'imp-26-subsets')).resolves.toBe(
      problemMemoryCardFor('subsets'),
    );
    await expect(loadProblemMemoryCard('__proto__', 'constructor')).resolves.toBeUndefined();
  });
});
