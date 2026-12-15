import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 5, edges [0,1,4] [0,2,1] [1,2,2] [1,3,5] [2,3,8] [3,4,3] [2,4,6]
 * → mst [0,2,1] [1,2,2] [3,4,3] [1,3,5], total 11.
 * Traced scans from island 0 (each reads all 7 quotes):
 *   {0}: crossing 0-1(4) 0-2(1) → build 0-2
 *   {0,2}: 0-1(4) 1-2(2) 2-3(8) 2-4(6) → build 1-2
 *   {0,1,2}: 1-3(5) 2-3(8) 2-4(6) → build 1-3
 *   {0,1,2,3}: 3-4(3) 2-4(6) → build 3-4
 *   {all}: nothing crosses → stop; starts 1..4 already joined.
 * Report: stable sort by price, keep the ticked ones → 0-2, 1-2, 3-4, 1-3.
 */

const sea: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 36, y: 10 },
    { id: '2', x: 36, y: 90 },
    { id: '3', x: 70, y: 12 },
    { id: '4', x: 94, y: 70 },
  ],
  edges: [
    { from: '0', to: '1', weight: 4 },
    { from: '0', to: '2', weight: 1 },
    { from: '1', to: '2', weight: 2 },
    { from: '1', to: '3', weight: 5 },
    { from: '2', to: '3', weight: 8 },
    { from: '3', to: '4', weight: 3 },
    { from: '2', to: '4', weight: 6 },
  ],
};

type Mark = NonNullable<GraphFrame['edges']>[number];
const built = (from: string, to: string): Mark => ({ from, to, tone: 'green', style: 'bold' });
const crossing = (from: string, to: string): Mark => ({ from, to, tone: 'orange' });
const inside = (from: string, to: string): Mark => ({ from, to, tone: 'faint', style: 'cross' });

const goCode =
  'import "sort"\n\nfunc kruskal(n int, edges [][3]int) (mst [][3]int, total int) {\n\tmst = [][3]int{} // an edgeless graph returns an empty list, not nil\n\tinForest := make([]bool, n)\n\tchosen := make([]bool, len(edges))\n\tfor start := 0; start < n; start++ {\n\t\tif inForest[start] {\n\t\t\tcontinue\n\t\t}\n\t\tinForest[start] = true\n\t\tfor {\n\t\t\tbest := -1\n\t\t\tfor i, edge := range edges {\n\t\t\t\tif inForest[edge[0]] == inForest[edge[1]] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tif best == -1 || edge[2] < edges[best][2] {\n\t\t\t\t\tbest = i\n\t\t\t\t}\n\t\t\t}\n\t\t\tif best == -1 {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tchosen[best] = true\n\t\t\tinForest[edges[best][0]] = true\n\t\t\tinForest[edges[best][1]] = true\n\t\t}\n\t}\n\t// Report the tree the way Kruskal emits it: by weight, ties in input order.\n\torder := make([]int, len(edges))\n\tfor i := range order {\n\t\torder[i] = i\n\t}\n\tsort.SliceStable(order, func(a, b int) bool { return edges[order[a]][2] < edges[order[b]][2] })\n\tfor _, i := range order {\n\t\tif chosen[i] {\n\t\t\tmst = append(mst, edges[i])\n\t\t\ttotal += edges[i][2]\n\t\t}\n\t}\n\treturn mst, total\n}\n';

