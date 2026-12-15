import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): grid ["Y...X", ".....", ".X...", "..Y.."]
 *   workers (Y) at (0,0) (3,2); bikes (X) at (0,4) (2,1)   → 2.
 *
 * Instrumented trace of the multi-source BFS Go (directions down, up, right, left):
 *   start queue [(0,4) (2,1)]                                   distance 0
 *   take (0,4) X → add (1,4) (0,3)                               queue 3
 *   take (2,1) X → add (3,1) (1,1) (2,2) (2,0)                   queue 6 → distance 1
 *   take (1,4) → add (2,4) (1,3)                                 queue 7
 *   take (0,3) → add (0,2)                                       queue 7
 *   take (3,1) → add (3,2)=Y (3,0)                               queue 8
 *   take (1,1) → add (0,1) (1,2) (1,0)                           queue 10
 *   take (2,2) → add (2,3)                                       queue 10
 *   take (2,0) → nothing                                         queue 9 → distance 2
 *   take (2,4) → add (3,4)                                       queue 9
 *   take (1,3) → nothing                                         queue 8
 *   take (0,2) → nothing                                         queue 7
 *   take (3,2) = Y → return 2
 * Each drawn number is the round a square will be taken out in (distance + 1
 * when it joins); the code itself only keeps visited ticks and one counter.
 */

type Cell = [number, number];
type Marks = NonNullable<GridFrame['marks']>;

const campus = [
  ['Y', '.', '.', '.', 'X'],
  ['.', '.', '.', '.', '.'],
  ['.', 'X', '.', '.', '.'],
  ['.', '.', 'Y', '.', '.'],
];

const map: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const people: Marks = [
  { r: 0, c: 0, tone: 'blue', style: 'fill' },
  { r: 3, c: 2, tone: 'blue', style: 'fill' },
  { r: 0, c: 4, tone: 'orange', style: 'fill' },
  { r: 2, c: 1, tone: 'orange', style: 'fill' },
];

/* Round stamps, as the search writes them. */
const afterBike1: SpecCell[][] = [
  ['Y', '.', '.', 1, 'X'],
  ['.', '.', '.', '.', 1],
  ['.', 'X', '.', '.', '.'],
  ['.', '.', 'Y', '.', '.'],
];
const round1: SpecCell[][] = [
  ['Y', '.', '.', 1, 'X'],
  ['.', 1, '.', '.', 1],
  [1, 'X', 1, '.', '.'],
  ['.', 1, 'Y', '.', '.'],
];
const take14: SpecCell[][] = [
  ['Y', '.', '.', 1, 'X'],
  ['.', 1, '.', 2, 1],
  [1, 'X', 1, '.', 2],
  ['.', 1, 'Y', '.', '.'],
];
const take03: SpecCell[][] = [
  ['Y', '.', 2, 1, 'X'],
  ['.', 1, '.', 2, 1],
  [1, 'X', 1, '.', 2],
  ['.', 1, 'Y', '.', '.'],
];
const take31: SpecCell[][] = [
  ['Y', '.', 2, 1, 'X'],
  ['.', 1, '.', 2, 1],
  [1, 'X', 1, '.', 2],
  [2, 1, 'Y', '.', '.'],
];
const take11: SpecCell[][] = [
  ['Y', 2, 2, 1, 'X'],
  [2, 1, 2, 2, 1],
  [1, 'X', 1, '.', 2],
  [2, 1, 'Y', '.', '.'],
];
const round2: SpecCell[][] = [
  ['Y', 2, 2, 1, 'X'],
  [2, 1, 2, 2, 1],
  [1, 'X', 1, 2, 2],
  [2, 1, 'Y', '.', '.'],
];
const take24: SpecCell[][] = [
  ['Y', 2, 2, 1, 'X'],
  [2, 1, 2, 2, 1],
  [1, 'X', 1, 2, 2],
  [2, 1, 'Y', '.', 3],
];

const isPerson = ([r, c]: Cell) => campus[r]?.[c] !== '.';

/** Waiting squares teal (a ring on a bike or worker), taken ones ticked, the current one ringed pink. */
function look(waiting: Cell[], taken: Cell[], current?: Cell): Marks {
  return [
    ...people,
    ...taken.map(([r, c]): Marks[number] => ({ r, c, tone: 'faint', style: 'done' })),
    ...waiting.map(([r, c]): Marks[number] => ({
      r,
      c,
      tone: 'teal',
      style: isPerson([r, c]) ? 'ring' : 'fill',
    })),
    ...(current ? [{ r: current[0], c: current[1], tone: 'pink', style: 'ring' } as const] : []),
  ];
}

