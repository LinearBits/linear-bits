import type { GraphFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-linked-lists-merge-k-sorted-lists/min-heap-headsPart2';
import {
  VALUES,
  chains,
  marks,
} from '../_parts/prep-linked-lists-merge-k-sorted-lists/min-heap-headsShared';

/*
 * Example (the reference one): lists A = 1 → 4 → 5, B = 1 → 3 → 4, C = 2 → 6
 *   → 1 → 1 → 2 → 3 → 4 → 4 → 5 → 6.
 * Instrumented Go min-heap solution (node ids: list letter + value; heap = slice order,
 * index 0 is the top):
 *   init: push a1 → [a1], b1 → [a1 b1], c2 → [a1 b1 c2]
 *   pop a1 hook d→a1, push a4 → [b1 c2 a4]   (tie 1 vs 1: a1 went in first, b1 never rose)
 *   pop b1 hook a1→b1, push b3 → [c2 a4 b3]
 *   pop c2 hook b1→c2, push c6 → [b3 a4 c6]
 *   pop b3 hook c2→b3, push b4 → [a4 c6 b4]
 *   pop a4 hook b3→a4, push a5 → [b4 c6 a5]  (tie 4 vs 4: a4 is on top)
 *   pop b4 hook a4→b4 (B empty)  → [a5 c6]
 *   pop a5 hook b4→a5 (A empty)  → [c6]
 *   pop c6 hook a5→c6 (C empty)  → []
 *   result a1 b1 c2 b3 a4 b4 a5 c6. Each popped ring's old hook is cut (tail.Next = nil).
 * The tie-breaks differ from the reference (which took b1 before a1); same values.
 */

const CHAIN_TONE = { a: 'blue', b: 'orange', c: 'teal' } as const;

const toneOf = (id: string) => CHAIN_TONE[id[0] as 'a' | 'b' | 'c'];

/** a1 → "A1": the chain letter and the ring's number. */
const chip = (id: string) => id.toUpperCase();

/**
 * One move. `placed` = rings in the merged chain (the last is the tail),
 * `heap` = the heap slice (index 0 = top), `merged` = earlier hooks (green),
 * `fresh` = the hook set this move (pink), `cut` = the old hook this move
 * cleared, `waiting` = original hooks not touched yet (faint).
 */
function move(opts: {
  hint: string;
  placed: string[];
  heap: string[];
  merged: string;
  fresh?: string;
  cut?: string;
  waiting: string;
  board: NonNullable<GraphFrame['board']>;
  say?: GraphFrame['say'];
}): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = { d: 'purple' };
  const tags: Record<string, string> = {};
  for (const id of opts.placed) nodes[id] = 'visited';
  const tail = opts.placed.at(-1) ?? 'd';
  nodes[tail] = 'current';
  tags[tail] = 'tail';
  for (const id of opts.heap) {
    nodes[id] = 'frontier';
    tones[id] = toneOf(id);
  }
  const top = opts.heap[0];
  if (top) tags[top] = 'top';
  const frame: GraphFrame = {
    hint: opts.hint,
    labels: VALUES,
    nodes,
    tones,
    tags,
    edges: [
      ...marks(opts.waiting, 'faint'),
      ...marks(opts.cut ?? '', 'red', 'cross'),
      ...marks(opts.merged, 'green'),
      ...marks(opts.fresh ?? '', 'pink'),
    ],
    strip: { label: 'heap', items: opts.heap.map(chip) },
    board: opts.board,
  };
  if (opts.say) frame.say = opts.say;
  return frame;
}

const took = (ring: string, joins: string) => [
  { label: 'take top', value: ring, tone: 'pink' as const },
  { label: 'joins heap', value: joins, tone: 'purple' as const },
];

