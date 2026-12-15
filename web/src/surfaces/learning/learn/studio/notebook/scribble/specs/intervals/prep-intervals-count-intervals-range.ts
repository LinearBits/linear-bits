import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: ins [(5,6), (0,2), (8,9), (1,4), (2,3)] → 9 (seats 0–6 and 8–9).
 * Adding up the lengths gives 3 + 4 + 2 + 2 + 2 = 13: seats 1, 2, 3 are counted
 * more than once. Trace from the catalog solution (Python and Go agree):
 *   sorted by start: (0,2) (1,4) (2,3) (5,6) (8,9)
 *   group i=0: start 0, end 2
 *     j=1 (1,4): 1 <= 2+1 → end 4
 *     j=2 (2,3): 2 <= 4+1 → end stays 4
 *     j=3 (5,6): 5 <= 4+1 → end 6   (seat 5 is right next to seat 4)
 *     j=4 (8,9): 8 > 6+1 → stop.  rangeSum += 6 − 0 + 1 = 7
 *   group i=4: start 8, end 9, j=5 = n → stop. rangeSum += 2 → 9
 * Grid column c is seat c.
 */

const seats = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const blank = () => seats.map(() => '');
const empty = (rows: number) => Array.from({ length: rows }, blank);

type Marks = NonNullable<GridFrame['marks']>;

const bar = (r: number, a: number, b: number, tone: Marks[number]['tone']): Marks[number] => ({
  r,
  c: a,
  c2: b,
  tone,
  style: 'fill',
});

const given: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['5–6', '0–2', '8–9', '1–4', '2–3'],
  colLabels: seats,
  cells: empty(5),
};

const sortedRows = ['0–2', '1–4', '2–3', '5–6', '8–9', 'seen'];

const sorted: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: sortedRows,
  colLabels: seats,
  cells: empty(6),
};

