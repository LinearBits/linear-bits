import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import { ANOMALY_SCENE_ENTRIES } from './volumes/sceneBookAnomaly';
import { DP_SCENE_ENTRIES } from './volumes/sceneBookDp';
import { FORGE_SCENE_ENTRIES } from './volumes/sceneBookForge';
import { GRAPH_SCENE_ENTRIES } from './volumes/sceneBookGraphs';
import { HASH_MAP_SCENE_ENTRIES } from './volumes/sceneBookHashMaps';
import { HEAP_SCENE_ENTRIES } from './volumes/sceneBookHeaps';
import { LINKED_LIST_SCENE_ENTRIES } from './volumes/sceneBookLinkedLists';
import { MATRIX_SCENE_ENTRIES } from './volumes/sceneBookMatrices';
import { STACK_QUEUE_SCENE_ENTRIES } from './volumes/sceneBookStacksQueues';
import { STRING_SCENE_ENTRIES } from './volumes/sceneBookStrings';
import { TREE_SCENE_ENTRIES } from './volumes/sceneBookTrees';
import { TRIE_SCENE_ENTRIES } from './volumes/sceneBookTries';
import { GREEDY_SCENE_ENTRIES } from './volumes/sceneBookGreedy';
import { IN_PLACE_SCENE_ENTRIES } from './volumes/sceneBookInPlace';
import { LOOKUP_GATE_SCENE_ENTRIES } from './volumes/sceneBookLookupGate';
import { SORTING_SCENE_ENTRIES } from './volumes/sceneBookSorting';
import { WATERWORKS_SCENE_ENTRIES } from './volumes/sceneBookWaterworks';
import { WINDOW_SCENE_ENTRIES } from './volumes/sceneBookWindows';
import { SORT_APPLY_SCENE_ENTRIES } from './volumes/sceneBookSortApply';
import { HASH_MAP_KEY_SCENE_ENTRIES } from './volumes/sceneBookHashMapKeys';
import { QUEUE_AVERAGE_SCENE_ENTRIES } from './volumes/sceneBookQueueAverage';
import { GRAPH_SEARCH_SCENE_ENTRIES } from './volumes/sceneBookGraphSearch';
import { GRAPH_SETS_SCENE_ENTRIES } from './volumes/sceneBookGraphSets';
import { GRAPH_GRID_SCENE_ENTRIES } from './volumes/sceneBookGraphGrid';
import { DP_REF_TABLE_SCENE_ENTRIES } from './volumes/sceneBookDpRefTable';
import { DP_REF_STATE_SCENE_ENTRIES } from './volumes/sceneBookDpRefState';
import { BINARY_SEARCH_CORE_SCENE_ENTRIES } from './volumes/sceneBookBinarySearchCore';
import { BINARY_SEARCH_APPLY_SCENE_ENTRIES } from './volumes/sceneBookBinarySearchApply';
import { BACKTRACK_CHOOSE_SCENE_ENTRIES } from './volumes/sceneBookBacktrackChoose';
import { BACKTRACK_SHAPE_SCENE_ENTRIES } from './volumes/sceneBookBacktrackShape';
import { INTERVAL_SCENE_ENTRIES } from './volumes/sceneBookIntervals';
import { PREFIX_SUM_SCENE_ENTRIES } from './volumes/sceneBookPrefixSum';
import { MATH_BITS_SCENE_ENTRIES } from './volumes/sceneBookMathBits';
import { MATH_DIGITS_SCENE_ENTRIES } from './volumes/sceneBookMathDigits';
import { MATH_BASES_SCENE_ENTRIES } from './volumes/sceneBookMathBases';
import { MATH_POWER_SCENE_ENTRIES } from './volumes/sceneBookMathPower';
import { DESIGN_STORE_SCENE_ENTRIES } from './volumes/sceneBookDesignStore';
import { DESIGN_STREAM_SCENE_ENTRIES } from './volumes/sceneBookDesignStream';
import { DESIGN_SYSTEM_SCENE_ENTRIES } from './volumes/sceneBookDesignSystem';
import { STREAM_SCENE_ENTRIES } from './volumes/sceneBookStreams';
import { DATABASE_SCENE_ENTRIES } from './volumes/sceneBookDatabase';
import { SCENE_BOOK_TOPIC_META } from './sceneBookTopicMeta';
import type { SceneBookEntry, SceneBookTopic, SceneTopicId } from './sceneBookTypes';

