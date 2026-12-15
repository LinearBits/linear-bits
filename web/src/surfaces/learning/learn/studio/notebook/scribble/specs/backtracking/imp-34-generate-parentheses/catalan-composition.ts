import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 3 → ()()(), ()(()), (())(), (()()), ((())) (5 rows, in the Go order).
 * Instrumented trace of the composition (new row = "(" + inside + ")" + after):
 *   0 pairs: [""]
 *   1 pair:  inside "" after ""   → ()
 *   2 pairs: inside "" after ()   → ()()    · inside () after ""   → (())
 *   3 pairs: inside "" after ()() → ()()()  · inside "" after (()) → ()(())
 *            inside () after ()   → (())()  · inside ()() after "" → (()())
 *            inside (()) after "" → ((()))
 * Rows built: 1 + 2 + 5 = 8. List sizes for n = 1…8: 1, 2, 5, 14, 42, 132, 429, 1430.
 * Smaller rows kept (lists 0…n−1): n = 3 → 4, n = 5 → 23, n = 8 → 626.
 */

type Marks = NonNullable<ArrayFrame['marks']>;
type Board = NonNullable<ArrayFrame['board']>;

const cells = (text: string, size: number) =>
  [...text.padEnd(size, ' ')].map((c) => (c === ' ' ? '' : c));

const pairsOf = (row: string) =>
  row === '' ? '"" (0 pairs)' : `${row} (${row.length / 2} pair${row.length === 2 ? '' : 's'})`;

/** One glue move: the inside row, the after row, and the new row they make. */
function glue(inside: string, after: string, hint: string, board: Board): ArrayFrame {
  const made = `(${inside})${after}`;
  const marks: Marks = [
    { row: 2, from: 0, tone: 'pink', style: 'ring' },
    { row: 2, from: inside.length + 1, tone: 'pink', style: 'ring' },
  ];
  if (inside) {
    marks.push({ row: 0, from: 0, to: inside.length - 1, tone: 'blue', style: 'fill' });
    marks.push({ row: 2, from: 1, to: inside.length, tone: 'blue', style: 'fill' });
  }
  if (after) {
    marks.push({ row: 1, from: 0, to: after.length - 1, tone: 'orange', style: 'fill' });
    marks.push({
      row: 2,
      from: inside.length + 2,
      to: made.length - 1,
      tone: 'orange',
      style: 'fill',
    });
  }
  return {
    hint,
    fresh: true,
    values: [cells(inside, 4), cells(after, 4), cells(made, 6)],
    marks,
    board,
  };
}

const three = (inside: string, after: string, k: number): Board => [
  { label: 'inside', value: pairsOf(inside), tone: 'blue' },
  { label: 'after', value: pairsOf(after), tone: 'orange' },
  { label: 'list 3', value: `${k} of 5`, tone: k === 5 ? 'green' : 'pink' },
];

