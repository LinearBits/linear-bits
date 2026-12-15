import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: source = "xyz", target = "xzyxz" → 3.
 * Trace of the next-occurrence table (Go, instrumented; only columns x, y, z shown,
 * the other 253 byte columns are -1 in every row):
 *   next[3] = x -1, y -1, z -1;  next[2] = x -1, y -1, z 2;
 *   next[1] = x -1, y 1, z 2;    next[0] = x 0, y 1, z 2.
 *   passes=1 position=0.
 *   x: next[0][x]=0 → position 1.   z: next[1][z]=2 → position 3.
 *   y: position == 3 = len(source) → passes 2, position 0; next[0][y]=1 → position 2.
 *   x: next[2][x] = -1 → passes 3, position 0; next[0][x]=0 → position 1.
 *   z: next[1][z]=2 → position 3. Return 3.
 * Stuck case, also run: source "abc", target "acdbc": a → 1, c → 3, then
 *   next[0][d] = -1 → return -1 straight away.
 */

const word = ['x', 'z', 'y', 'x', 'z'];
const E = '';
const table = [
  [0, 1, 2],
  [-1, 1, 2],
  [-1, -1, 2],
  [-1, -1, -1],
];
const rowLabels = ['at 0', 'at 1', 'at 2', 'at 3'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-shortest-way-to-form-string',
  solution: {
    approachId: 'next-occurrence-table',
    label: 'Next-occurrence table',
    file: 'variants/next-occurrence-table.go',
  },
  title: 'Shortest Way with a next-letter table',
  kicker: 'Ask a table where the next sticker is, instead of walking along the sheet',
  steps: [
    {
      id: 'story',
      label: 'The sticker sheets',
      title: 'Spell xzyxz with x-y-z sheets',
      tone: 'teal',
      body: [
        'Ravi has a pile of sticker sheets. Every sheet is the same: three letter stickers, [[blue|x y z]], in that order.',
        'He wants to spell [[pink|xzyxz]] on his door. On each sheet he peels stickers **left to right**, skipping any he likes, but never going back. How few sheets does he need?',
      ],
      note: 'Peeling in order, with skips allowed, is called taking a subsequence.',
      scene: {
        kind: 'story',
        headline: 'Fewest sheets to spell xzyxz?',
        props: [
          { icon: 'scroll', label: 'Sticker sheet', sub: 'x y z', tone: 'blue', badge: '∞' },
          { icon: 'door', label: 'The door', sub: 'spell xzyxz', tone: 'pink' },
          { icon: 'trophy', label: 'Fewest sheets', sub: 'or -1 if stuck', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'peel', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'This time: a table says where each letter comes next.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk the sheet, or look it up?',
      tone: 'pink',
      body: [
        'The main way walks finger i along every sticker of every sheet, peeling the ones it needs.',
        'This way does its homework first: a [[purple|table]] that says, for every spot on the sheet and every letter, **where that letter next appears**. Then each letter of the word costs one lookup and one jump.',
      ],
      note: 'The table has a row for every spot and a column for every one of the 256 byte values. Big, but every lookup is instant.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to peel the stickers',
        cards: [
          {
            title: 'Walk each sheet',
            lines: [
              'finger i walks every sticker',
              'peel the letters you need',
              'almost no memory',
            ],
            value: 'O(n·m)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Lookup table',
            lines: ['where is the next x?', 'one lookup per letter', 'a big table: 256 columns'],
            value: 'O(256n + m)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the lookup table.',
      },
    },
    {
      id: 'key-idea',
      label: 'Where is the next…',
      title: 'From this spot, where is the next z?',
      tone: 'purple',
      body: [
        'Say you stand at **spot 1** of a sheet: sticker 0 is already behind you. The next z is sticker 2. The next x? There is none left on this sheet.',
        'The table stores exactly these answers: next[spot][letter], or [[red|−1]] when that letter does not come again.',
      ],
      note: 'Spot 3 is past the last sticker, so from there every letter is −1.',
      scene: {
        kind: 'array',
        headline: 'One sheet: x y z',
        rows: [{ label: 'sheet', values: ['x', 'y', 'z'] }],
        frames: [
          {
            hint: 'You stand at spot 1. Where is the next z? At sticker 2.',
            pointers: [{ at: 1, label: 'at', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'green', label: 'next z' }],
            board: [{ label: 'next[1][z]', value: '2', tone: 'green' }],
          },
          {
            hint: 'From spot 1, where is the next x? Nowhere: x is behind you. The table says −1.',
            pointers: [{ at: 1, label: 'at', tone: 'purple' }],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [{ label: 'next[1][x]', value: '−1', tone: 'red' }],
          },
          {
            hint: 'Spot 3 is past the last sticker. From there, every letter is −1.',
            pointers: [{ at: 3, label: 'at', tone: 'purple' }],
            marks: [{ from: 0, to: 2, tone: 'faint', style: 'cross' }],
            board: [{ label: 'next[3][…]', value: '−1', tone: 'red' }],
            say: { text: 'a sheet used up has nothing left to give', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the table',
      title: 'Fill the table from the back',
      tone: 'orange',
      body: [
        'Start with the row past the end: all −1. Then go **backwards** along the sheet. Each row is a copy of the row below it, with one change: the sticker at this spot is now the next one for its letter.',
      ],
      note: 'Only the x, y, z columns are drawn. The other 253 byte columns stay −1 in every row.',
      scene: {
        kind: 'grid',
        headline: 'next[spot][letter] for sheet xyz',
        rowLabels,
        colLabels: ['x', 'y', 'z'],
        cells: [
          [E, E, E],
          [E, E, E],
          [E, E, E],
          [-1, -1, -1],
        ],
        frames: [
          {
            hint: 'Row at 3 is past the end: nothing comes next, so every letter is −1.',
            marks: [{ r: 3, c: 0, c2: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Row at 2: copy row at 3, then sticker 2 is z, so next z = 2.',
            values: [
              [E, E, E],
              [E, E, E],
              [-1, -1, 2],
              [-1, -1, -1],
            ],
            marks: [
              { r: 2, c: 0, c2: 1, tone: 'faint', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [3, 0], to: [2, 0], tone: 'orange', label: 'copy' }],
          },
          {
            hint: 'Row at 1: copy row at 2, then sticker 1 is y, so next y = 1.',
            values: [[E, E, E], [-1, 1, 2], table[2]!, table[3]!],
            marks: [
              { r: 1, c: 0, tone: 'faint', style: 'fill' },
              { r: 1, c: 2, tone: 'faint', style: 'fill' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [2, 0], to: [1, 0], tone: 'orange', label: 'copy' }],
          },
          {
            hint: 'Row at 0: copy row at 1, then sticker 0 is x, so next x = 0. The table is done.',
            values: table,
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'faint', style: 'fill' },
              { r: 0, c: 0, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 0], to: [0, 0], tone: 'orange', label: 'copy' }],
            say: { text: 'four rows, one per spot, filled back to front', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Look up each letter',
      title: 'One lookup per letter of the word',
      tone: 'blue',
      body: [
        'Stand at a spot and look up the next letter of the word. Found? Peel it and stand just past it. Sheet used up, or −1? Take a [[orange|new sheet]] and look again from spot 0.',
        'First, every letter is checked in row at 0: −1 there would mean no sheet has it at all.',
      ],
      note: 'The ring is the table cell being read. The to-do pile is the rest of the word.',
      scene: {
        kind: 'grid',
        headline: 'sheet = xyz, word = xzyxz',
        rowLabels,
        colLabels: ['x', 'y', 'z'],
        cells: table,
        frames: [
          {
            hint: 'Start: sheet 1, standing at spot 0. The word still needs x z y x z.',
            marks: [{ r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' }],
            strip: { label: 'to do', items: word },
            board: [
              { label: 'sheets', value: '1', tone: 'blue' },
              { label: 'at', value: '0' },
            ],
          },
          {
            hint: 'Need x. Row at 0 says x is sticker 0. Peel it and stand just past it: spot 1.',
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'to do', items: ['z', 'y', 'x', 'z'] },
            board: [
              { label: 'sheets', value: '1', tone: 'blue' },
              { label: 'at', value: '1' },
            ],
          },
          {
            hint: 'Need z. Row at 1 says z is sticker 2. Peel it: spot 3, so sheet 1 is used up.',
            marks: [{ r: 1, c: 2, tone: 'green', style: 'ring' }],
            strip: { label: 'to do', items: ['y', 'x', 'z'] },
            board: [
              { label: 'sheets', value: '1', tone: 'blue' },
              { label: 'at', value: '3' },
            ],
          },
          {
            hint: 'Need y, but spot 3 is past the end. Take sheet 2 and go back to spot 0.',
            marks: [{ r: 3, c: 0, c2: 2, tone: 'red', style: 'fill' }],
            strip: { label: 'to do', items: ['y', 'x', 'z'] },
            board: [
              { label: 'sheets', value: '2', tone: 'orange' },
              { label: 'at', value: '0' },
            ],
          },
          {
            hint: 'Row at 0 says y is sticker 1. Peel it: spot 2.',
            marks: [{ r: 0, c: 1, tone: 'green', style: 'ring' }],
            strip: { label: 'to do', items: ['x', 'z'] },
            board: [
              { label: 'sheets', value: '2', tone: 'orange' },
              { label: 'at', value: '2' },
            ],
          },
          {
            hint: 'Need x. Row at 2 says −1: no x is left on this sheet. Take sheet 3, spot 0.',
            marks: [{ r: 2, c: 0, tone: 'red', style: 'ring' }],
            strip: { label: 'to do', items: ['x', 'z'] },
            board: [
              { label: 'sheets', value: '3', tone: 'green' },
              { label: 'at', value: '0' },
            ],
          },
          {
            hint: 'Row at 0 says x is sticker 0. Peel it: spot 1.',
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'to do', items: ['z'] },
            board: [
              { label: 'sheets', value: '3', tone: 'green' },
              { label: 'at', value: '1' },
            ],
          },
          {
            hint: 'Need z. Row at 1 says 2. Peel it: spot 3. The word is done with 3 sheets.',
            marks: [{ r: 1, c: 2, tone: 'green', style: 'ring' }],
            strip: { label: 'to do', items: [] },
            board: [
              { label: 'sheets', value: '3', tone: 'pink' },
              { label: 'at', value: '3' },
            ],
            say: { text: 'five letters, five lookups, no walking', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three sheets spell the door',
      tone: 'pink',
      body: [
        'Sheet 1 gave **xz**, sheet 2 gave **y**, sheet 3 gave **xz**. Together: xz + y + xz = xzyxz.',
        'A new sheet started twice: once because sheet 1 was used up, once because sheet 2 had no x left after its y.',
      ],
      note: 'Answer: 3.',
      scene: {
        kind: 'array',
        headline: 'Which sheet gave each letter',
        rows: [
          { label: 'word', values: word },
          { label: 'from', values: [1, 1, 2, 3, 3] },
        ],
        frames: [
          {
            hint: 'A new sheet starts where the table ran out: at z→y, and at y→x.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'pieces', value: 'xz · y · xz' },
              { label: 'answer', value: '3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'stuck',
      label: 'When it is stuck',
      title: 'A letter on no sheet: -1 at once',
      tone: 'red',
      body: [
        'Now the sheet is **abc** and the word is **acdbc**. The table’s d column is −1 in every row: no sheet has a d.',
        'a and c are peeled from sheet 1. Then d is looked up in row at 0, gets [[red|−1]], and the answer is **-1** straight away, without walking a wasted sheet.',
      ],
      scene: {
        kind: 'grid',
        headline: 'next[spot][letter] for sheet abc',
        rowLabels,
        colLabels: ['a', 'b', 'c', 'd'],
        cells: [
          [0, 1, 2, -1],
          [-1, 1, 2, -1],
          [-1, -1, 2, -1],
          [-1, -1, -1, -1],
        ],
        frames: [
          {
            hint: 'The table for sheet abc. Column d is −1 in every row: no d anywhere.',
            marks: [{ r: 0, c: 3, r2: 3, c2: 3, tone: 'red', style: 'fill' }],
            strip: { label: 'to do', items: ['a', 'c', 'd', 'b', 'c'] },
            board: [
              { label: 'sheets', value: '1' },
              { label: 'at', value: '0' },
            ],
          },
          {
            hint: 'Need a: sticker 0, now at spot 1. Need c: row at 1 says 2, now at spot 3.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'to do', items: ['d', 'b', 'c'] },
            board: [
              { label: 'sheets', value: '1' },
              { label: 'at', value: '3' },
            ],
          },
          {
            hint: 'Need d: row at 0 says −1, so no sheet has a d. Return −1 at once.',
            marks: [{ r: 0, c: 3, tone: 'red', style: 'ring' }],
            strip: { label: 'to do', items: ['d', 'b', 'c'] },
            board: [{ label: 'answer', value: '-1', tone: 'red' }],
            say: { text: 'the main way walks a whole empty sheet to learn this', tone: 'red' },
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
        'The first two loops build the table from the back. The last loop is one lookup per letter: position is the spot you stand on, and passes counts the sheets.',
      ],
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc shortestWay(source string, target string) int {\n\tif len(target) == 0 {\n\t\treturn 0\n\t}\n\tnext := make([][256]int, len(source)+1)\n\tfor character := 0; character < 256; character++ {\n\t\tnext[len(source)][character] = -1\n\t}\n\tfor index := len(source) - 1; index >= 0; index-- {\n\t\tnext[index] = next[index+1]\n\t\tnext[index][source[index]] = index\n\t}\n\tpasses := 1\n\tposition := 0\n\tfor index := 0; index < len(target); index++ {\n\t\tcharacter := target[index]\n\t\tif next[0][character] == -1 {\n\t\t\treturn -1\n\t\t}\n\t\tif position == len(source) || next[position][character] == -1 {\n\t\t\tpasses++\n\t\t\tposition = 0\n\t\t}\n\t\tposition = next[position][character] + 1\n\t}\n\treturn passes\n}',
        notes: [
          {
            match: 'if len(target) == 0',
            note: 'nothing to spell: 0 sheets',
            tone: 'teal',
            role: 'guard',
            why: 'passes starts at 1 below, so an empty word must be answered first.',
          },
          {
            match: 'return 0',
            note: 'no sheets needed',
            tone: 'teal',
            role: 'result',
            why: 'An empty word needs no stickers.',
          },
          {
            match: 'next := make([][256]int, len(source)+1)',
            note: 'a row per spot, a column per byte',
            tone: 'purple',
            role: 'setup',
            why: 'Building it once makes every “where is the next y?” one lookup, instead of scanning the sheet.',
          },
          {
            match: 'for character := 0; character < 256; character++',
            note: 'fill the last row',
            tone: 'purple',
            role: 'loop',
            why: 'The row after the sheet’s end is the starting point for building the rest.',
          },
          {
            match: 'next[len(source)][character] = -1',
            note: 'past the end: nothing comes next',
            tone: 'purple',
            role: 'store',
            why: '-1 means “no such letter left on this sheet”.',
          },
          {
            match: 'for index := len(source) - 1; index >= 0; index--',
            note: 'build rows from the back',
            tone: 'orange',
            role: 'loop',
            why: 'Each row is the row below it plus one change, so the table is built back to front.',
          },
          {
            match: 'next[index] = next[index+1]',
            note: 'copy the row below…',
            tone: 'orange',
            role: 'store',
            why: 'Arrays copy by value in Go, so this copies all 256 answers. That is 256 × n memory, the cost of fast lookups.',
          },
          {
            match: 'next[index][source[index]] = index',
            note: '…then this sticker is the next one',
            tone: 'orange',
            role: 'store',
            why: 'From here, the nearest copy of this letter is right here: next[1][y] = 1.',
          },
          {
            match: 'passes := 1',
            note: 'start on sheet 1, at spot 0',
            tone: 'blue',
            role: 'setup',
            why: 'The first sheet is already in hand.',
          },
          {
            match: 'position := 0',
            note: 'standing at spot 0',
            tone: 'blue',
            role: 'setup',
            why: 'Where on the current sheet the next search starts.',
          },
          {
            match: 'for index := 0; index < len(target); index++',
            note: 'spell the word letter by letter',
            tone: 'green',
            role: 'loop',
            why: 'Each letter costs one or two table lookups, never a scan.',
          },
          {
            match: 'character := target[index]',
            note: 'the letter needed now',
            tone: 'green',
            role: 'lookup',
            why: 'x, z, y, x, z in turn.',
          },
          {
            match: 'if next[0][character] == -1',
            note: 'a letter on no sheet at all…',
            tone: 'red',
            role: 'lookup',
            why: 'Row 0 knows every letter on the sheet; -1 there means a fresh sheet cannot help either.',
          },
          {
            match: 'return -1',
            note: '…so the word can never be spelled',
            tone: 'red',
            role: 'result',
            why: 'acdbc needs a d, and abc has none.',
          },
          {
            match: 'if position == len(source) || next[position][character] == -1',
            note: 'sheet used up, or no such letter left',
            tone: 'orange',
            role: 'lookup',
            why: 'The letter exists, just not after where we stand: x after spot 2 is -1.',
          },
          {
            match: 'passes++',
            note: 'take a new sheet',
            tone: 'orange',
            role: 'update',
            why: 'Sheet 2 for y, sheet 3 for the second x.',
          },
          {
            match: 'position = 0',
            note: 'back to the sheet’s start',
            tone: 'orange',
            role: 'move',
            why: 'A fresh sheet is read from spot 0.',
          },
          {
            match: 'position = next[position][character] + 1',
            note: 'peel it and stand just past it',
            tone: 'green',
            role: 'move',
            why: 'Jumps straight to the next copy of the letter, skipping everything between.',
          },
          {
            match: 'return passes',
            note: 'answer: 3 sheets',
            tone: 'pink',
            role: 'result',
            why: 'xz, then y, then xz.',
          },
        ],
        cost: {
          time: 'a 256-wide row per spot, 1 jump per letter → O(256n + m)',
          space: '256 numbers for each spot of the sheet → O(256n)',
        },
      },
    },
  ],
};

export default spec;