const START = 'a1>a4 a4>a5 b1>b3 b3>b4 c2>c6';

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-merge-k-sorted-lists',
  solution: {
    approachId: 'min-heap-heads',
    label: 'Min-heap of list heads',
    file: 'variants/min-heap.go',
  },
  title: 'Merge K Lists with a heap of fronts',
  kicker: 'Keep every chain’s front ring in a heap, and always take the smallest one',
  steps: [
    {
      id: 'story',
      label: 'Three paper chains',
      title: 'Join three sorted chains into one',
      tone: 'teal',
      body: [
        'You have three paper chains of numbered rings, each already in order: [[blue|A = 1, 4, 5]], [[orange|B = 1, 3, 4]] and [[teal|C = 2, 6]].',
        'Make **one** long chain with every ring in order. No new rings: you only unhook and re-hook the ones you have.',
      ],
      note: 'In code, a chain is a linked list and a ring is a node. The answer is 1 1 2 3 4 4 5 6.',
      scene: {
        kind: 'story',
        headline: 'Three sorted chains → one sorted chain',
        props: [
          { icon: 'chain', label: 'Chain A', sub: '1 4 5', tone: 'blue' },
          { icon: 'chain', label: 'Chain B', sub: '1 3 4', tone: 'orange' },
          { icon: 'chain', label: 'Chain C', sub: '2 6', tone: 'teal' },
          { icon: 'trophy', label: 'One chain', sub: '1 1 2 3 4 4 5 6', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 3, tone: 'faint', dashed: true },
          { from: 1, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'This time: always take the smallest front ring.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pair them up, or watch every front?',
      tone: 'pink',
      body: [
        'The main way merges the chains two at a time, in rounds: A with B, then that with C. Each round halves the number of chains.',
        'This way builds the answer in **one pass**. Only the [[purple|front ring]] of each chain can come next, so keep the fronts in a [[purple|min-heap]] — a pile that always has its smallest ring on top. Take the top, and that chain’s next ring takes its place.',
      ],
      note: 'N = all rings, k = chains. Both are about N · log k; the heap holds at most k rings at once.',
      scene: {
        kind: 'cards',
        headline: 'k chains, N rings in total',
        cards: [
          {
            title: 'Pair them up',
            lines: ['merge pairs, then pairs', 'chains halve each round', 'the main way'],
            value: 'N · log k',
            tone: 'blue',
            icon: 'trophy',
          },
          {
            title: 'Heap of fronts',
            lines: ['one front ring per chain', 'take the smallest front', 'its next ring joins'],
            value: 'N · log k',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap of fronts.',
      },
    },
    {
      id: 'idea',
      label: 'Smallest front',
      title: 'The next ring is always a front ring',
      tone: 'orange',
      body: [
        'Each chain is sorted, so its smallest ring is its [[orange|front]]. The smallest ring of all must be one of the three fronts.',
        'Keep the fronts in a heap. Take the top — the smallest — and the next ring of **that** chain becomes its new front.',
      ],
      note: 'A1 means chain A’s ring 1. The heap is listed with its top first.',
      scene: {
        kind: 'array',
        headline: 'Only the fronts can be next',
        showIndex: false,
        rows: [
          { label: 'A', values: [1, 4, 5] },
          { label: 'B', values: [1, 3, 4] },
          { label: 'C', values: [2, 6] },
        ],
        frames: [
          {
            hint: 'The fronts are A’s 1, B’s 1 and C’s 2. They go in the heap; a 1 is on top.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'heap', value: 'A1 B1 C2', tone: 'purple' },
              { label: 'top', value: 'A1', tone: 'pink' },
            ],
          },
          {
            hint: 'Take the top, A’s 1. A’s next ring, the 4, is A’s new front: it joins the heap.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'cross' },
              { row: 0, from: 1, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'took', value: 'A’s 1', tone: 'pink' },
              { label: 'heap', value: 'B1 C2 A4', tone: 'purple' },
              { label: 'top', value: 'B1', tone: 'pink' },
            ],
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
        'Ring [[purple|d]] is a **dummy**: an empty starting hook. The merged chain hangs off it, and [[purple|tail]] marks its last ring.',
      ],
      scene: chains('A on top, B in the middle, C below', [
        {
          hint: 'Each chain is sorted on its own. d holds nothing yet; it is the tail for now.',
          labels: VALUES,
          nodes: { d: 'current' },
          tones: {
            a1: 'blue',
            a4: 'blue',
            a5: 'blue',
            b1: 'orange',
            b3: 'orange',
            b4: 'orange',
            c2: 'teal',
            c6: 'teal',
            d: 'purple',
          },
          tags: { d: 'dummy' },
          edges: marks(START, 'faint'),
        },
      ]),
    },
    {
      id: 'walk',
      label: 'Pop and hook',
      title: 'Take the top, hook it on',
      tone: 'green',
      body: [
        'Each move: pop the heap’s top ring, hook it after the [[purple|tail]], and push that ring’s old next into the heap.',
        'The code also cuts the popped ring’s old hook ([[red|crossed]]) — the heap now remembers that next ring instead.',
      ],
      note: 'Dashed rings are in the heap. Pink = the hook set this move, green = the merged chain.',
      scene: chains('Dashed = in the heap, tail = end of the chain', [
        move({
          hint: 'Start: each chain’s front ring goes in the heap. Top: A’s 1.',
          placed: ['d'],
          heap: ['a1', 'b1', 'c2'],
          merged: '',
          waiting: START,
          board: [{ label: 'heap', value: '3 front rings', tone: 'purple' }],
        }),
        move({
          hint: 'Pop A’s 1 (a tie with B’s 1; A’s went in first and stays on top). Hook d → it.',
          placed: ['d', 'a1'],
          heap: ['b1', 'c2', 'a4'],
          merged: '',
          fresh: 'd>a1',
          cut: 'a1>a4',
          waiting: 'a4>a5 b1>b3 b3>b4 c2>c6',
          board: took('A’s 1', 'A’s 4'),
        }),
        move({
          hint: 'Pop B’s 1, hook it after A’s 1. B’s 3 joins the heap.',
          placed: ['d', 'a1', 'b1'],
          heap: ['c2', 'a4', 'b3'],
          merged: 'd>a1',
          fresh: 'a1>b1',
          cut: 'b1>b3',
          waiting: 'a4>a5 b3>b4 c2>c6',
          board: took('B’s 1', 'B’s 3'),
        }),
        move({
          hint: 'Pop C’s 2, hook it on. C’s 6 joins the heap.',
          placed: ['d', 'a1', 'b1', 'c2'],
          heap: ['b3', 'a4', 'c6'],
          merged: 'd>a1 a1>b1',
          fresh: 'b1>c2',
          cut: 'c2>c6',
          waiting: 'a4>a5 b3>b4',
          board: took('C’s 2', 'C’s 6'),
        }),
        move({
          hint: 'Pop B’s 3, hook it on. B’s 4 joins the heap.',
          placed: ['d', 'a1', 'b1', 'c2', 'b3'],
          heap: ['a4', 'c6', 'b4'],
          merged: 'd>a1 a1>b1 b1>c2',
          fresh: 'c2>b3',
          cut: 'b3>b4',
          waiting: 'a4>a5',
          board: took('B’s 3', 'B’s 4'),
        }),
        move({
          hint: 'Two 4s now; A’s 4 is on top. Pop it, hook it on. A’s 5 joins the heap.',
          placed: ['d', 'a1', 'b1', 'c2', 'b3', 'a4'],
          heap: ['b4', 'c6', 'a5'],
          merged: 'd>a1 a1>b1 b1>c2 c2>b3',
          fresh: 'b3>a4',
          cut: 'a4>a5',
          waiting: '',
          board: took('A’s 4', 'A’s 5'),
        }),
        move({
          hint: 'Pop B’s 4, hook it on. Chain B is used up, so nothing joins.',
          placed: ['d', 'a1', 'b1', 'c2', 'b3', 'a4', 'b4'],
          heap: ['a5', 'c6'],
          merged: 'd>a1 a1>b1 b1>c2 c2>b3 b3>a4',
          fresh: 'a4>b4',
          waiting: '',
          board: took('B’s 4', 'nothing'),
        }),
        move({
          hint: 'Pop A’s 5, hook it on. Chain A is used up too.',
          placed: ['d', 'a1', 'b1', 'c2', 'b3', 'a4', 'b4', 'a5'],
          heap: ['c6'],
          merged: 'd>a1 a1>b1 b1>c2 c2>b3 b3>a4 a4>b4',
          fresh: 'b4>a5',
          waiting: '',
          board: took('A’s 5', 'nothing'),
        }),
        move({
          hint: 'Pop C’s 6, hook it on. The heap is empty: every ring is in the chain.',
          placed: ['d', 'a1', 'b1', 'c2', 'b3', 'a4', 'b4', 'a5', 'c6'],
          heap: [],
          merged: 'd>a1 a1>b1 b1>c2 c2>b3 b3>a4 a4>b4 b4>a5',
          fresh: 'a5>c6',
          waiting: '',
          board: [{ label: 'merged', value: '1 1 2 3 4 4 5 6', tone: 'pink' }],
          say: { text: 'heap empty → return dummy.Next', tone: 'pink' },
        }),
      ]),
    },
    ...stepsPart2,
  ],
};

export default spec;
