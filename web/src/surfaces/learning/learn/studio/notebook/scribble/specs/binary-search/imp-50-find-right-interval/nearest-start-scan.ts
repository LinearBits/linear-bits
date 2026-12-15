import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: intervals = [[3,5], [1,2], [6,8], [4,6]] → [2, 0, -1, 2] (the reference example).
 * Trace from the variant (instrumented), start ≥ end? and sooner than best?:
 *   i 0, end 5: j0 3 no, j1 1 no, j2 6 yes (best −1) → best 2, j3 4 no → res 2.
 *   i 1, end 2: j0 3 yes (best −1) → best 0, j1 1 no, j2 6 yes but 6 < 3? no,
 *               j3 4 yes but 4 < 3? no → res 0.
 *   i 2, end 8: j0..j3 starts 3, 1, 6, 4 all < 8 → res −1.
 *   i 3, end 6: j0 3 no, j1 1 no, j2 6 yes (best −1) → best 2, j3 4 no → res 2.
 *   16 checks in all.
 */

const starts = [3, 1, 6, 4];
const ends = [5, 2, 8, 6];

/** i holds the show being answered (bottom row); j walks the starts (top row). */
const hold = (i: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at: i, label: 'i', tone: 'pink' },
];
const scan = (i: number, j: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at: j, label: 'j', tone: 'orange' },
  { row: 1, at: i, label: 'i', tone: 'pink' },
];
const showRing = (i: number) => ({
  row: 1,
  from: i,
  tone: 'pink' as const,
  style: 'ring' as const,
});

