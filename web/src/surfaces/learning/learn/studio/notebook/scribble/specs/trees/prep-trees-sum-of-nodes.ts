import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 6] → 21. An empty tree gives 0.
 * (1 on top; 2 and 3 under it; 4 and 5 under 2; 3 has only a right child, 6.)
 * Instrumented catalog solution, in the order the calls finish (left call before right):
 *   4: 4 + 0 + 0 = 4
 *   5: 5 + 0 + 0 = 5
 *   2: 2 + 4 + 5 = 11
 *   6: 6 + 0 + 0 = 6
 *   3: 3 + 0 + 6 = 9     (its left spot is empty → 0)
 *   1: 1 + 11 + 9 = 21
 * Node "nil" is 3's empty left spot, drawn dim.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 40 },
    { id: '3', x: 72, y: 40 },
    { id: '4', x: 14, y: 76 },
    { id: '5', x: 40, y: 76 },
    { id: 'nil', x: 60, y: 76 },
    { id: '6', x: 86, y: 76 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: 'nil' },
    { from: '3', to: '6' },
  ],
};

const EMPTY = { nil: '—' };

/** Finished baskets green with the total they reported; `now` is the basket adding up. */
function done(
  totals: Record<string, string>,
  now: string,
  hint: string,
  sum: string,
  extra: Pick<GraphFrame, 'say' | 'edges'> = {},
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = { nil: 'dim' };
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of Object.keys(totals)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  nodes[now] = 'current';
  tones[now] = 'orange';
  return {
    hint,
    nodes,
    tones,
    labels: EMPTY,
    tags: totals,
    board: [
      { label: 'basket', value: now },
      { label: 'total', value: sum, tone: 'orange' },
    ],
    ...extra,
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-sum-of-nodes',
  title: 'How Sum of Nodes works',
  kicker: 'Every basket on the tree asks its two helpers, then adds its own apples',
  steps: [
    {
      id: 'story',
      label: 'Apple baskets',
      title: 'How many apples on the tree?',
      tone: 'teal',
      body: [
        'Six baskets hang on a tree, each with a number of [[green|apples]] written on it. Every basket hangs from one above, and holds up at most two below.',
        'How many apples are there **in total**? If there is no tree at all, the answer is 0.',
      ],
      note: 'The numbers are the node values. Here they add up to 21, but the walk must find that out.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 6]',
        props: [
          { icon: 'tree', label: 'Basket tree', sub: '6 baskets', tone: 'teal', badge: '6' },
          { icon: 'box', label: 'Each basket', sub: 'a few apples', tone: 'green' },
          { icon: 'trophy', label: 'Total', sub: 'all apples', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, label: 'add up', tone: 'faint' },
        ],
        footer: 'No tree → 0 apples.',
      },
    },
    {
      id: 'two-ways',
      label: 'Who counts?',
      title: 'One counter, or many helpers?',
      tone: 'pink',
      body: [
        'You could climb around with one counter, but then you must remember which branches you still have to visit.',
        'Easier: let every basket be a [[orange|helper]]. Each one asks its two children “how many below you?”, then adds its own apples.',
      ],
      note: 'Each helper only ever thinks about itself and two answers. That is recursion.',
      scene: {
        kind: 'cards',
        headline: 'Both look at every basket once',
        cards: [
          {
            title: 'One climber',
            lines: ['one running counter', 'a to-do list of branches', 'easy to lose your place'],
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Many helpers',
            lines: ['each basket asks two', 'and adds its own apples', 'the top gives the total'],
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Total = my apples + left total + right total.',
      },
    },
    {
      id: 'idea',
      label: 'The helper rule',
      title: 'Me + left total + right total',
      tone: 'orange',
      body: [
        'Look at basket [[orange|2]]. Its left child says “4 below me”, its right child says “5”. So basket 2 reports **2 + 4 + 5 = 11** up to its parent.',
        'Basket 3 has an empty left spot. An empty spot always answers [[blue|0]].',
      ],
      note: 'Every basket does the same three-number sum, from the bottom up.',
      scene: {
        ...tree,
        headline: 'Tags = total reported upward',
        frames: [
          {
            hint: 'Basket 2 hears 4 and 5, adds its own 2: total 11.',
            nodes: { '2': 'current', '4': 'done', '5': 'done', nil: 'dim' },
            tones: { '2': 'orange', '4': 'green', '5': 'green' },
            labels: EMPTY,
            tags: { '4': '4', '5': '5', '2': '11' },
            edges: [
              { from: '2', to: '4', tone: 'green', style: 'bold' },
              { from: '2', to: '5', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'basket 2', value: '2 + 4 + 5 = 11', tone: 'orange' }],
          },
          {
            hint: 'Basket 3: the empty spot says 0, basket 6 says 6. Total 3 + 0 + 6 = 9.',
            nodes: { '3': 'current', '6': 'done', nil: 'dim' },
            tones: { '3': 'orange', '6': 'green', nil: 'blue' },
            labels: EMPTY,
            tags: { nil: '0', '6': '6', '3': '9' },
            edges: [
              { from: '3', to: 'nil', tone: 'blue', style: 'dashed' },
              { from: '3', to: '6', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'basket 3', value: '3 + 0 + 6 = 9', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'stop',
      label: 'Where it stops',
      title: 'The bottom answers right away',
      tone: 'blue',
      body: [
        'The asking has to stop somewhere. An [[blue|empty spot]] does not ask anybody: it just says 0.',
        'So a bottom basket like 4 hears 0 and 0, and reports 4 + 0 + 0 = 4. A whole empty tree is one empty spot: 0.',
      ],
      note: 'In the code this is the first line: if root == nil, return 0.',
      scene: {
        kind: 'cards',
        headline: 'The two smallest cases',
        cards: [
          {
            title: 'Empty spot',
            lines: ['no basket here', 'asks nobody', 'answers 0'],
            value: '0',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Bottom basket 4',
            lines: ['two empty spots below', 'hears 0 and 0', 'adds its own 4'],
            value: '4 + 0 + 0',
            tone: 'green',
            icon: 'coin',
          },
        ],
        footer: 'Every bigger tree is built out of these.',
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up sums',
      title: 'Answers bubble up to the top',
      tone: 'green',
      body: [
        'The top basket asks its left child first, and that child asks its own children, all the way down. Answers come back **from the bottom up**.',
        'Green tags are totals already reported. The orange basket is adding up right now.',
      ],
      note: 'Left is always asked before right, so the whole left side finishes first.',
      scene: {
        ...tree,
        headline: 'Tags = total reported upward',
        frames: [
          {
            hint: 'Basket 1 asks 2, and 2 asks 4. Nobody has answered yet.',
            nodes: { '1': 'visited', '2': 'visited', '4': 'frontier', nil: 'dim' },
            labels: EMPTY,
            edges: [
              { from: '1', to: '2', tone: 'orange', style: 'dashed' },
              { from: '2', to: '4', tone: 'orange', style: 'dashed' },
            ],
          },
          done({ '4': '4' }, '4', 'Basket 4 has two empty spots: 4 + 0 + 0 = 4.', '4 + 0 + 0 = 4'),
          done({ '4': '4', '5': '5' }, '5', 'Basket 5, the same: 5 + 0 + 0 = 5.', '5 + 0 + 0 = 5'),
          done(
            { '4': '4', '5': '5', '2': '11' },
            '2',
            'Basket 2 hears 4 and 5: 2 + 4 + 5 = 11.',
            '2 + 4 + 5 = 11',
          ),
          done(
            { '4': '4', '5': '5', '2': '11', '6': '6' },
            '6',
            'Now the right side. Basket 6: 6 + 0 + 0 = 6.',
            '6 + 0 + 0 = 6',
          ),
          done(
            { '4': '4', '5': '5', '2': '11', '6': '6', '3': '9' },
            '3',
            'Basket 3 hears 0 (empty) and 6: 3 + 0 + 6 = 9.',
            '3 + 0 + 6 = 9',
          ),
          done(
            { '4': '4', '5': '5', '2': '11', '6': '6', '3': '9', '1': '21' },
            '1',
            'The top basket hears 11 and 9: 1 + 11 + 9 = 21.',
            '1 + 11 + 9 = 21',
            { say: { text: 'the top basket holds the answer', tone: 'green' } },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '21 apples in all',
      tone: 'pink',
      body: [
        'The top basket’s report is the answer: **21**. Check it: 1 + 2 + 3 + 4 + 5 + 6 = 21.',
      ],
      note: 'sumOfNodes(nil) is 0, so an empty tree needs no special case beyond the first line.',
      scene: {
        ...tree,
        headline: 'Every basket counted once',
        frames: [
          {
            hint: 'Left side 11, right side 9, top basket 1: 21.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
              nil: 'dim',
            },
            tones: { '1': 'pink', '2': 'green', '3': 'green' },
            labels: EMPTY,
            tags: { '2': '11', '3': '9', '1': '21' },
            board: [
              { label: 'baskets', value: '6' },
              { label: 'total', value: '21', tone: 'pink' },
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
        'Two lines of work: an empty spot answers 0; anything else answers its own value plus the totals of its left and right children.',
      ],
      note: 'Go adds left to right, so the left call runs before the right one, just like the walk.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc sumOfNodes(root *TreeNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\treturn root.Val + sumOfNodes(root.Left) + sumOfNodes(root.Right)\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'an empty spot…',
            tone: 'blue',
            role: 'guard',
            why: 'The asking has to stop somewhere; empty spots answer without asking anyone.',
          },
          {
            match: 'return 0',
            note: '…answers 0',
            tone: 'blue',
            role: 'result',
            why: 'No basket, no apples; this also makes a whole empty tree give 0.',
          },
          {
            match: 'return root.Val + sumOfNodes(root.Left) + sumOfNodes(root.Right)',
            note: 'me + left total + right total',
            tone: 'orange',
            role: 'recurse',
            why: "Each basket adds its own apples to its children's reports: 2 + 4 + 5 = 11.",
          },
        ],
        cost: {
          time: 'every basket asked once → O(n)',
          space: 'the chain of waiting askers → O(h)',
        },
      },
    },
  ],
};

export default spec;
