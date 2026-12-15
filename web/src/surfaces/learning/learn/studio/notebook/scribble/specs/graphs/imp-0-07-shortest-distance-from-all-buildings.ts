import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: grid [[1,0,2,0,1],[0,0,0,0,0],[0,0,1,0,0]] → 7 (lot row 1, col 2).
 * Houses A = (0,0), B = (0,4), C = (2,2); the pond is the 2 at (0,2).
 * Ripple levels and totals traced from the reference BFS.
 */

const e = '';

const map: SpecCell[][] = [
  ['A', e, '~', e, 'B'],
  [e, e, e, e, e],
  [e, e, 'C', e, e],
];

const spec: ScribbleSpec = {
  itemId: 'imp-0-07-shortest-distance-from-all-buildings',
  title: 'How Shortest Distance from All works',
  kicker: 'Three friends, one pond, and the best spot for a treehouse',
  steps: [
    {
      id: 'story',
      label: 'The treehouse',
      title: 'Where should the treehouse go?',
      tone: 'teal',
      body: [
        'Three friends live in houses [[teal|A]], [[teal|B]] and [[teal|C]] on a small grid of lots. There is a [[blue|pond]] you can’t cross.',
        'Build a treehouse on an empty lot so that the **total** number of steps all three friends walk to get there is as small as possible.',
      ],
      note: 'Steps go up, down, left or right, through empty lots only — not through houses or the pond.',
      scene: {
        kind: 'story',
        headline: 'Smallest total walk for all three friends',
        props: [
          { icon: 'house', label: 'Three houses', sub: 'A, B and C', tone: 'teal' },
          { icon: 'water', label: 'A pond', sub: 'no walking here', tone: 'blue' },
          { icon: 'tree', label: 'Treehouse', sub: 'on an empty lot', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'walk', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'go round', tone: 'faint', dashed: true },
        ],
        footer: 'If no lot can reach every house, the answer is −1.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Draw the lots',
      tone: 'blue',
      body: [
        'The grid has 3 rows and 5 columns. Houses are letters, the pond is [[blue|~]], and the 11 blank boxes are empty lots.',
        'Which blank box has the smallest total walk from A, B and C?',
      ],
      note: 'In the code: 0 = empty lot, 1 = house, 2 = pond.',
      scene: {
        kind: 'grid',
        headline: '11 empty lots to choose from',
        cells: map,
        frames: [
          {
            hint: 'Three houses, one pond, eleven empty lots.',
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'fill' },
              { r: 0, c: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Lots or houses?',
      title: 'Walk from every lot, or every house?',
      tone: 'pink',
      body: [
        'One way: stand on each of the 11 lots and search for all three houses. That is **11 searches** of the whole map.',
        'Flip it around: start at each [[orange|house]] and let a ripple spread over the lots, writing steps as it goes. That is only **3 searches**.',
      ],
      note: 'Steps from a house to a lot = steps from that lot to the house. Same walk, either direction.',
      scene: {
        kind: 'cards',
        headline: 'Who should do the walking?',
        cards: [
          {
            title: 'From every lot',
            lines: ['11 lots', 'each searches the map', 'lots of repeat work'],
            value: '11 ×',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'From every house',
            lines: ['3 houses', 'each ripples once', 'add up the steps'],
            value: '3 ×',
            tone: 'orange',
            icon: 'house',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'ripple-a',
      label: 'Ripple from A',
      title: 'Ripple out from house A',
      tone: 'orange',
      body: [
        'Start a ripple at A (this is BFS, breadth-first search). Each ring of the ripple is **one more step**. Every empty lot it touches for the first time gets that step count.',
        'The ripple flows around the pond and the other houses — it can only cross empty lots.',
      ],
      note: 'The first ring that touches a lot is the shortest walk to it.',
      scene: {
        kind: 'grid',
        headline: 'Steps from house A',
        cells: map,
        frames: [
          {
            hint: 'Ring 1: the two lots next to A are 1 step away.',
            values: [
              ['A', 1, '~', e, 'B'],
              [1, e, e, e, e],
              [e, e, 'C', e, e],
            ],
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 0, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Ring 2: two more lots, 2 steps away.',
            values: [
              ['A', 1, '~', e, 'B'],
              [1, 2, e, e, e],
              [2, e, 'C', e, e],
            ],
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Ring 3: the middle lot and the one beside C, 3 steps away.',
            values: [
              ['A', 1, '~', e, 'B'],
              [1, 2, 3, e, e],
              [2, 3, 'C', e, e],
            ],
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Ring 4: the pond and house C block the way, so only one lot is new.',
            values: [
              ['A', 1, '~', e, 'B'],
              [1, 2, 3, 4, e],
              [2, 3, 'C', e, e],
            ],
            marks: [
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'cross' },
            ],
          },
          {
            hint: 'Ring 5: three lots around the right side, 5 steps away.',
            values: [
              ['A', 1, '~', 5, 'B'],
              [1, 2, 3, 4, 5],
              [2, 3, 'C', 5, e],
            ],
            marks: [
              { r: 0, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'Ring 6: the far corner, 6 steps. Ring 7 finds nothing new, so A is done.',
            values: [
              ['A', 1, '~', 5, 'B'],
              [1, 2, 3, 4, 5],
              [2, 3, 'C', 5, 6],
            ],
            marks: [{ r: 2, c: 4, tone: 'orange', style: 'fill' }],
            say: { text: 'every lot now knows its walk from A', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'three-ripples',
      label: 'All three ripples',
      title: 'One ripple per house',
      tone: 'purple',
      body: [
        'Do the same from [[purple|B]] and from [[green|C]]. Each house gets a brand-new ripple with fresh “seen” marks.',
        'Here are the three maps, one under the other: from A on top, then from B, then from C. A lot’s total walk is its three numbers added.',
      ],
      note: 'House C sits in the middle, so its ripple is the shortest: just 3 rings.',
      scene: {
        kind: 'grid',
        headline: 'Steps from A, from B, from C',
        rowLabels: [e, 'A', e, e, 'B', e, e, 'C', e],
        gaps: { rows: [2, 5] },
        cells: [
          ['A', 1, '~', 5, 'B'],
          [1, 2, 3, 4, 5],
          [2, 3, 'C', 5, 6],
          ['A', 5, '~', 1, 'B'],
          [5, 4, 3, 2, 1],
          [6, 5, 'C', 3, 2],
          ['A', 3, '~', 3, 'B'],
          [3, 2, 1, 2, 3],
          [2, 1, 'C', 1, 2],
        ],
        frames: [
          {
            hint: 'Three ripples: from A (top), from B (middle), from C (bottom).',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 4, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, r2: 5, c2: 4, tone: 'purple', style: 'fill' },
              { r: 6, c: 0, r2: 8, c2: 4, tone: 'green', style: 'fill' },
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 3, c: 4, tone: 'purple', style: 'ring' },
              { r: 8, c: 2, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'The middle lot: 3 steps from A, 3 from B, 1 from C. Total 7.',
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 4, c: 2, tone: 'purple', style: 'ring' },
              { r: 7, c: 2, tone: 'green', style: 'ring' },
            ],
            say: { text: '3 + 3 + 1 = 7', tone: 'pink' },
          },
          {
            hint: 'The lot to its left: 2 from A, 4 from B, 2 from C. Total 8.',
            marks: [
              { r: 1, c: 1, tone: 'orange', style: 'ring' },
              { r: 4, c: 1, tone: 'purple', style: 'ring' },
              { r: 7, c: 1, tone: 'green', style: 'ring' },
            ],
            say: { text: '2 + 4 + 2 = 8', tone: 'ink' },
          },
        ],
      },
    },
    {
      id: 'totals',
      label: 'Add as you go',
      title: 'Keep a running total',
      tone: 'green',
      body: [
        'The code doesn’t keep three maps. It keeps one [[green|total]] per lot and adds each ripple’s steps straight in.',
        'It also counts how many houses reached each lot. A lot that some house can’t reach is ruled out.',
      ],
      note: 'Here every lot is reached by all 3 houses, so all 11 lots are in the running.',
      scene: {
        kind: 'grid',
        headline: 'Total steps per lot',
        cells: map,
        frames: [
          {
            hint: 'After A’s ripple, the totals are just A’s steps.',
            values: [
              ['A', 1, '~', 5, 'B'],
              [1, 2, 3, 4, 5],
              [2, 3, 'C', 5, 6],
            ],
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'houses done', value: '1 of 3', tone: 'orange' }],
          },
          {
            hint: 'Add B’s ripple. Funny: the whole middle row becomes 6.',
            values: [
              ['A', 6, '~', 6, 'B'],
              [6, 6, 6, 6, 6],
              [8, 8, 'C', 8, 8],
            ],
            marks: [{ r: 0, c: 4, tone: 'purple', style: 'ring' }],
            board: [{ label: 'houses done', value: '2 of 3', tone: 'purple' }],
          },
          {
            hint: 'Add C’s ripple. The middle lot only gets +1, so it ends lowest: 7.',
            values: [
              ['A', 9, '~', 9, 'B'],
              [9, 8, 7, 8, 9],
              [10, 9, 'C', 9, 10],
            ],
            marks: [
              { r: 2, c: 2, tone: 'green', style: 'ring' },
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'houses done', value: '3 of 3', tone: 'green' },
              { label: 'smallest', value: '7', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Scan the lots reached by all three houses and take the smallest total: [[pink|7]], the lot in the middle of the map.',
        'A walks 3 steps, B walks 3, C walks 1. Nobody has a better spot.',
      ],
      note: 'Answer: 7',
      scene: {
        kind: 'grid',
        headline: 'Build the treehouse here',
        cells: [
          ['A', 9, '~', 9, 'B'],
          [9, 8, 7, 8, 9],
          [10, 9, 'C', 9, 10],
        ],
        frames: [
          {
            hint: 'The middle lot has the smallest total: 7 steps.',
            marks: [
              { r: 1, c: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [1, 2],
              ],
              tone: 'orange',
            },
            board: [{ label: 'answer', value: '7', tone: 'pink' }],
            say: { text: 'A’s route: 3 steps around the pond', tone: 'orange' },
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
        'One BFS per house, ring by ring. totalDist is the running total, reach counts the houses that got there, and the last loop picks the smallest total.',
      ],
      note: 'Each ripple can visit every lot once, and there is one ripple per house.',
      scene: {
        kind: 'code',
        code: 'func shortestDistance(grid [][]int) int {\n\tm, n := len(grid), len(grid[0])\n\ttotalDist := make([][]int, m)\n\treach := make([][]int, m)\n\tfor i := range totalDist {\n\t\ttotalDist[i] = make([]int, n)\n\t\treach[i] = make([]int, n)\n\t}\n\tbuildings := 0\n\tdirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tif grid[r][c] == 1 {\n\t\t\t\tbuildings++\n\t\t\t\tvis := make([][]bool, m)\n\t\t\t\tfor k := range vis {\n\t\t\t\t\tvis[k] = make([]bool, n)\n\t\t\t\t}\n\t\t\t\tq := [][2]int{{r, c}}\n\t\t\t\tvis[r][c] = true\n\t\t\t\tdist := 0\n\t\t\t\tfor len(q) > 0 {\n\t\t\t\t\tdist++\n\t\t\t\t\tsz := len(q)\n\t\t\t\t\tfor s := 0; s < sz; s++ {\n\t\t\t\t\t\tcur := q[0]\n\t\t\t\t\t\tq = q[1:]\n\t\t\t\t\t\tfor _, d := range dirs {\n\t\t\t\t\t\t\tnr, nc := cur[0]+d[0], cur[1]+d[1]\n\t\t\t\t\t\t\tif nr >= 0 && nr < m && nc >= 0 && nc < n && !vis[nr][nc] && grid[nr][nc] == 0 {\n\t\t\t\t\t\t\t\tvis[nr][nc] = true\n\t\t\t\t\t\t\t\ttotalDist[nr][nc] += dist\n\t\t\t\t\t\t\t\treach[nr][nc]++\n\t\t\t\t\t\t\t\tq = append(q, [2]int{nr, nc})\n\t\t\t\t\t\t\t}\n\t\t\t\t\t\t}\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\tres := 1 << 30\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tif grid[r][c] == 0 && reach[r][c] == buildings && totalDist[r][c] < res {\n\t\t\t\tres = totalDist[r][c]\n\t\t\t}\n\t\t}\n\t}\n\tif res == 1<<30 {\n\t\treturn -1\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'm, n := len(grid), len(grid[0])',
            note: '3 rows, 5 columns',
            tone: 'blue',
            role: 'setup',
            why: 'The grid size bounds every ripple step and every scan.',
          },
          {
            match: 'totalDist := make([][]int, m)',
            note: 'running total of steps per lot',
            tone: 'green',
            role: 'setup',
            why: 'One total per lot replaces three separate maps; each ripple adds straight in.',
          },
          {
            match: 'reach := make([][]int, m)',
            note: 'how many houses reached each lot',
            tone: 'purple',
            role: 'setup',
            why: 'A lot only counts if all three houses can walk to it, so we count arrivals.',
          },
          {
            match: 'for i := range totalDist {',
            note: 'one row at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Go needs each row of a 2-D slice made on its own.',
          },
          {
            match: 'totalDist[i] = make([]int, n)',
            note: 'a row of zero totals',
            tone: 'green',
            role: 'setup',
            why: 'Every lot starts with 0 steps walked to it.',
          },
          {
            match: 'reach[i] = make([]int, n)',
            note: 'a row of zero arrivals',
            tone: 'purple',
            role: 'setup',
            why: 'No house has reached any lot yet.',
          },
          {
            match: 'buildings := 0',
            note: 'houses found so far',
            tone: 'teal',
            role: 'setup',
            why: 'At the end a good lot must have been reached this many times.',
          },
          {
            match: 'dirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}',
            note: 'right, left, down, up',
            tone: 'orange',
            role: 'setup',
            why: 'Friends walk one lot at a time in the four grid directions, never diagonally.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'scan every row',
            tone: 'teal',
            role: 'loop',
            why: 'Every house needs its own ripple, so we look for houses everywhere.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: 'and every column',
            tone: 'teal',
            role: 'loop',
            why: 'Together the two loops visit each box once: A, B and C are found in reading order.',
          },
          {
            match: 'if grid[r][c] == 1 {',
            note: 'a house: start a ripple here',
            tone: 'orange',
            role: 'compare',
            why: 'Rippling out from 3 houses beats searching from 11 lots.',
          },
          {
            match: 'buildings++',
            note: 'one more house',
            tone: 'teal',
            role: 'update',
            why: 'Counts A, B and C, so buildings ends at 3.',
          },
          {
            match: 'vis := make([][]bool, m)',
            note: 'fresh “seen” marks for this house',
            tone: 'orange',
            role: 'setup',
            why: 'Each ripple must be able to reach every lot again, so old marks from other houses can’t be reused.',
          },
          {
            match: 'for k := range vis {',
            note: 'a row of marks at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Each row of marks is made on its own.',
          },
          {
            match: 'vis[k] = make([]bool, n)',
            note: 'nothing seen yet',
            tone: 'orange',
            role: 'setup',
            why: 'All false: this ripple has not touched any lot.',
          },
          {
            match: 'q := [][2]int{{r, c}}',
            note: 'the ripple starts at the house',
            tone: 'yellow',
            role: 'setup',
            why: 'The queue holds the edge of the ripple, starting with the house itself.',
          },
          {
            match: 'vis[r][c] = true',
            note: 'the house is seen',
            tone: 'orange',
            role: 'store',
            why: 'Marking the start stops the ripple from flowing back into it.',
          },
          {
            match: 'dist := 0',
            note: 'steps walked so far',
            tone: 'orange',
            role: 'setup',
            why: 'Ring 0 is the house; dist grows by one before each new ring.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while the ripple can still spread',
            tone: 'yellow',
            role: 'loop',
            why: 'The ripple stops when no new empty lot is touched.',
          },
          {
            match: 'dist++',
            note: 'next ring: one more step',
            tone: 'orange',
            role: 'update',
            why: 'Every lot found in this ring is exactly dist steps from the house.',
          },
          {
            match: 'sz := len(q)',
            note: 'lots in the current ring',
            tone: 'orange',
            role: 'setup',
            why: 'Only these lots belong to this ring; lots added now form the next one.',
          },
          {
            match: 'for s := 0; s < sz; s++ {',
            note: 'handle this ring only',
            tone: 'orange',
            role: 'loop',
            why: 'Keeping rings apart is what makes dist the true step count.',
          },
          {
            match: 'cur := q[0]',
            note: 'take the front lot',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out keeps rings in order.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each lot leaves the queue once per ripple.',
          },
          {
            match: 'for _, d := range dirs {',
            note: 'try all four neighbours',
            tone: 'orange',
            role: 'loop',
            why: 'The ripple spreads one lot in each direction.',
          },
          {
            match: 'nr, nc := cur[0]+d[0], cur[1]+d[1]',
            note: 'the neighbour’s row and column',
            tone: 'orange',
            role: 'setup',
            why: 'Moves one box in direction d.',
          },
          {
            match:
              'if nr >= 0 && nr < m && nc >= 0 && nc < n && !vis[nr][nc] && grid[nr][nc] == 0 {',
            note: 'only walk on new, empty lots',
            tone: 'blue',
            role: 'guard',
            why: 'Stay on the map, don’t revisit, and never cross the pond or another house.',
          },
          {
            match: 'vis[nr][nc] = true',
            note: 'seen by this ripple',
            tone: 'orange',
            role: 'store',
            why: 'Marked as it joins the queue, so it gets only its first, shortest step count.',
          },
          {
            match: 'totalDist[nr][nc] += dist',
            note: 'add this house’s steps',
            tone: 'green',
            role: 'update',
            why: 'After all three ripples the middle lot holds 3 + 3 + 1 = 7.',
          },
          {
            match: 'reach[nr][nc]++',
            note: 'one more house got here',
            tone: 'purple',
            role: 'update',
            why: 'A lot reached fewer than 3 times can’t be the treehouse spot.',
          },
          {
            match: 'q = append(q, [2]int{nr, nc})',
            note: 'it joins the next ring',
            tone: 'yellow',
            role: 'push',
            why: 'Its neighbours will be one step further away.',
          },
          {
            match: 'res := 1 << 30',
            note: 'best total so far: huge',
            tone: 'pink',
            role: 'setup',
            why: 'Any real total beats this, and it doubles as the “none found” marker.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'scan every row again',
            tone: 'pink',
            role: 'loop',
            why: 'Now every lot has its total; we look for the smallest.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: 'and every column',
            tone: 'pink',
            role: 'loop',
            why: 'Each lot is checked once.',
          },
          {
            match: 'if grid[r][c] == 0 && reach[r][c] == buildings && totalDist[r][c] < res {',
            note: 'every house reaches it? keep smallest',
            tone: 'pink',
            role: 'compare',
            why: 'Empty, reached by all 3 houses, and better than the best so far.',
          },
          {
            match: 'res = totalDist[r][c]',
            note: 'new best spot',
            tone: 'pink',
            role: 'update',
            why: 'Ends as 7, the lot at row 1, column 2.',
          },
          {
            match: 'if res == 1<<30 {',
            note: 'nothing ever beat the start value?',
            tone: 'red',
            role: 'guard',
            why: 'Still huge means no lot was reachable from every house.',
          },
          {
            match: 'return -1',
            note: 'no lot every house can reach → −1',
            tone: 'red',
            role: 'result',
            why: '−1 is the problem’s answer when no treehouse spot works.',
          },
          {
            match: 'return res',
            note: 'the smallest total walk: 7',
            tone: 'pink',
            role: 'result',
            why: 'Only lots every house reached took part, so 7 is the best spot all three friends can walk to.',
          },
        ],
        cost: {
          time: 'one ripple over the map per house → O(B · m · n)',
          space: 'totals, reach counts and a queue → O(m · n)',
        },
      },
    },
  ],
};

export default spec;
