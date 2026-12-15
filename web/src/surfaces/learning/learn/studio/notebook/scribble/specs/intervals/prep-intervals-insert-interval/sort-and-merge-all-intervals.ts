import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): ins [[0,0], [2,4], [6,7], [9,9]], x = [3,6]
 *   → [[0,0], [2,7], [9,9]].
 * Instrumented Go run of sort-and-merge:
 *   copies + trip: [0,0] [2,4] [6,7] [9,9] [3,6]
 *   sorted:        [0,0] [2,4] [3,6] [6,7] [9,9]
 *   [0,0]: merged empty → new block            merged [0,0]
 *   [2,4]: 2 > 0 → new block                   merged [0,0] [2,4]
 *   [3,6]: 3 ≤ 4, 6 > 4 → end = 6              merged [0,0] [2,6]
 *   [6,7]: 6 ≤ 6, 7 > 6 → end = 7              merged [0,0] [2,7]
 *   [9,9]: 9 > 7 → new block                   merged [0,0] [2,7] [9,9]
 * The caller's ins is unchanged afterwards (the blocks are copies).
 * Grid column c is day c; a block [a, b] covers days a..b.
 */

const days = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const empty = (rows: number) => Array.from({ length: rows }, () => days.map(() => ''));

type Marks = NonNullable<GridFrame['marks']>;

const bar = (r: number, a: number, b: number, tone: Marks[number]['tone']): Marks[number] => ({
  r,
  c: a,
  c2: b,
  tone,
  style: 'fill',
});

const planner: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0–0', '2–4', '6–7', '9–9', 'new', 'res'],
  colLabels: days,
  cells: empty(6),
};

const sorted: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0–0', '2–4', '3–6', '6–7', '9–9', 'res'],
  colLabels: days,
  cells: empty(6),
};

