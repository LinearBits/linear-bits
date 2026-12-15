import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: chars = "abc", k = 2 → [aa ab ac ba bb bc ca cb cc] (Go output, same order).
 * Instrumented trace: the outer call loops a, b, c for dial 1; each inner call loops
 * a, b, c for dial 2 and saves when the path has 2 letters. 9 saves, 3 inner calls.
 */

const _ = '';
const letters = ['a', 'b', 'c'];

type Frame = ArrayFrame;
/** Dial 1 shows letters[d1]; dial 2 shows letters[d2] (or nothing). */
const turn = (
  d1: number,
  d2: number | null,
  saved: number,
  hint: string,
  last?: string,
): Frame => ({
  hint,
  values: [letters, [letters[d1] ?? _, d2 === null ? _ : (letters[d2] ?? _)]],
  pointers: [
    { row: 1, at: d2 === null ? 0 : 1, label: d2 === null ? 'dial 1' : 'dial 2', tone: 'orange' },
  ],
  marks: [
    { row: 0, from: d2 === null ? d1 : (d2 ?? 0), tone: 'orange', style: 'ring' },
    ...(d2 === null
      ? []
      : [{ row: 1, from: 0, to: 1, tone: 'green' as const, style: 'done' as const }]),
  ],
  board: [
    { label: 'saved', value: String(saved), tone: 'green' },
    ...(last ? [{ label: 'new code', value: last, tone: 'pink' as const }] : []),
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-28-combination-of-subset-strings',
  title: 'How All Length-K Strings works',
  kicker: 'A bike lock with two dials, three letters each, and every code it can show',
  steps: [
    {
      id: 'story',
      label: 'The bike lock',
      title: 'Every code the lock can show',
      tone: 'teal',
      body: [
        'A bike lock has **2** dials. Each dial can show the letter **a**, **b** or **c**.',
        'List every code the lock can show. Letters may repeat (**aa** is a code), and order matters (**ab** and **ba** are different codes).',
      ],
      note: 'In general: every string of length k made from the given letters. Here the letters are “abc” and k = 2.',
      scene: {
        kind: 'story',
        headline: 'List every code',
        props: [
          { icon: 'lock', label: 'Bike lock', sub: '2 dials', tone: 'teal', badge: 'k=2' },
          { icon: 'letters', label: 'Letters', sub: 'a, b, c', tone: 'orange', badge: '3' },
          { icon: 'book', label: 'Every code', sub: 'repeats allowed', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'any on each', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'aa is fine. ab and ba are two codes.',
      },
    },
    {
      id: 'counts',
      label: 'Codes multiply',
      title: 'Each dial multiplies the codes',
      tone: 'pink',
      body: [
        'Dial 1 has 3 choices, and for each of them dial 2 has 3 choices: 3 × 3 = 9 codes.',
        'Every extra dial multiplies by the number of letters again. A 4-dial lock with all 26 letters has 456,976 codes.',
      ],
      note: 'We must write every code, so the list itself is the work.',
      scene: {
        kind: 'growth',
        headline: 'How many codes?',
        rows: [
          { left: 'abc, 2 dials', right: '9 codes' },
          { left: 'abc, 4 dials', right: '81 codes' },
          { left: 'a–z, 4 dials', right: '456,976 codes' },
        ],
        mood: 'worried',
        footer: 'm letters, k dials → m × m × … = mᵏ codes.',
      },
    },
    {
      id: 'not-combos',
      label: 'Not a team pick',
      title: 'Don’t skip repeats or swaps',
      tone: 'orange',
      body: [
        'Picking a team, you would never take the same kid twice, and “ab” would equal “ba”. That gives only ab, ac, bc.',
        'A lock is different. Every dial may show [[orange|any]] letter, even one already used, and every order counts.',
      ],
      note: 'So each dial always loops over all the letters again, starting from a.',
      scene: {
        kind: 'cards',
        headline: 'Team rules or lock rules?',
        cards: [
          {
            title: 'Team rules',
            lines: ['no letter twice', 'ab same as ba', 'only ab, ac, bc'],
            value: '3',
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Lock rules',
            lines: ['any letter on any dial', 'aa is fine, ab ≠ ba', '3 × 3 codes'],
            value: '9',
            tone: 'green',
            icon: 'lock',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'Dial by dial',
      title: 'Set one dial, then the next',
      tone: 'blue',
      body: [
        'Set dial 1 first. For **each** letter on dial 1, try every letter on dial 2. When both dials are set, save the code and turn dial 2 to its next letter.',
        'Drawn as a tree, every branch has the same three children: a, b, c.',
      ],
      note: 'The b and c branches grow the same three leaves: ba bb bc and ca cb cc.',
      scene: {
        kind: 'graph',
        headline: 'The tree under dial 1 = a',
        directed: true,
        nodes: [
          { id: '""', x: 50, y: 5 },
          { id: 'a', x: 20, y: 40 },
          { id: 'b', x: 50, y: 40 },
          { id: 'c', x: 80, y: 40 },
          { id: 'aa', x: 5, y: 80 },
          { id: 'ab', x: 20, y: 80 },
          { id: 'ac', x: 35, y: 80 },
        ],
        edges: [
          { from: '""', to: 'a' },
          { from: '""', to: 'b' },
          { from: '""', to: 'c' },
          { from: 'a', to: 'aa' },
          { from: 'a', to: 'ab' },
          { from: 'a', to: 'ac' },
        ],
        frames: [
          {
            hint: 'No dial set yet (the empty path). Dial 1 can be a, b or c.',
            nodes: { '""': 'current', a: 'frontier', b: 'frontier', c: 'frontier' },
            hide: ['aa', 'ab', 'ac'],
          },
          {
            hint: 'Dial 1 = a. Dial 2 can again be a, b or c, so a repeat is allowed.',
            nodes: {
              '""': 'visited',
              a: 'current',
              aa: 'frontier',
              ab: 'frontier',
              ac: 'frontier',
            },
            edges: [{ from: '""', to: 'a', tone: 'orange', style: 'bold' }],
          },
          {
            hint: 'Each leaf has 2 letters: a full code. Save aa, ab, ac, then back up to b.',
            nodes: { '""': 'visited', a: 'done', aa: 'done', ab: 'done', ac: 'done', b: 'current' },
            tags: { aa: '#1', ab: '#2', ac: '#3' },
            edges: [{ from: '""', to: 'b', tone: 'orange', style: 'bold' }],
            say: { text: 'length k reached → save', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Turn the dials',
      title: 'All nine codes, dial by dial',
      tone: 'green',
      body: [
        'The top row is the letters, tried in order. The bottom row is the lock. [[orange|Ringed]] is the letter going onto the dial right now.',
        'When dial 2 has tried a, b and c, the code goes back to dial 1 and turns it to its next letter.',
      ],
      note: 'A crossed-out letter is a dial being turned to a new letter.',
      scene: {
        kind: 'array',
        headline: 'Dial 2 spins fastest',
        rows: [
          { label: 'letters', values: letters },
          { label: 'lock', values: [_, _] },
        ],
        frames: [
          {
            hint: 'Both dials are blank. Dial 1 will try a, then b, then c.',
            pointers: [{ row: 1, at: 0, label: 'dial 1', tone: 'orange' }],
            board: [{ label: 'saved', value: '0', tone: 'green' }],
          },
          turn(0, null, 0, 'Dial 1 = a. Now dial 2 tries all three letters.'),
          turn(0, 0, 1, 'Dial 2 = a → aa. Both dials set: save!', 'aa'),
          turn(0, 1, 2, 'Turn dial 2 to b → ab. Save.', 'ab'),
          turn(0, 2, 3, 'Dial 2 = c → ac. Save. Dial 2 has no letters left.', 'ac'),
          turn(1, null, 3, 'Back to dial 1: turn it to b. Dial 2 starts again at a.'),
          turn(1, 0, 4, 'ba. Save.', 'ba'),
          turn(1, 1, 5, 'bb. Save. Repeats are fine.', 'bb'),
          turn(1, 2, 6, 'bc. Save. Dial 2 is out of letters again.', 'bc'),
          turn(2, null, 6, 'Dial 1 turns to its last letter, c.'),
          turn(2, 0, 7, 'ca. Save.', 'ca'),
          turn(2, 1, 8, 'cb. Save.', 'cb'),
          {
            ...turn(2, 2, 9, 'cc. Save. Dial 1 is out of letters too: all done!', 'cc'),
            say: { text: '3 × 3 = 9 codes', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Nine codes in a 3 × 3 table',
      tone: 'pink',
      body: [
        'Put dial 1 down the side and dial 2 across the top. Every square is one code, and the codes were saved row by row.',
        'Every letter pairs with every letter, itself included.',
      ],
      note: 'Answer: aa ab ac ba bb bc ca cb cc. Any order is allowed.',
      scene: {
        kind: 'grid',
        headline: 'Row = dial 1, column = dial 2',
        rowLabels: ['a', 'b', 'c'],
        colLabels: ['a', 'b', 'c'],
        cells: [
          ['aa', 'ab', 'ac'],
          ['ba', 'bb', 'bc'],
          ['ca', 'cb', 'cc'],
        ],
        frames: [
          {
            hint: 'The diagonal holds the repeats: aa, bb, cc. ab and ba are two different squares.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'codes', value: '9 = 3²', tone: 'pink' }],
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
        'btSubsetStr is one node of the tree. path holds the dials set so far. A full path becomes a string in the answer.',
      ],
      note: 'string(path) copies the bytes, so later turns of the dials cannot change a saved code.',
      scene: {
        kind: 'code',
        code: 'func combinationSubsetStr(str string, k int) []string {\n\tres := make([]string, 0)\n\tbtSubsetStr([]byte(str), k, []byte{}, &res)\n\treturn res\n}\n\nfunc btSubsetStr(chars []byte, k int, path []byte, res *[]string) {\n\tif len(path) == k {\n\t\t*res = append(*res, string(path))\n\t\treturn\n\t}\n\tfor _, ch := range chars {\n\t\tbtSubsetStr(chars, k, append(path, ch), res)\n\t}\n}\n',
        notes: [
          {
            match: 'res := make([]string, 0)',
            note: 'an empty list of lock codes',
            tone: 'pink',
            role: 'setup',
            why: 'The calls add every finished code here, so the answer is ready the moment the tree is walked.',
          },
          {
            match: 'btSubsetStr([]byte(str), k, []byte{}, &res)',
            note: 'start: every dial blank',
            tone: 'purple',
            role: 'recurse',
            why: 'Bytes are easy to append one dial at a time. The root call has no dial set yet and shares one res with every call.',
          },
          {
            match: 'return res',
            note: 'all nine codes, row by row',
            tone: 'pink',
            role: 'result',
            why: 'After the root returns, every branch a, b, c × a, b, c has saved its code: aa ab ac ba … cc.',
          },
          {
            match: 'if len(path) == k {',
            note: 'every dial set',
            tone: 'green',
            role: 'guard',
            why: 'Once k dials are set the code is complete. That is a leaf of the tree, so we save instead of going deeper.',
          },
          {
            match: '*res = append(*res, string(path))',
            note: 'save a copy of the code',
            tone: 'pink',
            role: 'push',
            why: 'string(path) makes a new string, so later dial turns cannot change a saved code like "ab".',
          },
          {
            match: 'return',
            note: 'back up, turn the dial again',
            tone: 'green',
            role: 'guard',
            why: 'No more dials to set, so this call ends and the parent tries its next letter.',
          },
          {
            match: 'for _, ch := range chars {',
            note: 'all letters, every time: repeats ok',
            tone: 'blue',
            role: 'loop',
            why: 'Unlike picking a team, a lock dial may show any letter again, so each call loops over all of a, b, c from the start.',
          },
          {
            match: 'btSubsetStr(chars, k, append(path, ch), res)',
            note: 'set the next dial, go deeper',
            tone: 'orange',
            role: 'recurse',
            why: 'Puts letter ch on the next dial and asks a deeper call to fill the dials that are still blank.',
          },
        ],
        cost: {
          time: 'mᵏ codes (m letters), k steps to copy each → O(k · mᵏ)',
          space: 'the answer is O(k · mᵏ); the path is k deep',
        },
      },
    },
  ],
};

export default spec;
