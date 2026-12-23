import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-linked-lists-merge-k-sorted-lists/stepsPart2';
import {
  VALUES,
  chains,
  marks,
  move,
  took,
} from './_parts/prep-linked-lists-merge-k-sorted-lists/stepsShared';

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

const START = 'a1>a4 a4>a5 b1>b3 b3>b4 c2>c6';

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
    ...stepsPart2,
  ],
};

export default spec;
