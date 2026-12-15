import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example 1 (loop): 3 → 2 → 0 → -4 → back to 2 (loopAt = 1) → true.
 * Instrumented catalog solution (slow moves 1, fast moves 2, then compare):
 *   start slow 3, fast 3
 *   move 1: slow 2,  fast 0   (fast is 2 steps behind slow around the loop)
 *   move 2: slow 0,  fast 2   (1 step behind)
 *   move 3: slow -4, fast -4  → same node → return true
 * Example 2 (no loop): 1 → 2 → 3 → 4 → nil (loopAt = -1) → false.
 *   start slow 1, fast 1 · move 1: slow 2, fast 3 · move 2: slow 3, fast nil
 *   → the loop test `fast != nil` fails → return false.
 *
 * Tags show where each runner stands ("both" when they share a stone). The
 * slow runner's step is a bold green arrow; the fast runner's two steps are
 * dashed orange, drawn over the green one when they share an arrow.
 */

const lasso: GraphScene['nodes'] = [
  { id: '3', x: 4, y: 50 },
  { id: '2', x: 32, y: 50 },
  { id: '0', x: 64, y: 8 },
  { id: '-4', x: 64, y: 92 },
];

const line: GraphScene['nodes'] = [
  { id: '1', x: 4, y: 50 },
  { id: '2', x: 26, y: 50 },
  { id: '3', x: 48, y: 50 },
  { id: '4', x: 70, y: 50 },
  { id: 'N', x: 92, y: 50 },
];

const loopEdges: GraphScene['edges'] = [
  { from: '3', to: '2' },
  { from: '2', to: '0' },
  { from: '0', to: '-4' },
  { from: '-4', to: '2' },
];

const lineEdges: GraphScene['edges'] = [
  { from: '1', to: '2' },
  { from: '2', to: '3' },
  { from: '3', to: '4' },
  { from: '4', to: 'N' },
];

type Edge = NonNullable<GraphFrame['edges']>[number];
const slowStep = (from: string, to: string): Edge => ({ from, to, tone: 'green' });
const fastStep = (from: string, to: string): Edge => ({
  from,
  to,
  tone: 'orange',
  style: 'dashed',
});

const runners = (slow: string, fast: string) => [
  { label: 'slow', value: slow, tone: 'green' as const },
  { label: 'fast', value: fast, tone: 'orange' as const },
];

