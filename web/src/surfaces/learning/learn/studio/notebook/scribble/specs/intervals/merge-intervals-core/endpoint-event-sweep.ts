import type { ArrayFrame, GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): [[7,9], [0,2], [4,5], [1,4], [8,8]] → [[0,5], [7,9]].
 * Instrumented Go run of the event sweep:
 *   built:  (7,+1) (9,−1) (0,+1) (2,−1) (4,+1) (5,−1) (1,+1) (4,−1) (8,+1) (8,−1)
 *   sorted: (0,+1) (1,+1) (2,−1) (4,+1) (4,−1) (5,−1) (7,+1) (8,+1) (8,−1) (9,−1)
 *   active after each: 1 2 1 2 1 0 1 2 1 0
 *   start = 0 at (0,+1); active 0 at (5,−1) → [0,5]
 *   start = 7 at (7,+1); active 0 at (9,−1) → [7,9]
 * With ends sorted first (checked by running it) the result would be
 *   [[0,4], [4,5], [7,8], [8,9]]: the count touches 0 at points 4 and 8.
 */

const builtP = [7, 9, 0, 2, 4, 5, 1, 4, 8, 8];
const builtD = ['+1', '−1', '+1', '−1', '+1', '−1', '+1', '−1', '+1', '−1'];
const points = [0, 1, 2, 4, 4, 5, 7, 8, 8, 9];
const deltas = ['+1', '+1', '−1', '+1', '−1', '−1', '+1', '+1', '−1', '−1'];
const counts = [1, 2, 1, 2, 1, 0, 1, 2, 1, 0];
const blank = points.map(() => '');

/** The active row after k events. */
const activeRow = (k: number) => [...counts.slice(0, k), ...blank.slice(k)];

type ArrayMarks = NonNullable<ArrayFrame['marks']>;

/** Events 0..k−1 handled, event k shaded green (start) or orange (end). */
const at = (k: number): ArrayMarks => [
  ...(k > 0
    ? ([
        { row: 0, from: 0, to: k - 1, tone: 'faint', style: 'fill' },
        { row: 1, from: 0, to: k - 1, tone: 'faint', style: 'fill' },
      ] as ArrayMarks)
    : []),
  { row: 0, from: k, tone: deltas[k] === '+1' ? 'green' : 'orange', style: 'fill' },
  { row: 1, from: k, tone: deltas[k] === '+1' ? 'green' : 'orange', style: 'fill' },
];

const ev = (k: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 2, at: k, label: 'ev', tone: 'purple' },
];

const planks = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const empty = (rows: number) => Array.from({ length: rows }, () => planks.map(() => ''));

type Marks = NonNullable<GridFrame['marks']>;

const bar = (r: number, a: number, b: number, tone: Marks[number]['tone']): Marks[number] => ({
  r,
  c: a,
  c2: b,
  tone,
  style: 'fill',
});

const fence: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['7–9', '0–2', '4–5', '1–4', '8–8', 'res'],
  colLabels: planks,
  cells: empty(6),
};