const counted7 = [1, 2, 3, 4, 5, 6, 7, '', '', ''];
const counted9 = [1, 2, 3, 4, 5, 6, 7, '', 8, 9];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-count-intervals-range',
  title: 'How Count Intervals Range works',
  kicker: 'Ten cinema seats, five bookings, and seats that got booked twice',
  steps: [
    {
      id: 'story',
      label: 'The cinema row',
      title: 'How many seats are booked?',
      tone: 'teal',
      body: [
        'A cinema row has ten seats, 0 to 9. Five groups booked a run of seats each: **5–6**, **0–2**, **8–9**, **1–4** and **2–3**. Both end seats count: 1–4 is seats 1, 2, 3 and 4.',
        'Some groups picked the same seats by mistake. How many **different** seats are booked?',
      ],
      note: 'A seat booked by three groups is still just one seat.',
      scene: {
        kind: 'story',
        headline: 'Count each booked seat once',
        props: [
          {
            icon: 'ticket',
            label: 'Five bookings',
            sub: 'runs of seats',
            tone: 'orange',
            badge: '5',
          },
          { icon: 'person', label: 'Double booked', sub: 'some seats twice', tone: 'red' },
          { icon: 'magnifier', label: 'Booked seats', sub: 'how many?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Seats 0 to 9, both end seats included.',
      },
    },
    {
      id: 'bookings',
      label: 'The bookings',
      title: 'Five bookings on the seat chart',
      tone: 'blue',
      body: [
        'One row per booking, in the order they came in. A shaded bar covers the seats that group asked for.',
        'Look down the columns: seats 1, 2 and 3 sit under more than one bar. Seat 2 is under **three**.',
      ],
      note: 'Each column is one seat. Count a column if any bar covers it.',
      scene: {
        ...given,
        headline: 'In the order the bookings came',
        frames: [
          {
            hint: 'Five bookings: 5–6, 0–2, 8–9, 1–4, 2–3.',
            marks: [
              bar(0, 5, 6, 'blue'),
              bar(1, 0, 2, 'blue'),
              bar(2, 8, 9, 'blue'),
              bar(3, 1, 4, 'blue'),
              bar(4, 2, 3, 'blue'),
            ],
          },
          {
            hint: 'Seats 1, 2 and 3 are under two or three bars: booked more than once.',
            marks: [
              bar(0, 5, 6, 'blue'),
              bar(1, 0, 2, 'blue'),
              bar(2, 8, 9, 'blue'),
              bar(3, 1, 4, 'blue'),
              bar(4, 2, 3, 'blue'),
              { r: 1, c: 1, r2: 4, c2: 3, tone: 'red', style: 'ring' },
            ],
            say: { text: 'seat 2 sits under three bars', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'add-up',
      label: 'Just add them up?',
      title: 'Adding the lengths counts twice',
      tone: 'pink',
      body: [
        'The obvious idea: add up each booking’s length. 3 + 4 + 2 + 2 + 2 = [[red|13]]. But there are only ten seats, and seat 7 is empty!',
        'Seats booked twice were counted twice. Better: first [[green|glue overlapping bookings into blocks]], then add up the blocks.',
      ],
      note: 'Seat 1 counted 2 times, seat 2 three times, seat 3 two times: 4 extra counts. 13 − 4 = 9.',
      scene: {
        kind: 'cards',
        headline: 'Add the lengths, or glue first?',
        cards: [
          {
            title: 'Add lengths',
            lines: ['3 + 4 + 2 + 2 + 2', 'shared seats count twice', 'more than is there'],
            value: '13 ✗',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Glue, then add',
            lines: [
              'glue overlaps into blocks',
              'each block: end − start + 1',
              'each seat counted once',
            ],
            value: '9 ✓',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'next-door',
      label: 'Next door glues',
      title: 'Next-door seats join the block',
      tone: 'orange',
      body: [
        'Sort the bookings by first seat. A booking joins the current block if it starts **inside** the block, or right **next door**: seat end + 1.',
        'Seats 1–4 and 5–6 share no seat, yet no empty seat sits between them. Seats 0 to 6 are one solid block. So the test is [[orange|start ≤ end + 1]].',
      ],
      note: 'Whole seats only: a block ending at seat 4 and one starting at seat 5 leave no gap.',
      scene: {
        ...sorted,
        headline: 'Sorted by first seat',
        frames: [
          {
            hint: 'Sorted: 0–2, 1–4, 2–3, 5–6, 8–9. The seen row will show the booked seats.',
            marks: [
              bar(0, 0, 2, 'faint'),
              bar(1, 1, 4, 'faint'),
              bar(2, 2, 3, 'faint'),
              bar(3, 5, 6, 'faint'),
              bar(4, 8, 9, 'faint'),
            ],
          },
          {
            hint: '1–4 ends at seat 4. 5–6 starts at seat 5 = 4 + 1: next door, no gap.',
            marks: [
              bar(0, 0, 2, 'faint'),
              bar(1, 1, 4, 'blue'),
              bar(2, 2, 3, 'faint'),
              bar(3, 5, 6, 'orange'),
              bar(4, 8, 9, 'faint'),
            ],
            arrows: [{ from: [1, 4], to: [3, 5], tone: 'orange', label: '5 ≤ 4+1' }],
            say: { text: 'no empty seat between 4 and 5', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The sweep',
      title: 'Grow a block, then count it',
      tone: 'green',
      body: [
        'Take the first booking as a block: start and end. Keep pulling in the next booking while it starts at or before end + 1, pushing end out when it reaches farther.',
        'When the next booking is too far, the block is done: it has [[green|end − start + 1]] seats. Add that to sum and start a new block there.',
      ],
      note: 'The seen row numbers each booked seat as its block is counted.',
      scene: {
        ...sorted,
        headline: 'Pull bookings in while they touch',
        frames: [
          {
            hint: 'Block starts with 0–2: start = 0, end = 2. Nothing counted yet.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'faint'),
              bar(2, 2, 3, 'faint'),
              bar(3, 5, 6, 'faint'),
              bar(4, 8, 9, 'faint'),
              { r: 5, c: 0, c2: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '2', tone: 'blue' },
              { label: 'sum', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '1–4 starts at 1 ≤ 2 + 1: pull it in. It reaches seat 4, so end = 4.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'orange'),
              bar(2, 2, 3, 'faint'),
              bar(3, 5, 6, 'faint'),
              bar(4, 8, 9, 'faint'),
              { r: 5, c: 0, c2: 4, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '4', tone: 'blue' },
              { label: 'sum', value: '0', tone: 'pink' },
              { label: 'test', value: '1 ≤ 2+1 ✓', tone: 'orange' },
            ],
          },
          {
            hint: '2–3 starts at 2 ≤ 4 + 1: pull it in. It ends at 3, inside the block: end stays 4.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'blue'),
              bar(2, 2, 3, 'orange'),
              bar(3, 5, 6, 'faint'),
              bar(4, 8, 9, 'faint'),
              { r: 5, c: 0, c2: 4, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '4', tone: 'blue' },
              { label: 'sum', value: '0', tone: 'pink' },
              { label: 'test', value: '2 ≤ 4+1 ✓', tone: 'orange' },
            ],
          },
          {
            hint: '5–6 starts at 5 ≤ 4 + 1: next door, pull it in. end = 6.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'blue'),
              bar(2, 2, 3, 'blue'),
              bar(3, 5, 6, 'orange'),
              bar(4, 8, 9, 'faint'),
              { r: 5, c: 0, c2: 6, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '6', tone: 'blue' },
              { label: 'sum', value: '0', tone: 'pink' },
              { label: 'test', value: '5 ≤ 4+1 ✓', tone: 'orange' },
            ],
          },
          {
            hint: '8–9 starts at 8, past 6 + 1: seat 7 is empty. Block done: 6 − 0 + 1 = 7 seats.',
            values: [...empty(5), counted7],
            fresh: true,
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'blue'),
              bar(2, 2, 3, 'blue'),
              bar(3, 5, 6, 'blue'),
              bar(4, 8, 9, 'orange'),
              bar(5, 0, 6, 'green'),
              { r: 5, c: 7, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '6', tone: 'blue' },
              { label: 'sum', value: '7', tone: 'pink' },
              { label: 'test', value: '8 ≤ 6+1 ✗', tone: 'red' },
            ],
            say: { text: 'gap at seat 7: count the block, 7 seats', tone: 'green' },
          },
          {
            hint: 'New block 8–9. No bookings left, so it is done: 9 − 8 + 1 = 2 seats. sum = 9.',
            values: [...empty(5), counted9],
            fresh: true,
            marks: [
              bar(0, 0, 2, 'faint'),
              bar(1, 1, 4, 'faint'),
              bar(2, 2, 3, 'faint'),
              bar(3, 5, 6, 'faint'),
              bar(4, 8, 9, 'purple'),
              bar(5, 0, 6, 'green'),
              bar(5, 8, 9, 'green'),
            ],
            board: [
              { label: 'start', value: '8', tone: 'purple' },
              { label: 'end', value: '9', tone: 'purple' },
              { label: 'sum', value: '7 + 2 = 9', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Nine booked seats',
      tone: 'pink',
      body: [
        'Two blocks: seats [[green|0 to 6]] (7 seats) and seats [[green|8 to 9]] (2 seats). Only seat 7 is free.',
        '7 + 2 = **9** different seats, not 13. Every seat was counted exactly once.',
      ],
      note: 'Answer: 9.',
      scene: {
        ...sorted,
        headline: '7 + 2 = 9 seats',
        cells: [...empty(5), counted9],
        frames: [
          {
            hint: 'The seen row numbers the booked seats 1 to 9. Seat 7 stays empty.',
            marks: [
              bar(0, 0, 2, 'faint'),
              bar(1, 1, 4, 'faint'),
              bar(2, 2, 3, 'faint'),
              bar(3, 5, 6, 'faint'),
              bar(4, 8, 9, 'faint'),
              bar(5, 0, 6, 'green'),
              bar(5, 8, 9, 'green'),
            ],
            board: [{ label: 'answer', value: '9', tone: 'pink' }],
            say: { text: 'each seat counted once ✓', tone: 'green' },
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
        'The copy is sorted by Start. The outer loop starts a block at booking i; the inner loop pulls in booking j while it touches. Then the block’s seats go into rangeSum, and i jumps to j.',
      ],
      note: 'Sorting a copy leaves the caller’s list untouched.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype Interval struct {\n\tStart, End int\n}\n\nfunc countRange(ins []Interval) int {\n\tif len(ins) == 0 {\n\t\treturn 0\n\t}\n\tsorted := make([]Interval, len(ins))\n\tcopy(sorted, ins)\n\tsort.Slice(sorted, func(i, j int) bool {\n\t\treturn sorted[i].Start < sorted[j].Start\n\t})\n\trangeSum := 0\n\ti := 0\n\tfor i < len(sorted) {\n\t\tstart := sorted[i].Start\n\t\tend := sorted[i].End\n\t\tj := i + 1\n\t\tfor j < len(sorted) && sorted[j].Start <= end+1 {\n\t\t\tif sorted[j].End > end {\n\t\t\t\tend = sorted[j].End\n\t\t\t}\n\t\t\tj++\n\t\t}\n\t\trangeSum += end - start + 1\n\t\ti = j\n\t}\n\treturn rangeSum\n}\n',
        notes: [
          {
            match: 'if len(ins) == 0',
            note: 'no bookings, no seats',
            tone: 'red',
            role: 'guard',
            why: 'With nothing booked the answer is 0, and the loop below needs at least one booking.',
          },
          {
            match: 'return 0',
            note: 'zero seats booked',
            tone: 'red',
            role: 'result',
            why: 'An empty list books no seats.',
          },
          {
            match: 'sorted := make',
            note: 'a copy to sort',
            tone: 'orange',
            role: 'setup',
            why: 'Sorting a copy leaves the caller’s list of bookings untouched.',
          },
          {
            match: 'copy(sorted, ins)',
            note: 'fill the copy',
            tone: 'orange',
            role: 'setup',
            why: 'The copy holds the same five bookings.',
          },
          {
            match: 'sort.Slice(sorted',
            note: 'line the bookings up…',
            tone: 'orange',
            role: 'sort',
            why: 'Sorted by first seat, each booking can only join the block being grown.',
          },
          {
            match: 'return sorted[i].Start < sorted[j].Start',
            note: 'sort by first seat',
            tone: 'orange',
            role: 'sort',
            why: 'The order becomes 0–2, 1–4, 2–3, 5–6, 8–9.',
          },
          {
            match: 'rangeSum := 0',
            note: 'seats counted so far',
            tone: 'green',
            role: 'setup',
            why: 'Each finished block adds its seats here, exactly once.',
          },
          {
            match: 'i := 0',
            note: 'the first booking of a block',
            tone: 'purple',
            role: 'setup',
            why: 'i marks where the next block begins.',
          },
          {
            match: 'for i < len(sorted)',
            note: 'one block at a time',
            tone: 'purple',
            role: 'loop',
            why: 'Each pass grows one block and jumps past all the bookings it swallowed.',
          },
          {
            match: 'start := sorted[i].Start',
            note: 'a new block begins',
            tone: 'blue',
            role: 'setup',
            why: 'The block starts at its first booking’s first seat.',
          },
          {
            match: 'end := sorted[i].End',
            note: '…and ends at its last seat',
            tone: 'blue',
            role: 'setup',
            why: 'end grows as more bookings join.',
          },
          {
            match: 'j := i + 1',
            note: 'the next booking to try',
            tone: 'orange',
            role: 'setup',
            why: 'Bookings after i are pulled in one at a time.',
          },
          {
            match: 'sorted[j].Start <= end+1',
            note: 'inside or next door: pull it in',
            tone: 'orange',
            role: 'loop',
            why: '1–4 and 5–6 share no seat but no empty seat sits between, so 0–6 is one solid block.',
          },
          {
            match: 'if sorted[j].End > end',
            note: 'reaches farther?',
            tone: 'blue',
            role: 'compare',
            why: 'A booking inside the block, like 2–3, doesn’t move the end.',
          },
          {
            match: 'end = sorted[j].End',
            note: 'reaches farther: push end out',
            tone: 'blue',
            role: 'update',
            why: 'The block grows from 0–2 to 0–4, then 0–6.',
          },
          {
            match: 'j++',
            note: 'try the next booking',
            tone: 'orange',
            role: 'move',
            why: 'Keep pulling bookings in until one is too far away.',
          },
          {
            match: 'rangeSum += end - start + 1',
            note: 'count the finished block',
            tone: 'green',
            role: 'update',
            why: 'Both end seats count: 0–6 is 7 seats, 8–9 is 2.',
          },
          {
            match: 'i = j',
            note: 'next block starts at the gap',
            tone: 'purple',
            role: 'move',
            why: 'Every booking before j is already inside the block just counted.',
          },
          {
            match: 'return rangeSum',
            note: 'every booked seat, once',
            tone: 'pink',
            role: 'result',
            why: '7 + 2 = [[pink|9]] different seats, not 13.',
          },
        ],
        cost: {
          time: 'sorting n bookings → O(n log n), then one sweep',
          space: 'the sorted copy → O(n)',
        },
      },
    },
  ],
};

export default spec;