const ring1: Cell[] = [
  [1, 4],
  [0, 3],
  [3, 1],
  [1, 1],
  [2, 2],
  [2, 0],
];
const ring2: Cell[] = [
  [2, 4],
  [1, 3],
  [0, 2],
  [3, 2],
  [3, 0],
  [0, 1],
  [1, 2],
  [1, 0],
  [2, 3],
];
const bikes: Cell[] = [
  [0, 4],
  [2, 1],
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-nearest-bikes',
  solution: {
    approachId: 'multi-source-bfs',
    label: 'Multi-source breadth-first search',
    file: 'variants/multi-source-bfs.go',
  },
  title: 'Nearest Bikes by ripples',
  kicker: 'Every bike sends out ripples at once; the first worker they touch wins',
  steps: [
    {
      id: 'story',
      label: 'The campus',
      title: 'Which worker is closest to a bike?',
      tone: 'teal',
      body: [
        'A campus map is a 4 × 5 grid. [[blue|Y]] marks a worker, [[orange|X]] marks a locked bike, and a dot is an empty square.',
        'Walking goes along the paths: **rows apart + columns apart**. Of all the worker-and-bike pairs, how short is the shortest walk?',
      ],
      note: 'There is always at least one worker and at least one bike.',
      scene: {
        kind: 'story',
        headline: 'The shortest walk from any worker to any bike',
        props: [
          { icon: 'person', label: 'Workers', sub: 'a Y on the map', tone: 'blue', badge: 'Y' },
          { icon: 'lock', label: 'Bikes', sub: 'an X on the map', tone: 'orange', badge: 'X' },
          { icon: 'flag', label: 'Shortest walk', sub: 'in blocks', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 1, tone: 'faint', dashed: true }],
        footer: 'This time: spread out from every bike at once.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Compare pairs, or ripple out?',
      tone: 'pink',
      body: [
        'The main way lists the workers and the bikes, then subtracts for **every** worker-bike pair and keeps the smallest.',
        'This way explores the map instead, from [[orange|all the bikes at once]], one ring of squares per round. The first worker a ring reaches is the nearest. No pairs to compare, but it may visit every square and needs a visited sheet as big as the map.',
      ],
      note: 'Same map, same answer — a different way to look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the closest pair',
        cards: [
          {
            title: 'Every pair',
            lines: ['list workers and bikes', 'rows apart + cols apart', 'keep the smallest'],
            value: 'W × B',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Ripple out',
            lines: [
              'all bikes start at once',
              'spread one ring a round',
              'first worker reached wins',
            ],
            value: 'R × C',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the ripples: a multi-source search.',
      },
    },
    {
      id: 'ripples',
      label: 'Ripples',
      title: 'Ripple out from every bike at once',
      tone: 'orange',
      body: [
        'Picture each bike dropping a pebble in a pond. Round 1 reaches every square [[teal|1 block]] from a bike, round 2 every square [[purple|2 blocks]] away, from both bikes at the same time.',
        'The map has no walls, so a square in ring d is exactly d blocks from its nearest bike. The first worker a ring touches is the answer.',
      ],
      note: 'We write each square’s round on it. The code only keeps a visited tick and one distance counter.',
      scene: {
        ...map,
        headline: 'Rings 1 and 2 around both bikes',
        cells: round2,
        frames: [
          {
            hint: 'Ring 1 (teal) hugs both bikes. Ring 2 (purple) reaches the worker at (3, 2).',
            marks: [
              ...people,
              ...ring1.map(([r, c]): Marks[number] => ({ r, c, tone: 'teal', style: 'fill' })),
              ...ring2
                .filter(([r, c]) => !(r === 3 && c === 2))
                .map(([r, c]): Marks[number] => ({ r, c, tone: 'purple', style: 'fill' })),
              { r: 3, c: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'ring 1', value: '6 squares', tone: 'teal' },
              { label: 'ring 2', value: '9 squares', tone: 'purple' },
              { label: 'first worker', value: 'ring 2', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-0',
      label: 'Round 0',
      title: 'Round 0: the bikes go first',
      tone: 'green',
      body: [
        'Every bike joins the [[teal|queue]] and gets a visited tick before the search starts. distance = 0.',
        'A round takes out exactly the squares that were waiting when it began. A square that is not a worker adds its unticked neighbours (down, up, right, left) to the back.',
      ],
      note: 'A square is ticked the moment it joins the queue, so it can never join twice.',
      scene: {
        ...map,
        headline: 'distance 0: take out each bike',
        cells: campus,
        frames: [
          {
            hint: 'Start: both bikes wait in the queue, already ticked. distance = 0.',
            marks: look(bikes, []),
            board: [
              { label: 'distance', value: '0', tone: 'green' },
              { label: 'queue', value: '2 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out bike (0, 4): not a worker. (1, 4) and (0, 3) join, stamped 1.',
            values: afterBike1,
            fresh: true,
            marks: look(
              [
                [2, 1],
                [1, 4],
                [0, 3],
              ],
              [],
              [0, 4],
            ),
            board: [
              { label: 'distance', value: '0', tone: 'green' },
              { label: 'took out', value: '(0,4), a bike', tone: 'pink' },
              { label: 'queue', value: '3 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out bike (2, 1): its four neighbours join. Round 0 is over: distance = 1.',
            values: round1,
            fresh: true,
            marks: look(ring1, [[0, 4]], [2, 1]),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'took out', value: '(2,1), a bike', tone: 'pink' },
              { label: 'queue', value: '6 squares', tone: 'teal' },
            ],
            say: { text: 'round 1 will take out these 6', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'round-1',
      label: 'Round 1',
      title: 'Round 1: one block from a bike',
      tone: 'purple',
      body: [
        'Round 1 takes out the six squares stamped 1, front of the queue first. None is a worker, so each one passes the ripple on.',
        'Watch (3, 1): it puts the worker at (3, 2) in the queue. The worker is [[pink|not checked yet]] — only when it is taken out.',
      ],
      note: 'Squares stamped 2 join behind every square stamped 1, so the rounds never mix.',
      scene: {
        ...map,
        headline: 'distance 1: six squares to take out',
        cells: round1,
        frames: [
          {
            hint: 'Round 1 starts with the 6 squares stamped 1 waiting. distance = 1.',
            marks: look(ring1, bikes),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'queue', value: '6 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (1, 4): not a worker. (2, 4) and (1, 3) join, stamped 2.',
            values: take14,
            fresh: true,
            marks: look(
              [
                [0, 3],
                [3, 1],
                [1, 1],
                [2, 2],
                [2, 0],
                [2, 4],
                [1, 3],
              ],
              bikes,
              [1, 4],
            ),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'took out', value: '(1,4)', tone: 'pink' },
              { label: 'queue', value: '7 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (0, 3): only (0, 2) is new. It joins, stamped 2.',
            values: take03,
            fresh: true,
            marks: look(
              [
                [3, 1],
                [1, 1],
                [2, 2],
                [2, 0],
                [2, 4],
                [1, 3],
                [0, 2],
              ],
              [...bikes, [1, 4]],
              [0, 3],
            ),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'took out', value: '(0,3)', tone: 'pink' },
              { label: 'queue', value: '7 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (3, 1): the worker at (3, 2), then (3, 0), join the queue.',
            values: take31,
            fresh: true,
            marks: look(
              [
                [1, 1],
                [2, 2],
                [2, 0],
                [2, 4],
                [1, 3],
                [0, 2],
                [3, 2],
                [3, 0],
              ],
              [...bikes, [1, 4], [0, 3]],
              [3, 1],
            ),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'took out', value: '(3,1)', tone: 'pink' },
              { label: 'queue', value: '8 squares', tone: 'teal' },
            ],
            say: { text: 'the worker waits its turn in round 2', tone: 'pink' },
          },
          {
            hint: 'Take out (1, 1): (0, 1), (1, 2) and (1, 0) join, stamped 2.',
            values: take11,
            fresh: true,
            marks: look(
              [
                [2, 2],
                [2, 0],
                [2, 4],
                [1, 3],
                [0, 2],
                [3, 2],
                [3, 0],
                [0, 1],
                [1, 2],
                [1, 0],
              ],
              [...bikes, [1, 4], [0, 3], [3, 1]],
              [1, 1],
            ),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'took out', value: '(1,1)', tone: 'pink' },
              { label: 'queue', value: '10 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (2, 2): (2, 3) joins. Its other neighbours are already ticked.',
            values: round2,
            fresh: true,
            marks: look(
              [
                [2, 0],
                [2, 4],
                [1, 3],
                [0, 2],
                [3, 2],
                [3, 0],
                [0, 1],
                [1, 2],
                [1, 0],
                [2, 3],
              ],
              [...bikes, [1, 4], [0, 3], [3, 1], [1, 1]],
              [2, 2],
            ),
            board: [
              { label: 'distance', value: '1', tone: 'green' },
              { label: 'took out', value: '(2,2)', tone: 'pink' },
              { label: 'queue', value: '10 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (2, 0): every neighbour is ticked or off the map. Round over: distance = 2.',
            marks: look(ring2, [...bikes, [1, 4], [0, 3], [3, 1], [1, 1], [2, 2]], [2, 0]),
            board: [
              { label: 'distance', value: '2', tone: 'green' },
              { label: 'took out', value: '(2,0)', tone: 'pink' },
              { label: 'queue', value: '9 squares', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Round 2: a worker comes out',
      tone: 'blue',
      body: [
        'Round 2 takes out the squares stamped 2, in the order they joined. The fourth one out is the worker at (3, 2).',
        'Nothing in the queue is closer to a bike than 2 blocks, so this worker is the nearest one. The search [[green|stops right there]].',
      ],
      note: 'Squares still waiting are never looked at, and the worker at (0, 0) is never reached.',
      scene: {
        ...map,
        headline: 'distance 2: take out until a worker',
        cells: round2,
        frames: [
          {
            hint: 'Round 2 starts with the 9 squares stamped 2 waiting. distance = 2.',
            marks: look(ring2, [...bikes, ...ring1]),
            board: [
              { label: 'distance', value: '2', tone: 'green' },
              { label: 'queue', value: '9 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (2, 4): not a worker. (3, 4) joins, stamped 3.',
            values: take24,
            fresh: true,
            marks: look(
              [
                [1, 3],
                [0, 2],
                [3, 2],
                [3, 0],
                [0, 1],
                [1, 2],
                [1, 0],
                [2, 3],
                [3, 4],
              ],
              [...bikes, ...ring1],
              [2, 4],
            ),
            board: [
              { label: 'distance', value: '2', tone: 'green' },
              { label: 'took out', value: '(2,4)', tone: 'pink' },
              { label: 'queue', value: '9 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (1, 3): nothing new, all its neighbours are ticked.',
            marks: look(
              [
                [0, 2],
                [3, 2],
                [3, 0],
                [0, 1],
                [1, 2],
                [1, 0],
                [2, 3],
                [3, 4],
              ],
              [...bikes, ...ring1, [2, 4]],
              [1, 3],
            ),
            board: [
              { label: 'distance', value: '2', tone: 'green' },
              { label: 'took out', value: '(1,3)', tone: 'pink' },
              { label: 'queue', value: '8 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (0, 2): nothing new again.',
            marks: look(
              [
                [3, 2],
                [3, 0],
                [0, 1],
                [1, 2],
                [1, 0],
                [2, 3],
                [3, 4],
              ],
              [...bikes, ...ring1, [2, 4], [1, 3]],
              [0, 2],
            ),
            board: [
              { label: 'distance', value: '2', tone: 'green' },
              { label: 'took out', value: '(0,2)', tone: 'pink' },
              { label: 'queue', value: '7 squares', tone: 'teal' },
            ],
          },
          {
            hint: 'Take out (3, 2): it is a worker! Return distance = 2.',
            marks: look(
              [
                [3, 0],
                [0, 1],
                [1, 2],
                [1, 0],
                [2, 3],
                [3, 4],
              ],
              [...bikes, ...ring1, [2, 4], [1, 3], [0, 2]],
              [3, 2],
            ),
            board: [
              { label: 'distance', value: '2', tone: 'green' },
              { label: 'took out', value: '(3,2), a worker', tone: 'pink' },
              { label: 'answer', value: '2', tone: 'pink' },
            ],
            say: { text: 'the first worker out is the nearest', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The closest pair is 2 blocks apart',
      tone: 'pink',
      body: [
        'The ripple from the bike at (2, 1) went down to (3, 1), then right to the worker at (3, 2): [[pink|2 blocks]].',
      ],
      note: 'Answer: 2. The worker at (0, 0) would only be reached in round 3.',
      scene: {
        ...map,
        headline: 'Down 1, right 1',
        cells: campus,
        frames: [
          {
            hint: 'Bike (2, 1) → (3, 1) → worker (3, 2): 2 blocks.',
            marks: [
              ...people,
              { r: 2, c: 1, tone: 'pink', style: 'ring' },
              { r: 3, c: 2, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [2, 1],
                [3, 1],
                [3, 2],
              ],
              tone: 'green',
            },
            board: [{ label: 'answer', value: '2 blocks', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Pairs or squares?',
      title: 'When do ripples pay off?',
      tone: 'purple',
      body: [
        'Both ways scan the whole map once. After that, the pairs cost W × B subtractions, and the ripples at most one visit per square, R × C, however many people there are.',
        'On this map 4 pairs beat 20 squares. But 50 workers and 50 bikes on a 100-square map make 2,500 pairs: on a crowded map the pairs pile up much faster than the squares.',
      ],
      note: 'The ripples also need a visited sheet as big as the map; the pairs need only the two lists.',
      scene: {
        kind: 'growth',
        headline: 'Pairs to compare vs squares to visit',
        rows: [
          { left: 'this map', right: '4 vs 20' },
          { left: '50 + 50 on 100', right: '2,500 vs 100' },
          { left: '500 + 500', right: '250,000 vs 1,000' },
        ],
        mood: 'happy',
        footer: 'Few people: pairs win. A crowded map: ripples win.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loops put every bike in the queue with a tick. Each pass of the outer loop is one round: it takes out exactly layerSize squares, then distance goes up by one.',
      ],
      note: 'A worker is recognised when it is taken out, not when it joins — that keeps distance right.',
      scene: {
        kind: 'code',
        code: "func nearestBikes(grid [][]byte) int {\n\tmaxInt := int(^uint(0) >> 1)\n\tif len(grid) == 0 || len(grid[0]) == 0 {\n\t\treturn maxInt\n\t}\n\trows, columns := len(grid), len(grid[0])\n\tqueue := make([][2]int, 0, rows*columns)\n\tvisited := make([][]bool, rows)\n\tfor row := range visited {\n\t\tvisited[row] = make([]bool, columns)\n\t}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif grid[row][column] == 'X' {\n\t\t\t\tqueue = append(queue, [2]int{row, column})\n\t\t\t\tvisited[row][column] = true\n\t\t\t}\n\t\t}\n\t}\n\tdirections := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}\n\tdistance := 0\n\tfor len(queue) > 0 {\n\t\tlayerSize := len(queue)\n\t\tfor index := 0; index < layerSize; index++ {\n\t\t\tcurrent := queue[0]\n\t\t\tqueue = queue[1:]\n\t\t\tif grid[current[0]][current[1]] == 'Y' {\n\t\t\t\treturn distance\n\t\t\t}\n\t\t\tfor _, direction := range directions {\n\t\t\t\tnextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]\n\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || visited[nextRow][nextColumn] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tvisited[nextRow][nextColumn] = true\n\t\t\t\tqueue = append(queue, [2]int{nextRow, nextColumn})\n\t\t\t}\n\t\t}\n\t\tdistance++\n\t}\n\treturn maxInt\n}\n",
        notes: [
          {
            match: 'maxInt := ',
            note: '“no answer”: the biggest int',
            tone: 'red',
            role: 'setup',
            why: 'If no worker is ever reached, the answer is the largest int, so name it once here.',
          },
          {
            match: 'if len(grid) == 0',
            note: 'an empty map?',
            tone: 'red',
            role: 'guard',
            why: 'With no squares there are no bikes or workers, and grid[0] would not exist.',
          },
          {
            match: 'return maxInt',
            note: 'empty map: no answer',
            tone: 'red',
            role: 'result',
            why: 'An empty map has no worker to reach, the same answer as a map with none.',
          },
          {
            match: 'rows, columns :=',
            note: 'map size: 4 × 5',
            tone: 'blue',
            role: 'setup',
            why: 'Every ripple step checks these edges, so the map is measured once.',
          },
          {
            match: 'queue := make',
            note: 'squares waiting to be taken out',
            tone: 'teal',
            role: 'setup',
            why: 'One shared queue lets every bike ripple outward together, round by round.',
          },
          {
            match: 'visited := make',
            note: 'the visited sheet, as big as the map',
            tone: 'purple',
            role: 'setup',
            why: 'Ticks stop a square from joining the queue twice when two ripples meet.',
          },
          {
            match: 'for row := range visited',
            note: 'one tick row per map row',
            tone: 'purple',
            role: 'loop',
            why: 'Go needs each row of the grid made before it can be ticked.',
          },
          {
            match: 'visited[row] = make',
            note: 'a clean row, no ticks',
            tone: 'purple',
            role: 'setup',
            why: 'Nothing has been reached yet.',
          },
          {
            match: 'for row := 0',
            note: 'every row…',
            tone: 'blue',
            role: 'loop',
            why: 'All bikes must be found before the first ripple goes out.',
          },
          {
            match: 'for column := 0',
            note: '…every square in it',
            tone: 'blue',
            role: 'loop',
            why: 'All 20 squares are checked for a bike.',
          },
          {
            match: "if grid[row][column] == 'X'",
            note: 'every bike…',
            tone: 'orange',
            role: 'branch',
            why: 'Bikes are the sources: starting from all of them at once is what makes this multi-source.',
          },
          {
            match: 'queue = append(queue, [2]int{row',
            note: '…joins the queue at the start',
            tone: 'orange',
            role: 'push',
            why: '(0,4) and (2,1) both start in round 0, so one search covers every bike.',
          },
          {
            match: 'visited[row][column] = true',
            note: 'tick the bike',
            tone: 'purple',
            role: 'store',
            why: 'A bike is already reached, so no ripple should queue it again.',
          },
          {
            match: 'directions := ',
            note: 'down, up, right, left',
            tone: 'blue',
            role: 'setup',
            why: 'Ripples spread one block in each of the four directions.',
          },
          {
            match: 'distance := 0',
            note: 'round 0',
            tone: 'green',
            role: 'setup',
            why: 'The round number is how many blocks the ripples have spread.',
          },
          {
            match: 'for len(queue) > 0',
            note: 'while squares are waiting',
            tone: 'teal',
            role: 'loop',
            why: 'Each turn of this loop is one round of ripples.',
          },
          {
            match: 'layerSize := len(queue)',
            note: 'this round: whoever waits now',
            tone: 'teal',
            role: 'setup',
            why: 'Freezing the size keeps squares added this round for the next round.',
          },
          {
            match: 'for index := 0; index < layerSize',
            note: 'take out this round’s squares',
            tone: 'teal',
            role: 'loop',
            why: 'Only squares that joined before the round began are taken now.',
          },
          {
            match: 'current := queue[0]',
            note: 'take out the front square',
            tone: 'teal',
            role: 'pop',
            why: 'The front square is the oldest, so squares leave in order of distance.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'drop it from the queue',
            tone: 'teal',
            role: 'pop',
            why: 'Slicing off the front leaves the rest in line.',
          },
          {
            match: "if grid[current[0]][current[1]] == 'Y'",
            note: 'a worker? it is the nearest',
            tone: 'green',
            role: 'compare',
            why: 'Rounds go outward in order, so the first worker taken out is the closest to any bike.',
          },
          {
            match: 'return distance',
            note: 'its round = its distance',
            tone: 'green',
            role: 'result',
            why: 'Worker (3,2) comes out in round 2, so the answer is 2 without checking every pair.',
          },
          {
            match: 'for _, direction := range directions',
            note: 'ripple to its four sides',
            tone: 'blue',
            role: 'loop',
            why: 'Each neighbour is one block further from the nearest bike.',
          },
          {
            match: 'nextRow, nextColumn :=',
            note: 'the square that way',
            tone: 'blue',
            role: 'move',
            why: 'Adding the step gives the neighbour to queue.',
          },
          {
            match: 'if nextRow < 0',
            note: 'off the map or ticked: skip',
            tone: 'red',
            role: 'guard',
            why: 'Edges come first so we never read outside the map; ticked squares are already queued.',
          },
          {
            match: 'continue',
            note: 'try the next side',
            tone: 'red',
            role: 'guard',
            why: 'Nothing new on this side.',
          },
          {
            match: 'visited[nextRow][nextColumn] = true',
            note: 'tick it as it joins',
            tone: 'purple',
            role: 'store',
            why: 'Ticking on joining keeps every square in the queue at most once.',
          },
          {
            match: 'queue = append(queue, [2]int{nextRow',
            note: 'join the back of the queue',
            tone: 'teal',
            role: 'push',
            why: 'It waits behind this round, so it is taken out in the next one.',
          },
          {
            match: 'distance++',
            note: 'next round: one block further',
            tone: 'orange',
            role: 'update',
            why: 'A whole round is done, so every square still waiting is one block further out.',
          },
          {
            match: 'return maxInt',
            note: 'no worker anywhere',
            tone: 'red',
            role: 'result',
            why: 'The ripples covered every reachable square without finding a worker.',
          },
        ],
        cost: {
          time: 'each square joins the queue at most once → O(R·C)',
          space: 'the queue and the visited sheet → O(R·C)',
        },
      },
    },
  ],
};

export default spec;
