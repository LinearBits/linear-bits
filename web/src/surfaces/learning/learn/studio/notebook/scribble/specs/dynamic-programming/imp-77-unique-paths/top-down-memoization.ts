import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): m = 3 rows, n = 4 columns → 10 routes.
 * Top-down from the charger (2,3), asking above before left; edge blocks answer 1 on the spot:
 *   (2,3) → (1,3) → (0,3)=1, (1,2) → (0,2)=1, (1,1) → (0,1)=1, (1,0)=1
 *   write (1,1)=2, (1,2)=1+2=3, (1,3)=1+3=4
 *   (2,3) → (2,2) → (1,2) memo hit 3, (2,1) → (1,1) memo hit 2, (2,0)=1
 *   write (2,1)=2+1=3, (2,2)=3+3=6, (2,3)=4+6=10
 * 13 asks, 6 memo writes, 2 memo hits (19 asks without the memo).
 */

const e = '';
const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '3'],
};

const start = [
  [1, 1, 1, 1],
  [1, e, e, e],
  [1, e, e, e],
];
const topDone = [
  [1, 1, 1, 1],
  [1, 2, 3, 4],
  [1, e, e, e],
];
const filled = [
  [1, 1, 1, 1],
  [1, 2, 3, 4],
  [1, 3, 6, 10],
];

