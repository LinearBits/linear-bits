import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "seeds" → 1 (give d a partner: "sdeeds"), the main explainer's label.
 * This method counts letters to ADD per piece (not the longest mirror), in one row dp.
 * Trace (Go, instrumented), dp after each (left, right):
 *   start [0 0 0 0 0]
 *   (3,4) ds ≠: drop left 0, drop right 0 → 1          [0 0 0 0 1]
 *   (2,3) ed ≠: 0, 0 → 1                               [0 0 0 1 1]
 *   (2,4) eds ≠: 1, 1 → 2                              [0 0 0 1 2]
 *   (1,2) ee =: previous 0 → 0                          [0 0 0 1 2]
 *   (1,3) eed ≠: drop left 1, drop right 0 → 1          [0 0 0 1 2]
 *   (1,4) eeds ≠: 2, 1 → 2                              [0 0 0 1 2]
 *   (0,1) se ≠: 0, 0 → 1                               [0 1 0 1 2]
 *   (0,2) see ≠: drop left 0 < drop right 1 → 0 + 1 = 1   [0 1 1 1 2]
 *   (0,3) seed ≠: 1, 1 → 2; the old 1 is saved          [0 1 1 2 2]
 *   (0,4) seeds =: previous (saved old box 3) 1 → 1      [0 1 1 2 1]
 *   return dp[4] = 1.
 */

const e = '';

const word = ['s', 'e', 'e', 'd', 's'];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0 s', '1 e', '2 e', '3 d', '4 s'],
  colLabels: ['0 s', '1 e', '2 e', '3 d', '4 s'],
};

