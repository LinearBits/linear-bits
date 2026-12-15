import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): grid = [[0,1,0],[1,0,1],[0,1,0]] → true.
 *
 * Instrumented trace of the XOR-parity Go (first = grid[0][0] = 0),
 * test = cell ^ grid[row][0] ^ grid[0][column] ^ first:
 *   (0,0) 0^0^0^0=0  (0,1) 1^0^1^0=0  (0,2) 0^0^0^0=0
 *   (1,0) 1^1^0^0=0  (1,1) 0^1^1^0=0  (1,2) 1^1^0^0=0
 *   (2,0) 0^0^0^0=0  (2,1) 1^0^1^0=0  (2,2) 0^0^0^0=0   → true
 * Tweak (as the reference): (2,2) on → [[0,1,0],[1,0,1],[0,1,1]]:
 *   the first eight tests give 0 as above; (2,2) 1^0^0^0=1 → return false.
 * Key idea check: pressing row 1 then column 1 on the first wall turns it all off;
 * lamp (1,1)'s corners go 0 1 1 0 → 0 1 0 1 → 0 0 0 0 (always an even count).
 */

type Marks = NonNullable<GridFrame['marks']>;

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2'],
};

const lamps = [
  [0, 1, 0],
  [1, 0, 1],
  [0, 1, 0],
];

const tweaked = [
  [0, 1, 0],
  [1, 0, 1],
  [0, 1, 1],
];

const lit = (grid: number[][]): Marks =>
  grid.flatMap((row, r) =>
    row.flatMap((value, c): Marks =>
      value === 1 ? [{ r, c, tone: 'yellow', style: 'fill' }] : [],
    ),
  );

/** Lamps already tested, in scan order: the first `count` of the 9. */
const tested = (count: number): Marks =>
  Array.from({ length: count }, (_, i): Marks[number] => ({
    r: Math.floor(i / 3),
    c: i % 3,
    tone: 'green',
    style: 'done',
  }));

/**
 * The lamp under test (pink) and the other corners of its rectangle (purple).
 * In row 0 or column 0 the rectangle is flat, so corners repeat; each is ringed once.
 */
