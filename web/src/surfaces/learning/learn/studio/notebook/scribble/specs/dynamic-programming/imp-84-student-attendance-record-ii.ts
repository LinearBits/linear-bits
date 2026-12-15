import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: n = 4 → 43 award-winning records (of 81).
 * Walk grid: two panels, no-A records on top, one-A records below. In each
 * panel yesterday's three boxes (dp) sit above today's three (nd); column =
 * L's at the end. Every move then points down into today's row, never across
 * other numbers.
 */

const e = '';

/** [dp no-A, nd no-A, dp one-A, nd one-A] from yesterday's and today's 2 × 3 boxes. */
const stacked = (dp: SpecCell[][], nd: SpecCell[][]): SpecCell[][] => [
  dp[0]!,
  nd[0]!,
  dp[1]!,
  nd[1]!,
];

const day1 = [
  [1, 1, 0],
  [1, 0, 0],
];
const day2 = [
  [2, 1, 1],
  [3, 1, 0],
];
const day3 = [
  [4, 2, 1],
  [8, 3, 1],
];
const day4 = [
  [7, 4, 2],
  [19, 8, 3],
];
const zeros = [
  [0, 0, 0],
  [0, 0, 0],
];
const blank = [
  [e, e, e],
  [e, e, e],
];

const boxes: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['dp', 'nd', 'dp', 'nd'],
  colLabels: ['0 L', '1 L', '2 L'],
  gaps: { rows: [1] },
};

