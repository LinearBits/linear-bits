import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example (the classic first example):
 *   9 9 4
 *   6 6 8
 *   2 1 1   → 4 (the climb 1 → 2 → 6 → 9).
 *
 * Instrumented trace (pythonSolution, dirs right, down, left, up — same as the Go):
 *   scan (0,0)=9: nothing taller → memo 1                        longest 1
 *   scan (0,1)=9: nothing taller → memo 1                        longest 1
 *   scan (0,2)=4: down (1,2)=8 → dive: (1,2) nothing taller → 1;
 *                 via (1,2) 2, via left (0,1) memo 1 → 2; memo 2  longest 2
 *   scan (1,0)=6: up (0,0) memo 1 → 2; memo 2
 *   scan (1,1)=6: right (1,2) memo 1 → 2, up (0,1) memo 1 → 2; memo 2
 *   scan (1,2): memo hit 1
 *   scan (2,0)=2: up (1,0) memo 2 → 3; memo 3                    longest 3
 *   scan (2,1)=1: left (2,0) memo 3 → 4, up (1,1) memo 2 → 3; memo 4   longest 4
 *   scan (2,2)=1: up (1,2) memo 1 → 2; memo 2                    longest 4
 *   final memo [[1,1,2],[2,2,1],[3,4,2]] → 4
 */

const rocks = [
  [9, 9, 4],
  [6, 6, 8],
  [2, 1, 1],
];

const both = (memo: number[][]): SpecCell[][] => rocks.map((row, i) => [...row, ...memo[i]!]);

