import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference one): A = 4 → 1 → [8 → 4 → 5], B = 5 → 6 → 1 → [8 → 4 → 5],
 * the bracketed tail is the same physical nodes. Answer: the node holding 8.
 * Instrumented visited-set solution (a* = A's own nodes, b* = B's own, s* = shared):
 *   walk A: add a4 (1) · a1 (2) · s8 (3) · s4 (4) · s5 (5) → set holds 5 nodes
 *   walk B: b5 not in set · b6 not · b1 not (same value 1 as a1, different node) ·
 *           s8 in set → return s8 (value 8)
 * No-junction check: A = 1 → 2, B = 3 → 4 → 5: add 1, 2; check 3, 4, 5 (none) → return nil.
 */

const VALUES: Record<string, string> = {
  a4: '4',
  a1: '1',
  b5: '5',
  b6: '6',
  b1: '1',
  s8: '8',
  s4: '4',
  s5: '5',
};

const lists: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'a4', x: 14, y: 10 },
    { id: 'a1', x: 30, y: 10 },
    { id: 'b5', x: 4, y: 90 },
    { id: 'b6', x: 18, y: 90 },
    { id: 'b1', x: 32, y: 90 },
    { id: 's8', x: 48, y: 50 },
    { id: 's4', x: 63, y: 50 },
    { id: 's5', x: 78, y: 50 },
    { id: 'nil', x: 93, y: 50 },
  ],
  edges: [
    { from: 'a4', to: 'a1' },
    { from: 'a1', to: 's8' },
    { from: 'b5', to: 'b6' },
    { from: 'b6', to: 'b1' },
    { from: 'b1', to: 's8' },
    { from: 's8', to: 's4' },
    { from: 's4', to: 's5' },
    { from: 's5', to: 'nil' },
  ],
};

/** Trail A in walking order, and what each stone says. */
const TRAIL_A = ['a4', 'a1', 's8', 's4', 's5'];

type Edge = NonNullable<GraphFrame['edges']>[number];
const walkA = (from: string, to: string): Edge => ({ from, to, tone: 'blue' });
const walkB = (from: string, to: string): Edge => ({ from, to, tone: 'orange' });

/**
 * `chalked` stones in yellow, the walker on `at` (yellow while it chalks trail A,
 * orange on trail B), and the chalk set as a plain list of the numbers on its stones.
 */
function chalk(
  chalked: string[],
  at: string,
  walker: 'blue' | 'orange' | 'yellow',
): Pick<GraphFrame, 'labels' | 'nodes' | 'tones' | 'tags' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of chalked) {
    nodes[id] = 'visited';
    tones[id] = 'yellow';
  }
  const tags: Record<string, string> = {};
  nodes[at] = 'current';
  tones[at] = walker;
  tags[at] = 'cur';
  return {
    labels: VALUES,
    nodes,
    tones,
    tags,
    strip: { label: 'chalked', items: chalked.map((id) => VALUES[id] ?? id) },
  };
}

