import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: vals [2,1,2,3,1,3,2], edges [[0,1],[1,2],[2,3],[3,4],[4,5],[3,6]] → 9
 * (same as the main way). Nodes 0–6 are drawn as campsites A–G.
 * Traced: order B E A C G D F (sort.Slice keeps ties in id order here).
 *   height 1: B, E on; every neighbour off → no joins, +0 → 7
 *   height 2: A, C, G on; A–B: sizes 1,1 → parent[B]=A (2); C–B: C(1) < A(2) → parent[C]=A (3);
 *             C–D, G–D off. Counts: pond A {A, C} → +1, G alone → 8
 *   height 3: D, F on; D–C → parent[D]=A (4); D–E → parent[E]=A (5); D–G → parent[G]=A (6);
 *             F–E → parent[F]=A (7). Counts: pond A {D, F} → +1 → 9
 * Pond colours follow the leader: A green, B blue, E teal, C purple, G orange, D pink, F yellow.
 */

const trails: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'A', x: 6, y: 45 },
    { id: 'B', x: 22, y: 75 },
    { id: 'C', x: 38, y: 45 },
    { id: 'D', x: 56, y: 12 },
    { id: 'E', x: 74, y: 75 },
    { id: 'F', x: 92, y: 12 },
    { id: 'G', x: 56, y: 45 },
  ],
  edges: [
    { from: 'A', to: 'B' },
    { from: 'B', to: 'C' },
    { from: 'C', to: 'D' },
    { from: 'D', to: 'E' },
    { from: 'E', to: 'F' },
    { from: 'D', to: 'G' },
  ],
};

const heights = { A: '2', B: '1', C: '2', D: '3', E: '1', F: '3', G: '2' };

