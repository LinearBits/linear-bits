import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (the classic one): A = 4 → 1 → [8 → 4 → 5], B = 5 → 6 → 1 → [8 → 4 → 5],
 * the bracketed tail is the same physical nodes. Answer: the node holding 8.
 * Instrumented catalog solution (a* = A's own nodes, b* = B's own, s* = shared):
 *   0 pa a4 pb b5 · 1 a1 b6 · 2 s8 b1 · 3 s4 s8 · 4 s5 s4 · 5 nil s5
 *   6 b5 nil · 7 b6 a4 · 8 b1 a1 · 9 s8 s8 → return s8 (value 8)
 * Move 8 has both pointers on a 1, but on different nodes (b1 vs a1), so the loop goes on.
 * No-junction check: A = 1 → 2, B = 3 → 4 → 5:
 *   0 pa 1 pb 3 · 1 2 4 · 2 nil 5 · 3 3 nil · 4 4 1 · 5 5 2 · 6 nil nil → return nil.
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

type Edges = NonNullable<GraphFrame['edges']>;
const paStep = (from: string, to: string): Edges[number] => ({ from, to, tone: 'blue' });
const pbStep = (from: string, to: string): Edges[number] => ({ from, to, tone: 'orange' });

/** Values written in the nodes, plus where pa (blue) and pb (orange) stand. */
function at(pa: string, pb: string): Pick<GraphFrame, 'labels' | 'tones' | 'tags' | 'nodes'> {
  if (pa === pb) {
    return {
      labels: VALUES,
      nodes: { [pa]: 'current' },
      tones: { [pa]: 'pink' },
      tags: { [pa]: 'both' },
    };
  }
  return {
    labels: VALUES,
    tones: { [pa]: 'blue', [pb]: 'orange' },
    tags: { [pa]: 'pa', [pb]: 'pb' },
  };
}

