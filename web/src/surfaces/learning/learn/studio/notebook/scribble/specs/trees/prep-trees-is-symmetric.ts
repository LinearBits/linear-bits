import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 2, 3, 4, 4, 3] → true.
 * (Node ids: 2L/2R are the left/right 2; 3L, 4L hang under 2L; 4R, 3R hang under 2R.)
 * Instrumented catalog solution, mirror(root, root):
 *   mirror(1, 1) equal
 *     mirror(2L, 2R) equal
 *       mirror(3L, 3R) equal → mirror(nil, nil) true ×2 → true
 *       mirror(4L, 4R) equal → mirror(nil, nil) true ×2 → true
 *     → true
 *     mirror(2R, 2L) equal
 *       mirror(4R, 4L) equal → true
 *       mirror(3R, 3L) equal → true
 *     → true
 *   → true   (15 calls in all: the same pairs are checked twice, once from each side)
 * Trap tree [1, 2, 2, null, 3, null, 3] → false:
 *   mirror(1, 1) equal → mirror(2L, 2R) equal → mirror(nil, 3R) → false → false (3 calls).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2L', x: 26, y: 42 },
    { id: '2R', x: 74, y: 42 },
    { id: '3L', x: 12, y: 84 },
    { id: '4L', x: 38, y: 84 },
    { id: '4R', x: 62, y: 84 },
    { id: '3R', x: 88, y: 84 },
  ],
  edges: [
    { from: '1', to: '2L' },
    { from: '1', to: '2R' },
    { from: '2L', to: '3L' },
    { from: '2L', to: '4L' },
    { from: '2R', to: '4R' },
    { from: '2R', to: '3R' },
  ],
};

const trap: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2L', x: 26, y: 42 },
    { id: '2R', x: 74, y: 42 },
    { id: '3L', x: 38, y: 84 },
    { id: '3R', x: 88, y: 84 },
  ],
  edges: [
    { from: '1', to: '2L' },
    { from: '1', to: '2R' },
    { from: '2L', to: '3L' },
    { from: '2R', to: '3R' },
  ],
};

type Pair = [string, string];

/** Pairs already matched green, the pair being compared orange with a/b tags. */
function compare(
  matched: string[],
  a: string | null,
  b: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of matched) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (a && b) {
    nodes[a] = 'current';
    nodes[b] = 'current';
    tones[a] = 'orange';
    tones[b] = 'orange';
    if (a === b) tags[a] = 'a = b';
    else {
      tags[a] = 'a';
      tags[b] = 'b';
    }
  }
  return { nodes, tones, tags };
}

