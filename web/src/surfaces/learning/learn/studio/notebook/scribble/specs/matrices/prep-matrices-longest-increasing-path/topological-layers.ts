import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same field as the main explainer):
 *   9 9 4
 *   6 6 8
 *   2 1 1   → 4 (the climb 1 → 2 → 6 → 9).
 *
 * Instrumented trace (the Go; dirs right, down, left, up):
 *   ways up (outdegree) [[0,0,2],[1,2,0],[1,2,1]] → queue [0,0 0,1 1,2]
 *   layer 1: pop (0,0)=9: (1,0) 1→0 join
 *            pop (0,1)=9: (0,2) 2→1, (1,1) 2→1
 *            pop (1,2)=8: (2,2) 1→0 join, (1,1) 1→0 join, (0,2) 1→0 join
 *            queue [1,0 2,2 1,1 0,2]
 *   layer 2: pop (1,0)=6: (2,0) 1→0 join
 *            pop (2,2)=1: nothing shorter
 *            pop (1,1)=6: (2,1) 2→1
 *            pop (0,2)=4: nothing shorter        queue [2,0]
 *   layer 3: pop (2,0)=2: (2,1) 1→0 join          queue [2,1]
 *   layer 4: pop (2,1)=1: nothing shorter         queue empty → 4
 * Layer each rock left in: [[1,1,2],[2,2,1],[3,4,2]] (drawn only; the code
 * just counts layers) — the same numbers as the main way's memo.
 */

const rocks = [
  [9, 9, 4],
  [6, 6, 8],
  [2, 1, 1],
];

const both = (right: number[][]): SpecCell[][] => rocks.map((row, i) => [...row, ...right[i]!]);

const c0 = [
  [0, 0, 2],
  [1, 2, 0],
  [1, 2, 1],
];
const c1 = [
  [0, 0, 2],
  [0, 2, 0],
  [1, 2, 1],
];
const c2 = [
  [0, 0, 1],
  [0, 1, 0],
  [1, 2, 1],
];
const c3 = [
  [0, 0, 0],
  [0, 0, 0],
  [1, 2, 0],
];
const c4 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 2, 0],
];
const c5 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 1, 0],
];
const c6 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
const layerOf = [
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

type Cell = [number, number];

const queue = (...cells: Cell[]) => ({
  label: 'queue',
  items: cells.map(([r, c]) => `${r},${c}`),
});

/** Rocks already removed from the field. */
const gone = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'green' as const, style: 'done' as const }));

/** Rocks waiting in the queue. */
const waiting = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'blue' as const, style: 'ring' as const }));

/** The rock being removed right now. */
const now = ([r, c]: Cell) => ({ r, c, tone: 'orange' as const, style: 'ring' as const });

