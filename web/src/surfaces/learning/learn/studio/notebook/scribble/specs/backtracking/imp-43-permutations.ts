import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abc" → abc, acb, bac, bca, cba, cab (the order the code finds them).
 * Instrumented trace of the catalog solution (low..high = 0..2):
 *   low0 swap 0↔0 abc → low1 swap 1↔1 abc → low2 == high: collect abc
 *                       low1 swap 1↔2 acb → collect acb → undo abc
 *   undo 0↔0; low0 swap 0↔1 bac → collect bac; low1 swap 1↔2 bca → collect bca
 *                       undo 1↔2 bac; undo 0↔1 abc
 *   low0 swap 0↔2 cba → collect cba; low1 swap 1↔2 cab → collect cab
 *                       undo 1↔2 cba; undo 0↔2 abc
 * The string is collected when low == high (one tile left), one level earlier
 * than a version that waits for low to run past the end.
 */

type Pointers = NonNullable<ArrayFrame['pointers']>;
const lh = (low: number, i?: number): Pointers => [
  { at: low, label: 'low', tone: 'purple' },
  { at: 2, label: 'high', tone: 'blue' },
  ...(i === undefined ? [] : [{ at: i, label: 'i', tone: 'orange' as const }]),
];
const fixed = (count: number): NonNullable<ArrayFrame['marks']> =>
  count > 0 ? [{ from: 0, to: count - 1, tone: 'green', style: 'done' }] : [];
const found = (...items: string[]) => ({ label: 'found', items });

const treeLabels = { r: 'abc', x0: 'abc', x1: 'bac', x2: 'cba' };
const all = ['x0', 'x1', 'x2', 'abc', 'acb', 'bac', 'bca', 'cba', 'cab'];
const without = (...shown: string[]): string[] => all.filter((id) => !shown.includes(id));