const pairEdges = (pairs: Pair[], tone: 'orange' | 'green') =>
  pairs.map(([from, to]) => ({ from, to, tone, style: 'bold' as const }));

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-symmetric',
  title: 'How Is Symmetric works',
  kicker: 'Fold a paper tree down the middle: does every number land on its twin?',
  steps: [
    {
      id: 'story',
      label: 'Fold the tree',
      title: 'Is the tree its own mirror?',
      tone: 'teal',
      body: [
        'Draw a number tree on paper, then fold the page down the middle, right on top of the root.',
        'If every number lands exactly on the **same** number on the other side, and no number lands on empty paper, the tree is [[teal|symmetric]].',
      ],
      note: 'An empty tree has nothing to fold, so it counts as symmetric.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 2, 3, 4, 4, 3]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '7 nodes', tone: 'teal', badge: '7' },
          { icon: 'book', label: 'Fold the page', sub: 'down the middle', tone: 'orange' },
          { icon: 'magnifier', label: 'Twins match?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fold', tone: 'faint' },
          { from: 1, to: 2, label: 'check', tone: 'faint', dashed: true },
        ],
        footer: 'Left half and right half must be mirror pictures.',
      },
    },
    {
      id: 'copy-or-mirror',
      label: 'Copy or mirror?',
      title: 'Same order, or mirrored order?',
      tone: 'pink',
      body: [
        'Read the left half 2, 3, 4 and the right half 2, 4, 3. They are **not** the same list, yet the tree is symmetric.',
        'A fold flips left and right. So the far-left node must match the [[orange|far-right]] one, and the two middle ones must match each other.',
      ],
      note: 'Comparing the halves as copies says false here: wrong.',
      scene: {
        kind: 'cards',
        headline: 'Left half 2, 3, 4 · right half 2, 4, 3',
        cards: [
          {
            title: 'Compare copies',
            lines: ['left kid with left kid', '3 meets 4: not equal', 'says false: wrong'],
            value: 'false',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Compare mirrors',
            lines: ['outside with outside', 'inside with inside', 'every twin matches'],
            value: 'true',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Folding pairs the outer nodes, then the inner nodes.',
      },
    },
    {
      id: 'twins',
      label: 'Twin pairs',
      title: 'Every node has a twin across the fold',
      tone: 'orange',
      body: [
        'Take a pair of twins a and b. Their outer kids must be twins: **a.Left with b.Right**. Their inner kids must be twins: **a.Right with b.Left**.',
        'Two empty spots are twins too. One empty and one full, or two different numbers, means the fold fails.',
      ],
      note: 'Same colour = twins that must match.',
      scene: {
        ...tree,
        headline: 'Twins share a colour',
        frames: [
          {
            hint: 'The 2s are twins. Their outer kids 3L, 3R are twins; their inner kids 4L, 4R too.',
            nodes: {
              '2L': 'done',
              '2R': 'done',
              '3L': 'done',
              '3R': 'done',
              '4L': 'done',
              '4R': 'done',
            },
            tones: {
              '1': 'purple',
              '2L': 'blue',
              '2R': 'blue',
              '3L': 'orange',
              '3R': 'orange',
              '4L': 'green',
              '4R': 'green',
            },
            tags: { '1': 'fold', '3L': 'outer', '3R': 'outer', '4L': 'inner', '4R': 'inner' },
            say: { text: 'mirror(a, b) = a.Left~b.Right and a.Right~b.Left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Check the twins',
      title: 'Walk the twins down together',
      tone: 'green',
      body: [
        'The code calls mirror(root, root): the root is its own twin. Each call compares one pair, then asks about the outer pair and the inner pair below it.',
        'Green = a pair whose numbers already matched. Orange = the pair being compared now.',
      ],
      note: 'mirror(root, root) checks every pair twice, once from each side. Still only 15 tiny calls.',
      scene: {
        ...tree,
        headline: 'Tags a and b = the pair being compared',
        frames: [
          {
            hint: 'Start: compare the root with itself. 1 equals 1, so look at the pairs below.',
            ...compare([], '1', '1'),
            board: [
              { label: 'call', value: 'mirror(1, 1)' },
              { label: 'values', value: '1 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'Outer pair of the root: a.Left = 2L, b.Right = 2R. Both are 2: keep going.',
            ...compare(['1'], '2L', '2R'),
            edges: pairEdges(
              [
                ['1', '2L'],
                ['1', '2R'],
              ],
              'orange',
            ),
            board: [
              { label: 'call', value: 'mirror(2L, 2R)' },
              { label: 'values', value: '2 = 2', tone: 'green' },
            ],
          },
          {
            hint: 'Outer pair of the 2s: 3L and 3R. Both 3, and both have no kids: nil = nil, true.',
            ...compare(['1', '2L', '2R'], '3L', '3R'),
            edges: pairEdges(
              [
                ['2L', '3L'],
                ['2R', '3R'],
              ],
              'orange',
            ),
            board: [
              { label: 'call', value: 'mirror(3L, 3R)' },
              { label: 'values', value: '3 = 3', tone: 'green' },
              { label: 'kids', value: 'nil, nil → true' },
            ],
          },
          {
            hint: 'Inner pair of the 2s: 4L and 4R. Both 4, no kids: true. So 2L, 2R match.',
            ...compare(['1', '2L', '2R', '3L', '3R'], '4L', '4R'),
            edges: pairEdges(
              [
                ['2L', '4L'],
                ['2R', '4R'],
              ],
              'orange',
            ),
            board: [
              { label: 'call', value: 'mirror(4L, 4R)' },
              { label: 'values', value: '4 = 4', tone: 'green' },
              { label: 'kids', value: 'nil, nil → true' },
            ],
          },
          {
            hint: 'Root’s inner pair: mirror(2R, 2L). Same twins seen from the other side: all true.',
            ...compare(['1', '3L', '3R', '4L', '4R'], '2R', '2L'),
            edges: pairEdges(
              [
                ['1', '2L'],
                ['1', '2R'],
              ],
              'orange',
            ),
            board: [
              { label: 'call', value: 'mirror(2R, 2L)' },
              { label: 'checks', value: '(4R,4L) (3R,3L)' },
              { label: 'result', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Both halves of mirror(1, 1) said true, so the whole tree folds perfectly.',
            ...compare(['1', '2L', '2R', '3L', '3R', '4L', '4R'], null, null),
            edges: pairEdges(
              [
                ['1', '2L'],
                ['1', '2R'],
                ['2L', '3L'],
                ['2L', '4L'],
                ['2R', '4R'],
                ['2R', '3R'],
              ],
              'green',
            ),
            board: [
              { label: 'calls', value: '15' },
              { label: 'result', value: 'true', tone: 'green' },
            ],
            say: { text: 'every twin matched', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'A tree that fails',
      title: 'Same numbers, wrong shape',
      tone: 'red',
      body: [
        'Now try [1, 2, 2, -, 3, -, 3]. Each floor reads 2, 2 and 3, 3, so it **looks** fine floor by floor.',
        'But 2L’s 3 hangs on its right, and 2R’s 3 hangs on its right too. Fold the page and 2L’s outer spot is [[red|empty]] while 2R’s outer spot has a 3.',
      ],
      note: 'False stops the && at once: the other half is never checked. Only 3 calls.',
      scene: {
        ...trap,
        headline: 'Tree [1, 2, 2, -, 3, -, 3]',
        frames: [
          {
            hint: 'Root: 1 = 1. Then its outer pair, 2L and 2R: both 2, keep going.',
            nodes: { '1': 'done', '2L': 'current', '2R': 'current' },
            tones: { '1': 'green', '2L': 'orange', '2R': 'orange' },
            tags: { '2L': 'a', '2R': 'b' },
            board: [
              { label: 'call', value: 'mirror(2L, 2R)' },
              { label: 'values', value: '2 = 2', tone: 'green' },
            ],
          },
          {
            hint: 'Outer pair of the 2s: a.Left is empty, b.Right is 3. One empty, one full: false!',
            nodes: { '1': 'done', '2L': 'visited', '2R': 'visited', '3R': 'current', '3L': 'dim' },
            tones: { '1': 'green', '3R': 'red' },
            tags: { '2L': 'a', '2R': 'b', '3R': 'b.R' },
            edges: [{ from: '2R', to: '3R', tone: 'red', style: 'bold' }],
            board: [
              { label: 'call', value: 'mirror(nil, 3R)' },
              { label: 'result', value: 'false', tone: 'red' },
              { label: 'calls', value: '3' },
            ],
            say: { text: 'a.Left is nil, b.Right is not → not a mirror', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Twins all match: true',
      tone: 'pink',
      body: [
        '[1, 2, 2, 3, 4, 4, 3] folds perfectly: every outer pair and every inner pair matched, so the answer is [[green|true]].',
        'The trap tree [1, 2, 2, -, 3, -, 3] gives [[red|false]]: one twin was missing.',
      ],
      note: 'isSymmetric([1, 2, 2, 3, 4, 4, 3]) → true.',
      scene: {
        ...tree,
        headline: 'Every twin pair matched',
        frames: [
          {
            hint: 'Twins share a colour, and every pair holds the same number.',
            nodes: {
              '1': 'done',
              '2L': 'done',
              '2R': 'done',
              '3L': 'done',
              '3R': 'done',
              '4L': 'done',
              '4R': 'done',
            },
            tones: {
              '1': 'purple',
              '2L': 'blue',
              '2R': 'blue',
              '3L': 'orange',
              '3R': 'orange',
              '4L': 'green',
              '4R': 'green',
            },
            board: [
              { label: 'answer', value: 'true', tone: 'green' },
              { label: 'trap tree', value: 'false', tone: 'red' },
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
        'One small helper compares a pair of twins. Two empty spots match; one empty spot or two different numbers fail; otherwise check the outer pair and the inner pair.',
      ],
      note: 'Calling mirror(root.Left, root.Right) would skip the repeat half; mirror(root, root) is shorter to write.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isSymmetric(root *TreeNode) bool {\n\tvar mirror func(a, b *TreeNode) bool\n\tmirror = func(a, b *TreeNode) bool {\n\t\tif a == nil && b == nil {\n\t\t\treturn true\n\t\t}\n\t\tif a == nil || b == nil || a.Val != b.Val {\n\t\t\treturn false\n\t\t}\n\t\treturn mirror(a.Left, b.Right) && mirror(a.Right, b.Left)\n\t}\n\treturn mirror(root, root)\n}\n',
        notes: [
          {
            match: 'var mirror func(a, b *TreeNode) bool',
            note: 'name the checker first',
            tone: 'orange',
            role: 'setup',
            why: 'Go needs the name declared before the checker can call itself.',
          },
          {
            match: 'mirror = func(a, b *TreeNode) bool {',
            note: 'compare one pair of twins',
            tone: 'orange',
            role: 'recurse',
            why: 'Folding compares two nodes at once, so the helper takes a pair, not one node.',
          },
          {
            match: 'if a == nil && b == nil {',
            note: 'two empty spots: they match',
            tone: 'green',
            role: 'guard',
            why: 'Empty paper on both sides of the fold is fine.',
          },
          {
            match: 'return true',
            note: 'this pair folds fine',
            tone: 'green',
            role: 'result',
            why: 'The leaves 3 and 4 end here: their empty kids match.',
          },
          {
            match: 'if a == nil || b == nil || a.Val != b.Val {',
            note: 'one missing, or different numbers: fail',
            tone: 'red',
            role: 'compare',
            why: "A number landing on empty paper, or on a different number, breaks the fold, like the trap tree's 3.",
          },
          {
            match: 'return false',
            note: 'the fold fails',
            tone: 'red',
            role: 'result',
            why: 'One bad pair makes the whole tree not symmetric.',
          },
          {
            match: 'return mirror(a.Left, b.Right) && mirror(a.Right, b.Left)',
            note: 'outer pair, then inner pair',
            tone: 'blue',
            role: 'recurse',
            why: "A fold swaps sides, so a's left must match b's right, and a's right b's left.",
          },
          {
            match: 'return mirror(root, root)',
            note: 'the root is its own twin',
            tone: 'purple',
            role: 'result',
            why: 'Pairing the root with itself starts the fold on the middle line; here it gives true.',
          },
        ],
        cost: {
          time: 'each pair compared a fixed number of times → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
