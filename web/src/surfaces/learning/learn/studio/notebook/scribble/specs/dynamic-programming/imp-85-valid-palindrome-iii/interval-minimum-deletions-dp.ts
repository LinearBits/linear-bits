import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: s = "MINIMUM", k = 2 → true (same as the main way).
 * deletions[left][right] = fewest rubs to make s[left..right] a palindrome,
 * filled by length (traced):
 *   len 2: all six pairs differ → 1
 *   len 3: MIN 2, INI 0, NIM 2, IMU 2, MUM 0
 *   len 4: MINI 1, INIM 1, NIMU 3, IMUM 1
 *   len 5: MINIM 0, INIMU 2, NIMUM 2
 *   len 6: MINIMU 1, INIMUM 3
 *   len 7: MINIMUM: M = M → inside INIMU = 2 → 2 ≤ 2 → true
 * Choices back from the top-right box: keep M…M, drop U, drop the M at index 4, keep INI.
 */

const word = ['M', 'I', 'N', 'I', 'M', 'U', 'M'];
const e = '';

/** Final table (row = left end, column = right end); '' below the diagonal. */
const table: SpecCell[][] = [
  [0, 1, 2, 1, 0, 1, 2],
  [e, 0, 1, 0, 1, 2, 3],
  [e, e, 0, 1, 2, 3, 2],
  [e, e, e, 0, 1, 2, 1],
  [e, e, e, e, 0, 1, 0],
  [e, e, e, e, e, 0, 1],
  [e, e, e, e, e, e, 0],
];

/** The table with only pieces of length ≤ len filled in. */
const upTo = (len: number): SpecCell[][] =>
  table.map((row, left) => row.map((value, right) => (right - left + 1 <= len ? value : e)));

type Mark = NonNullable<GridFrame['marks']>[number];
/** Every box of one length: (left, left + len − 1). */
const diagonal = (len: number, tone: Mark['tone'], style: 'fill' | 'ring'): Mark[] =>
  Array.from({ length: word.length - len + 1 }, (_, left) => ({
    r: left,
    c: left + len - 1,
    tone,
    style,
  }));

const labels = word.map((letter, index) => `${index} ${letter}`);

const board: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: labels,
  colLabels: labels,
};

