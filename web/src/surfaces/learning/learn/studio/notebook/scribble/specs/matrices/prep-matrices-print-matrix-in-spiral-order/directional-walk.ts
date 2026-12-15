import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): mat = [[1,2,3],[4,5,6],[7,8,9]] → [1,2,3,6,9,8,7,4,5].
 *
 * Instrumented trace of the directional-walk Go (directions right, down, left, up):
 *   step 0 (0,0)=1  ahead (0,1) free                    heading right
 *   step 1 (0,1)=2  ahead (0,2) free
 *   step 2 (0,2)=3  ahead (0,3) off the floor → turn     heading down,  next (1,2)
 *   step 3 (1,2)=6  ahead (2,2) free
 *   step 4 (2,2)=9  ahead (3,2) off the floor → turn     heading left,  next (2,1)
 *   step 5 (2,1)=8  ahead (2,0) free
 *   step 6 (2,0)=7  ahead (2,-1) off the floor → turn    heading up,    next (1,0)
 *   step 7 (1,0)=4  ahead (0,0) already visited → turn   heading right, next (1,1)
 *   step 8 (1,1)=5  ahead (1,2) already visited → turn   heading down,  next (2,1) — unused,
 *                   the loop has run rows × columns = 9 times.
 *   order = [1 2 3 6 9 8 7 4 5]
 * The walk scenes draw the floor (columns 0–2) beside the visited sheet (columns 3–5).
 */

type Cell = [number, number];
type Marks = NonNullable<GridFrame['marks']>;

const floorValues = [
  [1, 2, 3],
  [4, 5, 6],
  [7, 8, 9],
];

const floor: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2'],
  cells: floorValues,
};

/* The spiral, in the order the robot cleans it. */
const route: Cell[] = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [2, 1],
  [2, 0],
  [1, 0],
  [1, 1],
];

/** Floor on the left, visited sheet on the right, with the first `count` tiles ticked. */
function sheet(count: number): SpecCell[][] {
  const ticked = new Set(route.slice(0, count).map(([r, c]) => `${r},${c}`));
  return floorValues.map((row, r) => [
    ...row,
    ...row.map((_, c) => (ticked.has(`${r},${c}`) ? '✓' : '·')),
  ]);
}

const paired: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2'],
  gaps: { cols: [2] },
};

/** The first `count` route tiles are clean (ticked on the sheet); the robot rings `at`. */
function clean(count: number, at: Cell): Marks {
  return [
    ...route.slice(0, count).flatMap(([r, c]): Marks => [
      { r, c, tone: 'green', style: 'done' },
      { r, c: c + 3, tone: 'teal', style: 'fill' },
    ]),
    { r: at[0], c: at[1], tone: 'pink', style: 'ring' },
    { r: at[0], c: at[1] + 3, tone: 'pink', style: 'ring' },
  ];
}

