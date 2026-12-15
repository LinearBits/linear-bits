import type { SceneProblem } from '../sceneBookTypes';

/**
 * The moving-average record, authored by hand rather than adapted.
 *
 * The stacks-and-queues memory hub builds this card from `problemBriefs.ts`,
 * which yields templated prose ("During Sliding window queue + running sum,
 * preserve this rule…") and a recipe line that already reads like the code
 * ("append val and add; if over size evict front"). Neither says the thing the
 * problem is actually about: the divisor is the queue’s live length, not k, and
 * the sum is repaired by the two values that moved rather than recomputed from
 * the window. So the facts below are written directly and are the canonical
 * source for this item.
 */
const QUEUE_AVERAGE_SCENE_PROBLEMS = [
  {
    id: 'prep-stacks-queues-find-moving-average-in-sliding',
    family: 'rolling-window',
    title: 'Find moving average in sliding',
    invariant:
      'Between calls the queue holds the last min(k, calls) values in arrival order and sum is exactly their total, so the answer is always sum divided by the queue’s current length and the window is never rescanned to get it.',
    steps: [
      'Enqueue val at the back and add it to sum in the same step, so sum still matches the queue before anything is read.',
      'If the queue now holds k + 1 values, dequeue the front and subtract exactly the value the dequeue returned — one eviction per call, never the value just pushed.',
      'Return sum divided by the queue’s current length, as a float, so the calls before the window fills average what has actually arrived.',
    ],
    mnemonic: 'Add at the back, subtract the front that left, divide by what is parked.',
    pitfall:
      'Returning sum / k instead of sum / queue.length — with k = 3 the stream 1, 10, 3, 5 answers 0.333 and 3.667 for the first two calls instead of 1 and 5.5, and only starts agreeing on the third call, once the window is finally full.',
    edgeCases: [
      'The calls before the window fills divide by the count so far, so k = 3 on 1, 10, 3, 5 answers 1, then 5.5, then 4.667, then 6 — divisors 1, 2, 3, 3.',
      'k = 1 makes every answer the value itself: 4, 4, 8 answers 4, 4, 8, because each push immediately evicts the previous front.',
      'The queue never grows past k however long the stream runs: k = 2 on 4, 4, 8, 2, 6 ends holding only 2 and 6, sum 8, average 4, in O(k) memory.',
      'Integer division truncates the answer away: a window holding 1 and 2 must report 1.5, so sum or the divisor has to be a float before the divide, not after it.',
    ],
    timeComplexity:
      'O(1) per next call — one enqueue, at most one dequeue, one add, one subtract, one divide, with no walk over the window',
    spaceComplexity:
      'O(k) — at most k values queued plus one running sum, whatever the stream length',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  QUEUE_AVERAGE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireQueueAverageProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book queue average problem is missing: ${id}`);
  return problem;
}