const spec: ScribbleSpec = {
  itemId: 'merge-intervals-core',
  solution: {
    approachId: 'endpoint-event-sweep',
    label: 'Endpoint event sweep',
    file: 'variants/endpoint-event-sweep.go',
  },
  title: 'Merge Intervals by counting painters',
  kicker: 'Count painters as they start and stop: a patch ends when nobody is left',
  steps: [
    {
      id: 'story',
      label: 'The fence',
      title: 'Five painters, one fence',
      tone: 'teal',
      body: [
        'A fence has ten planks, numbered 0 to 9. Five painters each painted a stretch, in no order: planks **7–9**, **0–2**, **4–5**, **1–4** and **8–8** (just plank 8).',
        'Where strokes overlap, the paint runs together into one patch. Even strokes that only **share an end plank** join up. List the painted patches, left to right.',
      ],
      note: 'A stretch [a, b] includes both ends: 1–4 paints planks 1, 2, 3 and 4.',
      scene: {
        kind: 'story',
        headline: 'Which painted patches does the fence have?',
        props: [
          { icon: 'person', label: 'Five painters', sub: 'any order', tone: 'orange', badge: '5' },
          { icon: 'roller', label: 'Wet paint', sub: 'overlaps glue', tone: 'blue' },
          { icon: 'flag', label: 'The patches', sub: 'left to right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count painters as they start and stop.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Glue strokes, or count painters?',
      tone: 'pink',
      body: [
        'The main way sorts the strokes by start, then glues each stroke onto the last patch, or starts a new patch after a gap.',
        'This way never looks at whole strokes. It splits each one into two moments: a painter [[green|starts]] (+1) and a painter [[orange|stops]] (−1). Sort the moments and keep a count. When the count falls back to **0**, a patch is finished.',
      ],
      note: 'Both sort, so both cost n log n. This way sorts twice as many things: 2 per stroke.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the patches',
        cards: [
          {
            title: 'Sort, sweep',
            lines: ['line strokes up by start', 'glue onto the last patch', 'the main way'],
            value: 'n log n',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Count painters',
            lines: ['start +1, stop −1', 'sort all the moments', 'count back to 0: a patch'],
            value: 'n log n',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the painter count.',
      },
    },
    {
      id: 'events',
      label: 'Starts and stops',
      title: 'Every stroke is a start and a stop',
      tone: 'orange',
      body: [
        'Stroke 1–4 becomes [[green|(1, +1)]]: a painter starts at plank 1, and [[orange|(4, −1)]]: a painter stops at plank 4. Five strokes give ten moments.',
        'Sort them by plank. While the count of painters at work is above 0, the fence is being painted. Back at 0, the patch is over.',
      ],
      note: 'The count says how many painters are working right now.',
      scene: {
        kind: 'array',
        headline: 'Ten moments, then sorted',
        showIndex: false,
        rows: [
          { label: 'point', values: builtP },
          { label: 'delta', values: builtD },
        ],
        frames: [
          {
            hint: 'Two moments per stroke, in stroke order: 7–9 gives (7, +1) and (9, −1), and so on.',
            marks: builtD.map((d, i): ArrayMarks[number] => ({
              row: 1,
              from: i,
              tone: d === '+1' ? 'green' : 'orange',
              style: 'fill',
            })),
          },
          {
            hint: 'Sorted by point. Two points hold two moments each: 4 and 8.',
            values: [points, deltas],
            fresh: true,
            marks: [
              ...deltas.map((d, i): ArrayMarks[number] => ({
                row: 1,
                from: i,
                tone: d === '+1' ? 'green' : 'orange',
                style: 'fill',
              })),
              { row: 0, from: 3, to: 4, tone: 'purple', style: 'bracket' },
              { row: 0, from: 7, to: 8, tone: 'purple', style: 'bracket' },
            ],
            say: { text: 'same point: the +1 goes first', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'tie',
      label: 'Starts go first',
      title: 'Why a start beats a stop at one point',
      tone: 'purple',
      body: [
        'At plank 4, stroke 1–4 stops and stroke 4–5 starts. They share plank 4, so they must glue into one patch.',
        'If the stop went first, the count would touch 0 for a moment and the code would write **[0, 4] and [4, 5]**: two patches that should be one. Starts sort first, so the count never dips.',
      ],
      note: 'Checked by running it with stops first: it writes [0, 4] [4, 5] [7, 8] [8, 9].',
      scene: {
        kind: 'cards',
        headline: 'Two moments at plank 4',
        cards: [
          {
            title: 'Stop first',
            lines: ['1–4 stops: count 1 → 0', 'patch [0, 4] closes', 'then [4, 5]: split!'],
            value: 'split ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Start first',
            lines: ['4–5 starts: count 2', '1–4 stops: count 1', 'never 0: one patch'],
            value: 'glued ✓',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The sweep',
      title: 'Count up, count down, write at 0',
      tone: 'green',
      body: [
        'Walk the sorted moments. If the count is 0 when a moment arrives, a new patch [[blue|starts]] here. Add the moment’s +1 or −1 to the count.',
        'If the count lands on 0, nobody is painting any more: write the patch from its start to this point.',
      ],
      note: 'Green = a painter starts, orange = a painter stops. The bottom row is the count after each moment.',
      scene: {
        kind: 'array',
        headline: 'One moment at a time',
        showIndex: false,
        rows: [
          { label: 'point', values: points },
          { label: 'delta', values: deltas },
          { label: 'active', values: blank },
        ],
        frames: [
          {
            hint: 'Ten sorted moments. active = 0: nobody is painting yet.',
            board: [
              { label: 'active', value: '0', tone: 'blue' },
              { label: 'merged', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 0, +1. active was 0, so a patch starts here: start = 0. active = 1.',
            values: [points, deltas, activeRow(1)],
            pointers: ev(0),
            marks: at(0),
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'active', value: '0 → 1', tone: 'blue' },
              { label: 'merged', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 1, +1: a second painter joins. active = 2.',
            values: [points, deltas, activeRow(2)],
            pointers: ev(1),
            marks: at(1),
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'active', value: '1 → 2', tone: 'blue' },
              { label: 'merged', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 2, −1: the 0–2 painter stops. active = 1, someone is still painting.',
            values: [points, deltas, activeRow(3)],
            pointers: ev(2),
            marks: at(2),
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'active', value: '2 → 1', tone: 'blue' },
              { label: 'merged', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 4: the start goes first. +1 for 4–5: active = 2.',
            values: [points, deltas, activeRow(4)],
            pointers: ev(3),
            marks: at(3),
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'active', value: '1 → 2', tone: 'blue' },
              { label: 'merged', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Then −1 for 1–4: active = 1. It never hit 0, so 1–4 and 4–5 stay one patch.',
            values: [points, deltas, activeRow(5)],
            pointers: ev(4),
            marks: at(4),
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'active', value: '2 → 1', tone: 'blue' },
              { label: 'merged', value: 'none yet', tone: 'pink' },
            ],
            say: { text: 'touching strokes glue', tone: 'purple' },
          },
          {
            hint: 'Point 5, −1: active = 0. Nobody is painting: write the patch [0, 5].',
            values: [points, deltas, activeRow(6)],
            pointers: ev(5),
            marks: [...at(5), { row: 2, from: 5, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'active', value: '1 → 0', tone: 'blue' },
              { label: 'merged', value: '[0, 5]', tone: 'pink' },
            ],
            say: { text: 'back to 0: patch 0–5 is done', tone: 'pink' },
          },
          {
            hint: 'Point 7, +1. active was 0 again, so a new patch starts: start = 7. active = 1.',
            values: [points, deltas, activeRow(7)],
            pointers: ev(6),
            marks: at(6),
            board: [
              { label: 'start', value: '7', tone: 'purple' },
              { label: 'active', value: '0 → 1', tone: 'blue' },
              { label: 'merged', value: '[0, 5]', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 8, +1: the 8–8 painter joins. active = 2.',
            values: [points, deltas, activeRow(8)],
            pointers: ev(7),
            marks: at(7),
            board: [
              { label: 'start', value: '7', tone: 'purple' },
              { label: 'active', value: '1 → 2', tone: 'blue' },
              { label: 'merged', value: '[0, 5]', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 8, −1: the 8–8 painter is done, but 7–9 still paints. active = 1.',
            values: [points, deltas, activeRow(9)],
            pointers: ev(8),
            marks: at(8),
            board: [
              { label: 'start', value: '7', tone: 'purple' },
              { label: 'active', value: '2 → 1', tone: 'blue' },
              { label: 'merged', value: '[0, 5]', tone: 'pink' },
            ],
          },
          {
            hint: 'Point 9, −1: active = 0. Write the patch [7, 9]. No moments left.',
            values: [points, deltas, activeRow(10)],
            pointers: ev(9),
            marks: [
              ...at(9),
              { row: 2, from: 5, tone: 'pink', style: 'ring' },
              { row: 2, from: 9, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '7', tone: 'purple' },
              { label: 'active', value: '1 → 0', tone: 'blue' },
              { label: 'merged', value: '[0, 5] [7, 9]', tone: 'pink' },
            ],
            say: { text: 'two zeros, two patches', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two painted patches',
      tone: 'pink',
      body: [
        'The count fell to 0 twice, so there are two patches: [[blue|0–5]] and [[purple|7–9]]. Plank 6 is the only bare plank between them.',
        'They come out sorted by start, because the moments were sorted.',
      ],
      note: 'Answer: [0, 5] and [7, 9]. Same as the main way.',
      scene: {
        ...fence,
        headline: 'merged = [0–5] [7–9]',
        frames: [
          {
            hint: 'The res row holds two patches: planks 0 to 5, and planks 7 to 9.',
            marks: [
              bar(0, 7, 9, 'faint'),
              bar(1, 0, 2, 'faint'),
              bar(2, 4, 5, 'faint'),
              bar(3, 1, 4, 'faint'),
              bar(4, 8, 8, 'faint'),
              bar(5, 0, 5, 'blue'),
              bar(5, 7, 9, 'purple'),
            ],
            board: [{ label: 'answer', value: '[0, 5] [7, 9]', tone: 'pink' }],
            say: { text: '5 strokes → 2 patches ✓', tone: 'green' },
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
        'Each stroke adds two intervalEvents. sort.Slice orders them by point, with +1 before −1 at the same point. Then active is the painter count, and start remembers where the current patch began.',
      ],
      note: 'The input is never sorted or changed: only the events list is.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype intervalEvent struct {\n\tpoint int\n\tdelta int\n}\n\nfunc merge(intervals [][]int) [][]int {\n\tif len(intervals) == 0 {\n\t\treturn nil\n\t}\n\tevents := make([]intervalEvent, 0, len(intervals)*2)\n\tfor _, interval := range intervals {\n\t\tevents = append(events,\n\t\t\tintervalEvent{point: interval[0], delta: 1},\n\t\t\tintervalEvent{point: interval[1], delta: -1},\n\t\t)\n\t}\n\tsort.Slice(events, func(left int, right int) bool {\n\t\tif events[left].point != events[right].point {\n\t\t\treturn events[left].point < events[right].point\n\t\t}\n\t\treturn events[left].delta > events[right].delta\n\t})\n\tmerged := make([][]int, 0)\n\tactive := 0\n\tstart := 0\n\tfor _, event := range events {\n\t\tif active == 0 {\n\t\t\tstart = event.point\n\t\t}\n\t\tactive += event.delta\n\t\tif active == 0 {\n\t\t\tmerged = append(merged, []int{start, event.point})\n\t\t}\n\t}\n\treturn merged\n}\n',
        notes: [
          {
            match: 'type intervalEvent struct',
            note: 'one event: a point and +1 or −1',
            tone: 'purple',
            role: 'setup',
            why: 'Instead of sorting whole intervals like the reference, each painter is split into a start event and a stop event.',
          },
          {
            match: 'if len(intervals) == 0',
            note: 'no painters: no patches',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to sweep, so the answer is empty.',
          },
          {
            match: 'return nil',
            note: 'no patches to give',
            tone: 'red',
            role: 'guard',
            why: 'With no painters there are no events to sort or sweep; the five intervals of the example skip it.',
          },
          {
            match: 'events := make([]intervalEvent, 0, len(intervals)*2)',
            note: 'room for two events per painter',
            tone: 'green',
            role: 'setup',
            why: 'Five intervals become ten events; reserving space up front avoids regrowing the slice.',
          },
          {
            match: 'for _, interval := range intervals',
            note: 'each painter in turn',
            tone: 'green',
            role: 'loop',
            why: 'Every interval adds its own start and stop.',
          },
          {
            match: 'events = append(events,',
            note: 'add both of its events',
            tone: 'green',
            role: 'push',
            why: 'Order does not matter yet — the sort below fixes it.',
          },
          {
            match: 'intervalEvent{point: interval[0], delta: 1}',
            note: 'a painter starts: +1',
            tone: 'green',
            role: 'push',
            why: '[7,9] starts at 7: one more painter at work from there.',
          },
          {
            match: 'intervalEvent{point: interval[1], delta: -1}',
            note: 'a painter stops: −1',
            tone: 'orange',
            role: 'push',
            why: 'And stops at 9: one fewer painter after it.',
          },
          {
            match: 'sort.Slice(events, func(left int, right int) bool',
            note: 'line the events up along the wall',
            tone: 'purple',
            role: 'sort',
            why: 'The sweep walks left to right, so events must be in wall order.',
          },
          {
            match: 'if events[left].point != events[right].point',
            note: 'different points?',
            tone: 'purple',
            role: 'compare',
            why: 'Most events are ordered by where they happen; only ties need the second rule.',
          },
          {
            match: 'return events[left].point < events[right].point',
            note: 'sort by point',
            tone: 'purple',
            role: 'compare',
            why: 'Further-left events come first.',
          },
          {
            match: 'return events[left].delta > events[right].delta',
            note: 'same point: +1 before −1',
            tone: 'purple',
            role: 'compare',
            why: 'At 4, [4,5] must start before [1,4] stops, or the count dips to 0 and [0,5] splits into [0,4] and [4,5].',
          },
          {
            match: 'merged := make([][]int, 0)',
            note: 'the finished patches',
            tone: 'pink',
            role: 'setup',
            why: 'Patches are written as the sweep finds them, already in order.',
          },
          {
            match: 'active := 0',
            note: 'painters at work right now',
            tone: 'green',
            role: 'setup',
            why: 'The count is all the sweep needs: a patch lasts while it is above 0.',
          },
          {
            match: 'start := 0',
            note: 'where the current patch began',
            tone: 'blue',
            role: 'setup',
            why: 'Remembered until the patch closes.',
          },
          {
            match: 'for _, event := range events',
            note: 'sweep the events left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Each event changes the painter count by one.',
          },
          {
            match: 'if active == 0',
            note: 'nobody painting: a patch begins',
            tone: 'blue',
            role: 'compare',
            why: 'Going from 0 painters to 1 means fresh paint — like 0 and 7 in the example.',
          },
          {
            match: 'start = event.point',
            note: 'remember where it starts',
            tone: 'blue',
            role: 'update',
            why: 'The patch’s left edge is this event’s point.',
          },
          {
            match: 'active += event.delta',
            note: 'count the painters at work',
            tone: 'green',
            role: 'update',
            why: 'Counts go 1 2 1 2 1 0 1 2 1 0 across the ten events.',
          },
          {
            match: 'if active == 0',
            note: 'back to 0: the patch is over',
            tone: 'pink',
            role: 'compare',
            why: 'The last painter just stopped, so no paint covers what comes next — at 5 and at 9.',
          },
          {
            match: 'merged = append(merged, []int{start, event.point})',
            note: 'write the patch',
            tone: 'pink',
            role: 'push',
            why: 'Gives [0,5], then [7,9] — the merged answer.',
          },
          {
            match: 'return merged',
            note: 'the merged patches',
            tone: 'pink',
            role: 'result',
            why: 'Patches were written in wall order as the count hit 0: [0,5] and [7,9].',
          },
        ],
        cost: {
          time: 'sorting 2n moments → O(n log n), then one sweep',
          space: 'the 2n moments and the patches → O(n)',
        },
      },
    },
  ],
};

export default spec;