const trail = (count: number) => ({ cells: route.slice(0, count), tone: 'purple' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-print-matrix-in-spiral-order',
  solution: {
    approachId: 'directional-walk',
    label: 'Directional walk with visited cells',
    file: 'variants/directional-walk.go',
  },
  title: 'Spiral Order by bump and turn',
  kicker: 'The robot drives straight and turns right at every wall or clean tile',
  steps: [
    {
      id: 'story',
      label: 'The tidy robot',
      title: 'Clean the floor in a spiral',
      tone: 'teal',
      body: [
        'A little cleaning robot sits on the top-left tile of a 3 × 3 floor. Each tile has a number from 1 to 9.',
        'It always hugs the outside: [[pink|right]] along the top, [[blue|down]] the right side, [[orange|left]] along the bottom, [[teal|up]] the left side — then it moves inward and does it again. In what order does it visit the tiles?',
      ],
      note: 'The answer is the list of tile numbers, in the order the robot cleans them.',
      scene: {
        kind: 'story',
        headline: 'Which order does the robot clean?',
        props: [
          { icon: 'robot', label: 'Tidy robot', sub: 'starts top-left', tone: 'teal' },
          { icon: 'map', label: '3 × 3 floor', sub: 'tiles 1 to 9', tone: 'orange', badge: '9' },
          { icon: 'scroll', label: 'Its log', sub: 'tile order', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: drive straight, and turn right when blocked.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fences, or bump and turn?',
      tone: 'pink',
      body: [
        'The main way keeps four [[blue|fences]] — top, bottom, left, right — and pushes one inward after each side is read.',
        'This way just [[green|drives straight]] and turns right whenever the next tile is off the floor or already clean. It needs a **visited sheet** the size of the floor: O(R·C) extra space, against the fences’ four numbers. Both clean each tile once: O(R·C) time.',
      ],
      note: 'Same floor, same log — the robot just remembers where it has been.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know where to turn',
        cards: [
          {
            title: 'Four fences',
            lines: ['walk one side', 'push its fence in', 'just 4 numbers'],
            value: 'O(1) extra',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Bump and turn',
            lines: ['drive straight ahead', 'blocked? turn right', 'tick every clean tile'],
            value: 'R × C ticks',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Here we follow bump and turn, with a visited sheet.',
      },
    },
    {
      id: 'idea',
      label: 'Two kinds of wall',
      title: 'Turn right at a wall or a clean tile',
      tone: 'orange',
      body: [
        'The robot always peeks one tile ahead. If that tile is [[red|off the floor]] or [[red|already clean]], it turns right — right, down, left, up, and round again.',
        'The floor’s edge stops the first lap. After that, the clean tiles of the outer ring act as the walls that steer it inward.',
      ],
      note: 'It never needs to know where a lap ends: the clean tiles tell it.',
      scene: {
        ...floor,
        headline: 'Blocked ahead? Turn right',
        frames: [
          {
            hint: 'Heading right from tile 3, the next step is off the floor. Turn: now heading down.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: 'turn' }],
            board: [{ label: 'turn order', value: '→ ↓ ← ↑', tone: 'orange' }],
          },
          {
            hint: 'Heading up from tile 4, the next tile is 1 — already clean. Turn: now heading right.',
            marks: [
              ...route.slice(0, 7).map(([r, c]): Marks[number] => ({
                r,
                c,
                tone: 'green',
                style: 'done',
              })),
              { r: 0, c: 0, tone: 'red', style: 'ring' },
              { r: 1, c: 0, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [1, 0], to: [1, 1], tone: 'orange', label: 'turn' }],
            board: [{ label: 'turn order', value: '→ ↓ ← ↑', tone: 'orange' }],
            say: { text: 'a clean tile counts as a wall', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'outer-start',
      label: 'Right, then down',
      title: 'Along the top, down the side',
      tone: 'green',
      body: [
        'Each step: write the tile in the log, [[teal|tick it on the sheet]], then peek one tile ahead. Free? Go on. Blocked? Turn right first.',
        'The left panel is the floor; the right panel is the visited sheet.',
      ],
      note: 'The sheet is the extra memory this way pays for: one tick per tile.',
      scene: {
        ...paired,
        headline: 'Floor (left) and visited sheet (right)',
        cells: sheet(0),
        frames: [
          {
            hint: 'The robot stands on tile 1, heading right. Nothing is ticked yet.',
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'heading', value: 'right →', tone: 'pink' },
              { label: 'log', value: '—' },
            ],
          },
          {
            hint: 'Clean tile 1 and tick it. The tile ahead, (0, 1), is free: keep heading right.',
            values: sheet(1),
            fresh: true,
            marks: clean(1, [0, 0]),
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'blue', label: 'ahead' }],
            board: [
              { label: 'heading', value: 'right →', tone: 'pink' },
              { label: 'log', value: '1' },
            ],
          },
          {
            hint: 'Clean 2 and tick it. (0, 2) ahead is free: keep going.',
            values: sheet(2),
            fresh: true,
            marks: clean(2, [0, 1]),
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'blue', label: 'ahead' }],
            path: trail(2),
            board: [
              { label: 'heading', value: 'right →', tone: 'pink' },
              { label: 'log', value: '1 2' },
            ],
          },
          {
            hint: 'Clean 3. Ahead is off the floor: turn right, now heading down to (1, 2).',
            values: sheet(3),
            fresh: true,
            marks: clean(3, [0, 2]),
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: 'turn' }],
            path: trail(3),
            board: [
              { label: 'heading', value: 'down ↓', tone: 'blue' },
              { label: 'log', value: '1 2 3' },
            ],
            say: { text: 'the edge of the floor: turn', tone: 'orange' },
          },
          {
            hint: 'Clean 6. (2, 2) below is free: keep heading down.',
            values: sheet(4),
            fresh: true,
            marks: clean(4, [1, 2]),
            arrows: [{ from: [1, 2], to: [2, 2], tone: 'blue', label: 'ahead' }],
            path: trail(4),
            board: [
              { label: 'heading', value: 'down ↓', tone: 'blue' },
              { label: 'log', value: '1 2 3 6' },
            ],
          },
          {
            hint: 'Clean 9. Below is off the floor: turn right, now heading left to (2, 1).',
            values: sheet(5),
            fresh: true,
            marks: clean(5, [2, 2]),
            arrows: [{ from: [2, 2], to: [2, 1], tone: 'orange', label: 'turn' }],
            path: trail(5),
            board: [
              { label: 'heading', value: 'left ←', tone: 'orange' },
              { label: 'log', value: '1 2 3 6 9' },
            ],
          },
        ],
      },
    },
    {
      id: 'inner-turn',
      label: 'Left, up, and in',
      title: 'A clean tile turns it inward',
      tone: 'purple',
      body: [
        'Along the bottom and up the left side, the edge still does the turning. Then, above tile 4, the robot meets tile 1 — [[red|already ticked]] — and turns into the middle.',
      ],
      note: 'The loop runs exactly rows × columns = 9 times, once per tile, so it never cleans a tile twice.',
      scene: {
        ...paired,
        headline: 'Floor (left) and visited sheet (right)',
        cells: sheet(5),
        frames: [
          {
            hint: 'Five tiles are clean and ticked. The robot is on tile 8, heading left.',
            marks: [
              ...route.slice(0, 5).flatMap(([r, c]): Marks => [
                { r, c, tone: 'green', style: 'done' },
                { r, c: c + 3, tone: 'teal', style: 'fill' },
              ]),
              { r: 2, c: 1, tone: 'pink', style: 'ring' },
              { r: 2, c: 4, tone: 'pink', style: 'ring' },
            ],
            path: trail(5),
            board: [
              { label: 'heading', value: 'left ←', tone: 'orange' },
              { label: 'log', value: '1 2 3 6 9' },
            ],
          },
          {
            hint: 'Clean 8. (2, 0) ahead is free: keep heading left.',
            values: sheet(6),
            fresh: true,
            marks: clean(6, [2, 1]),
            arrows: [{ from: [2, 1], to: [2, 0], tone: 'blue', label: 'ahead' }],
            path: trail(6),
            board: [
              { label: 'heading', value: 'left ←', tone: 'orange' },
              { label: 'log', value: '1 2 3 6 9 8' },
            ],
          },
          {
            hint: 'Clean 7. Ahead is off the floor: turn right, now heading up to (1, 0).',
            values: sheet(7),
            fresh: true,
            marks: clean(7, [2, 0]),
            arrows: [{ from: [2, 0], to: [1, 0], tone: 'orange', label: 'turn' }],
            path: trail(7),
            board: [
              { label: 'heading', value: 'up ↑', tone: 'teal' },
              { label: 'log', value: '1 2 3 6 9 8 7' },
            ],
          },
          {
            hint: 'Clean 4. Ahead is tile 1, already ticked! Turn right: heading right to (1, 1).',
            values: sheet(8),
            fresh: true,
            marks: [
              ...clean(8, [1, 0]),
              { r: 0, c: 0, tone: 'red', style: 'ring' },
              { r: 0, c: 3, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 0], to: [1, 1], tone: 'orange', label: 'turn' }],
            path: trail(8),
            board: [
              { label: 'heading', value: 'right →', tone: 'pink' },
              { label: 'log', value: '1 2 3 6 9 8 7 4' },
            ],
            say: { text: 'the sheet says tile 1 is clean: turn', tone: 'red' },
          },
          {
            hint: 'Clean 5. Ahead (1, 2) is ticked, so it turns once more — but all 9 steps are done.',
            values: sheet(9),
            fresh: true,
            marks: clean(9, [1, 1]),
            path: trail(9),
            board: [
              { label: 'steps', value: '9 of 9', tone: 'green' },
              { label: 'log', value: '1 2 3 6 9 8 7 4 5' },
            ],
            say: { text: 'every tile ticked: the loop stops', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the robot’s log',
      tone: 'pink',
      body: [
        'The log, coloured by the way the robot was heading: [[pink|1 2 3]] right, [[blue|6 9]] down, [[orange|8 7]] left, [[teal|4]] up, and [[pink|5]] right again.',
      ],
      note: 'Answer: [1, 2, 3, 6, 9, 8, 7, 4, 5] — the same log the four fences give.',
      scene: {
        kind: 'array',
        headline: 'The spiral, laid out flat',
        rows: [{ label: 'order', values: [1, 2, 3, 6, 9, 8, 7, 4, 5] }],
        frames: [
          {
            hint: 'Right 1 2 3, down 6 9, left 8 7, up 4, then right into 5.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, to: 6, tone: 'orange', style: 'fill' },
              { from: 7, tone: 'teal', style: 'fill' },
              { from: 8, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'tiles', value: '9 of 9', tone: 'green' },
              { label: 'turns used', value: '4', tone: 'orange' },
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
        'visited is the sheet, directions is the turn order, and direction says which way the robot faces. Each pass of the loop cleans one tile, peeks ahead and turns if it has to.',
      ],
      note: 'One turn is enough: after a turn the next tile is always free — except after the last tile, where it no longer matters.',
      scene: {
        kind: 'code',
        code: 'func printMatrixInSpiralOrder(mat [][]int) []int {\n\tif len(mat) == 0 {\n\t\treturn nil\n\t}\n\tif len(mat[0]) == 0 {\n\t\treturn []int{}\n\t}\n\trows, columns := len(mat), len(mat[0])\n\tvisited := make([][]bool, rows)\n\tfor row := range visited {\n\t\tvisited[row] = make([]bool, columns)\n\t}\n\torder := make([]int, 0, rows*columns)\n\tdirections := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\trow, column, direction := 0, 0, 0\n\tfor step := 0; step < rows*columns; step++ {\n\t\torder = append(order, mat[row][column])\n\t\tvisited[row][column] = true\n\t\tnextRow := row + directions[direction][0]\n\t\tnextColumn := column + directions[direction][1]\n\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || visited[nextRow][nextColumn] {\n\t\t\tdirection = (direction + 1) % len(directions)\n\t\t\tnextRow = row + directions[direction][0]\n\t\t\tnextColumn = column + directions[direction][1]\n\t\t}\n\t\trow, column = nextRow, nextColumn\n\t}\n\treturn order\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no floor at all: nil',
            tone: 'red',
            role: 'guard',
            why: 'With no rows there is no mat[0] to measure, so stop first.',
          },
          {
            match: 'return nil',
            note: 'nothing to log',
            tone: 'red',
            role: 'result',
            why: 'No rows at all is answered with nil.',
          },
          {
            match: 'if len(mat[0]) == 0',
            note: 'rows with no tiles: empty log',
            tone: 'red',
            role: 'guard',
            why: 'Rows exist but hold no tiles, so the robot has nothing to clean.',
          },
          {
            match: 'return []int{}',
            note: 'an empty, non-nil log',
            tone: 'red',
            role: 'result',
            why: 'Rows with no tiles still get a real, empty list back instead of nil.',
          },
          {
            match: 'rows, columns :=',
            note: 'floor size: 3 × 3',
            tone: 'blue',
            role: 'setup',
            why: 'Each peek ahead checks these edges, and rows × columns sets how many steps to take.',
          },
          {
            match: 'visited := make',
            note: 'the visited sheet',
            tone: 'teal',
            role: 'setup',
            why: 'Clean tiles act like walls; the cost of this method is a second grid of ticks.',
          },
          {
            match: 'for row := range visited',
            note: 'one tick row per floor row',
            tone: 'teal',
            role: 'loop',
            why: 'Go needs each row of the grid made before it can be ticked.',
          },
          {
            match: 'visited[row] = make',
            note: 'a clean row, no ticks',
            tone: 'teal',
            role: 'setup',
            why: 'No tile has been cleaned yet.',
          },
          {
            match: 'order := make',
            note: 'the robot’s log',
            tone: 'pink',
            role: 'setup',
            why: 'Room for all 9 tiles is reserved up front.',
          },
          {
            match: 'directions := ',
            note: 'right, down, left, up',
            tone: 'orange',
            role: 'setup',
            why: 'Listed in turn-right order, so a turn is just moving to the next entry.',
          },
          {
            match: 'row, column, direction := 0, 0, 0',
            note: 'tile 1, heading right',
            tone: 'purple',
            role: 'setup',
            why: 'The robot starts in the top-left corner facing right, like the spiral.',
          },
          {
            match: 'for step := 0',
            note: 'one tile per step: R × C steps',
            tone: 'blue',
            role: 'loop',
            why: 'Counting steps, not checking walls, decides when the walk ends: 9 tiles, 9 steps.',
          },
          {
            match: 'order = append(order, mat[row][column])',
            note: 'write the tile in the log',
            tone: 'pink',
            role: 'push',
            why: 'Tiles are logged in the order the robot drives over them.',
          },
          {
            match: 'visited[row][column] = true',
            note: 'tick it on the sheet',
            tone: 'teal',
            role: 'store',
            why: 'A ticked tile counts as a wall later, which makes the robot spiral inward.',
          },
          {
            match: 'nextRow := row',
            note: 'peek one tile ahead',
            tone: 'blue',
            role: 'move',
            why: 'Look before moving, so the robot can turn instead of driving off the floor.',
          },
          {
            match: 'nextColumn := column',
            note: '…its column',
            tone: 'blue',
            role: 'move',
            why: 'The column half of the peek, using the same heading.',
          },
          {
            match: 'if nextRow < 0',
            note: 'off the floor, or already ticked?',
            tone: 'red',
            role: 'guard',
            why: 'Edges and clean tiles both mean "wall", so one test handles every turn.',
          },
          {
            match: 'direction = (direction + 1)',
            note: 'turn right',
            tone: 'orange',
            role: 'update',
            why: 'The % wraps up back to right, as at tile 4 where it turns from up to right.',
          },
          {
            match: 'nextRow = row',
            note: 'peek again in the new heading',
            tone: 'blue',
            role: 'move',
            why: 'After turning, the next tile is one step in the new direction.',
          },
          {
            match: 'nextColumn = column',
            note: '…its column',
            tone: 'blue',
            role: 'move',
            why: 'The column half of the new peek.',
          },
          {
            match: 'row, column = nextRow, nextColumn',
            note: 'step onto the next tile',
            tone: 'blue',
            role: 'move',
            why: 'The robot drives forward one tile, straight or just turned.',
          },
          {
            match: 'return order',
            note: '1 2 3 6 9 8 7 4 5',
            tone: 'green',
            role: 'result',
            why: 'Driving straight and turning right at walls traces the spiral without tracking four bounds.',
          },
        ],
        cost: {
          time: 'each tile is cleaned once → O(R·C)',
          space: 'the visited sheet plus the log → O(R·C)',
        },
      },
    },
  ],
};

export default spec;
