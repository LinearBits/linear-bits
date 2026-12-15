import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [1, 4, 2, 10, 2, 3, 1, 0, 20], k = 4 → 24 (trees 5–8). */

const apples = [1, 4, 2, 10, 2, 3, 1, 0, 20];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-sum-of-subarray-size-k',
  title: 'How Max Sum of Subarray Size K works',
  kicker: 'Nine apple trees, a net four trees wide, and one slide at a time',
  steps: [
    {
      id: 'story',
      label: 'The orchard',
      title: 'Where should the net go?',
      tone: 'teal',
      body: [
        'Nine apple trees stand in a row. Counting their apples: 1, 4, 2, 10, 2, 3, 1, 0, 20.',
        'You have one big [[teal|net]] that covers exactly **4 trees side by side**. Hang it, shake those trees, keep the apples. Where do you catch the most?',
      ],
      note: 'The net covers 4 trees next to each other — no gaps, no skipping.',
      scene: {
        kind: 'story',
        headline: 'Most apples under a 4-tree net?',
        props: [
          { icon: 'tree', label: 'Nine trees', sub: 'apples: 0 to 20', tone: 'green' },
          { icon: 'box', label: 'A wide net', sub: 'covers 4 trees', tone: 'teal', badge: 'k=4' },
          { icon: 'trophy', label: 'Most apples', sub: 'which 4 trees?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'There are 6 places to hang the net.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to count',
      title: 'Count again, or slide?',
      tone: 'pink',
      body: [
        'The obvious way: for each of the 6 net spots, count all 4 trees from zero. That is 24 additions, and most of them repeat trees you just counted.',
        'The smart way: [[blue|slide the net]] one tree to the right. Only two trees change — one [[green|joins]], one [[red|leaves]].',
      ],
      note: 'A wider net makes counting from zero even worse; sliding stays at 2 per move.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to try every spot',
        cards: [
          {
            title: 'Count from zero',
            lines: ['each spot: add 4 trees', '6 spots × 4 = 24 adds', 'repeats the same trees'],
            value: 'slow',
            tone: 'red',
            icon: 'tree',
          },
          {
            title: 'Slide the net',
            lines: ['move one tree right', '+ the tree that joins', '− the tree that leaves'],
            value: '2 per move',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'slide',
      label: 'Most trees stay',
      title: 'Most trees stay under the net',
      tone: 'orange',
      body: [
        'Under trees 0–3 the net catches 1 + 4 + 2 + 10 = 17. Slide it one tree right: trees 1, 2 and 3 are [[teal|still under it]].',
        'Only tree 0 [[red|leaves]] (1 apple) and tree 4 [[green|joins]] (2 apples). New catch: 17 + 2 − 1 = **18**.',
      ],
      note: 'new catch = old catch + joining tree − leaving tree',
      scene: {
        kind: 'array',
        headline: 'Slide one tree: one joins, one leaves',
        rows: [{ label: 'apples', values: apples }],
        frames: [
          {
            hint: 'Net over trees 0–3: 1 + 4 + 2 + 10 = 17 apples.',
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'catch', value: '17', tone: 'blue' }],
          },
          {
            hint: 'Slide right: trees 1–3 stay put. Tree 4 joins, tree 0 leaves: 17 + 2 − 1 = 18.',
            pointers: [
              { at: 0, label: 'i-k', tone: 'red' },
              { at: 4, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'blue', style: 'bracket' },
              { from: 1, to: 3, tone: 'teal', style: 'fill' },
              { from: 4, tone: 'green', style: 'fill' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'joins', value: '2', tone: 'green' },
              { label: 'leaves', value: '1', tone: 'red' },
              { label: 'catch', value: '18', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide down the row',
      title: 'Slide the net down the row',
      tone: 'green',
      body: [
        'Hang the net on the first 4 trees and count. Then slide it one tree at a time to the end, updating the catch and remembering the [[pink|best]] spot so far.',
      ],
      note: 'The best only changes when a spot beats it.',
      scene: {
        kind: 'array',
        headline: 'Net covers k = 4 trees',
        rows: [{ label: 'apples', values: apples }],
        frames: [
          {
            hint: 'First spot, trees 0–3: 1 + 4 + 2 + 10 = 17. Best so far: 17.',
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'catch', value: '17', tone: 'blue' },
              { label: 'best', value: '17', tone: 'pink' },
            ],
          },
          {
            hint: 'Tree 4 joins (+2), tree 0 leaves (−1): 17 + 2 − 1 = 18. New best!',
            pointers: [
              { at: 0, label: 'i-k', tone: 'red' },
              { at: 4, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'green', style: 'fill' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'joins', value: '2', tone: 'green' },
              { label: 'leaves', value: '1', tone: 'red' },
              { label: 'catch', value: '18', tone: 'blue' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Tree 5 joins (+3), tree 1 leaves (−4): 18 + 3 − 4 = 17. Best stays 18.',
            pointers: [
              { at: 1, label: 'i-k', tone: 'red' },
              { at: 5, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'blue', style: 'bracket' },
              { from: 5, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'joins', value: '3', tone: 'green' },
              { label: 'leaves', value: '4', tone: 'red' },
              { label: 'catch', value: '17', tone: 'blue' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Tree 6 joins (+1), tree 2 leaves (−2): 17 + 1 − 2 = 16. Best stays 18.',
            pointers: [
              { at: 2, label: 'i-k', tone: 'red' },
              { at: 6, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 3, to: 6, tone: 'blue', style: 'bracket' },
              { from: 6, tone: 'green', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'joins', value: '1', tone: 'green' },
              { label: 'leaves', value: '2', tone: 'red' },
              { label: 'catch', value: '16', tone: 'blue' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Ouch: tree 7 joins (+0), the 10-apple tree leaves (−10): 16 + 0 − 10 = 6.',
            pointers: [
              { at: 3, label: 'i-k', tone: 'red' },
              { at: 7, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 4, to: 7, tone: 'blue', style: 'bracket' },
              { from: 7, tone: 'green', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'joins', value: '0', tone: 'green' },
              { label: 'leaves', value: '10', tone: 'red' },
              { label: 'catch', value: '6', tone: 'blue' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Last slide: the 20-apple tree joins, tree 4 leaves (−2): 6 + 20 − 2 = 24. New best!',
            pointers: [
              { at: 4, label: 'i-k', tone: 'red' },
              { at: 8, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 5, to: 8, tone: 'blue', style: 'bracket' },
              { from: 8, tone: 'green', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'joins', value: '20', tone: 'green' },
              { label: 'leaves', value: '2', tone: 'red' },
              { label: 'catch', value: '24', tone: 'blue' },
              { label: 'best', value: '24', tone: 'pink' },
            ],
            say: { text: 'end of the row: return 24', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Hang the net over trees 5–8: 3 + 1 + 0 + 20 = [[pink|24 apples]].',
        'The winner hides at the very end, and it even includes a tree with 0 apples. One giant tree beats a row of good ones.',
      ],
      note: 'Answer: 24. Six spots checked, each with just one add and one subtract after the first.',
      scene: {
        kind: 'array',
        headline: 'The best spot for the net',
        rows: [{ label: 'apples', values: apples }],
        frames: [
          {
            hint: 'Trees 5 to 8: 3 + 1 + 0 + 20 = 24 apples.',
            marks: [
              { from: 5, to: 8, tone: 'pink', style: 'fill' },
              { from: 5, to: 8, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '24', tone: 'pink' }],
            say: { text: '3 + 1 + 0 + 20 = 24 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'too-wide',
      label: 'Net too wide',
      title: 'What if the net is too wide?',
      tone: 'red',
      body: [
        'Imagine a row of only 3 trees and a net that needs 4. There is nowhere to hang it, so there is nothing to catch.',
        'The code checks this first and answers [[red|0]] straight away, before it counts a single apple.',
      ],
      note: 'The problem promises k ≤ the number of trees, so this is just a safety check.',
      scene: {
        kind: 'story',
        headline: 'A net wider than the row?',
        props: [
          { icon: 'tree', label: 'Only 3 trees', sub: 'in the row', tone: 'green' },
          {
            icon: 'box',
            label: 'Net needs 4',
            sub: 'too wide to hang',
            tone: 'teal',
            badge: 'k=4',
          },
          { icon: 'coin', label: 'Answer: 0', sub: 'nothing caught', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'red', label: 'return 0' },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'sum is the catch under the net; best is the best spot so far. The second loop is the net sliding down the row.',
      ],
      note: 'nums[i] is the tree joining; nums[i − k] is the tree leaving.',
      scene: {
        kind: 'code',
        code: 'func maxSumOfSubarraySizeK(nums []int, k int) int {\n\tif len(nums) < k {\n\t\treturn 0\n\t}\n\tsum := 0\n\tfor i := 0; i < k; i++ {\n\t\tsum += nums[i]\n\t}\n\tbest := sum\n\tfor i := k; i < len(nums); i++ {\n\t\tsum += nums[i] - nums[i-k]\n\t\tif sum > best {\n\t\t\tbest = sum\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'if len(nums) < k',
            note: 'net wider than the row? answer 0',
            tone: 'red',
            role: 'guard',
            why: 'With fewer than k trees there is nowhere to hang the net, so nothing is caught.',
          },
          {
            match: 'return 0',
            note: 'no net spot: catch 0',
            tone: 'red',
            role: 'guard',
            why: 'Returning before the loops keeps nums[i] from reading past the row; 9 trees and k = 4 skip it.',
          },
          {
            match: 'sum := 0',
            note: 'apples under the net',
            tone: 'blue',
            role: 'setup',
            why: 'One running total, updated on every slide.',
          },
          {
            match: 'for i := 0; i < k',
            note: 'hang the net on the first k trees',
            tone: 'blue',
            role: 'loop',
            why: 'The first spot has nothing to slide from, so its trees are counted once.',
          },
          {
            match: 'sum += nums[i]',
            note: 'add this tree’s apples',
            tone: 'blue',
            role: 'update',
            why: 'Trees 0–3 give 1 + 4 + 2 + 10 = 17.',
          },
          {
            match: 'best := sum',
            note: 'the first spot is the best so far',
            tone: 'pink',
            role: 'setup',
            why: 'The record starts at a real net spot.',
          },
          {
            match: 'for i := k',
            note: 'slide one tree to the right',
            tone: 'green',
            role: 'loop',
            why: 'i is the tree that joins; the net covers trees i − k + 1 to i.',
          },
          {
            match: 'nums[i] - nums[i-k]',
            note: '+ tree that joins, − tree that leaves',
            tone: 'orange',
            role: 'update',
            why: 'Only two trees change: 17 + 2 − 1 = 18. No recounting.',
          },
          {
            match: 'if sum > best',
            note: 'more apples? new best spot',
            tone: 'pink',
            role: 'compare',
            why: 'Every slide is a full net spot, so check it against the record.',
          },
          {
            match: 'best = sum',
            note: 'remember the catch',
            tone: 'pink',
            role: 'update',
            why: 'The record ends at 24 for trees 5–8.',
          },
          {
            match: 'return best',
            note: 'the biggest catch',
            tone: 'pink',
            role: 'result',
            why: 'Trees 5–8: 3 + 1 + 0 + 20 = 24.',
          },
        ],
        cost: {
          time: 'each tree joins once and leaves once → O(n)',
          space: 'just sum and best → O(1)',
        },
      },
    },
  ],
};

export default spec;
