import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: grid = [[0,1,0],[1,0,1],[0,1,0]] → true.
 *
 * Instrumented trace of the reference solution (row 0 is the pattern):
 *   i=1 j=0 cell 1 ref 0 → same=false inv=true
 *   i=1 j=1 cell 0 ref 1 → same=false inv=true
 *   i=1 j=2 cell 1 ref 0 → same=false inv=true   (row 1 = opposite, ok)
 *   i=2 j=0 cell 0 ref 0 → same=true  inv=false
 *   i=2 j=1 cell 1 ref 1 → same=true  inv=false
 *   i=2 j=2 cell 0 ref 0 → same=true  inv=false  (row 2 = copy, ok)
 *   return true
 * Brute force over all 2^(3+3) = 64 switch plans: two plans clear it
 * (flip column 1 then row 1, or flip rows 0 and 2 plus columns 0 and 2).
 *
 * Tweak: (2,2) turned on → [[0,1,0],[1,0,1],[0,1,1]]:
 *   row 1 as before (inv); i=2 j=0,1 equal → inv=false; j=2 cell 1 ref 0 →
 *   same=false → return false. Brute force: 0 of 64 plans work.
 */

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2'],
};

const lamps = [
  [0, 1, 0],
  [1, 0, 1],
  [0, 1, 0],
];

const tweaked = [
  [0, 1, 0],
  [1, 0, 1],
  [0, 1, 1],
];