const spec: ScribbleSpec = {
  itemId: 'imp-43-permutations',
  title: 'How String Permutations works',
  kicker: 'Three fridge magnets, a lot of shuffling, and every way to spell with them',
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
        footer: '3 spots → 3 × 2 × 1 = 6 rows to find.',
      },
    },
    {
      id: 'two-ways',
      label: 'Glue or swap',
      title: 'Build new words, or swap tiles?',
      tone: 'pink',
      body: [
        'One way: start with an empty word, glue on a letter not used yet, and keep a list of used letters. Every step makes a brand-new word.',
        'The neat way: keep **one** row of magnets. [[orange|Swap]] a magnet into the next spot, shuffle the rest, then swap it back.',
      ],
      scene: {
        kind: 'cards',
        headline: 'One row of magnets is enough',
        cards: [
          {
            title: 'Glue new words',
            lines: ['pick an unused letter', 'glue it on the end', 'keep a used list'],
            value: 'extra',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Swap in place',
            lines: ['swap a magnet in', 'shuffle the rest', 'swap it back'],
            value: 'neat',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'low-high',
      label: 'low and high',
      title: 'The part still being shuffled',
      tone: 'purple',
      body: [
        '[[purple|low]] is the spot we are filling now. [[blue|high]] is the last spot. Spots left of low are already decided.',
        'Each step, low moves one spot right. When **low meets high**, only one magnet is left and it has nowhere else to go: the row is finished.',
      ],
      note: 'That is why the code stops at low == high, not one spot later.',
      scene: {
        kind: 'array',
        headline: 'low walks toward high',
        rows: [{ label: 'magnets', values: ['a', 'b', 'c'] }],
        frames: [
          {
            hint: 'low = 0: any of the three magnets can go in spot 0.',
            pointers: lh(0),
            marks: [{ from: 0, to: 2, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'Spot 0 decided. low = 1: two magnets left to try in spot 1.',
            pointers: lh(1),
            marks: [...fixed(1), { from: 1, to: 2, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'low = 2 = high: one magnet, one spot. Write the row down!',
            pointers: lh(2),
            marks: fixed(3),
            say: { text: 'low == high → the row is done', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'The swap tree',
      title: 'Each swap opens a branch',
      tone: 'blue',
      body: [
        'Every circle shows the magnets right **after** a swap. The middle row of circles is spot 0 swapped with spot 0, 1 or 2. The bottom row is spot 1 swapped with spot 1 or 2.',
        'The bottom circles are the finished rows, read left to right.',
      ],
      note: 'Swapping a with c gives cba, so that branch writes cba before cab.',
      scene: {
        kind: 'graph',
        headline: 'Swap at spot 0, then at spot 1',
        nodes: [
          { id: 'r', x: 50, y: 0 },
          { id: 'x0', x: 16, y: 45 },
          { id: 'x1', x: 50, y: 45 },
          { id: 'x2', x: 84, y: 45 },
          { id: 'abc', x: 6, y: 95 },
          { id: 'acb', x: 26, y: 95 },
          { id: 'bac', x: 40, y: 95 },
          { id: 'bca', x: 60, y: 95 },
          { id: 'cba', x: 74, y: 95 },
          { id: 'cab', x: 94, y: 95 },
        ],
        edges: [
          { from: 'r', to: 'x0' },
          { from: 'r', to: 'x1' },
          { from: 'r', to: 'x2' },
          { from: 'x0', to: 'abc' },
          { from: 'x0', to: 'acb' },
          { from: 'x1', to: 'bac' },
          { from: 'x1', to: 'bca' },
          { from: 'x2', to: 'cba' },
          { from: 'x2', to: 'cab' },
        ],
        frames: [
          {
            hint: 'Start: abc. Spot 0 swaps with spot 0 (no change), spot 1 or spot 2.',
            hide: all,
            labels: { r: 'abc' },
            nodes: { r: 'current' },
          },
          {
            hint: 'Swap 0↔0 keeps abc. Then spot 1: keep (abc) or swap 1↔2 (acb).',
            hide: without('x0', 'abc', 'acb'),
            labels: { r: 'abc', x0: 'abc' },
            nodes: { r: 'visited', x0: 'current', abc: 'done', acb: 'done' },
            tags: { x0: '0↔0', abc: '1↔1', acb: '1↔2' },
            strip: found('abc', 'acb'),
          },
          {
            hint: 'Undo, then swap 0↔1: bac. Spot 1 gives bac and bca.',
            hide: without('x0', 'x1', 'abc', 'acb', 'bac', 'bca'),
            labels: { r: 'abc', x0: 'abc', x1: 'bac' },
            nodes: {
              r: 'visited',
              x0: 'visited',
              x1: 'current',
              abc: 'done',
              acb: 'done',
              bac: 'done',
              bca: 'done',
            },
            tags: { x1: '0↔1', bac: '1↔1', bca: '1↔2' },
            strip: found('abc', 'acb', 'bac', 'bca'),
          },
          {
            hint: 'Undo, then swap 0↔2: cba. Spot 1 gives cba and cab. Six rows!',
            labels: treeLabels,
            nodes: {
              r: 'visited',
              x0: 'visited',
              x1: 'visited',
              x2: 'current',
              abc: 'done',
              acb: 'done',
              bac: 'done',
              bca: 'done',
              cba: 'done',
              cab: 'done',
            },
            tags: { x2: '0↔2', cba: '1↔1', cab: '1↔2' },
            strip: found('abc', 'acb', 'bac', 'bca', 'cba', 'cab'),
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run the swaps',
      title: 'Swap, write, swap back',
      tone: 'green',
      body: [
        'The real moves on the fridge. [[orange|i]] is the magnet being swapped into spot [[purple|low]]. [[green|Ticked]] spots are decided.',
        'Every swap is undone on the way back, so each branch starts from the same row.',
      ],
      note: 'A swap with itself (i = low) changes nothing; that is how the magnet already there gets its turn.',
      scene: {
        kind: 'array',
        headline: 'One row of magnets, many swaps',
        rows: [{ label: 'magnets', values: ['a', 'b', 'c'] }],
        frames: [
          {
            hint: 'low = 0, i = 0: a swaps with itself. Nothing moves.',
            pointers: lh(0, 0),
            strip: found(),
          },
          {
            hint: 'low = 1, i = 1: b stays too. Now low = 2 = high: write abc.',
            pointers: lh(2),
            marks: fixed(3),
            strip: found('abc'),
          },
          {
            hint: 'Back at low = 1, i = 2: swap b and c. low meets high: write acb.',
            values: [['a', 'c', 'b']],
            pointers: lh(1, 2),
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('abc', 'acb'),
          },
          {
            hint: 'Undo: abc again. Spot 1 is out of tries, so undo spot 0 (a with a).',
            values: [['a', 'b', 'c']],
            pointers: lh(1, 2),
            hops: [{ from: 1, to: 2, tone: 'green', both: true, label: 'undo' }],
            strip: found('abc', 'acb'),
          },
          {
            hint: 'low = 0, i = 1: swap a and b → bac. Then a stays put in spot 1: write bac.',
            values: [['b', 'a', 'c']],
            pointers: lh(0, 1),
            hops: [{ from: 0, to: 1, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('abc', 'acb', 'bac'),
          },
          {
            hint: 'low = 1, i = 2: swap a and c → bca. Write bca.',
            values: [['b', 'c', 'a']],
            pointers: lh(1, 2),
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('abc', 'acb', 'bac', 'bca'),
          },
          {
            hint: 'Undo spots 1 and 2: bac.',
            values: [['b', 'a', 'c']],
            pointers: lh(1, 2),
            hops: [{ from: 1, to: 2, tone: 'green', both: true, label: 'undo' }],
            marks: fixed(1),
            strip: found('abc', 'acb', 'bac', 'bca'),
          },
          {
            hint: 'Undo spots 0 and 1: abc, the starting row.',
            values: [['a', 'b', 'c']],
            pointers: lh(0, 1),
            hops: [{ from: 0, to: 1, tone: 'green', both: true, label: 'undo' }],
            strip: found('abc', 'acb', 'bac', 'bca'),
          },
          {
            hint: 'low = 0, i = 2: swap a and c → cba. Then b stays put in spot 1: write cba.',
            values: [['c', 'b', 'a']],
            pointers: lh(0, 2),
            hops: [{ from: 0, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('abc', 'acb', 'bac', 'bca', 'cba'),
          },
          {
            hint: 'low = 1, i = 2: swap b and a → cab. Write cab.',
            values: [['c', 'a', 'b']],
            pointers: lh(1, 2),
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            marks: fixed(3),
            strip: found('abc', 'acb', 'bac', 'bca', 'cba', 'cab'),
          },
          {
            hint: 'Undo spots 1 and 2: cba.',
            values: [['c', 'b', 'a']],
            pointers: lh(1, 2),
            hops: [{ from: 1, to: 2, tone: 'green', both: true, label: 'undo' }],
            marks: fixed(1),
            strip: found('abc', 'acb', 'bac', 'bca', 'cba', 'cab'),
          },
          {
            hint: 'Undo spots 0 and 2: abc. The fridge looks untouched, and 6 rows are written.',
            values: [['a', 'b', 'c']],
            pointers: lh(0, 2),
            hops: [{ from: 0, to: 2, tone: 'green', both: true, label: 'undo' }],
            strip: found('abc', 'acb', 'bac', 'bca', 'cba', 'cab'),
            say: { text: 'every swap undone, every row written', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six rows of magnets',
      tone: 'pink',
      body: [
        'Here is every row, in the order the code wrote it. Each letter sits in each spot exactly twice.',
      ],
      note: 'Any order of the six strings is a correct answer.',
      scene: {
        kind: 'grid',
        headline: 'All 3! = 6 rows',
        colLabels: ['0', '1', '2'],
        rowLabels: ['1st', '2nd', '3rd', '4th', '5th', '6th'],
        cells: [
          ['a', 'b', 'c'],
          ['a', 'c', 'b'],
          ['b', 'a', 'c'],
          ['b', 'c', 'a'],
          ['c', 'b', 'a'],
          ['c', 'a', 'b'],
        ],
        frames: [
          {
            hint: 'abc · acb · bac · bca · cba · cab',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 0, r2: 3, c2: 2, tone: 'blue', style: 'fill' },
              { r: 4, c: 0, r2: 5, c2: 2, tone: 'orange', style: 'fill' },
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
        'The string becomes a slice of bytes, the row of magnets. btPermStr fills spot low: swap each candidate in, call itself for low + 1, swap back.',
      ],
      note: 'string(path) makes a fresh copy of the row, so later swaps do not change rows already written.',
      scene: {
        kind: 'code',
        code: 'func permString(str string) []string {\n\tres := make([]string, 0)\n\tpath := []byte(str)\n\tbtPermStr(path, 0, len(path)-1, &res)\n\treturn res\n}\n\nfunc btPermStr(path []byte, low, high int, res *[]string) {\n\tif low == high {\n\t\t*res = append(*res, string(path))\n\t\treturn\n\t}\n\tfor i := low; i <= high; i++ {\n\t\tpath[low], path[i] = path[i], path[low]\n\t\tbtPermStr(path, low+1, high, res)\n\t\tpath[low], path[i] = path[i], path[low]\n\t}\n}\n',
        notes: [
          {
            match: 'res := make([]string, 0)',
            note: 'an empty list of rows',
            tone: 'pink',
            role: 'setup',
            why: 'Each finished arrangement of the magnets is written here.',
          },
          {
            match: 'path := []byte(str)',
            note: 'the row of magnets we can swap',
            tone: 'purple',
            role: 'setup',
            why: "Go strings can't change, but a byte slice can, so the magnets can be swapped in place.",
          },
          {
            match: 'btPermStr(path, 0, len(path)-1, &res)',
            note: 'low = first spot, high = last spot',
            tone: 'blue',
            role: 'recurse',
            why: 'The whole row is still being shuffled, from spot 0 to spot 2.',
          },
          {
            match: 'return res',
            note: 'abc, acb, bac, bca, cba, cab',
            tone: 'pink',
            role: 'result',
            why: 'Swap order makes cba come before cab: swapping spot 0 with spot 2 turns abc into cba.',
          },
          {
            match: 'if low == high {',
            note: 'one magnet left: the row is done',
            tone: 'green',
            role: 'guard',
            why: 'A single magnet has nowhere to move, so the row is finished one level early.',
          },
          {
            match: '*res = append(*res, string(path))',
            note: 'write a copy of the row',
            tone: 'green',
            role: 'push',
            why: "string(path) copies the bytes, so later swaps don't change the saved row.",
          },
          {
            match: 'return',
            note: 'back to the spot before',
            tone: 'green',
            role: 'guard',
            why: 'Nothing is left to shuffle here, so the parent swaps back and tries its next magnet.',
          },
          {
            match: 'for i := low; i <= high; i++ {',
            note: 'each magnet gets a turn at spot low',
            tone: 'orange',
            role: 'loop',
            why: 'Spots left of low are decided; any magnet from low to high may come into spot low, itself included.',
          },
          {
            match: 'path[low], path[i] = path[i], path[low]',
            note: 'swap magnet i into spot low',
            tone: 'orange',
            role: 'move',
            why: 'Swapping keeps each magnet in the row once, so no list of used letters is needed.',
          },
          {
            match: 'btPermStr(path, low+1, high, res)',
            note: 'shuffle the spots after low',
            tone: 'purple',
            role: 'recurse',
            why: 'Lists every row that starts with the spots decided so far.',
          },
          {
            match: 'path[low], path[i] = path[i], path[low]',
            note: 'swap back: same row for the next try',
            tone: 'green',
            role: 'move',
            why: 'Undoing the swap puts abc back, so each branch starts from the same row.',
          },
        ],
        cost: {
          time: 'n! rows, each copied in n steps → O(n · n!)',
          space: 'n! strings of length n; the calls go n deep',
        },
      },
    },
  ],
};

export default spec;
