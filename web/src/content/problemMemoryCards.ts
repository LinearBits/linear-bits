/**
 * Hand-reviewed memory-card text for problems whose card would otherwise be
 * assembled from family templates (the data-structure and algorithm hubs).
 *
 * Every entry was checked against the problem's reference solution: the
 * recognition cue states the task, the pitfall names a mistake that really
 * produces a wrong answer or a complexity blow-up, and the complexity is the
 * primary solution's. Keys are catalog item ids; `problemMemoryCardFor` also
 * accepts a plugin id so either handle resolves the same card.
 *
 * This merges every family for the hubs that render whole families; one
 * problem's card loads through `loadProblemMemoryCard` instead.
 */
import { hasOwn } from '@/lib/runtime/hasOwn';
import type { ProblemMemoryCard } from './memoryCards/types';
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
import { PROBLEM_MEMORY_CARD_PLUGIN_ALIASES as PLUGIN_ALIASES } from './problemMemoryCardLoader';

const PROBLEM_MEMORY_CARDS: Readonly<Record<string, ProblemMemoryCard>> = {
  ...CARDS_STRINGS,
  ...CARDS_HASH_MAPS,
  ...CARDS_LINKED_LISTS,
  ...CARDS_STACKS_QUEUES,
  ...CARDS_TREES,
  ...CARDS_TRIES,
  ...CARDS_HEAPS_MATRICES,
  ...CARDS_DATABASE,
  ...CARDS_GRAPHS_SEARCH,
  ...CARDS_PATTERNS,
  ...CARDS_SORTING,
  ...CARDS_INTERVALS,
  ...CARDS_PREFIX_SUMS,
  ...CARDS_MATH,
  ...CARDS_STREAMS,
  ...CARDS_DESIGN,
};

export function problemMemoryCardFor(
  ...ids: readonly (string | undefined)[]
): ProblemMemoryCard | undefined {
  for (const id of ids) {
    if (!id) continue;
    const alias = hasOwn(PLUGIN_ALIASES, id) ? PLUGIN_ALIASES[id] : undefined;
    const key = hasOwn(PROBLEM_MEMORY_CARDS, id) ? id : alias;
    const card = key && hasOwn(PROBLEM_MEMORY_CARDS, key) ? PROBLEM_MEMORY_CARDS[key] : undefined;
    if (card) return card;
  }
  return undefined;
}

export type { ProblemMemoryCard } from './memoryCards/types';