type Arrow = NonNullable<GridFrame['arrows']>[number];
/** P: every box of a panel's yesterday row flows into today's 0-L box. */
const pMoves: Arrow[] = [0, 2].flatMap((r) =>
  [0, 1, 2].map((c): Arrow => ({ from: [r, c], to: [r + 1, 0], tone: 'green' })),
);
/** L: each box slides one column right into today's row (an LL box can't). */
const lMoves: Arrow[] = [0, 2].flatMap((r) =>
  [0, 1].map((c): Arrow => ({ from: [r, c], to: [r + 1, c + 1], tone: 'orange' })),
);
/** A: the no-A records (top panel) drop into today's one-A, 0-L box. */
const aMove: Arrow[] = [{ from: [0, 2], to: [3, 0], tone: 'red' }];
const yesterday: GridFrame['marks'] = [
  { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
  { r: 2, c: 0, c2: 2, tone: 'blue', style: 'fill' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-84-student-attendance-record-ii',
  title: 'How Attendance Record II works',
  kicker: 'A perfect-attendance award, four school days, and six little boxes',
  steps: [
    {
      id: 'story',
      label: 'The award',
      title: 'Who wins the award?',
      tone: 'teal',
      body: [
        'Every school day your record gets one letter: [[green|P]] present, [[orange|L]] late, or [[red|A]] absent.',
        'You win the award if you have **fewer than 2 A’s** in total and **never 3 L’s in a row**. How many different 4-day records win?',
      ],
      note: 'PLLP wins. LLLP doesn’t (three L’s in a row). APAP doesn’t (two A’s).',
      scene: {
        kind: 'story',
        headline: 'How many 4-day records win?',
        props: [
          { icon: 'book', label: 'Report card', sub: '4 school days', tone: 'blue' },
          { icon: 'clock', label: 'P, L or A', sub: 'one per day', tone: 'orange' },
          { icon: 'trophy', label: 'The award', sub: '< 2 A’s, no LLL', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the winning records — don’t list them.',
      },
    },
    {
      id: 'too-many',
      label: 'List them all?',
      title: 'Write out every record?',
      tone: 'pink',
      body: [
        'Obvious idea: write out every record and check it. Each day has 3 choices, so n days give 3ⁿ records.',
        '4 days is only 81 records (43 of them win). But n can be **100,000**.',
      ],
      note: 'The count gets so huge that the problem only asks for its remainder after dividing by 1,000,000,007.',
      scene: {
        kind: 'growth',
        headline: 'Records to check (3 choices a day)',
        rows: [
          { left: '4 days', right: '81 records' },
          { left: '30 days', right: '205 trillion' },
          { left: '100,000 days', right: '47,713 digits long' },
        ],
        mood: 'dizzy',
        footer: 'We need to count without listing.',
      },
    },
    {
      id: 'six-boxes',
      label: 'Six kinds of record',
      title: 'Only two things matter',
      tone: 'orange',
      body: [
        'To know what may come next, a record only needs to remember two things. One is how many [[red|A’s]] it has (0 or 1). The other is how many [[orange|L’s are at its very end]] (0, 1 or 2).',
        'That sorts every record into one of **six boxes**. We just count how many records sit in each box.',
      ],
      note: 'Records in the same box behave exactly the same from now on.',
      scene: {
        kind: 'grid',
        headline: 'Row = A’s so far · column = L’s at the end',
        rowLabels: ['0 A', '1 A'],
        colLabels: ['0 L', '1 L', '2 L'],
        cells: [
          ['PLP', 'PPL', 'PLL'],
          ['PAP', 'APL', 'ALL'],
        ],
        frames: [
          {
            hint: 'Some 3-day records and their boxes. ALL has one A and ends in two L’s.',
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'red', style: 'fill' },
              { r: 0, c: 2, r2: 1, tone: 'orange', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'moves',
      label: 'Three moves',
      title: 'What each new day does',
      tone: 'purple',
      body: [
        'Add one day to every record. A [[green|P]] ends any run of L’s. An [[orange|L]] makes the run one longer — unless it is already 2. An [[red|A]] is only allowed if there is no A yet.',
      ],
      note: 'Every move sends a whole box of records into another box at once.',
      scene: {
        kind: 'cards',
        headline: 'P, L and A move records between boxes',
        cards: [
          {
            title: 'Present',
            lines: ['L-run back to 0', 'A count stays'],
            value: 'P',
            tone: 'green',
          },
          {
            title: 'Late',
            lines: ['L-run + 1', 'not if it ends LL'],
            value: 'L',
            tone: 'orange',
          },
          {
            title: 'Absent',
            lines: ['A count 0 → 1', 'L-run back to 0', 'only if no A yet'],
            value: 'A',
            tone: 'red',
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Day by day',
      title: 'Count the boxes, day by day',
      tone: 'green',
      body: [
        'Top panel: records with no A. Bottom panel: one A. In each, yesterday’s boxes ([[blue|dp]]) sit above today’s fresh boxes ([[green|nd]]).',
        'Fill today with [[green|P]], then [[orange|L]], then [[red|A]] — the same order as the code.',
      ],
      note: 'Each day only needs the day before. So the code keeps just two sets of six numbers.',
      scene: {
        ...boxes,
        headline: 'top: no A yet · bottom: one A',
        cells: stacked(day1, blank),
        frames: [
          {
            hint: 'Day 1: the records P, L and A — one in each of three boxes.',
            marks: yesterday,
            board: [{ label: 'day 1', value: '3 records', tone: 'blue' }],
          },
          {
            hint: 'Day 2, add P: it ends any L-run. No A: 1 + 1 + 0 = 2. One A: 1 + 0 + 0 = 1.',
            values: stacked(day1, [
              [2, 0, 0],
              [1, 0, 0],
            ]),
            marks: [
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 3, c: 0, tone: 'green', style: 'ring' },
            ],
            arrows: pMoves,
          },
          {
            hint: 'Add L: each box slides one column right. A record ending LL can’t take an L.',
            values: stacked(day1, [
              [2, 1, 1],
              [1, 1, 0],
            ]),
            marks: [
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
            ],
            arrows: lMoves,
          },
          {
            hint: 'Add A, only to the no-A records: 1 + (1 + 1 + 0) = 3. Day 2 has 8 records.',
            values: stacked(day1, day2),
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'red', style: 'fill' },
              { r: 3, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: aMove,
            board: [{ label: 'day 2', value: '8 records', tone: 'green' }],
          },
          {
            hint: 'Day 3: today’s boxes become yesterday’s (dp = nd), and a fresh nd starts at 0.',
            values: stacked(day2, zeros),
            fresh: true,
            marks: yesterday,
          },
          {
            hint: 'Add P: no A 2 + 1 + 1 = 4, one A 3 + 1 + 0 = 4.',
            values: stacked(day2, [
              [4, 0, 0],
              [4, 0, 0],
            ]),
            marks: [
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 3, c: 0, tone: 'green', style: 'ring' },
            ],
            arrows: pMoves,
          },
          {
            hint: 'Add L: slide one column right → 2, 1 with no A and 3, 1 with one A.',
            values: stacked(day2, [
              [4, 2, 1],
              [4, 3, 1],
            ]),
            marks: [
              { r: 0, c: 2, tone: 'red', style: 'cross' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
            ],
            arrows: lMoves,
          },
          {
            hint: 'Add A to the no-A records: 4 + (2 + 1 + 1) = 8. Day 3 has 19 records.',
            values: stacked(day2, day3),
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'red', style: 'fill' },
              { r: 3, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: aMove,
            board: [{ label: 'day 3', value: '19 records', tone: 'green' }],
          },
          {
            hint: 'Day 4, all three moves: P gives 7 and 12, L slides, A adds 7 → 7 4 2 / 19 8 3.',
            values: stacked(day3, day4),
            fresh: true,
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 0, c2: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'one A, 0 L', value: '12 + 7 = 19', tone: 'red' }],
          },
          {
            hint: 'Add up all six of today’s boxes: 7 + 4 + 2 + 19 + 8 + 3 = 43.',
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'pink', style: 'fill' },
              { r: 3, c: 0, c2: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'pink', style: 'ring' },
              { r: 3, c: 0, c2: 2, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'day 4', value: '43 records', tone: 'pink' }],
            say: { text: 'return 43', tone: 'pink' },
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
        'After 4 days the six boxes hold 7, 4, 2, 19, 8 and 3 records: [[pink|43]] winning records out of 81.',
        'The biggest box, 19, is “one A, no L at the end” — lots of ways to be absent once.',
      ],
      note: 'Answer: 43. It is already smaller than 1,000,000,007, so taking the remainder changes nothing here.',
      scene: {
        kind: 'grid',
        headline: 'Day 4: 43 winning records',
        rowLabels: ['0 A', '1 A'],
        colLabels: ['0 L', '1 L', '2 L'],
        cells: day4,
        frames: [
          {
            hint: 'No A: 7 + 4 + 2 = 13. One A: 19 + 8 + 3 = 30. Together 43.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'red', style: 'fill' },
              { r: 0, c: 0, r2: 1, c2: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'no A', value: '13', tone: 'green' },
              { label: 'one A', value: '30', tone: 'red' },
              { label: 'answer', value: '43', tone: 'pink' },
            ],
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
        'Six numbers for yesterday, six for today, and the three moves written out box by box — in the same order you just watched.',
      ],
      note: 'Every sum keeps only its remainder after dividing by 1,000,000,007 (% mod), so the numbers never overflow.',
      scene: {
        kind: 'code',
        code: 'func checkRecord(n int) int {\n\tconst mod = 1_000_000_007\n\tdp := [2][3]int{}\n\tdp[0][0] = 1\n\tdp[0][1] = 1\n\tdp[1][0] = 1\n\tfor i := 2; i <= n; i++ {\n\t\tnd := [2][3]int{}\n\t\tnd[0][0] = (dp[0][0] + dp[0][1] + dp[0][2]) % mod\n\t\tnd[1][0] = (dp[1][0] + dp[1][1] + dp[1][2]) % mod\n\t\tnd[0][1] = dp[0][0]\n\t\tnd[0][2] = dp[0][1]\n\t\tnd[1][1] = dp[1][0]\n\t\tnd[1][2] = dp[1][1]\n\t\tnd[1][0] = (nd[1][0] + dp[0][0] + dp[0][1] + dp[0][2]) % mod\n\t\tdp = nd\n\t}\n\tres := 0\n\tfor a := 0; a < 2; a++ {\n\t\tfor l := 0; l < 3; l++ {\n\t\t\tres = (res + dp[a][l]) % mod\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'const mod',
            note: 'keep only the remainder: counts get huge',
            tone: 'purple',
            role: 'setup',
            why: 'For 100,000 days the counts are far too big for any number type, so the problem asks for the remainder.',
          },
          {
            match: 'dp := [2][3]int{}',
            note: 'six boxes: [A’s so far][L’s at the end]',
            tone: 'blue',
            role: 'setup',
            why: 'A record only needs to remember its A count and its trailing L’s to know what may come next.',
          },
          {
            match: 'dp[0][0] = 1',
            note: 'day 1: P',
            tone: 'green',
            role: 'store',
            why: 'The one-day record P has no A and no L at the end.',
          },
          {
            match: 'dp[0][1] = 1',
            note: 'day 1: L',
            tone: 'orange',
            role: 'store',
            why: 'The record L has no A and one L at the end.',
          },
          {
            match: 'dp[1][0] = 1',
            note: 'day 1: A',
            tone: 'red',
            role: 'store',
            why: 'The record A has one A and no L at the end.',
          },
          {
            match: 'for i := 2; i <= n',
            note: 'one new day at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Each day only needs yesterday’s six boxes.',
          },
          {
            match: 'nd := [2][3]int{}',
            note: 'today starts as six zeros',
            tone: 'green',
            role: 'setup',
            why: 'Today’s counts are built fresh so yesterday’s numbers stay readable.',
          },
          {
            match: 'nd[0][0] = (dp[0][0]',
            note: 'P after no-A records',
            tone: 'green',
            role: 'store',
            why: 'A [[green|P]] ends any run of L’s, so all three no-A boxes flow into “no L at the end”.',
          },
          {
            match: 'nd[1][0] = (dp[1][0]',
            note: 'P after one-A records',
            tone: 'green',
            role: 'store',
            why: 'The same for records that already have their one A.',
          },
          {
            match: 'nd[0][1] = dp[0][0]',
            note: 'L: slide one column right…',
            tone: 'orange',
            role: 'store',
            why: 'An [[orange|L]] makes the run of L’s one longer.',
          },
          {
            match: 'nd[0][2] = dp[0][1]',
            note: 'L after one L: now two at the end',
            tone: 'orange',
            role: 'store',
            why: 'A record ending in one L becomes one ending in LL.',
          },
          {
            match: 'nd[1][1] = dp[1][0]',
            note: 'the same slide for one-A records',
            tone: 'orange',
            role: 'store',
            why: 'Adding L to a one-A record with no trailing L.',
          },
          {
            match: 'nd[1][2] = dp[1][1]',
            note: '…but an LL box can’t take another L',
            tone: 'orange',
            role: 'store',
            why: 'Nothing flows out of the LL boxes with an L — three L’s in a row lose the award.',
          },
          {
            match: 'nd[1][0] = (nd[1][0] + dp[0][0]',
            note: 'A: no-A records get their A',
            tone: 'red',
            role: 'update',
            why: 'An [[red|A]] is allowed only if there is no A yet, and it ends the L run too.',
          },
          {
            match: 'dp = nd',
            note: 'today becomes yesterday',
            tone: 'blue',
            role: 'move',
            why: 'Only one day back is ever needed, so the new boxes replace the old ones.',
          },
          {
            match: 'res := 0',
            note: 'the total of winning records',
            tone: 'pink',
            role: 'setup',
            why: 'Every one of the six boxes holds winning records.',
          },
          {
            match: 'for a := 0; a < 2; a++',
            note: 'both A panels',
            tone: 'pink',
            role: 'loop',
            why: 'Records with no A and with one A both win.',
          },
          {
            match: 'for l := 0; l < 3; l++',
            note: 'every L-ending box',
            tone: 'pink',
            role: 'loop',
            why: '0, 1 or 2 L’s at the end are all allowed.',
          },
          {
            match: 'res = (res + dp[a][l]) % mod',
            note: 'add up all six boxes',
            tone: 'pink',
            role: 'update',
            why: '7 + 4 + 2 + 19 + 8 + 3 = [[pink|43]] for 4 days.',
          },
          {
            match: 'return res',
            note: 'winning records: 43',
            tone: 'pink',
            role: 'result',
            why: '43 of the 81 four-day records win the award.',
          },
        ],
        cost: {
          time: 'six boxes per day → O(n)',
          space: 'two sets of six boxes → O(1)',
        },
      },
    },
  ],
};

export default spec;
