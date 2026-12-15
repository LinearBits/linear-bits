import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 5, edges [0,1,4] [0,2,1] [1,2,2] [1,3,5] [2,3,8] [3,4,3] [2,4,6]
 * → mst [0,2,1] [1,2,2] [3,4,3] [1,3,5], total 11 (traced: 0-1 skipped as a
 * loop, loop stops before 2-4 and 2-3 are looked at). Traced parents:
 * 2→0, 1→0 (rank 1 > 0), 4→3, 3→0; path halving never moves an arrow here.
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

/**
 * Parent arrows (child → parent), hidden until a frame draws them. A mark
 * drawn child → parent picks the arrow; each bridge runs from the parent's
 * end, so it bows aside from an arrow on the same pair.
 */
const withArrows = (...pairs: [string, string][]): Omit<GraphScene, 'frames' | 'headline'> => ({
  ...sea,
  edges: [...pairs.map(([from, to]) => ({ from, to, hidden: true, directed: true })), ...sea.edges],
});

type Mark = NonNullable<GraphFrame['edges']>[number];
const arrow = (from: string, to: string): Mark => ({ from, to, tone: 'purple' });

const allCaps = { '0': 'cap', '1': 'cap', '2': 'cap', '3': 'cap', '4': 'cap' };

const spec: ScribbleSpec = {
  itemId: 'union-find',
  title: 'How Union-Find + Kruskal works',
  kicker: 'Five islands, seven bridge quotes, and captains who keep score',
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
        footer: 'You don’t have to build every bridge — just enough.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Draw the quotes',
      tone: 'blue',
      body: [
        'Each island is a **node** and each quoted bridge is an **edge** with its price on it.',
        'Five islands need only [[blue|four bridges]] to be connected: a fifth would always close a loop you could already walk round.',
      ],
      note: 'n islands → exactly n − 1 bridges in the best plan.',
      scene: {
        ...sea,
        headline: 'Seven quotes, but we only need four bridges',
        frames: [
          {
            hint: 'Prices on the bridges: 1, 2, 3, 4, 5, 6 and 8 coins.',
            board: [{ label: 'bridges', value: '5 − 1 = 4', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Try every set?',
      title: 'Try every set, or cheapest first?',
      tone: 'pink',
      body: [
        'You could try every group of 4 bridges out of 7 — that is 35 groups — and keep the cheapest that connects everyone. More islands, and that count explodes.',
        'Or be greedy in a safe way: take bridges [[green|cheapest first]], but **skip** any bridge that would only close a loop.',
      ],
      note: 'Cheapest-first that skips loops is called Kruskal’s algorithm.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to choose',
        cards: [
          {
            title: 'Every group of 4',
            lines: ['35 groups to check', 'grows like crazy', 'test each one'],
            value: 'slow',
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'Cheapest first',
            lines: ['sort by price', 'build if it joins groups', 'skip if it makes a loop'],
            value: 'Kruskal',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'captains',
      label: 'Captains',
      title: 'Every group has a captain',
      tone: 'purple',
      body: [
        'How do we know a bridge makes a loop? Give every connected group a [[purple|captain]]. Each island keeps an [[purple|arrow]]: **2 → 0** means “island 2, ask island 0”.',
        'Follow arrows until you reach an island marked **cap**. Two islands with the same captain are already connected.',
      ],
      note: 'This arrow trick is called Union-Find: find = follow arrows, union = make one captain point to the other.',
      scene: {
        ...withArrows(['2', '0'], ['1', '0']),
        headline: 'At the start, everyone is their own captain',
        frames: [
          {
            hint: 'No bridges yet: five groups of one, five captains.',
            tags: allCaps,
          },
          {
            hint: 'Later on: 1 and 2 point to captain 0. Same captain → already connected.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            tags: { '0': 'cap', '3': 'cap', '4': 'cap' },
            edges: [
              { from: '0', to: '2', tone: 'blue' },
              { from: '1', to: '2', tone: 'blue' },
              arrow('2', '0'),
              arrow('1', '0'),
            ],
            say: { text: 'find(1) = 0, find(2) = 0 → same group', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Cheapest first',
      title: 'Build cheapest first, skip loops',
      tone: 'green',
      body: [
        'Sort the bridges by price. For each one, find both captains. [[green|Different]]? Build it and make one captain report to the other. [[red|Same]]? Skip — it would close a loop.',
        'Stop once you have built 4.',
      ],
      note: 'When two captains merge, the one with the shorter arrow chain goes under the other (that’s the “rank”).',
      scene: {
        ...withArrows(['2', '0'], ['1', '0'], ['4', '3'], ['3', '0']),
        headline: 'Bridges in price order',
        frames: [
          {
            hint: 'Sorted by price: 0-2, 1-2, 3-4, 0-1, 1-3, 2-4, 2-3.',
            tags: allCaps,
            strip: { label: 'to do', items: ['0-2', '1-2', '3-4', '0-1', '1-3', '2-4', '2-3'] },
            board: [{ label: 'total', value: '0', tone: 'pink' }],
          },
          {
            hint: '0-2 for 1 coin: captains 0 and 2 differ. Build it! Island 2 now reports to 0.',
            tones: { '0': 'blue', '2': 'blue' },
            tags: { '0': 'cap', '1': 'cap', '3': 'cap', '4': 'cap' },
            edges: [{ from: '0', to: '2', tone: 'green' }, arrow('2', '0')],
            strip: { label: 'to do', items: ['1-2', '3-4', '0-1', '1-3', '2-4', '2-3'] },
            board: [{ label: 'total', value: '1', tone: 'pink' }],
          },
          {
            hint: '1-2 for 2: captains 1 and 0 differ. Build! Group 0 is taller, so 1 reports to 0.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue' },
            tags: { '0': 'cap', '3': 'cap', '4': 'cap' },
            edges: [
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              arrow('2', '0'),
              arrow('1', '0'),
            ],
            strip: { label: 'to do', items: ['3-4', '0-1', '1-3', '2-4', '2-3'] },
            board: [{ label: 'total', value: '1 + 2 = 3', tone: 'pink' }],
          },
          {
            hint: '3-4 for 3: captains 3 and 4 differ. Build! Island 4 reports to 3.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'orange', '4': 'orange' },
            tags: { '0': 'cap', '3': 'cap' },
            edges: [
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
              arrow('2', '0'),
              arrow('1', '0'),
              arrow('4', '3'),
            ],
            strip: { label: 'to do', items: ['0-1', '1-3', '2-4', '2-3'] },
            board: [{ label: 'total', value: '3 + 3 = 6', tone: 'pink' }],
          },
          {
            hint: '0-1 for 4: both captains are 0 — already connected. Skip, it would make a loop.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'orange', '4': 'orange' },
            tags: { '0': 'cap', '3': 'cap' },
            edges: [
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
              { from: '0', to: '1', tone: 'red', style: 'cross' },
              arrow('2', '0'),
              arrow('1', '0'),
              arrow('4', '3'),
            ],
            strip: { label: 'to do', items: ['1-3', '2-4', '2-3'] },
            board: [{ label: 'total', value: '6', tone: 'pink' }],
            say: { text: 'same captain → loop → skip', tone: 'red' },
          },
          {
            hint: '1-3 for 5: captains 0 and 3 differ. Build! Captain 3 now reports to 0.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            tags: { '0': 'cap' },
            edges: [
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              arrow('2', '0'),
              arrow('1', '0'),
              arrow('4', '3'),
              arrow('3', '0'),
            ],
            strip: { label: 'to do', items: ['2-4', '2-3'] },
            board: [{ label: 'total', value: '6 + 5 = 11', tone: 'pink' }],
          },
          {
            hint: 'That’s 4 bridges = 5 − 1. Stop! The 6 and 8 coin quotes are never even tried.',
            tones: { '0': 'blue', '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue' },
            tags: { '0': 'cap' },
            edges: [
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '2', to: '3', tone: 'faint', style: 'dashed' },
              arrow('2', '0'),
              arrow('1', '0'),
              arrow('4', '3'),
              arrow('3', '0'),
            ],
            strip: { label: 'to do', items: ['2-4', '2-3'] },
            board: [{ label: 'total', value: '11', tone: 'pink' }],
            say: { text: 'one group, one captain: done', tone: 'green' },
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
        'Bridges in the order we built them: 0-2 (1), 1-2 (2), 3-4 (3), 1-3 (5). Total: [[pink|11 coins]].',
        'Every island is reachable, and there is no loop — not a single coin wasted.',
      ],
      note: 'Answer: bridges 0-2, 1-2, 3-4, 1-3 — total 11 coins.',
      scene: {
        ...sea,
        headline: 'The cheapest bridge network',
        frames: [
          {
            hint: 'Four bridges, 1 + 2 + 3 + 5 = 11 coins.',
            tones: { '0': 'pink', '1': 'pink', '2': 'pink', '3': 'pink', '4': 'pink' },
            edges: [
              { from: '0', to: '2', tone: 'pink' },
              { from: '1', to: '2', tone: 'pink' },
              { from: '3', to: '4', tone: 'pink' },
              { from: '1', to: '3', tone: 'pink' },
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The DSU (disjoint-set union) is the captains: parent is each island’s arrow, rank keeps the arrow chains short. Kruskal is a sort plus one loop.',
      ],
      note: 'Sorting costs the most; each find is almost instant thanks to the shortcuts.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype DSU struct {\n\tparent []int\n\trank   []int\n}\n\nfunc newDSU(n int) *DSU {\n\tp := make([]int, n)\n\tfor i := range p {\n\t\tp[i] = i\n\t}\n\treturn &DSU{parent: p, rank: make([]int, n)}\n}\n\nfunc (d *DSU) find(x int) int {\n\tfor d.parent[x] != x {\n\t\td.parent[x] = d.parent[d.parent[x]] // path compression\n\t\tx = d.parent[x]\n\t}\n\treturn x\n}\n\nfunc (d *DSU) union(a, b int) bool {\n\tra, rb := d.find(a), d.find(b)\n\tif ra == rb {\n\t\treturn false // same set -> would form a cycle\n\t}\n\tif d.rank[ra] < d.rank[rb] {\n\t\tra, rb = rb, ra\n\t}\n\td.parent[rb] = ra\n\tif d.rank[ra] == d.rank[rb] {\n\t\td.rank[ra]++\n\t}\n\treturn true\n}\n\nfunc kruskal(n int, edges [][3]int) (mst [][3]int, total int) {\n\tmst = [][3]int{} // an edgeless graph returns an empty list, not nil\n\t// Stable: equal weights keep input order, so the tree and its order are deterministic.\n\tsort.SliceStable(edges, func(i, j int) bool { return edges[i][2] < edges[j][2] })\n\tdsu := newDSU(n)\n\tfor _, e := range edges {\n\t\tif len(mst) == n-1 {\n\t\t\tbreak\n\t\t}\n\t\tif dsu.union(e[0], e[1]) {\n\t\t\tmst = append(mst, e)\n\t\t\ttotal += e[2]\n\t\t}\n\t}\n\treturn mst, total\n}\n',
        notes: [
          {
            match: 'p := make([]int, n)',
            note: 'an arrow for each island',
            tone: 'purple',
            role: 'setup',
            why: 'Following arrows up to a captain names an island’s group.',
          },
          {
            match: 'for i := range p {',
            note: 'every island',
            tone: 'purple',
            role: 'loop',
            why: 'Before any bridge, every island is alone.',
          },
          {
            match: 'p[i] = i',
            note: 'everyone starts as their own captain',
            tone: 'purple',
            role: 'store',
            why: 'Pointing at yourself marks a captain.',
          },
          {
            match: 'return &DSU{parent: p, rank: make([]int, n)}',
            note: 'the captains, ready',
            tone: 'purple',
            role: 'result',
            why: 'Ranks start at 0: every group is one island tall.',
          },
          {
            match: 'for d.parent[x] != x {',
            note: 'find: follow arrows to the captain',
            tone: 'purple',
            role: 'loop',
            why: 'Only the captain points at itself.',
          },
          {
            match: 'd.parent[x] = d.parent[d.parent[x]]',
            note: 'shortcut: skip to the grandparent',
            tone: 'teal',
            role: 'store',
            why: 'Halving the path keeps arrow chains short; here no arrow ever needs to move.',
          },
          {
            match: 'x = d.parent[x]',
            note: 'climb one arrow',
            tone: 'purple',
            role: 'move',
            why: 'Keeps going until the captain.',
          },
          {
            match: 'return x',
            note: 'the captain',
            tone: 'purple',
            role: 'result',
            why: 'Same captain means the islands are already connected.',
          },
          {
            match: 'ra, rb := d.find(a), d.find(b)',
            note: 'both captains',
            tone: 'purple',
            role: 'lookup',
            why: 'A bridge only joins anything new if the captains differ.',
          },
          {
            match: 'if ra == rb {',
            note: 'same captain → loop → skip',
            tone: 'red',
            role: 'compare',
            why: '0-1 (price 4) is skipped: 0 and 1 are already joined through 2.',
          },
          {
            match: 'return false',
            note: 'don’t build it',
            tone: 'red',
            role: 'result',
            why: 'Tells kruskal not to pay for this bridge.',
          },
          {
            match: 'if d.rank[ra] < d.rank[rb] {',
            note: 'shorter group goes under taller',
            tone: 'orange',
            role: 'compare',
            why: 'Hanging the shorter tree under the taller keeps every find quick.',
          },
          {
            match: 'ra, rb = rb, ra',
            note: 'swap so ra is taller',
            tone: 'orange',
            role: 'move',
            why: 'ra is always the captain that stays.',
          },
          {
            match: 'd.parent[rb] = ra',
            note: 'union: one captain reports to the other',
            tone: 'blue',
            role: 'store',
            why: '2 → 0 first, then 1 → 0 because 0’s rank is higher.',
          },
          {
            match: 'if d.rank[ra] == d.rank[rb] {',
            note: 'same height?',
            tone: 'orange',
            role: 'compare',
            why: 'Only joining two equal trees makes the result taller.',
          },
          {
            match: 'd.rank[ra]++',
            note: 'the tree grows one taller',
            tone: 'orange',
            role: 'update',
            why: 'After 0-2, captain 0 has rank 1.',
          },
          {
            match: 'return true',
            note: 'built: groups joined',
            tone: 'green',
            role: 'result',
            why: 'Tells kruskal to add this bridge.',
          },
          {
            match: 'mst = [][3]int{}',
            note: 'no bridges built yet',
            tone: 'pink',
            role: 'setup',
            why: 'An empty list, not nil, so a graph with no bridges still returns [].',
          },
          {
            match:
              'sort.SliceStable(edges, func(i, j int) bool { return edges[i][2] < edges[j][2] })',
            note: 'cheapest bridges first',
            tone: 'green',
            role: 'sort',
            why: 'Taking cheapest first is what makes the total smallest; stable keeps ties in input order.',
          },
          {
            match: 'dsu := newDSU(n)',
            note: 'five captains',
            tone: 'purple',
            role: 'setup',
            why: 'Every island starts in its own group.',
          },
          {
            match: 'for _, e := range edges {',
            note: 'each bridge, cheapest first',
            tone: 'green',
            role: 'loop',
            why: '1, 2, 3, 4, 5… each is built or skipped once.',
          },
          {
            match: 'if len(mst) == n-1 {',
            note: 'n − 1 bridges built: stop',
            tone: 'pink',
            role: 'compare',
            why: 'Five islands need only four bridges; any more would close a loop.',
          },
          {
            match: 'break',
            note: 'done',
            tone: 'pink',
            role: 'guard',
            why: '2-4 and 2-3 are never even looked at.',
          },
          {
            match: 'if dsu.union(e[0], e[1]) {',
            note: 'different groups? build it',
            tone: 'green',
            role: 'compare',
            why: 'union both checks for a loop and joins the groups in one call.',
          },
          {
            match: 'mst = append(mst, e)',
            note: 'add the bridge',
            tone: 'green',
            role: 'push',
            why: 'Built in order 0-2, 1-2, 3-4, 1-3.',
          },
          {
            match: 'total += e[2]',
            note: 'pay for the bridge',
            tone: 'pink',
            role: 'update',
            why: '1 + 2 + 3 + 5 = 11 coins.',
          },
          {
            match: 'return mst, total',
            note: 'the bridges and the bill',
            tone: 'pink',
            role: 'result',
            why: 'Four bridges for 11 coins.',
          },
        ],
        cost: {
          time: 'sorting the quotes → O(E log E)',
          space: 'an arrow and a rank per island → O(V)',
        },
      },
    },
  ],
};

export default spec;