const glueRows = {
  kind: 'array' as const,
  showIndex: false,
  rows: [
    { label: 'inside', values: cells('', 4) },
    { label: 'after', values: cells('', 4) },
    { label: 'new row', values: cells('', 6) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-34-generate-parentheses',
  solution: {
    approachId: 'catalan-composition',
    label: 'Catalan composition',
    file: 'variants/catalan-composition.go',
  },
  title: 'Generate Parentheses by building up',
  kicker: 'Wrap a smaller balanced row in ( ), then add another one after it',
  steps: [
    {
      id: 'story',
      label: 'The brackets',
      title: 'Every balanced row of brackets',
      tone: 'teal',
      body: [
        'You have **3** opening brackets [[blue|(]] and **3** closing brackets [[orange|)]]. Line all six up in a row.',
        'A row is **balanced** when every ( gets its own ) later on, like (()()). List every balanced row.',
      ],
      note: 'Think of ( as opening a box and ) as shutting the newest open box. You can’t shut a box that isn’t open.',
      scene: {
        kind: 'story',
        headline: 'n = 3 pairs: which rows are balanced?',
        props: [
          { icon: 'box', label: 'Three (', sub: 'open a box', tone: 'blue', badge: '3' },
          { icon: 'lock', label: 'Three )', sub: 'shut a box', tone: 'orange', badge: '3' },
          { icon: 'scroll', label: 'Balanced rows', sub: 'list them all', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: build big rows out of smaller rows.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One bracket at a time, or whole rows?',
      tone: 'pink',
      body: [
        'The main way builds one row bracket by bracket: try (, then ), and back up after each finished row.',
        'This way builds [[green|whole lists]]: every balanced row with 1 pair, then with 2 pairs, then 3. Each new row is glued together from rows that are already made.',
      ],
      note: 'The price: the lists for 0, 1 and 2 pairs stay in memory until the end.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make the balanced rows',
        cards: [
          {
            title: 'One at a time',
            lines: ['add ( or ) spot by spot', 'back up after each save', 'the main way'],
            value: '22 calls',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'Build from small',
            lines: [
              '( smaller row ) + another',
              'small lists before big ones',
              'keeps every smaller list',
            ],
            value: '8 rows made',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Same 5 rows. Here we follow the building-up way.',
      },
    },
    {
      id: 'split',
      label: 'Inside and after',
      title: 'Every row is ( inside ) after',
      tone: 'orange',
      body: [
        'Every balanced row starts with (. Find the ) that shuts that very box: the first spot where the open-box count drops back to 0.',
        'Between them sits a smaller balanced row, the [[blue|inside]]. After them sits another one, the [[orange|after]]. The outer pair is 1 pair, so inside and after share the other 2.',
      ],
      note: 'Turn it around: ( + any balanced row + ) + any balanced row is always balanced. That is how we build.',
      scene: {
        kind: 'array',
        headline: 'Split a row at the partner of its first (',
        rows: [
          { label: 'row', values: cells('(())()', 6) },
          { label: 'open now', values: [1, 2, 1, 0, 1, 0] },
        ],
        frames: [
          {
            hint: 'Take (())(). The first ( opens a box. Which ) shuts that very box?',
            marks: [{ row: 0, from: 0, tone: 'pink', style: 'ring' }],
          },
          {
            hint: 'The count first drops back to 0 at spot 3. That ) is the partner.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 3, tone: 'pink', style: 'ring' },
              { row: 1, from: 3, tone: 'pink', style: 'ring' },
            ],
            hops: [{ row: 0, from: 0, to: 3, tone: 'pink', label: 'partners' }],
          },
          {
            hint: 'Inside the pair: (), a balanced row with 1 pair. After it: (), 1 pair too.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 3, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'inside', value: '() (1 pair)', tone: 'blue' },
              { label: 'after', value: '() (1 pair)', tone: 'orange' },
            ],
          },
          {
            hint: 'In (()()) the partner is the very last ). Inside: ()(), 2 pairs. After: nothing.',
            fresh: true,
            values: [cells('(()())', 6), [1, 2, 1, 2, 1, 0]],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 5, tone: 'pink', style: 'ring' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, to: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'inside', value: '()() (2 pairs)', tone: 'blue' },
              { label: 'after', value: '"" (0 pairs)', tone: 'orange' },
            ],
          },
          {
            hint: 'In ()(()) the partner comes at once. Inside: nothing. After: (()), 2 pairs.',
            fresh: true,
            values: [cells('()(())', 6), [1, 0, 1, 2, 1, 0]],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
              { row: 0, from: 2, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'inside', value: '"" (0 pairs)', tone: 'blue' },
              { label: 'after', value: '(()) (2 pairs)', tone: 'orange' },
            ],
            say: { text: '1 outer pair + inside + after = 3 pairs', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'small-lists',
      label: 'Small lists first',
      title: 'Lists for 1 pair and 2 pairs',
      tone: 'blue',
      body: [
        'Start with the list for **0 pairs**: it holds one row, the empty row "".',
        'For each pair count, choose how many pairs go [[blue|inside]], take every row of that size from its list, and every row of the leftover size for [[orange|after]]. Glue: ( inside ) after.',
      ],
      note: 'The empty row "" is what makes the glue work at the edges: () is ( + "" + ) + "".',
      scene: {
        ...glueRows,
        headline: '( inside ) after = new row',
        frames: [
          {
            hint: 'Start: the list for 0 pairs holds just the empty row "".',
            board: [{ label: 'list 0', value: '[""] (1 row)', tone: 'purple' }],
          },
          glue('', '', '1 pair: inside "" and after "" give ( + ) = (). The 1-pair list is [()].', [
            { label: 'inside', value: '"" (0 pairs)', tone: 'blue' },
            { label: 'after', value: '"" (0 pairs)', tone: 'orange' },
            { label: 'list 1', value: '1 row', tone: 'pink' },
          ]),
          glue(
            '',
            '()',
            '2 pairs: inside + after share 1. First 0 + 1: () goes after. New row: ()().',
            [
              { label: 'inside', value: '"" (0 pairs)', tone: 'blue' },
              { label: 'after', value: '() (1 pair)', tone: 'orange' },
              { label: 'list 2', value: '1 of 2', tone: 'pink' },
            ],
          ),
          glue(
            '()',
            '',
            'Then 1 + 0: () inside, nothing after. New row: (()). The 2-pair list is done.',
            [
              { label: 'inside', value: '() (1 pair)', tone: 'blue' },
              { label: 'after', value: '"" (0 pairs)', tone: 'orange' },
              { label: 'list 2', value: '2 of 2', tone: 'green' },
            ],
          ),
        ],
      },
    },
    {
      id: 'three-pairs',
      label: 'Three pairs',
      title: 'Glue the 3-pair rows',
      tone: 'green',
      body: [
        'For **3** pairs, inside and after share 2 pairs: 0 + 2, 1 + 1 or 2 + 0. Every row in the right lists gets paired up.',
        'Nothing is checked and nothing is thrown away: each glued row is balanced by the rule from before.',
      ],
      note: 'inside = 0 uses list 0 with list 2; inside = 1 uses list 1 twice; inside = 2 uses list 2 with list 0.',
      scene: {
        ...glueRows,
        headline: 'Inside + after = 2 pairs',
        frames: [
          {
            hint: 'Lists so far: 0 pairs [""], 1 pair [()], 2 pairs [()(), (())].',
            board: [
              { label: 'pairs', value: '3', tone: 'purple' },
              { label: 'splits', value: '0+2 · 1+1 · 2+0' },
              { label: 'list 3', value: '0 of 5', tone: 'pink' },
            ],
          },
          glue('', '()()', 'Nothing inside, ()() after: ()()().', three('', '()()', 1)),
          glue('', '(())', 'Nothing inside, (()) after: ()(()).', three('', '(())', 2)),
          glue('()', '()', '() inside, () after: (())().', three('()', '()', 3)),
          glue('()()', '', '()() inside, nothing after: (()()).', three('()()', '', 4)),
          glue(
            '(())',
            '',
            '(()) inside, nothing after: ((())). That was the last pairing.',
            three('(())', '', 5),
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The list for 3 pairs',
      tone: 'pink',
      body: [
        'The 3-pair list is the answer: [[pink|()()(), ()(()), (())(), (()()), ((()))]].',
        'They are the same five rows the bracket-by-bracket way finds, in exactly the reverse order. Any order is allowed.',
      ],
      note: 'Answer for n = 3: these 5 rows, in any order.',
      scene: {
        kind: 'grid',
        headline: 'One balanced row per line, in the Go order',
        rowLabels: ['1', '2', '3', '4', '5'],
        colLabels: ['0', '1', '2', '3', '4', '5'],
        cells: [
          ['(', ')', '(', ')', '(', ')'],
          ['(', ')', '(', '(', ')', ')'],
          ['(', '(', ')', ')', '(', ')'],
          ['(', '(', ')', '(', ')', ')'],
          ['(', '(', '(', ')', ')', ')'],
        ],
        frames: [
          {
            hint: 'Five rows, glued top to bottom.',
            marks: [{ r: 0, c: 0, r2: 4, c2: 5, tone: 'green', style: 'done' }],
            board: [{ label: 'rows', value: '5', tone: 'pink' }],
          },
          {
            hint: 'Pink: the outer pair. Blue: what went inside. Orange: what came after.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'pink', style: 'ring' },
              { r: 0, c: 2, c2: 5, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, c2: 1, tone: 'pink', style: 'ring' },
              { r: 1, c: 2, c2: 5, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, tone: 'pink', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
              { r: 2, c: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 4, c2: 5, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, tone: 'pink', style: 'ring' },
              { r: 3, c: 5, tone: 'pink', style: 'ring' },
              { r: 3, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 4, c: 0, tone: 'pink', style: 'ring' },
              { r: 4, c: 5, tone: 'pink', style: 'ring' },
              { r: 4, c: 1, c2: 4, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'rows', value: '5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What it keeps',
      title: 'The smaller lists stay in memory',
      tone: 'purple',
      body: [
        'Both ways make the same answer rows. This one also keeps every smaller list to the end: the lists for 0, 1, … up to n − 1 pairs.',
        'The answer itself grows fast (the **Catalan numbers** 1, 2, 5, 14, 42 …). The kept rows never outnumber it.',
      ],
      note: 'Counted by running the Go code; the kept rows include the empty row "".',
      scene: {
        kind: 'growth',
        headline: 'Answer rows, and smaller rows kept',
        rows: [
          { left: '3 pairs', right: '5 rows, 4 kept' },
          { left: '5 pairs', right: '42 rows, 23 kept' },
          { left: '8 pairs', right: '1,430 rows, 626 kept' },
        ],
        mood: 'worried',
        footer: 'The bracket-by-bracket way keeps only the answer.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'combinations[k] is the list for k pairs. For each pair count, the loops choose how many pairs go inside, then pair every row that fits inside with every row that goes after.',
      ],
      note: 'In the code, left is the inside row and right is the after row.',
      scene: {
        kind: 'code',
        code: 'func genValidParen(n int) []string {\n\tcombinations := make([][]string, n+1)\n\tcombinations[0] = []string{""}\n\tfor pairs := 1; pairs <= n; pairs++ {\n\t\tfor inside := 0; inside < pairs; inside++ {\n\t\t\tfor _, left := range combinations[inside] {\n\t\t\t\tfor _, right := range combinations[pairs-1-inside] {\n\t\t\t\t\tcombinations[pairs] = append(combinations[pairs], "("+left+")"+right)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn combinations[n]\n}',
        notes: [
          {
            match: 'combinations := make([][]string, n+1)',
            note: 'one list per pair count, 0 to n',
            tone: 'purple',
            role: 'setup',
            why: 'Every list for fewer pairs is kept, because bigger lists are glued from them.',
          },
          {
            match: 'combinations[0] = []string{""}',
            note: '0 pairs: just the empty row',
            tone: 'purple',
            role: 'store',
            why: 'The seed: with no pairs there is one row, the empty one.',
          },
          {
            match: 'for pairs := 1; pairs <= n',
            note: 'small lists before big ones',
            tone: 'green',
            role: 'loop',
            why: 'A list for 3 pairs needs the lists for 0, 1 and 2, so build the small ones first.',
          },
          {
            match: 'for inside := 0; inside < pairs',
            note: 'how many pairs go inside',
            tone: 'blue',
            role: 'loop',
            why: 'The first ( closes after some pairs; those go inside, the rest come after it.',
          },
          {
            match: 'range combinations[inside]',
            note: 'each row that fits inside',
            tone: 'blue',
            role: 'loop',
            why: 'Any balanced row of that size can sit inside the first ( ).',
          },
          {
            match: 'range combinations[pairs-1-inside]',
            note: 'each row for after: the pairs left',
            tone: 'orange',
            role: 'loop',
            why: 'One pair is the outer ( ), so pairs − 1 − inside are left for after it.',
          },
          {
            match: '"("+left+")"+right',
            note: 'glue ( inside ) after',
            tone: 'pink',
            role: 'push',
            why: 'Inside () and after () gives (())(). Every row is built once, with no dead ends to undo.',
          },
          {
            match: 'return combinations[n]',
            note: 'the list for n pairs',
            tone: 'green',
            role: 'result',
            why: '5 rows for 3 pairs: ()()(), ()(()), (())(), (()()), ((())).',
          },
        ],
        cost: {
          time: 'every row of every list is glued once → O(n·Cₙ)',
          space: 'all lists for 0 … n pairs are kept → O(n·Cₙ)',
        },
      },
    },
  ],
};

export default spec;
