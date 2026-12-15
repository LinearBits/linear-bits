import type { ArrayFrame, GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: meetings [5,8] [1,3] [3,5] [9,10] [7,9] → false.
 * Instrumented variant:
 *   starts [5, 1, 3, 9, 7] → sorted [1, 3, 5, 7, 9]
 *   ends   [8, 3, 5, 10, 9] → sorted [3, 5, 8, 9, 10]
 *   index 1: 3 < ends[0] 3? no · index 2: 5 < ends[1] 5? no
 *   index 3: 7 < ends[2] 8? yes → return false (index 4 never checked)
 * Mixed-pairs case (why splitting is safe): [1,10] [2,3]
 *   starts [1, 2], ends [10, 3] → sorted [3, 10]; index 1: 2 < 3 → false (correct: 2-3 is inside 1-10)
 * Grid: one row per meeting (sorted by start), column c is the hour from c to c + 1.
 */

const labels = ['1-3', '3-5', '5-8', '7-9', '9-10'];
const none = ['', '', '', '', '', '', '', '', '', ''];
const cells = [none, none, none, none, none];
const hours = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
/** Columns each sorted meeting covers: [first hour, last hour]. */
const span: [number, number][] = [
  [1, 2],
  [3, 4],
  [5, 7],
  [7, 8],
  [9, 9],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const bar = (r: number, tone: Mark['tone']): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style: 'fill',
});

const starts = [1, 3, 5, 7, 9];
const ends = [3, 5, 8, 9, 10];

