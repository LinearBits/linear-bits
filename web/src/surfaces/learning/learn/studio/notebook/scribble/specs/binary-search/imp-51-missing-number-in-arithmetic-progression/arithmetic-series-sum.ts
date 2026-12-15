import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [2, 5, 8, 11, 14, 20, 23, 26] → 17 (the reference example).
 * Trace from the variant (instrumented):
 *   n = 8, difference = (26 − 2) / 8 = 3.
 *   expectedTotal = (8 + 1) × (2 × 2 + 8 × 3) / 2 = 9 × 28 / 2 = 126.
 *   actualTotal: 2, 7, 15, 26, 40, 60, 83, 109.
 *   return 126 − 109 = 17.  (Falling log 26, 23, …, 2: difference −3, also 17.)
 */

const log = [2, 5, 8, 11, 14, 20, 23, 26];
const timetable = [2, 5, 8, 11, 14, 17, 20, 23, 26];
const running = [2, 7, 15, 26, 40, 60, 83, 109];

const addFrames: ArrayFrame[] = log.map((time, i): ArrayFrame => {
  const before = i === 0 ? 0 : running[i - 1]!;
  const after = running[i]!;
  const last = i === log.length - 1;
  return {
    hint: last
      ? `Last time ${time}: ${before} + ${time} = ${after}. The whole log adds up to ${after}.`
      : `Add ${time}: ${before} + ${time} = ${after}.`,
    pointers: [{ at: i, label: 'value', tone: 'orange' }],
    marks: [
      ...(i > 0 ? [{ from: 0, to: i - 1, tone: 'green' as const, style: 'done' as const }] : []),
      { from: i, tone: 'orange', style: 'ring' },
    ],
    board: [
      { label: 'actualTotal', value: `${before} + ${time} = ${after}`, tone: 'orange' },
      { label: 'added', value: `${i + 1} of 8`, tone: 'green' },
    ],
    ...(last ? { say: { text: 'the log adds up to 109', tone: 'orange' as const } } : {}),
  };
});

