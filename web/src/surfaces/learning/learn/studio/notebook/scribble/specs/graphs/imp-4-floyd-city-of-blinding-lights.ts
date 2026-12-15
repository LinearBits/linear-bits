import type { GraphScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: n = 4, roads [0,1,4] [0,2,9] [1,2,3] [2,3,2] [3,1,1] [1,2,1],
 * queries [0,3] [3,0] [2,1] → [7, -1, 3].
 * Traced updates: k=0 none; k=1 0→2 = 5, 3→2 = 2; k=2 0→3 = 7, 1→3 = 3;
 * k=3 2→1 = 3.
 */

const I = '∞';

const empty: SpecCell[][] = [
  [0, I, I, I],
  [I, 0, I, I],
  [I, I, 0, I],
  [I, I, I, 0],
];

const roads: SpecCell[][] = [
  [0, 4, 9, I],
  [I, 0, 3, I],
  [I, I, 0, 2],
  [I, 1, I, 0],
];

const start: SpecCell[][] = [
  [0, 4, 9, I],
  [I, 0, 1, I],
  [I, I, 0, 2],
  [I, 1, I, 0],
];

const final: SpecCell[][] = [
  [0, 4, 5, 7],
  [I, 0, 1, 3],
  [I, 3, 0, 2],
  [I, 1, 2, 0],
];

const labels = {
  rowLabels: ['0 →', '1 →', '2 →', '3 →'],
  colLabels: ['→ 0', '→ 1', '→ 2', '→ 3'],
};

const city: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 8, y: 50 },
    { id: '1', x: 50, y: 10 },
    { id: '2', x: 50, y: 90 },
    { id: '3', x: 92, y: 50 },
  ],
  edges: [
    { from: '0', to: '1', weight: 4 },
    { from: '0', to: '2', weight: 9 },
    { from: '1', to: '2', weight: 1 },
    { from: '2', to: '3', weight: 2 },
    { from: '3', to: '1', weight: 1 },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-4-floyd-city-of-blinding-lights',
  title: 'How Floyd’s City of Lights works',
  kicker: 'Four neon districts, one-way streets, and a taxi driver’s cheat sheet',
  steps: [
    {
      id: 'story',
      label: 'The city',
      title: 'A taxi cheat sheet',
      tone: 'teal',
      body: [
        'A city has [[teal|4 districts]], 0 to 3, joined by **one-way** streets. Each street takes some minutes to drive.',
        'A taxi driver wants a cheat sheet: the fastest time from **every** district to **every** other. Then any question is instant: “0 to 3?”',
      ],
      note: 'If you can’t get there at all, the answer is −1.',
      scene: {
        kind: 'story',
        headline: 'Fastest time between every pair',
        props: [
          { icon: 'bulb', label: '4 districts', sub: 'numbered 0 to 3', tone: 'teal' },
          { icon: 'car', label: 'One-way streets', sub: 'minutes each', tone: 'orange' },
          { icon: 'map', label: 'Cheat sheet', sub: 'every pair', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Questions: 0 → 3?  3 → 0?  2 → 1?',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Draw the streets',
      tone: 'blue',
      body: [
        'Streets: 0→1 (4 min), 0→2 (9), 1→2 (3), 2→3 (2), 3→1 (1), and a second 1→2 street that takes just [[green|1 min]].',
        'Notice that **no** street drives into district 0. Remember that — it matters later.',
      ],
      note: 'Two streets from 1 to 2? Only the faster one (1 min) counts.',
      scene: {
        ...city,
        headline: 'One-way streets with minutes',
        frames: [
          {
            hint: 'Arrows show the driving direction. The 1 → 2 arrow is the faster of the two streets.',
            nodes: { '0': 'frontier' },
            say: { text: 'nothing drives into 0', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Every route?',
      title: 'Every route, or add stopovers?',
      tone: 'pink',
      body: [
        'Listing every route between every pair explodes as the city grows.',
        'Floyd’s trick: start with direct streets only. Then allow stopovers at district 0, then also at 1, then 2, then 3 — each time asking “is going [[orange|through k]] faster?”',
      ],
      note: 'After allowing stopovers at every district, the table holds the true fastest times.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the cheat sheet',
        cards: [
          {
            title: 'Every route',
            lines: ['list all the paths', 'paths multiply', 'far too many'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Add stopovers',
            lines: ['one district at a time', 'check every pair', '4 × 4 × 4 checks'],
            value: 'Floyd',
            tone: 'orange',
            icon: 'stairs',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'stopover',
      label: 'Through k?',
      title: 'Is it faster through k?',
      tone: 'orange',
      body: [
        'From i to j, the best time so far is in the table. Going through k costs [[blue|i → k]] + [[green|k → j]].',
        'If that sum is smaller, write it in. Example: 0 → 2 direct is 9, but through 1 it is 4 + 1 = **5**.',
      ],
      note: 'best(i, j) = smaller of best(i, j) and best(i, k) + best(k, j)',
      scene: {
        ...city,
        headline: '0 → 2: direct, or through 1?',
        frames: [
          {
            hint: 'Direct street: 9 minutes.',
            nodes: { '0': 'current', '2': 'frontier' },
            edges: [{ from: '0', to: '2', tone: 'red' }],
            tags: { '2': '9' },
          },
          {
            hint: 'Through 1: 4 + 1 = 5 minutes. Faster — write 5.',
            nodes: { '0': 'current', '1': 'visited', '2': 'frontier' },
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '1', to: '2', tone: 'green' },
            ],
            tags: { '1': '4', '2': '5' },
            say: { text: '4 + 1 = 5 < 9', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'table',
      label: 'The table',
      title: 'Start the table',
      tone: 'purple',
      body: [
        'Make a 4 × 4 table. [[purple|Row]] = where you start, [[purple|column]] = where you go. Every district is 0 minutes from itself; everything else starts at ∞ (“no way yet”).',
        'Then write in every street. A faster street for the same pair replaces the slower one.',
      ],
      note: 'The table now holds direct streets only — no stopovers yet.',
      scene: {
        kind: 'grid',
        headline: 'Row = from, column = to',
        ...labels,
        cells: empty,
        frames: [
          {
            hint: 'Diagonal is 0 (you are already there). Everything else is ∞.',
            marks: [
              { r: 0, c: 0, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'purple', style: 'fill' },
              { r: 3, c: 3, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'Write the first five streets: 0→1 is 4, 0→2 is 9, 1→2 is 3, 2→3 is 2, 3→1 is 1.',
            values: roads,
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 3, tone: 'orange', style: 'fill' },
              { r: 3, c: 1, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'The second 1→2 street takes 1 minute. 1 < 3, so it replaces the 3.',
            values: start,
            marks: [{ r: 1, c: 2, tone: 'green', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'stopovers',
      label: 'Allow stopovers',
      title: 'Allow stopovers, one district at a time',
      tone: 'green',
      body: [
        'For k = 0, 1, 2, 3: check every cell (i, j). If [[blue|row i, column k]] + [[green|row k, column j]] beats the cell, overwrite it.',
        'Press play to see every cell that changes.',
      ],
      note: 'k must be the outer loop: by the time k is used, all routes through 0…k−1 are already in the table.',
      scene: {
        kind: 'grid',
        headline: 'Through k: blue + green beats orange?',
        ...labels,
        cells: start,
        frames: [
          {
            hint: 'Start: direct streets only.',
            board: [{ label: 'stopovers', value: 'none', tone: 'green' }],
          },
          {
            hint: 'k = 0: column 0 is all ∞ — nobody can drive into 0, so no route improves.',
            marks: [{ r: 1, c: 0, r2: 3, tone: 'red', style: 'cross' }],
            board: [{ label: 'stopover k', value: '0', tone: 'green' }],
            say: { text: 'no changes', tone: 'faint' },
          },
          {
            hint: 'k = 1: 0 → 2 through 1 is 4 + 1 = 5, beating 9.',
            values: [
              [0, 4, 5, I],
              [I, 0, 1, I],
              [I, I, 0, 2],
              [I, 1, I, 0],
            ],
            marks: [
              { r: 0, c: 1, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'stopover k', value: '1', tone: 'green' }],
          },
          {
            hint: 'k = 1: 3 → 2 through 1 is 1 + 1 = 2, beating ∞.',
            values: [
              [0, 4, 5, I],
              [I, 0, 1, I],
              [I, I, 0, 2],
              [I, 1, 2, 0],
            ],
            marks: [
              { r: 3, c: 1, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
              { r: 3, c: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'stopover k', value: '1', tone: 'green' }],
          },
          {
            hint: 'k = 2: 0 → 3 through 2 is 5 + 2 = 7. That 5 already uses district 1!',
            values: [
              [0, 4, 5, 7],
              [I, 0, 1, I],
              [I, I, 0, 2],
              [I, 1, 2, 0],
            ],
            marks: [
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 3, tone: 'green', style: 'ring' },
              { r: 0, c: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'stopover k', value: '2', tone: 'green' }],
          },
          {
            hint: 'k = 2: 1 → 3 through 2 is 1 + 2 = 3.',
            values: [
              [0, 4, 5, 7],
              [I, 0, 1, 3],
              [I, I, 0, 2],
              [I, 1, 2, 0],
            ],
            marks: [
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 3, tone: 'green', style: 'ring' },
              { r: 1, c: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'stopover k', value: '2', tone: 'green' }],
          },
          {
            hint: 'k = 3: 2 → 1 through 3 is 2 + 1 = 3. Nothing else improves.',
            values: final,
            marks: [
              { r: 2, c: 3, tone: 'blue', style: 'ring' },
              { r: 3, c: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'stopover k', value: '3', tone: 'green' }],
          },
          {
            hint: 'All four stopovers allowed. The table is the finished cheat sheet.',
            marks: [{ r: 0, c: 0, r2: 3, c2: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'stopovers', value: '0, 1, 2, 3', tone: 'green' }],
            say: { text: 'every cell is now the fastest time', tone: 'green' },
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
        'Each question is one look in the table: 0 → 3 is [[pink|7]], 2 → 1 is [[pink|3]].',
        '3 → 0 still says ∞ — no street ever leads into district 0 — so that answer is [[red|−1]].',
      ],
      note: 'Answer: [7, −1, 3]',
      scene: {
        kind: 'grid',
        headline: 'Look up each question',
        ...labels,
        cells: final,
        frames: [
          {
            hint: '0 → 3 = 7, 3 → 0 = ∞ → −1, 2 → 1 = 3.',
            marks: [
              { r: 0, c: 3, tone: 'pink', style: 'ring' },
              { r: 3, c: 0, tone: 'red', style: 'ring' },
              { r: 2, c: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: '0 → 3', value: '7', tone: 'pink' },
              { label: '3 → 0', value: '−1', tone: 'red' },
              { label: '2 → 1', value: '3', tone: 'pink' },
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
        'dist is the table. Three nested loops — stopover k on the outside — fill it, and each question is one lookup.',
      ],
      note: 'INF is 1 << 30: big enough to mean “no way”, small enough that INF + INF doesn’t overflow.',
      scene: {
        kind: 'code',
        code: 'const INF = 1 << 30\n\nfunc floydWarshall(n int, edges [][]int, queries [][]int) []int {\n\tdist := make([][]int, n)\n\tfor i := range dist {\n\t\tdist[i] = make([]int, n)\n\t\tfor j := range dist[i] {\n\t\t\tdist[i][j] = INF\n\t\t}\n\t\tdist[i][i] = 0\n\t}\n\tfor _, e := range edges {\n\t\tu, v, w := e[0], e[1], e[2]\n\t\tif w < dist[u][v] {\n\t\t\tdist[u][v] = w\n\t\t}\n\t}\n\tfor k := 0; k < n; k++ {\n\t\tfor i := 0; i < n; i++ {\n\t\t\tfor j := 0; j < n; j++ {\n\t\t\t\tif dist[i][k]+dist[k][j] < dist[i][j] {\n\t\t\t\t\tdist[i][j] = dist[i][k] + dist[k][j]\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\tresults := make([]int, len(queries))\n\tfor i, q := range queries {\n\t\tu, v := q[0], q[1]\n\t\tif u < 0 || u >= n || v < 0 || v >= n {\n\t\t\tresults[i] = -1\n\t\t} else {\n\t\t\tresults[i] = query(dist, u, v)\n\t\t}\n\t}\n\treturn results\n}\n\nfunc query(dist [][]int, u, v int) int {\n\tif dist[u][v] >= INF {\n\t\treturn -1\n\t}\n\treturn dist[u][v]\n}',
        notes: [
          {
            match: 'const INF = 1 << 30',
            note: '∞: no way yet',
            tone: 'purple',
            role: 'setup',
            why: 'Big enough to mean “no way”, small enough that INF + INF doesn’t overflow.',
          },
          {
            match: 'dist := make([][]int, n)',
            note: 'the cheat-sheet table',
            tone: 'purple',
            role: 'setup',
            why: 'Row = start district, column = destination.',
          },
          {
            match: 'for i := range dist {',
            note: 'each row',
            tone: 'purple',
            role: 'loop',
            why: 'Each start district gets its own row.',
          },
          {
            match: 'dist[i] = make([]int, n)',
            note: 'a row of cells',
            tone: 'purple',
            role: 'setup',
            why: 'One cell per destination.',
          },
          {
            match: 'for j := range dist[i] {',
            note: 'each cell in the row',
            tone: 'purple',
            role: 'loop',
            why: 'Every pair starts unknown.',
          },
          {
            match: 'dist[i][j] = INF',
            note: 'no way yet: ∞',
            tone: 'purple',
            role: 'store',
            why: 'Any real route will beat ∞.',
          },
          {
            match: 'dist[i][i] = 0',
            note: 'a district is 0 from itself',
            tone: 'purple',
            role: 'store',
            why: 'Staying put takes no time.',
          },
          {
            match: 'for _, e := range edges {',
            note: 'write in every street',
            tone: 'orange',
            role: 'loop',
            why: 'Direct streets are the routes with no stopovers.',
          },
          {
            match: 'u, v, w := e[0], e[1], e[2]',
            note: 'from, to, minutes',
            tone: 'orange',
            role: 'setup',
            why: 'One-way: only the u → v cell gets this time.',
          },
          {
            match: 'if w < dist[u][v] {',
            note: 'two streets? keep the faster',
            tone: 'orange',
            role: 'compare',
            why: 'There are two 1 → 2 streets; the 1-minute one must win over the 3-minute one.',
          },
          {
            match: 'dist[u][v] = w',
            note: 'write the street’s time',
            tone: 'orange',
            role: 'store',
            why: 'The cell now holds the best direct time.',
          },
          {
            match: 'for k := 0; k < n; k++ {',
            note: 'allow stopovers at district k',
            tone: 'green',
            role: 'loop',
            why: 'k must be outside: after round k, every cell knows the best route using stopovers 0..k.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'every start',
            tone: 'green',
            role: 'loop',
            why: 'Every pair gets a chance to use k.',
          },
          {
            match: 'for j := 0; j < n; j++ {',
            note: 'every destination',
            tone: 'green',
            role: 'loop',
            why: 'Checks all 16 cells per stopover.',
          },
          {
            match: 'if dist[i][k]+dist[k][j] < dist[i][j] {',
            note: 'i → k → j beats the old time?',
            tone: 'blue',
            role: 'compare',
            why: '0 → 2 through 1 is 4 + 1 = 5, beating the direct 9.',
          },
          {
            match: 'dist[i][j] = dist[i][k] + dist[k][j]',
            note: 'write the faster time',
            tone: 'orange',
            role: 'store',
            why: 'Later stopovers build on it: 0 → 3 becomes 5 + 2 = 7 at k = 2.',
          },
          {
            match: 'results := make([]int, len(queries))',
            note: 'one answer per question',
            tone: 'pink',
            role: 'setup',
            why: 'Answers come back in the order asked.',
          },
          {
            match: 'for i, q := range queries {',
            note: 'each question',
            tone: 'pink',
            role: 'loop',
            why: 'Each is a single table lookup now.',
          },
          {
            match: 'u, v := q[0], q[1]',
            note: 'from and to',
            tone: 'pink',
            role: 'setup',
            why: 'The cell to read is row u, column v.',
          },
          {
            match: 'if u < 0 || u >= n || v < 0 || v >= n {',
            note: 'no such district: −1',
            tone: 'red',
            role: 'guard',
            why: 'Reading outside the table would crash.',
          },
          {
            match: 'results[i] = -1',
            note: 'no answer',
            tone: 'red',
            role: 'store',
            why: 'An unknown district has no route.',
          },
          {
            match: 'results[i] = query(dist, u, v)',
            note: 'look it up',
            tone: 'pink',
            role: 'lookup',
            why: '[7, −1, 3] for our three questions.',
          },
          {
            match: 'return results',
            note: 'all the answers',
            tone: 'pink',
            role: 'result',
            why: 'One per question, in order.',
          },
          {
            match: 'if dist[u][v] >= INF {',
            note: 'still ∞: can’t get there → −1',
            tone: 'red',
            role: 'compare',
            why: 'No street leads into district 0, so 3 → 0 stays ∞.',
          },
          {
            match: 'return -1',
            note: 'no route',
            tone: 'red',
            role: 'result',
            why: '−1 is the problem’s answer for unreachable.',
          },
          {
            match: 'return dist[u][v]',
            note: 'the answer, straight from the table',
            tone: 'pink',
            role: 'result',
            why: '0 → 3 reads 7.',
          },
        ],
        cost: {
          time: 'k × i × j over n districts → O(n³)',
          space: 'one n × n table → O(n²)',
        },
      },
    },
  ],
};

export default spec;