type Pointer = NonNullable<ArrayFrame['pointers']>[number];
const at = (index: number): Pointer[] => [
  { row: 0, at: index, label: 'index', tone: 'blue' },
  { row: 1, at: index - 1, label: 'prev', tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-schedule-meetings',
  solution: {
    approachId: 'separate-start-end-sweep',
    label: 'Separate start/end sweep',
    file: 'variants/start-end-sweep.go',
  },
  title: 'Schedule Meetings by split lists',
  kicker: 'Pull every meeting apart, sort starts and ends, and count who is still in',
  steps: [
    {
      id: 'story',
      label: 'Five invitations',
      title: 'Can you go to every meeting?',
      tone: 'teal',
      body: [
        'Your diary has five invitations: hours 5–8, 1–3, 3–5, 9–10 and 7–9. You can only be in one meeting at a time.',
        'Can you go to **all** of them? Leaving one meeting at 3 and walking into the next at 3 is fine.',
      ],
      note: 'Answer true if no two meetings overlap, false if any two do.',
      scene: {
        kind: 'story',
        headline: 'All five, with no clash?',
        props: [
          {
            icon: 'envelope',
            label: '5 invitations',
            sub: 'start–end hours',
            tone: 'blue',
            badge: '5',
          },
          { icon: 'person', label: 'Just you', sub: 'one place at once', tone: 'orange' },
          { icon: 'calendar', label: 'All fit?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: split each meeting into a start and an end.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep the pairs, or split them?',
      tone: 'pink',
      body: [
        'The main way keeps each meeting’s start and end together, sorts the meetings by start, and checks each one against the meeting just before it.',
        'This way pulls every meeting apart: all the [[blue|starts]] go in one list, all the [[orange|ends]] in another, and each list is sorted **on its own**. Then each start is compared with the end one place to its left.',
      ],
      note: 'Both cost O(n log n) to sort and O(n) for the lists. This way never needs to know which end belongs to which start.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to look for a clash',
        cards: [
          {
            title: 'Sort meetings',
            lines: ['sort by start, keep pairs', 'each vs the one before', 'the main way'],
            value: 'n log n',
            tone: 'blue',
            icon: 'calendar',
          },
          {
            title: 'Split and sort',
            lines: ['starts sorted alone', 'ends sorted alone', 'start i vs end i − 1'],
            value: 'n log n',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the split lists.',
      },
    },
    {
      id: 'count',
      label: 'Who is still in?',
      title: 'Begun minus over: how many are on?',
      tone: 'orange',
      body: [
        'Stand at the moment a meeting starts and count: how many meetings have [[blue|begun]], and how many are [[orange|over]]? Begun minus over is how many you would have to sit in. More than 1 is a clash.',
        'With both lists sorted, the code does this count by looking at just **one** end time.',
      ],
      note: 'At starts[index], index + 1 meetings have begun. At least index are over exactly when ends[index − 1] is at or before that start.',
      scene: {
        kind: 'array',
        headline: 'Hour 5: begun vs over',
        rows: [
          { label: 'starts', values: starts },
          { label: 'ends', values: ends },
        ],
        frames: [
          {
            hint: 'Start: both lists sorted. Stand at hour 5, when the third meeting starts.',
            pointers: [{ row: 0, at: 2, label: 'now', tone: 'blue' }],
          },
          {
            hint: 'Begun by hour 5: the starts 1, 3 and 5. That is 3 meetings.',
            pointers: [{ row: 0, at: 2, label: 'now', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [{ label: 'begun', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Over by hour 5: the ends 3 and 5. That is 2, so only 3 − 2 = 1 meeting is on.',
            pointers: [{ row: 0, at: 2, label: 'now', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'begun', value: '3', tone: 'blue' },
              { label: 'over', value: '2', tone: 'orange' },
              { label: 'on now', value: '1 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'One check says it: ends[1] = 5 is at or before starts[2] = 5, so 2 are over.',
            pointers: at(2),
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [1, 1], to: [0, 2], tone: 'green' }],
            board: [{ label: 'check', value: 'start < prev end?', tone: 'green' }],
            say: { text: 'start i vs end i − 1 is the whole test', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Split and sort',
      title: 'Two lists, each sorted by itself',
      tone: 'blue',
      body: [
        'Copy every start into one list and every end into another. Then sort **each list on its own**.',
        'After that, a column is no longer one meeting. That is fine: the count only needs to know how many have begun and how many are over.',
      ],
      note: 'Here every end happens to land back under its own start. That is luck; the next steps show why mixed-up pairs do no harm.',
      scene: {
        kind: 'array',
        headline: 'Sort the starts, then the ends',
        rows: [
          { label: 'starts', values: [5, 1, 3, 9, 7] },
          { label: 'ends', values: [8, 3, 5, 10, 9] },
        ],
        frames: [
          {
            hint: 'Start: the times copied in diary order: 5-8, 1-3, 3-5, 9-10, 7-9.',
          },
          {
            hint: 'sort.Ints(starts): 1, 3, 5, 7, 9. The ends row has not moved yet.',
            values: [
              [1, 3, 5, 7, 9],
              [8, 3, 5, 10, 9],
            ],
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'sort.Ints(ends): 3, 5, 8, 9, 10. Two separate sorted lists.',
            values: [starts, ends],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'orange', style: 'fill' },
            ],
            say: { text: 'starts go up, ends go up', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the starts',
      title: 'Start before the end on its left?',
      tone: 'green',
      body: [
        'Begin at the second start. Compare it with the end one place to its left. If the start is [[red|smaller]], not enough meetings are over: two are on at once, so answer false.',
        'Equal is [[green|fine]]: a meeting that ends at 3 is over when the next one starts at 3.',
      ],
      note: 'The test is starts[index] < ends[index − 1]. 3 < 3 is false, so touching meetings pass.',
      scene: {
        kind: 'array',
        headline: 'Clash if start < the end on its left',
        rows: [
          { label: 'starts', values: starts },
          { label: 'ends', values: ends },
        ],
        frames: [
          {
            hint: 'Start: index = 1. Each start is compared with the end one place to its left.',
            pointers: at(1),
          },
          {
            hint: 'starts[1] = 3 vs ends[0] = 3. 3 < 3? No: by hour 3 one meeting is over. OK.',
            pointers: at(1),
            marks: [{ row: 0, from: 1, tone: 'green', style: 'done' }],
            links: [{ from: [1, 0], to: [0, 1], tone: 'green' }],
            board: [{ label: 'index 1', value: '3 < 3? no', tone: 'green' }],
          },
          {
            hint: 'starts[2] = 5 vs ends[1] = 5. 5 < 5? No. OK.',
            pointers: at(2),
            marks: [{ row: 0, from: 1, to: 2, tone: 'green', style: 'done' }],
            links: [{ from: [1, 1], to: [0, 2], tone: 'green' }],
            board: [{ label: 'index 2', value: '5 < 5? no', tone: 'green' }],
          },
          {
            hint: 'starts[3] = 7 vs ends[2] = 8. 7 < 8? Yes: 4 have begun, only 2 are over.',
            pointers: at(3),
            marks: [
              { row: 0, from: 1, to: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [1, 2], to: [0, 3], tone: 'red' }],
            board: [
              { label: 'index 3', value: '7 < 8? yes', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'pink' },
            ],
            say: { text: 'return false: the start 9 is never looked at', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'mixed',
      label: 'Mixed-up pairs',
      title: 'Broken pairs still give the right answer',
      tone: 'purple',
      body: [
        'Splitting breaks meetings apart. Can that fool the test? Try two meetings, 1–10 and 2–3, where 2–3 sits [[purple|inside]] 1–10.',
        'After sorting, the end 3 sits under the start 1, though it belongs to 2–3. The test still says false, and it is right: at hour 2 two meetings have begun and none is over.',
      ],
      note: 'If no meetings clash, the ends come out in the same order as the starts anyway. Pairs only get mixed up when there is already a clash.',
      scene: {
        kind: 'array',
        headline: 'Meetings 1-10 and 2-3',
        rows: [
          { label: 'starts', values: [1, 2] },
          { label: 'ends', values: [10, 3] },
        ],
        frames: [
          {
            hint: 'Start: 1-10 and 2-3 copied in order. Each column is still one meeting.',
          },
          {
            hint: 'Sort each list: ends become 3, 10. The 3 now sits under 1, but it is 2-3’s end.',
            values: [
              [1, 2],
              [3, 10],
            ],
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
            say: { text: 'the pairs are mixed up now', tone: 'purple' },
          },
          {
            hint: 'starts[1] = 2 vs ends[0] = 3. 2 < 3? Yes: false. By hour 2, none is over yet.',
            pointers: at(1),
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [1, 0], to: [0, 1], tone: 'red' }],
            board: [
              { label: 'begun', value: '2', tone: 'blue' },
              { label: 'over', value: '0', tone: 'orange' },
              { label: 'answer', value: 'false ✓', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two meetings are on at hour 7',
      tone: 'pink',
      body: [
        'At hour 7 four meetings have begun but only two are over, so you would be in two at once. The answer is **false**.',
        'On the hour line those two are [[red|5-8 and 7-9]]. The split lists only know that two clash, not which two.',
      ],
      note: 'Answer: false. The touching pairs 1-3 / 3-5 and 3-5 / 5-8 were never a problem.',
      scene: {
        kind: 'grid',
        headline: 'Hour 7: two meetings at once',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: '1-3 and 3-5 are over by hour 7, but 5-8 is still on when 7-9 begins.',
            marks: [
              bar(0, 'faint'),
              bar(1, 'faint'),
              bar(2, 'red'),
              bar(3, 'red'),
              bar(4, 'faint'),
              { r: 2, r2: 3, c: 7, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'begun', value: '4', tone: 'blue' },
              { label: 'over', value: '2', tone: 'orange' },
              { label: 'answer', value: 'false', tone: 'pink' },
            ],
            say: { text: '5-8 and 7-9 share hour 7 ✗', tone: 'red' },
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
        'The first loop pulls each meeting apart into starts and ends. Two sorts line each list up on its own, and the second loop is the walk: each start against the end on its left.',
      ],
      note: 'If the walk finds no clash, the code returns true at the end.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype Interval struct {\n\tStart int\n\tEnd   int\n}\n\nfunc canAttendAll(ins []Interval) bool {\n\tif len(ins) <= 1 {\n\t\treturn true\n\t}\n\tstarts := make([]int, len(ins))\n\tends := make([]int, len(ins))\n\tfor index, interval := range ins {\n\t\tstarts[index] = interval.Start\n\t\tends[index] = interval.End\n\t}\n\tsort.Ints(starts)\n\tsort.Ints(ends)\n\tfor index := 1; index < len(starts); index++ {\n\t\tif starts[index] < ends[index-1] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(ins) <= 1',
            note: 'zero or one meeting: nothing to clash',
            tone: 'green',
            role: 'guard',
            why: 'A clash needs two meetings.',
          },
          {
            match: 'return true',
            note: 'yes: attend them all',
            tone: 'green',
            role: 'guard',
            why: 'Leaves before building two lists for nothing; the five meetings of the example go on.',
          },
          {
            match: 'starts := make([]int, len(ins))',
            note: 'all the start times',
            tone: 'blue',
            role: 'setup',
            why: 'The reference sorts whole meetings; this method pulls starts and ends into two plain lists.',
          },
          {
            match: 'ends := make([]int, len(ins))',
            note: 'all the end times',
            tone: 'orange',
            role: 'setup',
            why: 'Ends get their own list, sorted on their own.',
          },
          {
            match: 'for index, interval := range ins',
            note: 'each meeting',
            tone: 'blue',
            role: 'loop',
            why: 'Split every meeting into its two times.',
          },
          {
            match: 'starts[index] = interval.Start',
            note: 'pull each meeting apart',
            tone: 'blue',
            role: 'store',
            why: '[5,8] gives start 5…',
          },
          {
            match: 'ends[index] = interval.End',
            note: '…and its end',
            tone: 'orange',
            role: 'store',
            why: '…and end 8, filed separately.',
          },
          {
            match: 'sort.Ints(starts)',
            note: 'sort the starts alone',
            tone: 'blue',
            role: 'sort',
            why: 'Plain ints sort simply: [1, 3, 5, 7, 9].',
          },
          {
            match: 'sort.Ints(ends)',
            note: 'sort the ends alone',
            tone: 'orange',
            role: 'sort',
            why: '[3, 5, 8, 9, 10]. Mixing up pairs is safe: any clash still shows as a start before an earlier end.',
          },
          {
            match: 'for index := 1; index < len(starts); index++',
            note: 'from the second start',
            tone: 'blue',
            role: 'loop',
            why: 'Each start is checked against the end just before it in sorted order.',
          },
          {
            match: 'if starts[index] < ends[index-1]',
            note: 'start before the end on its left?',
            tone: 'red',
            role: 'compare',
            why: '7 < 8: the meeting at 7 begins before the one ending at 8 is over. 3 vs 3 is fine — back to back.',
          },
          {
            match: 'return false',
            note: 'two meetings on at once',
            tone: 'red',
            role: 'result',
            why: 'One clash is enough, so stop — the start at 9 is never checked.',
          },
          {
            match: 'return true',
            note: 'no clash: attend them all',
            tone: 'green',
            role: 'result',
            why: 'Reached only when every start waits for the end before it; here 7 < 8 returns false first.',
          },
        ],
        cost: {
          time: 'two sorts → O(n log n); the walk is O(n)',
          space: 'the two lists of times → O(n)',
        },
      },
    },
  ],
};

export default spec;
