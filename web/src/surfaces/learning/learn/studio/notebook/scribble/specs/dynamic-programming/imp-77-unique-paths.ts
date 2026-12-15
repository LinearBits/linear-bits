import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: m = 3 rows, n = 4 columns → 10 paths. */

const empty = '';
const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
};

const spec: ScribbleSpec = {
  itemId: 'imp-77-unique-paths',
  title: 'How Unique Paths works',
  kicker: 'A robot, a 3 × 4 city, and only two moves: right or down',
  steps: [
    {
      id: 'story',
      label: 'The robot',
      title: 'Get the robot home',
      tone: 'teal',
      body: [
        'A delivery [[teal|robot]] starts in the top-left block of a city that is 3 blocks tall and 4 blocks wide.',
        'It can only roll [[orange|right]] or [[orange|down]]. How many different routes reach the [[pink|charger]] in the bottom-right?',
      ],
      note: 'Every route is 2 downs and 3 rights, in some order.',
      scene: {
        kind: 'story',
        headline: 'How many routes to the charger?',
        props: [
          { icon: 'robot', label: 'Robot', sub: 'top-left', tone: 'teal' },
          { icon: 'map', label: '3 × 4 city', sub: 'only → or ↓', tone: 'orange' },
          { icon: 'bulb', label: 'Charger', sub: 'bottom-right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the routes — don’t draw them all.',
      },
    },
    {
      id: 'too-many',
      label: 'Drawing them all',
      title: 'Drawing every route?',
      tone: 'pink',
      body: [
        'For a 3 × 4 city you could draw all 10 routes. But the count explodes as the city grows.',
        'A 20 × 20 city has over **35 billion** routes. No one is drawing those.',
      ],
      note: 'Count, don’t list.',
      scene: {
        kind: 'growth',
        headline: 'Routes as the city grows',
        icon: 'robot',
        rows: [
          { left: '3 × 4', right: '10 routes' },
          { left: '10 × 10', right: '48,620 routes' },
          { left: '20 × 20', right: '35,345,263,800' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'idea',
      label: 'Above + left',
      title: 'Above + left',
      tone: 'orange',
      body: [
        'The robot can only arrive at a block from the block [[blue|above]] or the block to the [[green|left]].',
        'So the routes to any block = routes to the block above **+** routes to the block on the left.',
      ],
      note: 'ways(here) = ways(above) + ways(left)',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Two ways in: from above, from the left',
        cells: [
          [1, 1, 1, 1],
          [1, 2, '?', empty],
          [1, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Block (row 1, col 2): 1 route from above + 2 routes from the left = 3.',
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 2], tone: 'green' },
            ],
            say: { text: '1 + 2 = 3 routes', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the city',
      title: 'Fill the city block by block',
      tone: 'green',
      body: [
        'The top row and the left column have exactly [[green|1 route]] each — straight across, or straight down.',
        'Then fill every other block, row by row, adding the number above and the number on the left.',
      ],
      note: 'Each block uses numbers already written — nothing is ever counted twice.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Each block = above + left',
        cells: [
          [1, 1, 1, 1],
          [1, empty, empty, empty],
          [1, empty, empty, empty],
        ],
        frames: [
          {
            hint: 'Edges first: one straight route to every block on the top row and left column.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Block (1, 1): 1 from above + 1 from the left = 2.',
            values: [
              [1, 1, 1, 1],
              [1, 2, empty, empty],
              [1, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 1, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'blue' },
              { from: [1, 0], to: [1, 1], tone: 'green' },
            ],
          },
          {
            hint: 'Block (1, 2): 1 + 2 = 3.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, empty],
              [1, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 2, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'blue' },
              { from: [1, 1], to: [1, 2], tone: 'green' },
            ],
          },
          {
            hint: 'Block (1, 3): 1 + 3 = 4.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, 4],
              [1, empty, empty, empty],
            ],
            marks: [{ r: 1, c: 3, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [0, 3], to: [1, 3], tone: 'blue' },
              { from: [1, 2], to: [1, 3], tone: 'green' },
            ],
          },
          {
            hint: 'Next row. Block (2, 1): 2 from above + 1 from the left = 3.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, 4],
              [1, 3, empty, empty],
            ],
            marks: [{ r: 2, c: 1, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [1, 1], to: [2, 1], tone: 'blue' },
              { from: [2, 0], to: [2, 1], tone: 'green' },
            ],
          },
          {
            hint: 'Block (2, 2): 3 + 3 = 6.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, 4],
              [1, 3, 6, empty],
            ],
            marks: [{ r: 2, c: 2, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue' },
              { from: [2, 1], to: [2, 2], tone: 'green' },
            ],
          },
          {
            hint: 'The charger, block (2, 3): 4 + 6 = 10 routes!',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, 4],
              [1, 3, 6, 10],
            ],
            marks: [
              { r: 2, c: 3, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'blue' },
              { from: [2, 2], to: [2, 3], tone: 'green' },
            ],
            say: { text: '10 routes reach the charger', tone: 'pink' },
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
        'The charger’s block says [[pink|10]]. Here is one of those 10 routes: right, down, right, right, down.',
      ],
      note: 'Answer: 10 routes for a 3 × 4 city.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'One of the 10 routes',
        cells: [
          [1, 1, 1, 1],
          [1, 2, 3, 4],
          [1, 3, 6, 10],
        ],
        frames: [
          {
            hint: 'Right, down, right, right, down — 3 rights and 2 downs.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [1, 1],
                [1, 2],
                [1, 3],
                [2, 3],
              ],
              tone: 'teal',
            },
            marks: [{ r: 2, c: 3, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: '10', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'one-row',
      label: 'One row is enough',
      title: 'Keep just one row',
      tone: 'purple',
      body: [
        'To fill a row you only need the row above it. So the code keeps a [[purple|single row]] and rewrites it in place.',
        'Before you change box j, it still holds the number from **above**; box j − 1 already holds the new number on the **left**.',
      ],
      note: 'dp[j] += dp[j − 1] means: above + left.',
      scene: {
        kind: 'array',
        headline: 'One row, rewritten for each new row',
        rows: [{ label: 'dp', values: [1, 1, 1, 1] }],
        frames: [
          {
            hint: 'Top row: dp = [1, 1, 1, 1].',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Row 2: each box adds its left neighbour → [1, 2, 3, 4].',
            values: [[1, 2, 3, 4]],
            hops: [
              { from: 0, to: 1, tone: 'purple', label: '+' },
              { from: 1, to: 2, tone: 'purple', label: '+' },
              { from: 2, to: 3, tone: 'purple', label: '+' },
            ],
          },
          {
            hint: 'Row 3: again → [1, 3, 6, 10]. The last box is the answer.',
            values: [[1, 3, 6, 10]],
            hops: [
              { from: 0, to: 1, tone: 'purple', label: '+' },
              { from: 1, to: 2, tone: 'purple', label: '+' },
              { from: 2, to: 3, tone: 'purple', label: '+' },
            ],
            marks: [{ from: 3, tone: 'pink', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['The whole city collapses into one row of numbers and two little loops.'],
      note: 'About m × n additions, and memory for just one row.',
      scene: {
        kind: 'code',
        code: 'func numberOfUniquePathsIn(m int, n int) int {\n\tdp := make([]int, n)\n\tfor j := 0; j < n; j++ {\n\t\tdp[j] = 1\n\t}\n\tfor i := 1; i < m; i++ {\n\t\tfor j := 1; j < n; j++ {\n\t\t\tdp[j] += dp[j-1]\n\t\t}\n\t}\n\treturn dp[n-1]\n}\n',
        notes: [
          {
            match: 'dp := make',
            note: 'one row of the city',
            tone: 'purple',
            role: 'setup',
            why: 'Each row only needs the row above, so one row rewritten in place is enough.',
          },
          {
            match: 'for j := 0; j < n; j++ {',
            note: 'across the top row',
            tone: 'green',
            role: 'loop',
            why: 'Every top-row block needs its starting count before the other rows begin.',
          },
          {
            match: 'dp[j] = 1',
            note: 'top row: one straight route each',
            tone: 'green',
            role: 'store',
            why: 'The robot can only reach a top block by rolling straight right.',
          },
          {
            match: 'for i := 1',
            note: 'each next row of blocks',
            tone: 'blue',
            role: 'loop',
            why: 'Rows are filled top to bottom, so “above” is always ready.',
          },
          {
            match: 'for j := 1; j < n; j++ {',
            note: 'left to right; column 0 stays 1',
            tone: 'blue',
            role: 'loop',
            why: 'Left-column blocks have one route straight down, so box 0 never changes.',
          },
          {
            match: 'dp[j] += dp[j-1]',
            note: 'above (old dp[j]) + left (dp[j−1])',
            tone: 'orange',
            role: 'update',
            why: 'Before the change box j still holds the count from [[blue|above]]; box j − 1 already holds the new [[green|left]].',
          },
          {
            match: 'return dp[n-1]',
            note: 'the charger’s block',
            tone: 'pink',
            role: 'result',
            why: 'After the last row, the bottom-right block says [[pink|10]] routes.',
          },
        ],
        cost: { time: 'every block once → O(m × n)', space: 'one row of n boxes → O(n)' },
      },
    },
  ],
};

export default spec;
