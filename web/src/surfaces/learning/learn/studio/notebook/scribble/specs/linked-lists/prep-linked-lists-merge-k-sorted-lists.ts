import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (the classic one): lists A = 1 → 4 → 5, B = 1 → 3 → 4, C = 2 → 6
 *   → 1 → 1 → 2 → 3 → 4 → 4 → 5 → 6.
 * Instrumented catalog solution (node ids: list letter + value):
 * Round 1, lists [A, B, C]:
 *   mergeTwo(A, B): 1 vs 1 → b1 (tie goes to b) · 1 vs 3 → a1 · 4 vs 3 → b3 ·
 *                   4 vs 4 → b4 (tie) · b empty → hook rest a4 → a5
 *                   = b1 a1 b3 b4 a4 a5
 *   mergeTwo(C, nil): loop never runs, hook rest = c2 c6
 * Round 2, lists [AB, C]:
 *   mergeTwo(AB, C): 1 vs 2 → b1 · 1 vs 2 → a1 · 3 vs 2 → c2 · 3 vs 6 → b3 ·
 *                    4 vs 6 → b4 · 4 vs 6 → a4 · 5 vs 6 → a5 · a empty → hook rest c6
 *                    = b1 a1 c2 b3 b4 a4 a5 c6
 * Nodes are re-hooked, never copied. Each mergeTwo makes its own dummy; one d is drawn.
 */

const VALUES: Record<string, string> = {
  a1: '1',
  a4: '4',
  a5: '5',
  b1: '1',
  b3: '3',
  b4: '4',
  c2: '2',
  c6: '6',
};

/** Columns follow the final sorted order, so the answer reads left to right. */
const NODES: GraphScene['nodes'] = [
  { id: 'd', x: 4, y: 50 },
  { id: 'b1', x: 15, y: 50 },
  { id: 'a1', x: 26, y: 10 },
  { id: 'c2', x: 37, y: 90 },
  { id: 'b3', x: 48, y: 50 },
  { id: 'b4', x: 59, y: 50 },
  { id: 'a4', x: 70, y: 10 },
  { id: 'a5', x: 81, y: 10 },
  { id: 'c6', x: 92, y: 90 },
];

type Edge = NonNullable<GraphFrame['edges']>[number];
type Tone = Edge['tone'];

/** "a1>a4 a4>a5" → edge marks in one tone. */
const marks = (text: string, tone: Tone, style?: Edge['style']): Edge[] =>
  text
    .split(' ')
    .filter(Boolean)
    .map((pair) => {
      const [from = '', to = ''] = pair.split('>');
      return style ? { from, to, tone, style } : { from, to, tone };
    });

/**
 * A graph scene whose links are exactly the ones its frames draw (all hidden
 * until drawn, all one-way).
 */
