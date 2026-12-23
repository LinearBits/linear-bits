import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-53-find-first-and-last-position-of-element-in-sorte/stepsPart2';

/*
 * Example: nums = [5, 7, 7, 8, 8, 10], target 8 → [3, 4]  (and target 6 → [-1, -1]).
 * Trace from the catalog solution (instrumented):
 *   btFirstGreaterOrEqual(8): low 0 high 5
 *     mid 2 (7 < 8) → low = 3; mid 4 (8) → high = 4; mid 3 (8) → high = 3; stop at 3, a[3] = 8 → first = 3
 *   btFirstGreater(8): low 0 high 6
 *     mid 3 (8 ≤ 8) → low = 4; mid 5 (10 > 8) → high = 5; mid 4 (8 ≤ 8) → low = 5; stop → 5, last = 4
 *   target 6: btFirstGreaterOrEqual(6): low 0 high 5
 *     mid 2 (7) → high = 2; mid 1 (7) → high = 1; mid 0 (5 < 6) → low = 1; stop → first = 1,
 *     nums[1] = 7 ≠ 6 → [-1, -1]
 */

const lockers = [5, 7, 7, 8, 8, 10];

const spec: ScribbleSpec = {
  itemId: 'imp-53-find-first-and-last-position-of-element-in-sorte',
  title: 'How First and Last Position works',
  kicker: 'A sorted row of lockers, a pair of 8s, and two almost-identical questions',
  steps: [
    {
      id: 'story',
      label: 'The locker row',
      title: 'Where do the 8s start and end?',
      tone: 'teal',
      body: [
        'Six lockers stand in a row, their numbers sorted small to big: **5, 7, 7, 8, 8, 10**. Some numbers repeat.',
        'You want every locker labelled [[blue|8]]. Give the **first** and **last** spot where 8 appears — or [-1, -1] if there is no 8 at all.',
      ],
      note: 'Spots count from 0, so the leftmost locker is spot 0.',
      scene: {
        kind: 'story',
        headline: 'Find the run of 8s',
        props: [
          { icon: 'shelf', label: 'Locker row', sub: '5 7 7 8 8 10', tone: 'orange', badge: '6' },
          { icon: 'key', label: 'Target 8', sub: 'where do 8s live?', tone: 'blue' },
          { icon: 'flag', label: 'Answer', sub: '[first, last]', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Equal numbers always sit next to each other.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Walk, spread, or find two edges?',
      tone: 'pink',
      body: [
        'Walking the whole row works but looks at every locker. Finding one 8 by binary search and then spreading out is fast — until the row is a thousand 8s, and spreading is slow again.',
        'The best plan finds the [[blue|two edges]] of the run, each with its own binary search.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three ways to find the run',
        cards: [
          {
            title: 'Walk the row',
            lines: ['look at each one', 'note first & last', 'n looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Find one 8',
            lines: ['binary search', 'then spread out', 'all 8s → slow'],
            value: 'risky',
            tone: 'orange',
            icon: 'key',
          },
          {
            title: 'Two edges',
            lines: ['first box ≥ 8', 'first box > 8', '2 binary searches'],
            value: 'log n',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'two-questions',
      label: 'Two questions',
      title: 'Two yes/no questions mark the edges',
      tone: 'blue',
      body: [
        'Ask every locker “are you **≥ 8**?” The answers go no, no, no, yes, yes, yes. The first yes is where the 8s [[blue|start]].',
        'Now ask “are you **> 8**?” No five times, then yes. That first yes is just **past** the last 8, so last = that spot − 1. A run of no’s then yes’s is exactly what binary search finds.',
      ],
      scene: {
        kind: 'array',
        headline: 'No, no, no… yes: find the first yes',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Question 1, “≥ 8?”: no for 5, 7, 7, yes from spot 3 on. The first yes is spot 3.',
            pointers: [{ at: 3, label: '≥ 8', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'first ≥ 8', value: 'spot 3', tone: 'blue' }],
          },
          {
            hint: 'Question 2, “> 8?”: no for 5, 7, 7, 8, 8, yes only for the 10. The first yes is spot 5.',
            pointers: [{ at: 5, label: '> 8', tone: 'orange' }],
            marks: [
              { from: 0, to: 4, tone: 'red', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'first > 8', value: 'spot 5', tone: 'orange' }],
          },
          {
            hint: 'Together: the 8s run from spot 3 up to spot 5 − 1 = 4.',
            pointers: [
              { at: 3, label: '≥ 8', tone: 'blue' },
              { at: 5, label: '> 8', tone: 'orange' },
            ],
            marks: [{ from: 3, to: 4, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'first', value: '3', tone: 'blue' },
              { label: 'last', value: '5 − 1 = 4', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'search-start',
      label: 'Search 1: the start',
      title: 'Search 1: the first locker ≥ 8',
      tone: 'green',
      body: [
        'low and high hug the part still in play. If the middle locker is [[red|smaller than 8]], the start is to its right: low = mid + 1.',
        'If it is [[green|8 or more]], it might be the very first 8 — so keep it: high = mid. Stop when low and high meet.',
      ],
      note: 'high = mid (not mid − 1) is what keeps a possible answer inside the range.',
      scene: {
        kind: 'array',
        headline: 'btFirstGreaterOrEqual(nums, 8)',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Start: low = 0, high = 5. All six lockers are in play.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'low', value: '0', tone: 'blue' },
              { label: 'high', value: '5', tone: 'purple' },
              { label: 'key', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'mid = 2: locker 7 < 8. Too small, so the start is right of 2: low = 3.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '2', tone: 'orange' },
              { label: 'check', value: '7 < 8', tone: 'red' },
              { label: 'move', value: 'low = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 4: locker 8 is ≥ 8. It might be the first 8, so keep it: high = 4.',
            pointers: [
              { at: 3, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '4', tone: 'orange' },
              { label: 'check', value: '8 ≥ 8', tone: 'green' },
              { label: 'move', value: 'high = 4', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 3: locker 8 is ≥ 8 again. Keep it: high = 3.',
            pointers: [
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 4, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 5, tone: 'faint', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '3', tone: 'orange' },
              { label: 'check', value: '8 ≥ 8', tone: 'green' },
              { label: 'move', value: 'high = 3', tone: 'purple' },
            ],
          },
          {
            hint: 'low = high = 3: stop. a[3] = 8 is not < 8, so first = 3. And it really is an 8 ✓.',
            pointers: [
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 4, to: 5, tone: 'faint', style: 'fill' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'first', value: '3', tone: 'blue' },
              { label: 'nums[3]', value: '8 = target ✓', tone: 'green' },
            ],
            say: { text: 'the run of 8s starts at spot 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'search-end',
      label: 'Search 2: past the end',
      title: 'Search 2: the first locker > 8',
      tone: 'orange',
      body: [
        'Same dance, one change: now an 8 counts as [[red|too small]] (≤ 8 → low = mid + 1). Only a locker [[green|bigger than 8]] is kept with high = mid.',
        'This time high starts **one past the end**, at 6 — in case nothing is bigger than 8 and the answer is “after the last locker”.',
      ],
      scene: {
        kind: 'array',
        headline: 'btFirstGreater(nums, 8)',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Start: low = 0, high = 6 — one slot past the last locker.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'low', value: '0', tone: 'blue' },
              { label: 'high', value: '6', tone: 'purple' },
              { label: 'key', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'mid = 3: locker 8 ≤ 8. Not past the 8s yet: low = 4.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '3', tone: 'orange' },
              { label: 'check', value: '8 ≤ 8', tone: 'red' },
              { label: 'move', value: 'low = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 5: locker 10 > 8. Past the 8s, and maybe the first such — keep it: high = 5.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, to: 5, tone: 'blue', style: 'bracket' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '5', tone: 'orange' },
              { label: 'check', value: '10 > 8', tone: 'green' },
              { label: 'move', value: 'high = 5', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 4: locker 8 ≤ 8. Still an 8, not past it: low = 5.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '4', tone: 'orange' },
              { label: 'check', value: '8 ≤ 8', tone: 'red' },
              { label: 'move', value: 'low = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'low = high = 5: stop. The first locker > 8 is spot 5, so last = 5 − 1 = 4.',
            pointers: [
              { at: 5, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'first > 8', value: '5', tone: 'orange' },
              { label: 'last', value: '5 − 1 = 4', tone: 'green' },
            ],
            say: { text: 'the run of 8s ends at spot 4', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 8s live in spots 3 to 4',
      tone: 'pink',
      body: [
        'Search 1 said the 8s start at spot [[blue|3]]. Search 2 said they stop just before spot 5, so they end at spot [[orange|4]].',
        'Answer: **[3, 4]** — found with 3 looks per search, never walking the row.',
      ],
      note: 'Answer: [3, 4].',
      scene: {
        kind: 'array',
        headline: 'first = 3, last = 4',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'The bracket is the whole run of 8s: from spot 3 to spot 4.',
            pointers: [
              { at: 3, label: 'first', tone: 'blue' },
              { at: 4, label: 'last', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'fill' },
              { from: 3, to: 4, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: '[3, 4]', tone: 'pink' }],
            say: { text: 'two 8s, at spots 3 and 4 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'no-target',
      label: 'No such locker',
      title: 'What if the number is not there?',
      tone: 'red',
      body: [
        'Same lockers, but now we look for a [[red|6]]. Search 1 still runs and lands on the first locker ≥ 6 — spot 1, which holds a 7.',
        'A 7 is not a 6, so there is no 6 at all: return **[-1, -1]** and skip search 2.',
      ],
      note: 'If every locker were smaller than the target, search 1 would return len(nums) — also caught by the same check.',
      scene: {
        kind: 'array',
        headline: 'btFirstGreaterOrEqual(nums, 6)',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Target 6. Start: low = 0, high = 5.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'key', value: '6', tone: 'red' }],
          },
          {
            hint: 'mid = 2: locker 7 ≥ 6. Keep it: high = 2.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'check', value: '7 ≥ 6', tone: 'green' },
              { label: 'move', value: 'high = 2', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 1: locker 7 ≥ 6. Keep it: high = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 5, tone: 'faint', style: 'fill' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'check', value: '7 ≥ 6', tone: 'green' },
              { label: 'move', value: 'high = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 0: locker 5 < 6. Too small: low = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 0, label: 'mid', tone: 'orange' },
              { at: 1, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'faint', style: 'fill' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'check', value: '5 < 6', tone: 'red' },
              { label: 'move', value: 'low = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'Stop at spot 1: first = 1. But nums[1] = 7, not 6 — so return [-1, -1].',
            pointers: [{ at: 1, label: 'first', tone: 'blue' }],
            marks: [{ from: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'nums[1]', value: '7 ≠ 6', tone: 'red' },
              { label: 'answer', value: '[-1, -1]', tone: 'pink' },
            ],
            say: { text: 'no 6 in the row, so no second search', tone: 'red' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
