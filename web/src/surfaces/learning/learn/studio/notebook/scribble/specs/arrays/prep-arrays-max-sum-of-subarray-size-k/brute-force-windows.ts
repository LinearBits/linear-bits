import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [1, 4, 2, 10, 2, 3, 1, 0, 20], k = 4 → 24 (trees 5–8).
 * Every net spot is counted from zero, 4 adds each:
 *   start 0: 1+4+2+10 = 17 (first spot → best 17)   start 1: 18 → best 18
 *   start 2: 17   start 3: 16   start 4: 6   start 5: 3+1+0+20 = 24 → best 24
 */

const apples = [1, 4, 2, 10, 2, 3, 1, 0, 20];
const goCode =
  'func maxSumOfSubarraySizeK(nums []int, k int) int {\n\tif len(nums) < k {\n\t\treturn 0\n\t}\n\tbest := 0\n\tfor start := 0; start+k <= len(nums); start++ {\n\t\tsum := 0\n\t\tfor index := start; index < start+k; index++ {\n\t\t\tsum += nums[index]\n\t\t}\n\t\tif start == 0 || sum > best {\n\t\t\tbest = sum\n\t\t}\n\t}\n\treturn best\n}\n';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-sum-of-subarray-size-k',
  solution: {
    approachId: 'brute-force-windows',
    label: 'Brute-force windows',
    file: 'variants/brute-force.go',
  },
  title: 'Max sum K by counting every window',
  kicker: 'Nine apple trees, a net four trees wide, and a fresh count at every spot',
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
        footer: 'This time: hang the net at all 6 spots and count each one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Slide the net, or count again?',
      tone: 'pink',
      body: [
        'The main way counts the first spot, then [[blue|slides]] the net one tree right: one tree joins, one leaves, so each move is just two quick sums.',
        'This way simply [[orange|counts every spot from zero]]: add up all 4 trees under the net, every time. Nothing to keep track of between spots — but it adds the same trees again and again.',
      ],
      note: 'Same answer, same tiny memory. Only the number of additions differs.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to try every spot',
        cards: [
          {
            title: 'Slide the net',
            lines: ['count the first spot', '+ the tree that joins', '− the tree that leaves'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Count from zero',
            lines: ['each spot: add k trees', '6 spots × 4 = 24 adds', 'nothing to update'],
            value: 'O(n·k)',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Here we count every spot from zero.',
      },
    },
    {
      id: 'idea',
      label: 'Count one spot',
      title: 'One spot = add up its 4 trees',
      tone: 'orange',
      body: [
        'Hang the net at a spot, start the [[orange|sum]] at 0, and walk a finger, index, across the 4 trees under it, adding as you go.',
        'That is the whole trick. Then move the net one tree right and do it all again, from 0.',
      ],
      note: 'start = the net’s first tree; index walks start, start + 1, … up to start + k − 1.',
      scene: {
        kind: 'array',
        headline: 'Counting the net at start 0',
        rows: [{ label: 'apples', values: apples }],
        frames: [
          {
            hint: 'The net at start 0 covers trees 0–3. sum starts at 0.',
            pointers: [{ at: 0, label: 'start', tone: 'blue' }],
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'sum', value: '0', tone: 'orange' }],
          },
          {
            hint: 'index 0: add 1 apple → sum 1.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 0, label: 'index', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'sum', value: '0 + 1 = 1', tone: 'orange' }],
          },
          {
            hint: 'index 1: add 4 → sum 5.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 1, label: 'index', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'sum', value: '1 + 4 = 5', tone: 'orange' }],
          },
          {
            hint: 'index 2: add 2 → sum 7.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 2, label: 'index', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'sum', value: '5 + 2 = 7', tone: 'orange' }],
          },
          {
            hint: 'index 3: add 10 → sum 17. That spot catches 17 apples.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 3, label: 'index', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'sum', value: '7 + 10 = 17', tone: 'orange' }],
            say: { text: '4 adds for one spot', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Every spot',
      title: 'Count every spot from zero',
      tone: 'green',
      body: [
        'Now move the net along: start 0, 1, 2 … 5. At each spot, add its 4 trees from zero and compare the catch with the [[pink|best]] so far.',
        'Trees in the middle get counted up to four times — once for every net that covers them.',
      ],
      note: 'best starts at 0, but the first spot always replaces it — so a row of negative numbers still works.',
      scene: {
        kind: 'array',
        headline: 'A fresh count at every spot',
        rows: [{ label: 'apples', values: apples }],
        frames: [
          {
            hint: 'Start 0, trees 0–3: 1 + 4 + 2 + 10 = 17. The first spot is the best so far.',
            pointers: [{ at: 0, label: 'start', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '1+4+2+10 = 17', tone: 'orange' },
              { label: 'best', value: '17', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 1, trees 1–4: 4 + 2 + 10 + 2 = 18. Beats 17 — new best!',
            pointers: [{ at: 1, label: 'start', tone: 'blue' }],
            marks: [
              { from: 1, to: 4, tone: 'blue', style: 'bracket' },
              { from: 1, to: 4, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '4+2+10+2 = 18', tone: 'orange' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 2, trees 2–5: 2 + 10 + 2 + 3 = 17. best stays 18.',
            pointers: [{ at: 2, label: 'start', tone: 'blue' }],
            marks: [
              { from: 2, to: 5, tone: 'blue', style: 'bracket' },
              { from: 2, to: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '2+10+2+3 = 17', tone: 'orange' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 3, trees 3–6: 10 + 2 + 3 + 1 = 16. best stays 18.',
            pointers: [{ at: 3, label: 'start', tone: 'blue' }],
            marks: [
              { from: 3, to: 6, tone: 'blue', style: 'bracket' },
              { from: 3, to: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '10+2+3+1 = 16', tone: 'orange' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 4, trees 4–7: 2 + 3 + 1 + 0 = 6. best stays 18.',
            pointers: [{ at: 4, label: 'start', tone: 'blue' }],
            marks: [
              { from: 4, to: 7, tone: 'blue', style: 'bracket' },
              { from: 4, to: 7, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '2+3+1+0 = 6', tone: 'orange' },
              { label: 'best', value: '18', tone: 'pink' },
            ],
          },
          {
            hint: 'Start 5, trees 5–8: 3 + 1 + 0 + 20 = 24. New best! No room for a seventh spot.',
            pointers: [{ at: 5, label: 'start', tone: 'blue' }],
            marks: [
              { from: 5, to: 8, tone: 'blue', style: 'bracket' },
              { from: 5, to: 8, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sum', value: '3+1+0+20 = 24', tone: 'orange' },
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
        'Six spots, 4 additions each: 24 additions to find it — the same answer the sliding net gets.',
      ],
      note: 'Answer: 24.',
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
      id: 'cost',
      label: 'How many adds',
      title: 'When the net gets wide',
      tone: 'purple',
      body: [
        'Each of the n − k + 1 spots costs k additions. A wide net on a long row multiplies fast.',
        'The sliding net pays k once, then two quick sums per move — it barely notices how wide the net is.',
      ],
      note: 'Only a one-tree net (k = 1) costs nothing extra: one add per spot.',
      scene: {
        kind: 'growth',
        headline: 'Additions when every spot counts from zero',
        rows: [
          { left: '9 trees, k=4', right: '6 × 4 = 24 adds' },
          { left: '1,000, k=100', right: '901 × 100 = 90,100' },
          { left: '1M, k=1,000', right: '~1 billion adds' },
        ],
        mood: 'worried',
        footer: 'The sliding net needs at most about 2 × n steps.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop moves the net’s start; the inner loop adds up its k trees from zero. best remembers the biggest catch.',
      ],
      note: 'start+k <= len(nums) keeps the whole net on the row.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'if len(nums) < k',
            note: 'net wider than the row? answer 0',
            tone: 'red',
            role: 'guard',
            why: 'With fewer trees than the net covers there is nowhere to hang it, so nothing can be counted.',
          },
          {
            match: 'return 0',
            note: 'nowhere to hang the net',
            tone: 'red',
            role: 'result',
            why: 'No spot exists, so the catch is 0 before a single apple is counted.',
          },
          {
            match: 'best := 0',
            note: 'no catch yet',
            tone: 'pink',
            role: 'setup',
            why: 'This 0 is only a placeholder: the first spot always replaces it, even if its sum is negative.',
          },
          {
            match: 'start := 0; start+k <= len(nums)',
            note: 'every spot the net can hang',
            tone: 'blue',
            role: 'loop',
            why: 'The net needs k trees from start, so it can hang at n − k + 1 spots — 6 here.',
          },
          {
            match: 'sum := 0',
            note: 'count this spot from zero',
            tone: 'orange',
            role: 'setup',
            why: 'Nothing is carried over from the last spot — that is what makes this method simple but slower.',
          },
          {
            match: 'index := start; index < start+k',
            note: 'walk the k trees under the net',
            tone: 'orange',
            role: 'loop',
            why: 'Every spot re-adds all k of its trees, so middle trees get counted up to four times.',
          },
          {
            match: 'sum += nums[index]',
            note: 'add one tree’s apples',
            tone: 'orange',
            role: 'update',
            why: 'k additions per spot: 24 additions in all on this row, where the sliding net needs far fewer.',
          },
          {
            match: 'if start == 0 || sum > best',
            note: 'first spot, or more apples? new best',
            tone: 'pink',
            role: 'compare',
            why: 'The first spot always sets the record, so best never stays at a fake 0.',
          },
          {
            match: 'best = sum',
            note: 'remember the bigger catch',
            tone: 'pink',
            role: 'update',
            why: 'The record climbs 17, 18, then 24 when the net hangs over trees 5–8.',
          },
          {
            match: 'return best',
            note: 'the biggest catch: 24',
            tone: 'pink',
            role: 'result',
            why: 'Every spot was counted, so best is the most apples one net can catch.',
          },
        ],
        cost: {
          time: 'n − k + 1 spots × k adds → O((n−k+1)·k)',
          space: 'just start, index, sum, best → O(1)',
        },
      },
    },
  ],
};

export default spec;