function chains(headline: string, frames: GraphFrame[]): GraphScene {
  const seen = new Set<string>();
  const edges: GraphScene['edges'] = [];
  for (const frame of frames) {
    for (const edge of frame.edges ?? []) {
      const key = `${edge.from}>${edge.to}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({ from: edge.from, to: edge.to, hidden: true });
      }
    }
  }
  return { kind: 'graph', directed: true, headline, nodes: NODES, edges, frames };
}

/**
 * One merge move. `merged` = links in the merged line so far (green), `fresh`
 * = the link this move sets (pink), `waiting` = untouched links (faint),
 * `dropped` = a link this move replaced (crossed).
 */
function move(opts: {
  hint: string;
  placed: string[];
  /** cur, when it is not the last ring placed (the rest is hooked on without moving cur). */
  cur?: string;
  a: string | null;
  b: string | null;
  merged: string;
  fresh?: string;
  waiting: string;
  dropped?: string;
  board: NonNullable<GraphFrame['board']>;
  say?: GraphFrame['say'];
}): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: Record<string, string> = {};
  const cur = opts.cur ?? opts.placed.at(-1) ?? 'd';
  for (const id of opts.placed) nodes[id] = 'visited';
  nodes[cur] = 'current';
  tags[cur] = 'cur';
  if (opts.a) {
    tones[opts.a] = 'blue';
    tags[opts.a] = 'a';
  }
  if (opts.b) {
    tones[opts.b] = 'orange';
    tags[opts.b] = 'b';
  }
  const frame: GraphFrame = {
    hint: opts.hint,
    labels: VALUES,
    nodes,
    tones,
    tags,
    edges: [
      ...marks(opts.waiting, 'faint'),
      ...marks(opts.dropped ?? '', 'red', 'cross'),
      ...marks(opts.merged, 'green'),
      ...marks(opts.fresh ?? '', 'pink'),
    ],
    board: opts.board,
  };
  if (opts.say) frame.say = opts.say;
  return frame;
}

const took = (compare: string, take: string) => [
  { label: 'compare', value: compare, tone: 'purple' as const },
  { label: 'take', value: take, tone: 'pink' as const },
];

const START = 'a1>a4 a4>a5 b1>b3 b3>b4 c2>c6';
const FINAL = 'd>b1 b1>a1 a1>c2 c2>b3 b3>b4 b4>a4 a4>a5 a5>c6';

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-merge-k-sorted-lists',
  title: 'How Merge K Sorted Lists works',
  kicker: 'Three sorted paper chains, re-hooked two at a time into one long sorted chain',
  steps: [
    {
      id: 'story',
      label: 'Three paper chains',
      title: 'Join three sorted chains into one',
      tone: 'teal',
      body: [
        'You have three paper chains of numbered rings, each already in order: [[blue|A = 1, 4, 5]], [[orange|B = 1, 3, 4]] and [[green|C = 2, 6]].',
        'Make **one** long chain with every ring in order. No new rings: you only unhook and re-hook the ones you have.',
      ],
      note: 'In code, a chain is a linked list and a ring is a node. The answer is 1 1 2 3 4 4 5 6.',
      scene: {
        kind: 'story',
        headline: 'Three sorted chains → one sorted chain',
        props: [
          { icon: 'chain', label: 'Chain A', sub: '1 4 5', tone: 'blue' },
          { icon: 'chain', label: 'Chain B', sub: '1 3 4', tone: 'orange' },
          { icon: 'chain', label: 'Chain C', sub: '2 6', tone: 'green' },
          { icon: 'trophy', label: 'One chain', sub: '1 1 2 3 4 4 5 6', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 3, tone: 'faint', dashed: true },
          { from: 1, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Re-hook the rings — never make new ones.',
      },
    },
    {
      id: 'two-ways',
      label: 'One by one or pairs',
      title: 'Grow one chain, or pair them up?',
      tone: 'pink',
      body: [
        'One way: merge A into B, then C into that, then the next chain into that… The big chain gets walked again for **every** new chain.',
        'Better: [[green|pair the chains up]]. Merge pairs, then pairs of the results, and so on. With k chains that is only about log₂ k rounds, and each round touches every ring once.',
      ],
      note: 'With 3 chains the difference is tiny; with 1,000 chains it is 1,000 rounds against 10.',
      scene: {
        kind: 'cards',
        headline: 'k chains, N rings in total',
        cards: [
          {
            title: 'One by one',
            lines: ['merge into one big chain', 'walk it again each time', 'k merges, each long'],
            value: 'N · k',
            tone: 'red',
            icon: 'chain',
          },
          {
            title: 'Pair them up',
            lines: ['merge pairs, then pairs', 'chains halve each round', 'about log₂ k rounds'],
            value: 'N · log k',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Rounds of pairs',
      title: 'Pair up, round after round',
      tone: 'orange',
      body: [
        'Round 1 merges A with B. C has no partner, so it merges with nothing (nil) and passes through unchanged.',
        'Round 2 merges AB with C. One chain is left: done.',
      ],
      note: 'Merging two chains is the classic “take the smaller front ring” walk — next step.',
      scene: {
        kind: 'array',
        headline: 'Chains left after each round',
        showIndex: false,
        rows: [
          { label: 'start', values: ['A', 'B', 'C'] },
          { label: 'round 1', values: ['AB', 'C'] },
          { label: 'round 2', values: ['ABC'] },
        ],
        frames: [
          {
            hint: '3 chains → 2 chains → 1 chain. A lone chain is paired with nil.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { row: 0, from: 2, tone: 'faint', style: 'ring' },
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'purple' },
              { from: [0, 1], to: [1, 0], tone: 'purple' },
              { from: [0, 2], to: [1, 1], tone: 'green', label: 'with nil' },
              { from: [1, 0], to: [2, 0], tone: 'pink' },
              { from: [1, 1], to: [2, 0], tone: 'pink' },
            ],
            board: [{ label: 'rounds', value: '2', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'map',
      label: 'The chains',
      title: 'Three lists, and a dummy hook',
      tone: 'blue',
      body: [
        'Top row: chain A. Middle: chain B. Bottom: chain C. Each ring sits in the column where it will end up, so the answer will read left to right.',
        'Ring [[purple|d]] is a **dummy**: an empty starting hook. The merged chain hangs off it, and the real answer is whatever d points at.',
      ],
      scene: chains('A on top, B in the middle, C below', [
        {
          hint: 'Each chain is sorted on its own. d holds nothing yet.',
          labels: VALUES,
          tones: {
            a1: 'blue',
            a4: 'blue',
            a5: 'blue',
            b1: 'orange',
            b3: 'orange',
            b4: 'orange',
            c2: 'green',
            c6: 'green',
            d: 'purple',
          },
          tags: { d: 'dummy' },
          edges: marks(START, 'faint'),
        },
      ]),
    },
    {
      id: 'round-1',
      label: 'Round 1: A + B',
      title: 'Merge A with B',
      tone: 'green',
      body: [
        'mergeTwo(a, b) compares the front rings of a and b, hooks the smaller one after [[purple|cur]], and moves that chain’s front along.',
        'On a tie, a.Val < b.Val is false, so the code takes **b**’s ring.',
      ],
      note: 'Pink = the hook set this move, green = the merged chain, faint = still waiting.',
      scene: chains('Blue = a’s front, orange = b’s front', [
        move({
          hint: 'Start: cur on the dummy. a’s front is A’s 1, b’s front is B’s 1.',
          placed: ['d'],
          a: 'a1',
          b: 'b1',
          merged: '',
          waiting: START,
          board: [{ label: 'merging', value: 'A + B', tone: 'green' }],
        }),
        move({
          hint: '1 vs 1: not smaller, so take b’s 1. Hook d → B’s 1.',
          placed: ['d', 'b1'],
          a: 'a1',
          b: 'b3',
          merged: '',
          fresh: 'd>b1',
          waiting: START,
          board: took('1 vs 1', 'b’s 1 (tie)'),
        }),
        move({
          hint: '1 vs 3: take a’s 1. B’s 1 now hooks to A’s 1 instead of B’s 3.',
          placed: ['d', 'b1', 'a1'],
          a: 'a4',
          b: 'b3',
          merged: 'd>b1',
          fresh: 'b1>a1',
          dropped: 'b1>b3',
          waiting: 'a1>a4 a4>a5 b3>b4 c2>c6',
          board: took('1 vs 3', 'a’s 1'),
        }),
        move({
          hint: '4 vs 3: take b’s 3. A’s 1 now hooks to B’s 3.',
          placed: ['d', 'b1', 'a1', 'b3'],
          a: 'a4',
          b: 'b4',
          merged: 'd>b1 b1>a1',
          fresh: 'a1>b3',
          dropped: 'a1>a4',
          waiting: 'a4>a5 b3>b4 c2>c6',
          board: took('4 vs 3', 'b’s 3'),
        }),
        move({
          hint: '4 vs 4: a tie again, so take b’s 4. That empties chain B.',
          placed: ['d', 'b1', 'a1', 'b3', 'b4'],
          a: 'a4',
          b: null,
          merged: 'd>b1 b1>a1 a1>b3',
          fresh: 'b3>b4',
          waiting: 'a4>a5 c2>c6',
          board: took('4 vs 4', 'b’s 4 (tie)'),
        }),
        move({
          hint: 'b is empty: hook the rest of a (4 → 5) after cur in one go.',
          placed: ['d', 'b1', 'a1', 'b3', 'b4', 'a4', 'a5'],
          cur: 'b4',
          a: null,
          b: null,
          merged: 'd>b1 b1>a1 a1>b3 b3>b4 a4>a5',
          fresh: 'b4>a4',
          waiting: 'c2>c6',
          board: [{ label: 'AB', value: '1 1 3 4 4 5', tone: 'green' }],
          say: { text: 'C has no partner: mergeTwo(C, nil) hands C back', tone: 'green' },
        }),
      ]),
    },
    {
      id: 'round-2',
      label: 'Round 2: AB + C',
      title: 'Merge AB with C',
      tone: 'purple',
      body: [
        'Now a is the chain AB (1 1 3 4 4 5) and b is chain C (2 6). A fresh dummy, and the same walk.',
        'Most rings keep the hook they already had. Only three hooks change: 1 → 2, 2 → 3 and 5 → 6.',
      ],
      scene: chains('a = chain AB, b = chain C', [
        move({
          hint: 'Start: new dummy. a’s front is B’s 1 (head of AB), b’s front is C’s 2.',
          placed: ['d'],
          a: 'b1',
          b: 'c2',
          merged: '',
          waiting: 'b1>a1 a1>b3 b3>b4 b4>a4 a4>a5 c2>c6',
          board: [{ label: 'merging', value: 'AB + C', tone: 'purple' }],
        }),
        move({
          hint: '1 vs 2: take a’s 1. Hook d → B’s 1.',
          placed: ['d', 'b1'],
          a: 'a1',
          b: 'c2',
          merged: '',
          fresh: 'd>b1',
          waiting: 'b1>a1 a1>b3 b3>b4 b4>a4 a4>a5 c2>c6',
          board: took('1 vs 2', 'a’s 1'),
        }),
        move({
          hint: '1 vs 2: take a’s next 1. Its hook from B’s 1 was already there.',
          placed: ['d', 'b1', 'a1'],
          a: 'b3',
          b: 'c2',
          merged: 'd>b1',
          fresh: 'b1>a1',
          waiting: 'a1>b3 b3>b4 b4>a4 a4>a5 c2>c6',
          board: took('1 vs 2', 'a’s 1'),
        }),
        move({
          hint: '3 vs 2: take b’s 2. A’s 1 now hooks to C’s 2 instead of B’s 3.',
          placed: ['d', 'b1', 'a1', 'c2'],
          a: 'b3',
          b: 'c6',
          merged: 'd>b1 b1>a1',
          fresh: 'a1>c2',
          dropped: 'a1>b3',
          waiting: 'b3>b4 b4>a4 a4>a5 c2>c6',
          board: took('3 vs 2', 'b’s 2'),
        }),
        move({
          hint: '3 vs 6: take a’s 3. C’s 2 now hooks to the 3 instead of C’s 6.',
          placed: ['d', 'b1', 'a1', 'c2', 'b3'],
          a: 'b4',
          b: 'c6',
          merged: 'd>b1 b1>a1 a1>c2',
          fresh: 'c2>b3',
          dropped: 'c2>c6',
          waiting: 'b3>b4 b4>a4 a4>a5',
          board: took('3 vs 6', 'a’s 3'),
        }),
        move({
          hint: '4 vs 6: take a’s 4 (B’s 4). Same hook as before.',
          placed: ['d', 'b1', 'a1', 'c2', 'b3', 'b4'],
          a: 'a4',
          b: 'c6',
          merged: 'd>b1 b1>a1 a1>c2 c2>b3',
          fresh: 'b3>b4',
          waiting: 'b4>a4 a4>a5',
          board: took('4 vs 6', 'a’s 4'),
        }),
        move({
          hint: '4 vs 6: take a’s next 4 (A’s 4).',
          placed: ['d', 'b1', 'a1', 'c2', 'b3', 'b4', 'a4'],
          a: 'a5',
          b: 'c6',
          merged: 'd>b1 b1>a1 a1>c2 c2>b3 b3>b4',
          fresh: 'b4>a4',
          waiting: 'a4>a5',
          board: took('4 vs 6', 'a’s 4'),
        }),
        move({
          hint: '5 vs 6: take a’s 5. That empties chain a.',
          placed: ['d', 'b1', 'a1', 'c2', 'b3', 'b4', 'a4', 'a5'],
          a: null,
          b: 'c6',
          merged: 'd>b1 b1>a1 a1>c2 c2>b3 b3>b4 b4>a4',
          fresh: 'a4>a5',
          waiting: '',
          board: took('5 vs 6', 'a’s 5'),
        }),
        move({
          hint: 'a is empty: hook the rest of b, the 6, after cur. One chain left!',
          placed: ['d', 'b1', 'a1', 'c2', 'b3', 'b4', 'a4', 'a5', 'c6'],
          cur: 'a5',
          a: null,
          b: null,
          merged: 'd>b1 b1>a1 a1>c2 c2>b3 b3>b4 b4>a4 a4>a5',
          fresh: 'a5>c6',
          waiting: '',
          board: [{ label: 'merged', value: '1 1 2 3 4 4 5 6', tone: 'pink' }],
        }),
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Start after the dummy and follow the hooks: [[pink|1, 1, 2, 3, 4, 4, 5, 6]]. The function returns dummy.Next — B’s 1.',
        'Every ring is one we started with; only the hooks moved.',
      ],
      note: 'Answer: 1 → 1 → 2 → 3 → 4 → 4 → 5 → 6.',
      scene: chains('One chain, read left to right', [
        {
          hint: 'The columns line up with the chain: smallest on the left, biggest on the right.',
          labels: VALUES,
          nodes: {
            b1: 'done',
            a1: 'done',
            c2: 'done',
            b3: 'done',
            b4: 'done',
            a4: 'done',
            a5: 'done',
            c6: 'done',
            d: 'dim',
          },
          tags: { b1: 'head' },
          edges: marks(FINAL, 'green'),
          board: [{ label: 'return', value: 'dummy.Next', tone: 'pink' }],
        },
      ]),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'mergeKSortedLists runs the rounds of pairs. mergeTwo is the walk you watched: dummy, cur, take the smaller front ring, then hook on whatever is left.',
      ],
      note: 'Each round touches every ring once, and there are about log₂ k rounds.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc mergeKSortedLists(lists []*ListNode) *ListNode {\n\tif len(lists) == 0 {\n\t\treturn nil\n\t}\n\tfor len(lists) > 1 {\n\t\tmerged := []*ListNode{}\n\t\tfor i := 0; i < len(lists); i += 2 {\n\t\t\tl1 := lists[i]\n\t\t\tvar l2 *ListNode\n\t\t\tif i+1 < len(lists) {\n\t\t\t\tl2 = lists[i+1]\n\t\t\t}\n\t\t\tmerged = append(merged, mergeTwo(l1, l2))\n\t\t}\n\t\tlists = merged\n\t}\n\treturn lists[0]\n}\n\nfunc mergeTwo(a, b *ListNode) *ListNode {\n\tdummy := &ListNode{}\n\tcur := dummy\n\tfor a != nil && b != nil {\n\t\tif a.Val < b.Val {\n\t\t\tcur.Next = a\n\t\t\ta = a.Next\n\t\t} else {\n\t\t\tcur.Next = b\n\t\t\tb = b.Next\n\t\t}\n\t\tcur = cur.Next\n\t}\n\tif a != nil {\n\t\tcur.Next = a\n\t} else {\n\t\tcur.Next = b\n\t}\n\treturn dummy.Next\n}\n',
        notes: [
          {
            match: 'if len(lists) == 0 {',
            note: 'no chains at all',
            tone: 'red',
            role: 'guard',
            why: 'lists[0] below would crash on an empty list.',
          },
          {
            match: 'return nil',
            note: 'an empty chain',
            tone: 'red',
            role: 'result',
            why: 'Nothing to merge.',
          },
          {
            match: 'for len(lists) > 1 {',
            note: 'rounds until one chain is left',
            tone: 'orange',
            role: 'loop',
            why: 'Each round halves the number of chains, so long chains are walked only about log k times.',
          },
          {
            match: 'merged := []*ListNode{}',
            note: 'this round’s results',
            tone: 'orange',
            role: 'setup',
            why: "Collects the merged pairs, which become the next round's chains.",
          },
          {
            match: 'for i := 0; i < len(lists); i += 2 {',
            note: 'pair chains 0+1, 2+3, …',
            tone: 'orange',
            role: 'loop',
            why: 'Jumping by 2 takes the chains in pairs: A with B, then C alone.',
          },
          {
            match: 'l1 := lists[i]',
            note: 'the first of the pair',
            tone: 'blue',
            role: 'lookup',
            why: 'Chain A in round 1.',
          },
          {
            match: 'var l2 *ListNode',
            note: 'no partner? l2 stays nil (chain C)',
            tone: 'green',
            role: 'setup',
            why: 'Merging with nil just hands the chain back, so an odd chain passes through unchanged.',
          },
          {
            match: 'if i+1 < len(lists) {',
            note: 'is there a partner?',
            tone: 'green',
            role: 'guard',
            why: 'With an odd number of chains, the last one has none.',
          },
          {
            match: 'l2 = lists[i+1]',
            note: 'the second of the pair',
            tone: 'orange',
            role: 'lookup',
            why: 'Chain B in round 1.',
          },
          {
            match: 'merged = append(merged, mergeTwo(l1, l2))',
            note: 'merge the pair',
            tone: 'purple',
            role: 'recurse',
            why: 'Hands the pair to mergeTwo, which re-hooks the rings into one sorted chain.',
          },
          {
            match: 'lists = merged',
            note: 'the next round’s chains',
            tone: 'orange',
            role: 'update',
            why: 'After round 1: AB and C. After round 2: one chain.',
          },
          {
            match: 'return lists[0]',
            note: 'the one chain left',
            tone: 'pink',
            role: 'result',
            why: '1, 1, 2, 3, 4, 4, 5, 6, built only from the rings we started with.',
          },
          {
            match: 'dummy := &ListNode{}',
            note: 'the dummy hook d',
            tone: 'purple',
            role: 'setup',
            why: "We don't know which ring comes first, so the chain hangs off an empty hook.",
          },
          {
            match: 'cur := dummy',
            note: 'cur: end of the merged chain',
            tone: 'purple',
            role: 'setup',
            why: 'Each smaller ring is hooked after cur.',
          },
          {
            match: 'for a != nil && b != nil {',
            note: 'both chains still have rings',
            tone: 'purple',
            role: 'loop',
            why: 'Only while both have a front ring is there anything to compare.',
          },
          {
            match: 'if a.Val < b.Val {',
            note: 'a tie is not smaller → take b',
            tone: 'pink',
            role: 'compare',
            why: 'Only the two front rings matter, since each chain is already sorted.',
          },
          {
            match: 'cur.Next = a',
            note: 'hook a’s front ring after cur',
            tone: 'blue',
            role: 'move',
            why: 'The smaller ring joins the merged chain; nothing is copied.',
          },
          {
            match: 'a = a.Next',
            note: 'a’s front moves along',
            tone: 'blue',
            role: 'move',
            why: 'The next ring of a is now its front.',
          },
          {
            match: 'cur.Next = b',
            note: 'hook b’s front ring after cur',
            tone: 'orange',
            role: 'move',
            why: "b's ring is smaller or equal, like B's 1 beating A's 1.",
          },
          {
            match: 'b = b.Next',
            note: 'b’s front moves along',
            tone: 'orange',
            role: 'move',
            why: 'The next ring of b is now its front.',
          },
          {
            match: 'cur = cur.Next',
            note: 'cur moves onto the new ring',
            tone: 'purple',
            role: 'move',
            why: 'The ring just hooked is the new end of the chain.',
          },
          {
            match: 'if a != nil {',
            note: 'one chain is empty: hook the rest',
            tone: 'green',
            role: 'branch',
            why: 'The rest is already sorted and bigger than everything hooked, so it goes on in one move.',
          },
          {
            match: 'cur.Next = a',
            note: 'a’s leftover rings',
            tone: 'blue',
            role: 'move',
            why: "In round 1, A's 4 → 5 hang on after B's 4.",
          },
          {
            match: 'cur.Next = b',
            note: 'or b’s leftover rings',
            tone: 'orange',
            role: 'move',
            why: "In round 2, C's 6 hangs on last; with C alone in round 1, all of C hangs on here.",
          },
          {
            match: 'return dummy.Next',
            note: 'the real head, after the dummy',
            tone: 'pink',
            role: 'result',
            why: 'The dummy was only a hook; the merged chain starts after it.',
          },
        ],
        cost: {
          time: 'N rings × about log₂ k rounds → O(N log k)',
          space: 'rings are re-hooked, not copied → O(k) for the slices',
        },
      },
    },
  ],
};

export default spec;
