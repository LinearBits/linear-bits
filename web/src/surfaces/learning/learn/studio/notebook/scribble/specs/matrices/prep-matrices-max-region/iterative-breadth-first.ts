import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same seating chart as the main explainer): 4 × 4
 *   1 1 0 0
 *   0 0 1 0
 *   1 0 0 1
 *   1 1 0 1   → 5
 *
 * Instrumented trace (the Go; dirs right, down, left, up, ↘, ↙, ↗, ↖):
 *   scan (0,0): stamp, queue [0,0]
 *     serve (0,0) area 1: right (0,1) stamp+queue
 *     serve (0,1) area 2: left (0,0) stamped; ↘ (1,2) stamp+queue
 *     serve (1,2) area 3: ↘ (2,3) stamp+queue; ↖ (0,1) stamped
 *     serve (2,3) area 4: down (3,3) stamp+queue; ↖ (1,2) stamped
 *     serve (3,3) area 5: up (2,3) stamped → queue empty; region 5, best 5
 *   scan (2,0): stamp, queue [2,0]
 *     serve (2,0) area 1: down (3,0) and ↘ (3,1) stamp+queue (both at once)
 *     serve (3,0) area 2: right (3,1) and up (2,0) stamped
 *     serve (3,1) area 3: left (3,0) and ↖ (2,0) stamped → region 3, best 5
 *   → 5; mat is unchanged (the stamps live in visited)
 */

const seats = [
  [1, 1, 0, 0],
  [0, 0, 1, 0],
  [1, 0, 0, 1],
  [1, 1, 0, 1],
];

type Cell = [number, number];

/** Seating chart | stamp sheet (✓ = stamped, · = not yet). */
const sheets = (...stamped: Cell[]): SpecCell[][] =>
  seats.map((row, r) => [
    ...row,
    ...row.map((_, c) => (stamped.some(([sr, sc]) => sr === r && sc === c) ? '✓' : '·')),
  ]);

const g1: Cell[] = [
  [0, 0],
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 3],
];
const g2: Cell[] = [
  [2, 0],
  [3, 0],
  [3, 1],
];

const room: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '0', '1', '2', '3'],
  gaps: { cols: [3] },
};

const queue = (...cells: Cell[]) => ({
  label: 'queue',
  items: cells.map(([r, c]) => `${r},${c}`),
});

/** Kids already served (counted), shaded in their group's colour. */
const served = (tone: 'green' | 'purple', ...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone, style: 'fill' as const }));

/** Kids stamped and waiting in the queue. */
const waiting = (...cells: Cell[]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'blue' as const, style: 'ring' as const }));

const now = ([r, c]: Cell) => ({ r, c, tone: 'orange' as const, style: 'ring' as const });

