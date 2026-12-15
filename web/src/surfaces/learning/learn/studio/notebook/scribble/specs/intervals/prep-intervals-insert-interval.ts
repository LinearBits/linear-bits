import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: ins [[0,0], [2,4], [6,7], [9,9]], x = [3,6] → [[0,0], [2,7], [9,9]].
 * Trace from the catalog solution (Python and Go agree):
 *   copy before: [0,0] ends 0 < 3 → res = [[0,0]];  [2,4] ends 4, not < 3 → stop
 *   start, end = 3, 6
 *   absorb [2,4]: 2 <= 6 → start = 2, end stays 6
 *   absorb [6,7]: 6 <= 6 (touching) → end = 7
 *   [9,9]: 9 > 7 → stop. res = [[0,0], [2,7]]
 *   copy after: [9,9] → res = [[0,0], [2,7], [9,9]]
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

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-insert-interval',
  title: 'How Insert Interval works',
  kicker: 'A holiday planner, one new trip, and busy days that glue together',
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
        footer: 'The old list is sorted already. Use that!',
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
      id: 'two-ways',
      label: 'Two ways',
      title: 'Re-sort everything, or one pass?',
      tone: 'pink',
      body: [
        'The obvious way: drop the new trip into the list, sort it all again, then merge overlaps. Sorting costs n log n, and we throw away the order we already had.',
        'The smart way: walk the sorted list once, in [[blue|three zones]]: stretches wholly **before** the trip, stretches that **touch** it, and stretches wholly **after** it.',
      ],
      note: 'Because the list is sorted, the three zones come one after another, never mixed.',
      scene: {
        kind: 'cards',
        headline: 'Use the order you already have',
        cards: [
          {
            title: 'Re-sort',
            lines: ['add the trip to the list', 'sort everything again', 'then merge overlaps'],
            value: 'n log n',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Three zones',
            lines: ['copy the ones before', 'glue the ones touching', 'copy the ones after'],
            value: '1 pass',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'zones',
      label: 'Three zones',
      title: 'Before, touching, after',
      tone: 'orange',
      body: [
        '[[blue|Before]]: the stretch ends before the trip starts (end < 3). [[orange|Touching]]: it starts on or before the trip’s end, so they meet. [[purple|After]]: everything left over.',
        'The “trip’s end” can grow while we glue, so the touching test uses the **current** end.',
      ],
      note: 'Here 0–0 is before, 2–4 and 6–7 touch, and 9–9 is after.',
      scene: {
        ...planner,
        headline: 'Each old stretch falls into one zone',
        frames: [
          {
            hint: 'Blue: before the trip. Orange: touching it. Purple: after it.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'orange'),
              bar(2, 6, 7, 'orange'),
              bar(3, 9, 9, 'purple'),
              bar(4, 3, 6, 'orange'),
            ],
            board: [
              { label: 'before', value: '0–0', tone: 'blue' },
              { label: 'touching', value: '2–4, 6–7', tone: 'orange' },
              { label: 'after', value: '9–9', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The walk',
      title: 'Copy, glue, copy',
      tone: 'green',
      body: [
        'Copy stretches into res while they end before the trip starts. Then glue: while a stretch starts at or before end, stretch start and end to cover it. Write the glued block, then copy the rest.',
      ],
      note: 'start and end begin as the trip, 3–6, and only ever grow.',
      scene: {
        ...planner,
        headline: 'One pass, left to right',
        frames: [
          {
            hint: 'Start: res is empty. i points at the first stretch, 0–0.',
            marks: [
              { r: 0, c: 0, tone: 'ink', style: 'ring' },
              bar(0, 0, 0, 'faint'),
              bar(1, 2, 4, 'faint'),
              bar(2, 6, 7, 'faint'),
              bar(3, 9, 9, 'faint'),
              bar(4, 3, 6, 'orange'),
            ],
            board: [
              { label: 'trip', value: '3–6', tone: 'orange' },
              { label: 'res', value: '[ ]', tone: 'pink' },
            ],
          },
          {
            hint: '0–0 ends at 0, and 0 < 3: wholly before the trip. Copy it into res.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'faint'),
              bar(2, 6, 7, 'faint'),
              bar(3, 9, 9, 'faint'),
              bar(4, 3, 6, 'orange'),
              bar(5, 0, 0, 'blue'),
            ],
            board: [
              { label: 'test', value: '0 < 3 ✓', tone: 'blue' },
              { label: 'res', value: '[0–0]', tone: 'pink' },
            ],
          },
          {
            hint: '2–4 ends at 4, not before 3. Stop copying. start, end = 3, 6.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'faint'),
              { r: 1, c: 2, c2: 4, tone: 'orange', style: 'ring' },
              bar(2, 6, 7, 'faint'),
              bar(3, 9, 9, 'faint'),
              bar(4, 3, 6, 'orange'),
              bar(5, 0, 0, 'blue'),
            ],
            board: [
              { label: 'test', value: '4 < 3 ✗', tone: 'red' },
              { label: 'start, end', value: '3, 6', tone: 'orange' },
              { label: 'res', value: '[0–0]', tone: 'pink' },
            ],
          },
          {
            hint: '2–4 starts at 2 ≤ 6: glue it. 2 is earlier than 3, so start = 2. end stays 6.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'orange'),
              bar(2, 6, 7, 'faint'),
              bar(3, 9, 9, 'faint'),
              bar(4, 2, 6, 'orange'),
              bar(5, 0, 0, 'blue'),
            ],
            arrows: [{ from: [1, 2], to: [4, 2], tone: 'orange', label: 'start 2' }],
            board: [
              { label: 'test', value: '2 ≤ 6 ✓', tone: 'orange' },
              { label: 'start, end', value: '2, 6', tone: 'orange' },
              { label: 'res', value: '[0–0]', tone: 'pink' },
            ],
          },
          {
            hint: '6–7 starts at 6 ≤ 6: they share day 6, glue it. 7 is later than 6, so end = 7.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'orange'),
              bar(2, 6, 7, 'orange'),
              bar(3, 9, 9, 'faint'),
              bar(4, 2, 7, 'orange'),
              bar(5, 0, 0, 'blue'),
            ],
            arrows: [{ from: [2, 7], to: [4, 7], tone: 'orange', label: 'end 7' }],
            board: [
              { label: 'test', value: '6 ≤ 6 ✓', tone: 'orange' },
              { label: 'start, end', value: '2, 7', tone: 'orange' },
              { label: 'res', value: '[0–0]', tone: 'pink' },
            ],
            say: { text: 'sharing one day is enough to glue', tone: 'orange' },
          },
          {
            hint: '9–9 starts at 9, after end 7: it doesn’t touch. Write the glued block 2–7.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'orange'),
              bar(2, 6, 7, 'orange'),
              { r: 3, c: 9, tone: 'purple', style: 'ring' },
              bar(4, 2, 7, 'orange'),
              bar(5, 0, 0, 'blue'),
              bar(5, 2, 7, 'orange'),
            ],
            board: [
              { label: 'test', value: '9 ≤ 7 ✗', tone: 'red' },
              { label: 'start, end', value: '2, 7', tone: 'orange' },
              { label: 'res', value: '[0–0] [2–7]', tone: 'pink' },
            ],
          },
          {
            hint: 'Everything left is after the trip: copy 9–9 as it is. Done.',
            marks: [
              bar(0, 0, 0, 'blue'),
              bar(1, 2, 4, 'orange'),
              bar(2, 6, 7, 'orange'),
              bar(3, 9, 9, 'purple'),
              bar(4, 2, 7, 'orange'),
              bar(5, 0, 0, 'blue'),
              bar(5, 2, 7, 'orange'),
              bar(5, 9, 9, 'purple'),
            ],
            board: [{ label: 'res', value: '[0–0] [2–7] [9–9]', tone: 'pink' }],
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
        'Days 1 and 8 are still free, and the list is still in order with no overlaps.',
      ],
      note: 'Answer: [0, 0], [2, 7], [9, 9].',
      scene: {
        ...planner,
        headline: 'res = [0–0] [2–7] [9–9]',
        frames: [
          {
            hint: 'The res row: three busy stretches, with free days 1 and 8 between them.',
            marks: [
              bar(0, 0, 0, 'faint'),
              bar(1, 2, 4, 'faint'),
              bar(2, 6, 7, 'faint'),
              bar(3, 9, 9, 'faint'),
              bar(4, 3, 6, 'faint'),
              bar(5, 0, 0, 'blue'),
              bar(5, 2, 7, 'orange'),
              bar(5, 9, 9, 'purple'),
            ],
            board: [{ label: 'answer', value: '[0,0] [2,7] [9,9]', tone: 'pink' }],
            say: { text: 'one pass, never re-sorted ✓', tone: 'green' },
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
        'Three loops, one for each zone, all sharing the same i, so the list is walked only once. start and end are the orange block that grows while gluing.',
      ],
      note: 'res gets room for len(ins)+1 stretches: at most every old one plus the trip.',
      scene: {
        kind: 'code',
        code: 'func insertInterval(ins [][]int, x []int) [][]int {\n\tres := make([][]int, 0, len(ins)+1)\n\ti := 0\n\tfor i < len(ins) && ins[i][1] < x[0] {\n\t\tres = append(res, ins[i])\n\t\ti++\n\t}\n\tstart, end := x[0], x[1]\n\tfor i < len(ins) && ins[i][0] <= end {\n\t\tif ins[i][0] < start {\n\t\t\tstart = ins[i][0]\n\t\t}\n\t\tif ins[i][1] > end {\n\t\t\tend = ins[i][1]\n\t\t}\n\t\ti++\n\t}\n\tres = append(res, []int{start, end})\n\tfor i < len(ins) {\n\t\tres = append(res, ins[i])\n\t\ti++\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'res := make',
            note: 'the new planner',
            tone: 'pink',
            role: 'setup',
            why: 'At most one more stretch than before, so the room is set aside up front.',
          },
          {
            match: 'i := 0',
            note: 'one finger walks the planner',
            tone: 'blue',
            role: 'setup',
            why: 'The same finger moves through all three zones: before, touching, after.',
          },
          {
            match: 'ins[i][1] < x[0]',
            note: 'ends before the trip: copy',
            tone: 'blue',
            role: 'loop',
            why: 'Stretch 0–0 ends before day 3, so the trip can’t touch it.',
          },
          {
            match: 'res = append(res, ins[i])',
            note: 'copy it as it is',
            tone: 'blue',
            role: 'push',
            why: 'Stretches before the trip stay exactly the same.',
          },
          {
            match: 'i++',
            note: 'next stretch',
            tone: 'blue',
            role: 'move',
            why: 'Keep copying until a stretch reaches the trip.',
          },
          {
            match: 'start, end := x[0], x[1]',
            note: 'the glued block starts as the trip',
            tone: 'orange',
            role: 'setup',
            why: 'The trip 3–6 is the seed that touching stretches glue onto.',
          },
          {
            match: 'ins[i][0] <= end',
            note: 'starts by our end: it touches',
            tone: 'orange',
            role: 'loop',
            why: '6–7 starts on day 6, the block’s current end — touching counts. The end can grow while gluing.',
          },
          {
            match: 'if ins[i][0] < start',
            note: 'starts earlier than the block?',
            tone: 'orange',
            role: 'compare',
            why: '2–4 starts on day 2, before the trip’s day 3.',
          },
          {
            match: 'start = ins[i][0]',
            note: 'reach back earlier',
            tone: 'orange',
            role: 'update',
            why: 'The block now starts on day 2.',
          },
          {
            match: 'if ins[i][1] > end',
            note: 'ends later than the block?',
            tone: 'orange',
            role: 'compare',
            why: '6–7 ends on day 7, after the trip’s day 6.',
          },
          {
            match: 'end = ins[i][1]',
            note: 'reach on later',
            tone: 'orange',
            role: 'update',
            why: 'The block now ends on day 7.',
          },
          {
            match: 'i++',
            note: 'next stretch',
            tone: 'orange',
            role: 'move',
            why: 'Keep gluing until a stretch starts after the block ends.',
          },
          {
            match: 'res = append(res, []int{start, end})',
            note: 'write the glued block',
            tone: 'pink',
            role: 'push',
            why: 'One busy stretch 2–7 replaces 2–4, the trip and 6–7.',
          },
          {
            match: 'for i < len(ins) {',
            note: 'the rest come after: copy',
            tone: 'purple',
            role: 'loop',
            why: 'Everything left starts after the block ends, so it stays as it is.',
          },
          {
            match: 'res = append(res, ins[i])',
            note: 'copy it as it is',
            tone: 'purple',
            role: 'push',
            why: '9–9 is copied unchanged.',
          },
          {
            match: 'i++',
            note: 'next stretch',
            tone: 'purple',
            role: 'move',
            why: 'Until the planner runs out.',
          },
          {
            match: 'return res',
            note: 'the tidy planner',
            tone: 'pink',
            role: 'result',
            why: '[[blue|0–0]], [[orange|2–7]], [[purple|9–9]] — still in order, no overlaps.',
          },
        ],
        cost: {
          time: 'each stretch is looked at once → O(n)',
          space: 'the new list → O(n)',
        },
      },
    },
  ],
};

export default spec;
