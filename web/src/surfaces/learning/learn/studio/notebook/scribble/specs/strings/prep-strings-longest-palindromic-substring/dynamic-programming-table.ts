import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abaab" → "baab" (same magnets as the main explainer).
 * Trace from the instrumented Go (box [left][right]; ✓ = palindrome set true):
 *   start: [i][i] ✓ for every i, best = start 0, length 1 ("a")
 *   length 2: [0][1] a≠b   [1][2] b≠a   [2][3] a=a ✓ best "aa" (2, 2)   [3][4] a≠b
 *   length 3: [0][2] a=a, inside [1][1] ✓ → ✓ best "aba" (0, 3)   [1][3] b≠a   [2][4] a≠b
 *   length 4: [0][3] a=a, inside [1][2] not ✓ → skip   [1][4] b=b, inside [2][3] ✓ → ✓ best "baab" (1, 4)
 *   length 5: [0][4] a≠b
 *   return s[1:5] = "baab".
 * The drawing writes ✗ in a box the loop checked and skipped; in the code that box simply
 * stays false, like every box it never reached.
 */

const tiles = ['a', 'b', 'a', 'a', 'b'];
const ends = ['0 a', '1 b', '2 a', '3 a', '4 b'];

type Cell = string;
const table = (marks: Record<string, Cell>): Cell[][] =>
  [0, 1, 2, 3, 4].map((r) =>
    [0, 1, 2, 3, 4].map((c) => (r === c ? '✓' : (marks[`${r}${c}`] ?? ''))),
  );

const t0 = table({});
const t1 = table({ '01': '✗' });
const t2 = table({ '01': '✗', '12': '✗' });
const t3 = table({ '01': '✗', '12': '✗', '23': '✓' });
const t4 = table({ '01': '✗', '12': '✗', '23': '✓', '34': '✗' });
const t5 = table({ '01': '✗', '12': '✗', '23': '✓', '34': '✗', '02': '✓' });
const t6 = table({ '01': '✗', '12': '✗', '23': '✓', '34': '✗', '02': '✓', '13': '✗' });
const t7 = table({ '01': '✗', '12': '✗', '23': '✓', '34': '✗', '02': '✓', '13': '✗', '24': '✗' });
const t8 = table({
  '01': '✗',
  '12': '✗',
  '23': '✓',
  '34': '✗',
  '02': '✓',
  '13': '✗',
  '24': '✗',
  '03': '✗',
});
const t9 = table({
  '01': '✗',
  '12': '✗',
  '23': '✓',
  '34': '✗',
  '02': '✓',
  '13': '✗',
  '24': '✗',
  '03': '✗',
  '14': '✓',
});
const t10 = table({
  '01': '✗',
  '12': '✗',
  '23': '✓',
  '34': '✗',
  '02': '✓',
  '13': '✗',
  '24': '✗',
  '03': '✗',
  '14': '✓',
  '04': '✗',
});