const size = (n: number) => ({ label: 'set size', value: String(n), tone: 'yellow' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-find-intersection-of-two-lists',
  solution: {
    approachId: 'visited-node-set',
    label: 'Visited node set',
    file: 'variants/visited-set.go',
  },
  title: 'Find the junction with chalk marks',
  kicker: 'Chalk every stone on one trail, then walk the other until you step on chalk',
  steps: [
    {
      id: 'story',
      label: 'Two trails',
      title: 'Where do the two trails join?',
      tone: 'teal',
      body: [
        'Trail A leaves the hill village past stones [[blue|4, 1]]. Trail B leaves the river village past stones [[orange|5, 6, 1]]. Then both trails join and share the **same** stones 8, 4, 5 down to the lake.',
        'Each stone only has an arrow to the next stone. Find the stone where the trails join.',
      ],
      note: 'Careful: trail B also has a stone marked 1, and the shared part has a 4. Same number, different stone.',
      scene: {
        kind: 'story',
        headline: 'Two trails, one shared path',
        props: [
          { icon: 'house', label: 'Hill village', sub: 'trail A: 4 1', tone: 'blue' },
          { icon: 'house', label: 'River village', sub: 'trail B: 5 6 1', tone: 'orange' },
          { icon: 'flag', label: 'The junction', sub: 'then 8 4 5', tone: 'pink' },
          { icon: 'water', label: 'The lake', sub: 'end of both', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint' },
        ],
        footer: 'This time: chalk trail A, then walk trail B.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap trails, or chalk the stones?',
      tone: 'pink',
      body: [
        'The main way sends two walkers down the trails. A walker who reaches the lake jumps to the start of the other trail, and they meet at the junction — using no extra memory.',
        'This way is easier to picture: [[yellow|chalk]] every stone on trail A, then walk trail B and stop at the [[green|first chalked stone]]. The price is a set that remembers all of trail A.',
      ],
      note: 'Same trails, same answer — a different way to look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the junction',
        cards: [
          {
            title: 'Swap trails',
            lines: ['two walkers, one per trail', 'swap at the lake', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Chalk marks',
            lines: ['chalk every A stone', 'walk B to a chalked one', 'a set holds trail A'],
            value: 'O(m) room',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Both walk each trail about once: O(m + n) time.',
      },
    },
    {
      id: 'idea',
      label: 'Chalk, not numbers',
      title: 'Chalk the stone, not its number',
      tone: 'orange',
      body: [
        'Why chalk and not a list of numbers? Trail A passes a 5 by the lake, and trail B **starts** with a 5. A list of numbers would think B’s 5 was “seen” and stop at the very first stone — the wrong one.',
        'Chalk sits **on the stone itself**. B’s first 5 has no chalk, so the walk goes on to the real junction.',
      ],
      note: 'In Go the set is a map keyed by *ListNode: the node’s address, not its Val.',
      scene: {
        ...lists,
        headline: 'Two stones that both say 5',
        frames: [
          {
            hint: 'Trail A passes the 5 by the lake; trail B starts with a 5. Two different stones.',
            labels: VALUES,
            tones: { s5: 'blue', b5: 'orange' },
            tags: { s5: 'on A', b5: 'B' },
            board: [
              { label: 'lake 5', value: 'on trail A', tone: 'blue' },
              { label: 'B’s 5', value: 'first on trail B', tone: 'orange' },
            ],
          },
          {
            hint: 'A list of numbers would see “5” at B’s very first stone — and stop at the wrong one.',
            labels: VALUES,
            nodes: { s5: 'visited', b5: 'current' },
            tones: { s5: 'yellow', b5: 'red' },
            tags: { s5: 'seen', b5: 'oops' },
            board: [{ label: 'numbers', value: '5 seen → stop?', tone: 'red' }],
            say: { text: 'same number ≠ same stone', tone: 'red' },
          },
          {
            hint: 'Chalk marks the stone itself: the lake 5 is chalked, B’s first 5 is not.',
            labels: VALUES,
            nodes: { s5: 'visited' },
            tones: { s5: 'yellow', b5: 'orange' },
            tags: { s5: 'chalk', b5: 'none' },
            board: [{ label: 'stones', value: 'B’s 5 not chalked', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'chalk-a',
      label: 'Chalk trail A',
      title: 'Walk trail A, chalking every stone',
      tone: 'yellow',
      body: [
        'Start at the hill village and walk all of trail A down to the lake. Every stone you pass gets a [[yellow|chalk mark]] — that is, it goes into the set.',
        'Trail A has 5 stones: its own 4 and 1, and the shared 8, 4, 5.',
      ],
      note: 'The set holds two stones that say 4. They are different stones, so both count.',
      scene: {
        ...lists,
        headline: 'Yellow = chalked (in the set)',
        frames: [
          {
            hint: 'First stone of trail A: the 4. Chalk it.',
            ...chalk(['a4'], 'a4', 'yellow'),
            board: [size(1)],
          },
          {
            hint: 'Step to the 1. Chalk it.',
            ...chalk(['a4', 'a1'], 'a1', 'yellow'),
            edges: [walkA('a4', 'a1')],
            board: [size(2)],
          },
          {
            hint: 'Step to the 8 — the junction, though we do not know it yet. Chalk it.',
            ...chalk(['a4', 'a1', 's8'], 's8', 'yellow'),
            edges: [walkA('a1', 's8')],
            board: [size(3)],
          },
          {
            hint: 'Step to the shared 4. Chalk it — a different stone from A’s first 4.',
            ...chalk(['a4', 'a1', 's8', 's4'], 's4', 'yellow'),
            edges: [walkA('s8', 's4')],
            board: [size(4)],
          },
          {
            hint: 'Step to the 5. Chalk it.',
            ...chalk(TRAIL_A, 's5', 'yellow'),
            edges: [walkA('s4', 's5')],
            board: [size(5)],
          },
          {
            hint: 'Step on: nil, the lake. Trail A is done — 5 stones chalked.',
            ...chalk(TRAIL_A, 'nil', 'blue'),
            edges: [walkA('s5', 'nil')],
            board: [size(5)],
            say: { text: 'now walk trail B', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-b',
      label: 'Walk trail B',
      title: 'Walk trail B until you find chalk',
      tone: 'green',
      body: [
        'Now walk trail B from the river village. At each stone ask one question: [[yellow|is it chalked?]] No → step on. Yes → that stone is on both trails.',
        'The first chalked stone on B is where the trails join.',
      ],
      scene: {
        ...lists,
        headline: 'Orange = the walker on trail B',
        frames: [
          {
            hint: 'B’s first stone, the 5. Chalked? No — the chalked 5 is another stone. Step on.',
            ...chalk(TRAIL_A, 'b5', 'orange'),
            board: [{ label: 'chalked?', value: 'no', tone: 'red' }],
          },
          {
            hint: 'The 6. Chalked? No → step on.',
            ...chalk(TRAIL_A, 'b6', 'orange'),
            edges: [walkB('b5', 'b6')],
            board: [{ label: 'chalked?', value: 'no', tone: 'red' }],
          },
          {
            hint: 'B’s 1. Trail A had a 1 too — but not this stone. No chalk → step on.',
            ...chalk(TRAIL_A, 'b1', 'orange'),
            edges: [walkB('b6', 'b1')],
            board: [{ label: 'chalked?', value: 'no (other 1)', tone: 'red' }],
            say: { text: 'same number, different stone', tone: 'orange' },
          },
          {
            hint: 'The 8. Chalked? Yes! It is on both trails: return this stone.',
            ...chalk(TRAIL_A, 's8', 'orange'),
            edges: [walkB('b1', 's8')],
            board: [
              { label: 'chalked?', value: 'yes!', tone: 'green' },
              { label: 'return', value: 'stone 8', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'no-junction',
      label: 'No junction',
      title: 'Trails that never join',
      tone: 'yellow',
      body: [
        'Take A = 1 → 2 and B = 3 → 4 → 5, two trails that share no stone. Chalk 1 and 2, then walk B.',
        'None of 3, 4, 5 is chalked, so the walker reaches B’s lake without stopping. The answer is [[red|nil]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Chalk A, then walk B off the end',
        showIndex: false,
        rows: [
          { label: 'trail A', values: [1, 2] },
          { label: 'trail B', values: [3, 4, 5] },
        ],
        frames: [
          {
            hint: 'Walk trail A: chalk the 1 and the 2. The set holds 2 stones.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'yellow', style: 'fill' }],
            board: [size(2)],
          },
          {
            hint: '3, 4, 5: no chalk on any of them. The walker falls off the end: nil.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'cross' },
            ],
            pointers: [{ row: 1, at: 3, label: 'nil', tone: 'red' }],
            board: [{ label: 'return', value: 'nil', tone: 'red' }],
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
        'For our two trails the function returns the stone holding [[pink|8]]: the first stone on trail B that trail A also passed.',
        'It took 5 chalk marks and 4 looks on trail B.',
      ],
      note: 'Answer: the node 8 → 4 → 5. Two trails that never join give nil.',
      scene: {
        ...lists,
        headline: 'The junction is stone 8',
        frames: [
          {
            hint: 'Stone 8 is the first stone on B that has chalk on it.',
            labels: VALUES,
            nodes: { s8: 'done' },
            tones: { s8: 'pink', a4: 'blue', a1: 'blue', b5: 'orange', b6: 'orange', b1: 'orange' },
            tags: { s8: 'join' },
            edges: [
              { from: 'a1', to: 's8', tone: 'blue' },
              { from: 'b1', to: 's8', tone: 'orange' },
            ],
            board: [{ label: 'answer', value: 'stone 8', tone: 'pink' }],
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
        'seen is the chalk: a map whose keys are the nodes themselves. The first loop chalks trail A; the second walks trail B and stops at the first node already in seen.',
      ],
      note: 'struct{}{} stores nothing — the map is only used as a set.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc findIntersectionOfTwoLists(a *ListNode, b *ListNode) *ListNode {\n\tseen := make(map[*ListNode]struct{})\n\tfor current := a; current != nil; current = current.Next {\n\t\tseen[current] = struct{}{}\n\t}\n\tfor current := b; current != nil; current = current.Next {\n\t\tif _, exists := seen[current]; exists {\n\t\t\treturn current\n\t\t}\n\t}\n\treturn nil\n}',
        notes: [
          {
            match: 'seen := make(map[*ListNode]struct{})',
            note: 'the chalk set: keyed by stone, not number',
            tone: 'yellow',
            role: 'setup',
            why: 'Stones with the same number can still be different stones, like the two 1s, so key by stone.',
          },
          {
            match: 'for current := a;',
            note: 'walk all of trail A…',
            tone: 'blue',
            role: 'loop',
            why: 'Walks the whole of trail A first.',
          },
          {
            match: 'seen[current] = struct{}{}',
            note: '…chalking every stone',
            tone: 'yellow',
            role: 'store',
            why: '4, 1, 8, 4 and 5 are chalked: the set holds 5 stones. That memory is this method’s cost.',
          },
          {
            match: 'for current := b;',
            note: 'then walk trail B',
            tone: 'orange',
            role: 'loop',
            why: 'Then walk B from its start.',
          },
          {
            match: 'if _, exists := seen[current]',
            note: 'is this stone chalked?',
            tone: 'purple',
            role: 'lookup',
            why: 'B’s own 1 is a different stone, so it has no chalk.',
          },
          {
            match: 'return current',
            note: 'first chalked stone = the junction',
            tone: 'pink',
            role: 'result',
            why: 'The first chalked stone on B is the shared 8: from there the trails are one.',
          },
          {
            match: 'return nil',
            note: 'walked off trail B: no junction',
            tone: 'red',
            role: 'result',
            why: 'No stone on B was chalked, so the trails never meet.',
          },
        ],
        cost: {
          time: 'chalk A once, walk B once → O(m + n)',
          space: 'the set holds every stone of A → O(m)',
        },
      },
    },
  ],
};

export default spec;
