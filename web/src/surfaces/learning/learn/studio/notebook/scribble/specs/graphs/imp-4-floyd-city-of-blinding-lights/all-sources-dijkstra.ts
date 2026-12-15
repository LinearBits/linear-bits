import type { GraphScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): n = 4, roads [0,1,4] [0,2,9] [1,2,3] [2,3,2]
 * [3,1,1] [1,2,1], queries [0,3] [3,0] [2,1] → [7, -1, 3].
 * Direct table: [0 4 9 ∞] [∞ 0 1 ∞] [∞ ∞ 0 2] [∞ 1 ∞ 0].
 * Trips (traced, settle order):
 *   from 0: 0 (0) → 1 = 4, 2 = 9 · 1 (4) → 2 = 5 · 2 (5) → 3 = 7 · 3 (7): 3→1 = 8 ≥ 4 → [0 4 5 7]
 *   from 1: 1, 2 (1), 3 (3), then 0 is ∞ → stop → [∞ 0 1 3]
 *   from 2: 2, 3 (2), 1 (3)              → [∞ 3 0 2]
 *   from 3: 3, 1 (1), 2 (2)              → [∞ 1 2 0]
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

const direct: SpecCell[][] = [
  [0, 4, 9, I],
  [I, 0, 1, I],
  [I, I, 0, 2],
  [I, 1, I, 0],
];

const row0: SpecCell[] = [0, 4, 5, 7];
const row1: SpecCell[] = [I, 0, 1, 3];
const row2: SpecCell[] = [I, 3, 0, 2];
const row3: SpecCell[] = [I, 1, 2, 0];
const blank: SpecCell[] = ['', '', '', ''];