/** A count that just dropped (right panel). */
const dropped = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c: c + 3, tone: 'yellow' as const, style: 'fill' as const }));

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-longest-increasing-path',
  solution: {
    approachId: 'topological-layers',
    label: 'Topological layers',
    file: 'variants/topological-layers.go',
  },
  title: 'Longest Increasing Path by peeling peaks',
  kicker: 'A mountain goat, nine rocks, and a field peeled away from the top down',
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
        footer: 'This time: start at the peaks and peel the field away.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive from every rock, or peel the peaks?',
      tone: 'pink',
      body: [
        'The main way dives uphill from every rock and writes each rock’s best climb in a notebook.',
        'This way never dives. It starts at the [[purple|peaks]] — rocks with nothing taller next to them — and removes the field **layer by layer**, using a queue. Same speed, same memory, and no recursion that can run deep.',
      ],
      note: 'Both look at each rock and its four neighbours a fixed number of times.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to measure the longest climb',
        cards: [
          {
            title: 'Notebook dives',
            lines: ['dive up from each rock', 'note each rock’s best', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Peel the peaks',
            lines: [
              'count ways up for each rock',
              'remove peaks, layer by layer',
              'layers = longest climb',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'mountain',
            wins: true,
          },
        ],
        footer: 'Here we follow the peeling.',
      },
    },
    {
      id: 'ways-up',
      label: 'Ways up',
      title: 'Count each rock’s ways up',
      tone: 'orange',
      body: [
        'For every rock, count its [[green|ways up]]: neighbours that are strictly taller. A rock with **0 ways up** is a peak — any climb that reaches it ends there.',
        'Remove all peaks at once: layer 1. Each removed rock takes one way up away from every **shorter** neighbour. A rock whose count hits 0 is a peak of what is left, and joins the next layer.',
      ],
      note: 'A rock leaves only after every taller neighbour has left. So the last rock to go starts the longest climb — one rock per layer.',
      scene: {
        ...field,
        headline: 'Rocks | ways up from each rock',
        cells: both(c0),
        frames: [
          {
            hint: '(1, 1) is a 6. Right 8 and up 9 are taller: 2 ways up.',
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 4, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [1, 1], to: [1, 2], tone: 'green', label: 'way 1' },
              { from: [1, 1], to: [0, 1], tone: 'green', label: 'way 2' },
            ],
          },
          {
            hint: 'The 9s and the 8 have 0 ways up: they are the peaks. They start in the queue.',
            marks: [
              ...waiting([0, 0], [0, 1], [1, 2]),
              { r: 0, c: 3, c2: 4, tone: 'purple', style: 'fill' },
              { r: 1, c: 5, tone: 'purple', style: 'fill' },
            ],
            strip: queue([0, 0], [0, 1], [1, 2]),
            say: { text: 'peaks first: layer 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'layer-one',
      label: 'Layer 1',
      title: 'Layer 1: remove the peaks',
      tone: 'green',
      body: [
        'Take the peaks out of the queue one by one. Each one looks at its **shorter** neighbours and takes one way up away from each.',
        'A neighbour whose count drops to 0 goes to the back of the queue — it will be removed in the next layer.',
      ],
      note: 'A crossed-out count is a way up that just disappeared.',
      scene: {
        ...field,
        headline: 'Rocks | ways up from each rock',
        cells: both(c0),
        frames: [
          {
            hint: 'Layer 1 starts: the two 9s and the 8 wait in the queue.',
            marks: waiting([0, 0], [0, 1], [1, 2]),
            strip: queue([0, 0], [0, 1], [1, 2]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 9 at (0, 0). The 6 below loses its only way up: 1 → 0. It joins the queue.',
            values: both(c1),
            marks: [
              ...gone([0, 0]),
              now([0, 0]),
              ...waiting([0, 1], [1, 2], [1, 0]),
              ...dropped([1, 0]),
            ],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'purple', label: '−1' }],
            strip: queue([0, 1], [1, 2], [1, 0]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 9 at (0, 1). The 4 and the middle 6 each lose a way up: 2 → 1.',
            values: both(c2),
            marks: [
              ...gone([0, 0], [0, 1]),
              now([0, 1]),
              ...waiting([1, 2], [1, 0]),
              ...dropped([0, 2], [1, 1]),
            ],
            arrows: [
              { from: [0, 1], to: [0, 2], tone: 'purple', label: '−1' },
              { from: [0, 1], to: [1, 1], tone: 'purple', label: '−1' },
            ],
            strip: queue([1, 2], [1, 0]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Remove the 8. The 1 below, the middle 6 and the 4 all drop to 0: they join the queue.',
            values: both(c3),
            marks: [
              ...gone([0, 0], [0, 1], [1, 2]),
              now([1, 2]),
              ...waiting([1, 0], [2, 2], [1, 1], [0, 2]),
              ...dropped([2, 2], [1, 1], [0, 2]),
            ],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'purple', label: '−1' },
              { from: [1, 2], to: [1, 1], tone: 'purple', label: '−1' },
              { from: [1, 2], to: [0, 2], tone: 'purple', label: '−1' },
            ],
            strip: queue([1, 0], [2, 2], [1, 1], [0, 2]),
            board: [{ label: 'layer', value: '1', tone: 'pink' }],
            say: { text: 'layer 1 done: 4 rocks wait for layer 2', tone: 'green' },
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
        'A layer is exactly the rocks in the queue when it begins. Rocks that drop to 0 during a layer wait for the next one.',
        'When the queue is empty, every rock is gone. The number of layers is the answer.',
      ],
      note: 'The 1 at (2, 1) keeps a way up via the 2 until layer 3 — so it leaves last.',
      scene: {
        ...field,
        headline: 'Rocks | ways up from each rock',
        cells: both(c3),
        frames: [
          {
            hint: 'Layer 2 starts with four rocks: the 6 at (1, 0), the 1 at (2, 2), the middle 6 and the 4.',
            marks: [...gone([0, 0], [0, 1], [1, 2]), ...waiting([1, 0], [2, 2], [1, 1], [0, 2])],
            strip: queue([1, 0], [2, 2], [1, 1], [0, 2]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 6 at (1, 0). The 2 below it drops 1 → 0 and joins the queue.',
            values: both(c4),
            marks: [
              ...gone([0, 0], [0, 1], [1, 2], [1, 0]),
              now([1, 0]),
              ...waiting([2, 2], [1, 1], [0, 2], [2, 0]),
              ...dropped([2, 0]),
            ],
            arrows: [{ from: [1, 0], to: [2, 0], tone: 'purple', label: '−1' }],
            strip: queue([2, 2], [1, 1], [0, 2], [2, 0]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 1 at (2, 2). Nothing next to it is shorter, so no count changes.',
            marks: [
              ...gone([0, 0], [0, 1], [1, 2], [1, 0], [2, 2]),
              now([2, 2]),
              ...waiting([1, 1], [0, 2], [2, 0]),
            ],
            strip: queue([1, 1], [0, 2], [2, 0]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the middle 6. The 1 at (2, 1) drops 2 → 1: it still has a way up, the 2.',
            values: both(c5),
            marks: [
              ...gone([0, 0], [0, 1], [1, 2], [1, 0], [2, 2], [1, 1]),
              now([1, 1]),
              ...waiting([0, 2], [2, 0]),
              ...dropped([2, 1]),
            ],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'purple', label: '−1' }],
            strip: queue([0, 2], [2, 0]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Remove the 4: nothing shorter next to it. Layer 2 done; only the 2 waits.',
            marks: [
              ...gone([0, 0], [0, 1], [1, 2], [1, 0], [2, 2], [1, 1], [0, 2]),
              now([0, 2]),
              ...waiting([2, 0]),
            ],
            strip: queue([2, 0]),
            board: [{ label: 'layer', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Layer 3: remove the 2 at (2, 0). The 1 beside it drops 1 → 0 and joins the queue.',
            values: both(c6),
            marks: [
              ...gone([0, 0], [0, 1], [1, 2], [1, 0], [2, 2], [1, 1], [0, 2], [2, 0]),
              now([2, 0]),
              ...waiting([2, 1]),
              ...dropped([2, 1]),
            ],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'purple', label: '−1' }],
            strip: queue([2, 1]),
            board: [{ label: 'layer', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Layer 4: remove the 1 at (2, 1). Nothing is shorter, and the queue is empty.',
            marks: [
              ...gone([0, 0], [0, 1], [1, 2], [1, 0], [2, 2], [1, 1], [0, 2], [2, 0], [2, 1]),
              now([2, 1]),
            ],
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
      title: 'Four layers, four rocks',
      tone: 'pink',
      body: [
        'Four layers, so the longest climb is [[pink|4]] rocks. The last rock to go, the 1 at (2, 1), starts it: [[green|1 → 2 → 6 → 9]] — one rock from each layer.',
      ],
      note: 'The code only counts layers. The right panel (when each rock left) is drawn for us — it matches the main way’s notebook.',
      scene: {
        ...field,
        headline: 'Rocks | the layer each rock left in',
        cells: both(layerOf),
        frames: [
          {
            hint: 'Start on the 1 at (2, 1), which left in layer 4: 1 → 2 → 6 → 9.',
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
        'outdegree holds each rock’s ways up. The first loops count them and queue the peaks. The second loop peels one layer per round: it takes exactly levelSize rocks off the front, and each one lowers the counts of its shorter neighbours.',
      ],
      note: 'Climbs only go up, so there are no circles: every rock is queued exactly once.',
      scene: {
        kind: 'code',
        code: 'func longestIncreasingPath(mat [][]int) int {\n\tm, n := len(mat), len(mat[0])\n\tdirs := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\toutdegree := make([][]int, m)\n\tqueue := make([][2]int, 0, m*n)\n\tfor row := 0; row < m; row++ {\n\t\toutdegree[row] = make([]int, n)\n\t\tfor col := 0; col < n; col++ {\n\t\t\tfor _, direction := range dirs {\n\t\t\t\tnextRow, nextCol := row+direction[0], col+direction[1]\n\t\t\t\tif nextRow >= 0 && nextCol >= 0 && nextRow < m && nextCol < n && mat[nextRow][nextCol] > mat[row][col] {\n\t\t\t\t\toutdegree[row][col]++\n\t\t\t\t}\n\t\t\t}\n\t\t\tif outdegree[row][col] == 0 {\n\t\t\t\tqueue = append(queue, [2]int{row, col})\n\t\t\t}\n\t\t}\n\t}\n\tlayers := 0\n\tfor len(queue) > 0 {\n\t\tlevelSize := len(queue)\n\t\tlayers++\n\t\tfor count := 0; count < levelSize; count++ {\n\t\t\tcell := queue[0]\n\t\t\tqueue = queue[1:]\n\t\t\tfor _, direction := range dirs {\n\t\t\t\tnextRow, nextCol := cell[0]+direction[0], cell[1]+direction[1]\n\t\t\t\tif nextRow >= 0 && nextCol >= 0 && nextRow < m && nextCol < n && mat[nextRow][nextCol] < mat[cell[0]][cell[1]] {\n\t\t\t\t\toutdegree[nextRow][nextCol]--\n\t\t\t\t\tif outdegree[nextRow][nextCol] == 0 {\n\t\t\t\t\t\tqueue = append(queue, [2]int{nextRow, nextCol})\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn layers\n}',
        notes: [
          {
            match: 'm, n := len(mat)',
            note: 'field size: 3 × 3',
            tone: 'blue',
            role: 'setup',
            why: 'Every neighbour test checks these edges, so the field is measured once.',
          },
          {
            match: 'dirs := ',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'The goat can step to any of four neighbours, so each rock looks all four ways.',
          },
          {
            match: 'outdegree := make',
            note: 'ways up: one count per rock',
            tone: 'green',
            role: 'setup',
            why: 'Counting ways up lets us peel the field from the peaks down, with no recursion and no memo.',
          },
          {
            match: 'queue := make',
            note: 'rocks waiting to be removed',
            tone: 'orange',
            role: 'setup',
            why: 'The queue holds the current layer: rocks with no taller neighbour left.',
          },
          {
            match: 'for row := 0',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'Every rock must have its ways up counted before peeling can start.',
          },
          {
            match: 'outdegree[row] = make',
            note: 'counts start at 0',
            tone: 'green',
            role: 'setup',
            why: 'Each row of counters is made just before its rocks are counted.',
          },
          {
            match: 'for col := 0',
            note: '…every rock in it',
            tone: 'blue',
            role: 'loop',
            why: 'All 9 rocks get their ways up counted.',
          },
          {
            match: 'for _, direction := range dirs',
            note: 'look at its four neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Each taller neighbour is one way up from this rock.',
          },
          {
            match: 'nextRow, nextCol := row',
            note: 'the neighbour that way',
            tone: 'blue',
            role: 'move',
            why: 'Adding the step gives the neighbour to compare with.',
          },
          {
            match: 'mat[nextRow][nextCol] > mat[row][col]',
            note: 'a taller neighbour: one more way up',
            tone: 'green',
            role: 'compare',
            why: 'The goat could climb from here to there, so this rock is not a peak.',
          },
          {
            match: 'outdegree[row][col]++',
            note: 'count the way up',
            tone: 'green',
            role: 'update',
            why: 'Rock 4 at (0,2) counts two taller neighbours, 9 and 8, so it gets 2.',
          },
          {
            match: 'if outdegree[row][col] == 0',
            note: 'no way up: a peak, layer 1',
            tone: 'purple',
            role: 'branch',
            why: 'A peak ends every climb that passes through it, so it is peeled first.',
          },
          {
            match: 'queue = append(queue, [2]int{row',
            note: 'queue it: (0,0), (0,1), (1,2)',
            tone: 'orange',
            role: 'push',
            why: 'The two 9s and the 8 make up the first layer.',
          },
          {
            match: 'layers := 0',
            note: 'layers peeled so far',
            tone: 'pink',
            role: 'setup',
            why: 'The number of layers we can peel is the length of the longest climb.',
          },
          {
            match: 'for len(queue) > 0',
            note: 'while rocks are left to peel',
            tone: 'orange',
            role: 'loop',
            why: 'Each turn of this loop removes one whole layer.',
          },
          {
            match: 'levelSize := len(queue)',
            note: 'this layer = what is queued now',
            tone: 'orange',
            role: 'setup',
            why: 'Freezing the size keeps rocks that join during this layer for the next one.',
          },
          {
            match: 'layers++',
            note: 'one more layer',
            tone: 'pink',
            role: 'update',
            why: 'Each layer adds one rock to the longest climb, ending at 4 here.',
          },
          {
            match: 'for count := 0',
            note: 'remove each rock of this layer',
            tone: 'orange',
            role: 'loop',
            why: 'Only the rocks queued when the layer began are peeled now.',
          },
          {
            match: 'cell := queue[0]',
            note: 'take the front rock off the field',
            tone: 'orange',
            role: 'pop',
            why: 'The front of the queue is the oldest rock of the layer.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'drop it from the queue',
            tone: 'orange',
            role: 'pop',
            why: 'Slicing off the front leaves the rest of the layer in line.',
          },
          {
            match: 'for _, direction := range dirs',
            note: 'look at its four neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Shorter neighbours counted this rock as a way up, and it is now gone.',
          },
          {
            match: 'nextRow, nextCol := cell',
            note: 'the neighbour that way',
            tone: 'blue',
            role: 'move',
            why: 'Adding the step gives the neighbour that may lose a way up.',
          },
          {
            match: 'mat[nextRow][nextCol] < mat[cell[0]][cell[1]]',
            note: 'a shorter neighbour…',
            tone: 'blue',
            role: 'compare',
            why: 'Only a shorter rock could climb onto the removed one, so only it loses a way up.',
          },
          {
            match: 'outdegree[nextRow][nextCol]--',
            note: '…loses one way up',
            tone: 'blue',
            role: 'update',
            why: 'Its taller neighbour was just peeled, so it has one less way to climb.',
          },
          {
            match: 'if outdegree[nextRow][nextCol] == 0',
            note: 'no ways up left: next layer',
            tone: 'purple',
            role: 'branch',
            why: 'With every taller neighbour gone it has become a peak, so it joins the next layer.',
          },
          {
            match: 'queue = append(queue, [2]int{nextRow',
            note: 'queue it for the next layer',
            tone: 'orange',
            role: 'push',
            why: 'It waits behind this layer, so levelSize keeps it for the next round.',
          },
          {
            match: 'return layers',
            note: 'layers = longest climb',
            tone: 'pink',
            role: 'result',
            why: 'Each climb rises one layer per step, so 4 layers means the climb 1 → 2 → 6 → 9.',
          },
        ],
        cost: {
          time: 'each rock counted, queued and removed once → O(R × C)',
          space: 'a count per rock + the queue → O(R × C)',
        },
      },
    },
  ],
};

export default spec;