const spec: ScribbleSpec = {
  itemId: 'imp-18-number-of-good-paths',
  solution: {
    approachId: 'active-value-groups-union-find',
    label: 'Active value-group union-find',
    file: 'variants/active-value-groups-union-find.go',
  },
  title: 'Good Paths, one height group at a time',
  kicker: 'Seven campsites, a rising lake, and a whole height switched on at once',
  steps: [
    {
      id: 'story',
      label: 'The campsites',
      title: 'Count the good hikes',
      tone: 'teal',
      body: [
        'Seven campsites sit on hills, joined by trails into a **tree**: exactly one route between any two campsites. Each campsite has a [[orange|height]].',
        'A [[green|good hike]] starts and ends at campsites of the **same height** and never climbs higher than that on the way. How many good hikes are there?',
      ],
      note: 'A single campsite counts as a hike. A → C and C → A are the same hike. Campsites A–G are nodes 0–6 in the code.',
      scene: {
        kind: 'story',
        headline: 'Same height at both ends, never higher',
        props: [
          { icon: 'mountain', label: 'Campsites', sub: '7, with heights', tone: 'orange' },
          { icon: 'map', label: 'Trails', sub: 'one route each', tone: 'blue' },
          { icon: 'flag', label: 'Good hikes', sub: 'how many?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: switch on a whole height at once.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One campsite, or a whole height?',
      tone: 'pink',
      body: [
        'Both ways let a lake rise from the lowest campsites up, and count pairs of equal height that end up in the same pond.',
        'The main way floods one campsite at a time and joins it to neighbours that are not higher. This way switches on a whole height group [[green|at once]], then joins each to neighbours already switched on. When ponds join, the [[purple|bigger]] one’s leader stays boss.',
        'Same sort, same counting, same speed.',
      ],
      note: 'An “on” flag replaces the height comparison: on means “not higher than me”.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to flood the map',
        cards: [
          {
            title: 'Rising lake',
            lines: [
              'one campsite at a time',
              'join neighbours not higher',
              'higher leader stays boss',
            ],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Height groups',
            lines: [
              'a whole height switches on',
              'join switched-on neighbours',
              'bigger pond stays boss',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'Here we follow the height groups.',
      },
    },
    {
      id: 'line-up',
      label: 'Line up by height',
      title: 'Line up, then take a group',
      tone: 'orange',
      body: [
        'Sort the campsites by height. Then take them a [[orange|group]] at a time: start marks the first campsite of a height, and end walks right until the height changes.',
        'Every campsite in the group is switched [[green|on]] before any joining happens.',
      ],
      note: 'Switched on = underwater: you can paddle along a trail between two switched-on campsites.',
      scene: {
        kind: 'array',
        headline: 'Campsites sorted by height',
        rows: [
          { label: 'campsite', values: ['B', 'E', 'A', 'C', 'G', 'D', 'F'] },
          { label: 'height', values: [1, 1, 2, 2, 2, 3, 3] },
          { label: 'on', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Sorted by height: B, E (1), then A, C, G (2), then D, F (3). All off.',
          },
          {
            hint: 'Group 1: start = 0, and end stops at 2, the first taller campsite. B and E go on.',
            values: [
              ['B', 'E', 'A', 'C', 'G', 'D', 'F'],
              [1, 1, 2, 2, 2, 3, 3],
              ['✓', '✓', '', '', '', '', ''],
            ],
            pointers: [
              { row: 2, at: 0, label: 'start', tone: 'blue' },
              { row: 2, at: 2, label: 'end', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'group', value: 'height 1', tone: 'orange' }],
          },
          {
            hint: 'Group 2: start = 2, end = 5. A, C and G all go on together.',
            values: [
              ['B', 'E', 'A', 'C', 'G', 'D', 'F'],
              [1, 1, 2, 2, 2, 3, 3],
              ['✓', '✓', '✓', '✓', '✓', '', ''],
            ],
            pointers: [
              { row: 2, at: 2, label: 'start', tone: 'blue' },
              { row: 2, at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 2, to: 4, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'group', value: 'height 2', tone: 'orange' }],
          },
          {
            hint: 'Group 3: start = 5, and end runs off the end of the line. D and F go on.',
            values: [
              ['B', 'E', 'A', 'C', 'G', 'D', 'F'],
              [1, 1, 2, 2, 2, 3, 3],
              ['✓', '✓', '✓', '✓', '✓', '✓', '✓'],
            ],
            pointers: [
              { row: 2, at: 5, label: 'start', tone: 'blue' },
              { row: 2, at: 7, label: 'end', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 5, to: 6, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'group', value: 'height 3', tone: 'orange' }],
            say: { text: 'Between groups: join ponds, then count.', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'low-water',
      label: 'Heights 1 and 2',
      title: 'Switch on heights 1 and 2',
      tone: 'green',
      body: [
        'Colours are ponds; grey campsites are still off. After a group is switched on, each of its campsites joins any neighbour that is on.',
        'Then count the group per pond: c campsites of this height in one pond give [[pink|c × (c − 1) ÷ 2]] new good hikes.',
      ],
      note: 'When two ponds join, the smaller pond’s leader points to the bigger pond’s leader.',
      scene: {
        ...trails,
        headline: 'Colours are ponds · grey is off',
        frames: [
          {
            hint: 'Nothing is on yet. Each campsite alone is already a good hike: 7.',
            tags: heights,
            nodes: { A: 'dim', B: 'dim', C: 'dim', D: 'dim', E: 'dim', F: 'dim', G: 'dim' },
            board: [
              { label: 'height', value: '–', tone: 'orange' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Height 1: B and E go on. All their neighbours are off: no joins, so +0.',
            tags: heights,
            tones: { B: 'blue', E: 'teal' },
            nodes: { A: 'dim', C: 'dim', D: 'dim', F: 'dim', G: 'dim' },
            edges: [
              { from: 'A', to: 'B', tone: 'faint', style: 'cross' },
              { from: 'B', to: 'C', tone: 'faint', style: 'cross' },
              { from: 'D', to: 'E', tone: 'faint', style: 'cross' },
              { from: 'E', to: 'F', tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'height', value: '1', tone: 'orange' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Height 2: A, C and G all go on together, each still a pond of its own.',
            tags: heights,
            tones: { A: 'green', B: 'blue', C: 'purple', E: 'teal', G: 'orange' },
            nodes: { A: 'frontier', C: 'frontier', G: 'frontier', D: 'dim', F: 'dim' },
            board: [
              { label: 'height', value: '2', tone: 'orange' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'A’s neighbour B is on: join. Both ponds have size 1, so B’s joins A’s. Leader A.',
            tags: heights,
            tones: { A: 'green', B: 'green', C: 'purple', E: 'teal', G: 'orange' },
            nodes: { A: 'current', D: 'dim', F: 'dim' },
            edges: [{ from: 'A', to: 'B', tone: 'green' }],
            board: [
              { label: 'height', value: '2', tone: 'orange' },
              { label: 'pond A', value: 'size 2', tone: 'green' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'C’s neighbour B is on: C’s pond (size 1) joins the bigger pond A. D is off: skip.',
            tags: heights,
            tones: { A: 'green', B: 'green', C: 'green', E: 'teal', G: 'orange' },
            nodes: { C: 'current', D: 'dim', F: 'dim' },
            edges: [
              { from: 'A', to: 'B', tone: 'green', style: 'dashed' },
              { from: 'B', to: 'C', tone: 'green' },
              { from: 'C', to: 'D', tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'orange' },
              { label: 'pond A', value: 'size 3', tone: 'green' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'G’s only neighbour, D, is off. G stays a pond on its own.',
            tags: heights,
            tones: { A: 'green', B: 'green', C: 'green', E: 'teal', G: 'orange' },
            nodes: { G: 'current', D: 'dim', F: 'dim' },
            edges: [{ from: 'D', to: 'G', tone: 'faint', style: 'cross' }],
            board: [
              { label: 'height', value: '2', tone: 'orange' },
              { label: 'pond A', value: 'size 3', tone: 'green' },
              { label: 'good', value: '7', tone: 'pink' },
            ],
          },
          {
            hint: 'Count height 2: A and C share pond A → 2 × 1 ÷ 2 = 1. G alone → 0. Good: 8.',
            tags: heights,
            tones: { A: 'green', B: 'green', C: 'green', E: 'teal', G: 'orange' },
            nodes: { A: 'done', C: 'done', D: 'dim', F: 'dim' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'B', to: 'C', tone: 'green' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'orange' },
              { label: 'pond A', value: 'size 3', tone: 'green' },
              { label: 'good', value: '8', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'high-water',
      label: 'Height 3',
      title: 'Switch on height 3',
      tone: 'blue',
      body: [
        'D and F go on. Now every neighbour of D is on, so the joins come quickly — and each time the smaller pond joins the bigger one, pond A keeps growing.',
      ],
      note: 'A has height 2, yet it leads a pond with height-3 campsites in it. That’s fine: the count only asks “same pond?”.',
      scene: {
        ...trails,
        headline: 'Colours are ponds',
        frames: [
          {
            hint: 'Height 3: D and F go on together. Now every campsite is on.',
            tags: heights,
            tones: {
              A: 'green',
              B: 'green',
              C: 'green',
              D: 'pink',
              E: 'teal',
              F: 'yellow',
              G: 'orange',
            },
            nodes: { D: 'frontier', F: 'frontier' },
            board: [
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'pond A', value: 'size 3', tone: 'green' },
              { label: 'good', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'D meets C, E and G, all on. D joins pond A (4), then E’s pond (5), then G’s (6).',
            tags: heights,
            tones: {
              A: 'green',
              B: 'green',
              C: 'green',
              D: 'green',
              E: 'green',
              F: 'yellow',
              G: 'green',
            },
            nodes: { D: 'current' },
            edges: [
              { from: 'C', to: 'D', tone: 'green' },
              { from: 'D', to: 'E', tone: 'green' },
              { from: 'D', to: 'G', tone: 'green' },
            ],
            board: [
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'pond A', value: 'size 6', tone: 'green' },
              { label: 'good', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'F’s neighbour E is on, and E is in pond A now. F’s pond joins: size 7.',
            tags: heights,
            tones: {
              A: 'green',
              B: 'green',
              C: 'green',
              D: 'green',
              E: 'green',
              F: 'green',
              G: 'green',
            },
            nodes: { F: 'current' },
            edges: [{ from: 'E', to: 'F', tone: 'green' }],
            board: [
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'pond A', value: 'size 7', tone: 'green' },
              { label: 'good', value: '8', tone: 'pink' },
            ],
          },
          {
            hint: 'Count height 3: D and F are both in pond A → 2 × 1 ÷ 2 = 1. Good: 9.',
            tags: heights,
            tones: {
              A: 'green',
              B: 'green',
              C: 'green',
              D: 'green',
              E: 'green',
              F: 'green',
              G: 'green',
            },
            nodes: { D: 'done', F: 'done' },
            edges: [
              { from: 'D', to: 'E', tone: 'pink' },
              { from: 'E', to: 'F', tone: 'pink' },
            ],
            board: [
              { label: 'height', value: '3', tone: 'orange' },
              { label: 'pond A', value: 'size 7', tone: 'green' },
              { label: 'good', value: '9', tone: 'pink' },
            ],
            say: { text: 'Every group is done: 9 good hikes.', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'leaders',
      label: 'The leader table',
      title: 'What the code really stores',
      tone: 'purple',
      body: [
        'The ponds live in two lists. [[purple|parent]] says who each campsite points to, up towards its pond’s leader. [[orange|size]] says how big a leader’s pond is.',
        'Every join so far hooked a pond straight onto A, so in the end every campsite points to A.',
      ],
      note: 'Only a leader’s size is ever read. The other 1s are old numbers nobody looks at.',
      scene: {
        kind: 'array',
        headline: 'parent and size after each join',
        rows: [
          { label: 'campsite', values: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] },
          { label: 'parent', values: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] },
          { label: 'size', values: [1, 1, 1, 1, 1, 1, 1] },
        ],
        frames: [
          {
            hint: 'Start: every campsite is its own leader, in a pond of size 1.',
          },
          {
            hint: 'A–B: equal sizes, so B’s leader becomes A. A’s pond: size 2.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
              ['A', 'A', 'C', 'D', 'E', 'F', 'G'],
              [2, 1, 1, 1, 1, 1, 1],
            ],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'C–B: B’s leader A has size 2, C has size 1. Smaller joins bigger: C → A.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
              ['A', 'A', 'A', 'D', 'E', 'F', 'G'],
              [3, 1, 1, 1, 1, 1, 1],
            ],
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Height 3: D → A (size 4), then E → A (5), then G → A (6).',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
              ['A', 'A', 'A', 'A', 'A', 'F', 'A'],
              [6, 1, 1, 1, 1, 1, 1],
            ],
            marks: [
              { row: 1, from: 3, to: 4, tone: 'purple', style: 'ring' },
              { row: 1, from: 6, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'F–E: E’s leader is A, so F → A. Size 7: one pond holds every campsite.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
              ['A', 'A', 'A', 'A', 'A', 'A', 'A'],
              [7, 1, 1, 1, 1, 1, 1],
            ],
            marks: [
              { row: 1, from: 5, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'find(any campsite) = A: they all share one pond', tone: 'purple' },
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
        '7 single campsites, plus A–B–C (from height 2), plus D–E–F (from height 3): [[pink|9 good hikes]].',
        'C–D–G, B–C–D–E and the rest all climb above their ends, so they don’t count.',
      ],
      note: 'Answer: 9 — the same as the main way.',
      scene: {
        ...trails,
        headline: '7 singles + 2 longer good hikes',
        frames: [
          {
            hint: 'The two longer good hikes: A–B–C and D–E–F.',
            tags: heights,
            tones: { A: 'pink', C: 'pink', D: 'pink', F: 'pink' },
            edges: [
              { from: 'A', to: 'B', tone: 'pink' },
              { from: 'B', to: 'C', tone: 'pink' },
              { from: 'D', to: 'E', tone: 'pink' },
              { from: 'E', to: 'F', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '7 + 1 + 1 = 9', tone: 'pink' }],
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
        'Sort the ids by height, then loop over groups: switch the group on, join each member to its switched-on neighbours (union), count the group per pond (find), add the pairs.',
      ],
      note: 'Union by size keeps the leader climbs short; find also points every campsite it passes straight at the leader.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc numberOfGoodPaths(vals []int, edges [][]int) int {\n\tn := len(vals)\n\tadjacency := make([][]int, n)\n\tfor _, edge := range edges {\n\t\tleft, right := edge[0], edge[1]\n\t\tadjacency[left] = append(adjacency[left], right)\n\t\tadjacency[right] = append(adjacency[right], left)\n\t}\n\torder := make([]int, n)\n\tparent := make([]int, n)\n\tsize := make([]int, n)\n\tactive := make([]bool, n)\n\tfor node := 0; node < n; node++ {\n\t\torder[node] = node\n\t\tparent[node] = node\n\t\tsize[node] = 1\n\t}\n\tsort.Slice(order, func(i int, j int) bool {\n\t\treturn vals[order[i]] < vals[order[j]]\n\t})\n\tvar find func(int) int\n\tfind = func(node int) int {\n\t\tif parent[node] != node {\n\t\t\tparent[node] = find(parent[node])\n\t\t}\n\t\treturn parent[node]\n\t}\n\tunion := func(left int, right int) {\n\t\tleftRoot, rightRoot := find(left), find(right)\n\t\tif leftRoot == rightRoot {\n\t\t\treturn\n\t\t}\n\t\tif size[leftRoot] < size[rightRoot] {\n\t\t\tleftRoot, rightRoot = rightRoot, leftRoot\n\t\t}\n\t\tparent[rightRoot] = leftRoot\n\t\tsize[leftRoot] += size[rightRoot]\n\t}\n\tresult := n\n\tfor start := 0; start < n; {\n\t\tend := start\n\t\tfor end < n && vals[order[end]] == vals[order[start]] {\n\t\t\tactive[order[end]] = true\n\t\t\tend++\n\t\t}\n\t\tfor index := start; index < end; index++ {\n\t\t\tnode := order[index]\n\t\t\tfor _, neighbor := range adjacency[node] {\n\t\t\t\tif active[neighbor] {\n\t\t\t\t\tunion(node, neighbor)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tcomponentCounts := map[int]int{}\n\t\tfor index := start; index < end; index++ {\n\t\t\tcomponentCounts[find(order[index])]++\n\t\t}\n\t\tfor _, count := range componentCounts {\n\t\t\tresult += count * (count - 1) / 2\n\t\t}\n\t\tstart = end\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'n := len(vals)',
            note: 'seven campsites',
            tone: 'blue',
            role: 'setup',
            why: 'Campsites 0–6 are drawn as A–G.',
          },
          {
            match: 'adjacency := make([][]int, n)',
            note: 'each campsite’s trails',
            tone: 'blue',
            role: 'setup',
            why: 'Joining needs a campsite’s neighbours fast.',
          },
          {
            match: 'for _, edge := range edges {',
            note: 'read every trail once',
            tone: 'blue',
            role: 'loop',
            why: 'Six trails make a tree of seven campsites.',
          },
          {
            match: 'left, right := edge[0], edge[1]',
            note: 'the trail’s two ends',
            tone: 'blue',
            role: 'setup',
            why: 'Trails go both ways.',
          },
          {
            match: 'adjacency[left] = append(adjacency[left], right)',
            note: 'trail lists, both directions',
            tone: 'blue',
            role: 'push',
            why: 'So either end can find the other.',
          },
          {
            match: 'adjacency[right] = append(adjacency[right], left)',
            note: 'and back the other way',
            tone: 'blue',
            role: 'push',
            why: 'D ends up with C, E and G.',
          },
          {
            match: 'order := make([]int, n)',
            note: 'campsites, to be lined up',
            tone: 'orange',
            role: 'setup',
            why: 'Sorting ids by height decides who switches on first.',
          },
          {
            match: 'parent := make([]int, n)',
            note: 'who each campsite points to',
            tone: 'purple',
            role: 'setup',
            why: 'Following parent arrows leads to the pond’s leader.',
          },
          {
            match: 'size := make([]int, n)',
            note: 'each leader’s pond size',
            tone: 'orange',
            role: 'setup',
            why: 'Lets the smaller pond join the bigger one.',
          },
          {
            match: 'active := make([]bool, n)',
            note: 'switched on yet?',
            tone: 'green',
            role: 'setup',
            why: 'Only campsites at or below the water can be joined.',
          },
          {
            match: 'for node := 0; node < n; node++ {',
            note: 'set up every campsite',
            tone: 'purple',
            role: 'loop',
            why: 'Every campsite starts alone and off.',
          },
          {
            match: 'order[node] = node',
            note: 'ids 0..6 in a row',
            tone: 'orange',
            role: 'store',
            why: 'Sorted by height just below.',
          },
          {
            match: 'parent[node] = node',
            note: 'every campsite leads its own pond',
            tone: 'purple',
            role: 'store',
            why: 'Seven ponds of one to start.',
          },
          {
            match: 'size[node] = 1',
            note: 'every pond starts with 1 campsite',
            tone: 'orange',
            role: 'store',
            why: 'Grows as ponds merge.',
          },
          {
            match: 'sort.Slice(order, func(i int, j int) bool {',
            note: 'line campsites up by height…',
            tone: 'orange',
            role: 'sort',
            why: 'Low campsites first, so the water rises from the bottom: B E A C G D F.',
          },
          {
            match: 'return vals[order[i]] < vals[order[j]]',
            note: '…lowest height first',
            tone: 'orange',
            role: 'compare',
            why: 'Ties stay in id order here, but any order within a height works.',
          },
          {
            match: 'var find func(int) int',
            note: 'find a campsite’s leader',
            tone: 'purple',
            role: 'setup',
            why: 'Declared first so it can call itself.',
          },
          {
            match: 'find = func(node int) int {',
            note: 'climb to the pond leader',
            tone: 'purple',
            role: 'setup',
            why: 'Two campsites share a pond exactly when they share a leader.',
          },
          {
            match: 'if parent[node] != node {',
            note: 'not the leader yet?',
            tone: 'purple',
            role: 'compare',
            why: 'Only a leader points at itself.',
          },
          {
            match: 'parent[node] = find(parent[node])',
            note: 'climb to the leader, then point at it',
            tone: 'purple',
            role: 'recurse',
            why: 'Pointing straight at the leader keeps later climbs short.',
          },
          {
            match: 'return parent[node]',
            note: 'the leader',
            tone: 'purple',
            role: 'result',
            why: 'In the end every campsite answers A.',
          },
          {
            match: 'union := func(left int, right int) {',
            note: 'join two ponds',
            tone: 'purple',
            role: 'setup',
            why: 'Called for every trail between two switched-on campsites.',
          },
          {
            match: 'leftRoot, rightRoot := find(left), find(right)',
            note: 'both pond leaders',
            tone: 'purple',
            role: 'lookup',
            why: 'Joining works on leaders, not on the campsites themselves.',
          },
          {
            match: 'if leftRoot == rightRoot {',
            note: 'same pond already?',
            tone: 'purple',
            role: 'compare',
            why: 'A trail between two same-height campsites is joined from both ends; the second time they share a leader, and sizes must not double.',
          },
          {
            match: 'return',
            note: 'nothing to join',
            tone: 'purple',
            role: 'guard',
            why: 'The pond is already one.',
          },
          {
            match: 'if size[leftRoot] < size[rightRoot] {',
            note: 'make leftRoot the bigger pond',
            tone: 'purple',
            role: 'compare',
            why: 'C (1) is smaller than A (2), so C’s pond joins A’s.',
          },
          {
            match: 'leftRoot, rightRoot = rightRoot, leftRoot',
            note: 'swap so left is bigger',
            tone: 'purple',
            role: 'move',
            why: 'Then one line does the join.',
          },
          {
            match: 'parent[rightRoot] = leftRoot',
            note: 'the smaller pond joins the bigger one',
            tone: 'purple',
            role: 'move',
            why: 'Every join here hooks onto A, so pond A keeps growing.',
          },
          {
            match: 'size[leftRoot] += size[rightRoot]',
            note: 'the bigger pond grows',
            tone: 'orange',
            role: 'update',
            why: 'A’s pond reaches 7 at height 3.',
          },
          {
            match: 'result := n',
            note: 'each single campsite is a good hike',
            tone: 'pink',
            role: 'setup',
            why: 'A hike of one campsite starts and ends at the same height: 7 for free.',
          },
          {
            match: 'for start := 0; start < n; {',
            note: 'one height group at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Unlike the main way, a whole height switches on before any joining.',
          },
          {
            match: 'end := start',
            note: 'end walks from the group’s start',
            tone: 'orange',
            role: 'setup',
            why: 'It stops where the height changes.',
          },
          {
            match: 'for end < n && vals[order[end]] == vals[order[start]] {',
            note: 'walk end over this height group…',
            tone: 'orange',
            role: 'loop',
            why: 'Height 2: A, C and G.',
          },
          {
            match: 'active[order[end]] = true',
            note: '…switching every member on',
            tone: 'green',
            role: 'store',
            why: 'All of them go on first, so none is missed when the joining starts.',
          },
          {
            match: 'end++',
            note: 'next in the line',
            tone: 'orange',
            role: 'move',
            why: 'Stops at the first taller campsite.',
          },
          {
            match: 'for index := start; index < end; index++ {',
            note: 'each campsite of this height',
            tone: 'green',
            role: 'loop',
            why: 'Now join each to its switched-on neighbours.',
          },
          {
            match: 'node := order[index]',
            note: 'the campsite',
            tone: 'green',
            role: 'lookup',
            why: 'Read from the sorted line.',
          },
          {
            match: 'for _, neighbor := range adjacency[node] {',
            note: 'each of its trails',
            tone: 'green',
            role: 'loop',
            why: 'D checks C, E and G.',
          },
          {
            match: 'if active[neighbor] {',
            note: 'neighbour on (so not higher)?',
            tone: 'green',
            role: 'guard',
            why: 'A switched-on neighbour is never higher, so the hike never climbs above this height.',
          },
          {
            match: 'union(node, neighbor)',
            note: 'then join the two ponds',
            tone: 'green',
            role: 'recurse',
            why: 'At height 2, A joins B, then C joins A’s pond.',
          },
          {
            match: 'componentCounts := map[int]int{}',
            note: 'this height, counted per pond',
            tone: 'pink',
            role: 'setup',
            why: 'Only equal-height campsites in the same pond can make a good hike.',
          },
          {
            match: 'for index := start; index < end; index++ {',
            note: 'each campsite of this height again',
            tone: 'pink',
            role: 'loop',
            why: 'Counted only after all joins, so ponds are final for this height.',
          },
          {
            match: 'componentCounts[find(order[index])]++',
            note: 'count this height per pond',
            tone: 'pink',
            role: 'update',
            why: 'Height 2: pond A has A and C; G sits alone.',
          },
          {
            match: 'for _, count := range componentCounts {',
            note: 'each pond’s count',
            tone: 'pink',
            role: 'loop',
            why: 'A pond with c same-height campsites gives c(c − 1)/2 pairs.',
          },
          {
            match: 'result += count * (count - 1) / 2',
            note: 'c campsites → c(c − 1)/2 good hikes',
            tone: 'pink',
            role: 'update',
            why: 'Height 2 adds 1 (A–C); height 3 adds 1 (D–F): 9 in all.',
          },
          {
            match: 'start = end',
            note: 'on to the next height group',
            tone: 'orange',
            role: 'move',
            why: 'The water rises to the next height.',
          },
          {
            match: 'return result',
            note: '9 good hikes',
            tone: 'pink',
            role: 'result',
            why: '7 single campsites plus A–C and D–F, the same as the main way.',
          },
        ],
        cost: {
          time: 'sorting → O(n log n), plus E nearly-instant joins',
          space: 'trail lists, parent, size, on flags → O(n + E)',
        },
      },
    },
  ],
};

export default spec;
