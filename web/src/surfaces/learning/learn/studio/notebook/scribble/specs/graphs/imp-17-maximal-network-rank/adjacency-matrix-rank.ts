import type { GraphScene, GridFrame, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: n = 5, roads [[0,1],[0,2],[0,3],[4,1],[4,2],[4,3],[1,2]] → 6 (same as the main way).
 * Traced: each road ticks connected[a][b] and connected[b][a] and bumps both degrees;
 * degrees end [3, 3, 3, 2, 3]. Pairs (left < right):
 *   (0,1) ✓ 5 · (0,2) ✓ 5 · (0,3) ✓ 4 · (0,4) – 6 best · (1,2) ✓ 5 · (1,3) – 5
 *   (1,4) ✓ 5 · (2,3) – 5 · (2,4) ✓ 5 · (3,4) ✓ 4 → best 6.
 * Grid rows 0–4 are the yes/no table; the row after the gap is degree[].
 */

const _ = '';
const Y = '✓';

const street: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 52 },
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 50, y: 52 },
    { id: '3', x: 50, y: 98 },
    { id: '4', x: 94, y: 52 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '0', to: '3' },
    { from: '4', to: '1' },
    { from: '4', to: '2' },
    { from: '4', to: '3' },
    { from: '1', to: '2' },
  ],
};

const degrees = { '0': '3', '1': '3', '2': '3', '3': '2', '4': '3' };

const labels = ['0', '1', '2', '3', '4'];

/* The full table after all seven roads, with the degree row under it. */
const full: SpecCell[][] = [
  [_, Y, Y, Y, _],
  [Y, _, Y, _, Y],
  [Y, Y, _, _, Y],
  [Y, _, _, _, Y],
  [_, Y, Y, Y, _],
  [3, 3, 3, 2, 3],
];

