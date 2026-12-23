import { requireGraphGridProblem } from '../problems/sceneGraphGridProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const BINARY_MATRIX_MOTIFS = [
  'generated-neighbour',
  'visited-on-push',
  'level-count',
  'eight-neighbours',
] as const satisfies readonly SceneMotifId[];

const ELIMINATION_MOTIFS = [
  'state-tuple',
  'implicit-node',
  'visited-on-push',
  'level-count',
] as const satisfies readonly SceneMotifId[];

const ROBOT_ROOM_MOTIFS = [
  'relative-heading',
  'path-stack',
  'implicit-node',
  'generated-neighbour',
] as const satisfies readonly SceneMotifId[];

const ALL_BUILDINGS_MOTIFS = [
  'multi-source-sum',
  'reach-count-gate',
  'level-count',
  'grid-scan',
] as const satisfies readonly SceneMotifId[];

const RISING_WATER_MOTIFS = [
  'bottleneck-cost',
  'priority-frontier',
  'nearest-first-pop',
  'time-ordered-edges',
] as const satisfies readonly SceneMotifId[];

export const GRAPH_GRID_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireGraphGridProblem('imp-12-shortest-path-in-binary-matrix'),
    eyebrow: 'Diagonals are edges too',
    method: 'BFS · eight offsets, stamped on push',
    accent: 'amber',
    requiredMotifIds: BINARY_MATRIX_MOTIFS,
    samples: [
      {
        id: 'bin-matrix-eight-doors',
        title: 'Eight Doors Out',
        trigger: 'Diagonal too — max, not sum',
        story:
          'Standing on (0,1) of [[0,0,0],[1,1,0],[1,1,0]], the search writes out all eight offsets, finds (1,0) and (1,1) blocked, and steps diagonally onto (1,2) — one hop that a four-way flood would have needed two for.',
        art: drawn({
          archetype: 'islands',
          caption: 'the diagonal is one hop',
          // 1 is a clear cell, 0 is a blocked one — the walkable land of this map.
          values: [1, 1, 1, 0, 0, 1, 0, 0, 1],
          labels: ['00', '01', '02', '10', '11', '12', '20', '21', '22'],
          columns: 3,
          // The four cells the winning route stands on.
          marks: [0, 1, 5, 8],
          focus: 1,
          band: { label: '(0,1) → (1,2) is a single diagonal edge' },
          note: '4 cells',
        }),
        motifIds: [...BINARY_MATRIX_MOTIFS, 'implicit-node', 'open-frontier'],
      },
      {
        id: 'bin-matrix-knots-in-the-rope',
        title: 'Knots In The Rope',
        trigger: 'Depth of the pop is the answer',
        story:
          'The frontier leaves (0,0) alone at length one, (0,1) alone at two, (0,2) and (1,2) together at three, and (2,2) at four, so the exit is answered the first time it is stamped and never revisited.',
        art: drawn({
          archetype: 'layers',
          caption: 'one knot per length',
          // The cells of the 3×3 map, in the order BFS stamps them.
          values: [0, 1, 2, 12, 22],
          labels: ['(0,0)', '(0,1)', '(0,2)', '(1,2)', '(2,2)'],
          // Four frontiers: 1, 1, 2 and 1 cell wide.
          secondary: [1, 1, 2, 1],
          secondaryLabels: ['len 1', 'len 2', 'len 3', 'len 4'],
          marks: [0, 1, 2, 3],
          focus: 4,
          band: { label: 'the exit is stamped once, at length 4' },
          note: 'answer 4',
        }),
        motifIds: [...BINARY_MATRIX_MOTIFS, 'station-stamp', 'open-frontier'],
      },
      {
        id: 'bin-matrix-moves-not-cells',
        title: 'Moves Not Cells',
        trigger: 'Seed at 1 — the start is a cell',
        story:
          'The route (0,0), (0,1), (1,2), (2,2) makes three moves and stands on four cells, so a search seeded at length zero hands back 3 while the statement is asking for 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'three moves, four cells',
          // The running length as the route is walked, counting cells.
          values: [1, 2, 3, 4],
          labels: ['(0,0)', '(0,1)', '(1,2)', '(2,2)'],
          marks: [3],
          cursors: [
            { at: 0, label: 'already 1', tone: 'left', step: 0 },
            { at: 3, label: 'answer 4', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 3, label: 'seeding at 0 answers 3' },
          note: 'off by one',
        }),
        motifIds: [...BINARY_MATRIX_MOTIFS, 'station-stamp'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-11-shortest-path-in-a-grid-with-obstacles-eliminati'),
    eyebrow: 'The budget is part of the node',
    method: 'BFS · (row, column, walls left)',
    accent: 'ice',
    requiredMotifIds: ELIMINATION_MOTIFS,
    samples: [
      {
        id: 'elim-grid-two-boards',
        title: 'Two Boards',
        trigger: 'Same square, different budget',
        story:
          'With k = 1 the search runs over two stacked copies of the 5 × 3 map — a full board at budget one and its twin at budget zero — and breaking a wall is the only move that drops from the upper board to the lower one.',
        art: drawn({
          archetype: 'modes',
          caption: 'one board per budget',
          // Fifteen cells on each board: the same map, twice.
          values: [15, 15],
          labels: ['board k = 1', 'board k = 0'],
          secondaryLabels: ['break a wall'],
          marks: [0],
          focus: 0,
          band: { label: 'one cell, two nodes' },
          note: '30 states',
        }),
        motifIds: [...ELIMINATION_MOTIFS, 'clone-mirror', 'generated-neighbour'],
      },
      {
        id: 'elim-grid-straight-down',
        title: 'Straight Down',
        trigger: 'One wall bought the straight line',
        story:
          'On [[0,0,0],[1,1,0],[0,0,0],[0,1,1],[0,0,0]] one route spends the single elimination on (1,0), which buys the whole left column, and reaches (4,2) in six moves — exactly the Manhattan count, so no route can be shorter.',
        art: drawn({
          archetype: 'islands',
          caption: 'six moves, one wall',
          // 1 is clear, 0 is an obstacle; the map is 3 wide and 5 tall.
          values: [1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1],
          labels: ['S', '', '', 'k−1', '', '', '', '', '', '', '', '', '', '', 'E'],
          columns: 3,
          // Every clear cell the route stands on; index 3 is the wall it pays for.
          marks: [0, 6, 9, 12, 13, 14],
          focus: 3,
          band: { label: 'walls cost budget, never extra moves' },
          note: '6 = 4 + 2',
        }),
        motifIds: [...ELIMINATION_MOTIFS, 'manhattan-steps'],
      },
      {
        id: 'elim-grid-one-stamp-per-cell',
        title: 'One Stamp Per Cell',
        trigger: 'Stamp the triple, not the square',
        story:
          'On [[0,0],[1,0],[0,0],[1,1],[0,1],[0,0]] with k = 1 the route that breaks (1,0) reaches (2,0) two moves in and stamps it, the clean route needs four moves to get there and is discarded, and the wall at (3,0), the only way down one elimination can buy, is left with nothing to spend.',
        art: drawn({
          archetype: 'grid',
          caption: 'two arrivals, one stamp',
          // The 6×2 map (1 is a wall); labels give the move at which a per-cell stamp lands.
          values: [0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 0],
          labels: ['S', 'd1', '▩ k0', 'd2', 'd2 k0', 'd3', '▩', '▩', '', '▩', '', 'E'],
          columns: 2,
          marks: [4],
          // The two arrivals that both want to stamp (2,0): one holds k = 1, one does not.
          secondaryMarks: [2, 5],
          focus: 4,
          band: { label: 'the k = 1 arrival is thrown away here' },
          note: 'answers −1, truth 8',
        }),
        motifIds: [...ELIMINATION_MOTIFS, 'station-stamp'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-13-robot-room-cleaner'),
    eyebrow: 'A robot with no coordinates',
    method: 'DFS · offsets from home, facing restored',
    accent: 'amber',
    requiredMotifIds: ROBOT_ROOM_MOTIFS,
    samples: [
      {
        id: 'robot-room-home-is-zero',
        title: 'Home Is Zero',
        trigger: 'Key the set by offset from the start',
        story:
          'Dropped at [1,0] of [[1,1,1],[1,0,1],[1,1,1]] the robot calls that square (0,0), so the row above becomes (−1,0), (−1,1), (−1,2) and the blocked center is simply the offset move() refuses to hand over.',
        art: drawn({
          archetype: 'islands',
          caption: 'home is (0, 0)',
          // 1 is an open cell, 0 is the blocked centre of the ring room.
          values: [1, 1, 1, 1, 0, 1, 1, 1, 1],
          labels: ['−1,0', '−1,1', '−1,2', '0,0', 'wall', '0,2', '1,0', '1,1', '1,2'],
          columns: 3,
          marks: [3],
          focus: 3,
          band: { label: 'the robot never learns it started at [1,0]' },
          note: '8 offsets',
        }),
        motifIds: [...ROBOT_ROOM_MOTIFS, 'seen-set'],
      },
      {
        id: 'robot-room-breadcrumb-rope',
        title: 'Breadcrumb Rope',
        trigger: 'Dead end? Turn, move, turn back',
        story:
          'From [2,0] of the second room the walk hangs (0,0), (−1,0), (−2,0) and (−2,1) on the rope, and when (−2,1) has no unvisited heading left the robot turns 180°, moves one square back to (−2,0) and turns 180° again, so the caller resumes facing exactly as it was.',
        art: drawn({
          archetype: 'chain',
          caption: 'the rope pays out and back',
          // Depth of each frame on the recursion stack.
          values: [0, 1, 2, 3],
          labels: ['0,0', '−1,0', '−2,0', '−2,1'],
          marks: [0, 1, 2],
          // The link being retraced right now.
          secondaryMarks: [2],
          focus: 3,
          cursors: [{ at: 3, label: 'dead end', tone: 'pivot' }],
          band: { label: 'turn 180 · move · turn 180' },
          note: 'depth 3',
        }),
        motifIds: [...ROBOT_ROOM_MOTIFS, 'undo-step', 'board-restore'],
      },
      {
        id: 'robot-room-crooked-compass',
        title: 'Crooked Compass',
        trigger: 'Move back is not enough — turn back',
        story:
          'The step back turns 180° and moves one square, so the robot lands on the parent cell facing backwards, and with the two restoring turns skipped every heading the parent reaches for next runs the opposite way: the second room ends with 4 of its 9 cells cleaned.',
        art: drawn({
          archetype: 'modes',
          caption: 'the compass left crooked',
          // Heading indices in the fixed order up, right, down, left.
          values: [0, 2],
          labels: ['parent: up', 'robot: down'],
          secondaryLabels: ['no turns back'],
          marks: [1],
          focus: 1,
          band: { label: 'every later heading comes out reversed' },
          note: '4 of 9',
        }),
        motifIds: [...ROBOT_ROOM_MOTIFS, 'board-restore'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-0-07-shortest-distance-from-all-buildings'),
    eyebrow: 'Every building, or nothing',
    method: 'BFS per building · sum board plus reach board',
    accent: 'ice',
    requiredMotifIds: ALL_BUILDINGS_MOTIFS,
    samples: [
      {
        id: 'all-buildings-one-flood-each',
        title: 'One Flood Each',
        trigger: 'Start at the buildings, not the empties',
        story:
          'The building at (2,2) of [[1,0,2,0,1],[0,0,0,0,0],[0,0,1,0,0]] floods outward and reaches (1,2), (2,1) and (2,3) at one hop, four more cells at two, and four more at three, adding each hop count straight into that cell’s running total.',
        art: drawn({
          archetype: 'layers',
          caption: 'one building, one flood',
          // The eleven empty cells, in the order this building's BFS reaches them.
          values: [12, 21, 23, 11, 13, 20, 24, 1, 10, 3, 14],
          labels: [
            '(1,2)',
            '(2,1)',
            '(2,3)',
            '(1,1)',
            '(1,3)',
            '(2,0)',
            '(2,4)',
            '(0,1)',
            '(1,0)',
            '(0,3)',
            '(1,4)',
          ],
          // Three frontiers: 3, then 4, then 4 cells.
          secondary: [3, 4, 4],
          secondaryLabels: ['+1', '+2', '+3'],
          marks: [1, 2],
          focus: 0,
          band: { label: 'this flood adds 1 to total[1][2]' },
          note: 'building 3 of 3',
        }),
        motifIds: [...ALL_BUILDINGS_MOTIFS, 'open-frontier', 'visited-on-push'],
      },
      {
        id: 'all-buildings-summed-board',
        title: 'The Summed Board',
        trigger: 'Min over cells all three floods touched',
        story:
          'Three floods later the board reads 9, 8, 7, 8, 9 across the middle row, and (1,2) wins at seven because it sits three from (0,0), three from (0,4) and one from (2,2) with every building accounted for.',
        art: drawn({
          archetype: 'grid',
          caption: 'sum every flood in',
          // total[r][c] for each cell; buildings and the obstacle hold no total.
          values: [0, 9, 0, 9, 0, 9, 8, 7, 8, 9, 10, 9, 0, 9, 10],
          labels: ['B', '9', '▩', '9', 'B', '9', '8', '7', '8', '9', '10', '9', 'B', '9', '10'],
          columns: 5,
          marks: [7],
          // The three buildings whose hop counts were summed into the winner.
          secondaryMarks: [0, 4, 12],
          focus: 7,
          band: { label: '3 + 3 + 1 = 7, reach 3 of 3' },
          note: 'min at (1,2)',
        }),
        motifIds: [...ALL_BUILDINGS_MOTIFS, 'station-stamp'],
      },
      {
        id: 'all-buildings-sealed-pocket',
        title: 'Sealed Pocket',
        trigger: 'Small total, but who reached it?',
        story:
          'In [[1,0,2],[2,2,2],[2,0,1]] the empty cell (0,1) sits one hop from the top building and behind a solid row of obstacles from the bottom one, so its total of 1 looks like a winner until the reach counter reads 1 of 2.',
        art: drawn({
          archetype: 'islands',
          caption: 'a wall the sum hides',
          // 1 marks a cell the search can occupy; 0 is the sealed row of obstacles.
          values: [1, 1, 0, 0, 0, 0, 0, 1, 1],
          labels: ['B', '1 · 1/2', '▩', '▩', '▩', '▩', '▩', '1 · 1/2', 'B'],
          columns: 3,
          marks: [1, 7],
          focus: 1,
          band: { label: 'reach 1 of 2 — no cell qualifies' },
          note: '−1, not 1',
        }),
        motifIds: [...ALL_BUILDINGS_MOTIFS, 'flood-sink', 'seen-set'],
      },
    ],
  },
  {
    problem: requireGraphGridProblem('imp-5-swim-in-rising-water'),
    eyebrow: 'A path costs its worst tile',
    method: 'Min-heap on elevation · answer is the max popped',
    accent: 'amber',
    requiredMotifIds: RISING_WATER_MOTIFS,
    samples: [
      {
        id: 'rising-water-lowest-tile-pops',
        title: 'Lowest Tile Pops',
        trigger: 'Order by height, not by hops',
        story:
          'After the swimmer has taken 0, 1, 2, 3, 4 and 5 along the top of the 5 × 5 spiral, the frontier holds 16, 21, 22, 23 and 24, and the heap hands out 16 first even though 24, 23, 22 and 21 were all queued before it.',
        art: drawn({
          archetype: 'heap',
          caption: 'lowest tile, not nearest',
          // The frontier's elevations, root first.
          values: [16, 21, 22, 23, 24],
          labels: ['16', '21', '22', '23', '24'],
          marks: [0],
          // The last three tiles already settled behind the waterline.
          secondary: [3, 4, 5],
          secondaryLabels: ['3', '4', '5'],
          cursors: [{ at: 0, label: 'pops next', tone: 'read' }],
          band: { label: 'waterline 5' },
          note: 'next: 16',
        }),
        motifIds: [...RISING_WATER_MOTIFS, 'tentative-distance', 'nonnegative-tracks'],
      },
      {
        id: 'rising-water-cheapest-wall',
        title: 'The Cheapest Wall',
        trigger: 'Which wall is lowest to cross?',
        story:
          'To leave the top strip of the 5 × 5 spiral the swimmer must cross one of 24, 23, 22, 21 or 16, and because the cost of the whole swim is its single worst tile, the answer settles at 16 the moment the water reaches that wall.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the cheapest wall wins',
          // The five tiles that seal the top strip off from the rest of the grid.
          values: [24, 23, 22, 21, 16],
          labels: ['(1,0)', '(1,1)', '(1,2)', '(1,3)', '(2,4)'],
          marks: [4],
          water: { from: 0, to: 4, level: 16 },
          bandFit: 'enclose',
          band: { from: 4, to: 4, label: 'answer 16' },
          note: 'max, not sum',
        }),
        motifIds: [...RISING_WATER_MOTIFS, 'settled-distance', 'limiting-wall'],
      },
      {
        id: 'rising-water-last-tile-counts',
        title: 'The Last Tile Counts',
        trigger: 'Fold in the tile you land on',
        story:
          'On [[0,2],[1,3]] the route 0 → 1 → 3 has a running maximum of 1 right up to the push of the corner, so a search that returns at the push answers 1 while the swimmer is still standing in front of the tile 3.',
        art: drawn({
          archetype: 'grid',
          caption: 'the arrival tile counts',
          // Elevations of the 2×2 grid, row-major.
          values: [0, 2, 1, 3],
          columns: 2,
          marks: [0, 2],
          // The cell the route steps off when it reaches the corner.
          secondaryMarks: [2],
          focus: 3,
          band: { label: 'max(0, 1) = 1, but you must stand on 3' },
          note: 'answers 1, truth 3',
        }),
        motifIds: [...RISING_WATER_MOTIFS, 'settled-distance', 'implicit-node'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
