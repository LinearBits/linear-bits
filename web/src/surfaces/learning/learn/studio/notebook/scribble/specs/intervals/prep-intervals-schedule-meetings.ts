import type { GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: meetings [5,8] [1,3] [3,5] [9,10] [7,9] → false.
 * Trace from the catalog solution (sorted by start):
 *   sorted [1,3] [3,5] [5,8] [7,9] [9,10]
 *   i=1: start 3 vs previous end 3 → ok (3 < 3 is false)
 *   i=2: start 5 vs previous end 5 → ok
 *   i=3: start 7 vs previous end 8 → 7 < 8 → return false ([9,10] is never checked)
 * All 10 pairs checked by brute force: the only clash is [5,8] with [7,9].
 * Go sorts a copy by Start only; no two starts are equal here, so Go and Python agree.
 * Grid: one row per meeting (sorted), column c is the hour from c to c + 1.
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
const bar = (r: number, tone: Mark['tone'], style: Mark['style'] = 'fill'): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style,
});

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-schedule-meetings',
  title: 'How Schedule Meetings works',
  kicker: 'Five invitations, one diary, and a check of each meeting against the last',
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
        footer: 'Invites: 5-8, 1-3, 3-5, 9-10, 7-9',
      },
    },
    {
      id: 'pairs',
      label: 'Check every pair?',
      title: 'Checking every pair grows fast',
      tone: 'pink',
      body: [
        'The sure way: hold each meeting up against every other one. Five meetings make 10 pairs, but 1,000 meetings make about half a million.',
        'Sort them by start time first, and each meeting only has to be checked against the [[green|one just before it]].',
      ],
      note: 'Sorting costs a little (n log n), but then the checks are just n − 1.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to look for a clash',
        cards: [
          {
            title: 'Every pair',
            lines: ['each meeting vs', 'every other one', '5 meetings → 10 pairs'],
            value: 'n²',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Sort, then next',
            lines: ['line up by start', 'check each one vs', 'the one before: 4 checks'],
            value: 'n log n',
            tone: 'green',
            icon: 'calendar',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort by start',
      title: 'Line the meetings up by start time',
      tone: 'blue',
      body: [
        'Keep each meeting’s start and end together, and sort the meetings by their **start** hour.',
        'The code sorts a copy, so the diary you were handed is left as it was.',
      ],
      note: 'Each column is one meeting: the start on top, its end under it.',
      scene: {
        kind: 'array',
        headline: 'Sort the meetings by start',
        rows: [
          { label: 'start', values: [5, 1, 3, 9, 7] },
          { label: 'end', values: [8, 3, 5, 10, 9] },
        ],
        frames: [
          {
            hint: 'Start: the invitations as they arrived: 5-8, 1-3, 3-5, 9-10, 7-9.',
          },
          {
            hint: 'Sorted by start: 1-3, 3-5, 5-8, 7-9, 9-10. Each end moved with its start.',
            values: [
              [1, 3, 5, 7, 9],
              [3, 5, 8, 9, 10],
            ],
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' }],
            say: { text: 'starts now go up: 1, 3, 5, 7, 9', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'neighbours',
      label: 'Only the neighbour',
      title: 'Why only the meeting before matters',
      tone: 'orange',
      body: [
        'Once sorted, every meeting starts no earlier than the ones above it. If each meeting so far ended before the next began, the [[orange|one just before]] is the last to finish.',
        'So if a meeting starts after that one ends, it starts after **all** of them end.',
      ],
      note: 'The first clash in sorted order is always between two neighbours.',
      scene: {
        kind: 'grid',
        headline: 'A staircase of bars, sorted by start',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Sorted by start, the bars step down and to the right.',
            marks: span.map((_, r) => bar(r, 'blue')),
          },
          {
            hint: 'Check 5-8: 1-3 and 3-5 were done by hour 5. Only 3-5 needs looking at.',
            marks: [
              bar(0, 'faint'),
              bar(1, 'orange'),
              bar(2, 'blue'),
              bar(3, 'faint'),
              bar(4, 'faint'),
            ],
            arrows: [{ from: [1, 4], to: [2, 5], tone: 'orange', label: 'previous' }],
            say: { text: 'the meeting before finished last', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the list',
      title: 'Does it start before the last one ends?',
      tone: 'green',
      body: [
        'Go down the sorted bars from the second one. If a meeting starts [[red|before]] the previous meeting ends, they clash: answer false at once.',
        'Starting exactly when the previous one ends is [[green|fine]].',
      ],
      note: 'The test is start < previous end. 3 < 3 is false, so a touching pair passes.',
      scene: {
        kind: 'grid',
        headline: 'Clash if start < previous end',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Start: i = 1 begins at the second meeting. 1-3 has nothing before it.',
            marks: [bar(0, 'green'), ...span.slice(1).map((_, k) => bar(k + 1, 'faint'))],
          },
          {
            hint: '3-5 starts at 3, and 1-3 ends at 3. 3 < 3? No: they only touch. OK.',
            marks: [
              bar(0, 'green'),
              bar(1, 'green'),
              { r: 0, r2: 1, c: 2, c2: 3, tone: 'green', style: 'ring' },
              bar(2, 'faint'),
              bar(3, 'faint'),
              bar(4, 'faint'),
            ],
            board: [
              { label: 'i', value: '1', tone: 'blue' },
              { label: 'check', value: '3 < 3? no', tone: 'green' },
            ],
          },
          {
            hint: '5-8 starts at 5, and 3-5 ends at 5. 5 < 5? No. OK.',
            marks: [
              bar(0, 'green'),
              bar(1, 'green'),
              bar(2, 'green'),
              { r: 1, r2: 2, c: 4, c2: 5, tone: 'green', style: 'ring' },
              bar(3, 'faint'),
              bar(4, 'faint'),
            ],
            board: [
              { label: 'i', value: '2', tone: 'blue' },
              { label: 'check', value: '5 < 5? no', tone: 'green' },
            ],
          },
          {
            hint: '7-9 starts at 7, but 5-8 runs until 8. 7 < 8: a clash! Return false.',
            marks: [
              bar(0, 'green'),
              bar(1, 'green'),
              bar(2, 'red'),
              bar(3, 'red'),
              { r: 2, r2: 3, c: 7, tone: 'red', style: 'ring' },
              bar(4, 'faint'),
            ],
            board: [
              { label: 'i', value: '3', tone: 'blue' },
              { label: 'check', value: '7 < 8? yes', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'pink' },
            ],
            say: { text: 'stop here: 9-10 is never even looked at', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two meetings want hour 7',
      tone: 'pink',
      body: [
        'From 7 to 8 you would need to be in [[red|5-8 and 7-9]] at once. So you cannot go to all five: the answer is **false**.',
        'The walk found it on its third check, without ever holding 1-3 up against 9-10.',
      ],
      note: 'Answer: false. The touching pairs 1-3 / 3-5 and 3-5 / 5-8 were never a problem.',
      scene: {
        kind: 'grid',
        headline: 'The clash: hour 7 to 8',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Red bars overlap in the hour from 7 to 8. Every other pair fits.',
            marks: [
              bar(0, 'green'),
              bar(1, 'green'),
              bar(2, 'red'),
              bar(3, 'red'),
              bar(4, 'faint'),
              { r: 2, r2: 3, c: 7, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'false', tone: 'pink' }],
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
        'sorted is the sorted copy. The loop is the walk down the bars: each meeting against the one before it.',
      ],
      note: 'Zero or one meeting can never clash, so the code says true straight away.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype Interval struct {\n\tStart, End int\n}\n\nfunc canAttendAll(ins []Interval) bool {\n\tif len(ins) <= 1 {\n\t\treturn true\n\t}\n\tsorted := make([]Interval, len(ins))\n\tcopy(sorted, ins)\n\tsort.Slice(sorted, func(i, j int) bool {\n\t\treturn sorted[i].Start < sorted[j].Start\n\t})\n\tfor i := 1; i < len(sorted); i++ {\n\t\tif sorted[i].Start < sorted[i-1].End {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(ins) <= 1',
            note: 'zero or one meeting?',
            tone: 'green',
            role: 'guard',
            why: 'With fewer than two meetings there is nothing to clash.',
          },
          {
            match: 'return true',
            note: 'nothing to clash with',
            tone: 'green',
            role: 'result',
            why: 'One meeting always fits in the diary.',
          },
          {
            match: 'sorted := make',
            note: 'room for a copy',
            tone: 'purple',
            role: 'setup',
            why: 'The diary you were handed stays as it was.',
          },
          {
            match: 'copy(sorted, ins)',
            note: 'sort a copy, keep the diary',
            tone: 'purple',
            role: 'setup',
            why: 'Sorting changes the order, so we work on our own copy.',
          },
          {
            match: 'sort.Slice(sorted',
            note: 'line the meetings up…',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted by start, each meeting only needs checking against the one just before it.',
          },
          {
            match: 'return sorted[i].Start < sorted[j].Start',
            note: 'earliest start first',
            tone: 'blue',
            role: 'sort',
            why: 'The order becomes 1–3, 3–5, 5–8, 7–9, 9–10.',
          },
          {
            match: 'for i := 1',
            note: 'from the second meeting',
            tone: 'blue',
            role: 'loop',
            why: 'The first meeting has nothing before it to clash with.',
          },
          {
            match: 'if sorted[i].Start < sorted[i-1].End',
            note: 'starts before the last one ends?',
            tone: 'red',
            role: 'compare',
            why: 'Starting exactly at the end is fine (3 < 3 is false), but 7 < 8 is a clash.',
          },
          {
            match: 'return false',
            note: 'a clash: stop at once',
            tone: 'red',
            role: 'result',
            why: '5–8 and 7–9 both want hour 7, so you can’t go to all.',
          },
          {
            match: 'return true',
            note: 'no neighbours clashed',
            tone: 'green',
            role: 'result',
            why: 'If no meeting starts before the one before it ends, nothing overlaps.',
          },
        ],
        cost: {
          time: 'the sort → O(n log n); the walk is O(n)',
          space: 'the sorted copy → O(n)',
        },
      },
    },
  ],
};

export default spec;