const spec: ScribbleSpec = {
  itemId: 'imp-85-valid-palindrome-iii',
  solution: {
    approachId: 'interval-minimum-deletions-dp',
    label: 'Interval minimum-deletions DP',
    file: 'variants/interval-minimum-deletions-dp.go',
  },
  title: 'Palindrome III with an erasure table',
  kicker: 'MINIMUM on a whiteboard, and the fewest rubs for every piece of it',
  steps: [
    {
      id: 'story',
      label: 'The eraser',
      title: 'Erase two, get a mirror?',
      tone: 'teal',
      body: [
        'The whiteboard says [[blue|M I N I M U M]]. Your eraser is nearly dead: it can wipe out at most [[orange|2 letters]].',
        'Can you erase at most 2 letters so that what is left reads the **same forwards and backwards**? A word like that is a **palindrome**.',
      ],
      note: 'Erasing never moves letters — the rest stay in order.',
      scene: {
        kind: 'story',
        headline: 'At most 2 erasures to a palindrome?',
        props: [
          { icon: 'letters', label: 'MINIMUM', sub: '7 letters', tone: 'blue' },
          { icon: 'box', label: 'Eraser', sub: 'at most 2 rubs', tone: 'orange', badge: 'k = 2' },
          { icon: 'crown', label: 'Palindrome?', sub: 'same both ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count the fewest rubs for every piece.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep the most, or count the rubs?',
      tone: 'pink',
      body: [
        'The main way flips the question: it finds the **longest** palindrome you can keep, in one row of numbers, and subtracts.',
        'This way asks the question head on. For every piece of the word it writes down the [[orange|fewest letters to erase]] to make that piece a palindrome — one box per piece, in a full table.',
      ],
      note: 'Rubs + kept letters always make the whole word, so both ways agree.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to the same answer',
        cards: [
          {
            title: 'Keep the most',
            lines: ['longest mirror you can keep', 'one row, rewritten', 'the main way'],
            value: 'O(n) space',
            tone: 'blue',
            icon: 'crown',
          },
          {
            title: 'Count the rubs',
            lines: ['fewest rubs per piece', 'a box for every piece', 'whole word ≤ k rubs?'],
            value: 'O(n²) space',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Both take about n × n steps; this one keeps the whole table.',
      },
    },
    {
      id: 'two-ends',
      label: 'Two ends',
      title: 'Look at the two ends',
      tone: 'orange',
      body: [
        'Look at a piece’s two end letters. If they [[green|match]], keep them both: the piece needs exactly as many rubs as its **inside**.',
        'If they don’t, one end must be erased — that is [[red|1 rub]] — plus the cheaper of [[blue|dropping the left end]] and [[orange|dropping the right end]].',
      ],
      note: 'ends match → rubs of the inside · ends differ → 1 + the cheaper drop',
      scene: {
        kind: 'array',
        headline: 'Every piece asks about its two ends',
        rows: [{ values: word }],
        frames: [
          {
            hint: 'Piece 0–4, M I N I M: M = M, and the inside I N I needs 0 rubs → 0 rubs.',
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'inside', value: '0 rubs', tone: 'green' },
              { label: 'piece', value: '0 rubs', tone: 'green' },
            ],
          },
          {
            hint: 'Piece 1–5, I N I M U: I ≠ U. Drop left: N I M U needs 3. Drop right: I N I M needs 1.',
            marks: [
              { from: 1, to: 5, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'drop left', value: '3', tone: 'blue' },
              { label: 'drop right', value: '1', tone: 'orange' },
              { label: 'piece', value: '1 + 1 = 2', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'table',
      label: 'The table',
      title: 'A box for every piece',
      tone: 'blue',
      body: [
        'Give every piece a box: row = its [[blue|left]] end, column = its [[orange|right]] end. Box (1, 3) will hold the rubs for the piece I N I.',
        'A single letter is already a palindrome, so the diagonal is all [[green|0]]. Boxes below it are not real pieces.',
      ],
      note: 'Below the diagonal the code’s boxes simply stay 0: an empty inside needs no rubs.',
      scene: {
        ...board,
        headline: 'row = left end · column = right end',
        cells: upTo(1),
        frames: [
          {
            hint: 'Each letter alone needs 0 rubs. Box (1, 3) is the piece from I to I: I N I.',
            marks: [...diagonal(1, 'green', 'fill'), { r: 1, c: 3, tone: 'blue', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the table',
      title: 'Shortest pieces first',
      tone: 'green',
      body: [
        'The code fills every piece of length 2, then 3, then 4… So the boxes a piece needs — its inside and its two drops — are always written already.',
        'Each frame fills one length: a slanted line of boxes. [[green|Green]] boxes had matching ends and copied their inside.',
      ],
      note: 'The inside sits one box down-left; the two drops sit one box below and one box to the left.',
      scene: {
        ...board,
        headline: 'deletions[left][right], length by length',
        cells: upTo(1),
        frames: [
          {
            hint: 'Start: only the diagonal is known. Pieces of length 2 come next.',
            marks: diagonal(1, 'green', 'fill'),
          },
          {
            hint: 'Length 2: M I, I N, N I, I M, M U, U M — no pair matches, so each needs 1 rub.',
            values: upTo(2),
            marks: diagonal(2, 'orange', 'ring'),
          },
          {
            hint: 'Length 3: I N I and M U M have matching ends around one letter → 0. The rest need 2.',
            values: upTo(3),
            marks: [
              ...diagonal(3, 'orange', 'ring'),
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 4, c: 6, tone: 'green', style: 'fill' },
            ],
            arrows: [
              { from: [2, 2], to: [1, 3], tone: 'green' },
              { from: [5, 5], to: [4, 6], tone: 'green' },
            ],
          },
          {
            hint: 'Length 4: no ends match. M I N I = 1 + the cheaper of I N I (0) and M I N (2) = 1.',
            values: upTo(4),
            marks: [...diagonal(4, 'orange', 'ring'), { r: 0, c: 3, tone: 'blue', style: 'fill' }],
            arrows: [{ from: [1, 3], to: [0, 3], tone: 'blue', label: 'drop M' }],
            board: [{ label: 'N I M U', value: '1 + 2 = 3', tone: 'orange' }],
          },
          {
            hint: 'Length 5: M I N I M has M = M around I N I (0) → 0. I N I M U and N I M U M need 2.',
            values: upTo(5),
            marks: [...diagonal(5, 'orange', 'ring'), { r: 0, c: 4, tone: 'green', style: 'fill' }],
            arrows: [{ from: [1, 3], to: [0, 4], tone: 'green' }],
          },
          {
            hint: 'Length 6: M I N I M U = 1 + M I N I M (0) = 1, by dropping the U. I N I M U M needs 3.',
            values: upTo(6),
            marks: [
              ...diagonal(6, 'orange', 'ring'),
              { r: 0, c: 5, tone: 'orange', style: 'fill' },
            ],
            arrows: [{ from: [0, 4], to: [0, 5], tone: 'orange' }],
          },
          {
            hint: 'Whole word: M = M, so it needs what its inside I N I M U needs — 2 rubs.',
            values: upTo(7),
            marks: [
              { r: 0, c: 6, tone: 'green', style: 'fill' },
              { r: 0, c: 6, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [1, 5], to: [0, 6], tone: 'green' }],
            say: { text: 'MINIMUM needs 2 rubs', tone: 'pink' },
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
        'The top-right box covers the whole word: [[orange|2]] rubs. 2 ≤ k = 2, so the answer is [[pink|true]].',
        'Following the choices back shows which two letters go: the U and the M just before it. What is left, M I N I M, reads the same both ways.',
      ],
      note: 'Answer: true. With only 1 rub (k = 1), 2 > 1 and the answer would be false.',
      scene: {
        ...board,
        headline: 'deletions[0][6] = 2 ≤ k = 2',
        cells: table,
        frames: [
          {
            hint: 'The whole word, from 0 to 6, needs 2 rubs. 2 ≤ 2 → true.',
            marks: [{ r: 0, c: 6, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'rubs', value: '2', tone: 'orange' },
              { label: 'k', value: '2', tone: 'blue' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
          },
          {
            hint: 'The trail back: keep both M’s, drop U, drop the M at 4, keep I N I. Erase 2.',
            marks: [
              { r: 0, c: 6, tone: 'green', style: 'ring' },
              { r: 1, c: 5, tone: 'red', style: 'ring' },
              { r: 1, c: 4, tone: 'red', style: 'ring' },
              { r: 1, c: 3, tone: 'green', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 6],
                [1, 5],
                [1, 4],
                [1, 3],
                [2, 2],
              ],
              tone: 'pink',
            },
            board: [
              { label: 'erase', value: 'U and M (4)', tone: 'red' },
              { label: 'keep', value: 'M I N I M', tone: 'green' },
            ],
            say: { text: 'the code only needs the number', tone: 'faint' },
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
        'A table of n × n boxes, a loop over lengths, and a loop that slides each piece along the word. The two ends decide which rule fills the box.',
      ],
      note: 'About n × n ÷ 2 pieces, and a box kept for every one of them.',
      scene: {
        kind: 'code',
        code: 'func isValidPalindrome(s string, k int) bool {\n\tn := len(s)\n\tdeletions := make([][]int, n)\n\tfor index := range deletions {\n\t\tdeletions[index] = make([]int, n)\n\t}\n\tfor length := 2; length <= n; length++ {\n\t\tfor left := 0; left+length <= n; left++ {\n\t\t\tright := left + length - 1\n\t\t\tif s[left] == s[right] {\n\t\t\t\tdeletions[left][right] = deletions[left+1][right-1]\n\t\t\t} else {\n\t\t\t\tremoveLeft := deletions[left+1][right]\n\t\t\t\tremoveRight := deletions[left][right-1]\n\t\t\t\tif removeLeft < removeRight {\n\t\t\t\t\tdeletions[left][right] = removeLeft + 1\n\t\t\t\t} else {\n\t\t\t\t\tdeletions[left][right] = removeRight + 1\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn n == 0 || deletions[0][n-1] <= k\n}\n',
        notes: [
          {
            match: 'n := len(s)',
            note: 'how long the word is',
            tone: 'purple',
            role: 'setup',
            why: 'The table is n × n, one box per piece.',
          },
          {
            match: 'deletions := make([][]int, n)',
            note: 'a box for every piece (left, right)',
            tone: 'purple',
            role: 'setup',
            why: 'The reference counts the longest mirror in one row; this full table counts rubs directly, at O(n²) space.',
          },
          {
            match: 'for index := range deletions',
            note: 'give each row its boxes',
            tone: 'purple',
            role: 'loop',
            why: 'Go makes the 2D table row by row.',
          },
          {
            match: 'deletions[index] = make([]int, n)',
            note: 'all 0: one letter is already a mirror',
            tone: 'purple',
            role: 'setup',
            why: 'Single letters need no rubs, so the 0s Go starts with are already right.',
          },
          {
            match: 'for length := 2; length <= n; length++',
            note: 'shortest pieces first',
            tone: 'blue',
            role: 'loop',
            why: 'A piece reads boxes one shorter, so those must be filled first.',
          },
          {
            match: 'for left := 0; left+length <= n; left++',
            note: 'slide the piece along the word',
            tone: 'blue',
            role: 'loop',
            why: 'Every piece of this length, from the left end of MINIMUM to the right.',
          },
          {
            match: 'right := left + length - 1',
            note: 'where the piece ends',
            tone: 'blue',
            role: 'setup',
            why: 'Left and length fix the right end.',
          },
          {
            match: 'if s[left] == s[right]',
            note: 'do the two ends match?',
            tone: 'green',
            role: 'compare',
            why: 'Matching ends can stay, so the piece costs no more than its inside.',
          },
          {
            match: 'deletions[left][right] = deletions[left+1][right-1]',
            note: 'match: same rubs as the inside',
            tone: 'green',
            role: 'store',
            why: 'MINIMUM: M = M, so it costs what INIMU costs — 2.',
          },
          {
            match: 'removeLeft := deletions[left+1][right]',
            note: 'drop the left end',
            tone: 'blue',
            role: 'lookup',
            why: 'Ends differ, so one of them must be rubbed out; this is the cost without the left one.',
          },
          {
            match: 'removeRight := deletions[left][right-1]',
            note: 'drop the right end',
            tone: 'orange',
            role: 'lookup',
            why: 'And this is the cost without the right one.',
          },
          {
            match: 'if removeLeft < removeRight',
            note: 'which drop is cheaper?',
            tone: 'orange',
            role: 'compare',
            why: 'Only the cheaper rub matters.',
          },
          {
            match: 'deletions[left][right] = removeLeft + 1',
            note: '1 rub + the cheaper drop',
            tone: 'red',
            role: 'store',
            why: 'The rubbed-out letter costs 1, plus making the rest a mirror.',
          },
          {
            match: 'deletions[left][right] = removeRight + 1',
            note: 'or rub the right end',
            tone: 'red',
            role: 'store',
            why: 'On a tie either side works; the code rubs the right end.',
          },
          {
            match: 'return n == 0 || deletions[0][n-1] <= k',
            note: 'whole word needs ≤ k rubs?',
            tone: 'pink',
            role: 'result',
            why: 'MINIMUM needs 2 rubs and k = 2, so the answer is [[pink|true]].',
          },
        ],
        cost: {
          time: 'one box per piece → O(n²)',
          space: 'the whole n × n table → O(n²)',
        },
      },
    },
  ],
};

export default spec;
