import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-matrices-nearest-bikes/multi-source-bfsPart2';
import type { Marks } from '../_parts/prep-matrices-nearest-bikes/multi-source-bfsShared';
import {
  bikes,
  campus,
  look,
  map,
  people,
  ring1,
  ring2,
  round2,
} from '../_parts/prep-matrices-nearest-bikes/multi-source-bfsShared';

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
    ...stepsPart2,
  ],
};

export default spec;