const pattern = { r: 0, c: 0, c2: 2, tone: 'teal', style: 'fill' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-remove-all-ones-with-row-and-column-flips',
  title: 'How Remove All Ones works',
  kicker: 'A wall of lamps, a switch for every row and column, and one sneaky rule',
  steps: [
    {
      id: 'story',
      label: 'The lamp wall',
      title: 'Can you switch every lamp off?',
      tone: 'teal',
      body: [
        'A wall has 9 lamps in a 3 × 3 grid: [[yellow|1 = on]], 0 = off. Every **row** has a switch, and every **column** has a switch.',
        'Pressing a switch flips **every** lamp on its line: on goes off, off goes on. Can some presses turn all 9 lamps off?',
      ],
      note: 'You may press any switches, any number of times, in any order.',
      scene: {
        kind: 'story',
        headline: 'All lamps off?',
        props: [
          {
            icon: 'bulb',
            label: 'Lamp wall',
            sub: '1 = on, 0 = off',
            tone: 'yellow',
            badge: '3 × 3',
          },
          { icon: 'key', label: 'Row switches', sub: 'flip a whole row', tone: 'blue' },
          { icon: 'key', label: 'Column switch', sub: 'flip a whole col', tone: 'pink' },
          { icon: 'flag', label: 'Goal', sub: 'every lamp off', tone: 'green' },
        ],
        footer: 'Answer true if it can be done, false if not.',
      },
    },
    {
      id: 'try-all',
      label: 'Try every plan?',
      title: 'Try every set of presses?',
      tone: 'pink',
      body: [
        'Pressing a switch twice undoes it, and the order of presses does not matter. So each switch is either pressed once or not at all.',
        'With 3 row switches and 3 column switches that is 2⁶ = [[orange|64]] plans. Fine here — but the plans double with every extra row or column.',
      ],
      note: 'm rows and n columns give 2^(m + n) plans to try.',
      scene: {
        kind: 'growth',
        headline: 'Switch plans to try',
        icon: 'key',
        rows: [
          { left: '3 × 3', right: '64 plans' },
          { left: '10 × 10', right: '1,048,576 plans' },
          { left: '20 × 20', right: '1 trillion+' },
        ],
        mood: 'dizzy',
        footer: 'We need a rule we can check by just looking.',
      },
    },
    {
      id: 'idea',
      label: 'Fix row 0 first',
      title: 'Let row 0 choose the columns',
      tone: 'orange',
      body: [
        'First make row 0 dark using only column switches: press each column where row 0 has a lamp on — here just [[pink|column 1]].',
        'Now row 0 is dark. Each other row can only be fixed by its own switch, so it must now be **all on** or **all off**.',
      ],
      note: 'This is one of the two plans that work here (the other presses rows 0, 2 and columns 0, 2).',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Clear row 0, then look at the others',
        cells: lamps,
        frames: [
          {
            hint: 'Start: lamps on at (0, 1), (1, 0), (1, 2), (2, 1).',
            marks: [
              { r: 0, c: 1, tone: 'yellow', style: 'fill' },
              { r: 1, c: 0, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'yellow', style: 'fill' },
              { r: 2, c: 1, tone: 'yellow', style: 'fill' },
            ],
          },
          {
            hint: 'Row 0 has a 1 in column 1: press column 1. Every lamp in it flips.',
            values: [
              [0, 0, 0],
              [1, 1, 1],
              [0, 0, 0],
            ],
            marks: [
              { r: 0, c: 1, r2: 2, tone: 'pink', style: 'ring' },
              { r: 1, c: 0, c2: 2, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'pressed', value: 'column 1', tone: 'pink' }],
          },
          {
            hint: 'Row 1 is now all on: press row 1. Every lamp is off!',
            values: [
              [0, 0, 0],
              [0, 0, 0],
              [0, 0, 0],
            ],
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'blue', style: 'ring' },
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'pressed', value: 'column 1, row 1', tone: 'blue' }],
            say: { text: '2 presses and the wall is dark', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'rule',
      label: 'The rule',
      title: 'Copy or opposite of row 0',
      tone: 'purple',
      body: [
        'The column presses change every row the same way. A row ends up all-same only if it started as a [[green|copy]] of row 0 (it ends all off) or the [[blue|exact opposite]] (it ends all on, then its own switch clears it).',
        'Any other row ends up mixed, and nothing can fix it.',
      ],
      note: 'So we never press a switch at all — we only compare rows.',
      scene: {
        kind: 'cards',
        headline: 'Compare each row with row 0',
        cards: [
          {
            title: 'Copy',
            lines: ['0 1 0 vs 0 1 0', 'ends all off', 'fine'],
            value: '✓',
            tone: 'green',
            icon: 'cards',
          },
          {
            title: 'Opposite',
            lines: ['1 0 1 vs 0 1 0', 'ends all on', 'its switch fixes'],
            value: '✓',
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'Mixed',
            lines: ['0 1 1 vs 0 1 0', 'ends mixed', 'stuck forever'],
            value: '✗',
            tone: 'red',
            icon: 'lock',
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Compare the rows',
      title: 'Check each row, lamp by lamp',
      tone: 'green',
      body: [
        'Two flags per row: [[green|same]] stays true while every lamp matches row 0, [[blue|inv]] stays true while every lamp is the opposite.',
        'A matching lamp kills inv, a different lamp kills same. If both die, the row is mixed.',
      ],
      note: 'The code checks every lamp in the row, even after one flag is gone.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Row 0 (teal) is the pattern',
        cells: lamps,
        frames: [
          {
            hint: 'Row 0 = 0 1 0 is the pattern. Start with row i = 1: same and inv both true.',
            marks: [pattern],
            board: [
              { label: 'i', value: '1' },
              { label: 'same', value: 'true' },
              { label: 'inv', value: 'true' },
            ],
          },
          {
            hint: 'j = 0: lamp 1 vs pattern 0 — different, so same = false.',
            marks: [
              pattern,
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: '≠' }],
            board: [
              { label: 'i, j', value: '1, 0' },
              { label: 'same', value: 'false', tone: 'red' },
              { label: 'inv', value: 'true', tone: 'blue' },
            ],
          },
          {
            hint: 'j = 1: 0 vs 1 — different again. inv is still true.',
            marks: [
              pattern,
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: '≠' }],
            board: [
              { label: 'i, j', value: '1, 1' },
              { label: 'same', value: 'false', tone: 'red' },
              { label: 'inv', value: 'true', tone: 'blue' },
            ],
          },
          {
            hint: 'j = 2: 1 vs 0 — different. Row 1 is the exact opposite: inv survives, row is fine.',
            marks: [pattern, { r: 1, c: 0, c2: 2, tone: 'blue', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: '≠' }],
            board: [
              { label: 'i, j', value: '1, 2' },
              { label: 'same', value: 'false', tone: 'red' },
              { label: 'inv', value: 'true', tone: 'blue' },
            ],
          },
          {
            hint: 'Row i = 2, flags reset to true. j = 0: 0 vs 0 — equal, so inv = false.',
            marks: [
              pattern,
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [2, 0], tone: 'green', label: '=' }],
            board: [
              { label: 'i, j', value: '2, 0' },
              { label: 'same', value: 'true', tone: 'green' },
              { label: 'inv', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'j = 1 and j = 2 match too: 1 = 1, 0 = 0. Row 2 is a copy: same survives.',
            marks: [
              pattern,
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'i, j', value: '2, 2' },
              { label: 'same', value: 'true', tone: 'green' },
              { label: 'inv', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'Every row is a copy or an opposite of row 0. Return true.',
            marks: [pattern, { r: 1, c: 0, r2: 2, c2: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'row 1', value: 'opposite', tone: 'blue' },
              { label: 'row 2', value: 'copy', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'no row is mixed: the wall can go dark', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'mixed',
      label: 'A mixed row',
      title: 'Turn one more lamp on…',
      tone: 'red',
      body: [
        'Now switch on the lamp at (2, 2). Row 1 is still the opposite. But row 2 = [[red|0 1 1]] is neither a copy of 0 1 0 nor its opposite.',
        'Trying all 64 switch plans confirms it: none of them turns this wall dark.',
      ],
      note: 'One lamp changed the answer from true to false.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Same wall, (2, 2) switched on',
        cells: tweaked,
        frames: [
          {
            hint: 'The same wall with (2, 2) on. Row 1 is still the exact opposite: fine.',
            marks: [
              pattern,
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 2, tone: 'yellow', style: 'fill' },
            ],
          },
          {
            hint: 'Row 2: j = 0 and j = 1 match row 0, so inv = false.',
            marks: [
              pattern,
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'i, j', value: '2, 1' },
              { label: 'same', value: 'true', tone: 'green' },
              { label: 'inv', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'j = 2: 1 vs 0 — different, so same = false too. Both false: return false.',
            marks: [
              pattern,
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 0, c2: 2, tone: 'red', style: 'cross' },
            ],
            arrows: [{ from: [0, 2], to: [2, 2], tone: 'red', label: '≠' }],
            board: [
              { label: 'i, j', value: '2, 2' },
              { label: 'same', value: 'false', tone: 'red' },
              { label: 'inv', value: 'false', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'See why: press column 1 to clear row 0 — row 2 becomes 0 0 1: one on, two off.',
            values: [
              [0, 0, 0],
              [1, 1, 1],
              [0, 0, 1],
            ],
            marks: [
              { r: 0, c: 1, r2: 2, tone: 'pink', style: 'ring' },
              { r: 2, c: 0, c2: 2, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'pressed', value: 'column 1', tone: 'pink' }],
            say: { text: 'a row switch flips all three: 0 0 1 → 1 1 0', tone: 'red' },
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
        'For our wall every row is a [[green|copy]] or an [[blue|opposite]] of row 0, so the answer is [[green|true]].',
        'The code never presses a switch. It only compares rows — the presses exist only in our heads.',
      ],
      note: 'Answer: true (and false for the wall with one extra lamp).',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Pattern, opposite, copy',
        cells: lamps,
        frames: [
          {
            hint: 'Row 0 is the pattern (teal), row 1 its opposite (blue), row 2 its copy (green).',
            marks: [
              pattern,
              { r: 1, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, c2: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'row 1', value: 'opposite', tone: 'blue' },
              { label: 'row 2', value: 'copy', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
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
        'Row 0 is the pattern. For every other row, two flags record “copy so far” and “opposite so far”. A row that loses both is mixed, and the answer is false.',
      ],
      note: 'Every lamp is looked at once.',
      scene: {
        kind: 'code',
        code: 'func removeOnes(grid [][]int) bool {\n\tn := len(grid[0])\n\tfor i := 1; i < len(grid); i++ {\n\t\tsame, inv := true, true\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif grid[i][j] != grid[0][j] {\n\t\t\t\tsame = false\n\t\t\t}\n\t\t\tif grid[i][j] == grid[0][j] {\n\t\t\t\tinv = false\n\t\t\t}\n\t\t}\n\t\tif !same && !inv {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'n := len(grid[0])',
            note: 'lamps per row',
            tone: 'teal',
            role: 'setup',
            why: 'Each row is compared to row 0 lamp by lamp, all n of them.',
          },
          {
            match: 'for i := 1; i < len(grid)',
            note: 'every row after the pattern row 0',
            tone: 'teal',
            role: 'loop',
            why: 'Row 0 picks the column presses, so only the other rows need checking.',
          },
          {
            match: 'same, inv := true, true',
            note: 'copy? opposite? both still possible',
            tone: 'purple',
            role: 'setup',
            why: 'A row is fine if it stays a copy or an opposite of row 0 the whole way.',
          },
          {
            match: 'for j := 0; j < n',
            note: 'lamp by lamp',
            tone: 'orange',
            role: 'loop',
            why: 'One mismatched lamp is enough to rule a shape out.',
          },
          {
            match: 'if grid[i][j] != grid[0][j]',
            note: 'different lamp: not a copy',
            tone: 'red',
            role: 'compare',
            why: "Row 1's first lamp is 1 where row 0 has 0, so row 1 is no copy.",
          },
          {
            match: 'same = false',
            note: 'copy is ruled out',
            tone: 'green',
            role: 'update',
            why: 'Row 1 can still be the opposite.',
          },
          {
            match: 'if grid[i][j] == grid[0][j]',
            note: 'matching lamp: not an opposite',
            tone: 'red',
            role: 'compare',
            why: 'Row 2 matches row 0 at every lamp, so it is a copy, not an opposite.',
          },
          {
            match: 'inv = false',
            note: 'opposite is ruled out',
            tone: 'blue',
            role: 'update',
            why: 'Row 2 can still be the copy.',
          },
          {
            match: 'if !same && !inv',
            note: 'a mixed row: no presses can fix it',
            tone: 'red',
            role: 'guard',
            why: "After the column presses it would be part on, part off — its own switch can't fix that.",
          },
          {
            match: 'return false',
            note: 'this wall can never go dark',
            tone: 'red',
            role: 'result',
            why: 'With (2, 2) switched on, row 2 = 0 1 1 stops here.',
          },
          {
            match: 'return true',
            note: 'every row is a copy or an opposite',
            tone: 'green',
            role: 'result',
            why: "Column presses clear row 0, then each opposite row's own switch clears it.",
          },
        ],
        cost: {
          time: 'each lamp compared once → O(m × n)',
          space: 'two flags → O(1)',
        },
      },
    },
  ],
};

export default spec;
