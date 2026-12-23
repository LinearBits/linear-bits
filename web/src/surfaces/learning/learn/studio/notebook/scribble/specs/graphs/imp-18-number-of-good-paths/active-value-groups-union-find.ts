import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-18-number-of-good-paths/active-value-groups-union-findPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
