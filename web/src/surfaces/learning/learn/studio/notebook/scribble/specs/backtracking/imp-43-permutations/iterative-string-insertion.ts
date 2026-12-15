import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abc" → cba, bca, bac, cab, acb, abc (the order this method builds them).
 * Instrumented trace of variants/iterative-string-insertion.go (letters join one by one,
 * each new letter goes into every gap of every row from the round before):
 *   start: [ "" ]
 *   a: "" gap 0 → a
 *   b: a gap 0 → ba, gap 1 → ab
 *   c: ba gap 0 → cba, gap 1 → bca, gap 2 → bac
 *      ab gap 0 → cab, gap 1 → acb, gap 2 → abc
 *   then each byte row is glued into a string.  ("" → [], the early return.)
 */

type Links = NonNullable<ArrayFrame['links']>;
const copied = (...pairs: [number, number][]): Links =>
  pairs.map(([from, to]) => ({ from: [0, from], to: [1, to], tone: 'blue' }));
const pos = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at, label: 'pos', tone: 'orange' },
];
const lands = (at: number): NonNullable<ArrayFrame['marks']> => [
  { row: 1, from: at, tone: 'orange', style: 'ring' },
];
const next = (...items: string[]) => ({ label: 'next', items });

const leaves = ['cba', 'bca', 'bac', 'cab', 'acb', 'abc'];

