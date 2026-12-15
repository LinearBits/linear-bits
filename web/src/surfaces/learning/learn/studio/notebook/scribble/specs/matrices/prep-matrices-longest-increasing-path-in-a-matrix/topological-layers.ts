import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same block as the main explainer):
 *   3 4 5
 *   3 2 6
 *   2 2 1   → 4 (3 → 4 → 5 → 6, and also 2 → 4 → 5 → 6).
 *
 * Instrumented trace (the Go; directions down, up, right, left):
 *   arrows out (outdegree) [[1,1,1],[0,3,0],[1,0,2]] → queue [1,0 1,2 2,1]
 *   layer 1: pop (1,0)=3: (2,0) 1→0 join, (1,1) 3→2
 *            pop (1,2)=6: (2,2) 2→1, (0,2) 1→0 join, (1,1) 2→1
 *            pop (2,1)=2: (2,2) 1→0 join          queue [2,0 0,2 2,2]
 *   layer 2: pop (2,0)=2: nothing shorter
 *            pop (0,2)=5: (0,1) 1→0 join
 *            pop (2,2)=1: nothing shorter          queue [0,1]
 *   layer 3: pop (0,1)=4: (1,1) 1→0 join, (0,0) 1→0 join   queue [1,1 0,0]
 *   layer 4: pop (1,1)=2, pop (0,0)=3: nothing shorter    queue empty → 4
 * Layer each roof left in: [[4,3,2],[1,4,1],[2,1,2]] (drawn only; the code
 * just counts layers) — the same numbers as the main way's memo.
 */

const roofs = [
  [3, 4, 5],
  [3, 2, 6],
  [2, 2, 1],
];

const both = (right: number[][]): SpecCell[][] => roofs.map((row, i) => [...row, ...right[i]!]);

const c0 = [
  [1, 1, 1],
  [0, 3, 0],
  [1, 0, 2],
];
const c1 = [
  [1, 1, 1],
  [0, 2, 0],
  [0, 0, 2],
];
const c2 = [
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const c3 = [
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 0],
];
const c4 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 0],
];
const c5 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const layerOf = [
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

type Cell = [number, number];

const queue = (...cells: Cell[]) => ({
  label: 'queue',
  items: cells.map(([r, c]) => `${r},${c}`),
});

const gone = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'green' as const, style: 'done' as const }));

const waiting = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'blue' as const, style: 'ring' as const }));

const now = ([r, c]: Cell) => ({ r, c, tone: 'orange' as const, style: 'ring' as const });

const dropped = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c: c + 3, tone: 'yellow' as const, style: 'fill' as const }));