export type { SceneBookEntry, SceneBookTopic } from './sceneBookTypes';

/**
 * Canonical Scene Book order for arrays: the memory-palace order of the topic.
 * This stays exactly the array memory palace — the sort-application spreads ride
 * at the end of the volume without joining the palace it mirrors.
 */
export const SCENE_BOOK_ENTRIES: readonly SceneBookEntry[] = [
  ...LOOKUP_GATE_SCENE_ENTRIES,
  ...IN_PLACE_SCENE_ENTRIES,
  ...WINDOW_SCENE_ENTRIES,
  ...GREEDY_SCENE_ENTRIES,
  ...FORGE_SCENE_ENTRIES,
  ...WATERWORKS_SCENE_ENTRIES,
  ...ANOMALY_SCENE_ENTRIES,
  ...SORTING_SCENE_ENTRIES,
];

/**
 * The book has one volume per topic. Each volume paginates on its own, so the
 * array volume never grows a Dijkstra spread halfway through the sorting family.
 * Keyed by topic id so a new `SceneTopicId` fails to compile until it has a
 * volume; titles, blurbs and order come from `SCENE_BOOK_TOPIC_META`.
 */
const TOPIC_ENTRIES: Record<SceneTopicId, readonly SceneBookEntry[]> = {
  // The sorting algorithms close the palace; what sorting is *for* follows them.
  arrays: [...SCENE_BOOK_ENTRIES, ...SORT_APPLY_SCENE_ENTRIES],
  dp: [...DP_SCENE_ENTRIES, ...DP_REF_TABLE_SCENE_ENTRIES, ...DP_REF_STATE_SCENE_ENTRIES],
  graphs: [
    ...GRAPH_SCENE_ENTRIES,
    ...GRAPH_SEARCH_SCENE_ENTRIES,
    ...GRAPH_SETS_SCENE_ENTRIES,
    ...GRAPH_GRID_SCENE_ENTRIES,
  ],
  strings: STRING_SCENE_ENTRIES,
  'hash-maps': [...HASH_MAP_SCENE_ENTRIES, ...HASH_MAP_KEY_SCENE_ENTRIES],
  'stacks-queues': [...STACK_QUEUE_SCENE_ENTRIES, ...QUEUE_AVERAGE_SCENE_ENTRIES],
  trees: TREE_SCENE_ENTRIES,
  tries: TRIE_SCENE_ENTRIES,
  matrices: MATRIX_SCENE_ENTRIES,
  'linked-lists': LINKED_LIST_SCENE_ENTRIES,
  heaps: HEAP_SCENE_ENTRIES,
  'binary-search': [...BINARY_SEARCH_CORE_SCENE_ENTRIES, ...BINARY_SEARCH_APPLY_SCENE_ENTRIES],
  backtracking: [...BACKTRACK_CHOOSE_SCENE_ENTRIES, ...BACKTRACK_SHAPE_SCENE_ENTRIES],
  intervals: INTERVAL_SCENE_ENTRIES,
  'prefix-sum': PREFIX_SUM_SCENE_ENTRIES,
  math: [
    ...MATH_BITS_SCENE_ENTRIES,
    ...MATH_DIGITS_SCENE_ENTRIES,
    ...MATH_BASES_SCENE_ENTRIES,
    ...MATH_POWER_SCENE_ENTRIES,
  ],
  design: [
    ...DESIGN_STORE_SCENE_ENTRIES,
    ...DESIGN_STREAM_SCENE_ENTRIES,
    ...DESIGN_SYSTEM_SCENE_ENTRIES,
  ],
  'streams-io': STREAM_SCENE_ENTRIES,
  database: DATABASE_SCENE_ENTRIES,
};

export const SCENE_BOOK_TOPICS: readonly SceneBookTopic[] = SCENE_BOOK_TOPIC_META.map((meta) => ({
  ...meta,
  entries: TOPIC_ENTRIES[meta.id],
})).filter((topic) => topic.entries.length > 0);

export const SCENE_BOOK_PROBLEM_IDS: readonly ArrayMemoryProblemId[] = SCENE_BOOK_ENTRIES.map(
  (entry) => entry.problem.id as ArrayMemoryProblemId,
);

/** Every problem the book covers, across all volumes. */
export const ALL_SCENE_BOOK_ENTRIES: readonly SceneBookEntry[] = SCENE_BOOK_TOPICS.flatMap(
  (topic) => topic.entries,
);
