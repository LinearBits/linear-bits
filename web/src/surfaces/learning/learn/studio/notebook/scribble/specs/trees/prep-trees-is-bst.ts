import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [5, 4, 6, null, null, 3, 7] → false.
 * (5 on top; 4 left, 6 right; 3 and 7 under 6.) Every parent–child pair looks right,
 * but 3 sits in 5's right side and is smaller than 5.
 * Instrumented catalog solution (window printed as (lo, hi), "nil" = no limit):
 *   visit 5 window (nil, nil)
 *   visit 4 window (nil, 5)
 *     nil in (nil, 4) ok
 *     nil in (4, 5) ok
 *   visit 6 window (5, nil)
 *   visit 3 window (5, 6) → 3 <= lo 5 → false
 *   (&& stops: 7 is never visited)  isBst = false.
 * In-order reading for the answer step: 4 5 3 6 7.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 6 },
    { id: '4', x: 26, y: 40 },
    { id: '6', x: 74, y: 40 },
    { id: '3', x: 60, y: 80 },
    { id: '7', x: 88, y: 80 },
  ],
  edges: [
    { from: '5', to: '4' },
    { from: '5', to: '6' },
    { from: '6', to: '3' },
    { from: '6', to: '7' },
  ],
};

/** Passed boxes green with their window as a tag, the current one orange (red if it fails). */
function walk(
  windows: Record<string, string>,
  now: string | null,
  failed = false,
  skipped: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of skipped) nodes[id] = 'dim';
  for (const id of Object.keys(windows)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = failed ? 'red' : 'orange';
  }
  return { nodes, tones, tags: windows };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-bst',
  title: 'How Is BST works',
  kicker: 'Every number must fit between the limits its whole family line sets',
  steps: [
    {
      id: 'story',
      label: 'The sorting tree',
      title: 'Is this a real search tree?',
      tone: 'teal',
      body: [
        'Five numbered boxes hang on a tree. A **search tree** has one rule: everything down a box’s [[blue|left]] side is smaller than it, and everything down its [[orange|right]] side is bigger.',
        'Not just its two kids: **everything** below on that side. Does this tree follow the rule everywhere?',
      ],
      note: 'Equal numbers break the rule too: smaller and bigger must be strict.',
      scene: {
        kind: 'story',
        headline: 'Tree [5, 4, 6, -, -, 3, 7]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '5 boxes', tone: 'teal', badge: '5' },
          { icon: 'scale', label: 'The rule', sub: 'left < me < right', tone: 'orange' },
          { icon: 'flag', label: 'Valid?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'check', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'An empty tree is a valid search tree.',
      },
    },
    {
      id: 'parent-kid',
      label: 'Check each pair?',
      title: 'Checking parent and kid is a trap',
      tone: 'pink',
      body: [
        'Quick idea: check every parent with its two kids. 4 < 5 and 6 > 5. Then 3 < 6 and 7 > 6. All fine, so “yes”?',
        'Wrong! Box 3 hangs on 5’s **right** side, so it must be bigger than 5. It isn’t. Pairs alone can’t see that.',
      ],
      note: 'Each box needs to know the limits set by all the boxes above it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check the rule',
        cards: [
          {
            title: 'Parent and kids',
            lines: ['4 < 5 ok, 6 > 5 ok', '3 < 6 ok, 7 > 6 ok', 'misses 3 vs 5'],
            value: 'true ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Carry a window',
            lines: ['each box gets (lo, hi)', 'it must fit strictly inside', 'catches 3 vs 5'],
            value: 'false',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'The window remembers every limit from the top down.',
      },
    },
    {
      id: 'ancestors',
      label: 'Every box above counts',
      title: 'Box 3 is on 5’s right side',
      tone: 'purple',
      body: [
        'Shade 5’s whole right side: boxes 6, 3 and 7. Every one of them must be [[purple|bigger than 5]].',
        '6 and 7 are. Box [[red|3]] is not, even though it is a perfectly good left kid of 6.',
      ],
      note: 'So 3 must be bigger than 5 (from the top) and smaller than 6 (from its parent).',
      scene: {
        ...tree,
        headline: 'Everything right of 5 must be > 5',
        frames: [
          {
            hint: '6 > 5 and 7 > 5 are fine. 3 > 5? No: the rule breaks at box 3.',
            nodes: { '5': 'current', '6': 'done', '7': 'done', '3': 'current' },
            tones: { '5': 'blue', '6': 'purple', '7': 'purple', '3': 'red' },
            edges: [
              { from: '5', to: '6', tone: 'purple', style: 'bold' },
              { from: '6', to: '3', tone: 'purple', style: 'bold' },
              { from: '6', to: '7', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'need', value: 'all > 5', tone: 'purple' },
              { label: 'box 3', value: '3 > 5? no', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Narrow the window',
      title: 'Pass a window down the tree',
      tone: 'orange',
      body: [
        'Give every box a window (lo, hi): its number must be strictly inside. The top box has no limits: (-, -).',
        'Going **left**, a box’s own number becomes the new [[blue|hi]]. Going **right**, it becomes the new [[orange|lo]]. The other limit is passed down unchanged.',
      ],
      note: 'Faded box 7 is “what if”: it would get (6, -), but the real walk stops at 3 and never reaches it.',
      scene: {
        ...tree,
        headline: 'Tags = window (lo, hi); “-” = no limit',
        frames: [
          {
            hint: 'Left of 5: (-,5). Right: (5,-). Left of 6: (5,6). Faded 7 would get (6,-), never reached.',
            nodes: { '5': 'done', '4': 'done', '6': 'done', '7': 'dim', '3': 'current' },
            tones: { '5': 'green', '4': 'blue', '6': 'orange', '3': 'red' },
            tags: { '5': '(-,-)', '4': '(-,5)', '6': '(5,-)', '3': '(5,6)', '7': '(6,-)' },
            board: [
              { label: 'go left', value: 'hi = me', tone: 'blue' },
              { label: 'go right', value: 'lo = me', tone: 'orange' },
            ],
            say: { text: '3 must fit in (5, 6): there is no room for it', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk with windows',
      title: 'Check each box against its window',
      tone: 'green',
      body: [
        'Visit a box, check it fits its window, then check its left side, then its right side. An empty spot always fits.',
        'Tags show the window each visited box got. [[green|Green]] boxes fit.',
      ],
      note: 'valid(left) && valid(right): once one side says false, the other side is skipped.',
      scene: {
        ...tree,
        headline: 'Tags = window (lo, hi)',
        frames: [
          {
            hint: 'Box 5 gets (-, -): no limits, so it fits.',
            ...walk({ '5': '(-,-)' }, '5'),
            board: [
              { label: 'window', value: '(-, -)' },
              { label: '5', value: 'fits', tone: 'green' },
            ],
          },
          {
            hint: 'Left to box 4 with (-, 5): 4 < 5, it fits.',
            ...walk({ '5': '(-,-)', '4': '(-,5)' }, '4'),
            edges: [{ from: '5', to: '4', tone: 'blue', style: 'bold' }],
            board: [
              { label: 'window', value: '(-, 5)' },
              { label: '4', value: '4 < 5 fits', tone: 'green' },
            ],
          },
          {
            hint: 'Box 4’s two spots are empty, windows (-, 4) and (4, 5). Empty always fits: true.',
            ...walk({ '5': '(-,-)', '4': '(-,5)' }, null),
            board: [
              { label: 'left of 4', value: 'empty: true' },
              { label: 'right of 4', value: 'empty: true' },
            ],
          },
          {
            hint: 'Right of 5 to box 6 with (5, -): 6 > 5, it fits.',
            ...walk({ '5': '(-,-)', '4': '(-,5)', '6': '(5,-)' }, '6'),
            edges: [{ from: '5', to: '6', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'window', value: '(5, -)' },
              { label: '6', value: '6 > 5 fits', tone: 'green' },
            ],
          },
          {
            hint: 'Left of 6 to box 3 with (5, 6): is 3 bigger than 5? No! 3 ≤ lo: false.',
            ...walk({ '5': '(-,-)', '4': '(-,5)', '6': '(5,-)', '3': '(5,6)' }, '3', true),
            edges: [{ from: '6', to: '3', tone: 'red', style: 'bold' }],
            board: [
              { label: 'window', value: '(5, 6)' },
              { label: '3', value: '3 ≤ 5 → false', tone: 'red' },
            ],
          },
          {
            hint: 'false flows up through 6 and 5. Box 7 is never checked.',
            ...walk({ '5': '(-,-)', '4': '(-,5)', '6': '(5,-)', '3': '(5,6)' }, '3', true, ['7']),
            edges: [
              { from: '6', to: '3', tone: 'red', style: 'bold' },
              { from: '5', to: '6', tone: 'red', style: 'bold' },
            ],
            board: [{ label: 'isBst', value: 'false', tone: 'red' }],
            say: { text: 'one box out of its window is enough', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Not a search tree',
      tone: 'pink',
      body: [
        'The walk returned [[red|false]]: box 3 is below 5 on the right but smaller than 5.',
        'Another way to see it: read a real search tree left to right and the numbers come out **sorted**. This one reads 4, 5, 3, 6, 7. The 3 is out of place.',
      ],
      note: 'isBst([5, 4, 6, null, null, 3, 7]) → false.',
      scene: {
        kind: 'array',
        headline: 'The boxes read left to right (in-order)',
        rows: [{ label: 'in-order', values: [4, 5, 3, 6, 7] }],
        showIndex: false,
        frames: [
          {
            hint: '5 then 3 goes down: not sorted, the same box the window caught.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'red', label: '5 > 3' }],
            board: [{ label: 'isBst', value: 'false', tone: 'red' }],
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
        'valid carries the window as two nodes, lo and hi (nil = no limit). Going left passes node as the new hi, going right passes it as the new lo.',
      ],
      note: 'Strict checks (<= and >=) make equal numbers fail, like the rule says.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isBst(root *TreeNode) bool {\n\tvar valid func(node *TreeNode, lo, hi *TreeNode) bool\n\tvalid = func(node *TreeNode, lo, hi *TreeNode) bool {\n\t\tif node == nil {\n\t\t\treturn true\n\t\t}\n\t\tif lo != nil && node.Val <= lo.Val {\n\t\t\treturn false\n\t\t}\n\t\tif hi != nil && node.Val >= hi.Val {\n\t\t\treturn false\n\t\t}\n\t\treturn valid(node.Left, lo, node) && valid(node.Right, node, hi)\n\t}\n\treturn valid(root, nil, nil)\n}\n',
        notes: [
          {
            match: 'var valid func(node *TreeNode, lo, hi *TreeNode) bool',
            note: 'name the checker first',
            tone: 'orange',
            role: 'setup',
            why: 'Go needs the name declared before the checker can call itself.',
          },
          {
            match: 'valid = func(node *TreeNode, lo, hi *TreeNode) bool {',
            note: 'does this side fit (lo, hi)?',
            tone: 'orange',
            role: 'recurse',
            why: "The window carries every limit from above, which a parent–kid check can't see.",
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot?',
            tone: 'yellow',
            role: 'guard',
            why: 'Below the leaves there is nothing that could break the rule.',
          },
          {
            match: 'return true',
            note: 'empty spot always fits',
            tone: 'yellow',
            role: 'result',
            why: 'An empty side is a fine search tree.',
          },
          {
            match: 'if lo != nil && node.Val <= lo.Val {',
            note: 'too small for lo: 3 ≤ 5',
            tone: 'red',
            role: 'compare',
            why: "Box 3 sits on 5's right side, so it must be bigger than 5; it is not.",
          },
          {
            match: 'return false',
            note: 'breaks the rule',
            tone: 'red',
            role: 'result',
            why: 'One bad box makes the whole tree not a search tree.',
          },
          {
            match: 'if hi != nil && node.Val >= hi.Val {',
            note: 'too big for hi',
            tone: 'red',
            role: 'compare',
            why: 'On a left side every box must be smaller than the box above it.',
          },
          {
            match: 'return false',
            note: 'breaks the rule',
            tone: 'red',
            role: 'result',
            why: 'No need to look further once a box is outside its window.',
          },
          {
            match: 'return valid(node.Left, lo, node) && valid(node.Right, node, hi)',
            note: 'left: hi = me; right: lo = me',
            tone: 'orange',
            role: 'recurse',
            why: 'Going left, I become the upper limit; going right, the lower; && stops early, so 7 is never visited.',
          },
          {
            match: 'return valid(root, nil, nil)',
            note: 'the top gets (-, -)',
            tone: 'green',
            role: 'result',
            why: 'The top box has no limits; the answer for this tree comes back false.',
          },
        ],
        cost: {
          time: 'every box checked at most once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