const corners = (r: number, c: number): Marks => {
  const others: [number, number][] = [
    [0, 0],
    [0, c],
    [r, 0],
  ];
  const seen = new Set([`${r},${c}`]);
  const rings = others.flatMap(([cr, cc]): Marks => {
    if (seen.has(`${cr},${cc}`)) return [];
    seen.add(`${cr},${cc}`);
    return [{ r: cr, c: cc, tone: 'purple', style: 'ring' }];
  });
  return [...rings, { r, c, tone: 'pink', style: 'ring' }];
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-remove-all-ones-with-row-and-column-flips',
  solution: {
    approachId: 'xor-parity-invariant',
    label: 'XOR parity invariant',
    file: 'variants/xor-parity-invariant.go',
  },
  title: 'Remove All Ones by corner XOR',
  kicker: 'Every switch flips 0 or 2 corners of a rectangle, so odd corners stay odd',
  steps: [
    {
      id: 'story',
      label: 'The lamp wall',
      title: 'Can you switch every lamp off?',
      tone: 'teal',
      body: [
        'A wall has 9 lamps in a 3 × 3 grid: [[yellow|1 = on]], 0 = off. Every **row** has a switch, and every **column** has a switch.',
        'Pressing a switch flips **every** lamp on its line: on goes off, off goes on. Can some presses turn all 9 lamps off?',
      ],
      note: 'You may press any switches, any number of times, in any order.',
      scene: {
        kind: 'story',
        headline: 'All lamps off?',
        props: [
          {
            icon: 'bulb',
            label: 'Lamp wall',
            sub: '1 = on, 0 = off',
            tone: 'yellow',
            badge: '3 × 3',
          },
          { icon: 'key', label: 'Row switches', sub: 'flip a whole row', tone: 'blue' },
          { icon: 'key', label: 'Column switch', sub: 'flip a whole col', tone: 'pink' },
          { icon: 'flag', label: 'Goal', sub: 'every lamp off', tone: 'green' },
        ],
        footer: 'This time: one four-lamp test for every lamp.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Compare rows, or test corners?',
      tone: 'pink',
      body: [
        'The main way uses row 0 as a pattern: every other row must be a **copy** of it or its **exact opposite**, tracked with two flags per row.',
        'This way runs one tiny test per lamp: XOR it with the first lamp of its row, the top lamp of its column and the top-left lamp. Any [[red|1]] means the wall can never go dark. Same O(R·C) time and O(1) space — just no flags.',
      ],
      note: 'Same wall, same answer — a different thing to check.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot a stuck wall',
        cards: [
          {
            title: 'Copy or opposite',
            lines: ['row 0 is the pattern', 'each row: copy or opposite', 'two flags per row'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Corner XOR',
            lines: [
              'lamp ^ its row start',
              '^ its column top ^ corner',
              'must be 0 for every lamp',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the corner test: an XOR parity check.',
      },
    },
    {
      id: 'corners',
      label: 'Four corners',
      title: 'A switch flips 0 or 2 corners',
      tone: 'orange',
      body: [
        'Pick a lamp and draw the rectangle from it to the top-left lamp. A row switch hits [[blue|0 or 2]] of its four corners, and so does a column switch — never 1 or 3.',
        'So an **odd** number of corners on stays odd forever. A dark wall has 0 on everywhere, so every rectangle must start even. XOR of four lamps is 1 exactly when an odd number are on.',
      ],
      note: 'And if every lamp passes, a plan always exists: the main way’s presses work.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'The rectangle of lamp (1, 1)',
        cells: lamps,
        frames: [
          {
            hint: 'Lamp (1, 1) and its corners (0, 0), (0, 1), (1, 0): 0, 1, 1, 0. Two on: even.',
            marks: [...lit(lamps), ...corners(1, 1)],
            board: [
              { label: 'corners', value: '0 1 1 0', tone: 'purple' },
              { label: 'XOR', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Press row 1: corners (1, 0) and (1, 1) flip. Now 0 1 0 1 — still even.',
            values: [
              [0, 1, 0],
              [0, 1, 0],
              [0, 1, 0],
            ],
            marks: [
              ...lit([
                [0, 1, 0],
                [0, 1, 0],
                [0, 1, 0],
              ]),
              { r: 1, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              ...corners(1, 1),
            ],
            board: [
              { label: 'pressed', value: 'row 1', tone: 'blue' },
              { label: 'corners', value: '0 1 0 1', tone: 'purple' },
              { label: 'XOR', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Press column 1: corners (0, 1) and (1, 1) flip. Now 0 0 0 0 — the wall is dark!',
            values: [
              [0, 0, 0],
              [0, 0, 0],
              [0, 0, 0],
            ],
            marks: [{ r: 0, c: 1, r2: 2, tone: 'pink', style: 'ring' }, ...corners(1, 1)],
            board: [
              { label: 'pressed', value: 'row 1, column 1', tone: 'pink' },
              { label: 'corners', value: '0 0 0 0', tone: 'purple' },
              { label: 'XOR', value: '0', tone: 'green' },
            ],
            say: { text: 'the corners’ XOR never changed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'test-every',
      label: 'Test every lamp',
      title: 'Test every lamp, row by row',
      tone: 'green',
      body: [
        'first = the top-left lamp = 0. For each lamp, work out [[purple|lamp ^ row start ^ column top ^ first]]. A 1 means an odd rectangle: return false.',
        'Lamps in row 0 or column 0 always pass: the lamp itself is counted twice, and x ^ x = 0.',
      ],
      note: '^ is XOR: 1 when the two bits differ, 0 when they match.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'first = 0 (top-left)',
        cells: lamps,
        frames: [
          {
            hint: 'first = grid[0][0] = 0. Now test the lamps one by one, row by row.',
            marks: [...lit(lamps), { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [{ label: 'first', value: '0', tone: 'teal' }],
          },
          {
            hint: 'Row 0: each lamp is its own column top, so it cancels out. 0, 0, 0 — all pass.',
            marks: [...lit(lamps), ...tested(3)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'row 0 tests', value: '0, 0, 0', tone: 'green' },
            ],
          },
          {
            hint: '(1, 0) is its own row start: 1 ^ 1 ^ 0 ^ 0 = 0. Pass.',
            marks: [...lit(lamps), ...tested(3), ...corners(1, 0)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'test', value: '1 ^ 1 ^ 0 ^ 0 = 0', tone: 'green' },
            ],
          },
          {
            hint: '(1, 1): lamp 0, row start 1, column top 1, first 0. 0 ^ 1 ^ 1 ^ 0 = 0. Pass.',
            marks: [...lit(lamps), ...tested(4), ...corners(1, 1)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'test', value: '0 ^ 1 ^ 1 ^ 0 = 0', tone: 'green' },
            ],
          },
          {
            hint: '(1, 2): lamp 1, row start 1, column top 0. 1 ^ 1 ^ 0 ^ 0 = 0. Pass.',
            marks: [...lit(lamps), ...tested(5), ...corners(1, 2)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'test', value: '1 ^ 1 ^ 0 ^ 0 = 0', tone: 'green' },
            ],
          },
          {
            hint: '(2, 0) is its own row start: 0 ^ 0 ^ 0 ^ 0 = 0. Pass.',
            marks: [...lit(lamps), ...tested(6), ...corners(2, 0)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'test', value: '0 ^ 0 ^ 0 ^ 0 = 0', tone: 'green' },
            ],
          },
          {
            hint: '(2, 1): lamp 1, row start 0, column top 1. 1 ^ 0 ^ 1 ^ 0 = 0. Pass.',
            marks: [...lit(lamps), ...tested(7), ...corners(2, 1)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'test', value: '1 ^ 0 ^ 1 ^ 0 = 0', tone: 'green' },
            ],
          },
          {
            hint: '(2, 2): 0 ^ 0 ^ 0 ^ 0 = 0. Every lamp passed: return true.',
            marks: [...lit(lamps), ...tested(8), ...corners(2, 2)],
            board: [
              { label: 'first', value: '0', tone: 'teal' },
              { label: 'test', value: '0 ^ 0 ^ 0 ^ 0 = 0', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'all 9 tests gave 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'stuck',
      label: 'A stuck wall',
      title: 'Turn one more lamp on…',
      tone: 'red',
      body: [
        'Now switch on the lamp at (2, 2). The first eight lamps give 0, exactly as before.',
        'But (2, 2) gives 1 ^ 0 ^ 0 ^ 0 = [[red|1]]: its rectangle has one lamp on. Every press flips 0 or 2 of those corners, so one corner stays on forever.',
      ],
      note: 'The code returns false the moment one lamp fails.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Same wall, (2, 2) switched on',
        cells: tweaked,
        frames: [
          {
            hint: 'Lamps (0, 0) to (2, 1) all pass, just as before.',
            marks: [...lit(tweaked), ...tested(8)],
            board: [{ label: 'first', value: '0', tone: 'teal' }],
          },
          {
            hint: '(2, 2): lamp 1, row start 0, column top 0. 1 ^ 0 ^ 0 ^ 0 = 1: return false.',
            marks: [...lit(tweaked), ...tested(8), ...corners(2, 2)],
            board: [
              { label: 'test', value: '1 ^ 0 ^ 0 ^ 0 = 1', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'Try it anyway: press column 1. Row 0 goes dark; corner (2, 2) is still on.',
            values: [
              [0, 0, 0],
              [1, 1, 1],
              [0, 0, 1],
            ],
            marks: [
              ...lit([
                [0, 0, 0],
                [1, 1, 1],
                [0, 0, 1],
              ]),
              { r: 0, c: 1, r2: 2, tone: 'pink', style: 'ring' },
              ...corners(2, 2),
            ],
            board: [
              { label: 'pressed', value: 'column 1', tone: 'pink' },
              { label: 'corners', value: '0 0 0 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Press row 1 too: eight lamps off, but (2, 2) stays on. Its rectangle is still odd.',
            values: [
              [0, 0, 0],
              [0, 0, 0],
              [0, 0, 1],
            ],
            marks: [
              { r: 2, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              ...corners(2, 2),
            ],
            board: [
              { label: 'pressed', value: 'column 1, row 1', tone: 'blue' },
              { label: 'corners', value: '0 0 0 1', tone: 'purple' },
              { label: 'XOR', value: '1', tone: 'red' },
            ],
            say: { text: 'one corner on: no press can fix it', tone: 'red' },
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
        'For our wall all 9 tests gave [[green|0]], so the answer is [[green|true]]. With (2, 2) switched on, its test gave [[red|1]], so that wall gives false.',
        'The code never presses a switch: it only checks that every rectangle starts even.',
      ],
      note: 'Answer: true (and false for the wall with one extra lamp).',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Every lamp passed',
        cells: lamps,
        frames: [
          {
            hint: 'All 9 lamps passed their corner test: the wall can go dark.',
            marks: [...lit(lamps), ...tested(9)],
            board: [
              { label: 'tests', value: '9 × 0', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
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
        'first is the top-left lamp. Two loops visit every lamp, and one line does the corner test: XOR the lamp with its row start, its column top and first.',
      ],
      note: 'Every lamp is tested once, with no flags and no second grid.',
      scene: {
        kind: 'code',
        code: 'func removeOnes(grid [][]int) bool {\n\tif len(grid) == 0 || len(grid[0]) == 0 {\n\t\treturn true\n\t}\n\tfirst := grid[0][0]\n\tfor row := 0; row < len(grid); row++ {\n\t\tfor column := 0; column < len(grid[0]); column++ {\n\t\t\tif grid[row][column]^grid[row][0]^grid[0][column]^first != 0 {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(grid) == 0',
            note: 'no lamps at all…',
            tone: 'green',
            role: 'guard',
            why: 'An empty wall has no grid[0][0] to read, so settle it before the test.',
          },
          {
            match: 'return true',
            note: '…is already dark',
            tone: 'green',
            role: 'result',
            why: 'With no lamps on, nothing needs switching off.',
          },
          {
            match: 'first := grid[0][0]',
            note: 'the top-left lamp',
            tone: 'teal',
            role: 'lookup',
            why: 'Every rectangle in the test shares this corner, so it is read once instead of per lamp.',
          },
          {
            match: 'for row := 0',
            note: 'every lamp, row by row…',
            tone: 'orange',
            role: 'loop',
            why: 'Each lamp makes one rectangle with row 0 and column 0, and every one must pass.',
          },
          {
            match: 'for column := 0',
            note: '…left to right',
            tone: 'orange',
            role: 'loop',
            why: 'All 9 lamps of the 3 × 3 wall are tested once; no switches are actually pressed.',
          },
          {
            match: '^first != 0',
            note: 'lamp ^ row start ^ column top ^ corner',
            tone: 'purple',
            role: 'compare',
            why: 'A switch flips 0 or 2 of these four corners, so their XOR never changes: it must already be 0.',
          },
          {
            match: 'return false',
            note: 'odd rectangle: stuck forever',
            tone: 'red',
            role: 'result',
            why: 'No pressing can fix an odd rectangle, so one bad lamp, like a lit (2,2), ends the test.',
          },
          {
            match: 'return true',
            note: 'every lamp passed',
            tone: 'green',
            role: 'result',
            why: 'All rectangles are even, so pressing the right rows and columns turns the wall dark.',
          },
        ],
        cost: {
          time: 'one test per lamp → O(R·C)',
          space: 'just first and the loop counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