/** The five sorted stretches: checked ones blue, row cur orange, the rest faint (cur −1: all faint). */
const stretches = (cur: number): Marks =>
  [
    [0, 0],
    [2, 4],
    [3, 6],
    [6, 7],
    [9, 9],
  ].map(([a = 0, b = 0], r) => bar(r, a, b, r === cur ? 'orange' : r < cur ? 'blue' : 'faint'));

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-insert-interval',
  solution: {
    approachId: 'sort-and-merge-all-intervals',
    label: 'Sort and merge all intervals',
    file: 'variants/sort-and-merge.go',
  },
  title: 'Insert Interval by sorting it all',
  kicker: 'Drop the new trip in with the rest, sort everything, then glue overlaps',
  steps: [
    {
      id: 'story',
      label: 'The planner',
      title: 'Fit a new trip into the planner',
      tone: 'teal',
      body: [
        'A holiday runs from day 0 to day 9. Your planner already lists busy stretches, in order and never overlapping: days **0–0**, **2–4**, **6–7** and **9–9**.',
        'Now a new trip, days [[orange|3–6]], gets added. Write the planner again, still in order, with every overlapping stretch glued into one.',
      ],
      note: 'Both end days count, and stretches that share a day glue too: 3–6 and 6–7 share day 6.',
      scene: {
        kind: 'story',
        headline: 'Add days 3–6 and tidy the list',
        props: [
          {
            icon: 'calendar',
            label: 'The planner',
            sub: '4 busy stretches',
            tone: 'blue',
            badge: '4',
          },
          { icon: 'ticket', label: 'New trip', sub: 'days 3 to 6', tone: 'orange' },
          { icon: 'book', label: 'Tidy planner', sub: 'sorted, no overlap', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'add', tone: 'faint', dashed: true },
        ],
        footer: 'This time: toss it in, sort it all, then glue.',
      },
    },
    {
      id: 'chart',
      label: 'The chart',
      title: 'The busy days, drawn out',
      tone: 'blue',
      body: [
        'One row per busy stretch, then a row for the [[orange|new trip]], and an empty row, res, for the answer.',
        'The new trip lands on days 3 to 6. It overlaps 2–4 on days 3 and 4, and shares day 6 with 6–7.',
      ],
      note: 'Each column is one day of the holiday.',
      scene: {
        ...planner,
        headline: 'Days 0 to 9',
        frames: [
          {
            hint: 'Busy: 0–0, 2–4, 6–7, 9–9. The new trip, 3–6, is the orange row.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'blue'),
              bar(2, 6, 7, 'blue'),
              bar(3, 9, 9, 'blue'),
              bar(4, 3, 6, 'orange'),
            ],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Three zones, or sort it all?',
      tone: 'pink',
      body: [
        'The main way uses the order the planner already has: one walk, in three zones. Copy the stretches **before** the trip, glue the ones that **touch** it, copy the ones **after**.',
        'This way ignores that order. It [[orange|tosses the trip in]] with the rest, [[purple|sorts everything]] by start again, then glues overlaps, just like Merge Intervals.',
      ],
      note: 'Slower on a sorted planner, but it still works if the old list was a mess.',
      scene: {
        kind: 'cards',
        headline: 'Use the order, or make it again?',
        cards: [
          {
            title: 'Three zones',
            lines: ['copy the ones before', 'glue the ones touching', 'copy the ones after'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Sort and merge',
            lines: ['toss the trip in', 'sort all by start', 'glue overlaps'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow sort and merge.',
      },
    },
    {
      id: 'sort',
      label: 'Toss in, sort',
      title: 'Toss the trip in, then sort by start',
      tone: 'orange',
      body: [
        'Copy the four old stretches and the trip into one new list. The trip goes on the end, out of order.',
        'Sort by start day. Two stretches with the same start would go shorter first, but here every start is different. The trip, starting on day 3, slides into the middle.',
      ],
      note: 'Working on copies means the caller’s planner is never changed.',
      scene: {
        kind: 'array',
        headline: 'Five stretches: start and end days',
        showIndex: false,
        rows: [
          { label: 'start', values: [0, 2, 6, 9, 3] },
          { label: 'end', values: [0, 4, 7, 9, 6] },
        ],
        frames: [
          {
            hint: 'Copies of 0–0, 2–4, 6–7, 9–9, and the trip 3–6 tacked on the end.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' },
              { row: 0, from: 4, tone: 'orange', style: 'fill' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            say: { text: 'starts 0 2 6 9 3: out of order', tone: 'red' },
          },
          {
            hint: 'Sorted by start: 0–0, 2–4, 3–6, 6–7, 9–9. The trip is now third.',
            values: [
              [0, 2, 3, 6, 9],
              [0, 4, 6, 7, 9],
            ],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            say: { text: 'starts 0 2 3 6 9 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'merge',
      label: 'Glue overlaps',
      title: 'Glue, or start a new block',
      tone: 'green',
      body: [
        'Walk the sorted list. If a stretch starts **after** the last block’s end, there is a gap: it becomes a new block. Otherwise it touches, so stretch the block’s end if it reaches farther.',
      ],
      note: 'Top rows: orange = the stretch being checked, blue = already walked. In res, each block keeps its own colour. The trip is row 3–6.',
      scene: {
        ...sorted,
        headline: 'One sorted walk',
        frames: [
          {
            hint: '0–0: merged is empty, so it becomes the first block.',
            marks: [...stretches(0), bar(5, 0, 0, 'blue')],
            board: [
              { label: 'cur', value: '0–0', tone: 'orange' },
              { label: 'merged', value: '[0–0]', tone: 'pink' },
            ],
          },
          {
            hint: '2–4 starts on day 2, after the block’s end, day 0. A gap: new block.',
            marks: [
              ...stretches(1),
              bar(5, 0, 0, 'blue'),
              bar(5, 2, 4, 'orange'),
              { r: 5, c: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'cur', value: '2–4', tone: 'orange' },
              { label: 'test', value: '2 > 0: gap', tone: 'red' },
              { label: 'merged', value: '[0–0] [2–4]', tone: 'pink' },
            ],
          },
          {
            hint: 'The trip 3–6 starts on day 3 ≤ 4: it touches. 6 is farther, so the block becomes 2–6.',
            marks: [...stretches(2), bar(5, 0, 0, 'blue'), bar(5, 2, 6, 'orange')],
            arrows: [{ from: [2, 6], to: [5, 6], tone: 'orange', label: 'end 6' }],
            board: [
              { label: 'cur', value: '3–6', tone: 'orange' },
              { label: 'test', value: '3 ≤ 4: glue', tone: 'green' },
              { label: 'merged', value: '[0–0] [2–6]', tone: 'pink' },
            ],
          },
          {
            hint: '6–7 starts on day 6 ≤ 6: they share day 6. 7 is farther: the block becomes 2–7.',
            marks: [...stretches(3), bar(5, 0, 0, 'blue'), bar(5, 2, 7, 'orange')],
            arrows: [{ from: [3, 7], to: [5, 7], tone: 'orange', label: 'end 7' }],
            board: [
              { label: 'cur', value: '6–7', tone: 'orange' },
              { label: 'test', value: '6 ≤ 6: glue', tone: 'green' },
              { label: 'merged', value: '[0–0] [2–7]', tone: 'pink' },
            ],
            say: { text: 'sharing one day is enough to glue', tone: 'orange' },
          },
          {
            hint: '9–9 starts on day 9, after the block’s end, day 7. A gap: new block.',
            marks: [
              ...stretches(4),
              bar(5, 0, 0, 'blue'),
              bar(5, 2, 7, 'orange'),
              bar(5, 9, 9, 'purple'),
              { r: 5, c: 8, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'cur', value: '9–9', tone: 'orange' },
              { label: 'test', value: '9 > 7: gap', tone: 'red' },
              { label: 'merged', value: '[0–0] [2–7] [9–9]', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The tidy planner',
      tone: 'pink',
      body: [
        'The planner now reads [[blue|0–0]], [[orange|2–7]], [[purple|9–9]]. The trip swallowed 2–4 and 6–7 into one busy stretch.',
        'Days 1 and 8 are still free, and the list is in order with no overlaps.',
      ],
      note: 'Answer: [0, 0], [2, 7], [9, 9]. Same as the three-zone walk.',
      scene: {
        ...sorted,
        headline: 'res = [0–0] [2–7] [9–9]',
        frames: [
          {
            hint: 'The res row: three busy stretches, with free days 1 and 8 between them.',
            marks: [
              ...stretches(-1),
              bar(5, 0, 0, 'blue'),
              bar(5, 2, 7, 'orange'),
              bar(5, 9, 9, 'purple'),
            ],
            board: [{ label: 'answer', value: '[0,0] [2,7] [9,9]', tone: 'pink' }],
            say: { text: 'sorted, then glued ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Which to pick',
      title: 'Sorting again costs extra',
      tone: 'purple',
      body: [
        'Sorting n stretches takes about n log n steps, more than the single walk of the three zones. On a planner that is already sorted, that work is wasted.',
        'But if someone hands you a messy, unsorted planner, the three zones break, and sort and merge still gives the right answer.',
      ],
      note: 'Pick the tool for the input you are promised.',
      scene: {
        kind: 'cards',
        headline: 'Which input, which way?',
        cards: [
          {
            title: 'Sorted planner',
            lines: ['three zones: one walk', 'sorting again is waste'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'calendar',
          },
          {
            title: 'Messy planner',
            lines: ['three zones go wrong', 'sort and merge still works'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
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
        'ordered gets a copy of every stretch plus the trip. sort.Slice orders it by start, then by end. merged is the res row; its last block is the one that grows.',
      ],
      note: 'The copies matter: stretching merged’s last block never edits the caller’s ins.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc insertInterval(ins [][]int, x []int) [][]int {\n\tordered := make([][]int, 0, len(ins)+1)\n\tfor _, interval := range ins {\n\t\tordered = append(ordered, append([]int(nil), interval...))\n\t}\n\tordered = append(ordered, append([]int(nil), x...))\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\tif ordered[left][0] == ordered[right][0] {\n\t\t\treturn ordered[left][1] < ordered[right][1]\n\t\t}\n\t\treturn ordered[left][0] < ordered[right][0]\n\t})\n\tmerged := make([][]int, 0, len(ordered))\n\tfor _, current := range ordered {\n\t\tif len(merged) == 0 || current[0] > merged[len(merged)-1][1] {\n\t\t\tmerged = append(merged, current)\n\t\t\tcontinue\n\t\t}\n\t\tif current[1] > merged[len(merged)-1][1] {\n\t\t\tmerged[len(merged)-1][1] = current[1]\n\t\t}\n\t}\n\treturn merged\n}\n',
        notes: [
          {
            match: 'ordered := make([][]int, 0, len(ins)+1)',
            note: 'room for every stretch plus the trip',
            tone: 'blue',
            role: 'setup',
            why: 'This method ignores that ins is already sorted and simply merges everything — simpler, but O(n log n) instead of O(n).',
          },
          {
            match: 'for _, interval := range ins',
            note: 'each old stretch',
            tone: 'blue',
            role: 'loop',
            why: 'All the booked stretches go into one list.',
          },
          {
            match: 'ordered = append(ordered, append([]int(nil), interval...))',
            note: 'copy each old stretch',
            tone: 'blue',
            role: 'push',
            why: 'Merging rewrites ends in place, so copies keep the caller’s ins unchanged.',
          },
          {
            match: 'ordered = append(ordered, append([]int(nil), x...))',
            note: 'toss the trip in too',
            tone: 'orange',
            role: 'push',
            why: 'The new trip [3,6] is just one more stretch to merge.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool',
            note: 'put all stretches in order',
            tone: 'purple',
            role: 'sort',
            why: 'After sorting, [3,6] lands between [2,4] and [6,7], and overlapping stretches sit side by side.',
          },
          {
            match: 'if ordered[left][0] == ordered[right][0]',
            note: 'same start: shorter one first',
            tone: 'purple',
            role: 'compare',
            why: 'A tie-break keeps the order fixed; merging works either way.',
          },
          {
            match: 'return ordered[left][1] < ordered[right][1]',
            note: 'earlier end first',
            tone: 'purple',
            role: 'compare',
            why: 'Only used when two stretches start on the same day.',
          },
          {
            match: 'return ordered[left][0] < ordered[right][0]',
            note: 'sort by start',
            tone: 'purple',
            role: 'compare',
            why: 'Earlier starts first.',
          },
          {
            match: 'merged := make([][]int, 0, len(ordered))',
            note: 'the merged blocks',
            tone: 'pink',
            role: 'setup',
            why: 'Blocks are built left to right, so only the last one can grow.',
          },
          {
            match: 'for _, current := range ordered',
            note: 'each stretch, left to right',
            tone: 'pink',
            role: 'loop',
            why: 'Each stretch either joins the last block or starts a new one.',
          },
          {
            match: 'if len(merged) == 0 || current[0] > merged[len(merged)-1][1]',
            note: 'first, or a gap: new block',
            tone: 'red',
            role: 'compare',
            why: '[2,4] starts at 2 > 0, past the end of [0,0], so it can’t join.',
          },
          {
            match: 'merged = append(merged, current)',
            note: 'start a new block',
            tone: 'pink',
            role: 'push',
            why: 'It becomes the block later stretches may stretch.',
          },
          {
            match: 'continue',
            note: 'next stretch',
            tone: 'pink',
            role: 'guard',
            why: 'A new block needs no stretching.',
          },
          {
            match: 'if current[1] > merged[len(merged)-1][1]',
            note: 'touching: does it reach farther?',
            tone: 'green',
            role: 'compare',
            why: '[3,6] starts inside [2,4] and ends later, so the block grows.',
          },
          {
            match: 'merged[len(merged)-1][1] = current[1]',
            note: 'stretch the block’s end',
            tone: 'orange',
            role: 'store',
            why: '[2,4] grows to [2,6], then [2,7]; with [0,0] and [9,9] that is the answer.',
          },
          {
            match: 'return merged',
            note: 'the trip folded in',
            tone: 'pink',
            role: 'result',
            why: 'Sorting then merging everything gives [0,0], [2,7], [9,9] — the same as inserting [3,6] by hand.',
          },
        ],
        cost: {
          time: 'sorting n + 1 stretches → O(n log n), then one walk',
          space: 'the copies and the merged list → O(n)',
        },
      },
    },
  ],
};

export default spec;