const spec: ScribbleSpec = {
  itemId: 'imp-77-unique-paths',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Unique Paths by asking backwards',
  kicker: 'Start at the charger, ask “how many routes reach you?”, and write it down',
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
        footer: 'This time: start at the charger and ask backwards.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill forwards, or ask backwards?',
      tone: 'pink',
      body: [
        'The main way fills the city from the robot’s corner, row by row: each block = the block above + the block on the left, keeping just one row of numbers.',
        'This way starts at the [[pink|charger]] and asks backwards: “how many routes reach you?” Each block asks its two neighbours, and every answer goes in a [[purple|memo]] so no block is worked out twice.',
      ],
      note: 'Same additions, same 10 routes — but the memo keeps a box for every block, not just one row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the routes',
        cards: [
          {
            title: 'Fill the city',
            lines: ['start at the robot', 'above + left, row by row', 'keep just one row'],
            value: 'O(m·n)',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Ask backwards',
            lines: ['start at the charger', 'ask above, then left', 'memo every answer'],
            value: 'O(m·n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the backwards asking.',
      },
    },
    {
      id: 'idea',
      label: 'Ask, then write down',
      title: 'Ask two blocks, write the answer down',
      tone: 'orange',
      body: [
        'Routes into a block come from the block [[blue|above]] or the block on the [[green|left]]. So a block that doesn’t know its count just **asks** those two and adds.',
        'Blocks on the top row or the left column answer at once: [[green|1 route]]. Every other answer is written in the [[purple|memo]] the first time it is worked out.',
      ],
      note: 'ways(r, c) = ways(r − 1, c) + ways(r, c − 1), and an edge block is always 1.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'The charger asks above and left',
        cells: start,
        frames: [
          {
            hint: 'The charger (2, 3) doesn’t know its count. It asks (1, 3) above and (2, 2) on its left.',
            marks: [
              { r: 2, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'blue', style: 'ring' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'blue', label: '?' },
              { from: [2, 2], to: [2, 3], tone: 'green', label: '?' },
            ],
            say: { text: 'ways(2, 3) = ways(1, 3) + ways(2, 2)', tone: 'orange' },
          },
          {
            hint: 'Top-row and left-column blocks need no asking: one straight route each.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 0, r2: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'edge block', value: '1 route', tone: 'green' },
              { label: 'memo', value: 'empty', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-above',
      label: 'Ask up the right',
      title: 'The charger asks above first',
      tone: 'green',
      body: [
        'Each question waits for its answers before it can finish, so the open questions pile up like a [[purple|stack]] of plates. The top one is being worked on.',
        'The questions dive towards the edges, then the answers come back up — and each one is written in the memo.',
      ],
      note: 'The stack strip shows the open questions, as (row, column). The shaded end is the newest.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Ask above, then left',
        cells: start,
        frames: [
          {
            hint: 'Ask the charger, (2, 3). First it asks the block above it: (1, 3).',
            marks: [
              { r: 2, c: 3, tone: 'orange', style: 'ring' },
              { r: 1, c: 3, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,3'] },
          },
          {
            hint: '(1, 3) asks above: (0, 3) is on the top edge → 1. Then it asks left: (1, 2).',
            marks: [
              { r: 0, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,3', '1,3', '1,2'] },
          },
          {
            hint: '(1, 2) gets 1 from (0, 2) above, then asks left: (1, 1).',
            marks: [
              { r: 0, c: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,3', '1,3', '1,2', '1,1'] },
          },
          {
            hint: '(1, 1): 1 from above + 1 from the left, both edges. 2 routes → write it in the memo.',
            values: [
              [1, 1, 1, 1],
              [1, 2, e, e],
              [1, e, e, e],
            ],
            marks: [{ r: 1, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'blue', label: '1' },
              { from: [1, 0], to: [1, 1], tone: 'green', label: '1' },
            ],
            strip: { label: 'stack', items: ['2,3', '1,3', '1,2', '1,1'] },
            board: [{ label: 'memo (1, 1)', value: '1 + 1 = 2', tone: 'purple' }],
          },
          {
            hint: 'Back to (1, 2): 1 from above + 2 from the left = 3. Into the memo.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, e],
              [1, e, e, e],
            ],
            marks: [{ r: 1, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [0, 2], to: [1, 2], tone: 'blue', label: '1' },
              { from: [1, 1], to: [1, 2], tone: 'green', label: '2' },
            ],
            strip: { label: 'stack', items: ['2,3', '1,3', '1,2'] },
            board: [{ label: 'memo (1, 2)', value: '1 + 2 = 3', tone: 'purple' }],
          },
          {
            hint: 'Back to (1, 3): 1 from above + 3 from the left = 4. The charger’s first answer!',
            values: topDone,
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [0, 3], to: [1, 3], tone: 'blue', label: '1' },
              { from: [1, 2], to: [1, 3], tone: 'green', label: '3' },
            ],
            strip: { label: 'stack', items: ['2,3', '1,3'] },
            board: [{ label: 'memo (1, 3)', value: '1 + 3 = 4', tone: 'purple' }],
            say: { text: 'above the charger: 4 routes', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk-left',
      label: 'Ask the left side',
      title: 'Then it asks left — memo hits!',
      tone: 'purple',
      body: [
        'Now the charger asks its left neighbour, (2, 2). This side needs blocks that were [[purple|already worked out]] — the memo answers them instantly.',
      ],
      note: 'A memo hit ends a question at once: no more asking down that way.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'Reuse what the memo knows',
        cells: topDone,
        frames: [
          {
            hint: 'Back at the charger: above gave 4. Now it asks its left neighbour, (2, 2).',
            marks: [
              { r: 2, c: 3, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [1, 3], to: [2, 3], tone: 'blue', label: '4' }],
            strip: { label: 'stack', items: ['2,3', '2,2'] },
          },
          {
            hint: '(2, 2) asks above: (1, 2) is already in the memo — 3, no new asking!',
            marks: [
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,3', '2,2', '1,2'] },
            board: [{ label: 'memo hit', value: '(1, 2) → 3', tone: 'purple' }],
          },
          {
            hint: '(2, 2) asks left: (2, 1). It asks above: (1, 1) — in the memo again, 2.',
            marks: [
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['2,3', '2,2', '2,1', '1,1'] },
            board: [{ label: 'memo hit', value: '(1, 1) → 2', tone: 'purple' }],
          },
          {
            hint: '(2, 1): 2 from above + 1 from (2, 0), a left-edge block = 3. Into the memo.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, 4],
              [1, 3, e, e],
            ],
            marks: [{ r: 2, c: 1, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 1], to: [2, 1], tone: 'blue', label: '2' },
              { from: [2, 0], to: [2, 1], tone: 'green', label: '1' },
            ],
            strip: { label: 'stack', items: ['2,3', '2,2', '2,1'] },
            board: [{ label: 'memo (2, 1)', value: '2 + 1 = 3', tone: 'purple' }],
          },
          {
            hint: '(2, 2): 3 from above + 3 from the left = 6. Into the memo.',
            values: [
              [1, 1, 1, 1],
              [1, 2, 3, 4],
              [1, 3, 6, e],
            ],
            marks: [{ r: 2, c: 2, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'blue', label: '3' },
              { from: [2, 1], to: [2, 2], tone: 'green', label: '3' },
            ],
            strip: { label: 'stack', items: ['2,3', '2,2'] },
            board: [{ label: 'memo (2, 2)', value: '3 + 3 = 6', tone: 'purple' }],
          },
          {
            hint: 'The charger: 4 from above + 6 from the left = 10 routes. Its question is done.',
            values: filled,
            marks: [
              { r: 2, c: 3, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'blue', label: '4' },
              { from: [2, 2], to: [2, 3], tone: 'green', label: '6' },
            ],
            strip: { label: 'stack', items: ['2,3'] },
            board: [{ label: 'memo (2, 3)', value: '4 + 6 = 10', tone: 'pink' }],
            say: { text: '10 routes reach the charger', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'why-memo',
      label: 'Why the memo',
      title: 'Without the memo, questions repeat',
      tone: 'blue',
      body: [
        'Forget the memo and every question is asked again from scratch: (1, 1) gets worked out [[red|3 times]], (1, 2) twice. Here that is 19 asks instead of 13.',
        'In a big city the repeats explode, because each block asks two more blocks, and they ask two more…',
      ],
      note: 'With the memo, each block is worked out once and every later ask is a quick lookup.',
      scene: {
        kind: 'growth',
        headline: 'Asks with the memo vs without',
        rows: [
          { left: '3 × 4', right: '13 asks, not 19' },
          { left: '10 × 10', right: '163 asks, not 97,239' },
          { left: '20 × 20', right: '723, not 70.7 billion' },
        ],
        mood: 'happy',
        footer: 'With the memo: fewer than 2 asks per block.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The charger’s question comes back with [[pink|10]]. Here is one of those 10 routes: right, down, right, right, down.',
        'The memo ended up with six blocks written in. The edge blocks never needed a memo box.',
      ],
      note: 'Answer: 10 routes for a 3 × 4 city.',
      scene: {
        kind: 'grid',
        ...labels,
        headline: 'One of the 10 routes',
        cells: filled,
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
            board: [
              { label: 'answer', value: '10', tone: 'pink' },
              { label: 'memo', value: '6 blocks', tone: 'purple' },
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
        'btUniquePaths is one question: “how many routes reach (r, c)?” It answers edge blocks at once, checks the memo, and otherwise asks above and left.',
      ],
      note: 'Each block is added up once; the stack of open questions is at most m + n deep.',
      scene: {
        kind: 'code',
        code: 'func uniquePathsMemo(m, n int) int {\n\tmemo := map[[2]int]int{}\n\treturn btUniquePaths(m-1, n-1, memo)\n}\n\nfunc btUniquePaths(r, c int, memo map[[2]int]int) int {\n\tif r == 0 || c == 0 {\n\t\treturn 1\n\t}\n\tkey := [2]int{r, c}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tmemo[key] = btUniquePaths(r-1, c, memo) + btUniquePaths(r, c-1, memo)\n\treturn memo[key]\n}\n',
        notes: [
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the memo: answers worked out so far',
            tone: 'purple',
            role: 'setup',
            why: 'Blocks like (1,2) and (1,1) are asked twice; 2 memo hits cut 19 asks to 13.',
          },
          {
            match: 'return btUniquePaths(m-1, n-1, memo)',
            note: 'first question: the charger',
            tone: 'pink',
            role: 'result',
            why: 'Top-down asks the goal (2,3) first and works backward; it returns [[pink|10]].',
          },
          {
            match: 'if r == 0 || c == 0',
            note: 'top row or left column: 1 route',
            tone: 'green',
            role: 'guard',
            why: 'Along an edge the robot can only go straight, so every backward chain ends on 1.',
          },
          {
            match: 'return 1',
            note: 'edge block: 1 route',
            tone: 'green',
            role: 'result',
            why: 'Blocks like (0,1) and (1,0) answer 1 on the spot; (1,1) = 1 + 1 = 2 is built from those two.',
          },
          {
            match: 'key := [2]int{r, c}',
            note: 'the block’s name in the memo',
            tone: 'purple',
            role: 'setup',
            why: 'Row and column pin down one block.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'asked before? reuse the memo',
            tone: 'purple',
            role: 'lookup',
            why: '(2,2) asks (1,2), already worked out as 3, so it is one read.',
          },
          {
            match: 'return v',
            note: 'hand back the saved count',
            tone: 'purple',
            role: 'result',
            why: 'A hit returns at once: (2,2) gets 3 for (1,2) and (2,1) gets 2 for (1,1) — no new asks below them.',
          },
          {
            match: 'memo[key] = btUniquePaths(r-1, c, memo) + btUniquePaths(r, c-1, memo)',
            note: 'ask above + ask left, write it down',
            tone: 'orange',
            role: 'store',
            why: 'The last move came from above or from the left, so routes add: (2,3) = 4 + 6 = 10.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the answer back',
            tone: 'blue',
            role: 'result',
            why: 'The block that asked gets this count, saved for any later ask.',
          },
        ],
        cost: {
          time: 'every block worked out once → O(m × n)',
          space: 'a memo box per block → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
