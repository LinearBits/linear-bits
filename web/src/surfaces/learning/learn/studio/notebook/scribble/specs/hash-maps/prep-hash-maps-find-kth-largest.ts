import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [7, 2, 9, 4, 1, 5], k = 2 → 7. target = 6 − 2 = 4.
 * Trace from the catalog solution (Go reference prints the same partitions):
 *   partition lo=0 hi=5 pivot=5
 *     i=0 7 > 5 skip (store 0)
 *     i=1 2 ≤ 5 swap 1↔0 → [2, 7, 9, 4, 1, 5], store 1
 *     i=2 9 > 5 skip (store 1)
 *     i=3 4 ≤ 5 swap 3↔1 → [2, 4, 9, 7, 1, 5], store 2
 *     i=4 1 ≤ 5 swap 4↔2 → [2, 4, 1, 7, 9, 5], store 3
 *     pivot 3↔5 → [2, 4, 1, 5, 9, 7], p = 3 < 4 → lo = 4
 *   partition lo=4 hi=5 pivot=7
 *     i=4 9 > 7 skip (store 4)
 *     pivot 4↔5 → [2, 4, 1, 5, 7, 9], p = 4 = target → return 7
 */

const start = [7, 2, 9, 4, 1, 5];
const afterFirst = [2, 4, 1, 5, 9, 7];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-kth-largest',
  title: 'How Kth Largest works',
  kicker: 'Six block towers, one pivot, and only the half that matters',
  steps: [
    {
      id: 'story',
      label: 'The towers',
      title: 'Which tower is the 2nd tallest?',
      tone: 'teal',
      body: [
        'Six block towers stand in a row, heights 7, 2, 9, 4, 1 and 5.',
        'Find the 2nd tallest (**k = 2**). The tallest is 9, so we want the one just below it.',
      ],
      note: 'Equal heights count separately: two towers of 9 would be 1st and 2nd.',
      scene: {
        kind: 'story',
        headline: 'Find the 2nd tallest tower',
        props: [
          { icon: 'building', label: 'Six towers', sub: '7 2 9 4 1 5', tone: 'orange', badge: '6' },
          { icon: 'trophy', label: '2nd tallest', sub: 'k = 2', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 1, label: 'which one?', tone: 'faint', dashed: true }],
        footer: 'We want its height, not its spot in the row.',
      },
    },
    {
      id: 'two-ways',
      label: 'Sort or select?',
      title: 'Sorting everything is more than we need',
      tone: 'pink',
      body: [
        'The obvious way: sort all six towers and read off the 2nd from the top. That puts **every** tower in order.',
        'But we only care about **one** spot. Quickselect splits the towers around a [[pink|pivot]] and then throws away the half that cannot hold the answer.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find one tower',
        cards: [
          {
            title: 'Sort them all',
            lines: ['line up all six', 'then read one spot', 'orders towers we skip'],
            value: 'O(n log n)',
            tone: 'orange',
            icon: 'chart',
          },
          {
            title: 'Quickselect',
            lines: ['split around a pivot', 'keep only one side', 'drop the rest'],
            value: 'O(n) avg',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Each split leaves fewer towers to look at.',
      },
    },
    {
      id: 'target',
      label: 'The target spot',
      title: 'The 2nd tallest belongs in spot 4',
      tone: 'purple',
      body: [
        'Picture the towers sorted, shortest on the left. The tallest stands in spot 5, the 2nd tallest in spot **4**.',
        'In general that is spot [[purple|n − k]]. We will never sort the row. We only hunt for whichever tower belongs in spot 4.',
      ],
      note: 'This sorted row is only a picture of the goal. The algorithm never builds it.',
      scene: {
        kind: 'array',
        headline: 'If the towers were sorted…',
        display: 'bars',
        rows: [{ values: [1, 2, 4, 5, 7, 9] }],
        frames: [
          {
            hint: 'Shortest on the left: the 2nd tallest would stand in spot 4.',
            pointers: [{ at: 4, label: 'target', tone: 'purple' }],
            marks: [{ from: 4, tone: 'purple', style: 'ring' }],
            board: [{ label: 'target', value: '6 − 2 = 4', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'split-one',
      label: 'First split',
      title: 'Split around the last tower',
      tone: 'blue',
      body: [
        'The last tower, **5**, is the [[pink|pivot]]. Finger [[blue|i]] walks left to right. Each tower ≤ 5 swaps into spot [[orange|store]], and store moves one step right.',
        'At the end the pivot swaps into spot store: shorter towers on its left, taller on its right.',
      ],
      note: 'The promise store keeps: every tower left of store is ≤ the pivot.',
      scene: {
        kind: 'array',
        headline: 'Pivot 5, towers in spots 0 to 5',
        display: 'bars',
        rows: [{ values: start }],
        frames: [
          {
            hint: 'Pivot = 5, the last tower. i and store both start at spot 0.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 0, label: 'store', tone: 'orange' },
            ],
            marks: [{ from: 5, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'pivot', value: '5', tone: 'pink' },
              { label: 'target', value: '4' },
            ],
          },
          {
            hint: '7 > 5: too tall. Leave it. store stays at 0.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 0, label: 'store', tone: 'orange' },
            ],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 0, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: '5', tone: 'pink' }],
          },
          {
            hint: '2 ≤ 5: swap it into spot 0. store moves to 1.',
            values: [[2, 7, 9, 4, 1, 5]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 1, label: 'store', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 0, tone: 'blue', both: true }],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 0, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'pivot', value: '5', tone: 'pink' }],
          },
          {
            hint: '9 > 5: too tall. Leave it. store stays at 1.',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 1, label: 'store', tone: 'orange' },
            ],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: '5', tone: 'pink' }],
          },
          {
            hint: '4 ≤ 5: swap it with the 7 in spot 1. store moves to 2.',
            values: [[2, 4, 9, 7, 1, 5]],
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 2, label: 'store', tone: 'orange' },
            ],
            hops: [{ from: 3, to: 1, tone: 'blue', both: true }],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'pivot', value: '5', tone: 'pink' }],
          },
          {
            hint: '1 ≤ 5: swap it with the 9 in spot 2. store moves to 3.',
            values: [[2, 4, 1, 7, 9, 5]],
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 3, label: 'store', tone: 'orange' },
            ],
            hops: [{ from: 4, to: 2, tone: 'blue', both: true }],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'pivot', value: '5', tone: 'pink' }],
          },
          {
            hint: 'i is done. The pivot swaps into spot store = 3. So p = 3.',
            values: [afterFirst],
            pointers: [{ at: 3, label: 'p', tone: 'pink' }],
            hops: [{ from: 5, to: 3, tone: 'pink', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'pink', style: 'done' },
            ],
            board: [
              { label: 'p', value: '3', tone: 'pink' },
              { label: 'target', value: '4' },
            ],
            say: { text: 'left of 5: all shorter. right of 5: all taller', tone: 'pink' },
          },
          {
            hint: 'p = 3 is left of target 4, so the answer is on the right: lo = 4.',
            pointers: [
              { at: 4, label: 'lo', tone: 'green' },
              { at: 5, label: 'hi', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'p', value: '3 < 4' },
              { label: 'lo', value: '4', tone: 'green' },
              { label: 'hi', value: '5', tone: 'green' },
            ],
            say: { text: 'spots 0 to 3 are never looked at again', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'split-two',
      label: 'Second split',
      title: 'Split the two towers that are left',
      tone: 'green',
      body: [
        'Only spots 4 and 5 are left. The same rule runs again: the last tower, **7**, is the pivot.',
      ],
      note: 'If p had landed right of the target, hi = p − 1 would keep the left side instead.',
      scene: {
        kind: 'array',
        headline: 'Pivot 7, towers in spots 4 and 5',
        display: 'bars',
        rows: [{ values: afterFirst }],
        frames: [
          {
            hint: 'lo = 4, hi = 5. Pivot = 7. i and store start at spot 4.',
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 4, label: 'store', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '7', tone: 'pink' },
              { label: 'target', value: '4' },
            ],
          },
          {
            hint: '9 > 7: too tall. Leave it. store stays at 4.',
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 4, label: 'store', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: '7', tone: 'pink' }],
          },
          {
            hint: 'The pivot swaps into spot 4. p = 4 = target: found it!',
            values: [[2, 4, 1, 5, 7, 9]],
            pointers: [{ at: 4, label: 'p', tone: 'green' }],
            hops: [{ from: 5, to: 4, tone: 'pink', both: true }],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'p', value: '4 = target', tone: 'green' },
              { label: 'a[4]', value: '7', tone: 'green' },
            ],
            say: { text: 'return a[4] = 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 2nd tallest tower is 7',
      tone: 'green',
      body: [
        'Tower 7 stands in spot 4, exactly where it would be in a fully sorted row. Only 9 is taller.',
        'Spots 0 to 2 still read 2, 4, 1: **not sorted**, and nobody needed them to be.',
      ],
      note: 'Answer: 7.',
      scene: {
        kind: 'array',
        headline: 'The row when quickselect stops',
        display: 'bars',
        rows: [{ values: [2, 4, 1, 5, 7, 9] }],
        frames: [
          {
            hint: 'Spot 4 holds 7. Left of it: all shorter. Right of it: only 9.',
            pointers: [{ at: 4, label: 'k = 2', tone: 'green' }],
            marks: [
              { from: 4, tone: 'green', style: 'done' },
              { from: 0, to: 2, tone: 'faint', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: '7', tone: 'green' }],
            say: { text: 'the left side never got sorted, and that is fine', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'partitionKth is one split: the pivot, finger i and spot store. findKthLargest keeps lo and hi around the side that still holds spot target.',
      ],
      note: 'A bad pivot every time (say, an already sorted row) makes it slow: O(n²).',
      scene: {
        kind: 'code',
        code: 'func partitionKth(a []int, lo, hi int) int {\n\tpivot := a[hi]\n\tstore := lo\n\tfor i := lo; i < hi; i++ {\n\t\tif a[i] <= pivot {\n\t\t\ta[i], a[store] = a[store], a[i]\n\t\t\tstore++\n\t\t}\n\t}\n\ta[store], a[hi] = a[hi], a[store]\n\treturn store\n}\n\nfunc findKthLargest(a []int, k int) int {\n\ttarget := len(a) - k\n\tlo, hi := 0, len(a)-1\n\tfor lo < hi {\n\t\tp := partitionKth(a, lo, hi)\n\t\tif p == target {\n\t\t\treturn a[p]\n\t\t}\n\t\tif p < target {\n\t\t\tlo = p + 1\n\t\t} else {\n\t\t\thi = p - 1\n\t\t}\n\t}\n\treturn a[lo]\n}\n',
        notes: [
          {
            match: 'pivot := a[hi]',
            note: 'the last tower is the pivot',
            tone: 'pink',
            role: 'setup',
            why: 'Any tower works as a pivot; the last one is easy to park while the others are sorted around it.',
          },
          {
            match: 'store := lo',
            note: 'store: where the next short tower goes',
            tone: 'orange',
            role: 'setup',
            why: 'Everything left of store is ≤ the pivot, so the short towers gather at the front.',
          },
          {
            match: 'for i := lo; i < hi; i++',
            note: 'finger i visits each tower but the pivot',
            tone: 'blue',
            role: 'loop',
            why: 'One sweep is enough to split the towers into "short" and "tall" around the pivot.',
          },
          {
            match: 'if a[i] <= pivot',
            note: 'short enough: swap it into store',
            tone: 'blue',
            role: 'compare',
            why: 'With pivot 5, the towers 2, 4 and 1 are short; 7 and 9 are left where they are.',
          },
          {
            match: 'a[i], a[store] = a[store], a[i]',
            note: 'move it into the short zone',
            tone: 'blue',
            role: 'move',
            why: 'Swapping keeps the work in place — no extra row of towers is needed.',
          },
          {
            match: 'store++',
            note: 'the short zone grows by one',
            tone: 'orange',
            role: 'update',
            why: 'The next short tower will go one spot further right.',
          },
          {
            match: 'a[store], a[hi] = a[hi], a[store]',
            note: 'the pivot into its final spot',
            tone: 'pink',
            role: 'move',
            why: 'All shorter towers are left of store, so the pivot lands where it would be if sorted: 5 at spot 3.',
          },
          {
            match: 'return store',
            note: 'tell the caller where the pivot landed',
            tone: 'pink',
            role: 'result',
            why: 'That spot is exact, so comparing it with the target says which side to keep.',
          },
          {
            match: 'target := len(a) - k',
            note: 'spot n − k = 4',
            tone: 'purple',
            role: 'setup',
            why: 'The 2nd tallest of 6 towers would stand in spot 4 if they were sorted shortest first.',
          },
          {
            match: 'lo, hi := 0, len(a)-1',
            note: 'look at all six towers',
            tone: 'purple',
            role: 'setup',
            why: 'At first the answer could be anywhere, so the window covers spots 0 to 5.',
          },
          {
            match: 'for lo < hi',
            note: 'more than one tower left?',
            tone: 'purple',
            role: 'loop',
            why: 'Each pass throws one side away; when one tower is left, it must be the answer.',
          },
          {
            match: 'p := partitionKth(a, lo, hi)',
            note: 'split around a pivot',
            tone: 'pink',
            role: 'recurse',
            why: 'After the split, the pivot sits in its sorted spot and we know which side holds the target.',
          },
          {
            match: 'if p == target',
            note: 'pivot landed on the target: done',
            tone: 'green',
            role: 'compare',
            why: 'In the second split, 7 lands on spot 4 — exactly where the 2nd tallest belongs.',
          },
          {
            match: 'return a[p]',
            note: 'that tower is the answer',
            tone: 'green',
            role: 'result',
            why: 'The pivot is in its sorted spot, so its height is the 2nd tallest: 7.',
          },
          {
            match: 'if p < target',
            note: 'pivot left of the target?',
            tone: 'green',
            role: 'compare',
            why: 'The first pivot 5 lands on spot 3, which is left of 4, so the answer is to its right.',
          },
          {
            match: 'lo = p + 1',
            note: 'answer is right of p: drop the left',
            tone: 'green',
            role: 'move',
            why: 'Spots 0 to 3 are all shorter and never need sorting — that is the time saved.',
          },
          {
            match: 'hi = p - 1',
            note: 'answer is left of p: drop the right',
            tone: 'green',
            role: 'move',
            why: 'Towers right of p are all taller than the target, so they can be ignored.',
          },
          {
            match: 'return a[lo]',
            note: 'one tower left: it is the answer',
            tone: 'green',
            role: 'result',
            why: 'When the window shrinks to a single spot, that spot is the target.',
          },
        ],
        cost: {
          time: 'about n + n/2 + n/4 … → O(n) on average, O(n²) worst',
          space: 'swaps in place → O(1)',
        },
      },
    },
  ],
};

export default spec;
