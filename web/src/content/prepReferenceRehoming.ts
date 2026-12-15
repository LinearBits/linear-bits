import type { CourseDef, ItemDef } from './types';

type PrepRehomeTarget = 'greedy' | 'sliding-window' | 'heaps' | 'tries' | 'prefix-sum';

/**
 * Prep reference problems placed in the wing of the technique their reference
 * solution teaches rather than the wing their import id names, so Greedy,
 * Sliding Window, Heaps, Tries, and Prefix Sum each hold at least five problems.
 *
 * Item ids, plugin ids, and learner records are unchanged; only the course and
 * topic placement move. Migrations 369 (Greedy, Sliding Window), 372 (Heaps,
 * Tries, Prefix Sum), and 374 (Find Repeated Substrings of Size K, Sliding
 * Window's fifth after migration 375 merged Max Sum of Subarray of Size K into
 * its Arrays primary) move the live rows to match.
 *
 * A move must not change the problem's memory-room art, and the problem must
 * keep a reviewed memory card in its new wing's hub:
 * - Heaps and Tries are data-structure hubs, so each problem moved there has a
 *   manifest entry in `dataStructureMemoryCardManifest.ts`; its reviewed card
 *   (`memoryCards/`) still supplies the text.
 * - Prefix Sum is an algorithm hub that files cards by title and tag, so each
 *   problem moved there needs a classifier match in `memoryHubRegistry.ts`.
 * - Room art resolves partly by wing at runtime: Kth Largest in Stream and Find
 *   Median in Stream would show a different painting under Heaps, so they stay
 *   in Streams & I/O, as does Maximum Split of Positive Even Integers in Math.
 * `catalogLint.test.ts` holds both rules.
 */
export const PREP_REFERENCE_REHOMES: Readonly<Record<string, PrepRehomeTarget>> = {
  'prep-arrays-jump-game': 'greedy',
  'prep-strings-longest-happy-string': 'greedy',
  'prep-strings-minimum-time-to-make-rope-colorful': 'greedy',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': 'greedy',
  'prep-arrays-max-sum-of-subarray-size-k': 'sliding-window',
  'prep-strings-find-anagram-substring-indices': 'sliding-window',
  'prep-strings-shortest-subarray-contains-all': 'sliding-window',
  'prep-stacks-queues-find-max-in-sliding-window': 'sliding-window',
  'prep-strings-find-repeated-substrings-size-k': 'sliding-window',
  'prep-design-find-median-from-data-stream': 'heaps',
  'prep-design-meeting-rooms-iii': 'heaps',
  'prep-design-sequentially-ordinal-rank-tracker': 'heaps',
  'prep-design-stock-price-fluctuation': 'heaps',
  'prep-strings-sum-of-prefix-scores-of-strings': 'tries',
  'prep-design-dictionary-and-spell': 'tries',
  'prep-trees-path-sum-to-k': 'prefix-sum',
  'prep-design-random-pick-with-weight': 'prefix-sum',
};

/** Prep courses that do not exist until a problem is rehomed into them. */
const NEW_PREP_COURSES: Readonly<
  Partial<Record<PrepRehomeTarget, { title: string; summary: string }>>
> = {
  greedy: {
    title: 'Greedy',
    summary:
      'Practice committing to the locally best safe choice and justifying it with an exchange or stays-ahead argument instead of revisiting earlier decisions.',
  },
  heaps: {
    title: 'Heaps',
    summary:
      'Practice keeping the deciding candidate at a heap root: balanced heaps for a running median or rank, a free heap and a busy heap for scheduling, and lazy deletion when a stored priority goes stale.',
  },
};

/**
 * Move each listed prep item into its target wing's `prep-<target>-all` topic.
 * Empty topics are kept (a promoted problem may have emptied the target), so
 * the caller drops them afterwards.
 */
export function rehomePrepReferenceProblems(courses: readonly CourseDef[]): CourseDef[] {
  const moved = new Map<PrepRehomeTarget, ItemDef[]>();
  const out: CourseDef[] = courses.map((course) => ({
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      items: topic.items.filter((item) => {
        const target = PREP_REFERENCE_REHOMES[item.id];
        if (!target || topic.id === `prep-${target}-all`) return true;
        moved.set(target, [...(moved.get(target) ?? []), item]);
        return false;
      }),
    })),
  }));

  for (const [target, items] of moved) {
    const topicId = `prep-${target}-all`;
    const topic = out.flatMap((course) => course.topics).find(({ id }) => id === topicId);
    if (topic) {
      topic.items = [...topic.items, ...items];
      continue;
    }
    const created = NEW_PREP_COURSES[target];
    if (!created) throw new Error(`No prep course hosts rehomed topic ${topicId}`);
    out.push({
      id: `prep-${target}`,
      courseGroupId: target,
      title: `${created.title} · prep library`,
      summary: `${items.length} ${created.title} problems from your prep study collection.`,
      topics: [{ id: topicId, title: created.title, summary: created.summary, items }],
    });
  }
  return out;
}