const spec: ScribbleSpec = {
  itemId: 'imp-50-find-right-interval',
  solution: {
    approachId: 'nearest-start-scan',
    label: 'Nearest-start scan',
    file: 'variants/nearest-start-scan.go',
  },
  title: 'Find Right Interval by checking all',
  kicker: 'Four shows, and for each one a look at every start time on the poster',
  steps: [
    {
      id: 'story',
      label: 'Four shows',
      title: 'What can you catch after each show?',
      tone: 'teal',
      body: [
        'Four shows play today. Show **#0** runs 3 to 5, **#1** runs 1 to 2, **#2** runs 6 to 8, **#3** runs 4 to 6. No two start at the same time.',
        'When a show ends, which show starts [[pink|soonest]] at or after that moment? Write its number, or **−1** if nothing starts late enough.',
      ],
      note: 'Starting exactly when the other ends is fine: you walk straight in.',
      scene: {
        kind: 'story',
        headline: 'For each show: the next one you can catch',
        props: [
          { icon: 'ticket', label: 'Four shows', sub: '#0 to #3', tone: 'orange', badge: '4' },
          { icon: 'clock', label: 'It ends at', sub: 'say 5 o’clock', tone: 'blue' },
          { icon: 'flag', label: 'Soonest start', sub: 'at 5 or later', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'start ≥ end', tone: 'faint', dashed: true },
        ],
        footer: 'Shows: #0 3–5, #1 1–2, #2 6–8, #3 4–6. Check every one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort and halve, or check every start?',
      tone: 'pink',
      body: [
        'The main way sorts the start times once, keeps a note of which show each came from, and then halves its way to each answer.',
        'This way skips all that: for each show, [[orange|look at every start]] and keep the [[green|soonest one that is late enough]]. No sorting and no note of who is who, but every show checks every start.',
      ],
      note: 'Same shows, same answer. The plain scan is easy to trust, and slow for big lists.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer every show',
        cards: [
          {
            title: 'Sort + halve',
            lines: ['sort starts once', 'halve per show'],
            value: 'log n each',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Check all starts',
            lines: ['each show looks at', 'all four starts'],
            value: '16 checks',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the plain scan: simple, but n × n checks.',
      },
    },
    {
      id: 'key-idea',
      label: 'Two tests',
      title: 'Late enough, and the soonest of those',
      tone: 'purple',
      body: [
        'A start passes the first test if it is [[green|at or after]] the end time: start ≥ end. Starting right as the other show ends is fine.',
        'Of the starts that pass, we want the [[pink|soonest]]. So **best** keeps the winner so far, and only a start that is even sooner can take its place.',
      ],
      note: 'best holds a show number, or −1 while no start has passed yet.',
      scene: {
        kind: 'array',
        headline: 'Show #1 ends at 2',
        rows: [
          { label: 'start', values: starts },
          { label: 'end', values: ends },
        ],
        frames: [
          {
            hint: 'Show #1 ends at 2. Starts 3, 6 and 4 are at or after 2. Start 1 is too early.',
            pointers: hold(1),
            marks: [
              showRing(1),
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'late enough', value: 'starts 3, 6, 4', tone: 'green' }],
          },
          {
            hint: 'Of 3, 6 and 4, the soonest is 3, show #0. After show #1, catch show #0.',
            pointers: hold(1),
            marks: [
              showRing(1),
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'fill' },
            ],
            links: [{ from: [1, 1], to: [0, 0], tone: 'green', label: 'catch' }],
            board: [{ label: 'best', value: '0 (start 3)', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk-zero',
      label: 'Show #0 (ends 5)',
      title: 'Show #0 ends at 5: check every start',
      tone: 'green',
      body: [
        'Finger [[pink|i]] holds show #0. Finger [[orange|j]] walks over every show’s start, left to right, and **best** remembers the winner so far.',
      ],
      note: 'j checks show #0’s own start too: 3 is before 5, so it fails like any other.',
      scene: {
        kind: 'array',
        headline: 'Show #0 ends at 5',
        rows: [
          { label: 'start', values: starts },
          { label: 'end', values: ends },
        ],
        frames: [
          {
            hint: 'i = 0: show #0 ends at 5. No start has passed yet, so best = −1.',
            pointers: hold(0),
            marks: [showRing(0)],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'best', value: '−1' },
            ],
          },
          {
            hint: 'j = 0: start 3 ≥ 5? No, too early.',
            pointers: scan(0, 0),
            marks: [showRing(0), { row: 0, from: 0, tone: 'red', style: 'cross' }],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'best', value: '−1' },
            ],
          },
          {
            hint: 'j = 1: start 1 ≥ 5? No, too early.',
            pointers: scan(0, 1),
            marks: [
              showRing(0),
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'best', value: '−1' },
            ],
          },
          {
            hint: 'j = 2: start 6 ≥ 5, yes! best is still −1, so best = 2.',
            pointers: scan(0, 2),
            marks: [
              showRing(0),
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'best', value: '2 (start 6)', tone: 'green' },
            ],
          },
          {
            hint: 'j = 3: start 4 ≥ 5? No, too early. best stays 2.',
            pointers: scan(0, 3),
            marks: [
              showRing(0),
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'best', value: '2 (start 6)', tone: 'green' },
            ],
          },
          {
            hint: 'Every start checked. res[0] = best = 2: after show #0, catch show #2.',
            pointers: hold(0),
            marks: [
              showRing(0),
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [1, 0], to: [0, 2], tone: 'green', label: 'catch' }],
            board: [
              { label: 'show #0 →', value: '#2', tone: 'green' },
              { label: 'checks', value: '4' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-one',
      label: 'Show #1 (ends 2)',
      title: 'Show #1: three pass, the soonest wins',
      tone: 'orange',
      body: [
        'Show #1 ends at **2**, so three starts are late enough. best grabs the first one, then each later start must be [[green|sooner]] than best’s start to take its place.',
      ],
      note: 'The code reads best’s start as intervals[best][0]: the start of the show best points at.',
      scene: {
        kind: 'array',
        headline: 'Show #1 ends at 2',
        rows: [
          { label: 'start', values: starts },
          { label: 'end', values: ends },
        ],
        frames: [
          {
            hint: 'i = 1: show #1 ends at 2. best = −1.',
            pointers: hold(1),
            marks: [showRing(1)],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'best', value: '−1' },
            ],
          },
          {
            hint: 'j = 0: start 3 ≥ 2, yes! best is −1, so best = 0.',
            pointers: scan(1, 0),
            marks: [showRing(1), { row: 0, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'best', value: '0 (start 3)', tone: 'green' },
            ],
          },
          {
            hint: 'j = 1: start 1 ≥ 2? No, too early.',
            pointers: scan(1, 1),
            marks: [
              showRing(1),
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'best', value: '0 (start 3)', tone: 'green' },
            ],
          },
          {
            hint: 'j = 2: start 6 ≥ 2, yes. But is 6 sooner than best’s 3? No. best stays 0.',
            pointers: scan(1, 2),
            marks: [
              showRing(1),
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'best', value: '0 (start 3)', tone: 'green' },
              { label: '6 < 3?', value: 'no', tone: 'orange' },
            ],
          },
          {
            hint: 'j = 3: start 4 ≥ 2, yes. Is 4 sooner than 3? No. best stays 0.',
            pointers: scan(1, 3),
            marks: [
              showRing(1),
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'best', value: '0 (start 3)', tone: 'green' },
              { label: '4 < 3?', value: 'no', tone: 'orange' },
            ],
          },
          {
            hint: 'Every start checked. res[1] = 0: after show #1, catch show #0.',
            pointers: hold(1),
            marks: [
              showRing(1),
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'fill' },
            ],
            links: [{ from: [1, 1], to: [0, 0], tone: 'green', label: 'catch' }],
            board: [
              { label: 'show #1 →', value: '#0', tone: 'green' },
              { label: 'checks', value: '4' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-rest',
      label: 'Shows #2 and #3',
      title: 'Nothing late enough, then a perfect fit',
      tone: 'red',
      body: [
        'Show #2 ends at **8**. No start is at or after 8, so best never moves from [[red|−1]].',
        'Show #3 ends at **6**, and show #2 starts at exactly 6. Since 6 ≥ 6 is true, it passes: starting right as the other ends is fine.',
      ],
      scene: {
        kind: 'array',
        headline: 'Shows #2 (ends 8) and #3 (ends 6)',
        rows: [
          { label: 'start', values: starts },
          { label: 'end', values: ends },
        ],
        frames: [
          {
            hint: 'i = 2: show #2 ends at 8. j = 0 to 3: starts 3, 1, 6, 4 are all before 8.',
            pointers: hold(2),
            marks: [showRing(2), { row: 0, from: 0, to: 3, tone: 'red', style: 'cross' }],
            board: [
              { label: 'end', value: '8', tone: 'pink' },
              { label: 'best', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: 'No start passed, so res[2] = −1: nothing to catch after show #2.',
            pointers: hold(2),
            marks: [showRing(2), { row: 0, from: 0, to: 3, tone: 'faint', style: 'cross' }],
            board: [{ label: 'show #2 →', value: '−1', tone: 'red' }],
          },
          {
            hint: 'i = 3: show #3 ends at 6. j = 0, 1: starts 3 and 1 are too early.',
            pointers: scan(3, 1),
            marks: [showRing(3), { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'end', value: '6', tone: 'pink' },
              { label: 'best', value: '−1' },
            ],
          },
          {
            hint: 'j = 2: start 6 ≥ 6, yes! Starting right at the end is fine. best = 2.',
            pointers: scan(3, 2),
            marks: [
              showRing(3),
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'end', value: '6', tone: 'pink' },
              { label: 'best', value: '2 (start 6)', tone: 'green' },
            ],
          },
          {
            hint: 'j = 3: start 4 ≥ 6? No. best stays 2, so res[3] = 2.',
            pointers: scan(3, 3),
            marks: [
              showRing(3),
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'red', style: 'cross' },
            ],
            links: [{ from: [1, 3], to: [0, 2], tone: 'green', label: 'catch' }],
            board: [{ label: 'show #3 →', value: '#2', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The answer: 2, 0, −1, 2',
      tone: 'pink',
      body: [
        'After #0 catch #2. After #1 catch #0. After #2 nothing is left: −1. After #3 catch #2, which starts the very moment #3 ends.',
        'Answer: [[green|2, 0, −1, 2]], written in the shows’ own order.',
      ],
      note: 'Answer: [2, 0, −1, 2], the same as the main way. 4 shows × 4 starts = 16 checks.',
      scene: {
        kind: 'array',
        headline: 'The next show for each show',
        rows: [
          { label: 'show #', values: [0, 1, 2, 3] },
          { label: 'ends at', values: ends },
          { label: 'catch #', values: [2, 0, -1, 2] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Each answer is the soonest show starting at or after that show ends.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'red', style: 'fill' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'answer', value: '[2, 0, −1, 2]', tone: 'green' },
              { label: 'checks', value: '4 × 4 = 16' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many checks',
      title: 'Every show checks every start',
      tone: 'purple',
      body: [
        'n shows, each checking n starts, makes **n × n** checks. Double the shows and the work goes up four times.',
        'For a handful of shows that is nothing. For thousands, the main way’s sorted search wins by miles.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Checks the plain scan needs',
        rows: [
          { left: '4 shows', right: '4 × 4 = 16 checks' },
          { left: '1,000 shows', right: '1 million checks' },
          { left: '10,000 shows', right: '100 million checks' },
        ],
        mood: 'dizzy',
        footer: 'Sort + halve: at most 14 peeks per show for 10,000 shows.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop holds show i. The inner loop walks every start j. One if-test asks both questions: is it late enough, and is it sooner than best?',
      ],
      scene: {
        kind: 'code',
        code: 'func findRightInterval(intervals [][]int) []int {\n\tres := make([]int, len(intervals))\n\tfor i, interval := range intervals {\n\t\tbest := -1\n\t\tfor j, candidate := range intervals {\n\t\t\tif candidate[0] >= interval[1] && (best == -1 || candidate[0] < intervals[best][0]) {\n\t\t\t\tbest = j\n\t\t\t}\n\t\t}\n\t\tres[i] = best\n\t}\n\treturn res\n}',
        notes: [
          {
            match: 'res := make([]int, len(intervals))',
            note: 'one answer per show',
            tone: 'green',
            role: 'setup',
            why: 'Every show gets a number: the show that starts soonest after it ends, or −1.',
          },
          {
            match: 'for i, interval := range intervals',
            note: 'hold show i (its end is interval[1])',
            tone: 'pink',
            role: 'loop',
            why: 'Each show is answered on its own, with no sorting or search set up first.',
          },
          {
            match: 'best := -1',
            note: 'nothing late enough yet',
            tone: 'orange',
            role: 'setup',
            why: '−1 doubles as the answer when no show starts late enough, like show 2 ending at 8.',
          },
          {
            match: 'for j, candidate := range intervals',
            note: 'walk every start j',
            tone: 'orange',
            role: 'loop',
            why: 'This method checks all n starts for each show — n × n = 16 checks here, O(n²) instead of O(n log n).',
          },
          {
            match: 'candidate[0] >= interval[1]',
            note: 'late enough, and sooner than best?',
            tone: 'orange',
            role: 'compare',
            why: 'A start at or after the end fits; among those, the smallest start wins — 3 beats 6 and 4 for show 1.',
          },
          {
            match: 'best = j',
            note: 'a new soonest start',
            tone: 'green',
            role: 'update',
            why: 'The show number is kept, not the start, because the answer is a position.',
          },
          {
            match: 'res[i] = best',
            note: 'a show number, or −1 if none passed',
            tone: 'green',
            role: 'store',
            why: 'After all starts are checked, best is final: [2, 0, −1, 2].',
          },
          {
            match: 'return res',
            note: '2, 0, −1, 2',
            tone: 'pink',
            role: 'result',
            why: "The same answers as the main way, in the shows' own order, found with n × n checks instead of a sort and halving.",
          },
        ],
        cost: {
          time: 'every show checks every start → O(n²)',
          space: 'just the answer list → O(n)',
        },
      },
    },
  ],
};

export default spec;