const m0 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const m1 = [
  [1, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const m2 = [
  [1, 1, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const m3 = [
  [1, 1, 0],
  [0, 0, 1],
  [0, 0, 0],
];
const m4 = [
  [1, 1, 2],
  [0, 0, 1],
  [0, 0, 0],
];
const m5 = [
  [1, 1, 2],
  [2, 0, 1],
  [0, 0, 0],
];
const m6 = [
  [1, 1, 2],
  [2, 2, 1],
  [0, 0, 0],
];
const m7 = [
  [1, 1, 2],
  [2, 2, 1],
  [3, 0, 0],
];
const m8 = [
  [1, 1, 2],
  [2, 2, 1],
  [3, 4, 0],
];
const m9 = [
  [1, 1, 2],
  [2, 2, 1],
  [3, 4, 2],
];

const field: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2'],
  gaps: { cols: [2] },
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-increasing-path',
  title: 'How Longest Increasing Path works',
  kicker: 'A mountain goat, nine rocks, and a notebook that saves its legs',
  steps: [
    {
      id: 'story',
      label: 'The goat',
      title: 'How long can the goat climb?',
      tone: 'teal',
      body: [
        'A mountain goat stands in a 3 × 3 field of rocks. Each rock has a height. The goat hops **up, down, left or right**, and only onto a rock that is [[green|strictly taller]].',
        'Count the rocks it stands on, the first one included. Starting anywhere, what is the **longest climb**?',
      ],
      note: 'No diagonal hops, and an equally tall rock does not count as taller.',
      scene: {
        kind: 'story',
        headline: 'Every hop must go higher',
        props: [
          { icon: 'mountain', label: 'Rock field', sub: '3 × 3 heights', tone: 'teal' },
          { icon: 'stairs', label: 'Hop up only', sub: 'onto a taller rock', tone: 'green' },
          { icon: 'flag', label: 'Longest climb', sub: 'how many rocks?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Rocks: 9 9 4 / 6 6 8 / 2 1 1',
      },
    },
    {
      id: 'from-scratch',
      label: 'Climb from scratch?',
      title: 'Try every climb from every rock?',
      tone: 'pink',
      body: [
        'The obvious plan: from each of the 9 rocks, try every uphill route and keep the longest. But routes overlap: the climb from the 2 runs through the 6 and the 9, and so does the climb from the 1 next to it.',
        'Better: work out each rock’s best climb **once**, write it in a [[yellow|notebook]], and just read it the next time a route reaches that rock.',
      ],
      note: 'This is called memoisation: a little notebook that stops you doing the same work twice.',
      scene: {
        kind: 'cards',
        headline: 'Same rocks, climbed again and again',
        cards: [
          {
            title: 'From scratch',
            lines: ['every start, every route', 'the same rocks re-climbed', 'grows very fast'],
            value: 'slow ✗',
            tone: 'red',
            icon: 'mountain',
          },
          {
            title: 'Notebook',
            lines: ['each rock’s best climb', 'worked out just once', 'later: read it back'],
            value: '9 rocks ✓',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'One rock’s best',
      title: 'Best climb from one rock',
      tone: 'orange',
      body: [
        'Stand on a rock. Look at the up-to-four neighbours that are **taller**. The best climb from here is [[orange|1 (this rock) + the best climb of the best taller neighbour]].',
        'No taller neighbour? Then the climb is just this rock: 1.',
      ],
      note: 'best(rock) = 1 + max(best of each taller neighbour)',
      scene: {
        kind: 'grid',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2'],
        headline: 'From the 1 at (2, 1)',
        cells: rocks,
        frames: [
          {
            hint: 'Left 2 has best 3, up 6 has best 2. Right is 1 — equal, so not allowed.',
            marks: [
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
            ],
            arrows: [
              { from: [2, 1], to: [2, 0], tone: 'green', label: 'best 3' },
              { from: [2, 1], to: [1, 1], tone: 'blue', label: 'best 2' },
            ],
            say: { text: '1 + max(3, 2) = 4', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'top-rows',
      label: 'Top two rows',
      title: 'Scan and fill the notebook',
      tone: 'green',
      body: [
        'Left: the rocks. Right: the [[yellow|notebook]], the best climb from each rock. The scan visits rocks row by row and tries neighbours in the order **right, down, left, up**.',
        'If a taller neighbour is not written yet, we work it out first (a dive), then come back.',
      ],
      note: 'A 0 in the notebook means “not worked out yet”.',
      scene: {
        ...field,
        headline: 'Rocks | best climb from each rock',
        cells: both(m0),
        frames: [
          {
            hint: 'The notebook starts all 0. The scan starts at (0, 0).',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'longest', value: '0', tone: 'pink' }],
          },
          {
            hint: '(0, 0) is 9. Right is 9 (equal), down is 6. Nothing taller: best = 1.',
            values: both(m1),
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 3, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: '(0, 1) is 9. Right 4, down 6, left 9: none taller. Best = 1.',
            values: both(m2),
            marks: [
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 0, c: 4, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: '(0, 2) is 4. Right is off the map. Down is 8, taller and not written: dive!',
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'blue', label: 'dive' }],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: '(1, 2) is 8. Right off, down 1, left 6, up 4: nothing taller. Best = 1.',
            values: both(m3),
            marks: [
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
              { r: 1, c: 5, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Back on (0, 2): via the 8, 1 + 1 = 2. Left 9 is taller too: 1 + 1 = 2. Best = 2.',
            values: both(m4),
            marks: [
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 0, c: 5, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'green', label: '1 + 1' },
              { from: [0, 2], to: [0, 1], tone: 'green', label: '1 + 1' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: '(1, 0) is 6. Only up (9) is taller, and its best is written: 1 + 1 = 2.',
            values: both(m5),
            marks: [
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 1, c: 3, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [1, 0], to: [0, 0], tone: 'green', label: '1 + 1' }],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: '(1, 1) is 6. Right 8 and up 9 are taller, both written 1: best 1 + 1 = 2.',
            values: both(m6),
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'green', label: '1 + 1' },
              { from: [1, 1], to: [0, 1], tone: 'green', label: '1 + 1' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: '(1, 2) was already written during the dive. The scan just reads its 1.',
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 5, tone: 'yellow', style: 'ring' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
            say: { text: 'already in the notebook: no work at all', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'bottom-row',
      label: 'Bottom row',
      title: 'The low rocks reuse everything',
      tone: 'purple',
      body: [
        'Every rock above is written now. So the low rocks of the bottom row never dive: each taller neighbour’s best is simply **read** from the notebook.',
      ],
      note: 'This is where the notebook pays off: the long climbs start at the bottom.',
      scene: {
        ...field,
        headline: 'Rocks | best climb from each rock',
        cells: both(m6),
        frames: [
          {
            hint: 'Bottom row next. Every rock above already has its best written down.',
            marks: [{ r: 2, c: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: '(2, 0) is 2. Right 1 is lower. Up 6 is taller, written 2: 1 + 2 = 3.',
            values: both(m7),
            marks: [
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [2, 0], to: [1, 0], tone: 'green', label: '1 + 2' }],
            board: [{ label: 'longest', value: '3', tone: 'pink' }],
          },
          {
            hint: '(2, 1) is 1. Right 1 is equal: no. Left 2 gives 1 + 3 = 4, up 6 gives 1 + 2 = 3.',
            values: both(m8),
            marks: [
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
              { r: 2, c: 4, tone: 'yellow', style: 'fill' },
            ],
            arrows: [
              { from: [2, 1], to: [2, 0], tone: 'green', label: '1 + 3 ✓' },
              { from: [2, 1], to: [1, 1], tone: 'blue', label: '1 + 2' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: '(2, 2) is 1. Left 1 is equal. Up 8 is taller, written 1: 1 + 1 = 2.',
            values: both(m9),
            marks: [
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 5, tone: 'yellow', style: 'fill' },
            ],
            arrows: [{ from: [2, 2], to: [1, 2], tone: 'green', label: '1 + 1' }],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
            say: { text: 'every rock written once: the scan is done', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the longest climb',
      tone: 'pink',
      body: [
        'The biggest number in the notebook is [[pink|4]], at the 1 in (2, 1). Follow the best neighbour each time: [[green|1 → 2 → 6 → 9]].',
      ],
      note: 'Answer: 4. Each notebook number is the climb that starts on that rock.',
      scene: {
        ...field,
        headline: 'The 4 in the notebook is the answer',
        cells: both(m9),
        frames: [
          {
            hint: 'Start on the 1 at (2, 1): 1 → 2 → 6 → 9. Four rocks.',
            path: {
              cells: [
                [2, 1],
                [2, 0],
                [1, 0],
                [0, 0],
              ],
              tone: 'green',
            },
            marks: [
              { r: 2, c: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '4 rocks', tone: 'pink' }],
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
        'One helper answers “best climb from this rock”. It reads the notebook if it can, otherwise asks its taller neighbours and writes the answer down. The two loops at the bottom ask it about every rock.',
      ],
      note: 'Climbs only go up, so a dive can never loop back to where it started.',
      scene: {
        kind: 'code',
        code: 'func longestIncreasingPath(mat [][]int) int {\n\tm, n := len(mat), len(mat[0])\n\tmemo := make([][]int, m)\n\tfor i := range memo {\n\t\tmemo[i] = make([]int, n)\n\t}\n\tdirs := [4][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tvar dfs func(int, int) int\n\tdfs = func(i, j int) int {\n\t\tif memo[i][j] != 0 {\n\t\t\treturn memo[i][j]\n\t\t}\n\t\tbest := 1\n\t\tfor _, d := range dirs {\n\t\t\tni, nj := i+d[0], j+d[1]\n\t\t\tif ni >= 0 && nj >= 0 && ni < m && nj < n && mat[ni][nj] > mat[i][j] {\n\t\t\t\tif v := dfs(ni, nj) + 1; v > best {\n\t\t\t\t\tbest = v\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tmemo[i][j] = best\n\t\treturn best\n\t}\n\tans := 0\n\tfor i := 0; i < m; i++ {\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif v := dfs(i, j); v > ans {\n\t\t\t\tans = v\n\t\t\t}\n\t\t}\n\t}\n\treturn ans\n}\n',
        notes: [
          {
            match: 'm, n := len(mat)',
            note: 'field size',
            tone: 'teal',
            role: 'setup',
            why: "The neighbour check needs the field's edges.",
          },
          {
            match: 'memo := make([][]int, m)',
            note: 'the notebook: best climb per rock',
            tone: 'yellow',
            role: 'setup',
            why: "Each rock's best climb is worked out once and then only read.",
          },
          {
            match: 'for i := range memo',
            note: 'one notebook row per field row',
            tone: 'yellow',
            role: 'loop',
            why: 'Go builds a 2-D table one row at a time.',
          },
          {
            match: 'memo[i] = make([]int, n)',
            note: '0 means "not worked out yet"',
            tone: 'yellow',
            role: 'setup',
            why: 'A real climb is at least 1, so 0 is a safe "blank page" marker.',
          },
          {
            match: 'dirs := [4][2]int',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'This order decides which neighbour is dived into first, as in the trace.',
          },
          {
            match: 'dfs = func(i, j int) int',
            note: 'best climb from rock (i, j)',
            tone: 'orange',
            role: 'recurse',
            why: 'The helper answers one question per rock; the notebook makes repeats free.',
          },
          {
            match: 'if memo[i][j] != 0',
            note: 'already written? just read it',
            tone: 'green',
            role: 'lookup',
            why: "This is what saves the goat's legs — when the bottom row is scanned, every taller neighbour is already written.",
          },
          {
            match: 'return memo[i][j]',
            note: 'the saved answer',
            tone: 'green',
            role: 'result',
            why: 'A written rock answers instantly, like (1, 2) when it is scanned.',
          },
          {
            match: 'best := 1',
            note: 'the rock itself counts as 1',
            tone: 'orange',
            role: 'setup',
            why: 'A rock with no taller neighbour, like a 9, is a climb of 1.',
          },
          {
            match: 'for _, d := range dirs',
            note: 'look at the four neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Any of them could be the start of the best uphill route.',
          },
          {
            match: 'ni, nj := i+d[0], j+d[1]',
            note: "the neighbour's spot",
            tone: 'blue',
            role: 'move',
            why: 'One step right, down, left or up.',
          },
          {
            match: 'mat[ni][nj] > mat[i][j]',
            note: 'only a strictly taller neighbour',
            tone: 'red',
            role: 'compare',
            why: 'Strictly taller means no going round in circles, so the dive always ends.',
          },
          {
            match: 'if v := dfs(ni, nj) + 1; v > best',
            note: "1 + that neighbour's best (may dive)",
            tone: 'blue',
            role: 'recurse',
            why: 'The climb from here is this rock plus the best climb from the taller neighbour.',
          },
          {
            match: 'best = v',
            note: 'a longer climb from here',
            tone: 'orange',
            role: 'update',
            why: 'For the 1 at (2, 1), going left to the 2 gives 4.',
          },
          {
            match: 'memo[i][j] = best',
            note: 'write it in the notebook',
            tone: 'yellow',
            role: 'store',
            why: 'Written once so every later route through this rock just reads it.',
          },
          {
            match: 'return best',
            note: 'answer for this rock',
            tone: 'orange',
            role: 'result',
            why: 'Hands the best climb back to whoever asked.',
          },
          {
            match: 'ans := 0',
            note: 'longest climb so far',
            tone: 'pink',
            role: 'setup',
            why: 'The goat may start anywhere, so we keep the best start.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'try every rock as a start…',
            tone: 'purple',
            role: 'loop',
            why: 'Row by row, as in the scan.',
          },
          {
            match: 'for j := 0; j < n',
            note: '…in every column',
            tone: 'purple',
            role: 'loop',
            why: 'All nine rocks are asked once.',
          },
          {
            match: 'if v := dfs(i, j); v > ans',
            note: '…and keep the longest climb',
            tone: 'pink',
            role: 'compare',
            why: 'The 1 at (2, 1) gives 4, the biggest in the notebook.',
          },
          {
            match: 'ans = v',
            note: 'new longest climb',
            tone: 'pink',
            role: 'update',
            why: 'Grows 1 → 2 → 3 → 4 during the scan.',
          },
          {
            match: 'return ans',
            note: 'the longest climb: 4',
            tone: 'pink',
            role: 'result',
            why: '1 → 2 → 6 → 9 is the longest uphill route.',
          },
        ],
        cost: {
          time: 'each rock worked out once, 4 looks each → O(m × n)',
          space: 'the notebook + the dive stack → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