const final: SpecCell[][] = [row0, row1, row2, row3];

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
  solution: {
    approachId: 'all-sources-dijkstra',
    label: 'All-sources Dijkstra',
    file: 'variants/all-sources-dijkstra.go',
  },
  title: 'City of Lights by a trip from each start',
  kicker: 'One Dijkstra trip from every district, and each trip writes one row of the sheet',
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
        footer: 'Asked: 0 → 3, 3 → 0, 2 → 1. This time: a trip from each.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Stopovers, or a trip from each start?',
      tone: 'pink',
      body: [
        'The main way, Floyd’s, fills the whole sheet at once: allow stopovers at district 0, then also at 1, 2 and 3, each time checking every pair “is it faster through k?”',
        'This way takes one [[green|trip from each district]] with Dijkstra’s rule — always settle the closest district you haven’t finished — and each trip fills [[orange|one row]] of the sheet.',
      ],
      note: 'Here both take about n × n × n steps. Dijkstra’s rule needs streets that never take negative time; Floyd’s doesn’t.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the cheat sheet',
        cards: [
          {
            title: 'Add stopovers',
            lines: ['stopover k = 0, 1, 2, 3', 'check every pair (i, j)', 'the main way'],
            value: 'O(V³)',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'A trip per start',
            lines: ['Dijkstra from each start', 'settle the closest first', 'one row per trip'],
            value: 'O(V³)',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
        footer: 'Same sheet, same n³ work here. Here we follow the trips.',
      },
    },
    {
      id: 'direct',
      label: 'Direct streets',
      title: 'First, a table of direct streets',
      tone: 'purple',
      body: [
        'Make a 4 × 4 table of single streets. [[purple|Row]] = where you start, [[purple|column]] = where you go. Every district is 0 minutes from itself; everything else starts at ∞ (“no street”).',
        'Then write in every street. A faster street for the same pair replaces the slower one.',
      ],
      note: 'The trips read their streets from this table: row i lists every street out of district i.',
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
            values: direct,
            marks: [{ r: 1, c: 2, tone: 'green', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'closest',
      label: 'Closest is final',
      title: 'The closest district is settled',
      tone: 'orange',
      body: [
        'Start a trip in district 0 and write down how far each district is **so far**. Then pick the [[green|closest]] district you haven’t settled yet.',
        'Its time can’t get any better: any other route to it would start with a street that is already longer. So [[green|settle]] it, and try its streets.',
      ],
      note: 'This only works because no street takes negative time. A detour can never make a trip shorter.',
      scene: {
        ...city,
        headline: 'Trip from 0: tag = minutes so far',
        frames: [
          {
            hint: 'Driving out of 0: district 1 is 4 minutes away, district 2 is 9 — so far.',
            nodes: { '0': 'done' },
            tags: { '0': '0', '1': '4', '2': '9', '3': I },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '2', tone: 'orange' },
            ],
          },
          {
            hint: '1 is the closest. Any other way to 1 starts on the 9-minute street. 4 is final.',
            nodes: { '0': 'done', '1': 'done' },
            tags: { '0': '0', '1': '4', '2': '9', '3': I },
            edges: [{ from: '0', to: '1', tone: 'green', style: 'bold' }],
            say: { text: 'closest unsettled → settled for good', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'trip-0',
      label: 'The trip from 0',
      title: 'A whole trip from district 0',
      tone: 'green',
      body: [
        'Each round: [[blue|settle]] the closest unsettled district, then try every street out of it. If “its time + the street” beats a district’s time, write the [[orange|faster]] time.',
        'Four districts, four rounds.',
      ],
      note: 'A tick means settled: that time is final. The tag is the best time found so far.',
      scene: {
        ...city,
        headline: 'Trip from 0: tag = minutes so far',
        frames: [
          {
            hint: 'Start: district 0 is 0 minutes away. Every other district is ∞ for now.',
            nodes: { '0': 'frontier' },
            tags: { '0': '0', '1': I, '2': I, '3': I },
            board: [{ label: 'settled', value: 'none', tone: 'green' }],
          },
          {
            hint: 'Settle 0 (closest: 0). Its streets: 1 in 4 minutes, 2 in 9. Write them down.',
            nodes: { '0': 'current' },
            tags: { '0': '0', '1': '4', '2': '9', '3': I },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '2', tone: 'orange' },
            ],
            board: [{ label: 'settled', value: '0', tone: 'green' }],
          },
          {
            hint: 'Settle 1 (closest left: 4). Street 1 → 2 gives 4 + 1 = 5, beating 9.',
            nodes: { '0': 'done', '1': 'current' },
            tags: { '0': '0', '1': '4', '2': '5', '3': I },
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              { from: '0', to: '2', tone: 'faint', style: 'dashed' },
            ],
            board: [{ label: 'settled', value: '0, 1', tone: 'green' }],
            say: { text: '4 + 1 = 5 < 9', tone: 'orange' },
          },
          {
            hint: 'Settle 2 (closest left: 5). Street 2 → 3 gives 5 + 2 = 7, beating ∞.',
            nodes: { '0': 'done', '1': 'done', '2': 'current' },
            tags: { '0': '0', '1': '4', '2': '5', '3': '7' },
            edges: [{ from: '2', to: '3', tone: 'orange' }],
            board: [{ label: 'settled', value: '0, 1, 2', tone: 'green' }],
          },
          {
            hint: 'Settle 3 (7). Street 3 → 1 gives 7 + 1 = 8 — but 1 already has 4. No change.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'current' },
            tags: { '0': '0', '1': '4', '2': '5', '3': '7' },
            edges: [{ from: '3', to: '1', tone: 'faint', style: 'dashed' }],
            board: [{ label: 'settled', value: '0, 1, 2, 3', tone: 'green' }],
          },
          {
            hint: 'Every district is settled. The tags are row 0 of the cheat sheet: 0, 4, 5, 7.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done' },
            tags: { '0': '0', '1': '4', '2': '5', '3': '7' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
            ],
            board: [{ label: 'row 0', value: '0  4  5  7', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'every-start',
      label: 'Every start',
      title: 'One trip per district, one row each',
      tone: 'blue',
      body: [
        'Now do the same trip from districts 1, 2 and 3. Each trip writes one [[blue|row]] of the cheat sheet.',
        'From 1, 2 or 3 nobody can drive into 0. So after settling the other three, the closest district left is 0 at ∞ — and the trip [[red|stops early]].',
      ],
      note: 'A district still at ∞ when it is picked can’t be reached at all, so nothing after it can be either.',
      scene: {
        kind: 'grid',
        headline: 'The cheat sheet, one trip at a time',
        ...labels,
        cells: [row0, blank, blank, blank],
        frames: [
          {
            hint: 'Row 0 comes from the trip we just took: 0, 4, 5, 7.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'trips', value: 'from 0', tone: 'green' }],
          },
          {
            hint: 'Trip from 1: settle 1, then 2 (1 min), then 3 (3 min). 0 is still ∞: stop.',
            values: [row0, row1, blank, blank],
            marks: [
              { r: 1, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'trips', value: 'from 0, 1', tone: 'green' }],
          },
          {
            hint: 'Trip from 2: settle 2, then 3 (2 min), then 1 (3 min, through 3). 0 stays ∞.',
            values: [row0, row1, row2, blank],
            marks: [
              { r: 2, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'trips', value: 'from 0, 1, 2', tone: 'green' }],
          },
          {
            hint: 'Trip from 3: settle 3, then 1 (1 min), then 2 (2 min, through 1). 0 stays ∞.',
            values: final,
            marks: [
              { r: 3, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 3, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'trips', value: 'from 0, 1, 2, 3', tone: 'green' }],
          },
          {
            hint: 'Four trips, four rows: the finished cheat sheet — the same table Floyd’s way makes.',
            marks: [{ r: 0, c: 0, r2: 3, c2: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'trips', value: 'all 4 done', tone: 'green' }],
            say: { text: 'every cell is the fastest time', tone: 'green' },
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
        'Each question is one look in the sheet: 0 → 3 is [[pink|7]], 2 → 1 is [[pink|3]].',
        '3 → 0 still says ∞ — no street ever leads into district 0 — so that answer is [[red|−1]].',
      ],
      note: 'Answer: [7, −1, 3] — the same as the main way.',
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
        'direct is the table of single streets. shortestDistances is one trip: used marks the settled districts, and each round scans all the districts for the closest one. allDistances is the cheat sheet.',
      ],
      note: 'No heap here: picking the closest is a plain scan of all n districts, which is fine on a table this dense.',
      scene: {
        kind: 'code',
        code: 'const INF = 1 << 30\n\nfunc floydWarshall(n int, edges [][]int, queries [][]int) []int {\n\tdirect := make([][]int, n)\n\tfor from := range direct {\n\t\tdirect[from] = make([]int, n)\n\t\tfor to := range direct[from] {\n\t\t\tdirect[from][to] = INF\n\t\t}\n\t\tdirect[from][from] = 0\n\t}\n\tfor _, edge := range edges {\n\t\tif edge[2] < direct[edge[0]][edge[1]] {\n\t\t\tdirect[edge[0]][edge[1]] = edge[2]\n\t\t}\n\t}\n\tallDistances := make([][]int, n)\n\tfor source := 0; source < n; source++ {\n\t\tallDistances[source] = shortestDistances(direct, source)\n\t}\n\tresults := make([]int, len(queries))\n\tfor index, query := range queries {\n\t\tfrom, to := query[0], query[1]\n\t\tif from < 0 || from >= n || to < 0 || to >= n || allDistances[from][to] >= INF {\n\t\t\tresults[index] = -1\n\t\t} else {\n\t\t\tresults[index] = allDistances[from][to]\n\t\t}\n\t}\n\treturn results\n}\n\nfunc shortestDistances(direct [][]int, source int) []int {\n\tdistances := make([]int, len(direct))\n\tused := make([]bool, len(direct))\n\tfor vertex := range distances {\n\t\tdistances[vertex] = INF\n\t}\n\tdistances[source] = 0\n\tfor range direct {\n\t\tvertex := -1\n\t\tfor candidate := 0; candidate < len(direct); candidate++ {\n\t\t\tif !used[candidate] && (vertex == -1 || distances[candidate] < distances[vertex]) {\n\t\t\t\tvertex = candidate\n\t\t\t}\n\t\t}\n\t\tif vertex == -1 || distances[vertex] == INF {\n\t\t\tbreak\n\t\t}\n\t\tused[vertex] = true\n\t\tfor neighbor, weight := range direct[vertex] {\n\t\t\tif weight == INF || distances[vertex]+weight >= distances[neighbor] {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tdistances[neighbor] = distances[vertex] + weight\n\t\t}\n\t}\n\treturn distances\n}\n',
        notes: [
          {
            match: 'const INF = 1 << 30',
            note: '∞: no street, or not reached',
            tone: 'purple',
            role: 'setup',
            why: 'Big enough to beat any real trip, small enough that adding a street can’t overflow.',
          },
          {
            match: 'direct := make([][]int, n)',
            note: 'the table of direct streets',
            tone: 'purple',
            role: 'setup',
            why: 'Row = start, column = end; each trip reads its row of streets from here.',
          },
          {
            match: 'for from := range direct {',
            note: 'every start district',
            tone: 'purple',
            role: 'loop',
            why: 'Four rows.',
          },
          {
            match: 'direct[from] = make([]int, n)',
            note: 'a row of 4 boxes',
            tone: 'purple',
            role: 'setup',
            why: 'One box per end district.',
          },
          {
            match: 'for to := range direct[from] {',
            note: 'every end district',
            tone: 'purple',
            role: 'loop',
            why: 'Fill the row before streets are written in.',
          },
          {
            match: 'direct[from][to] = INF',
            note: 'no street yet: ∞',
            tone: 'purple',
            role: 'store',
            why: 'Any real street will replace it.',
          },
          {
            match: 'direct[from][from] = 0',
            note: 'a district is 0 from itself',
            tone: 'purple',
            role: 'store',
            why: 'No driving needed.',
          },
          {
            match: 'for _, edge := range edges {',
            note: 'write in every street',
            tone: 'orange',
            role: 'loop',
            why: 'Six streets, two of them both from 1 to 2.',
          },
          {
            match: 'if edge[2] < direct[edge[0]][edge[1]] {',
            note: 'two streets? keep the faster',
            tone: 'orange',
            role: 'compare',
            why: '1 → 2 has a 3-minute and a 1-minute street; 1 wins.',
          },
          {
            match: 'direct[edge[0]][edge[1]] = edge[2]',
            note: 'the street’s minutes',
            tone: 'orange',
            role: 'store',
            why: 'One-way: only row from, column to.',
          },
          {
            match: 'allDistances := make([][]int, n)',
            note: 'the cheat sheet',
            tone: 'blue',
            role: 'setup',
            why: 'Filled one whole row per trip.',
          },
          {
            match: 'for source := 0; source < n; source++ {',
            note: 'start a trip from every district',
            tone: 'green',
            role: 'loop',
            why: 'n Dijkstra trips instead of Floyd’s n rounds of stopovers.',
          },
          {
            match: 'allDistances[source] = shortestDistances(direct, source)',
            note: 'one trip fills one row of the sheet',
            tone: 'green',
            role: 'recurse',
            why: 'From 0 the row is [0 4 5 7].',
          },
          {
            match: 'results := make([]int, len(queries))',
            note: 'one answer per question',
            tone: 'pink',
            role: 'setup',
            why: 'Three questions here.',
          },
          {
            match: 'for index, query := range queries {',
            note: 'every question',
            tone: 'pink',
            role: 'loop',
            why: 'Each one is a single look in the sheet.',
          },
          {
            match: 'from, to := query[0], query[1]',
            note: 'the two districts asked about',
            tone: 'pink',
            role: 'setup',
            why: 'Row and column of the sheet.',
          },
          {
            match:
              'if from < 0 || from >= n || to < 0 || to >= n || allDistances[from][to] >= INF {',
            note: 'no such district, or still ∞: −1',
            tone: 'red',
            role: 'guard',
            why: 'No street ever leads into 0, so 3 → 0 stays ∞.',
          },
          {
            match: 'results[index] = -1',
            note: 'can’t get there',
            tone: 'red',
            role: 'store',
            why: '−1 is the asked-for answer.',
          },
          {
            match: 'results[index] = allDistances[from][to]',
            note: 'the answer, straight from the sheet',
            tone: 'pink',
            role: 'lookup',
            why: '0 → 3 is 7, 2 → 1 is 3.',
          },
          {
            match: 'return results',
            note: '[7, −1, 3]',
            tone: 'pink',
            role: 'result',
            why: 'The same sheet Floyd’s fills, built one trip at a time.',
          },
          {
            match: 'distances := make([]int, len(direct))',
            note: 'times so far from the start',
            tone: 'teal',
            role: 'setup',
            why: 'One trip fills one row.',
          },
          {
            match: 'used := make([]bool, len(direct))',
            note: 'settled districts',
            tone: 'green',
            role: 'setup',
            why: 'A settled time is final.',
          },
          {
            match: 'for vertex := range distances {',
            note: 'every district',
            tone: 'teal',
            role: 'loop',
            why: 'Nothing reached yet.',
          },
          {
            match: 'distances[vertex] = INF',
            note: '∞ for now',
            tone: 'teal',
            role: 'store',
            why: 'Any real route beats it.',
          },
          {
            match: 'distances[source] = 0',
            note: 'the start is 0 minutes away',
            tone: 'teal',
            role: 'store',
            why: 'The trip grows from here.',
          },
          {
            match: 'for range direct {',
            note: 'settle one district per round',
            tone: 'green',
            role: 'loop',
            why: 'Four districts, at most four rounds.',
          },
          {
            match: 'vertex := -1',
            note: 'no pick yet',
            tone: 'blue',
            role: 'setup',
            why: 'The scan below picks the closest.',
          },
          {
            match: 'for candidate := 0; candidate < len(direct); candidate++ {',
            note: 'scan every district',
            tone: 'blue',
            role: 'loop',
            why: 'No heap: a plain scan is fine on a small dense table.',
          },
          {
            match:
              'if !used[candidate] && (vertex == -1 || distances[candidate] < distances[vertex]) {',
            note: 'find the closest unsettled district',
            tone: 'blue',
            role: 'compare',
            why: 'Closest first is Dijkstra’s rule: its time can’t get any better.',
          },
          {
            match: 'vertex = candidate',
            note: 'the closest so far',
            tone: 'blue',
            role: 'update',
            why: 'From 0: 0, then 1 (4), 2 (5), 3 (7).',
          },
          {
            match: 'if vertex == -1 || distances[vertex] == INF {',
            note: 'closest is ∞: the rest can’t be reached',
            tone: 'red',
            role: 'guard',
            why: 'From 1, 2 or 3, district 0 is still ∞, so the trip stops early.',
          },
          {
            match: 'break',
            note: 'end this trip',
            tone: 'red',
            role: 'guard',
            why: 'No more districts can be reached.',
          },
          {
            match: 'used[vertex] = true',
            note: 'settle it: its time is final',
            tone: 'green',
            role: 'store',
            why: 'Any other route would start with a longer street.',
          },
          {
            match: 'for neighbor, weight := range direct[vertex] {',
            note: 'every street out of it',
            tone: 'teal',
            role: 'loop',
            why: 'Read straight from the table’s row.',
          },
          {
            match: 'if weight == INF || distances[vertex]+weight >= distances[neighbor] {',
            note: 'no street, or not faster: skip',
            tone: 'teal',
            role: 'guard',
            why: 'In the trip from 0, settling 3 tries 3 → 1: 7 + 1 = 8, no better than 4.',
          },
          {
            match: 'continue',
            note: 'try the next street',
            tone: 'teal',
            role: 'guard',
            why: 'Keep the time already written.',
          },
          {
            match: 'distances[neighbor] = distances[vertex] + weight',
            note: 'write the faster time',
            tone: 'orange',
            role: 'store',
            why: 'From 1 (4), district 2 drops from 9 to 5.',
          },
          {
            match: 'return distances',
            note: 'one row of the sheet',
            tone: 'blue',
            role: 'result',
            why: 'From 0: [0 4 5 7].',
          },
        ],
        cost: {
          time: 'n trips × n rounds × n-district scans → O(V³ + E + Q)',
          space: 'street table plus the cheat sheet → O(V² + Q)',
        },
      },
    },
  ],
};

export default spec;