/** An uphill arrow from a lower roof into the roof being removed: it vanishes. */
const lost = (from: Cell, to: Cell) => ({ from, to, tone: 'red' as const, label: '−1' });

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-increasing-path-in-a-matrix',
  solution: {
    approachId: 'topological-layers',
    label: 'Topological layers',
    file: 'variants/topological-layers.go',
  },
  title: 'Longest Increasing Path, layer by layer',
  kicker: 'A rooftop runner, uphill arrows, and a city block taken apart in layers',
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
        footer: 'This time: start where every run ends, and work back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive up the arrows, or peel the block?',
      tone: 'pink',
      body: [
        'The main way dives up the arrows from every roof and keeps a notebook of best runs, filled on the way back.',
        'This way never dives. It first removes the roofs where runs **end** — no taller neighbour — then the roofs that only led there, and so on, [[purple|layer by layer]] with a queue. Same speed and memory, no recursion.',
      ],
      note: 'An arrow means “may jump up to”: it always points at a taller roof.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to measure the longest run',
        cards: [
          {
            title: 'Notebook dives',
            lines: ['dive up the arrows', 'note each roof’s best run', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Peel in layers',
            lines: [
              'count arrows out of each roof',
              'peel roofs with 0 left',
              'layers = longest run',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Here we follow the peeling.',
      },
    },
    {
      id: 'arrows-out',
      label: 'Arrows out',
      title: 'Count the arrows out of each roof',
      tone: 'orange',
      body: [
        'Draw an arrow from each roof to every taller neighbour. A roof’s count is its number of [[blue|arrows out]]. With **0 arrows out**, every run that reaches the roof must end there.',
        'Remove those roofs first: layer 1. Removing a roof deletes the arrows pointing **into** it, so each shorter neighbour loses one. A roof whose count hits 0 joins the next layer.',
      ],
      note: 'A roof leaves only after every roof it can jump to has left. So the roofs that leave last start the longest runs.',
      scene: {
        ...city,
        headline: 'Roofs | arrows out of each roof',
        cells: both(c0),
        frames: [
          {
            hint: 'Left: the 9 uphill arrows. Right: how many arrows leave each roof.',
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
            marks: [{ r: 1, c: 4, tone: 'orange', style: 'ring' }],
            say: { text: 'the middle 2 has 3 arrows out', tone: 'orange' },
          },
          {
            hint: '(1, 0), (1, 2) and (2, 1) have 0 arrows out: runs end there. They start the queue.',
            marks: [
              ...waiting([1, 0], [1, 2], [2, 1]),
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
              { r: 1, c: 5, tone: 'purple', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
            ],
            strip: queue([1, 0], [1, 2], [2, 1]),
            say: { text: 'run-enders first: layer 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'layer-one',
      label: 'Layer 1',
      title: 'Layer 1: where runs end',
      tone: 'green',
      body: [
        'Take the three run-enders off the queue one by one. For each, every **shorter** neighbour loses its arrow into it.',
        'A neighbour whose count drops to 0 goes to the back of the queue, for the next layer.',
      ],
      note: 'Neighbours are checked in the order down, up, right, left. A crossed-out count is an arrow that vanished.',
      scene: {
        ...city,
        headline: 'Roofs | arrows out of each roof',
        cells: both(c0),
        frames: [
          {
            hint: 'Layer 1 starts: the 3 at (1, 0), the 6 and the 2 at (2, 1) wait in the queue.',
            marks: waiting([1, 0], [1, 2], [2, 1]),
            strip: queue([1, 0], [1, 2], [2, 1]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 3 at (1, 0). The 2 below drops 1 → 0 and joins; the middle 2 drops 3 → 2.',
            values: both(c1),
            marks: [
              ...gone([1, 0]),
              now([1, 0]),
              ...waiting([1, 2], [2, 1], [2, 0]),
              ...dropped([2, 0], [1, 1]),
            ],
            arrows: [lost([2, 0], [1, 0]), lost([1, 1], [1, 0])],
            strip: queue([1, 2], [2, 1], [2, 0]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 6. The 1, the 5 and the middle 2 each lose an arrow; the 5 hits 0 and joins.',
            values: both(c2),
            marks: [
              ...gone([1, 0], [1, 2]),
              now([1, 2]),
              ...waiting([2, 1], [2, 0], [0, 2]),
              ...dropped([2, 2], [0, 2], [1, 1]),
            ],
            arrows: [lost([2, 2], [1, 2]), lost([0, 2], [1, 2]), lost([1, 1], [1, 2])],
            strip: queue([2, 1], [2, 0], [0, 2]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 2 at (2, 1). The 1 beside it loses its last arrow: 1 → 0. It joins.',
            values: both(c3),
            marks: [
              ...gone([1, 0], [1, 2], [2, 1]),
              now([2, 1]),
              ...waiting([2, 0], [0, 2], [2, 2]),
              ...dropped([2, 2]),
            ],
            arrows: [lost([2, 2], [2, 1])],
            strip: queue([2, 0], [0, 2], [2, 2]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
            say: { text: 'layer 1 done: 3 roofs wait for layer 2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'more-layers',
      label: 'Layers 2 to 4',
      title: 'Peel layer after layer',
      tone: 'purple',
      body: [
        'A layer is exactly the roofs in the queue when it begins. Roofs that drop to 0 during a layer wait for the next one.',
        'When the queue is empty, every roof is gone. The number of layers is the answer.',
      ],
      note: 'The 3 at (0, 0) and the middle 2 both need the 4 gone first — so they leave together, last.',
      scene: {
        ...city,
        headline: 'Roofs | arrows out of each roof',
        cells: both(c3),
        frames: [
          {
            hint: 'Layer 2 starts: the 2 at (2, 0), the 5 and the 1 wait in the queue.',
            marks: [...gone([1, 0], [1, 2], [2, 1]), ...waiting([2, 0], [0, 2], [2, 2])],
            strip: queue([2, 0], [0, 2], [2, 2]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 2 at (2, 0). No arrow points into it, so no count changes.',
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0]),
              now([2, 0]),
              ...waiting([0, 2], [2, 2]),
            ],
            strip: queue([0, 2], [2, 2]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 5. The 4 loses its only arrow: 1 → 0. It waits for layer 3.',
            values: both(c4),
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2]),
              now([0, 2]),
              ...waiting([2, 2], [0, 1]),
              ...dropped([0, 1]),
            ],
            arrows: [lost([0, 1], [0, 2])],
            strip: queue([2, 2], [0, 1]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 1 at (2, 2). No arrow points into it. Layer 2 done.',
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2], [2, 2]),
              now([2, 2]),
              ...waiting([0, 1]),
            ],
            strip: queue([0, 1]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Layer 3: remove the 4. The middle 2 and the 3 at (0, 0) both drop 1 → 0 and join.',
            values: both(c5),
            marks: [
              ...gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2], [2, 2], [0, 1]),
              now([0, 1]),
              ...waiting([1, 1], [0, 0]),
              ...dropped([1, 1], [0, 0]),
            ],
            arrows: [lost([1, 1], [0, 1]), lost([0, 0], [0, 1])],
            strip: queue([1, 1], [0, 0]),
            board: [{ label: 'layer', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Layer 4: remove the middle 2, then the 3 at (0, 0). No arrows into them. Queue empty.',
            marks: gone([1, 0], [1, 2], [2, 1], [2, 0], [0, 2], [2, 2], [0, 1], [1, 1], [0, 0]),
            strip: queue(),
            board: [{ label: 'layer', value: '4', tone: 'pink' }],
            say: { text: 'queue empty after 4 layers → answer 4', tone: 'purple' },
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
        'Four layers, so the longest run is [[pink|4]] roofs. The two roofs that left in layer 4 start the two runs of 4, and both end with **4 → 5 → 6**.',
      ],
      note: 'The code only counts layers. The right panel (when each roof left) is drawn for us — it matches the main way’s notebook.',
      scene: {
        ...city,
        headline: 'Roofs | the layer each roof left in',
        cells: both(layerOf),
        frames: [
          {
            hint: 'From (0, 0), layer 4: 3 → 4 → 5 → 6. One roof from each layer.',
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
            hint: 'From (1, 1), also layer 4: 2 → 4 → 5 → 6. Also four roofs.',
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
        'outdegree holds each roof’s arrows out. The first loops count them and queue the run-enders. The second loop peels one layer per round: exactly layerSize roofs come off the front, and each shorter neighbour loses its arrow.',
      ],
      note: 'Arrows only point uphill, so there are no circles: every roof is queued exactly once.',
      scene: {
        kind: 'code',
        code: 'func longestIncreasingPath(matrix [][]int) int {\n\tif len(matrix) == 0 || len(matrix[0]) == 0 {\n\t\treturn 0\n\t}\n\trows, columns := len(matrix), len(matrix[0])\n\tdirections := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}\n\toutdegree := make([][]int, rows)\n\tfor row := range outdegree {\n\t\toutdegree[row] = make([]int, columns)\n\t}\n\tqueue := make([][2]int, 0, rows*columns)\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tfor _, direction := range directions {\n\t\t\t\tnextRow, nextColumn := row+direction[0], column+direction[1]\n\t\t\t\tif nextRow >= 0 && nextRow < rows && nextColumn >= 0 && nextColumn < columns && matrix[nextRow][nextColumn] > matrix[row][column] {\n\t\t\t\t\toutdegree[row][column]++\n\t\t\t\t}\n\t\t\t}\n\t\t\tif outdegree[row][column] == 0 {\n\t\t\t\tqueue = append(queue, [2]int{row, column})\n\t\t\t}\n\t\t}\n\t}\n\tlayers := 0\n\tfor len(queue) > 0 {\n\t\tlayerSize := len(queue)\n\t\tlayers++\n\t\tfor index := 0; index < layerSize; index++ {\n\t\t\tcurrent := queue[0]\n\t\t\tqueue = queue[1:]\n\t\t\tfor _, direction := range directions {\n\t\t\t\tnextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]\n\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || matrix[nextRow][nextColumn] >= matrix[current[0]][current[1]] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\toutdegree[nextRow][nextColumn]--\n\t\t\t\tif outdegree[nextRow][nextColumn] == 0 {\n\t\t\t\t\tqueue = append(queue, [2]int{nextRow, nextColumn})\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn layers\n}\n',
        notes: [
          {
            match: 'if len(matrix) == 0',
            note: 'no roofs: a run of 0',
            tone: 'red',
            role: 'guard',
            why: 'An empty block has no row 0 to measure, so answer 0 before reading matrix[0].',
          },
          {
            match: 'return 0',
            note: 'nothing to run on',
            tone: 'red',
            role: 'result',
            why: 'The empty case is settled before any arrows are counted.',
          },
          {
            match: 'rows, columns :=',
            note: 'block size: 3 × 3',
            tone: 'blue',
            role: 'setup',
            why: 'Every neighbour test checks these edges, so the block is measured once.',
          },
          {
            match: 'directions := ',
            note: 'down, up, right, left',
            tone: 'blue',
            role: 'setup',
            why: 'A roof has up to four neighbours, and any of them can be the next step of a run.',
          },
          {
            match: 'outdegree := make',
            note: 'arrows out of each roof',
            tone: 'green',
            role: 'setup',
            why: 'Counting uphill arrows lets us peel roofs from the top down without any recursion.',
          },
          {
            match: 'for row := range outdegree',
            note: 'one counter row per roof row',
            tone: 'green',
            role: 'loop',
            why: 'Go needs each row of the grid made before it can be counted into.',
          },
          {
            match: 'outdegree[row] = make',
            note: 'all counters start at 0',
            tone: 'green',
            role: 'setup',
            why: 'No arrows are counted yet; the next loops fill them in.',
          },
          {
            match: 'queue := make',
            note: 'roofs waiting to be removed',
            tone: 'orange',
            role: 'setup',
            why: 'The queue holds the current layer: roofs with no taller neighbour left.',
          },
          {
            match: 'for row := 0',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'The arrow count needs a look at every roof once before peeling can start.',
          },
          {
            match: 'for column := 0',
            note: '…every roof in it',
            tone: 'blue',
            role: 'loop',
            why: 'All 9 roofs get their uphill arrows counted.',
          },
          {
            match: 'for _, direction := range directions',
            note: 'look at its four neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Each taller neighbour is one arrow out of this roof.',
          },
          {
            match: 'nextRow, nextColumn := row',
            note: 'the neighbour that way',
            tone: 'blue',
            role: 'move',
            why: 'Adding the step gives the neighbour to compare with.',
          },
          {
            match: 'matrix[nextRow][nextColumn] > matrix[row][column]',
            note: 'a taller neighbour: one arrow out',
            tone: 'green',
            role: 'compare',
            why: 'A run can climb from here to there, so this roof is not yet a top.',
          },
          {
            match: 'outdegree[row][column]++',
            note: 'count the arrow',
            tone: 'green',
            role: 'update',
            why: 'The centre roof 2 counts three taller neighbours, so it gets 3.',
          },
          {
            match: 'if outdegree[row][column] == 0',
            note: 'no arrows out: layer 1',
            tone: 'purple',
            role: 'branch',
            why: 'A roof with nothing taller beside it is the top of every run through it, so it is peeled first.',
          },
          {
            match: 'queue = append(queue, [2]int{row',
            note: 'queue it: (1,0), (1,2), (2,1)',
            tone: 'orange',
            role: 'push',
            why: 'These tops make up the first layer of the block.',
          },
          {
            match: 'layers := 0',
            note: 'layers peeled so far',
            tone: 'pink',
            role: 'setup',
            why: 'The number of layers we can peel is the length of the longest uphill run.',
          },
          {
            match: 'for len(queue) > 0',
            note: 'while roofs are left to peel',
            tone: 'orange',
            role: 'loop',
            why: 'Each turn of this loop removes one whole layer.',
          },
          {
            match: 'layerSize := len(queue)',
            note: 'this layer = what is queued now',
            tone: 'orange',
            role: 'setup',
            why: 'Freezing the size keeps roofs that join during this layer for the next one.',
          },
          {
            match: 'layers++',
            note: 'one more layer',
            tone: 'pink',
            role: 'update',
            why: 'Each layer adds one roof to the longest run, ending at 4 here.',
          },
          {
            match: 'for index := 0; index < layerSize',
            note: 'remove each roof of this layer',
            tone: 'orange',
            role: 'loop',
            why: 'Only the roofs that were queued when the layer began are peeled now.',
          },
          {
            match: 'current := queue[0]',
            note: 'take the front roof away',
            tone: 'orange',
            role: 'pop',
            why: 'The front of the queue is the oldest roof of the layer.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'drop it from the queue',
            tone: 'orange',
            role: 'pop',
            why: 'Slicing off the front leaves the rest of the layer in line.',
          },
          {
            match: 'for _, direction := range directions',
            note: 'look at its four neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Shorter neighbours had an arrow into this roof, and that arrow is now gone.',
          },
          {
            match: 'nextRow, nextColumn := current',
            note: 'the neighbour that way',
            tone: 'blue',
            role: 'move',
            why: 'Adding the step gives the neighbour that may lose an arrow.',
          },
          {
            match: 'if nextRow < 0',
            note: 'off the block or not shorter: skip',
            tone: 'red',
            role: 'guard',
            why: 'Only shorter roofs pointed uphill into the removed roof, so only they lose an arrow.',
          },
          {
            match: 'continue',
            note: 'try the next side',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to change on this side.',
          },
          {
            match: 'outdegree[nextRow][nextColumn]--',
            note: 'a shorter roof loses its arrow',
            tone: 'blue',
            role: 'update',
            why: 'Its taller neighbour was just peeled, so it has one less way to climb.',
          },
          {
            match: 'if outdegree[nextRow][nextColumn] == 0',
            note: 'no arrows left: next layer',
            tone: 'purple',
            role: 'branch',
            why: 'With every taller neighbour gone it becomes a top, so it belongs to the next layer.',
          },
          {
            match: 'queue = append(queue, [2]int{nextRow',
            note: 'queue it for the next layer',
            tone: 'orange',
            role: 'push',
            why: 'It joins behind this layer, so layerSize keeps it for the next round.',
          },
          {
            match: 'return layers',
            note: 'layers = longest run',
            tone: 'pink',
            role: 'result',
            why: 'Every run climbs one layer per step, so 4 layers means a longest run of 4, like 3 → 4 → 5 → 6.',
          },
        ],
        cost: {
          time: 'each roof counted, queued and removed once → O(R × C)',
          space: 'arrow counts + the queue → O(R × C)',
        },
      },
    },
  ],
};

export default spec;