const spec: ScribbleSpec = {
  itemId: 'imp-43-permutations',
  solution: {
    approachId: 'iterative-string-insertion',
    label: 'Iterative string insertion',
    file: 'variants/iterative-string-insertion.go',
  },
  title: 'String Permutations by insertion',
  kicker: 'Magnets join the fridge one at a time, and each new one tries every gap',
  steps: [
    {
      id: 'story',
      label: 'Fridge magnets',
      title: 'Every way to arrange a, b, c',
      tone: 'teal',
      body: [
        'Three letter magnets sit on the fridge in a row: [[purple|a]], [[purple|b]], [[purple|c]].',
        'Write down **every** row you can make by moving them around: abc, acb, and so on. Each magnet is used exactly once in every row.',
      ],
      note: 'The letters are all different, so no row can show up twice.',
      scene: {
        kind: 'story',
        headline: 'Shuffle the magnets, write every row',
        props: [
          { icon: 'letters', label: 'Magnets', sub: 'a  b  c', tone: 'purple', badge: '3' },
          { icon: 'house', label: 'The fridge', sub: 'three spots', tone: 'teal' },
          { icon: 'scroll', label: 'Every row', sub: 'abc, acb, …', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'stick', tone: 'faint' },
          { from: 1, to: 2, label: 'write', tone: 'faint', dashed: true },
        ],
        footer: 'This time the magnets join the row one at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap magnets, or slot them in?',
      tone: 'pink',
      body: [
        'The main way keeps **one** row of magnets: swap a magnet into the next spot, shuffle the rest, then swap it back.',
        'This way is different: the magnets join [[green|one at a time]], and each new magnet slots into [[orange|every gap]] of every row made so far. At the end, each row of letters is glued into a word.',
      ],
      note: 'Honest catch: with a repeated letter, like aab, this build would write some words twice. Here every letter is different.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to write every row',
        cards: [
          {
            title: 'Swap in place',
            lines: ['swap a magnet in', 'shuffle the rest', 'swap it back'],
            value: 'O(n·n!)',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Insertion build',
            lines: [
              'magnets join one by one',
              'new magnet tries every gap',
              'keeps a whole round of rows',
            ],
            value: 'O(n·n!)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Same speed: both must write all n! words.',
      },
    },
    {
      id: 'every-gap',
      label: 'Every gap',
      title: 'Each new magnet tries every gap',
      tone: 'orange',
      body: [
        'Start with an **empty** row. Magnet a joins: one place to go. Magnet b joins: [[orange|in front of]] a or [[orange|behind]] it.',
        'Magnet c slots into each of the **3 gaps** of each of those two rows. A row of k magnets always has k + 1 gaps.',
      ],
      note: 'The rounds grow 1 → 2 → 6 rows: 1, then 1 × 2, then 1 × 2 × 3.',
      scene: {
        kind: 'graph',
        headline: 'One round per new magnet',
        nodes: [
          { id: 'r', x: 50, y: 0 },
          { id: 'a', x: 50, y: 30 },
          { id: 'ba', x: 25, y: 62 },
          { id: 'ab', x: 75, y: 62 },
          { id: 'cba', x: 6, y: 96 },
          { id: 'bca', x: 23, y: 96 },
          { id: 'bac', x: 40, y: 96 },
          { id: 'cab', x: 60, y: 96 },
          { id: 'acb', x: 77, y: 96 },
          { id: 'abc', x: 94, y: 96 },
        ],
        edges: [
          { from: 'r', to: 'a' },
          { from: 'a', to: 'ba' },
          { from: 'a', to: 'ab' },
          { from: 'ba', to: 'cba' },
          { from: 'ba', to: 'bca' },
          { from: 'ba', to: 'bac' },
          { from: 'ab', to: 'cab' },
          { from: 'ab', to: 'acb' },
          { from: 'ab', to: 'abc' },
        ],
        frames: [
          {
            hint: 'Before any magnet joins there is one row, and it is empty.',
            hide: ['a', 'ba', 'ab', ...leaves],
            labels: { r: '[ ]' },
            nodes: { r: 'current' },
            strip: { label: 'rows', items: ['[ ]'] },
          },
          {
            hint: 'Magnet a joins. An empty row has just one gap, so the only row is a.',
            hide: ['ba', 'ab', ...leaves],
            labels: { r: '[ ]' },
            nodes: { r: 'visited', a: 'current' },
            edges: [{ from: 'r', to: 'a', tone: 'green' }],
            strip: { label: 'rows', items: ['a'] },
          },
          {
            hint: 'Magnet b joins: in front of a gives ba, behind a gives ab.',
            hide: leaves,
            labels: { r: '[ ]' },
            nodes: { r: 'visited', a: 'visited', ba: 'current', ab: 'current' },
            edges: [
              { from: 'a', to: 'ba', tone: 'green' },
              { from: 'a', to: 'ab', tone: 'green' },
            ],
            strip: { label: 'rows', items: ['ba', 'ab'] },
          },
          {
            hint: 'Magnet c goes into the 3 gaps of ba: cba, bca, bac.',
            hide: ['cab', 'acb', 'abc'],
            labels: { r: '[ ]' },
            nodes: {
              r: 'visited',
              a: 'visited',
              ba: 'current',
              ab: 'visited',
              cba: 'done',
              bca: 'done',
              bac: 'done',
            },
            edges: [
              { from: 'ba', to: 'cba', tone: 'green' },
              { from: 'ba', to: 'bca', tone: 'green' },
              { from: 'ba', to: 'bac', tone: 'green' },
            ],
            strip: next('cba', 'bca', 'bac'),
          },
          {
            hint: 'Then into the 3 gaps of ab: cab, acb, abc. Six rows, and none repeats.',
            labels: { r: '[ ]' },
            nodes: {
              r: 'visited',
              a: 'visited',
              ba: 'visited',
              ab: 'current',
              cba: 'done',
              bca: 'done',
              bac: 'done',
              cab: 'done',
              acb: 'done',
              abc: 'done',
            },
            edges: [
              { from: 'ab', to: 'cab', tone: 'green' },
              { from: 'ab', to: 'acb', tone: 'green' },
              { from: 'ab', to: 'abc', tone: 'green' },
            ],
            strip: { label: 'rows', items: leaves },
            say: { text: '1 × 2 × 3 = 6 rows', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Round 2: magnet b slots in',
      tone: 'blue',
      body: [
        'After round 1 the list holds one row: a. Magnet b is the new one. Each new row is a **brand-new** row of letters, one spot longer than the old row.',
        '[[orange|pos]] is the gap the new magnet takes. The [[blue|blue]] arrows show old magnets being copied across.',
      ],
      scene: {
        kind: 'array',
        headline: 'Old row a, new magnet b',
        rows: [
          { label: 'old', values: ['a'] },
          { label: 'new', values: ['', ''] },
        ],
        frames: [
          {
            hint: 'The only old row is a. Its gaps: in front (pos 0) and behind (pos 1).',
            strip: next(),
            board: [{ label: 'new magnet', value: 'b', tone: 'orange' }],
          },
          {
            hint: 'pos 0: b takes spot 0, and a is copied one spot to the right → ba.',
            values: [['a'], ['b', 'a']],
            pointers: pos(0),
            marks: lands(0),
            links: copied([0, 1]),
            strip: next('ba'),
            board: [{ label: 'new magnet', value: 'b', tone: 'orange' }],
          },
          {
            hint: 'pos 1: a is copied first, then b goes behind it → ab. Round 2 is done.',
            values: [['a'], ['a', 'b']],
            fresh: true,
            pointers: pos(1),
            marks: lands(1),
            links: copied([0, 0]),
            strip: next('ba', 'ab'),
            board: [{ label: 'new magnet', value: 'b', tone: 'orange' }],
            say: { text: 'the new rows replace the old: ba, ab', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'box-by-box',
      label: 'Spot by spot',
      title: 'One slot-in, spot by spot',
      tone: 'purple',
      body: [
        'Round 3 starts with the old row b a. Watch magnet c go into gap 1, between b and a.',
        'Three moves: copy the magnets [[blue|before the gap]], put the [[orange|new magnet]] in the gap, copy the magnets [[blue|after it]] one spot further right.',
      ],
      note: 'The old row is never changed. The next gap starts again from the same b a.',
      scene: {
        kind: 'array',
        headline: 'Magnet c into gap 1 of b a',
        rows: [
          { label: 'old', values: ['b', 'a'] },
          { label: 'row', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'A new row of 3 empty spots: one more than the old row.',
            pointers: pos(1),
            board: [
              { label: 'new magnet', value: 'c', tone: 'orange' },
              { label: 'pos', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Copy the part before the gap: the b in old spot 0 goes to row spot 0.',
            values: [
              ['b', 'a'],
              ['b', '', ''],
            ],
            pointers: pos(1),
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'bracket' }],
            links: copied([0, 0]),
            board: [
              { label: 'new magnet', value: 'c', tone: 'orange' },
              { label: 'pos', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'The new magnet takes the gap: row spot 1 = c.',
            values: [
              ['b', 'a'],
              ['b', 'c', ''],
            ],
            pointers: pos(1),
            marks: lands(1),
            board: [
              { label: 'new magnet', value: 'c', tone: 'orange' },
              { label: 'pos', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Copy the rest: the a in old spot 1 goes to row spot 2. The new row is b c a.',
            values: [
              ['b', 'a'],
              ['b', 'c', 'a'],
            ],
            pointers: pos(1),
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'bracket' }],
            links: copied([1, 2]),
            board: [
              { label: 'new magnet', value: 'c', tone: 'orange' },
              { label: 'new row', value: 'bca', tone: 'green' },
            ],
            say: { text: 'after the gap, every magnet moves one spot right', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'round-3',
      label: 'Round 3',
      title: 'Round 3: six new rows',
      tone: 'green',
      body: [
        'Now the whole round. For each old row, magnet c takes gap 0, then gap 1, then gap 2, the one behind the end.',
        'Every new row goes onto the [[green|next]] list. When both old rows are done, there are no letters left to add.',
      ],
      note: 'Each new row is made from scratch, so nothing is crossed out: a fresh row every time.',
      scene: {
        kind: 'array',
        headline: 'Old rows ba and ab, new magnet c',
        rows: [
          { label: 'old', values: ['b', 'a'] },
          { label: 'new', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Round 3 begins with the first old row, b a.',
            strip: next(),
            board: [{ label: 'new magnet', value: 'c', tone: 'orange' }],
          },
          {
            hint: 'pos 0: c goes in front of everything → c b a.',
            values: [
              ['b', 'a'],
              ['c', 'b', 'a'],
            ],
            pointers: pos(0),
            marks: lands(0),
            links: copied([0, 1], [1, 2]),
            strip: next('cba'),
          },
          {
            hint: 'pos 1: c slots between b and a → b c a.',
            values: [
              ['b', 'a'],
              ['b', 'c', 'a'],
            ],
            fresh: true,
            pointers: pos(1),
            marks: lands(1),
            links: copied([0, 0], [1, 2]),
            strip: next('cba', 'bca'),
          },
          {
            hint: 'pos 2, behind the end: b a c. That old row is used up.',
            values: [
              ['b', 'a'],
              ['b', 'a', 'c'],
            ],
            fresh: true,
            pointers: pos(2),
            marks: lands(2),
            links: copied([0, 0], [1, 1]),
            strip: next('cba', 'bca', 'bac'),
          },
          {
            hint: 'Next old row: a b. pos 0 → c a b.',
            values: [
              ['a', 'b'],
              ['c', 'a', 'b'],
            ],
            fresh: true,
            pointers: pos(0),
            marks: lands(0),
            links: copied([0, 1], [1, 2]),
            strip: next('cba', 'bca', 'bac', 'cab'),
          },
          {
            hint: 'pos 1 → a c b.',
            values: [
              ['a', 'b'],
              ['a', 'c', 'b'],
            ],
            fresh: true,
            pointers: pos(1),
            marks: lands(1),
            links: copied([0, 0], [1, 2]),
            strip: next('cba', 'bca', 'bac', 'cab', 'acb'),
          },
          {
            hint: 'pos 2 → a b c. Six new rows: round 3 is done, and every letter is in.',
            values: [
              ['a', 'b'],
              ['a', 'b', 'c'],
            ],
            fresh: true,
            pointers: pos(2),
            marks: lands(2),
            links: copied([0, 0], [1, 1]),
            strip: next(...leaves),
            say: { text: '2 old rows × 3 gaps = 6 new rows', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Glue each row into a word',
      tone: 'pink',
      body: [
        'Each row is still a list of single letters. The last loop glues every row into one string: c, b, a becomes [[pink|cba]].',
        'Here are the six words, in the order the build made them. Each letter sits in each spot exactly twice.',
      ],
      note: 'Any order of the six strings is a correct answer. An empty string gives an empty list straight away.',
      scene: {
        kind: 'grid',
        headline: 'All 3! = 6 words',
        colLabels: ['0', '1', '2'],
        rowLabels: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
        cells: [
          ['c', 'b', 'a'],
          ['b', 'c', 'a'],
          ['b', 'a', 'c'],
          ['c', 'a', 'b'],
          ['a', 'c', 'b'],
          ['a', 'b', 'c'],
        ],
        frames: [
          {
            hint: 'cba · bca · bac · cab · acb · abc. The c walks down each group of three.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'purple', style: 'fill' },
              { r: 3, c: 0, r2: 5, c2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
              { r: 4, c: 1, tone: 'orange', style: 'ring' },
              { r: 5, c: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '6 strings', tone: 'pink' }],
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
        'The outer loop is one round per letter. Inside, every old row and every gap gets a brand-new row of bytes: copy the front, drop in the letter, copy the back. Last, every row is glued into a string.',
      ],
      note: 'Rows are []byte, the letters as small numbers; string(permutation) turns one back into a word.',
      scene: {
        kind: 'code',
        code: 'func permString(text string) []string {\n\tif len(text) == 0 {\n\t\treturn []string{}\n\t}\n\tpermutations := [][]byte{{}}\n\tfor _, value := range []byte(text) {\n\t\tnext := make([][]byte, 0, len(permutations)*(len(text)+1))\n\t\tfor _, permutation := range permutations {\n\t\t\tfor position := 0; position <= len(permutation); position++ {\n\t\t\t\trow := make([]byte, len(permutation)+1)\n\t\t\t\tcopy(row[:position], permutation[:position])\n\t\t\t\trow[position] = value\n\t\t\t\tcopy(row[position+1:], permutation[position:])\n\t\t\t\tnext = append(next, row)\n\t\t\t}\n\t\t}\n\t\tpermutations = next\n\t}\n\tresult := make([]string, 0, len(permutations))\n\tfor _, permutation := range permutations {\n\t\tresult = append(result, string(permutation))\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if len(text) == 0',
            note: 'no letters: no words at all',
            tone: 'red',
            role: 'guard',
            why: 'With no letters this method returns no words, not one empty word.',
          },
          {
            match: 'return []string{}',
            note: 'an empty list',
            tone: 'red',
            role: 'result',
            why: '"abc" has letters, so this is skipped; for "" no words come back, not one empty word.',
          },
          {
            match: 'permutations := [][]byte{{}}',
            note: 'start: one empty row',
            tone: 'purple',
            role: 'setup',
            why: 'An empty row is the seed: the first magnet has exactly one place to go.',
          },
          {
            match: 'for _, value := range []byte(text)',
            note: 'one round per new magnet',
            tone: 'orange',
            role: 'loop',
            why: 'Magnets join one at a time: a, then b, then c.',
          },
          {
            match: 'next := make([][]byte, 0',
            note: 'the new round’s rows',
            tone: 'green',
            role: 'setup',
            why: 'Each old row grows into (length + 1) new ones, so the room is known ahead.',
          },
          {
            match: 'for _, permutation := range permutations',
            note: 'every old row…',
            tone: 'blue',
            role: 'loop',
            why: 'Every row from the last round gets the new magnet, so none is missed.',
          },
          {
            match: 'position <= len(permutation)',
            note: '…and every gap, behind the end too',
            tone: 'orange',
            role: 'loop',
            why: 'A row of 2 has 3 gaps: front, middle and back. Each gap makes a new word.',
          },
          {
            match: 'row := make([]byte',
            note: 'a fresh row, one spot longer',
            tone: 'purple',
            role: 'setup',
            why: 'A brand-new slice per row, so no two rows share memory.',
          },
          {
            match: 'copy(row[:position]',
            note: 'copy the magnets before the gap',
            tone: 'blue',
            role: 'store',
            why: 'Magnets in front of the gap keep their spots.',
          },
          {
            match: 'row[position] = value',
            note: 'the new magnet takes the gap',
            tone: 'orange',
            role: 'store',
            why: 'c into gap 1 of "ba" gives "bca".',
          },
          {
            match: 'copy(row[position+1:]',
            note: 'the rest slides one spot right',
            tone: 'blue',
            role: 'store',
            why: 'Everything after the gap moves one spot to make room.',
          },
          {
            match: 'next = append(next, row)',
            note: 'keep the new row',
            tone: 'green',
            role: 'push',
            why: 'Each new row is a different word, and no word is made twice.',
          },
          {
            match: 'permutations = next',
            note: 'round done: new rows replace old',
            tone: 'pink',
            role: 'update',
            why: 'The shorter rows are done with once each has grown.',
          },
          {
            match: 'result := make([]string, 0, len(permutations))',
            note: 'room for every word',
            tone: 'green',
            role: 'setup',
            why: '3 letters make 6 words, so the size is known.',
          },
          {
            match: 'for _, permutation := range permutations',
            note: 'every finished row',
            tone: 'green',
            role: 'loop',
            why: 'The rows are bytes; they still need turning into strings.',
          },
          {
            match: 'string(permutation)',
            note: 'glue each row into a word',
            tone: 'green',
            role: 'push',
            why: 'cba, bca, bac, cab, acb, abc: the order the rows were built in.',
          },
          {
            match: 'return result',
            note: 'all 6 words',
            tone: 'green',
            role: 'result',
            why: 'cba bca bac cab acb abc: 3 letters give 3 × 2 × 1 = 6 words, each built once.',
          },
        ],
        cost: {
          time: 'n! words, each built in n steps → O(n · n!)',
          space: 'n! words of n letters, plus the round before',
        },
      },
    },
  ],
};

export default spec;