/** Letters to add for every piece left..right (what the rolling row holds, row by row). */
const addTable = [
  [0, 1, 1, 2, 1],
  [e, 0, 0, 1, 2],
  [e, e, 0, 1, 2],
  [e, e, e, 0, 1],
  [e, e, e, e, 0],
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-min-insertions-to-form-palin',
  solution: {
    approachId: 'rolling-interval-dp',
    label: 'Rolling interval DP',
    file: 'variants/rolling-interval-dp.go',
  },
  title: 'Fewest Insertions with one rolling row',
  kicker: 'A seed packet label, one row of five boxes, and a number saved just in time',
  steps: [
    {
      id: 'story',
      label: 'The seed packet',
      title: 'Make the label read both ways',
      tone: 'teal',
      body: [
        'A seed packet is labelled **s e e d s**. Your little brother wants the label to read the [[pink|same from both ends]].',
        'You may squeeze in new letters anywhere, but never rub one out or swap two. What is the **fewest** letters you must add?',
      ],
      note: 'A word that reads the same both ways is a **palindrome**.',
      scene: {
        kind: 'story',
        headline: 'Fewest letters to add?',
        props: [
          { icon: 'letters', label: 'The label', sub: 's e e d s', tone: 'blue', badge: '5' },
          { icon: 'gift', label: 'Squeeze in', sub: 'add letters only', tone: 'orange' },
          { icon: 'crown', label: 'Mirror word', sub: 'same both ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count the adds directly, one row at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A big table, or one rolling row?',
      tone: 'pink',
      body: [
        'The main way fills an n × n table with the **longest mirror** each piece can keep, then answers 5 − 4 = 1.',
        'This way counts the [[orange|letters to add]] for each piece straight away, and keeps only [[green|one row]] of 5 boxes, rewriting it as it climbs from the last letter to the first.',
      ],
      note: 'Same pieces, same order, same O(n²) work. Only the room shrinks: n boxes instead of n × n.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the pieces',
        cards: [
          {
            title: 'Mirror table',
            lines: ['longest mirror per piece', 'n × n boxes', 'answer = n − kept'],
            value: 'O(n²) room',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'One rolling row',
            lines: ['letters to add per piece', 'one row of n boxes', 'rewrite it row by row'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the rolling row.',
      },
    },
    {
      id: 'count-adds',
      label: 'Count the adds',
      title: 'What does each piece need?',
      tone: 'orange',
      body: [
        'Take a piece, from letter left to letter right. If its two **end letters match**, they already mirror each other, so the piece needs exactly what its [[green|inside]] needs.',
        'If they differ, one end needs a new twin: add [[orange|1]], then fix the cheaper rest — the piece without its left end, or without its right end.',
      ],
      note: 'ends match → inside · ends differ → 1 + min(drop left, drop right) · one letter alone → 0',
      scene: {
        kind: 'array',
        headline: 'Two pieces of s e e d s',
        rows: [{ values: word }],
        frames: [
          {
            hint: 'Piece e e d: e ≠ d. Drop left → e d needs 1. Drop right → e e needs 0. So 1 + 0 = 1.',
            marks: [
              { from: 1, to: 3, tone: 'purple', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '0', tone: 'orange' },
              { label: 'needs', value: '1 + 0 = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'The whole word: s = s. They wrap e e d, which needs 1, so s e e d s needs 1 too.',
            marks: [
              { from: 0, to: 4, tone: 'purple', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'inside', value: '1', tone: 'green' },
              { label: 'needs', value: '1', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'one-row',
      label: 'One row is enough',
      title: 'Each row only reads the row below',
      tone: 'purple',
      body: [
        'Picture every piece in a table: row = first letter, column = last letter, box = letters to add. Rows are filled from the bottom up.',
        'A box only reads its own row (the box to its [[orange|left]]) and the row just [[blue|below]]. Older rows are never read again — so one row of boxes, rewritten each time, is enough.',
      ],
      note: 'The code never builds this table. It is here to show why a single row can roll upwards.',
      scene: {
        kind: 'grid',
        headline: 'The table the rolling row walks through',
        ...labels,
        cells: addTable,
        frames: [
          {
            hint: 'Box (1, 3), piece e e d, reads (2, 3) below and (1, 2) on its left: rows 1 and 2 only.',
            marks: [
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, r2: 2, c2: 4, tone: 'teal', style: 'fill' },
              { r: 3, c: 3, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 4, tone: 'faint', style: 'cross' },
            ],
            arrows: [
              { from: [2, 3], to: [1, 3], tone: 'blue' },
              { from: [1, 2], to: [1, 3], tone: 'orange' },
            ],
          },
          {
            hint: 'Box (0, 4), the whole word, s = s: it reads (1, 3) down-left. Again just the row below.',
            marks: [
              { r: 0, c: 4, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, r2: 1, c2: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, c2: 4, tone: 'faint', style: 'cross' },
              { r: 3, c: 3, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 4, tone: 'faint', style: 'cross' },
            ],
            arrows: [{ from: [1, 3], to: [0, 4], tone: 'green', label: 'inside' }],
          },
          {
            hint: 'So keep one row of 5 boxes: it holds the row below, and the new row is written over it.',
            marks: [
              { r: 0, c: 0, r2: 0, c2: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 1, c2: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, c2: 4, tone: 'faint', style: 'cross' },
              { r: 3, c: 3, c2: 4, tone: 'faint', style: 'cross' },
              { r: 4, c: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'kept', value: '5 boxes, not 25', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'bottom-rows',
      label: 'Roll up the rows',
      title: 'Rewrite the row from the bottom up',
      tone: 'green',
      body: [
        'The row is **dp**. Before a box is rewritten, it still holds the piece one letter shorter on the left: [[blue|drop left]]. The box before it was just rewritten: [[orange|drop right]].',
        'For a match the code needs the old number of that box before, the [[green|inside]]. It saves it in **previous** as it goes.',
      ],
      note: 'At right = left + 1 the inside is empty, so previous starts each row at 0.',
      scene: {
        kind: 'array',
        headline: 'One row, rewritten piece by piece',
        rows: [
          { label: 'letter', values: word },
          { label: 'dp', values: [0, 0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'Start: 5 boxes, all 0. A letter on its own already reads the same both ways.',
            board: [{ label: 'dp', value: '0 0 0 0 0', tone: 'green' }],
          },
          {
            hint: 'left = 3, piece d s: d ≠ s. Drop left 0, drop right 0 → 1 + 0 = 1.',
            values: [word, [0, 0, 0, 0, 1]],
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '0', tone: 'blue' },
              { label: 'drop right', value: '0', tone: 'orange' },
              { label: 'new', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'left = 2, piece e d: e ≠ d. Drop left 0, drop right 0 → 1.',
            values: [word, [0, 0, 0, 1, 1]],
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '0', tone: 'blue' },
              { label: 'drop right', value: '0', tone: 'orange' },
              { label: 'new', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Piece e d s: e ≠ s. Drop left 1, drop right 1 → 1 + 1 = 2.',
            values: [word, [0, 0, 0, 1, 2]],
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '1', tone: 'orange' },
              { label: 'new', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'left = 1, piece e e: a match! It needs what its empty inside needs: previous = 0.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'previous', value: '0', tone: 'green' },
              { label: 'new', value: '0', tone: 'green' },
            ],
            say: { text: 'box 2 stays 0: e e already mirrors', tone: 'green' },
          },
          {
            hint: 'Piece e e d: e ≠ d. Drop left 1, drop right 0 → 1 + 0 = 1. Same number, new piece.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '0', tone: 'orange' },
              { label: 'new', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Piece e e d s: e ≠ s. Drop left 2, drop right 1 → 1 + 1 = 2. Row 1 is done.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '2', tone: 'blue' },
              { label: 'drop right', value: '1', tone: 'orange' },
              { label: 'new', value: '2', tone: 'purple' },
            ],
            say: { text: 'dp now holds the pieces that start at spot 1', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'top-row',
      label: 'The last row',
      title: 'The top row and the saved box',
      tone: 'green',
      body: [
        'One row is left: the pieces that start at the first s. Its last box is the **whole word**.',
        'Watch box 3. It is rewritten from 1 to 2 one move before the whole word needs its **old** 1 as the inside. That is why the code saves each old box in [[green|previous]].',
      ],
      note: 'Box 0 was never written: it is s on its own, which needs 0.',
      scene: {
        kind: 'array',
        headline: 'left = 0: the pieces that start at s',
        rows: [
          { label: 'letter', values: word },
          { label: 'dp', values: [0, 0, 0, 1, 2] },
        ],
        frames: [
          {
            hint: 'dp holds the pieces starting at spot 1: 0 0 1 2. Now row 0 is written over them.',
            marks: [{ row: 1, from: 1, to: 4, tone: 'teal', style: 'fill' }],
            board: [{ label: 'previous', value: '0', tone: 'green' }],
          },
          {
            hint: 'Piece s e: s ≠ e. Drop left 0, drop right 0 → 1.',
            values: [word, [0, 1, 0, 1, 2]],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '0', tone: 'blue' },
              { label: 'drop right', value: '0', tone: 'orange' },
              { label: 'new', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Piece s e e: s ≠ e. Drop left 0 is cheaper than drop right 1 → 0 + 1 = 1.',
            values: [word, [0, 1, 1, 1, 2]],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '0', tone: 'blue' },
              { label: 'drop right', value: '1', tone: 'orange' },
              { label: 'new', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Piece s e e d: s ≠ d. Drop left 1, drop right 1 → 2. Its old 1 goes into previous.',
            values: [word, [0, 1, 1, 2, 2]],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '1', tone: 'orange' },
              { label: 'new', value: '2', tone: 'purple' },
              { label: 'previous', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'The whole word: s = s! Its inside e e d is the saved 1, not the new 2. Box 4 = 1.',
            values: [word, [0, 1, 1, 2, 1]],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'pink', style: 'ring' },
              { row: 1, from: 3, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'previous', value: '1', tone: 'green' },
              { label: 'new', value: '1', tone: 'pink' },
            ],
            say: { text: 'that is why the old box was saved', tone: 'green' },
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
        'After the last row, box 4 holds the piece from the first letter to the last: the whole label. It needs [[pink|1]] new letter.',
        'Add one d and the label reads **s d e e d s**, the same from both ends.',
      ],
      note: 'Answer: 1.',
      scene: {
        kind: 'array',
        headline: 'Box 4 is the whole word',
        rows: [
          { label: 'letter', values: word },
          { label: 'dp', values: [0, 1, 1, 2, 1] },
        ],
        frames: [
          {
            hint: 'dp[4] = 1: the piece s e e d s needs one new letter, a twin for d.',
            marks: [
              { from: 0, to: 4, tone: 'pink', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '1', tone: 'pink' }],
            say: { text: 'add one d: s d e e d s ✓', tone: 'green' },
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
        'dp is the one rolling row. The outer loop climbs left from the second-last letter up to the first; the inner loop walks right. saved and previous carry the old box one step along.',
      ],
      note: 'The middle branch is drop left + 1 (the box still holds it); the last is drop right + 1.',
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc minInsertionsToFormPalin(s string) int {\n\tif len(s) < 2 {\n\t\treturn 0\n\t}\n\tdp := make([]int, len(s))\n\tfor left := len(s) - 2; left >= 0; left-- {\n\t\tprevious := 0\n\t\tfor right := left + 1; right < len(s); right++ {\n\t\t\tsaved := dp[right]\n\t\t\tif s[left] == s[right] {\n\t\t\t\tdp[right] = previous\n\t\t\t} else if dp[right] < dp[right-1] {\n\t\t\t\tdp[right]++\n\t\t\t} else {\n\t\t\t\tdp[right] = dp[right-1] + 1\n\t\t\t}\n\t\t\tprevious = saved\n\t\t}\n\t}\n\treturn dp[len(s)-1]\n}',
        notes: [
          {
            match: 'if len(s) < 2',
            note: 'one letter or none: already a mirror',
            tone: 'teal',
            role: 'guard',
            why: 'Nothing needs adding, and the loop below expects at least two letters.',
          },
          {
            match: 'return 0',
            note: 'no letters to add',
            tone: 'teal',
            role: 'result',
            why: 'A word this short already reads the same both ways.',
          },
          {
            match: 'dp := make([]int, len(s))',
            note: 'one row of boxes, all 0',
            tone: 'green',
            role: 'setup',
            why: 'dp[right] = letters to add for the piece left..right. One row reused, not a whole n × n table.',
          },
          {
            match: 'for left := len(s) - 2; left >= 0; left--',
            note: 'climb from the bottom row up',
            tone: 'teal',
            role: 'loop',
            why: 'Piece left..right needs left+1..right from the row below, so rows are filled from the end of the word back up to 0.',
          },
          {
            match: 'previous := 0',
            note: 'empty inside for the first piece',
            tone: 'green',
            role: 'setup',
            why: 'previous holds the old box diagonally down-left: the inside piece. A two-letter piece’s inside is empty, 0.',
          },
          {
            match: 'for right := left + 1; right < len(s); right++',
            note: 'grow the piece to the right',
            tone: 'teal',
            role: 'loop',
            why: 'Every piece starting at left, from two letters up to the end of the word.',
          },
          {
            match: 'saved := dp[right]',
            note: 'keep the old box before rewriting',
            tone: 'purple',
            role: 'lookup',
            why: 'The old box is the next piece’s inside, but rewriting the row would lose it.',
          },
          {
            match: 'if s[left] == s[right]',
            note: 'ends match?',
            tone: 'green',
            role: 'compare',
            why: 'Matching ends are already mirrors of each other, so they cost nothing.',
          },
          {
            match: 'dp[right] = previous',
            note: 'ends match: same as the inside',
            tone: 'green',
            role: 'store',
            why: 'seeds: s = s, so it costs what eed costs, the saved 1.',
          },
          {
            match: '} else if dp[right] < dp[right-1]',
            note: 'drop left is cheaper: add 1 to it',
            tone: 'blue',
            role: 'compare',
            why: 'The old dp[right] is the piece without the left letter; dp[right-1] is the piece without the right one.',
          },
          {
            match: 'dp[right]++',
            note: 'give the left letter a partner',
            tone: 'blue',
            role: 'update',
            why: 'One letter added to mirror the left end, plus the cost of the rest: see → 0 + 1.',
          },
          {
            match: 'dp[right] = dp[right-1] + 1',
            note: 'else drop right, plus 1',
            tone: 'orange',
            role: 'store',
            why: 'Otherwise mirror the right end instead: one letter plus the piece without it.',
          },
          {
            match: 'previous = saved',
            note: 'the old box is the next inside',
            tone: 'purple',
            role: 'update',
            why: 'Moving right by one, the old box at right becomes the inside of the next piece.',
          },
          {
            match: 'return dp[len(s)-1]',
            note: 'the whole word’s box',
            tone: 'pink',
            role: 'result',
            why: 'After the top row, the last box is the whole word seeds: 1 letter to add.',
          },
        ],
        cost: {
          time: 'every piece (left, right) once → O(n²)',
          space: 'one row of n boxes → O(n)',
        },
      },
    },
  ],
};

export default spec;
