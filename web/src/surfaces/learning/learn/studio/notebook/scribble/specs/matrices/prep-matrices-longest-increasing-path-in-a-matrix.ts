import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example (the classic second example):
 *   3 4 5
 *   3 2 6
 *   2 2 1   → 4 (3 → 4 → 5 → 6, and also 2 → 4 → 5 → 6).
 *
 * Instrumented trace (pythonSolution, dirs right, left, down, up — same as the Go):
 *   scan (0,0)=3: right 4 → dive (0,1); right 5 → dive (0,2); down 6 → dive (1,2)
 *     (1,2)=6 nothing taller → 1;  (0,2) = 1+1 = 2;  (0,1) = 1+2 = 3;  (0,0) = 1+3 = 4   longest 4
 *   scan (0,1), (0,2): memo hits 3, 2
 *   scan (1,0)=3: nothing taller → 1
 *   scan (1,1)=2: right 6 → 2, left 3 → 2, up 4 → 1+3 = 4 → memo 4
 *   scan (1,2): memo hit 1
 *   scan (2,0)=2: up 3 → 2
 *   scan (2,1)=2: nothing taller → 1
 *   scan (2,2)=1: left 2 → 2, up 6 → 2 → memo 2
 *   final memo [[4,3,2],[1,4,1],[2,1,2]] → 4
 */

const roofs = [
  [3, 4, 5],
  [3, 2, 6],
  [2, 2, 1],
];

const both = (memo: number[][]): SpecCell[][] => roofs.map((row, i) => [...row, ...memo[i]!]);

const m0 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const m1 = [
  [0, 0, 0],
  [0, 0, 1],
  [0, 0, 0],
];
const m2 = [
  [0, 0, 2],
  [0, 0, 1],
  [0, 0, 0],
];
const m3 = [
  [0, 3, 2],
  [0, 0, 1],
  [0, 0, 0],
];
const m4 = [
  [4, 3, 2],
  [0, 0, 1],
  [0, 0, 0],
];
const m5 = [
  [4, 3, 2],
  [1, 0, 1],
  [0, 0, 0],
];
const m6 = [
  [4, 3, 2],
  [1, 4, 1],
  [0, 0, 0],
];
const m7 = [
  [4, 3, 2],
  [1, 4, 1],
  [2, 0, 0],
];
const m8 = [
  [4, 3, 2],
  [1, 4, 1],
  [2, 1, 0],
];
const m9 = [
  [4, 3, 2],
  [1, 4, 1],
  [2, 1, 2],
];