const spec: ScribbleSpec = {
  itemId: 'imp-51-missing-number-in-arithmetic-progression',
  solution: {
    approachId: 'arithmetic-series-sum',
    label: 'Arithmetic-series sum',
    file: 'variants/arithmetic-series-sum.go',
  },
  title: 'Missing AP term by adding up',
  kicker: 'Add up the timetable the bus should keep, add up the log, and subtract',
  steps: [
    {
      id: 'story',
      label: 'The bus log',
      title: 'Which bus time is missing?',
      tone: 'teal',
      body: [
        'A bus stops at your corner on a steady beat. The driver’s log shows 8 times: **2, 5, 8, 11, 14, 20, 23, 26**.',
        'One stop in the middle was never written down — not the first, not the last. Which time is [[pink|missing]]?',
      ],
      note: 'Numbers with the same gap every time are an arithmetic progression (AP). One term fell out of this one.',
      scene: {
        kind: 'story',
        headline: 'Find the stop that fell out of the log',
        props: [
          { icon: 'car', label: 'Bus log', sub: '8 times written', tone: 'orange', badge: '8' },
          { icon: 'clock', label: 'Steady beat', sub: 'same gap each time', tone: 'blue' },
          { icon: 'magnifier', label: 'Missing stop', sub: 'which time?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'First and last are always in the log. This time: add it up.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Halve the log, or add it all up?',
      tone: 'pink',
      body: [
        'The main way asks the middle stop “are you on time?” and throws half the log away with each answer: 3 looks for 8 times.',
        'This way does [[orange|plain adding]]: work out what the **full** timetable adds up to, add up the log, and subtract. It reads every time once, but there is no searching at all.',
      ],
      note: 'Same log, same answer: one way hunts for the hole, the other never looks for it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the missing time',
        cards: [
          {
            title: 'Halve the log',
            lines: ['ask the middle: on time?', 'throw half away', '8 times → 3 looks'],
            value: 'log n',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Add it all up',
            lines: ['full timetable total', 'minus the log’s total', '8 times → 8 adds'],
            value: 'n adds',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'Here we follow the adding: more reads, nothing to search.',
      },
    },
    {
      id: 'key-idea',
      label: 'The idea',
      title: 'Full total − log total = the missing stop',
      tone: 'purple',
      body: [
        'If the log were complete, its times would add up to the **full total**. Every time that is in the log appears in both totals and cancels out.',
        'So whatever is left after subtracting is exactly the [[pink|missing time]], and we never have to find where the hole is.',
      ],
      note: 'The ? marks the hole only in this picture. The code never looks for it.',
      scene: {
        kind: 'array',
        headline: 'The full timetable vs. the log',
        rows: [
          { label: 'timetable', values: timetable },
          { label: 'log', values: [2, 5, 8, 11, 14, '?', 20, 23, 26] },
        ],
        frames: [
          {
            hint: 'The full timetable has 9 stops. The log has the same times, minus one.',
            marks: [
              { row: 0, from: 0, to: 8, tone: 'blue', style: 'bracket' },
              { row: 1, from: 5, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'Every logged time has a twin in the timetable: they cancel when we subtract.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 0, from: 6, to: 8, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 6, to: 8, tone: 'green', style: 'done' },
              { row: 1, from: 5, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'Only one timetable time has no twin. Full total − log total leaves just that one.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'faint', style: 'done' },
              { row: 0, from: 6, to: 8, tone: 'faint', style: 'done' },
              { row: 0, from: 5, tone: 'pink', style: 'ring' },
              { row: 1, from: 5, tone: 'faint', style: 'fill' },
            ],
            say: { text: 'full total − log total = the missing time', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'gap',
      label: 'One gap',
      title: 'How long is one gap?',
      tone: 'blue',
      body: [
        'The full timetable had 9 stops, so there were **8 equal gaps** from the first stop to the last. The log has 8 numbers, so n = 8 is also the number of gaps.',
        'One gap = (last − first) ÷ n = (26 − 2) ÷ 8 = [[blue|3 minutes]].',
      ],
      note: 'This works without knowing where the hole is: the first and last stops are always there.',
      scene: {
        kind: 'array',
        headline: 'First 2, last 26, eight gaps between',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'First 2, last 26. Nine stops make 8 gaps, so difference = (26 − 2) / 8 = 3.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'last − first', value: '26 − 2 = 24', tone: 'blue' },
              { label: 'n', value: '8', tone: 'purple' },
              { label: 'difference', value: '24 / 8 = 3', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'full-total',
      label: 'The full total',
      title: 'Add the full timetable in one go',
      tone: 'teal',
      body: [
        'The full timetable runs from 2 to 26 in steps of 3: **9 stops**. Pair the first with the last: 2 + 26 = [[blue|28]]. The next pair, 5 + 23, is 28 too, and so is every pair.',
        'Nine stops make 4½ pairs of 28, so the full total is 9 × 28 ÷ 2 = [[teal|126]].',
      ],
      note: 'The code writes first + last as 2 × a[0] + n × difference = 4 + 24 = 28, since last = 2 + 8 × 3.',
      scene: {
        kind: 'array',
        headline: 'Four pairs of 28, and 14 in the middle',
        rows: [{ label: 'timetable', values: timetable }],
        frames: [
          {
            hint: 'The full timetable: 9 stops from 2 to 26, one every 3 minutes.',
            marks: [{ from: 0, to: 8, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'stops', value: 'n + 1 = 9', tone: 'purple' },
              { label: 'difference', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Pair the ends: 2 + 26, 5 + 23, 8 + 20, 11 + 17. Every pair makes 28.',
            hops: [
              { from: 0, to: 8, tone: 'blue', label: '28' },
              { from: 1, to: 7, tone: 'teal' },
              { from: 2, to: 6, tone: 'purple' },
              { from: 3, to: 5, tone: 'orange' },
            ],
            marks: [{ from: 4, tone: 'pink', style: 'ring' }],
            board: [{ label: 'first + last', value: '2 + 26 = 28', tone: 'blue' }],
          },
          {
            hint: '14 in the middle is half of 28. So 9 stops = 4½ pairs: 9 × 28 / 2 = 126.',
            hops: [
              { from: 0, to: 8, tone: 'blue', label: '28' },
              { from: 1, to: 7, tone: 'teal' },
              { from: 2, to: 6, tone: 'purple' },
              { from: 3, to: 5, tone: 'orange' },
            ],
            marks: [{ from: 4, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'each pair', value: '28', tone: 'blue' },
              { label: 'full total', value: '9 × 28 / 2 = 126', tone: 'teal' },
            ],
            say: { text: 'expectedTotal = 126', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'add-log',
      label: 'Add up the log',
      title: 'Add up every time in the log',
      tone: 'orange',
      body: [
        'Now walk the log once, left to right, adding each time to a running [[orange|actualTotal]]. It starts at 0.',
      ],
      note: 'Ticks mark times already added. The ring is the one being added now.',
      scene: {
        kind: 'array',
        headline: 'One running total, one pass',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'actualTotal starts at 0. Nothing is added yet.',
            board: [{ label: 'actualTotal', value: '0', tone: 'orange' }],
          },
          ...addFrames,
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Subtract: the missing time is 17',
      tone: 'pink',
      body: [
        'The full timetable adds up to [[teal|126]]. The log adds up to [[orange|109]]. The difference is the stop nobody wrote down: 126 − 109 = [[pink|17]].',
        'Check: 14 → 17 → 20 fills the 6-minute hole with two 3-minute gaps.',
      ],
      note: 'Answer: 17, the same as the main way. Every time was read once.',
      scene: {
        kind: 'array',
        headline: 'The bus at minute 17 was never logged',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: '126 − 109 = 17. It belongs between 14 and 20, where the gap was 6.',
            marks: [{ from: 0, to: 7, tone: 'green', style: 'done' }],
            hops: [{ from: 4, to: 5, tone: 'pink', label: '17 goes here' }],
            board: [
              { label: 'full total', value: '126', tone: 'teal' },
              { label: 'log total', value: '109', tone: 'orange' },
              { label: 'missing', value: '126 − 109 = 17', tone: 'pink' },
            ],
            say: { text: '14 → 17 → 20: every gap is 3 again ✓', tone: 'green' },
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
        'difference is the one-gap size. expectedTotal is the full timetable’s total, from the pairing trick. The loop adds up the log, and the answer is what is left over.',
      ],
      note: 'A falling log (26, 23, …, 2) works too: the gap is −3 and the totals still match.',
      scene: {
        kind: 'code',
        code: 'func findMissingInAp(a []int) int {\n\tn := len(a)\n\tdifference := (a[n-1] - a[0]) / n\n\texpectedTotal := (n + 1) * (2*a[0] + n*difference) / 2\n\tactualTotal := 0\n\tfor _, value := range a {\n\t\tactualTotal += value\n\t}\n\treturn expectedTotal - actualTotal\n}',
        notes: [
          {
            match: 'n := len(a)',
            note: '8 times in the log',
            tone: 'blue',
            role: 'setup',
            why: 'One time is missing, so the full log would have n + 1 = 9 times.',
          },
          {
            match: 'difference := (a[n-1] - a[0]) / n',
            note: 'one gap: (26 − 2) / 8 = 3',
            tone: 'orange',
            role: 'setup',
            why: 'The ends are never the missing one, so the 8 gaps between 2 and 26 give the step.',
          },
          {
            match: 'expectedTotal :=',
            note: 'full total: 9 × 28 / 2 = 126',
            tone: 'purple',
            role: 'setup',
            why: 'The series-sum formula gives the total with no gap in one step, instead of halving the log.',
          },
          {
            match: 'actualTotal := 0',
            note: 'the running total starts at 0',
            tone: 'green',
            role: 'setup',
            why: 'The logged times are added up to compare with the full total.',
          },
          {
            match: 'for _, value := range a',
            note: 'each logged time once',
            tone: 'green',
            role: 'loop',
            why: 'Adding all n times is O(n) — the price of not using binary search’s O(log n).',
          },
          {
            match: 'actualTotal += value',
            note: 'add each logged time → 109',
            tone: 'green',
            role: 'update',
            why: '2, 7, 15, 26, 40, 60, 83, 109.',
          },
          {
            match: 'return expectedTotal - actualTotal',
            note: '126 − 109 = 17',
            tone: 'pink',
            role: 'result',
            why: 'Only the missing time is in the full total but not the logged one, so the difference is that time.',
          },
        ],
        cost: {
          time: 'one pass to add up the log → O(n)',
          space: 'two totals and the gap → O(1)',
        },
      },
    },
  ],
};

export default spec;