const spec: ScribbleSpec = {
  itemId: 'linked-list-cycle',
  title: 'How Linked List Cycle works',
  kicker: 'A tortoise, a hare, and a path of stones that might loop back on itself',
  steps: [
    {
      id: 'story',
      label: 'The stone path',
      title: 'Does the path end, or loop?',
      tone: 'teal',
      body: [
        'A path of stepping stones crosses a pond. Each stone has an arrow painted on it, pointing to the **next** stone. You can only see one arrow at a time.',
        'Either the arrows lead to the far bank (the path ends), or one arrow points back to an earlier stone and the path [[teal|loops forever]]. Which is it?',
      ],
      note: 'In list words: each node points to the next. A **cycle** is when following next pointers reaches the same node twice.',
      scene: {
        kind: 'story',
        headline: 'Follow the arrows: bank, or round and round?',
        props: [
          { icon: 'water', label: 'Stone path', sub: 'one arrow each', tone: 'teal', badge: '4' },
          { icon: 'person', label: 'Tortoise', sub: '1 stone a move', tone: 'green' },
          { icon: 'person', label: 'Hare', sub: '2 stones a move', tone: 'orange' },
          { icon: 'flag', label: 'Answer', sub: 'loop: yes or no', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 0, to: 2, tone: 'faint' },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Our path: 3 → 2 → 0 → -4 → and -4 points back to 2.',
      },
    },
    {
      id: 'two-ways',
      label: 'Chalk or runners?',
      title: 'Mark every stone, or race two runners?',
      tone: 'blue',
      body: [
        'Easy idea: put a **chalk mark** on every stone you step on. Step on a marked stone? Loop! But that needs one mark per stone — a lot of chalk for a long path.',
        'Clever idea: send two runners, one slow and one fast. They need [[green|no chalk at all]], just two eyes on two stones.',
      ],
      note: 'The chalk marks are a set of seen nodes: memory that grows with the list. The two runners are only two pointers.',
      scene: {
        kind: 'cards',
        headline: 'Both find the loop; one needs no chalk',
        cards: [
          {
            title: 'Chalk marks',
            lines: ['mark each stone you visit', 'a marked stone → loop', 'chalk for every stone'],
            value: '4 marks',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Two runners',
            lines: ['slow: 1 stone, fast: 2', 'fast lands on slow → loop', 'just two pointers'],
            value: '0 marks',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Why they meet',
      title: 'The hare either escapes or catches up',
      tone: 'orange',
      body: [
        'If the path ends, the hare runs ahead and reaches the far bank (**nil**) first. No loop.',
        'If the path loops, both runners end up going round. Each move the hare gains **exactly one** stone on the tortoise, so the gap shrinks 2, 1, 0 — it can never jump over. They [[pink|land on the same stone]].',
      ],
      note: 'Gap = how many stones the hare must still run to reach the tortoise, going round the loop.',
      scene: {
        kind: 'cards',
        headline: 'Only two things can happen',
        cards: [
          {
            title: 'Path ends',
            lines: ['the hare is in front', 'it reaches nil first', 'answer: no loop'],
            value: 'false',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Path loops',
            lines: ['hare gains 1 stone a move', 'gap 2 → 1 → 0', 'same stone: loop!'],
            value: 'true',
            tone: 'pink',
            icon: 'person',
          },
        ],
      },
    },
    {
      id: 'race',
      label: 'The loop race',
      title: 'Race on the looping path',
      tone: 'green',
      body: [
        'Both runners start on stone 3. Each move: the tortoise follows **one** arrow (green), the hare follows **two** (dashed orange). Then we check: same stone?',
      ],
      note: 'The hare may only jump if there is a stone to land on: fast and fast.Next must both exist.',
      scene: {
        kind: 'graph',
        headline: 'Arrow from -4 leads back to 2',
        directed: true,
        nodes: lasso,
        edges: loopEdges,
        frames: [
          {
            hint: 'Start: both runners on stone 3.',
            nodes: { '3': 'current' },
            tags: { '3': 'both' },
            board: runners('3', '3'),
          },
          {
            hint: 'Move 1: tortoise 3 → 2. Hare 3 → 2 → 0. Different stones, keep going.',
            nodes: { '2': 'current', '0': 'frontier' },
            tags: { '2': 'slow', '0': 'fast' },
            edges: [slowStep('3', '2'), fastStep('3', '2'), fastStep('2', '0')],
            board: [...runners('2', '0'), { label: 'gap', value: '2 stones', tone: 'purple' }],
          },
          {
            hint: 'Move 2: tortoise 2 → 0. Hare 0 → -4 → 2, round the loop. Gap shrinks to 1.',
            nodes: { '0': 'current', '2': 'frontier' },
            tags: { '0': 'slow', '2': 'fast' },
            edges: [slowStep('2', '0'), fastStep('0', '-4'), fastStep('-4', '2')],
            board: [...runners('0', '2'), { label: 'gap', value: '1 stone', tone: 'purple' }],
          },
          {
            hint: 'Move 3: tortoise 0 → -4. Hare 2 → 0 → -4. Same stone — there is a loop!',
            nodes: { '-4': 'done' },
            tags: { '-4': 'both' },
            edges: [slowStep('0', '-4'), fastStep('2', '0'), fastStep('0', '-4')],
            board: [...runners('-4', '-4'), { label: 'gap', value: '0 — caught', tone: 'pink' }],
            say: { text: 'slow == fast → return true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'no-loop',
      label: 'The path that ends',
      title: 'Race on a path that ends',
      tone: 'blue',
      body: [
        'Now a different path: 1 → 2 → 3 → 4, and stone 4 points to the far bank, [[blue|nil]]. Same race, same rules.',
      ],
      note: 'The tortoise never needs to reach the end: the hare checks the way ahead for both of them.',
      scene: {
        kind: 'graph',
        headline: 'Stone 4 points to the bank (nil)',
        directed: true,
        nodes: line,
        edges: lineEdges,
        frames: [
          {
            hint: 'Start: both runners on stone 1.',
            labels: { N: 'nil' },
            nodes: { '1': 'current' },
            tags: { '1': 'both' },
            board: runners('1', '1'),
          },
          {
            hint: 'Move 1: tortoise 1 → 2, hare 1 → 2 → 3. Not the same stone.',
            labels: { N: 'nil' },
            nodes: { '2': 'current', '3': 'frontier' },
            tags: { '2': 'slow', '3': 'fast' },
            edges: [slowStep('1', '2'), fastStep('1', '2'), fastStep('2', '3')],
            board: runners('2', '3'),
          },
          {
            hint: 'Move 2: tortoise 2 → 3, hare 3 → 4 → nil. The hare is on the bank: stop.',
            labels: { N: 'nil' },
            nodes: { '3': 'current', N: 'done' },
            tags: { '3': 'slow', N: 'fast' },
            edges: [slowStep('2', '3'), fastStep('3', '4'), fastStep('4', 'N')],
            board: runners('3', 'nil'),
            say: { text: 'fast == nil → return false', tone: 'blue' },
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
        'On the first path the runners met on stone [[pink|-4]] after 3 moves, so the answer is **true**: the path loops.',
        'On the second path the hare reached nil after 2 moves, so the answer is **false**.',
      ],
      note: 'They met on -4, not on 2 where the loop starts. Meeting only proves a loop exists; it does not mark its door.',
      scene: {
        kind: 'graph',
        headline: 'The runners met inside the loop',
        directed: true,
        nodes: lasso,
        edges: loopEdges,
        frames: [
          {
            hint: 'The loop is 2 → 0 → -4 → 2. The runners met on -4.',
            nodes: { '3': 'visited', '2': 'done', '0': 'done', '-4': 'current' },
            tags: { '-4': 'meet' },
            edges: [
              { from: '2', to: '0', tone: 'pink' },
              { from: '0', to: '-4', tone: 'pink' },
              { from: '-4', to: '2', tone: 'pink' },
            ],
            board: [
              { label: 'loop path', value: 'true', tone: 'pink' },
              { label: 'ending path', value: 'false', tone: 'blue' },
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
        'slow is the tortoise and fast is the hare. The loop test is the hare checking it has two stones to land on.',
      ],
      note: 'In a loop the hare catches the tortoise before the tortoise finishes one lap, so the race is never longer than the path.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc hasCycle(head *ListNode) bool {\n\tslow, fast := head, head\n\tfor fast != nil && fast.Next != nil {\n\t\tslow = slow.Next\n\t\tfast = fast.Next.Next\n\t\tif slow == fast {\n\t\t\treturn true\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'each stone points to the next',
            tone: 'teal',
            role: 'setup',
            why: "A stone only knows its next stone, so we can't look at the whole path at once; we can only follow arrows.",
          },
          {
            match: 'slow, fast := head, head',
            note: 'both runners start at the head',
            tone: 'purple',
            role: 'setup',
            why: 'Two pointers instead of chalk marks: no extra memory, however long the path is.',
          },
          {
            match: 'for fast != nil && fast.Next != nil {',
            note: 'hare not on the bank yet?',
            tone: 'blue',
            role: 'loop',
            why: "The hare needs two stones to land on. If either is nil, the path ends, so it can't loop.",
          },
          {
            match: 'slow = slow.Next',
            note: 'tortoise: one stone',
            tone: 'green',
            role: 'move',
            why: 'The tortoise follows one arrow per move: 3, 2, 0, -4.',
          },
          {
            match: 'fast = fast.Next.Next',
            note: 'hare: two stones',
            tone: 'orange',
            role: 'move',
            why: "Inside a loop the hare gains exactly one stone per move, so it can't jump over the tortoise.",
          },
          {
            match: 'if slow == fast {',
            note: 'same stone → it loops',
            tone: 'pink',
            role: 'compare',
            why: 'Compares the stones themselves, not their numbers. On a path that ends, the hare could never come back to the tortoise.',
          },
          {
            match: 'return true',
            note: 'they met: the path loops',
            tone: 'pink',
            role: 'result',
            why: 'On the first path they meet on stone -4 after 3 moves.',
          },
          {
            match: 'return false',
            note: 'the hare reached nil → no loop',
            tone: 'blue',
            role: 'result',
            why: 'On the second path the hare hits the far bank after 2 moves, so the path ends.',
          },
        ],
        cost: {
          time: 'met before the tortoise finishes one lap → O(n)',
          space: 'two runners, no chalk → O(1)',
        },
      },
    },
  ],
};

export default spec;