const chips = (area: number, best: number) => [
  { label: 'area', value: String(area), tone: 'green' as const },
  { label: 'best', value: String(best), tone: 'pink' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-max-region',
  solution: {
    approachId: 'iterative-breadth-first',
    label: 'Iterative breadth-first search',
    file: 'variants/iterative-breadth-first.go',
  },
  title: 'Max Region with a queue',
  kicker: 'A classroom of whisperers, a line at the door, and a sheet of stamps',
  steps: [
    {
      id: 'story',
      label: 'The whisper groups',
      title: 'Who can pass a secret?',
      tone: 'teal',
      body: [
        'A classroom seating chart is a 4 × 4 grid: [[yellow|1 = a kid]], 0 = an empty desk. A kid can whisper to anyone in the **8 desks around** them, corners included.',
        'Kids who can pass a secret along, whisper by whisper, form one group. How many kids are in the **biggest group**?',
      ],
      note: 'No kids at all? Then the answer is 0.',
      scene: {
        kind: 'story',
        headline: 'Whispers reach all 8 desks around',
        props: [
          { icon: 'person', label: 'Kids', sub: 'a 1 on the chart', tone: 'yellow', badge: '1' },
          { icon: 'envelope', label: 'A whisper', sub: 'to any of 8 desks', tone: 'blue' },
          { icon: 'trophy', label: 'Biggest group', sub: 'how many kids?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: kids line up in a queue to be counted.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A whisper chain, or a line at the door?',
      tone: 'pink',
      body: [
        'The main way sends a kid out and lets the whisper run as deep as it goes, one call inside another, erasing each kid (1 → 0) so nobody is counted twice.',
        'This way uses a [[orange|queue]] instead of deep calls, and a [[green|stamp sheet]] instead of erasing — the chart is left exactly as it was. The price: the stamp sheet is a second grid, R × C extra boxes.',
      ],
      note: 'Same groups, same answer. Only the order the kids are counted in changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count a group',
        cards: [
          {
            title: 'Send them out',
            lines: ['a whisper chain of calls', 'turns each 1 into a 0', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Queue + stamps',
            lines: [
              'serve kids in line order',
              'stamp kids as they join',
              'the chart stays as it was',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the queue and the stamps.',
      },
    },
    {
      id: 'stamps',
      label: 'Line + stamps',
      title: 'Serve the line, stamp who joins',
      tone: 'orange',
      body: [
        'Kids wait in a [[orange|queue]]: first in line, first served. Serving a kid counts them. Then every kid in the 8 desks around who has **no stamp** gets one and joins the back of the line.',
        'The stamps go on a [[green|separate sheet]], so the seating chart is never written to.',
      ],
      note: 'Stamp on joining, not on serving: then no kid can stand in the line twice.',
      scene: {
        ...room,
        headline: 'Seating chart | stamp sheet',
        cells: sheets(),
        frames: [
          {
            hint: 'Left: the chart, never changed. Right: the stamp sheet, all · (no stamps yet).',
            marks: [{ r: 0, c: 4, r2: 3, c2: 7, tone: 'green', style: 'ring' }],
            strip: queue(),
            say: { text: 'the 8 tries: 4 sides first, then 4 corners', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'group-one',
      label: 'The first group',
      title: 'Line up the first group',
      tone: 'green',
      body: [
        'The scan starts at the top-left. The very first desk has an unstamped kid, so a new group starts there: stamp them and put them in the line.',
        'Then serve the line, front first. Each served kid is counted, and brings their unstamped neighbours into the line.',
      ],
      note: 'Blue ring = stamped and waiting in line. Green = served and counted.',
      scene: {
        ...room,
        headline: 'Seating chart | stamp sheet',
        cells: sheets(),
        frames: [
          {
            hint: 'Scan starts at (0, 0): a kid with no stamp. A new group!',
            marks: [now([0, 0])],
            strip: queue(),
            board: chips(0, 0),
          },
          {
            hint: 'Stamp (0, 0) and put them in the line.',
            values: sheets([0, 0]),
            marks: waiting([0, 0]),
            strip: queue([0, 0]),
            board: chips(0, 0),
          },
          {
            hint: 'Serve (0, 0): area 1. Right, (0, 1), is an unstamped kid: stamp, join the line.',
            values: sheets([0, 0], [0, 1]),
            marks: [...served('green', [0, 0]), now([0, 0]), ...waiting([0, 1])],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'blue', label: 'right' }],
            strip: queue([0, 1]),
            board: chips(1, 0),
          },
          {
            hint: 'Serve (0, 1): area 2. Left is stamped already. ↘ (1, 2) is new: stamp, join.',
            values: sheets([0, 0], [0, 1], [1, 2]),
            marks: [...served('green', [0, 0], [0, 1]), now([0, 1]), ...waiting([1, 2])],
            arrows: [{ from: [0, 1], to: [1, 2], tone: 'orange', label: '↘' }],
            strip: queue([1, 2]),
            board: chips(2, 0),
          },
          {
            hint: 'Serve (1, 2): area 3. Its 4 sides are empty. ↘ (2, 3) is new: stamp, join.',
            values: sheets([0, 0], [0, 1], [1, 2], [2, 3]),
            marks: [...served('green', [0, 0], [0, 1], [1, 2]), now([1, 2]), ...waiting([2, 3])],
            arrows: [{ from: [1, 2], to: [2, 3], tone: 'orange', label: '↘' }],
            strip: queue([2, 3]),
            board: chips(3, 0),
          },
          {
            hint: 'Serve (2, 3): area 4. Down, (3, 3), is new: stamp, join.',
            values: sheets(...g1),
            marks: [
              ...served('green', [0, 0], [0, 1], [1, 2], [2, 3]),
              now([2, 3]),
              ...waiting([3, 3]),
            ],
            arrows: [{ from: [2, 3], to: [3, 3], tone: 'blue', label: 'down' }],
            strip: queue([3, 3]),
            board: chips(4, 0),
          },
          {
            hint: 'Serve (3, 3): area 5. Nobody new around it. The line is empty: a group of 5.',
            marks: [...served('green', ...g1), now([3, 3])],
            strip: queue(),
            board: chips(5, 5),
            say: { text: 'group of 5 → best = 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'group-two',
      label: 'The next group',
      title: 'Two kids join at once',
      tone: 'purple',
      body: [
        'Back to the scan. Stamped kids and empty desks are skipped, until the unstamped kid at (2, 0).',
        'This time one kid has **two** unstamped neighbours, so both join the line together. That is the breadth-first ripple: everyone next to a served kid lines up before anyone further away.',
      ],
      note: 'Every desk is scanned once, and every kid joins the line at most once.',
      scene: {
        ...room,
        headline: 'Seating chart | stamp sheet',
        cells: sheets(...g1),
        frames: [
          {
            hint: 'The scan skips stamped kids like (0, 1) and (1, 2). At (2, 0): no stamp. A new group!',
            marks: [...served('green', ...g1), now([2, 0])],
            strip: queue(),
            board: chips(0, 5),
          },
          {
            hint: 'Stamp (2, 0) and put them in the line.',
            values: sheets(...g1, [2, 0]),
            marks: [...served('green', ...g1), ...waiting([2, 0])],
            strip: queue([2, 0]),
            board: chips(0, 5),
          },
          {
            hint: 'Serve (2, 0): area 1. Down (3, 0) and ↘ (3, 1) are both new: stamp both, both join.',
            values: sheets(...g1, ...g2),
            marks: [
              ...served('green', ...g1),
              ...served('purple', [2, 0]),
              now([2, 0]),
              ...waiting([3, 0], [3, 1]),
            ],
            arrows: [
              { from: [2, 0], to: [3, 0], tone: 'blue', label: 'down' },
              { from: [2, 0], to: [3, 1], tone: 'orange', label: '↘' },
            ],
            strip: queue([3, 0], [3, 1]),
            board: chips(1, 5),
          },
          {
            hint: 'Serve (3, 0): area 2. Right, (3, 1), is already stamped, so it does not join twice.',
            marks: [
              ...served('green', ...g1),
              ...served('purple', [2, 0], [3, 0]),
              now([3, 0]),
              ...waiting([3, 1]),
            ],
            arrows: [{ from: [3, 0], to: [3, 1], tone: 'red', label: 'stamped' }],
            strip: queue([3, 1]),
            board: chips(2, 5),
          },
          {
            hint: 'Serve (3, 1): area 3. Nobody new. The line is empty: a group of 3.',
            marks: [...served('green', ...g1), ...served('purple', ...g2), now([3, 1])],
            strip: queue(),
            board: chips(3, 5),
            say: { text: '3 is not bigger than 5: best stays 5', tone: 'purple' },
          },
          {
            hint: 'The scan checks the rest: every kid is stamped. The chart on the left never changed.',
            marks: [...served('green', ...g1), ...served('purple', ...g2)],
            board: [{ label: 'best', value: '5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The biggest group has 5 kids',
      tone: 'pink',
      body: [
        'Two whisper groups: [[green|5 kids]] snaking down through the corners, and [[purple|3 kids]] in the bottom-left. The biggest is [[pink|5]].',
      ],
      note: 'Answer: 5. Unlike the main way, the chart still reads 1 1 0 0 · 0 0 1 0 · 1 0 0 1 · 1 1 0 1.',
      scene: {
        kind: 'grid',
        rowLabels: ['0', '1', '2', '3'],
        colLabels: ['0', '1', '2', '3'],
        headline: 'Two groups: 5 and 3',
        cells: seats,
        frames: [
          {
            hint: 'Green group: 5 kids. Purple group: 3 kids.',
            marks: [...served('green', ...g1), ...served('purple', ...g2)],
            board: [{ label: 'answer', value: '5 kids', tone: 'pink' }],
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
        'visited is the stamp sheet. Each new group starts a queue with one stamped kid. head walks along the queue serving kids, while new kids are stamped and appended at the back.',
      ],
      note: 'The queue never shrinks here: head just moves past the kids already served.',
      scene: {
        kind: 'code',
        code: 'func maxRegion(mat [][]int) int {\n\tif len(mat) == 0 || len(mat[0]) == 0 {\n\t\treturn 0\n\t}\n\trows, columns := len(mat), len(mat[0])\n\tvisited := make([][]bool, rows)\n\tfor row := range visited {\n\t\tvisited[row] = make([]bool, columns)\n\t}\n\tdirections := [][2]int{\n\t\t{0, 1}, {1, 0}, {0, -1}, {-1, 0},\n\t\t{1, 1}, {1, -1}, {-1, 1}, {-1, -1},\n\t}\n\tbest := 0\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif mat[row][column] != 1 || visited[row][column] {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tvisited[row][column] = true\n\t\t\tqueue := [][2]int{{row, column}}\n\t\t\tarea := 0\n\t\t\tfor head := 0; head < len(queue); head++ {\n\t\t\t\tcurrent := queue[head]\n\t\t\t\tarea++\n\t\t\t\tfor _, direction := range directions {\n\t\t\t\t\tnextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]\n\t\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || mat[nextRow][nextColumn] != 1 || visited[nextRow][nextColumn] {\n\t\t\t\t\t\tcontinue\n\t\t\t\t\t}\n\t\t\t\t\tvisited[nextRow][nextColumn] = true\n\t\t\t\t\tqueue = append(queue, [2]int{nextRow, nextColumn})\n\t\t\t\t}\n\t\t\t}\n\t\t\tif area > best {\n\t\t\t\tbest = area\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no chart: answer 0',
            tone: 'red',
            role: 'guard',
            why: 'An empty chart has no row 0 to measure, so answer 0 before reading mat[0].',
          },
          {
            match: 'return 0',
            note: 'no kids, no group',
            tone: 'red',
            role: 'result',
            why: 'The empty case is settled before any stamping starts.',
          },
          {
            match: 'rows, columns :=',
            note: 'chart size: 4 × 4',
            tone: 'blue',
            role: 'setup',
            why: 'Every neighbour test checks these edges, so the chart is measured once.',
          },
          {
            match: 'visited := make',
            note: 'the stamp sheet, all unstamped',
            tone: 'green',
            role: 'setup',
            why: 'Stamps live on their own sheet, so the seating chart is left untouched. Cost: an extra grid.',
          },
          {
            match: 'for row := range visited',
            note: 'one stamp row per desk row',
            tone: 'green',
            role: 'loop',
            why: 'Go needs each row of the grid made before it can be stamped.',
          },
          {
            match: 'visited[row] = make',
            note: 'a clean row of stamps',
            tone: 'green',
            role: 'setup',
            why: 'No kid is stamped yet, so every kid can start or join a group.',
          },
          {
            match: 'directions := [][2]int{',
            note: '4 sides first, then the 4 corners',
            tone: 'orange',
            role: 'setup',
            why: 'Kids whisper to all eight neighbours, so corners count as touching.',
          },
          {
            match: '{0, 1}, {1, 0}',
            note: 'right, down, left, up',
            tone: 'orange',
            role: 'setup',
            why: 'The four sides, tried first.',
          },
          {
            match: '{1, 1}, {1, -1}',
            note: '↘ ↙ ↗ ↖',
            tone: 'orange',
            role: 'setup',
            why: 'The four corners, which link (0,1) to (1,2) here.',
          },
          {
            match: 'best := 0',
            note: 'biggest group so far',
            tone: 'pink',
            role: 'setup',
            why: 'Every finished group is compared with this best.',
          },
          {
            match: 'for row := 0',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'The scan looks for kids not yet in any group.',
          },
          {
            match: 'for column := 0',
            note: '…every desk in it',
            tone: 'blue',
            role: 'loop',
            why: 'All 16 desks are looked at once.',
          },
          {
            match: 'if mat[row][column] != 1',
            note: 'empty desk or stamped: no new group',
            tone: 'yellow',
            role: 'guard',
            why: 'A stamped kid already belongs to a counted group, so it never starts a second one.',
          },
          {
            match: 'continue',
            note: 'next desk',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing new to count at this desk.',
          },
          {
            match: 'visited[row][column] = true',
            note: 'a new group: stamp the first kid',
            tone: 'purple',
            role: 'store',
            why: 'Stamping before queueing means no kid can ever be in the line twice.',
          },
          {
            match: 'queue := [][2]int',
            note: 'the line starts with that kid',
            tone: 'orange',
            role: 'push',
            why: 'A queue replaces recursion, so even a huge group cannot overflow the call stack.',
          },
          {
            match: 'area := 0',
            note: 'kids served in this group',
            tone: 'green',
            role: 'setup',
            why: 'Each group is counted from zero as its kids are served.',
          },
          {
            match: 'for head := 0',
            note: 'serve the line, front to back',
            tone: 'orange',
            role: 'loop',
            why: 'The head index walks the slice while new kids join its end, so the loop ends when the group is done.',
          },
          {
            match: 'current := queue[head]',
            note: 'the kid at the front',
            tone: 'orange',
            role: 'pop',
            why: 'Reading at head serves kids in the order they joined.',
          },
          {
            match: 'area++',
            note: 'count the served kid',
            tone: 'green',
            role: 'update',
            why: 'Each kid is served once, so counting here gives the group size: 5 for the first group.',
          },
          {
            match: 'for _, direction := range directions',
            note: 'look all eight ways',
            tone: 'orange',
            role: 'loop',
            why: 'Any neighbour who is sitting and unstamped belongs to the same group.',
          },
          {
            match: 'nextRow, nextColumn :=',
            note: 'the neighbour that way',
            tone: 'orange',
            role: 'move',
            why: 'Adding the step gives the desk to check.',
          },
          {
            match: 'if nextRow < 0',
            note: 'off the chart, empty or stamped: skip',
            tone: 'red',
            role: 'guard',
            why: 'Edges come first so we never read outside the chart.',
          },
          {
            match: 'continue',
            note: 'try the next way',
            tone: 'red',
            role: 'guard',
            why: 'Nobody new to add from this side.',
          },
          {
            match: 'visited[nextRow][nextColumn] = true',
            note: 'stamp on joining the line',
            tone: 'green',
            role: 'store',
            why: 'Stamping on joining, not on serving, stops (3,1) from being queued by both (2,0) and (3,0).',
          },
          {
            match: 'queue = append(queue',
            note: 'join the back of the line',
            tone: 'orange',
            role: 'push',
            why: 'The new kid waits for a turn, so the group spreads out ring by ring.',
          },
          {
            match: 'if area > best',
            note: 'keep the biggest group',
            tone: 'pink',
            role: 'compare',
            why: 'Only a bigger group can change the answer.',
          },
          {
            match: 'best = area',
            note: 'a new best',
            tone: 'pink',
            role: 'update',
            why: 'The first group of 5 becomes the best; the group of 3 does not beat it.',
          },
          {
            match: 'return best',
            note: '5 kids in the biggest group',
            tone: 'pink',
            role: 'result',
            why: 'Every group was served once, and the chart itself was never changed.',
          },
        ],
        cost: {
          time: 'each desk scanned once, each kid queued once → O(R × C)',
          space: 'the stamp sheet + the queue → O(R × C)',
        },
      },
    },
  ],
};

export default spec;
