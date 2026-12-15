import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: source = "xyz", target = "xzyxz" → 3.
 * Trace from the catalog solution (i walks the sheet, j waits in the target):
 *   sheet 1: i=0 x=x take (j→1); i=1 y≠z skip; i=2 z=z take (j→2) → used "xz".
 *   sheet 2: i=0 x≠y skip; i=1 y=y take (j→3); i=2 z≠x skip → used "y".
 *   sheet 3: i=0 x=x take (j→4); i=1 y≠z skip; i=2 z=z take (j→5) → used "xz".
 *   j = 5 = len(target) → 3 sheets.
 * Stuck case, also run: source "abc", target "acdbc": sheet 1 takes a, c (j=2);
 *   sheet 2: a, b, c all ≠ d, j stays 2 → return -1.
 * A 5-letter target can be cut into pieces 2^4 = 16 ways (2^(m-1) in general).
 */

const sheet = ['x', 'y', 'z'];
const word = ['x', 'z', 'y', 'x', 'z'];
const E = '';

const spec: ScribbleSpec = {
  itemId: 'prep-strings-shortest-way-to-form-string',
  title: 'How Shortest Way to Form String works',
  kicker: 'Sticker sheets that read x y z, peeled left to right to spell a word',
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
        footer: 'A letter that is not on the sheet can never be spelled.',
      },
    },
    {
      id: 'cut-ways',
      label: 'Try every cut?',
      title: 'Cutting the word every way explodes',
      tone: 'pink',
      body: [
        'One idea: cut xzyxz into pieces in every possible way, and check if each piece can come from one sheet.',
        'Between each pair of neighbouring letters you either cut or not. A word of m letters has **2 to the power m − 1** ways to cut. That grows fast.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Ways to cut a word into pieces',
        icon: 'scroll',
        mood: 'dizzy',
        rows: [
          { left: '5 letters', right: '16 ways' },
          { left: '10 letters', right: '512 ways' },
          { left: '20 letters', right: '524,288 ways' },
        ],
        footer: 'We need one smart pass instead of trying them all.',
      },
    },
    {
      id: 'greedy',
      label: 'Take every match',
      title: 'On each sheet, take all you can',
      tone: 'purple',
      body: [
        'Walk along one sheet. Whenever a sticker is the **next letter you still need**, peel it. Never skip a useful sticker.',
        'Taking a letter now can never hurt: whatever the next sheet could have spelled, it can still spell it, starting one letter further on.',
      ],
      note: 'So each sheet spells the longest piece it can, and the next sheet carries on.',
      scene: {
        kind: 'cards',
        headline: 'Sheet 1 meets x, the letter we need',
        cards: [
          {
            title: 'Skip it',
            lines: ['save x for later?', 'later needs it too', 'just wastes a sheet'],
            value: 'worse',
            tone: 'red',
          },
          {
            title: 'Take it',
            lines: ['one more letter done', 'less left to spell', 'never worse'],
            value: 'greedy',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Greedy: grab every sticker you need, as soon as you see it.',
      },
    },
    {
      id: 'walk',
      label: 'Peel three sheets',
      title: 'Peel sheets until the word is done',
      tone: 'blue',
      body: [
        'Finger **i** walks along the sheet, drawn in that sheet’s colour. Finger [[pink|j]] waits on the next letter of the word we still need.',
        'Match? Peel it and move j on. Sheet used up? Take a new sheet and start i at x again. The bottom row writes which sheet each letter came from.',
      ],
      scene: {
        kind: 'array',
        headline: 'sheet = xyz, word = xzyxz',
        rows: [
          { label: 'sheet', values: sheet },
          { label: 'word', values: word },
          { label: 'from', values: [E, E, E, E, E], showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: no sheets used yet. j waits on the first letter, x.',
            pointers: [{ row: 1, at: 0, label: 'j', tone: 'pink' }],
            board: [{ label: 'sheets', value: '0' }],
          },
          {
            hint: 'Sheet 1, i = 0: x is the x we need. Peel it! j moves on to z.',
            values: [sheet, word, [1, E, E, E, E]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'pink' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'sheet', value: '1', tone: 'blue' }],
          },
          {
            hint: 'i = 1: y is not the z we need. Skip it.',
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'sheet', value: '1', tone: 'blue' }],
          },
          {
            hint: 'i = 2: z matches! Peel it. Sheet 1 is used up: it spelled xz.',
            values: [sheet, word, [1, 1, E, E, E]],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'j', tone: 'pink' },
            ],
            links: [{ from: [0, 2], to: [1, 1], tone: 'blue' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'sheet', value: '1', tone: 'blue' },
              { label: 'spelled', value: 'xz', tone: 'blue' },
              { label: 'sheets', value: '1' },
            ],
          },
          {
            hint: 'Sheet 2, i = 0: x is not the y we need. Skip it.',
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'orange' },
              { row: 1, at: 2, label: 'j', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'sheet', value: '2', tone: 'orange' }],
          },
          {
            hint: 'i = 1: y matches! Peel it. j moves on to x.',
            values: [sheet, word, [1, 1, 2, E, E]],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'orange' },
              { row: 1, at: 3, label: 'j', tone: 'pink' },
            ],
            links: [{ from: [0, 1], to: [1, 2], tone: 'orange' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'sheet', value: '2', tone: 'orange' }],
          },
          {
            hint: 'i = 2: z is not the x we need. Sheet 2 ends having spelled only y.',
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'orange' },
              { row: 1, at: 3, label: 'j', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'sheet', value: '2', tone: 'orange' },
              { label: 'spelled', value: 'y', tone: 'orange' },
              { label: 'sheets', value: '2' },
            ],
            say: { text: 'the x comes after the y in the word, but before it on a sheet' },
          },
          {
            hint: 'Sheet 3, i = 0: x matches! Peel it. j moves on to z.',
            values: [sheet, word, [1, 1, 2, 3, E]],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'green' },
              { row: 1, at: 4, label: 'j', tone: 'pink' },
            ],
            links: [{ from: [0, 0], to: [1, 3], tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'sheet', value: '3', tone: 'green' }],
          },
          {
            hint: 'i = 1: y is not the z we need. Skip it.',
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'green' },
              { row: 1, at: 4, label: 'j', tone: 'pink' },
            ],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'sheet', value: '3', tone: 'green' }],
          },
          {
            hint: 'i = 2: z matches! Peel it. j runs off the end: the word is done.',
            values: [sheet, word, [1, 1, 2, 3, 3]],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'green' },
              { row: 1, at: 5, label: 'j', tone: 'pink' },
            ],
            links: [{ from: [0, 2], to: [1, 4], tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'sheet', value: '3', tone: 'green' },
              { label: 'spelled', value: 'xz', tone: 'green' },
              { label: 'sheets', value: '3', tone: 'pink' },
            ],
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
        'Two sheets cannot do it: x, y, z appear in that order on a sheet, so “z then y” always needs a new sheet, and so does “y then x”.',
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
            hint: 'Each new sheet starts where the word goes backwards on the sheet: z→y, y→x.',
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
      title: 'A whole sheet with no match: -1',
      tone: 'red',
      body: [
        'Now the sheet is **abc** and the word is **acdbc**. Sheet 1 spells a and c. Then the word needs a [[red|d]], and no sticker is a d.',
        'Sheet 2 walks all the way along and peels nothing. A sheet that makes no progress means every later sheet will fail too, so the answer is **-1**.',
      ],
      scene: {
        kind: 'array',
        headline: 'sheet = abc, word = acdbc',
        rows: [
          { label: 'sheet', values: ['a', 'b', 'c'] },
          { label: 'word', values: ['a', 'c', 'd', 'b', 'c'] },
        ],
        frames: [
          {
            hint: 'Start: j waits on a.',
            pointers: [{ row: 1, at: 0, label: 'j', tone: 'pink' }],
            board: [{ label: 'sheets', value: '0' }],
          },
          {
            hint: 'Sheet 1 peels a, skips b, peels c. j now waits on d.',
            pointers: [{ row: 1, at: 2, label: 'j', tone: 'pink' }],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'blue' },
              { from: [0, 2], to: [1, 1], tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'spelled', value: 'ac', tone: 'blue' },
              { label: 'sheets', value: '1' },
            ],
          },
          {
            hint: 'Sheet 2: a, b, c are all not d. j did not move at all.',
            pointers: [{ row: 1, at: 2, label: 'j', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'progress', value: 'none', tone: 'red' },
              { label: 'answer', value: '-1', tone: 'red' },
            ],
            say: { text: 'no d on any sheet, ever', tone: 'red' },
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
        'The outer loop takes a new sheet while the word is unfinished. The inner loop is finger i walking one sheet, and j moves only on a match.',
      ],
      scene: {
        kind: 'code',
        code: 'func shortestWay(source string, target string) int {\n\tres, j := 0, 0\n\tfor j < len(target) {\n\t\tprev := j\n\t\tfor i := 0; i < len(source) && j < len(target); i++ {\n\t\t\tif source[i] == target[j] {\n\t\t\t\tj++\n\t\t\t}\n\t\t}\n\t\tif j == prev {\n\t\t\treturn -1\n\t\t}\n\t\tres++\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'res, j := 0, 0',
            note: 'no sheets yet; j on the first letter',
            tone: 'pink',
            role: 'setup',
            why: 'res counts sheets used; [[pink|j]] waits on the next letter of xzyxz we still need.',
          },
          {
            match: 'for j < len(target) {',
            note: 'word unfinished: take a new sheet',
            tone: 'purple',
            role: 'loop',
            why: 'Each pass is one fresh x y z sheet, until all 5 letters are spelled.',
          },
          {
            match: 'prev := j',
            note: 'remember where this sheet started',
            tone: 'red',
            role: 'setup',
            why: 'Comparing j after the sheet with prev tells us if the sheet peeled anything at all.',
          },
          {
            match: 'for i := 0; i < len(source) && j < len(target); i++ {',
            note: 'finger i walks the sheet',
            tone: 'blue',
            role: 'loop',
            why: 'Stickers peel left to right only, so i walks x, y, z once per sheet.',
          },
          {
            match: 'if source[i] == target[j] {',
            note: 'the letter we need? peel it',
            tone: 'blue',
            role: 'compare',
            why: 'Taking every useful sticker never hurts: sheet 1 peels x and z, skipping y.',
          },
          {
            match: 'j++',
            note: 'move on to the next needed letter',
            tone: 'pink',
            role: 'move',
            why: 'j only moves on a match: 2 after sheet 1, 3 after sheet 2, 5 after sheet 3.',
          },
          {
            match: 'if j == prev {',
            note: 'a sheet with no progress…',
            tone: 'red',
            role: 'guard',
            why: 'For abc/acdbc, sheet 2 peels nothing because no sticker is a d.',
          },
          {
            match: 'return -1',
            note: '…means it can never be spelled',
            tone: 'red',
            role: 'result',
            why: 'Every later sheet is the same, so it would fail too: −1.',
          },
          {
            match: 'res++',
            note: 'one more sheet used',
            tone: 'green',
            role: 'update',
            why: 'Sheets give xz, y, xz: res ends at 3.',
          },
          {
            match: 'return res',
            note: 'sheets needed: 3',
            tone: 'pink',
            role: 'result',
            why: 'xz + y + xz spells xzyxz with 3 sheets.',
          },
        ],
        cost: {
          time: '≤ len(target) sheets × len(source) stickers → O(n·m)',
          space: 'just res, j, prev and i → O(1)',
        },
      },
    },
  ],
};

export default spec;
