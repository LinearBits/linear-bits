import type { ProblemPlugin } from '@linear-anim/runtime';
import type { CourseDef, ItemDef, TopicDef } from '../content/types';
import { makePrepPlugin, type PrepProblem } from './prepFactory';
import { PREP_DATA } from './prepManifest';

/** Scene plugins without the 271-simulator glob; load sims via `loadPrepAnimation`. */
export const prepPlugins: ProblemPlugin<any, any>[] = PREP_DATA.map((problem) =>
  makePrepPlugin(problem),
);

/** Curated sidebar order for the prep library (fundamentals → structures → advanced). */
const TOPIC_ORDER = [
  'arrays',
  'strings',
  'hash-maps',
  'linked-lists',
  'stacks-queues',
  'trees',
  'tries',
  'matrices',
  'intervals',
  'prefix-sum',
  'sliding-window',
  'sorting',
  'math',
  'design',
  'streams-io',
  'database',
];

const PREP_TOPIC_SUMMARIES: Record<string, string> = {
  arrays:
    'Practice indexed-sequence techniques such as two pointers, in-place transforms, prefix state, and windows that replace repeated scans with deliberate linear passes.',
  strings:
    'Practice character counting, parsing, palindrome checks, substring windows, and construction techniques while preserving the exact meaning of each character position.',
  'hash-maps':
    'Practice turning repeated searches into direct lookup with frequency maps, complement tables, grouping keys, and carefully chosen stored state.',
  'linked-lists':
    'Practice safe pointer rewiring with sentinels, fast and slow runners, reversal, merging, and cycle reasoning without losing the unprocessed suffix.',
  'stacks-queues':
    'Practice LIFO and FIFO invariants for nested syntax, monotonic candidates, breadth-first work, and deferred operations that must be resolved in order.',
  trees:
    'Practice recursive subtree contracts, traversal orders, binary-search-tree invariants, path aggregation, and level-by-level reasoning over branching structures.',
  tries:
    'Practice representing shared prefixes as paths, distinguishing complete words from prefixes, and using trie traversal for dictionary and search tasks.',
  matrices:
    'Practice coordinate-safe grid traversal, row and column invariants, boundary handling, flood fill, and dynamic state across two-dimensional inputs.',
  intervals:
    'Practice sorting by endpoints, detecting overlap, merging ranges, scheduling compatible work, and preserving boundary semantics for open and closed intervals.',
  'prefix-sum':
    'Practice converting range questions into differences of cumulative state, with hash-assisted prefix lookups and careful treatment of the empty prefix.',
  'sliding-window':
    'Practice expanding and contracting a contiguous range while maintaining the smallest sufficient state to test validity and update the answer in linear time.',
  sorting:
    'Practice comparison invariants, partitioning, merging, heap order, custom tie-breakers, and sort-then-scan reductions that expose useful structure.',
  math: 'Practice number representation, modular arithmetic, combinatorics, geometry, and numerical invariants while accounting for overflow and boundary cases.',
  design:
    'Practice composing arrays, maps, linked structures, heaps, and counters so every public operation preserves state and meets its required complexity.',
  'streams-io':
    'Practice incremental parsing, buffering, batching, iterator state, and partial reads so unbounded input can be processed without loading it all at once.',
  database:
    'Practice joins, grouping, ranking, filtering, and window functions while preserving row-level meaning and handling ties and missing relationships explicitly.',
};

/** A standalone `prep-*` library course per prep topic (appended after curated courses). */
export const prepCourses: CourseDef[] = (() => {
  const byTopic = new Map<string, PrepProblem[]>();
  for (const p of PREP_DATA) {
    const arr = byTopic.get(p.topic) ?? [];
    arr.push(p);
    byTopic.set(p.topic, arr);
  }
  const rank = (t: string) => {
    const i = TOPIC_ORDER.indexOf(t);
    return i === -1 ? TOPIC_ORDER.length : i;
  };
  return [...byTopic.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([topic, problems]) => {
      const courseId = `prep-${topic}`;
      const topicSummary = PREP_TOPIC_SUMMARIES[topic];
      if (!topicSummary) throw new Error(`Missing prep topic summary for "${topic}"`);
      const items: ItemDef[] = problems
        .slice()
        .sort((a, b) => a.title.localeCompare(b.title))
        .map((p) => ({ id: p.id, kind: 'problem', pluginId: p.id, status: 'todo' }));
      const onlyTopic: TopicDef = {
        id: `${courseId}-all`,
        title: problems[0]!.topicTitle,
        summary: topicSummary,
        items,
      };
      return {
        id: courseId,
        title: problems[0]!.course,
        summary: `${problems.length} ${problems[0]!.topicTitle} problems from your prep study collection.`,
        icon: problems[0]!.courseIcon,
        topics: [onlyTopic],
      };
    });
})();