/** Boxes below the diagonal would be runs that end before they start: never used. */
const unused = [
  { r: 1, c: 0, tone: 'faint' as const, style: 'fill' as const },
  { r: 2, c: 0, c2: 1, tone: 'faint' as const, style: 'fill' as const },
  { r: 3, c: 0, c2: 2, tone: 'faint' as const, style: 'fill' as const },
  { r: 4, c: 0, c2: 3, tone: 'faint' as const, style: 'fill' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-palindromic-substring',
  solution: {
    approachId: 'dynamic-programming-table',
    label: 'Dynamic-programming table',
    file: 'variants/dynamic-programming.go',
  },
  title: 'Longest Palindrome with a table',
  kicker: 'Tick every run that reads the same both ways, shortest runs first',
  steps: [
    {
      id: 'story',
      label: 'The fridge magnets',
      title: 'A mirror hiding in the magnets',
      tone: 'teal',
      body: [
        'Five letter magnets sit in a row on the fridge: **a b a a b**.',
        'Find the longest run of magnets **side by side** that reads the [[pink|same from both ends]], like “noon” or “level”.',
      ],
      note: 'A word that reads the same both ways is a **palindrome**. If two runs tie, either one is fine.',
      scene: {
        kind: 'story',
        headline: 'Longest run that reads the same both ways?',
        props: [
          { icon: 'letters', label: 'Fridge magnets', sub: 'a b a a b', tone: 'blue', badge: '5' },
          { icon: 'magnifier', label: 'Read both ways', sub: 'left = right', tone: 'orange' },
          { icon: 'crown', label: 'Longest mirror', sub: 'which run?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a table of every run, shortest runs first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Grow from middles, or fill a table?',
      tone: 'pink',
      body: [
        'The main way picks every **middle** and pushes two fingers outward while the letters match. It only keeps a few numbers.',
        'This way fills a [[green|table]] with one box for every run: is the run from spot left to spot right a mirror? Short runs are ticked first, so every longer run can **look up** its inside instead of re-reading it.',
      ],
      note: 'Fair warning: both take O(n²) time, but the table needs O(n²) boxes of memory. Expand-center needs O(1).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the longest mirror',
        cards: [
          {
            title: 'Expand center',
            lines: ['grow out from a middle', 'odd and even middles', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Table of runs',
            lines: ['one box per run', 'shortest runs first', 'n × n boxes of memory'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the table.',
      },
    },
    {
      id: 'inside',
      label: 'Ends and inside',
      title: 'A mirror is matching ends around a mirror',
      tone: 'orange',
      body: [
        'Peel the two end magnets off a mirror and what is left is **still a mirror**. Turn that around: a run is a mirror when its [[orange|two ends match]] and its [[purple|inside]] is a mirror.',
        'The inside is always shorter. So if we check short runs first, the answer for the inside is already written down.',
      ],
      note: 'Runs of 1 are always mirrors. Runs of 2 have no inside: only their ends need to match.',
      scene: {
        kind: 'array',
        headline: 'Is b a a b a mirror?',
        rows: [{ values: tiles }],
        frames: [
          {
            hint: 'The run from spot 1 to spot 4: b a a b.',
            marks: [{ from: 1, to: 4, tone: 'pink', style: 'bracket' }],
          },
          {
            hint: 'Its two ends are b and b. They match.',
            marks: [
              { from: 1, to: 4, tone: 'pink', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 1, to: 4, tone: 'orange', label: 'b = b' }],
          },
          {
            hint: 'Its inside, a a at spots 2 to 3, is a shorter run already known to be a mirror.',
            marks: [
              { from: 1, to: 4, tone: 'pink', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 2, to: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'ends', value: 'b = b ✓', tone: 'orange' },
              { label: 'inside a a', value: 'mirror ✓', tone: 'purple' },
            ],
            say: { text: 'ends match + inside is a mirror → mirror', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'length-2',
      label: 'Runs of 2',
      title: 'The table, and the runs of length 2',
      tone: 'green',
      body: [
        'Box [[green|row left, column right]] answers: is the run from left to right a mirror? Every single magnet is, so the diagonal starts ticked.',
        'Runs of length 2 come next. They have no inside, so a run of 2 is a mirror when its two magnets match.',
      ],
      note: 'Grey boxes below the diagonal would be runs that end before they start. They are never used.',
      scene: {
        kind: 'grid',
        headline: 'Row = left end, column = right end',
        rowLabels: ends,
        colLabels: ends,
        cells: t0,
        frames: [
          {
            hint: 'Every single magnet is a mirror: ✓ down the diagonal. Best so far: a, length 1.',
            marks: [...unused, { r: 0, c: 0, tone: 'pink', style: 'ring' }],
            board: [{ label: 'best', value: 'a (1)', tone: 'pink' }],
          },
          {
            hint: 'Run 0..1 is a b. The ends differ: ✗.',
            values: t1,
            marks: [...unused, { r: 0, c: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'run 0..1', value: 'a ≠ b', tone: 'red' },
              { label: 'best', value: 'a (1)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 1..2 is b a. The ends differ: ✗.',
            values: t2,
            marks: [...unused, { r: 1, c: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: 'run 1..2', value: 'b ≠ a', tone: 'red' },
              { label: 'best', value: 'a (1)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 2..3 is a a. The ends match: ✓. Length 2 beats 1: new best.',
            values: t3,
            marks: [...unused, { r: 2, c: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'run 2..3', value: 'a = a', tone: 'green' },
              { label: 'best', value: 'aa (2)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 3..4 is a b. The ends differ: ✗.',
            values: t4,
            marks: [...unused, { r: 3, c: 4, tone: 'red', style: 'ring' }],
            board: [
              { label: 'run 3..4', value: 'a ≠ b', tone: 'red' },
              { label: 'best', value: 'aa (2)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'length-3',
      label: 'Runs of 3',
      title: 'Runs of 3 look up their inside',
      tone: 'blue',
      body: [
        'From length 3 on, a run needs matching ends **and** a ticked inside. The inside of box left, right is box left + 1, right − 1: one step [[purple|down and to the left]].',
        'If the ends already differ, the code skips without even looking inside.',
      ],
      scene: {
        kind: 'grid',
        headline: 'Each run’s inside sits down-left of it',
        rowLabels: ends,
        colLabels: ends,
        cells: t4,
        frames: [
          {
            hint: 'Runs of length 3 next: 0..2, 1..3 and 2..4.',
            marks: [...unused],
            board: [{ label: 'best', value: 'aa (2)', tone: 'pink' }],
          },
          {
            hint: 'Run 0..2 is a b a. Ends a = a, and inside box 1..1 is ✓. So ✓! Length 3: new best.',
            values: t5,
            marks: [
              ...unused,
              { r: 0, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [1, 1], tone: 'purple', label: 'inside' }],
            board: [
              { label: 'run 0..2', value: 'a = a, inside ✓', tone: 'green' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 1..3 is b a a. The ends differ: ✗.',
            values: t6,
            marks: [...unused, { r: 1, c: 3, tone: 'red', style: 'ring' }],
            board: [
              { label: 'run 1..3', value: 'b ≠ a', tone: 'red' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 2..4 is a a b. The ends differ: ✗.',
            values: t7,
            marks: [...unused, { r: 2, c: 4, tone: 'red', style: 'ring' }],
            board: [
              { label: 'run 2..4', value: 'a ≠ b', tone: 'red' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'length-4-5',
      label: 'Runs of 4 and 5',
      title: 'Matching ends are not always enough',
      tone: 'purple',
      body: [
        'Run 0..3, **a b a a**, has matching ends, but its inside b a was ticked ✗. So it is [[red|not]] a mirror.',
        'Run 1..4, **b a a b**, has matching ends and a ticked inside a a: a mirror of length 4, the new best.',
      ],
      scene: {
        kind: 'grid',
        headline: 'The longest runs: 4 and 5 magnets',
        rowLabels: ends,
        colLabels: ends,
        cells: t7,
        frames: [
          {
            hint: 'Runs of length 4 next: 0..3 and 1..4. Then the whole row, 0..4.',
            marks: [...unused],
            board: [{ label: 'best', value: 'aba (3)', tone: 'pink' }],
          },
          {
            hint: 'Run 0..3 is a b a a. Ends a = a, but inside box 1..2 is ✗. Skip: ✗.',
            values: t8,
            marks: [
              ...unused,
              { r: 0, c: 3, tone: 'red', style: 'ring' },
              { r: 1, c: 2, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [0, 3], to: [1, 2], tone: 'red', label: 'inside' }],
            board: [
              { label: 'run 0..3', value: 'a = a, inside ✗', tone: 'red' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 1..4 is b a a b. Ends b = b, and inside box 2..3 is ✓. So ✓! New best.',
            values: t9,
            marks: [
              ...unused,
              { r: 1, c: 4, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'purple', style: 'ring' },
            ],
            arrows: [{ from: [1, 4], to: [2, 3], tone: 'purple', label: 'inside' }],
            board: [
              { label: 'run 1..4', value: 'b = b, inside ✓', tone: 'green' },
              { label: 'best', value: 'baab (4)', tone: 'pink' },
            ],
          },
          {
            hint: 'Run 0..4 is the whole row, a b a a b. The ends differ: ✗. Every box is done.',
            values: t10,
            marks: [
              ...unused,
              { r: 0, c: 4, tone: 'red', style: 'ring' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'run 0..4', value: 'a ≠ b', tone: 'red' },
              { label: 'best', value: 'baab (4)', tone: 'pink' },
            ],
            say: { text: '15 runs, each decided once', tone: 'faint' },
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
        'The best tick was box 1..4: the run starts at spot **1** and is **4** magnets long, [[pink|b a a b]].',
        'Only a strictly longer run replaces the best, so if two runs had tied, the first one found would stay.',
      ],
      note: 'Answer: "baab", the same as the main way finds.',
      scene: {
        kind: 'array',
        headline: 'b a a b reads the same both ways',
        rows: [{ values: tiles }],
        frames: [
          {
            hint: 'Spots 1 to 4: b a a b. Read it backwards: b a a b again.',
            marks: [
              { from: 1, to: 4, tone: 'pink', style: 'fill' },
              { from: 1, to: 4, tone: 'pink', style: 'bracket' },
            ],
            board: [
              { label: 'bestStart', value: '1' },
              { label: 'bestLength', value: '4' },
              { label: 'answer', value: 'baab', tone: 'pink' },
            ],
            say: { text: 'start 1, length 4 → s[1 : 5]', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The table’s size',
      title: 'The table grows with n × n',
      tone: 'red',
      body: [
        'The table has a box for every left end and every right end: **n × n** boxes. For our 5 magnets that is only 25.',
        'Time is O(n²) for both ways. Memory is where the table pays: expand-center keeps just a few numbers.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Boxes the table needs',
        rows: [
          { left: '5 magnets', right: '25 boxes' },
          { left: '100 magnets', right: '10,000 boxes' },
          { left: '10,000 magnets', right: '100 million' },
        ],
        mood: 'worried',
        footer: 'Expand-center: a few numbers, however long the row.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'palindrome is the table. The outer loop picks the run length, shortest first; the inner loop slides that run along the row. One if skips a run whose ends differ or whose inside is not ticked.',
      ],
      note: 'windowLength > 2 is the “runs of 2 have no inside” rule.',
      scene: {
        kind: 'code',
        code: 'func longestPalindromicSubstring(s string) string {\n\tlength := len(s)\n\tif length < 2 {\n\t\treturn s\n\t}\n\tpalindrome := make([][]bool, length)\n\tfor index := range palindrome {\n\t\tpalindrome[index] = make([]bool, length)\n\t\tpalindrome[index][index] = true\n\t}\n\tbestStart, bestLength := 0, 1\n\tfor windowLength := 2; windowLength <= length; windowLength++ {\n\t\tfor left := 0; left+windowLength <= length; left++ {\n\t\t\tright := left + windowLength - 1\n\t\t\tif s[left] != s[right] || (windowLength > 2 && !palindrome[left+1][right-1]) {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tpalindrome[left][right] = true\n\t\t\tif windowLength > bestLength {\n\t\t\t\tbestStart, bestLength = left, windowLength\n\t\t\t}\n\t\t}\n\t}\n\treturn s[bestStart : bestStart+bestLength]\n}\n',
        notes: [
          {
            match: 'length := len(s)',
            note: 'how many magnets',
            tone: 'teal',
            role: 'setup',
            why: 'The table is length × length, one box for every run left..right.',
          },
          {
            match: 'if length < 2',
            note: '0 or 1 magnet: already a mirror',
            tone: 'purple',
            role: 'guard',
            why: 'No run to compare; the whole string is the answer.',
          },
          {
            match: 'return s',
            note: 'the string itself',
            tone: 'purple',
            role: 'result',
            why: 'An empty string or a single letter reads the same both ways.',
          },
          {
            match: 'palindrome := make([][]bool, length)',
            note: 'the table: is run left..right a mirror?',
            tone: 'blue',
            role: 'setup',
            why: 'Remembering every run’s answer lets a longer run reuse its inside. It costs n² boxes, where expanding costs none.',
          },
          {
            match: 'for index := range palindrome',
            note: 'build each row',
            tone: 'blue',
            role: 'loop',
            why: 'Go needs every row made before any box can be set.',
          },
          {
            match: 'palindrome[index] = make([]bool, length)',
            note: 'one row of boxes',
            tone: 'blue',
            role: 'setup',
            why: 'All boxes start false: “not a mirror, as far as we know”.',
          },
          {
            match: 'palindrome[index][index] = true',
            note: 'tick the diagonal: single magnets',
            tone: 'green',
            role: 'store',
            why: 'Every single letter is a mirror, the base case the longer runs build on.',
          },
          {
            match: 'bestStart, bestLength := 0, 1',
            note: 'best so far: one magnet at spot 0',
            tone: 'pink',
            role: 'setup',
            why: 'A one-letter answer always exists: a at spot 0.',
          },
          {
            match: 'for windowLength := 2; windowLength <= length; windowLength++',
            note: 'shortest runs first',
            tone: 'orange',
            role: 'loop',
            why: 'A run’s inside is 2 shorter, so its box is already filled when the run is checked.',
          },
          {
            match: 'for left := 0; left+windowLength <= length; left++',
            note: 'slide the run along the row',
            tone: 'orange',
            role: 'loop',
            why: 'Every start where a run of this length fits.',
          },
          {
            match: 'right := left + windowLength - 1',
            note: 'the run’s right end',
            tone: 'teal',
            role: 'setup',
            why: 'Start plus length minus one: run [1][4] is baab.',
          },
          {
            match: 'if s[left] != s[right] || (windowLength > 2 && !palindrome[left+1][right-1])',
            note: 'ends differ, or the inside is not ticked',
            tone: 'red',
            role: 'lookup',
            why: 'A mirror needs equal ends and a mirror inside. [0][3] abaa has equal ends but inside ba is not ticked.',
          },
          {
            match: 'continue',
            note: 'not a mirror: leave it false',
            tone: 'red',
            role: 'guard',
            why: 'The box simply stays false.',
          },
          {
            match: 'palindrome[left][right] = true',
            note: 'tick this run’s box',
            tone: 'green',
            role: 'store',
            why: 'Longer runs will look this box up as their inside: aa at [2][3] lets baab pass.',
          },
          {
            match: 'if windowLength > bestLength',
            note: 'strictly longer? new best',
            tone: 'pink',
            role: 'compare',
            why: 'Strictly longer, so the first run of a length wins a tie.',
          },
          {
            match: 'bestStart, bestLength = left, windowLength',
            note: 'remember where it starts',
            tone: 'pink',
            role: 'update',
            why: 'Only start and length are kept: aa, then aba, then baab (1, 4).',
          },
          {
            match: 'return s[bestStart : bestStart+bestLength]',
            note: 'cut the best run out of the row',
            tone: 'pink',
            role: 'result',
            why: 's[1:5] = baab.',
          },
        ],
        cost: {
          time: 'every run decided once, in a few steps → O(n²)',
          space: 'one box for every run in an n × n table → O(n²)',
        },
      },
    },
  ],
};

export default spec;