/* Boxes the pair loop never reads: the diagonal and everything left of it. */
const unread: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 0, tone: 'faint', style: 'fill' },
  { r: 1, c: 0, c2: 1, tone: 'faint', style: 'fill' },
  { r: 2, c: 0, c2: 2, tone: 'faint', style: 'fill' },
  { r: 3, c: 0, c2: 3, tone: 'faint', style: 'fill' },
  { r: 4, c: 0, c2: 4, tone: 'faint', style: 'fill' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-17-maximal-network-rank',
  solution: {
    approachId: 'adjacency-matrix-rank',
    label: 'Adjacency-matrix rank',
    file: 'variants/adjacency-matrix-rank.go',
  },
  title: 'Network Rank with a yes/no table',
  kicker: 'Two friends, one street party, and a big table of ticked boxes',
  steps: [
    {
      id: 'story',
      label: 'The street party',
      title: 'Which two houses throw the party?',
      tone: 'teal',
      body: [
        'Two friends will host a street party together. Every street that touches **either** of their houses gets a string of [[orange|party flags]].',
        'A street that joins their two houses touches both — but it still gets only **one** string. Which pair of houses needs the most strings?',
      ],
      note: 'That count is the pair’s network rank. We want the biggest rank over all pairs.',
      scene: {
        kind: 'story',
        headline: 'Most flag strings for two hosts',
        props: [
          { icon: 'house', label: 'Host 1', sub: 'any house', tone: 'teal' },
          { icon: 'house', label: 'Host 2', sub: 'a different one', tone: 'blue' },
          { icon: 'flag', label: 'Flags', sub: 'streets touching', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep a table that answers “is there a street?”',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A street set, or a yes/no table?',
      tone: 'pink',
      body: [
        'Both ways count every house’s streets once, then score every pair: degree + degree, minus 1 if a street joins them.',
        'The main way remembers the streets in a **set** of pairs. This way draws a [[purple|table]] with a box for every pair of houses and ticks the box when a street joins them.',
        'Checking a box is quick and simple, but the table always has n × n boxes — even when there are only a few streets.',
      ],
      note: 'Same answer, same O(n²) pair loop. The difference is the memory.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember the streets',
        cards: [
          {
            title: 'Tags + a set',
            lines: ['count degrees once', 'store each street as a key', 'look the pair up'],
            value: 'O(n + E)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Tags + a table',
            lines: ['count degrees once', 'n × n yes/no boxes', 'read box [a][b]'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Values show the memory each way needs.',
      },
    },
    {
      id: 'map',
      label: 'The streets',
      title: 'Five houses, seven streets',
      tone: 'blue',
      body: [
        'Houses are nodes, streets are edges. The streets come as a list of pairs: 0–1, 0–2, 0–3, 4–1, 4–2, 4–3 and 1–2.',
        'Next we read that list **once** and copy it into the table.',
      ],
      note: 'A street goes both ways: 4–1 is the same street as 1–4.',
      scene: {
        ...street,
        headline: 'The street map',
        frames: [
          {
            hint: 'Seven streets: 0–1, 0–2, 0–3, 4–1, 4–2, 4–3, 1–2.',
          },
        ],
      },
    },
    {
      id: 'table',
      label: 'Fill the table',
      title: 'Tick two boxes for every street',
      tone: 'purple',
      body: [
        'Row a, column b answers “does a street join a and b?”. For street a–b, tick box [a][b] **and** its mirror box [b][a], and add 1 to both houses’ [[blue|degree]] in the bottom row.',
      ],
      note: 'Ticking both boxes means the order never matters: [4][1] and [1][4] agree.',
      scene: {
        kind: 'grid',
        headline: 'Rows 0–4: the table · bottom row: degrees',
        rowLabels: [...labels, 'deg'],
        colLabels: labels,
        gaps: { rows: [4] },
        cells: [
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [_, _, _, _, _],
          [0, 0, 0, 0, 0],
        ],
        frames: [
          {
            hint: 'An empty 5 × 5 table: no boxes ticked, and every degree starts at 0.',
          },
          {
            hint: 'Street 0–1: tick [0][1] and [1][0]. Houses 0 and 1 each gain a street.',
            values: [
              [_, Y, _, _, _],
              [Y, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [1, 1, 0, 0, 0],
            ],
            marks: [
              { r: 0, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 0, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Street 0–2: tick [0][2] and [2][0]. Degrees of 0 and 2 go up.',
            values: [
              [_, Y, Y, _, _],
              [Y, _, _, _, _],
              [Y, _, _, _, _],
              [_, _, _, _, _],
              [_, _, _, _, _],
              [2, 1, 1, 0, 0],
            ],
            marks: [
              { r: 0, c: 2, tone: 'purple', style: 'ring' },
              { r: 2, c: 0, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Street 0–3: tick [0][3] and [3][0]. House 0 now touches 3 streets.',
            values: [
              [_, Y, Y, Y, _],
              [Y, _, _, _, _],
              [Y, _, _, _, _],
              [Y, _, _, _, _],
              [_, _, _, _, _],
              [3, 1, 1, 1, 0],
            ],
            marks: [
              { r: 0, c: 3, tone: 'purple', style: 'ring' },
              { r: 3, c: 0, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Street 4–1: tick [4][1] and [1][4].',
            values: [
              [_, Y, Y, Y, _],
              [Y, _, _, _, Y],
              [Y, _, _, _, _],
              [Y, _, _, _, _],
              [_, Y, _, _, _],
              [3, 2, 1, 1, 1],
            ],
            marks: [
              { r: 4, c: 1, tone: 'purple', style: 'ring' },
              { r: 1, c: 4, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Street 4–2: tick [4][2] and [2][4].',
            values: [
              [_, Y, Y, Y, _],
              [Y, _, _, _, Y],
              [Y, _, _, _, Y],
              [Y, _, _, _, _],
              [_, Y, Y, _, _],
              [3, 2, 2, 1, 2],
            ],
            marks: [
              { r: 4, c: 2, tone: 'purple', style: 'ring' },
              { r: 2, c: 4, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Street 4–3: tick [4][3] and [3][4]. House 4 now touches 3 streets.',
            values: [
              [_, Y, Y, Y, _],
              [Y, _, _, _, Y],
              [Y, _, _, _, Y],
              [Y, _, _, _, Y],
              [_, Y, Y, Y, _],
              [3, 2, 2, 2, 3],
            ],
            marks: [
              { r: 4, c: 3, tone: 'purple', style: 'ring' },
              { r: 3, c: 4, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Street 1–2: tick [1][2] and [2][1]. All seven streets are in.',
            values: full,
            marks: [
              { r: 1, c: 2, tone: 'purple', style: 'ring' },
              { r: 2, c: 1, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Degrees: 3, 3, 3, 2, 3. The table is its own mirror across the diagonal.',
            marks: [{ r: 5, c: 0, c2: 4, tone: 'blue', style: 'ring' }],
            say: { text: '14 ticks = 7 streets × 2 boxes', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Score every pair',
      title: 'Read one box per pair',
      tone: 'green',
      body: [
        'Now try every pair with left < right: (0, 1), (0, 2), … (3, 4). Add the two degrees from the bottom row. If box [left][right] is [[orange|ticked]], a street joins them and was counted twice, so take 1 off.',
        'Grey boxes are never read: they are the diagonal and the mirror half.',
      ],
      note: 'The best only changes when a rank is **strictly** bigger.',
      scene: {
        kind: 'grid',
        headline: 'Ring: the box and the two degrees read',
        rowLabels: [...labels, 'deg'],
        colLabels: labels,
        gaps: { rows: [4] },
        cells: full,
        frames: [
          {
            hint: '(0, 1): box ticked, so 3 + 3 − 1 = 5. First pair: best = 5.',
            marks: [
              ...unread,
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
              { r: 5, c: 0, c2: 1, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 and 1', tone: 'green' },
              { label: 'rank', value: '3 + 3 − 1 = 5', tone: 'orange' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '(0, 2): ticked, 3 + 3 − 1 = 5. Not bigger than 5.',
            marks: [
              ...unread,
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 5, c: 0, tone: 'blue', style: 'ring' },
              { r: 5, c: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 and 2', tone: 'green' },
              { label: 'rank', value: '3 + 3 − 1 = 5', tone: 'orange' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '(0, 3): ticked, 3 + 2 − 1 = 4.',
            marks: [
              ...unread,
              { r: 0, c: 3, tone: 'orange', style: 'ring' },
              { r: 5, c: 0, tone: 'blue', style: 'ring' },
              { r: 5, c: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 and 3', tone: 'green' },
              { label: 'rank', value: '3 + 2 − 1 = 4', tone: 'orange' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '(0, 4): the box is empty — no shared street. 3 + 3 = 6. New best!',
            marks: [
              ...unread,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
              { r: 5, c: 0, tone: 'blue', style: 'ring' },
              { r: 5, c: 4, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 and 4', tone: 'green' },
              { label: 'rank', value: '3 + 3 = 6', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 1: (1, 2) ticked 5, (1, 3) empty 3 + 2 = 5, (1, 4) ticked 5.',
            marks: [
              ...unread,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, c2: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'pairs', value: 'row 1', tone: 'green' },
              { label: 'ranks', value: '5, 5, 5', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2: (2, 3) empty 3 + 2 = 5, (2, 4) ticked 3 + 3 − 1 = 5.',
            marks: [
              ...unread,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, c2: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'pairs', value: 'row 2', tone: 'green' },
              { label: 'ranks', value: '5, 5', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3: (3, 4) ticked, 2 + 3 − 1 = 4. All 10 pairs done; the best stays 6.',
            marks: [
              ...unread,
              { r: 0, c: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 4, tone: 'pink', style: 'ring' },
              { r: 3, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'pairs', value: 'row 3', tone: 'green' },
              { label: 'ranks', value: '4', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'Only one pair scores 6: houses 0 and 4.', tone: 'pink' },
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
        'Houses 0 and 4 win with [[pink|6 flag strings]]: every one of the 6 streets touching them is different.',
        'Their box [0][4] is empty — they are not neighbours, so nothing was counted twice.',
      ],
      note: 'Answer: 6. Only street 1–2 touches neither host.',
      scene: {
        ...street,
        headline: 'Hosts 0 and 4: six streets',
        frames: [
          {
            hint: 'Six flagged streets touch house 0 or house 4. Street 1–2 touches neither.',
            nodes: { '0': 'current', '4': 'current' },
            tones: { '0': 'pink', '4': 'pink' },
            tags: degrees,
            edges: [
              { from: '0', to: '1', tone: 'pink' },
              { from: '0', to: '2', tone: 'pink' },
              { from: '0', to: '3', tone: 'pink' },
              { from: '4', to: '1', tone: 'pink' },
              { from: '4', to: '2', tone: 'pink' },
              { from: '4', to: '3', tone: 'pink' },
              { from: '1', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How big a table',
      title: 'The table grows with houses squared',
      tone: 'orange',
      body: [
        'The table needs a box for **every** pair of houses, streets or no streets. Five houses: 25 boxes. A big city: billions.',
        'The street set from the main way only stores the streets that really exist.',
      ],
      note: 'Great for small or crowded maps; wasteful for a huge map with few streets.',
      scene: {
        kind: 'growth',
        headline: 'Boxes in the yes/no table',
        rows: [
          { left: '5 houses', right: '5 × 5 = 25 boxes' },
          { left: '1,000 houses', right: '1 million boxes' },
          { left: '100,000 houses', right: '10 billion boxes' },
        ],
        mood: 'worried',
        footer: 'The pair loop is n² anyway — the memory is the real cost.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'connected is the yes/no table and degree is its bottom row. One pass over the roads fills both; then two loops read one box per pair.',
      ],
      note: 'Go fills new bool slices with false: every box starts empty.',
      scene: {
        kind: 'code',
        code: 'func maximalNetworkRank(n int, roads [][]int) int {\n\tdegree := make([]int, n)\n\tconnected := make([][]bool, n)\n\tfor city := range connected {\n\t\tconnected[city] = make([]bool, n)\n\t}\n\tfor _, road := range roads {\n\t\tleft, right := road[0], road[1]\n\t\tdegree[left]++\n\t\tdegree[right]++\n\t\tconnected[left][right] = true\n\t\tconnected[right][left] = true\n\t}\n\tbest := 0\n\tfor left := 0; left < n; left++ {\n\t\tfor right := left + 1; right < n; right++ {\n\t\t\trank := degree[left] + degree[right]\n\t\t\tif connected[left][right] {\n\t\t\t\trank--\n\t\t\t}\n\t\t\tif rank > best {\n\t\t\t\tbest = rank\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}',
        notes: [
          {
            match: 'degree := make([]int, n)',
            note: 'the bottom row: streets per house',
            tone: 'blue',
            role: 'setup',
            why: 'Each pair’s score starts from the two houses’ street counts.',
          },
          {
            match: 'connected := make([][]bool, n)',
            note: 'the n × n yes/no table…',
            tone: 'purple',
            role: 'setup',
            why: 'A box for every pair, streets or not: instant lookups, but n² memory.',
          },
          {
            match: 'for city := range connected {',
            note: 'every house gets a row',
            tone: 'purple',
            role: 'loop',
            why: 'Five rows here.',
          },
          {
            match: 'connected[city] = make([]bool, n)',
            note: '…one row of n boxes per house',
            tone: 'purple',
            role: 'setup',
            why: 'All boxes start empty: no streets yet.',
          },
          {
            match: 'for _, road := range roads {',
            note: 'read the street list once',
            tone: 'blue',
            role: 'loop',
            why: 'Seven streets, each read one time.',
          },
          {
            match: 'left, right := road[0], road[1]',
            note: 'the street’s two houses',
            tone: 'blue',
            role: 'setup',
            why: 'Streets go both ways, so both houses get updated.',
          },
          {
            match: 'degree[left]++',
            note: 'one more street at left…',
            tone: 'blue',
            role: 'update',
            why: 'Degrees end up [3, 3, 3, 2, 3].',
          },
          {
            match: 'degree[right]++',
            note: '…and one more at right',
            tone: 'blue',
            role: 'update',
            why: 'Every street touches two houses.',
          },
          {
            match: 'connected[left][right] = true',
            note: 'tick box [left][right]…',
            tone: 'purple',
            role: 'store',
            why: 'The table replaces the main way’s set of street pairs.',
          },
          {
            match: 'connected[right][left] = true',
            note: '…and its mirror box [right][left]',
            tone: 'purple',
            role: 'store',
            why: 'Ticking both means either order of the pair can be looked up.',
          },
          {
            match: 'best := 0',
            note: 'best pair so far',
            tone: 'pink',
            role: 'setup',
            why: 'Any pair’s score beats 0 here.',
          },
          {
            match: 'for left := 0; left < n; left++ {',
            note: 'every first house',
            tone: 'green',
            role: 'loop',
            why: 'Pairs are checked with left < right, so each pair once.',
          },
          {
            match: 'for right := left + 1; right < n; right++ {',
            note: 'every pair once, with left < right',
            tone: 'green',
            role: 'loop',
            why: '10 pairs for 5 houses; the table’s lower half is never read.',
          },
          {
            match: 'rank := degree[left] + degree[right]',
            note: 'streets at left + streets at right',
            tone: 'orange',
            role: 'update',
            why: 'Pair (0, 4): 3 + 3 = 6.',
          },
          {
            match: 'if connected[left][right] {',
            note: 'is their box ticked?',
            tone: 'orange',
            role: 'lookup',
            why: 'One box read answers “are they neighbours?” in constant time.',
          },
          {
            match: 'rank--',
            note: 'shared street counted twice: take 1 off',
            tone: 'orange',
            role: 'update',
            why: 'A street joining the two hosts gets only one string of flags.',
          },
          {
            match: 'if rank > best {',
            note: 'best pair so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Most pairs score 5; only (0, 4) scores 6.',
          },
          {
            match: 'best = rank',
            note: 'a new best',
            tone: 'pink',
            role: 'update',
            why: 'Set to 6 at pair (0, 4).',
          },
          {
            match: 'return best',
            note: '6 flag strings',
            tone: 'pink',
            role: 'result',
            why: 'Houses 0 and 4: their box is empty, so nothing was counted twice.',
          },
        ],
        cost: {
          time: 'every pair once → O(n²), plus one pass over streets',
          space: 'an n × n table of yes/no boxes → O(n²)',
        },
      },
    },
  ],
};

export default spec;
