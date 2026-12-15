import { requireQueueAverageProblem } from '../problems/sceneQueueAverageProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The loading yard’s quietest lane: k cars stand in arrival order, one arrives
 * at the back and at most one leaves the front, and a meter beside the lane
 * carries the total so nobody ever walks the cars to add them up again. The
 * only number that moves besides the sum is the divisor, and the divisor is
 * however many cars are parked right now.
 */

const MOVING_AVERAGE_MOTIFS = [
  'queue-lane',
  'fixed-window',
  'enter-exit-meter',
  'front-expiry',
] as const satisfies readonly SceneMotifId[];

/** Sliding window as a queue: patch the sum, then divide by what is still parked. */
export const QUEUE_AVERAGE_SCENE_ENTRIES = [
  {
    problem: requireQueueAverageProblem('prep-stacks-queues-find-moving-average-in-sliding'),
    eyebrow: 'Only the front leaves',
    method: 'Queue + running sum · divide by the live length',
    accent: 'amber',
    requiredMotifIds: MOVING_AVERAGE_MOTIFS,
    samples: [
      {
        id: 'moving-average-one-in-one-out',
        title: 'One In One Out',
        trigger: 'Push adds, evicted front subtracts',
        story:
          'On the fourth call with k = 3 the value 5 rolls onto the back of the lane and the meter adds 5, while the 1 at the front slides out of the window and the meter subtracts 1, carrying the sum from 14 to 18 without ever touching 10 or 3.',
        art: drawn({
          archetype: 'queue',
          caption: 'one in, one out',
          // The stream in arrival order; the lane is what is left of it.
          values: [1, 10, 3, 5],
          labels: ['1', '10', '3', '5'],
          // The two values carried over untouched by this call.
          marks: [1, 2],
          // The arrival, which is also the only value the meter adds.
          focus: 3,
          band: { from: 1, to: 3, label: 'the three still parked' },
          cursors: [
            { at: 0, label: 'sum − 1', tone: 'left' },
            { at: 3, label: 'sum + 5', tone: 'write' },
          ],
          note: 'sum 14 → 18',
        }),
        motifIds: [...MOVING_AVERAGE_MOTIFS, 'running-total', 'amortized-once'],
      },
      {
        id: 'moving-average-divide-by-length',
        title: 'Divide By What Stands',
        trigger: 'Divisor is the lane, not k',
        story:
          'The second call with k = 3 leaves only 1 and 10 standing in the lane, so the running sum 11 is divided by the two cars actually parked there and answers 5.5, while a fixed divide by k would print 3.667 for the very same window.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'divide by the length',
          // Top lane: the running sum after each of the four calls.
          values: [1, 11, 14, 18],
          labels: ['1', '11', '14', '18'],
          // Bottom lane: the divisor each call actually uses — the queue length,
          // which stops climbing once the fourth call evicts the front.
          secondary: [1, 2, 3, 3],
          secondaryLabels: ['÷1', '÷2', '÷3', '÷3'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [{ at: 1, label: '11 ÷ 2 = 5.5', tone: 'read', lane: 'bottom', step: 0 }],
          // The two calls that run before the window is full.
          band: { from: 0, to: 1 },
          note: 'answers 1, 5.5, 4.667, 6',
        }),
        motifIds: [...MOVING_AVERAGE_MOTIFS, 'running-total', 'one-pass-only', 'bounded-keep'],
      },
      {
        id: 'moving-average-wrong-end-leaves',
        title: 'Wrong End Leaves',
        trigger: 'A stack evicts what just arrived',
        story:
          'With k = 2 on 4, 4, 8, 2, 6 a pile that only reaches its top pops the 8 it just pushed, so the two 4s underneath never expire, the meter freezes at 8, and every call answers 4 where FIFO answers 6 then 5.',
        art: drawn({
          archetype: 'stack',
          caption: 'the newest one leaves',
          // What the five calls report once the wrong end is popped: the pile never
          // changes after the second call, so the answer never moves off 4.
          values: [4, 4, 4, 4, 4],
          // The third and fourth calls, where the frozen 4 should have been 6 and 5.
          marks: [2, 3],
          // The pile itself: the two 4s that arrived first and are now unreachable
          // under the top plate, so nothing ever expires out of the window.
          secondary: [4, 4],
          secondaryLabels: ['top leaves first'],
          cursors: [{ at: 2, label: '8 in, 8 straight out', tone: 'pivot' }],
          note: 'stuck at 4; FIFO 4, 4, 6, 5, 4',
        }),
        motifIds: [...MOVING_AVERAGE_MOTIFS, 'top-only-reach', 'bounded-keep'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