const city: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2'],
  gaps: { cols: [2] },
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-increasing-path-in-a-matrix',
  title: 'How Longest Increasing Path works',
  kicker: 'A rooftop runner, one-way arrows uphill, and a notebook of best runs',
  steps: [
    {
      id: 'story',
      label: 'The rooftop run',
      title: 'Hop to ever-taller roofs',
      tone: 'teal',
      body: [
        'A rooftop runner crosses a 3 × 3 block of buildings. Each number is a building’s height. She may jump to the building **right, left, below or above** on the map, but only if it is [[green|strictly taller]].',
        'Counting every roof she stands on, how long can her run be?',
      ],
      note: 'No diagonal jumps. A roof of the same height is not taller.',
      scene: {
        kind: 'story',
        headline: 'Every jump must land higher',
        props: [
          { icon: 'building', label: 'City block', sub: '3 × 3 heights', tone: 'teal' },
          { icon: 'person', label: 'The runner', sub: 'jumps uphill only', tone: 'orange' },
          { icon: 'trophy', label: 'Longest run', sub: 'how many roofs?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Heights: 3 4 5 / 3 2 6 / 2 2 1',
      },
    },
    {
      id: 'arrows',
      label: 'Uphill arrows',
      title: 'Draw the allowed jumps',
      tone: 'blue',
      body: [
        'Draw an arrow from each roof to every **taller** roof next to it. Those 9 arrows are all the jumps the runner may ever make.',
        'Arrows only point uphill, so following them can [[green|never bring you back]] to a roof you left. A run is simply a trail of arrows.',
      ],
      note: 'Roofs (1, 0), (1, 2) and (2, 1) have no arrows out: a run that reaches one ends there.',
      scene: {
        kind: 'grid',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2'],
        headline: 'An arrow means “may jump up to”',
        cells: roofs,
        frames: [
          {
            hint: 'Nine uphill arrows. No arrow leaves (1, 0), (1, 2) or (2, 1): runs end there.',
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'blue' },
              { from: [0, 1], to: [0, 2], tone: 'blue' },
              { from: [0, 2], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 0], tone: 'blue' },
              { from: [1, 1], to: [0, 1], tone: 'blue' },
              { from: [2, 0], to: [1, 0], tone: 'blue' },
              { from: [2, 2], to: [2, 1], tone: 'blue' },
              { from: [2, 2], to: [1, 2], tone: 'blue' },
            ],
            marks: [
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
              { r: 2, c: 1, tone: 'green', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'remember',
      label: 'Remember runs',
      title: 'Don’t run the same trail twice',
      tone: 'pink',
      body: [
        'Trying every trail from every roof repeats work: the trail 4 → 5 → 6 is part of the run from the 3 **and** from the 2 in the middle.',
        'So keep a [[yellow|notebook]]: the best run starting on each roof. Work a roof out once, write it down, and read it afterwards.',
      ],
      note: 'best(roof) = 1 + the best run of the best roof an arrow points to.',
      scene: {
        kind: 'cards',
        headline: 'The same trail, walked again and again',
        cards: [
          {
            title: 'Every trail',
            lines: ['from each roof, follow', 'every trail of arrows', 'shared parts repeated'],
            value: 'slow ✗',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Notebook',
            lines: ['best run from each roof', 'worked out once', 'reused by every trail'],
            value: '9 roofs ✓',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'The first dive',
      title: 'Dive up the arrows, fill on the way back',
      tone: 'orange',
      body: [
        'The scan starts at (0, 0). To know its best run it needs the next roof’s, which needs the next one’s… so it **dives** up the arrows. Roofs still waiting for an answer pile up on a **stack**.',
        'At a roof with no way up, the answer is 1. Then each waiting roof adds 1 on the way back down.',
      ],
      note: 'Neighbours are tried in the order right, left, down, up.',
      scene: {
        ...city,
        headline: 'Roofs | best run from each roof',
        cells: both(m0),
        frames: [
          {
            hint: 'Scan starts at (0, 0), height 3. Its notebook spot is 0: not worked out yet.',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: ['0,0'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Right of the 3 is a 4, taller: dive into (0, 1) before finishing (0, 0).',
            marks: [{ r: 0, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'orange' }],
            strip: { label: 'stack', items: ['0,0', '0,1'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: '(0, 1) is 4. Right is 5, taller: dive again.',
            marks: [{ r: 0, c: 2, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'orange' }],
            strip: { label: 'stack', items: ['0,0', '0,1', '0,2'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: '(0, 2) is 5. Right is off the map, left 4 is lower. Down is 6: dive!',
            marks: [{ r: 1, c: 2, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'orange' }],
            strip: { label: 'stack', items: ['0,0', '0,1', '0,2', '1,2'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: '(1, 2) is 6. Right off, left 2, down 1, up 5: no way up. Best = 1.',
            values: both(m1),
            marks: [
              { r: 1, c: 2, tone: 'green', style: 'ring' },
              { r: 1, c: 5, tone: 'yellow', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['0,0', '0,1', '0,2'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Back on (0, 2): 1 + 1 = 2. Up is off the map. Write 2.',
            values: both(m2),
            marks: [
              { r: 0, c: 2, tone: 'green', style: 'ring' },
              { r: 0, c: 5, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'green', label: '1 + 1' }],
            strip: { label: 'stack', items: ['0,0', '0,1'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Back on (0, 1): 1 + 2 = 3. Left 3 and down 2 are lower, up is off. Write 3.',
            values: both(m3),
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'ring' },
              { r: 0, c: 4, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'green', label: '1 + 2' }],
            strip: { label: 'stack', items: ['0,0'] },
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Back on (0, 0): 1 + 3 = 4. Down is 3, equal: no. Write 4. Longest: 4.',
            values: both(m4),
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 0, c: 3, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'green', label: '1 + 3' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
            say: { text: 'one dive filled four notebook spots', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'rest',
      label: 'The rest of the scan',
      title: 'Read what is written, fill the rest',
      tone: 'purple',
      body: [
        'The scan goes on, roof by roof. Roofs already in the notebook cost nothing. The others ask their uphill neighbours, whose answers are mostly written already.',
      ],
      note: 'The middle 2 reuses the 3 written for the 4 above it: no second dive.',
      scene: {
        ...city,
        headline: 'Roofs | best run from each roof',
        cells: both(m4),
        frames: [
          {
            hint: '(0, 1) and (0, 2) were written during the dive: the scan just reads 3 and 2.',
            marks: [
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 0, c: 5, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(1, 0) is 3. Right 2 and down 2 are lower; up 3 is equal. Best = 1.',
            values: both(m5),
            marks: [
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 3, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(1, 1) is 2. Right 6 gives 1 + 1, left 3 gives 1 + 1, up 4 gives 1 + 3 = 4.',
            values: both(m6),
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'blue', label: '2' },
              { from: [1, 1], to: [1, 0], tone: 'blue', label: '2' },
              { from: [1, 1], to: [0, 1], tone: 'green', label: '4 ✓' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(1, 2) is already written: the scan reads its 1.',
            marks: [{ r: 1, c: 5, tone: 'green', style: 'ring' }],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(2, 0) is 2. Right 2 is equal. Up 3 is taller, written 1: 1 + 1 = 2.',
            values: both(m7),
            marks: [
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [2, 0], to: [1, 0], tone: 'green', label: '1 + 1' }],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(2, 1) is 2. Right 1 is lower, left 2 and up 2 are equal. Best = 1.',
            values: both(m8),
            marks: [
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 4, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(2, 2) is 1. Left 2 gives 1 + 1 = 2, up 6 gives 1 + 1 = 2. Best = 2.',
            values: both(m9),
            marks: [
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 5, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [2, 2], to: [2, 1], tone: 'green', label: '1 + 1' },
              { from: [2, 2], to: [1, 2], tone: 'green', label: '1 + 1' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
            say: { text: 'every roof worked out exactly once', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The longest run is 4 roofs',
      tone: 'pink',
      body: [
        'The biggest notebook number is [[pink|4]], and it appears twice: from the 3 at (0, 0) and from the 2 at (1, 1). Both runs end with **4 → 5 → 6**.',
      ],
      note: 'Answer: 4. The code keeps the first 4 it finds; a tie does not replace it.',
      scene: {
        ...city,
        headline: 'Two runs of 4 roofs',
        cells: both(m9),
        frames: [
          {
            hint: 'From (0, 0): 3 → 4 → 5 → 6. Four roofs.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
              ],
              tone: 'green',
            },
            marks: [{ r: 0, c: 3, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: '4 roofs', tone: 'pink' }],
          },
          {
            hint: 'From (1, 1): 2 → 4 → 5 → 6. Also four roofs.',
            path: {
              cells: [
                [1, 1],
                [0, 1],
                [0, 2],
                [1, 2],
              ],
              tone: 'purple',
            },
            marks: [{ r: 1, c: 4, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: '4 roofs', tone: 'pink' }],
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
        'The helper answers “best run from this roof”. It reads the notebook when it can; otherwise it dives up every uphill arrow, adds 1 to the best answer, and writes it down.',
      ],
      note: 'The stack in the drawing is Go’s own call stack: each waiting roof is a dfs call.',
      scene: {
        kind: 'code',
        code: 'func longestIncreasingPath(matrix [][]int) int {\n\tm, n := len(matrix), len(matrix[0])\n\tmemo := make([][]int, m)\n\tfor i := range memo {\n\t\tmemo[i] = make([]int, n)\n\t}\n\tdirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}\n\tvar dfs func(r, c int) int\n\tdfs = func(r, c int) int {\n\t\tif memo[r][c] > 0 {\n\t\t\treturn memo[r][c]\n\t\t}\n\t\tmx := 1\n\t\tfor _, d := range dirs {\n\t\t\tnr, nc := r+d[0], c+d[1]\n\t\t\tif nr >= 0 && nr < m && nc >= 0 && nc < n && matrix[nr][nc] > matrix[r][c] {\n\t\t\t\tif v := 1 + dfs(nr, nc); v > mx {\n\t\t\t\t\tmx = v\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tmemo[r][c] = mx\n\t\treturn mx\n\t}\n\tres := 0\n\tfor i := 0; i < m; i++ {\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif v := dfs(i, j); v > res {\n\t\t\t\tres = v\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'm, n := len(matrix)',
            note: 'block size',
            tone: 'teal',
            role: 'setup',
            why: 'The jump check needs to know where the block of buildings ends.',
          },
          {
            match: 'memo := make([][]int, m)',
            note: 'the notebook: best run per roof',
            tone: 'yellow',
            role: 'setup',
            why: "Each roof's best run is worked out once, so 4 → 5 → 6 is never re-run for the middle 2.",
          },
          {
            match: 'for i := range memo',
            note: 'one notebook row per street',
            tone: 'yellow',
            role: 'loop',
            why: 'Go builds a 2-D table row by row.',
          },
          {
            match: 'memo[i] = make([]int, n)',
            note: '0 = not worked out yet',
            tone: 'yellow',
            role: 'setup',
            why: 'Every real run is at least 1, so 0 safely means "blank page".',
          },
          {
            match: 'dirs := [4][2]int',
            note: 'right, left, down, up',
            tone: 'blue',
            role: 'setup',
            why: 'This order decides which arrow is dived up first, as in the trace.',
          },
          {
            match: 'dfs = func(r, c int) int',
            note: 'best run starting on roof (r, c)',
            tone: 'orange',
            role: 'recurse',
            why: 'One question per roof; the notebook turns repeat questions into reads.',
          },
          {
            match: 'if memo[r][c] > 0',
            note: 'written already? read it',
            tone: 'green',
            role: 'lookup',
            why: 'Roofs (0, 1) and (0, 2) are answered for free after the first dive.',
          },
          {
            match: 'return memo[r][c]',
            note: 'the saved answer',
            tone: 'green',
            role: 'result',
            why: 'No diving needed for a roof already in the notebook.',
          },
          {
            match: 'mx := 1',
            note: 'this roof alone is a run of 1',
            tone: 'orange',
            role: 'setup',
            why: 'A roof with no taller neighbour, like the 6, is a run of 1.',
          },
          {
            match: 'for _, d := range dirs',
            note: 'look at the 4 neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Every uphill arrow might start the best run.',
          },
          {
            match: 'nr, nc := r+d[0], c+d[1]',
            note: 'the neighbour roof',
            tone: 'blue',
            role: 'move',
            why: 'One step right, left, down or up on the map.',
          },
          {
            match: 'matrix[nr][nc] > matrix[r][c]',
            note: 'follow only an uphill arrow',
            tone: 'red',
            role: 'compare',
            why: 'Strictly taller means arrows never loop back, so every dive ends.',
          },
          {
            match: 'if v := 1 + dfs(nr, nc); v > mx',
            note: "dive: 1 + the next roof's best",
            tone: 'orange',
            role: 'recurse',
            why: 'Roofs waiting for answers pile up on the call stack, then add 1 on the way back.',
          },
          {
            match: 'mx = v',
            note: 'a longer run from here',
            tone: 'orange',
            role: 'update',
            why: 'For (0, 0) the run via the 4 gives 1 + 3 = 4.',
          },
          {
            match: 'memo[r][c] = mx',
            note: 'write it down on the way back',
            tone: 'yellow',
            role: 'store',
            why: 'Saved so later roofs that jump here just read it.',
          },
          {
            match: 'return mx',
            note: 'answer for this roof',
            tone: 'orange',
            role: 'result',
            why: 'Hands the best run back to the roof that asked.',
          },
          {
            match: 'res := 0',
            note: 'longest run so far',
            tone: 'pink',
            role: 'setup',
            why: 'The runner may start on any roof, so we keep the best start.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'start from every roof…',
            tone: 'purple',
            role: 'loop',
            why: 'Row by row, as in the scan.',
          },
          {
            match: 'for j := 0; j < n',
            note: '…in every column',
            tone: 'purple',
            role: 'loop',
            why: 'All nine roofs are asked once.',
          },
          {
            match: 'if v := dfs(i, j); v > res',
            note: '…and keep the longest run',
            tone: 'pink',
            role: 'compare',
            why: '(0, 0) already gives 4; (1, 1) ties it but does not beat it.',
          },
          {
            match: 'res = v',
            note: 'new longest run',
            tone: 'pink',
            role: 'update',
            why: 'Set to 4 on the very first roof.',
          },
          {
            match: 'return res',
            note: 'the longest run: 4 roofs',
            tone: 'pink',
            role: 'result',
            why: '3 → 4 → 5 → 6 (or 2 → 4 → 5 → 6).',
          },
        ],
        cost: {
          time: 'each roof worked out once, 4 arrows each → O(m × n)',
          space: 'the notebook + the dive stack → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
