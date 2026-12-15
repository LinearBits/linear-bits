import type { GridFrame, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: "2*3-4*5" → [-34, -10, -14, -10, 10] (the Go order; same as the main way).
 * Parse: nums = [2, 3, 4, 5], ops = [*, -, *]. Instrumented trace of the table
 * (results[start][end] = values of nums[start..end-1]; drawn as columns 2…4 etc.):
 *   1 number : 2 · 3 · 4 · 5
 *   2 numbers: 2*3 → [6] · 3-4 → [-1] · 4*5 → [20]
 *   3 numbers: 2…4 → * last: 2 * -1 = -2, - last: 6 - 4 = 2 → [-2, 2]
 *              3…5 → - last: 3 - 20 = -17, * last: -1 * 5 = -5 → [-17, -5]
 *   4 numbers: 2…5 → first * last: 2 * -17 = -34, 2 * -5 = -10 · - last: 6 - 20 = -14
 *                    last * last: -2 * 5 = -10, 2 * 5 = 10
 * 12 values made in all (1 + 1 + 1 + 2 + 2 + 5).
 */

type Col = SpecCell[];
const empty: Col = ['', '', '', '', ''];
const one = (v: SpecCell): Col => [v, '', '', '', ''];
const two = (a: SpecCell, b: SpecCell): Col => [a, b, '', '', ''];

/** Build the 5 × 10 grid from columns (one column per piece). */
const table = (cols: Col[]): SpecCell[][] =>
  [0, 1, 2, 3, 4].map((r) =>
    [...cols, ...Array<Col>(10 - cols.length).fill(empty)].map((c) => c[r]!),
  );

const singles = [one(2), one(3), one(4), one(5)];
const short = [...singles, one(6), one(-1), one(20), two(-2, 2), two(-17, -5)];

type Mark = NonNullable<GridFrame['marks']>[number];
const left = (c: number, r2 = 0): Mark => ({ r: 0, c, r2, tone: 'blue', style: 'ring' });
const right = (c: number, r2 = 0): Mark => ({ r: 0, c, r2, tone: 'orange', style: 'ring' });
const made = (c: number, r: number, r2 = r): Mark => ({ r, c, r2, tone: 'green', style: 'fill' });

type Board = NonNullable<GridFrame['board']>;
const chips = (piece: string, last: string, gives: string): Board => [
  { label: 'piece', value: piece, tone: 'purple' },
  { label: 'last', value: last, tone: 'red' },
  { label: 'gives', value: gives, tone: 'green' },
];

const tableScene = {
  kind: 'grid' as const,
  colLabels: ['2', '3', '4', '5', '2*3', '3-4', '4*5', '2…4', '3…5', '2…5'],
  gaps: { cols: [3, 6, 8] },
};

const all5 = [-34, -10, -14, -10, 10];

const spec: ScribbleSpec = {
  itemId: 'imp-39-different-ways-to-add-parentheses',
  solution: {
    approachId: 'bottom-up-interval-dp',
    label: 'Bottom-up interval DP',
    file: 'variants/bottom-up-interval-dp.go',
  },
  title: 'Ways to Add Parentheses, small to big',
  kicker: 'Fill a table of every piece of the sum, shortest pieces first',
  steps: [
    {
      id: 'story',
      label: 'The blackboard',
      title: 'Brackets change the answer',
      tone: 'teal',
      body: [
        'The blackboard says [[blue|2*3-4*5]]. Pretend you don’t know which sign goes first. Brackets decide the order.',
        'Put brackets in **every** possible way and list the answer each way gives. Equal answers are listed again.',
      ],
      note: 'Only +, - and * appear. Each way brackets every operator, so the order is fully fixed.',
      scene: {
        kind: 'story',
        headline: 'Every way to bracket 2*3-4*5',
        props: [
          { icon: 'scroll', label: '2*3-4*5', sub: '3 operators', tone: 'blue' },
          { icon: 'puzzle', label: 'Add brackets', sub: 'every way', tone: 'orange' },
          { icon: 'chart', label: 'All answers', sub: 'one per way', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: solve the small pieces first, in a table.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Top-down, or bottom-up?',
      tone: 'pink',
      body: [
        'The main way starts from the whole sum: pick a sign to go last, solve each side (splitting again), and keep a notebook so no piece is solved twice.',
        'This way turns it around: solve [[green|every short piece first]] and keep all their values in a table. A longer piece then only looks up its two parts.',
      ],
      note: 'Same splits, same values: only the order changes, and there is no recursion at all.',
      scene: {
        kind: 'cards',
        headline: 'Two orders for the same work',
        cards: [
          {
            title: 'Split, then dig',
            lines: ['start from the whole sum', 'solve both sides first', 'notebook by piece text'],
            value: 'top-down',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Small pieces up',
            lines: ['a table of every piece', 'shortest pieces first', 'loops, no calls'],
            value: 'bottom-up',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Same 5 answers. Here we fill the table from small to big.',
      },
    },
    {
      id: 'parse',
      label: 'Numbers and signs',
      title: 'First, pull the sum apart',
      tone: 'blue',
      body: [
        'Read the sum once, left to right. Digits build a number; a sign ends it. The numbers go in [[blue|nums]] and the signs in [[red|ops]].',
        'Sign number k sits between number k and number k + 1.',
      ],
      note: 'A long number like 12 is read digit by digit: 1, then 1 × 10 + 2 = 12.',
      scene: {
        kind: 'array',
        headline: '2*3-4*5 as numbers and signs',
        rows: [
          { label: 'sum', values: [2, '*', 3, '-', 4, '*', 5] },
          { label: 'nums', values: ['', '', '', ''] },
          { label: 'ops', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'The sum as written: number, sign, number, sign …',
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
              { row: 0, from: 5, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Numbers go in nums: 2, 3, 4, 5. Signs go in ops: *, -, *.',
            values: [
              [2, '*', 3, '-', 4, '*', 5],
              [2, 3, 4, 5],
              ['*', '-', '*'],
            ],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' },
              { row: 2, from: 0, to: 2, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'nums', value: '4 numbers', tone: 'blue' },
              { label: 'ops', value: '3 signs', tone: 'red' },
            ],
          },
          {
            hint: 'ops[1] is the -, and it sits between nums[1] = 3 and nums[2] = 4.',
            marks: [
              { row: 2, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, to: 2, tone: 'blue', style: 'ring' },
            ],
            links: [
              { from: [2, 1], to: [1, 1], tone: 'red' },
              { from: [2, 1], to: [1, 2], tone: 'red' },
            ],
            say: { text: 'sign k joins number k and number k + 1', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Short to long',
      title: 'Solve the pieces from short to long',
      tone: 'orange',
      body: [
        'A **piece** is a run of numbers from the sum, with the signs between them. Any split cuts a piece into two **shorter** pieces.',
        'So solve the pieces from short to long. When a piece is split, both parts are already in the [[green|table]]: just read them.',
      ],
      note: 'In the table, 2…4 means the piece from the 2 to the 4: 2*3-4. The whole sum, 2…5, comes last.',
      scene: {
        kind: 'growth',
        headline: 'Pieces from short to long',
        rows: [
          { left: '1 number', right: '2 · 3 · 4 · 5' },
          { left: '2 numbers', right: '2*3 · 3-4 · 4*5' },
          { left: '3 numbers', right: '2*3-4 · 3-4*5' },
          { left: '4 numbers', right: '2*3-4*5' },
        ],
        mood: 'happy',
        footer: 'Each piece’s two parts are always shorter than it.',
      },
    },
    {
      id: 'short-pieces',
      label: 'Fill the table',
      title: 'Short pieces fill the table',
      tone: 'green',
      body: [
        'One column per piece; its values stack up in the column. For each piece, every sign inside takes a turn going last: pair every [[blue|left]] value with every [[orange|right]] value.',
      ],
      note: 'The ringed cells are read from the table; the green cells are new.',
      scene: {
        ...tableScene,
        headline: 'One column per piece, its values below',
        cells: table([]),
        frames: [
          {
            hint: 'The empty table: short pieces on the left, the whole sum on the right.',
          },
          {
            hint: 'A piece with one number has one value: the number itself.',
            values: table(singles),
            marks: [made(0, 0), made(1, 0), made(2, 0), made(3, 0)],
          },
          {
            hint: '2*3 has one sign. Left 2, right 3: 2 * 3 = 6.',
            values: table([...singles, one(6)]),
            marks: [left(0), right(1), made(4, 0)],
            board: chips('2*3', '*', '6'),
          },
          {
            hint: '3-4: left 3, right 4. 3 - 4 = -1.',
            values: table([...singles, one(6), one(-1)]),
            marks: [left(1), right(2), made(5, 0)],
            board: chips('3-4', '-', '-1'),
          },
          {
            hint: '4*5: left 4, right 5. 4 * 5 = 20.',
            values: table([...singles, one(6), one(-1), one(20)]),
            marks: [left(2), right(3), made(6, 0)],
            board: chips('4*5', '*', '20'),
          },
          {
            hint: '2*3-4 with the * last: left 2, right 3-4 → 2 * -1 = -2.',
            values: table([...singles, one(6), one(-1), one(20), one(-2)]),
            marks: [left(0), right(5), made(7, 0)],
            board: chips('2*3-4', '*', '2 * -1 = -2'),
          },
          {
            hint: 'Now the - last: left 2*3, right 4 → 6 - 4 = 2.',
            values: table([...singles, one(6), one(-1), one(20), two(-2, 2)]),
            marks: [left(4), right(2), made(7, 1)],
            board: chips('2*3-4', '-', '6 - 4 = 2'),
          },
          {
            hint: '3-4*5 with the - last: left 3, right 4*5 → 3 - 20 = -17.',
            values: table([...singles, one(6), one(-1), one(20), two(-2, 2), one(-17)]),
            marks: [left(1), right(6), made(8, 0)],
            board: chips('3-4*5', '-', '3 - 20 = -17'),
          },
          {
            hint: 'Now the * last: left 3-4, right 5 → -1 * 5 = -5.',
            values: table(short),
            marks: [left(5), right(3), made(8, 1)],
            board: chips('3-4*5', '*', '-1 * 5 = -5'),
          },
        ],
      },
    },
    {
      id: 'whole-sum',
      label: 'The whole sum',
      title: 'The whole sum just reads its parts',
      tone: 'purple',
      body: [
        'Last comes the longest piece, the whole sum. Its three signs take turns going last, and every part they need is already in the table.',
        'A part with two values gives two answers.',
      ],
      note: 'Nothing is worked out twice: 4*5 was written down once and read whenever it was needed.',
      scene: {
        ...tableScene,
        headline: 'Column 2…5 is the whole sum',
        cells: table(short),
        frames: [
          {
            hint: 'The whole sum 2*3-4*5 has 3 signs. Each takes a turn going last.',
            marks: [{ r: 0, c: 9, r2: 4, tone: 'purple', style: 'ring' }],
            board: [{ label: 'piece', value: '2*3-4*5', tone: 'purple' }],
          },
          {
            hint: 'First * last: left 2, right 3…5 = -17 or -5. 2 * -17 = -34, 2 * -5 = -10.',
            values: table([...short, two(-34, -10)]),
            marks: [left(0), right(8, 1), made(9, 0, 1)],
            board: chips('2*3-4*5', 'first *', '-34, -10'),
          },
          {
            hint: 'The - last: left 2*3 = 6, right 4*5 = 20. 6 - 20 = -14.',
            values: table([...short, [-34, -10, -14, '', '']]),
            marks: [left(4), right(6), made(9, 2)],
            board: chips('2*3-4*5', '-', '6 - 20 = -14'),
          },
          {
            hint: 'Last * last: left 2…4 = -2 or 2, right 5. -2 * 5 = -10, 2 * 5 = 10.',
            values: table([...short, all5]),
            marks: [left(7, 1), right(3), made(9, 3, 4)],
            board: chips('2*3-4*5', 'last *', '-10, 10'),
          },
          {
            hint: 'Every sign had its turn. The whole-sum column holds the answer.',
            marks: [{ r: 0, c: 9, r2: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: '5 values', tone: 'green' }],
            say: { text: 'the last column is the answer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five ways, five answers',
      tone: 'pink',
      body: [
        'Read down the whole-sum column: [[pink|-34, -10, -14, -10, 10]]. One answer per way to bracket.',
        '-10 appears **twice**: 2 * ((3-4)*5) and (2*(3-4)) * 5 are different ways that land on the same value.',
      ],
      note: 'Answer for "2*3-4*5": [-34, -10, -14, -10, 10], in any order, duplicates kept.',
      scene: {
        kind: 'array',
        headline: 'All five results',
        rows: [{ label: 'answers', values: all5 }],
        frames: [
          {
            hint: 'Five answers, one for each bracketing.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'ways', value: '5', tone: 'pink' }],
          },
          {
            hint: 'Boxes 1 and 3 are both -10: two different ways, one value. Both stay.',
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'ways', value: '5', tone: 'pink' }],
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
        'The first loop splits the sum into nums and ops. results[start][end] is one column of the table: the values of the numbers from start up to end − 1. The loops fill it from short pieces to long.',
      ],
      note: 'ops[split-1] is the sign between nums[split-1] and nums[split]: the one that goes last.',
      scene: {
        kind: 'code',
        code: "func operatorCombinations(expr string) []int {\n\tnums := []int{}\n\tops := []byte{}\n\tvalue := 0\n\tfor i := 0; i < len(expr); i++ {\n\t\tc := expr[i]\n\t\tif c >= '0' && c <= '9' {\n\t\t\tvalue = value*10 + int(c-'0')\n\t\t\tcontinue\n\t\t}\n\t\tnums = append(nums, value)\n\t\tops = append(ops, c)\n\t\tvalue = 0\n\t}\n\tnums = append(nums, value)\n\tcount := len(nums)\n\tresults := make([][][]int, count)\n\tfor start := range results {\n\t\tresults[start] = make([][]int, count+1)\n\t\tresults[start][start+1] = []int{nums[start]}\n\t}\n\tfor length := 2; length <= count; length++ {\n\t\tfor start := 0; start+length <= count; start++ {\n\t\t\tend := start + length\n\t\t\tvalues := []int{}\n\t\t\tfor split := start + 1; split < end; split++ {\n\t\t\t\top := ops[split-1]\n\t\t\t\tfor _, left := range results[start][split] {\n\t\t\t\t\tfor _, right := range results[split][end] {\n\t\t\t\t\t\tswitch op {\n\t\t\t\t\t\tcase '+':\n\t\t\t\t\t\t\tvalues = append(values, left+right)\n\t\t\t\t\t\tcase '-':\n\t\t\t\t\t\t\tvalues = append(values, left-right)\n\t\t\t\t\t\tdefault:\n\t\t\t\t\t\t\tvalues = append(values, left*right)\n\t\t\t\t\t\t}\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t\tresults[start][end] = values\n\t\t}\n\t}\n\treturn results[0][count]\n}\n",
        notes: [
          {
            match: 'nums := []int{}',
            note: 'the numbers: 2 3 4 5',
            tone: 'blue',
            role: 'setup',
            why: 'The table works on positions, so the numbers are read out of the text first.',
          },
          {
            match: 'ops := []byte{}',
            note: 'the signs: * - *',
            tone: 'red',
            role: 'setup',
            why: 'Sign i sits between number i and number i + 1.',
          },
          {
            match: 'value := 0',
            note: 'the number being read',
            tone: 'blue',
            role: 'setup',
            why: 'Digits arrive one at a time and build this number up.',
          },
          {
            match: 'for i := 0; i < len(expr)',
            note: 'read the sum one character at a time',
            tone: 'blue',
            role: 'loop',
            why: 'One pass splits "2*3-4*5" into numbers and signs.',
          },
          {
            match: 'c := expr[i]',
            note: 'this character',
            tone: 'blue',
            role: 'lookup',
            why: 'Either a digit or a sign.',
          },
          {
            match: "if c >= '0' && c <= '9'",
            note: 'a digit: grow the number',
            tone: 'blue',
            role: 'branch',
            why: 'Digits belong to the number being read.',
          },
          {
            match: "value = value*10 + int(c-'0')",
            note: 'add the digit on',
            tone: 'blue',
            role: 'update',
            why: 'Lets numbers have more than one digit, like 23.',
          },
          {
            match: 'continue',
            note: 'keep reading',
            tone: 'blue',
            role: 'guard',
            why: 'The number isn’t finished until a sign comes.',
          },
          {
            match: 'nums = append(nums, value)',
            note: 'the number is done: file it',
            tone: 'blue',
            role: 'push',
            why: 'A sign means the number before it is complete.',
          },
          {
            match: 'ops = append(ops, c)',
            note: 'a sign ends the number',
            tone: 'red',
            role: 'push',
            why: 'The sign is filed next to its numbers: ops = [* - *].',
          },
          {
            match: 'value = 0',
            note: 'start a fresh number',
            tone: 'blue',
            role: 'update',
            why: 'The next digits build the next number.',
          },
          {
            match: 'nums = append(nums, value)',
            note: 'file the last number',
            tone: 'blue',
            role: 'push',
            why: 'The last number has no sign after it, so it is filed here.',
          },
          {
            match: 'count := len(nums)',
            note: '4 numbers',
            tone: 'orange',
            role: 'setup',
            why: 'Pieces run from one number to all four.',
          },
          {
            match: 'results := make([][][]int, count)',
            note: 'the table: every piece’s values',
            tone: 'teal',
            role: 'setup',
            why: 'results[start][end] holds every value of the piece from number start up to end.',
          },
          {
            match: 'for start := range results',
            note: 'one row per start',
            tone: 'teal',
            role: 'loop',
            why: 'Every number can start a piece.',
          },
          {
            match: 'results[start] = make([][]int, count+1)',
            note: 'room for every end',
            tone: 'teal',
            role: 'setup',
            why: 'end runs up to count, so each row needs count + 1 slots.',
          },
          {
            match: 'results[start][start+1] = []int{nums[start]}',
            note: 'one-number piece: just itself',
            tone: 'blue',
            role: 'store',
            why: 'A piece with one number has one value: itself.',
          },
          {
            match: 'for length := 2; length <= count',
            note: 'short pieces before long ones',
            tone: 'orange',
            role: 'loop',
            why: 'A long piece reads its shorter halves from the table, so they must be filled first.',
          },
          {
            match: 'for start := 0; start+length <= count',
            note: 'every piece of this length',
            tone: 'orange',
            role: 'loop',
            why: 'For length 2: 2*3, 3-4 and 4*5.',
          },
          {
            match: 'end := start + length',
            note: 'the piece stops before end',
            tone: 'orange',
            role: 'setup',
            why: 'The piece is nums[start] up to nums[end − 1].',
          },
          {
            match: 'values := []int{}',
            note: 'this piece’s values',
            tone: 'green',
            role: 'setup',
            why: 'Collects one value for every way to bracket this piece.',
          },
          {
            match: 'for split := start + 1; split < end',
            note: 'each sign inside takes a turn last',
            tone: 'red',
            role: 'loop',
            why: 'The sign done last splits the piece in two: every choice is a different bracketing.',
          },
          {
            match: 'op := ops[split-1]',
            note: 'the sign at that split',
            tone: 'red',
            role: 'lookup',
            why: 'Sign split − 1 sits between the two halves.',
          },
          {
            match: 'range results[start][split]',
            note: 'left part: read from the table',
            tone: 'blue',
            role: 'lookup',
            why: 'Already in the table, so it is read, never worked out again like in the recursive way.',
          },
          {
            match: 'range results[split][end]',
            note: 'right part: read from the table',
            tone: 'orange',
            role: 'lookup',
            why: 'Each left value meets each right value: 2 × [-17 -5] → -34, -10.',
          },
          {
            match: 'switch op',
            note: 'do that one sign: +, - or *',
            tone: 'green',
            role: 'branch',
            why: 'Joins the two halves with the sign that is done last.',
          },
          { match: "case '+'", note: '+', tone: 'green', role: 'branch', why: 'Adds the halves.' },
          {
            match: 'values = append(values, left+right)',
            note: 'left + right',
            tone: 'green',
            role: 'push',
            why: 'One more way to bracket the piece.',
          },
          {
            match: "case '-'",
            note: '−',
            tone: 'green',
            role: 'branch',
            why: 'Subtracts the halves.',
          },
          {
            match: 'values = append(values, left-right)',
            note: 'left − right: 6 − 20 = -14',
            tone: 'green',
            role: 'push',
            why: 'The - sign done last in 2*3-4*5.',
          },
          {
            match: 'values = append(values, left*right)',
            note: 'left × right',
            tone: 'green',
            role: 'push',
            why: 'The only other sign is *.',
          },
          {
            match: 'results[start][end] = values',
            note: 'write this piece’s values down',
            tone: 'green',
            role: 'store',
            why: 'Longer pieces will read this entry instead of solving it again.',
          },
          {
            match: 'return results[0][count]',
            note: 'the whole sum: the answer',
            tone: 'pink',
            role: 'result',
            why: 'The whole sum, from number 0 to the end: [-34 -10 -14 -10 10].',
          },
        ],
        cost: {
          time: 'one step per value made → O(T), T = all values',
          space: 'the table keeps every piece’s values → O(T)',
        },
      },
    },
  ],
};

export default spec;
