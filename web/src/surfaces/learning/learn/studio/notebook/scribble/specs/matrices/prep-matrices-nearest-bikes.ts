import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: grid ["Y...X", ".....", ".X...", "..Y.."]
 *   workers (Y) at (0,0) (3,2); bikes (X) at (0,4) (2,1)   → 2.
 *
 * Instrumented trace (pythonSolution, same as the Go; best starts at the biggest int):
 *   bikes [(0,4), (2,1)]  workers [(0,0), (3,2)]
 *   (0,0)-(0,4): 0 + 4 = 4 → best 4
 *   (0,0)-(2,1): 2 + 1 = 3 → best 3
 *   (3,2)-(0,4): 3 + 2 = 5 → skip, best 3
 *   (3,2)-(2,1): 1 + 1 = 2 → best 2
 *   → 2
 */

const campus = [
  ['Y', '.', '.', '.', 'X'],
  ['.', '.', '.', '.', '.'],
  ['.', 'X', '.', '.', '.'],
  ['.', '.', 'Y', '.', '.'],
];

const map: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
  cells: campus,
};

const people = [
  { r: 0, c: 0, tone: 'blue' as const, style: 'fill' as const },
  { r: 3, c: 2, tone: 'blue' as const, style: 'fill' as const },
  { r: 0, c: 4, tone: 'orange' as const, style: 'fill' as const },
  { r: 2, c: 1, tone: 'orange' as const, style: 'fill' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-nearest-bikes',
  title: 'How Nearest Bikes works',
  kicker: 'Two workers, two bikes, and a ruler that only measures in blocks',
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
        footer: 'Distance = |rows apart| + |columns apart|.',
      },
    },
    {
      id: 'blocks',
      label: 'Counting blocks',
      title: 'How far is a bike?',
      tone: 'blue',
      body: [
        'From the worker at (0, 0) to the bike at (2, 1): [[purple|2 rows down]] and [[green|1 column across]]. That is 3 blocks.',
        'The route does not matter. Any way that never walks backwards takes the same 3 blocks, so we never need to walk it: just **subtract**.',
      ],
      note: 'This is called the Manhattan distance, after the city’s grid of streets.',
      scene: {
        ...map,
        headline: 'Rows apart + columns apart',
        frames: [
          {
            hint: 'Down 2 rows, then across 1 column: 2 + 1 = 3 blocks.',
            marks: people,
            path: {
              cells: [
                [0, 0],
                [2, 0],
                [2, 1],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'rows apart', value: '2', tone: 'purple' },
              { label: 'cols apart', value: '1', tone: 'green' },
              { label: 'walk', value: '3 blocks', tone: 'pink' },
            ],
          },
          {
            hint: 'Across first, then down: still 1 + 2 = 3 blocks.',
            marks: people,
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [2, 1],
              ],
              tone: 'green',
            },
            board: [
              { label: 'rows apart', value: '2', tone: 'purple' },
              { label: 'cols apart', value: '1', tone: 'green' },
              { label: 'walk', value: '3 blocks', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-or-subtract',
      label: 'Walk or subtract?',
      title: 'Search the map, or just subtract?',
      tone: 'pink',
      body: [
        'One idea: from each worker, explore the map square by square until a bike turns up. That visits lots of empty squares.',
        'Since a walk is just rows apart + columns apart, it is quicker to [[green|list the workers and the bikes]] and compare **every pair** with a subtraction.',
      ],
      note: '2 workers × 2 bikes = 4 pairs to compare.',
      scene: {
        kind: 'cards',
        headline: 'Walking squares vs subtracting',
        cards: [
          {
            title: 'Explore the map',
            lines: ['spread out from a worker', 'one square at a time', 'many empty squares'],
            value: 'slow ✗',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Every pair',
            lines: ['list workers and bikes', 'rows apart + cols apart', 'keep the smallest'],
            value: '4 pairs ✓',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'lists',
      label: 'Make two lists',
      title: 'Scan the map into two lists',
      tone: 'orange',
      body: [
        'Scan row by row. Every [[orange|X]] goes on the bike list, every [[blue|Y]] on the worker list. Dots are skipped.',
      ],
      note: 'Both lists come out in scan order: top row first, left to right.',
      scene: {
        ...map,
        headline: 'Scan order: row 0, then row 1, …',
        frames: [
          {
            hint: 'Row 0: a worker at (0, 0), a bike at (0, 4). Row 2: a bike. Row 3: a worker.',
            marks: people,
            board: [
              { label: 'workers', value: '(0,0) (3,2)', tone: 'blue' },
              { label: 'bikes', value: '(0,4) (2,1)', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Compare every pair',
      title: 'Every worker against every bike',
      tone: 'green',
      body: [
        'Keep a [[pink|best]] that starts huge. For each worker, for each bike, work out the walk. If it is **smaller** than the best, it becomes the new best.',
      ],
      note: 'The code starts best at the biggest int there is, so the first pair always wins.',
      scene: {
        ...map,
        headline: 'One worker-bike pair per move',
        frames: [
          {
            hint: 'Before any pair: best starts as the biggest number there is.',
            marks: people,
            board: [{ label: 'best', value: '∞', tone: 'pink' }],
          },
          {
            hint: 'Worker (0, 0), bike (0, 4): 0 rows + 4 columns = 4. Smaller than ∞: best 4.',
            marks: [
              ...people,
              { r: 0, c: 0, tone: 'blue', style: 'ring' },
              { r: 0, c: 4, tone: 'orange', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 4],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'walk', value: '0 + 4 = 4', tone: 'purple' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Worker (0, 0), bike (2, 1): 2 + 1 = 3. Smaller than 4: best 3.',
            marks: [
              ...people,
              { r: 0, c: 0, tone: 'blue', style: 'ring' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [2, 0],
                [2, 1],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'walk', value: '2 + 1 = 3', tone: 'purple' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Worker (3, 2), bike (0, 4): 3 + 2 = 5. Not smaller than 3: skip it.',
            marks: [
              ...people,
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
              { r: 0, c: 4, tone: 'orange', style: 'ring' },
            ],
            path: {
              cells: [
                [3, 2],
                [0, 2],
                [0, 4],
              ],
              tone: 'red',
            },
            board: [
              { label: 'walk', value: '3 + 2 = 5', tone: 'red' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Worker (3, 2), bike (2, 1): 1 + 1 = 2. Smaller than 3: best 2.',
            marks: [
              ...people,
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
            ],
            path: {
              cells: [
                [3, 2],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            board: [
              { label: 'walk', value: '1 + 1 = 2', tone: 'green' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
            say: { text: 'all 4 pairs compared', tone: 'green' },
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
        'The worker at (3, 2) is just [[pink|2 blocks]] from the bike at (2, 1): one row up, one column left.',
      ],
      note: 'Answer: 2. The worker at (0, 0) is 3 blocks from its nearest bike.',
      scene: {
        ...map,
        headline: 'Up 1, left 1',
        frames: [
          {
            hint: 'Up 1 row and left 1 column: 2 blocks.',
            marks: [
              ...people,
              { r: 3, c: 2, tone: 'pink', style: 'ring' },
              { r: 2, c: 1, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [3, 2],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            board: [{ label: 'answer', value: '2 blocks', tone: 'pink' }],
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
        'The first loops scan the map into two lists. The last two loops compare every worker with every bike, using a tiny helper that adds the rows apart and the columns apart.',
      ],
      note: 'absInt turns a negative difference positive: 2 − 3 = −1 becomes 1.',
      scene: {
        kind: 'code',
        code: "type Position struct {\n\tR, C int\n}\n\nfunc absInt(x int) int {\n\tif x < 0 {\n\t\treturn -x\n\t}\n\treturn x\n}\n\nfunc manhattan(a, b Position) int {\n\treturn absInt(a.R-b.R) + absInt(a.C-b.C)\n}\n\nfunc nearestBikes(grid [][]byte) int {\n\tm, n := len(grid), len(grid[0])\n\tvar bikes, workers []Position\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tswitch grid[r][c] {\n\t\t\tcase 'X':\n\t\t\t\tbikes = append(bikes, Position{r, c})\n\t\t\tcase 'Y':\n\t\t\t\tworkers = append(workers, Position{r, c})\n\t\t\t}\n\t\t}\n\t}\n\tbest := int(^uint(0) >> 1)\n\tfor _, w := range workers {\n\t\tfor _, b := range bikes {\n\t\t\tif d := manhattan(w, b); d < best {\n\t\t\t\tbest = d\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n",
        notes: [
          {
            match: 'if x < 0',
            note: 'a negative difference?',
            tone: 'purple',
            role: 'compare',
            why: 'Worker minus bike gives −2 when the bike is lower, like (2, 1) from (0, 0); distance is never negative.',
          },
          {
            match: 'return -x',
            note: 'flip it to positive',
            tone: 'purple',
            role: 'result',
            why: 'Blocks walked count the same in either direction.',
          },
          {
            match: 'return x',
            note: 'already positive',
            tone: 'purple',
            role: 'result',
            why: 'A non-negative difference is already the distance.',
          },
          {
            match: 'return absInt(a.R-b.R) + absInt(a.C-b.C)',
            note: 'rows apart + columns apart',
            tone: 'purple',
            role: 'result',
            why: 'Any route that never walks backwards takes the same blocks, so we just subtract.',
          },
          {
            match: 'm, n := len(grid)',
            note: 'map size',
            tone: 'teal',
            role: 'setup',
            why: 'The scan walks every square of the 4 × 5 map.',
          },
          {
            match: 'var bikes, workers []Position',
            note: 'two empty lists',
            tone: 'teal',
            role: 'setup',
            why: 'Listing first means the pair loops never look at empty squares.',
          },
          {
            match: 'for r := 0; r < m',
            note: 'scan row by row…',
            tone: 'teal',
            role: 'loop',
            why: 'Every square is visited once to fill the lists.',
          },
          {
            match: 'for c := 0; c < n',
            note: '…square by square',
            tone: 'teal',
            role: 'loop',
            why: 'Left to right inside a row.',
          },
          {
            match: 'switch grid[r][c]',
            note: 'what is on this square?',
            tone: 'teal',
            role: 'branch',
            why: 'A square is a bike, a worker, or a dot that is skipped.',
          },
          {
            match: "case 'X'",
            note: 'a bike: onto the bike list',
            tone: 'orange',
            role: 'branch',
            why: 'Bikes at (0, 4) and (2, 1).',
          },
          {
            match: 'bikes = append(bikes, Position{r, c})',
            note: 'remember where the bike is',
            tone: 'orange',
            role: 'push',
            why: 'Only the spot matters for measuring.',
          },
          {
            match: "case 'Y'",
            note: 'a worker: onto the worker list',
            tone: 'blue',
            role: 'branch',
            why: 'Workers at (0, 0) and (3, 2).',
          },
          {
            match: 'workers = append(workers, Position{r, c})',
            note: 'remember where the worker is',
            tone: 'blue',
            role: 'push',
            why: 'Each worker will be measured against every bike.',
          },
          {
            match: 'best := int(^uint(0) >> 1)',
            note: 'start at the biggest int: "∞"',
            tone: 'pink',
            role: 'setup',
            why: 'Any real walk is smaller, so the first pair always becomes the best.',
          },
          {
            match: 'for _, w := range workers',
            note: 'every worker…',
            tone: 'blue',
            role: 'loop',
            why: 'The closest pair could involve any worker.',
          },
          {
            match: 'for _, b := range bikes',
            note: '…against every bike',
            tone: 'orange',
            role: 'loop',
            why: '2 workers × 2 bikes = 4 subtractions.',
          },
          {
            match: 'if d := manhattan(w, b); d < best',
            note: 'smaller than the best? keep it',
            tone: 'green',
            role: 'compare',
            why: 'Walks 4, 3, 5, 2: best goes 4 → 3, skips 5, then 2.',
          },
          {
            match: 'best = d',
            note: 'new shortest walk',
            tone: 'pink',
            role: 'update',
            why: 'Ends at 2: (3, 2) to (2, 1).',
          },
          {
            match: 'return best',
            note: 'shortest walk: 2 blocks',
            tone: 'pink',
            role: 'result',
            why: 'One row up, one column left.',
          },
        ],
        cost: {
          time: 'scan m × n squares, then W × B pairs → O(m·n + W·B)',
          space: 'the two lists → O(W + B)',
        },
      },
    },
  ],
};

export default spec;