const spec: ScribbleSpec = {
  itemId: 'union-find',
  solution: {
    approachId: 'prim-cut-scan',
    label: 'Prim cut scan',
    file: 'variants/prim-cut-scan.go',
  },
  title: 'Cheapest bridges by growing one group',
  kicker: 'Five islands, seven bridge quotes, and one group that grows a bridge at a time',
  steps: [
    {
      id: 'story',
      label: 'The islands',
      title: 'Connect every island, cheaply',
      tone: 'teal',
      body: [
        'Five [[teal|islands]] want to be joined by bridges. Builders have quoted a price for seven possible bridges.',
        'Pick bridges so you can walk from any island to any other, and the [[pink|total price]] is as small as possible.',
      ],
      note: 'This cheapest “everyone connected” set is called a minimum spanning tree.',
      scene: {
        kind: 'story',
        headline: 'Join all five islands for the least coins',
        props: [
          { icon: 'island', label: 'Five islands', sub: 'numbered 0 to 4', tone: 'teal' },
          { icon: 'coin', label: 'Bridge quotes', sub: '7 prices', tone: 'orange' },
          { icon: 'trophy', label: 'Cheapest set', sub: 'all connected', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: grow one group, cheapest bridge out each time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort them all, or grow a group?',
      tone: 'pink',
      body: [
        'The main way sorts every quote by price and builds cheapest first, with [[purple|captains]] to spot bridges that would close a loop.',
        'This way grows [[blue|one group]] from island 0. Each round it reads every quote, finds the cheapest bridge from the group to an island outside it, and builds that. It is the idea behind **Prim’s algorithm**.',
      ],
      note: 'The Go function is still called kruskal, but inside there is no sort-first and no captains: it is a Prim-style scan.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick the bridges',
        cards: [
          {
            title: 'Cheapest first',
            lines: ['sort all quotes by price', 'captains spot loops', 'the main way'],
            value: 'O(E log E)',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Grow a group',
            lines: [
              'start at island 0',
              'cheapest bridge leaving it',
              'rescan all quotes each time',
            ],
            value: 'O(V · E)',
            tone: 'green',
            icon: 'island',
            wins: true,
          },
        ],
        footer: 'No captains needed — but every pick rescans every quote.',
      },
    },
    {
      id: 'the-line',
      label: 'Cross the line',
      title: 'Only bridges that cross the line',
      tone: 'orange',
      body: [
        'Draw a line around the [[blue|group]]. A bridge with **both** ends inside would only close a loop. A bridge with both ends outside can’t be reached yet. The useful ones [[orange|cross the line]]: one end in, one end out.',
        'The cheapest crossing bridge is always safe to build: the islands must be joined across that line somehow, and no crossing is cheaper.',
      ],
      note: 'In the code, inForest says which side of the line each island is on. Same side → skip the bridge.',
      scene: {
        ...sea,
        headline: 'Say islands 0, 1 and 2 are joined',
        frames: [
          {
            hint: '0-1 is inside the group and 3-4 is outside: skip both. The orange ones cross.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              inside('0', '1'),
              { from: '3', to: '4', tone: 'faint', style: 'dashed' },
              crossing('1', '3'),
              crossing('2', '3'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'inside', value: 'skip', tone: 'red' },
              { label: 'outside', value: 'skip', tone: 'red' },
              { label: 'crossing', value: 'cheapest wins', tone: 'orange' },
            ],
            say: { text: 'cheapest crossing: 1-3 for 5', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'grow',
      label: 'Grow the group',
      title: 'Scan, build, grow — until nothing crosses',
      tone: 'green',
      body: [
        'Start with island 0 alone. Each round, read [[orange|all seven quotes]], keep the cheapest one that crosses the line, build it, and pull its far island into the group.',
        'When a scan finds no crossing bridge, the group is done.',
      ],
      note: 'Orange = crosses the line this round. Green = built. A crossed-out bridge has both ends inside now.',
      scene: {
        ...sea,
        headline: 'Blue islands are in the group',
        frames: [
          {
            hint: 'Start at island 0: it joins the group. Nothing is built yet.',
            nodes: { '0': 'current' },
            tones: { '0': 'blue' },
            board: [
              { label: 'scan', value: '—', tone: 'purple' },
              { label: 'total', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan all 7 quotes. Only 0-1 (4) and 0-2 (1) cross the line.',
            tones: { '0': 'blue' },
            edges: [crossing('0', '1'), crossing('0', '2')],
            board: [
              { label: 'scan', value: '1', tone: 'purple' },
              { label: 'quotes read', value: '7', tone: 'teal' },
              { label: 'total', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '0-2 for 1 is the cheapest crossing bridge: build it. Island 2 joins.',
            nodes: { '2': 'current' },
            tones: { '0': 'blue', '2': 'blue' },
            edges: [built('0', '2')],
            board: [
              { label: 'scan', value: '1', tone: 'purple' },
              { label: 'quotes read', value: '7', tone: 'teal' },
              { label: 'total', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan again: 0-1 (4), 1-2 (2), 2-3 (8) and 2-4 (6) cross.',
            tones: { '0': 'blue', '2': 'blue' },
            edges: [
              built('0', '2'),
              crossing('0', '1'),
              crossing('1', '2'),
              crossing('2', '3'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'scan', value: '2', tone: 'purple' },
              { label: 'quotes read', value: '14', tone: 'teal' },
              { label: 'total', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: '1-2 for 2 is the cheapest: build it. Island 1 joins.',
            nodes: { '1': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            edges: [built('0', '2'), built('1', '2')],
            board: [
              { label: 'scan', value: '2', tone: 'purple' },
              { label: 'quotes read', value: '14', tone: 'teal' },
              { label: 'total', value: '1 + 2 = 3', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan again: 1-3 (5), 2-3 (8) and 2-4 (6) cross. 0-1 is inside now: skipped.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              inside('0', '1'),
              crossing('1', '3'),
              crossing('2', '3'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'scan', value: '3', tone: 'purple' },
              { label: 'quotes read', value: '21', tone: 'teal' },
              { label: 'total', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: '1-3 for 5 is the cheapest: build it. Island 3 joins.',
            nodes: { '3': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue' },
            edges: [built('0', '2'), built('1', '2'), inside('0', '1'), built('1', '3')],
            board: [
              { label: 'scan', value: '3', tone: 'purple' },
              { label: 'quotes read', value: '21', tone: 'teal' },
              { label: 'total', value: '3 + 5 = 8', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan again: 3-4 (3) and 2-4 (6) cross. 2-3 is inside now: skipped.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              built('1', '3'),
              inside('0', '1'),
              inside('2', '3'),
              crossing('3', '4'),
              crossing('2', '4'),
            ],
            board: [
              { label: 'scan', value: '4', tone: 'purple' },
              { label: 'quotes read', value: '28', tone: 'teal' },
              { label: 'total', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: '3-4 for 3 is the cheapest: build it. Island 4 joins — every island is in.',
            nodes: { '4': 'current' },
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              built('1', '3'),
              built('3', '4'),
              inside('0', '1'),
              inside('2', '3'),
            ],
            board: [
              { label: 'scan', value: '4', tone: 'purple' },
              { label: 'quotes read', value: '28', tone: 'teal' },
              { label: 'total', value: '8 + 3 = 11', tone: 'pink' },
            ],
          },
          {
            hint: 'One more scan: no quote crosses. Stop. Islands 1 to 4 are in, so no new start.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            edges: [
              built('0', '2'),
              built('1', '2'),
              built('1', '3'),
              built('3', '4'),
              inside('0', '1'),
              inside('2', '3'),
              inside('2', '4'),
            ],
            board: [
              { label: 'scan', value: '5', tone: 'purple' },
              { label: 'quotes read', value: '35', tone: 'teal' },
              { label: 'total', value: '11', tone: 'pink' },
            ],
            say: { text: 'one group, 4 bridges, 5 scans', tone: 'green' },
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
        'The code lists the tree the way Kruskal would: by price. It lines the quotes up by price and keeps the ticked ones, so 1-3 (built 3rd) comes after 3-4 (built 4th).',
        'Bridges: 0-2, 1-2, 3-4, 1-3. Total: [[pink|11 coins]] — the same tree the main way builds.',
      ],
      note: 'Answer: bridges 0-2, 1-2, 3-4, 1-3 — total 11 coins.',
      scene: {
        kind: 'array',
        headline: 'Ticked quotes, listed by price',
        rows: [
          { label: 'bridge', values: ['0-1', '0-2', '1-2', '1-3', '2-3', '3-4', '2-4'] },
          { label: 'price', values: [4, 1, 2, 5, 8, 3, 6] },
        ],
        frames: [
          {
            hint: 'The quotes in their own order. The 4 built bridges have a tick.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'green', style: 'done' },
              { row: 0, from: 5, tone: 'green', style: 'done' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 6, tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'Line the quotes up by price (ties keep their order). The ticks move with them.',
            fresh: true,
            values: [
              ['0-2', '1-2', '3-4', '0-1', '1-3', '2-4', '2-3'],
              [1, 2, 3, 4, 5, 6, 8],
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 5, to: 6, tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'Keep the ticked ones, left to right: 0-2, 1-2, 3-4, 1-3. 1 + 2 + 3 + 5 = 11.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 0, from: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'pink', style: 'ring' },
              { row: 1, from: 4, tone: 'pink', style: 'ring' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 5, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'bridges', value: '4', tone: 'blue' },
              { label: 'total', value: '11 coins', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Rescans add up',
      title: 'Every pick rescans every quote',
      tone: 'purple',
      body: [
        'Each pick reads all E quotes, and there are about V picks, so roughly **V × E** reads. On our map: 5 scans × 7 quotes = 35.',
        'Fine for small maps. But the main way sorts the quotes once, which grows far more slowly on big ones.',
      ],
      note: 'Real Prim keeps the crossing bridges in a heap so it can skip the rescans. This version keeps it simple.',
      scene: {
        kind: 'growth',
        headline: 'Reads ≈ islands × quotes',
        rows: [
          { left: '5 × 7', right: '35 reads' },
          { left: '1k × 3k', right: '~3 million reads' },
          { left: '100k × 300k', right: '~30 billion reads' },
        ],
        mood: 'worried',
        footer: 'Sorting 300k quotes (the main way): about 5 million steps.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'inForest is the line: true means inside the group. The inner for-loop is one scan, best is the cheapest crossing bridge, and chosen holds the ticks. The last part sorts by price for the report.',
      ],
      note: 'The outer start loop matters on a map in pieces: each piece gets its own group (a spanning forest).',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'mst = [][3]int{}',
            note: 'no bridges built yet',
            tone: 'pink',
            role: 'setup',
            why: 'An empty list, not nil, so an island map with no quotes still returns a list.',
          },
          {
            match: 'inForest := make([]bool, n)',
            note: 'which islands are in the group',
            tone: 'blue',
            role: 'setup',
            why: 'A yes/no per island replaces the main way’s captains.',
          },
          {
            match: 'chosen := make([]bool, len(edges))',
            note: 'a tick for each built bridge',
            tone: 'green',
            role: 'setup',
            why: 'Ticks let the report list bridges by price later.',
          },
          {
            match: 'for start := 0; start < n; start++ {',
            note: 'a new group for each unjoined island',
            tone: 'purple',
            role: 'loop',
            why: 'One group covers all five here; starts 1–4 are already joined.',
          },
          {
            match: 'if inForest[start] {',
            note: 'already joined?',
            tone: 'purple',
            role: 'guard',
            why: 'Islands pulled in by an earlier group are skipped.',
          },
          {
            match: 'continue',
            note: 'next island',
            tone: 'purple',
            role: 'guard',
            why: 'Nothing new to grow.',
          },
          {
            match: 'inForest[start] = true',
            note: 'the start island joins',
            tone: 'blue',
            role: 'store',
            why: 'Island 0 alone at first.',
          },
          {
            match: 'for {',
            note: 'grow until nothing crosses',
            tone: 'green',
            role: 'loop',
            why: 'One bridge per round; 4 rounds build 4 bridges, the 5th finds none.',
          },
          {
            match: 'best := -1',
            note: 'no crossing bridge yet',
            tone: 'orange',
            role: 'setup',
            why: 'Stays −1 if nothing crosses the line.',
          },
          {
            match: 'for i, edge := range edges {',
            note: 'read every quote, every round',
            tone: 'orange',
            role: 'loop',
            why: 'No heap or sort: 5 rounds × 7 quotes = 35 reads.',
          },
          {
            match: 'if inForest[edge[0]] == inForest[edge[1]] {',
            note: 'same side of the line? skip',
            tone: 'red',
            role: 'guard',
            why: 'Both in would close a loop; both out can’t be reached yet.',
          },
          {
            match: 'continue',
            note: 'not a crossing bridge',
            tone: 'red',
            role: 'guard',
            why: 'Only bridges with one end in and one out count.',
          },
          {
            match: 'if best == -1 || edge[2] < edges[best][2] {',
            note: 'cheapest crossing bridge so far',
            tone: 'orange',
            role: 'compare',
            why: 'From {0}: 0-2 (1) beats 0-1 (4).',
          },
          {
            match: 'best = i',
            note: 'remember it',
            tone: 'orange',
            role: 'update',
            why: 'The cheapest crossing bridge is always safe to build.',
          },
          {
            match: 'if best == -1 {',
            note: 'nothing crosses: this group is done',
            tone: 'purple',
            role: 'guard',
            why: 'Every island is in, so no quote crosses.',
          },
          {
            match: 'break',
            note: 'stop growing',
            tone: 'purple',
            role: 'guard',
            why: 'Back to the outer loop.',
          },
          {
            match: 'chosen[best] = true',
            note: 'build it',
            tone: 'green',
            role: 'store',
            why: 'Built in the order 0-2, 1-2, 1-3, 3-4.',
          },
          {
            match: 'inForest[edges[best][0]] = true',
            note: 'mark both ends as in the group…',
            tone: 'blue',
            role: 'store',
            why: 'Simpler than working out which end is new: one of these was already in.',
          },
          {
            match: 'inForest[edges[best][1]] = true',
            note: '…pulling the far island in',
            tone: 'blue',
            role: 'store',
            why: 'The group grows by exactly one island.',
          },
          {
            match: 'order := make([]int, len(edges))',
            note: 'quote numbers 0..6',
            tone: 'pink',
            role: 'setup',
            why: 'Sorted by price below, without moving the quotes.',
          },
          {
            match: 'for i := range order {',
            note: 'every quote',
            tone: 'pink',
            role: 'loop',
            why: 'Fill in 0, 1, 2…',
          },
          {
            match: 'order[i] = i',
            note: 'its own number',
            tone: 'pink',
            role: 'store',
            why: 'The list to sort.',
          },
          {
            match:
              'sort.SliceStable(order, func(a, b int) bool { return edges[order[a]][2] < edges[order[b]][2] })',
            note: 'line the quotes up by price',
            tone: 'pink',
            role: 'sort',
            why: 'Stable keeps ties in input order, matching Kruskal’s output exactly.',
          },
          {
            match: 'for _, i := range order {',
            note: 'quotes, cheapest first',
            tone: 'pink',
            role: 'loop',
            why: 'Walk the price line.',
          },
          {
            match: 'if chosen[i] {',
            note: 'keep the ticked ones',
            tone: 'green',
            role: 'lookup',
            why: 'So 1-3 (built 3rd) comes after 3-4 (built 4th).',
          },
          {
            match: 'mst = append(mst, edges[i])',
            note: 'add it to the tree',
            tone: 'green',
            role: 'push',
            why: '0-2, 1-2, 3-4, 1-3.',
          },
          {
            match: 'total += edges[i][2]',
            note: 'add up the price',
            tone: 'pink',
            role: 'update',
            why: '1 + 2 + 3 + 5 = 11.',
          },
          {
            match: 'return mst, total',
            note: 'the tree and its price',
            tone: 'pink',
            role: 'result',
            why: '11 coins: the same tree the main way builds.',
          },
        ],
        cost: {
          time: 'a full scan per pick, plus a sort → O(V·E + E log E)',
          space: 'group flags, ticks and the sort order → O(V + E)',
        },
      },
    },
  ],
};

export default spec;