const steps = (n: number) => ({ label: 'moves', value: String(n), tone: 'purple' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-find-intersection-of-two-lists',
  title: 'How Find Intersection of Two Lists works',
  kicker: 'Two village trails, one shared path, and a trail swap that makes them meet',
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
        footer: 'The answer is a stone, not a number.',
      },
    },
    {
      id: 'map',
      label: 'The lists',
      title: 'Two lists that share a tail',
      tone: 'blue',
      body: [
        'As linked lists: A is 4 → 1 → 8 → 4 → 5 and B is 5 → 6 → 1 → 8 → 4 → 5. The last three nodes are not copies — they are the very same nodes.',
        'Trail A has 2 stones of its own, trail B has 3. That difference is what makes this tricky.',
      ],
      note: 'nil is the lake: the end of both lists.',
      scene: {
        ...lists,
        headline: 'A on top, B below, shared path in the middle',
        frames: [
          {
            hint: 'Both arrows into 8 mark the junction. 8 → 4 → 5 → nil is shared.',
            labels: VALUES,
            tones: { a4: 'blue', a1: 'blue', b5: 'orange', b6: 'orange', b1: 'orange', s8: 'pink' },
            tags: { a4: 'A', b5: 'B' },
            edges: [
              { from: 's8', to: 's4', tone: 'pink' },
              { from: 's4', to: 's5', tone: 'pink' },
              { from: 's5', to: 'nil', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Check every pair?',
      title: 'Compare every stone with every stone?',
      tone: 'pink',
      body: [
        'Slow plan: for each stone on trail A, walk all of trail B and ask “is this the same stone?”. That is 5 × 6 = 30 checks for our tiny trails.',
        'Better plan: two walkers, and when a walker reaches the lake, it [[green|jumps to the start of the other trail]]. They meet at the junction.',
      ],
      note: 'A walker at the lake is a pointer at nil.',
      scene: {
        kind: 'cards',
        headline: 'Every pair, or swap trails?',
        cards: [
          {
            title: 'Every pair',
            lines: ['each A stone vs each B stone', '5 × 6 = 30 checks', 'grows like A × B'],
            value: '30',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Swap trails',
            lines: [
              'walk yours, then the other',
              'both walk the same total',
              'meet at the junction',
            ],
            value: '9 moves',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Same total walk',
      title: 'Why swapping trails works',
      tone: 'orange',
      body: [
        'pa walks all of A, then the lake, then B’s own part: 2 + 3 + 1 + 3 = 9 moves. pb walks all of B, then the lake, then A’s own part: 3 + 3 + 1 + 2 = 9 moves.',
        'Same total! So after 9 moves both arrive at the [[pink|junction]] together.',
      ],
      note: 'Column 8 has a 1 in both rows — but they are different stones (B’s 1 and A’s 1), so the walk goes on.',
      scene: {
        kind: 'array',
        headline: 'Each walker’s stones, move by move',
        rows: [
          { label: 'pa', values: [4, 1, 8, 4, 5, 'nil', 5, 6, 1, 8] },
          { label: 'pb', values: [5, 6, 1, 8, 4, 5, 'nil', 4, 1, 8] },
        ],
        frames: [
          {
            hint: 'Line the two walks up: the first column with the same stone is move 9.',
            marks: [
              { row: 0, from: 5, tone: 'faint', style: 'fill' },
              { row: 1, from: 6, tone: 'faint', style: 'fill' },
              { row: 0, from: 8, tone: 'yellow', style: 'ring' },
              { row: 1, from: 8, tone: 'yellow', style: 'ring' },
              { row: 0, from: 9, tone: 'pink', style: 'fill' },
              { row: 1, from: 9, tone: 'pink', style: 'fill' },
            ],
            pointers: [{ row: 1, at: 9, label: 'meet', tone: 'pink' }],
            board: [
              { label: 'pa', value: '2 + 3 + 1 + 3', tone: 'blue' },
              { label: 'pb', value: '3 + 3 + 1 + 2', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk and swap',
      title: 'Two walkers, one move at a time',
      tone: 'green',
      body: [
        'Each move, [[blue|pa]] and [[orange|pb]] both step to the next stone. A walker at the lake (nil) jumps to the head of the **other** trail instead.',
        'We stop the moment both stand on the very same stone.',
      ],
      scene: {
        ...lists,
        headline: 'Blue = pa, orange = pb',
        frames: [
          {
            hint: 'Start: pa on A’s first stone (4), pb on B’s first stone (5).',
            ...at('a4', 'b5'),
            board: [steps(0)],
          },
          {
            hint: 'Move 1: pa 4 → 1, pb 5 → 6.',
            ...at('a1', 'b6'),
            edges: [paStep('a4', 'a1'), pbStep('b5', 'b6')],
            board: [steps(1)],
          },
          {
            hint: 'Move 2: pa 1 → 8 (the junction!), but pb is only on its 1.',
            ...at('s8', 'b1'),
            edges: [paStep('a1', 's8'), pbStep('b6', 'b1')],
            board: [steps(2)],
          },
          {
            hint: 'Move 3: pa 8 → 4, pb 1 → 8. pb is one stone behind.',
            ...at('s4', 's8'),
            edges: [paStep('s8', 's4'), pbStep('b1', 's8')],
            board: [steps(3)],
          },
          {
            hint: 'Move 4: pa 4 → 5, pb 8 → 4.',
            ...at('s5', 's4'),
            edges: [paStep('s4', 's5'), pbStep('s8', 's4')],
            board: [steps(4)],
          },
          {
            hint: 'Move 5: pa 5 → nil, the lake. pb 4 → 5.',
            ...at('nil', 's5'),
            edges: [paStep('s5', 'nil'), pbStep('s4', 's5')],
            board: [steps(5)],
          },
          {
            hint: 'Move 6: pa was at nil, so it jumps to B’s head (5). pb 5 → nil.',
            ...at('b5', 'nil'),
            edges: [pbStep('s5', 'nil')],
            board: [steps(6)],
            say: { text: 'pa: lake → start of trail B', tone: 'blue' },
          },
          {
            hint: 'Move 7: pa 5 → 6. pb was at nil, so it jumps to A’s head (4).',
            ...at('b6', 'a4'),
            edges: [paStep('b5', 'b6')],
            board: [steps(7)],
            say: { text: 'pb: lake → start of trail A', tone: 'orange' },
          },
          {
            hint: 'Move 8: pa 6 → 1, pb 4 → 1. Both read 1, but these are two different stones.',
            ...at('b1', 'a1'),
            edges: [paStep('b6', 'b1'), pbStep('a4', 'a1')],
            board: [steps(8)],
            say: { text: 'same number ≠ same stone → keep going', tone: 'red' },
          },
          {
            hint: 'Move 9: pa 1 → 8 and pb 1 → 8. The same stone: the junction!',
            ...at('s8', 's8'),
            edges: [paStep('b1', 's8'), pbStep('a1', 's8')],
            board: [steps(9), { label: 'return', value: 'stone 8', tone: 'pink' }],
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
        'What if the trails never share a stone? Take A = 1 → 2 and B = 3 → 4 → 5.',
        'Each walker still walks both trails once: 2 + 1 + 3 = 6 moves and 3 + 1 + 2 = 6 moves. So they reach the lake **at the same time**, and both pointers are nil — equal! The answer is [[red|nil]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Both walks end at the lake together',
        rows: [
          { label: 'pa', values: [1, 2, 'nil', 3, 4, 5, 'nil'] },
          { label: 'pb', values: [3, 4, 5, 'nil', 1, 2, 'nil'] },
        ],
        frames: [
          {
            hint: 'Moves 0–5 never land on the same stone. Move 6: both on nil.',
            marks: [
              { row: 0, from: 2, tone: 'faint', style: 'fill' },
              { row: 1, from: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 6, tone: 'red', style: 'ring' },
              { row: 1, from: 6, tone: 'red', style: 'ring' },
            ],
            pointers: [{ row: 1, at: 6, label: 'equal', tone: 'red' }],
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
        'For our two trails the function returns the stone holding [[pink|8]]: the first stone you can reach from both villages.',
        'Each walker walked 9 moves — no counting of trail lengths, no notebook.',
      ],
      note: 'Answer: the node 8 → 4 → 5. Two trails that never join give nil.',
      scene: {
        ...lists,
        headline: 'The junction is stone 8',
        frames: [
          {
            hint: 'Every route from either village passes through stone 8.',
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
        'pa and pb are the two walkers. Each pass of the loop is one move; a walker at nil jumps to the other list’s head.',
      ],
      note: 'pa != pb compares the nodes themselves, not their numbers — that is why the two 1s do not stop the loop.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc findIntersectionOfTwoLists(a, b *ListNode) *ListNode {\n\tif a == nil || b == nil {\n\t\treturn nil\n\t}\n\tpa, pb := a, b\n\tfor pa != pb {\n\t\tif pa == nil {\n\t\t\tpa = b\n\t\t} else {\n\t\t\tpa = pa.Next\n\t\t}\n\t\tif pb == nil {\n\t\t\tpb = a\n\t\t} else {\n\t\t\tpb = pb.Next\n\t\t}\n\t}\n\treturn pa\n}\n',
        notes: [
          {
            match: 'if a == nil || b == nil {',
            note: 'an empty trail joins nothing',
            tone: 'red',
            role: 'guard',
            why: "If one trail has no stones, the two can't share any.",
          },
          {
            match: 'return nil',
            note: 'no junction',
            tone: 'red',
            role: 'result',
            why: 'nil means the trails never meet.',
          },
          {
            match: 'pa, pb := a, b',
            note: 'one walker at each village',
            tone: 'teal',
            role: 'setup',
            why: 'No counting of trail lengths: the trail swap evens them out.',
          },
          {
            match: 'for pa != pb {',
            note: 'not on the same stone yet',
            tone: 'purple',
            role: 'loop',
            why: 'Compares stones, not numbers: on move 8 both stand on a 1, but on different stones, so the walk goes on.',
          },
          {
            match: 'if pa == nil {',
            note: 'pa at the lake?',
            tone: 'blue',
            role: 'branch',
            why: 'Reaching the end is the moment pa swaps trails.',
          },
          {
            match: 'pa = b',
            note: 'pa at the lake → start of trail B',
            tone: 'blue',
            role: 'move',
            why: 'pa walks A then B: 2 + 3 + 1 + 3 = 9 moves, the same as pb, so they reach the junction together.',
          },
          {
            match: 'pa = pa.Next',
            note: 'pa steps to the next stone',
            tone: 'blue',
            role: 'move',
            why: 'An ordinary step along the trail.',
          },
          {
            match: 'if pb == nil {',
            note: 'pb at the lake?',
            tone: 'orange',
            role: 'branch',
            why: 'pb swaps trails the same way.',
          },
          {
            match: 'pb = a',
            note: 'pb at the lake → start of trail A',
            tone: 'orange',
            role: 'move',
            why: 'pb walks B then A: 3 + 3 + 1 + 2 = 9 moves.',
          },
          {
            match: 'pb = pb.Next',
            note: 'pb steps to the next stone',
            tone: 'orange',
            role: 'move',
            why: 'An ordinary step along the trail.',
          },
          {
            match: 'return pa',
            note: 'the junction (or nil: no junction)',
            tone: 'pink',
            role: 'result',
            why: 'Both walkers stand on stone 8. With no junction, both reach nil together, so nil comes back.',
          },
        ],
        cost: {
          time: 'each walker walks both lists once → O(m + n)',
          space: 'two pointers → O(1)',
        },
      },
    },
  ],
};

export default spec;
