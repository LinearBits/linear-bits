import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: root [3, 4, 4, 1, 2, 1, 2, null, null, 0], sub [4, 1, 2] → true.
 * (3 on top; two 4s below it. The left 4 has kids 1 and 2, and that 2 has a left kid 0.
 *  The right 4 has kids 1 and 2 with nothing below. Node ids 4a/4b, 1a/1b, 2a/2b tell the
 *  twins apart; s4/s1/s2 are the sticker (sub). Labels show the real numbers.)
 * Instrumented catalog solution (pre-order: try here, then left, then right):
 *   isSub(3):  same(3, s4) → 3 ≠ 4, false
 *   isSub(4a): same(4a, s4) 4 = 4; same(1a, s1) 1 = 1 (kids empty, match);
 *              same(2a, s2) 2 = 2; same(0, nil) → false   ⇒ false
 *   isSub(1a): same(1a, s4) 1 ≠ 4; isSub(nil) false, isSub(nil) false
 *   isSub(2a): same(2a, s4) 2 ≠ 4
 *   isSub(0):  same(0, s4) 0 ≠ 4; its nils false; 2a's right nil false
 *   isSub(4b): same(4b, s4) 4 = 4; 1b = s1; 2b = s2; all kids empty ⇒ true → isSubtree = true
 */

const LABELS = {
  '4a': '4',
  '4b': '4',
  '1a': '1',
  '2a': '2',
  '1b': '1',
  '2b': '2',
  s4: '4',
  s1: '1',
  s2: '2',
};

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 34, y: 4 },
    { id: '4a', x: 16, y: 32 },
    { id: '4b', x: 52, y: 32 },
    { id: '1a', x: 6, y: 60 },
    { id: '2a', x: 26, y: 60 },
    { id: '1b', x: 44, y: 60 },
    { id: '2b', x: 62, y: 60 },
    { id: '0', x: 20, y: 88 },
    { id: 's4', x: 87, y: 32 },
    { id: 's1', x: 78, y: 60 },
    { id: 's2', x: 96, y: 60 },
  ],
  edges: [
    { from: '3', to: '4a' },
    { from: '3', to: '4b' },
    { from: '4a', to: '1a' },
    { from: '4a', to: '2a' },
    { from: '2a', to: '0' },
    { from: '4b', to: '1b' },
    { from: '4b', to: '2b' },
    { from: 's4', to: 's1' },
    { from: 's4', to: 's2' },
  ],
};

const STICKER = ['s4', 's1', 's2'];

/**
 * tried: start nodes already ruled out (grey); now: where the sticker is laid (orange);
 * ok / bad: pieces that matched (green) or broke the match (red) in this comparison.
 */
function lay(
  tried: string[],
  now: string | null,
  ok: string[] = [],
  bad: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'labels'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of STICKER) tones[id] = 'purple';
  for (const id of tried) nodes[id] = 'visited';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  for (const id of ok) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of bad) {
    nodes[id] = 'current';
    tones[id] = 'red';
  }
  return { nodes, tones, labels: LABELS };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-subtree',
  title: 'How Is Subtree works',
  kicker: 'A sticker of a tiny tree: does some branch of the big tree look exactly like it?',
  steps: [
    {
      id: 'story',
      label: 'The sticker',
      title: 'Find the branch that matches',
      tone: 'teal',
      body: [
        'You have a big number tree and a small [[purple|sticker]] tree: a 4 with kids 1 and 2.',
        'Is there a node in the big tree where the sticker fits **exactly**: that node and everything below it, same numbers, same shape, nothing extra?',
      ],
      note: 'An empty sticker fits every tree.',
      scene: {
        kind: 'story',
        headline: 'root [3, 4, 4, 1, 2, 1, 2, -, -, 0]',
        props: [
          { icon: 'tree', label: 'Big tree', sub: '8 nodes', tone: 'teal', badge: '8' },
          { icon: 'puzzle', label: 'Sticker', sub: 'sub [4, 1, 2]', tone: 'purple', badge: '3' },
          { icon: 'magnifier', label: 'Exact fit?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'lay on', tone: 'faint' },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The fit must include everything below the node.',
      },
    },
    {
      id: 'near-miss',
      label: 'Numbers are not enough',
      title: 'Two 4s with kids 1 and 2',
      tone: 'pink',
      body: [
        'The big tree has **two** nodes 4 with kids 1 and 2. Spotting the numbers is not enough.',
        'The left 4’s kid 2 has an extra kid [[red|0]] hanging below it. The sticker has nothing there, so the left 4 does not fit. The right 4 does.',
      ],
      note: 'A fit means the same shape all the way down, empty spots included.',
      scene: {
        kind: 'cards',
        headline: 'What counts as a match',
        cards: [
          {
            title: 'Same numbers',
            lines: ['4, 1, 2 appear twice', 'left 4 has an extra 0', 'not a real match'],
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Same branch',
            lines: ['same numbers', 'same shape, all the way down', 'right 4 fits'],
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'So at each node ask: is the branch from here the same tree?',
      },
    },
    {
      id: 'same-tree',
      label: 'Same tree?',
      title: 'Comparing two trees, spot by spot',
      tone: 'orange',
      body: [
        'Lay the sticker on a node and compare matching spots, top first. Both spots empty: fine. Only one empty, or the numbers differ: [[red|no match]].',
        'Same number? Then compare left with left and right with right. Both must match.',
      ],
      note: 'This is sameTree. It stops at the first spot that differs.',
      scene: {
        kind: 'cards',
        headline: 'sameTree(a, b) at one pair of spots',
        cards: [
          {
            title: 'Both empty',
            lines: ['nothing to differ', 'this spot matches'],
            value: 'yes',
            tone: 'green',
            icon: 'box',
          },
          {
            title: 'One empty',
            lines: ['one has a node', 'the other doesn’t'],
            value: 'no',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Numbers',
            lines: ['differ: no', 'equal: check kids'],
            value: 'kids?',
            tone: 'orange',
            icon: 'scale',
          },
        ],
        footer: 'Equal numbers pass the question down to both pairs of kids.',
      },
    },
    {
      id: 'idea',
      label: 'Try every node',
      title: 'Lay the sticker on each node',
      tone: 'purple',
      body: [
        'isSubtree tries the sticker at the current node. No fit? Try the whole left side, then the whole right side.',
        'Tags show the order the nodes get tried. The [[purple|sticker]] sits on the right.',
      ],
      note: 'The search stops at the first fit, so nodes 1 and 2 under the right 4 are never tried as starts.',
      scene: {
        ...tree,
        headline: 'Tags = order the sticker is tried',
        frames: [
          {
            hint: 'Top first, then all of the left side, then the right side: 3, 4, 1, 2, 0, then 4.',
            nodes: {
              '3': 'frontier',
              '4a': 'frontier',
              '1a': 'frontier',
              '2a': 'frontier',
              '0': 'frontier',
              '4b': 'frontier',
            },
            tones: { s4: 'purple', s1: 'purple', s2: 'purple' },
            labels: LABELS,
            tags: { '3': '1st', '4a': '2nd', '1a': '3rd', '2a': '4th', '0': '5th', '4b': '6th' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Search walk',
      title: 'Try, compare, move on',
      tone: 'green',
      body: [
        'At each start node, sameTree compares it with the sticker. Orange is the start node, [[green|green]] pieces matched, [[red|red]] broke the match.',
        'Grey nodes were tried and failed.',
      ],
      note: 'Below 1 and 0 the spots are empty: an empty branch only fits an empty sticker, so those tries say false at once.',
      scene: {
        ...tree,
        headline: 'Sticker (purple) vs the big tree',
        frames: [
          {
            hint: 'Start at the top. The sticker is the purple tree on the right.',
            ...lay([], null),
            board: [{ label: 'try at', value: '-' }],
          },
          {
            hint: 'Try at 3: 3 vs the sticker’s 4. Different numbers: no match.',
            ...lay([], null, [], ['3', 's4']),
            board: [
              { label: 'try at', value: '3' },
              { label: 'compare', value: '3 vs 4: no', tone: 'red' },
            ],
          },
          {
            hint: 'Try at the left 4: 4 = 4. Its kid 1 = 1, and both 1s have empty kids. So far so good.',
            ...lay(['3'], null, ['4a', '1a', 's4', 's1']),
            edges: [
              { from: '4a', to: '1a', tone: 'green', style: 'bold' },
              { from: 's4', to: 's1', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'try at', value: 'left 4' },
              { label: 'compare', value: '4 = 4, 1 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'Kid 2 = 2, but this 2 has a kid 0 and the sticker’s 2 has none. No match.',
            ...lay(['3'], null, ['4a', '1a', '2a', 's4', 's1', 's2'], ['0']),
            edges: [
              { from: '4a', to: '2a', tone: 'green', style: 'bold' },
              { from: '2a', to: '0', tone: 'red', style: 'bold' },
              { from: 's4', to: 's2', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'try at', value: 'left 4' },
              { label: 'compare', value: '0 vs empty: no', tone: 'red' },
            ],
          },
          {
            hint: 'Try at its kid 1: 1 vs 4, no. 1’s empty spots can’t hold a sticker either.',
            ...lay(['3', '4a'], '1a', [], ['s4']),
            board: [
              { label: 'try at', value: '1' },
              { label: 'compare', value: '1 vs 4: no', tone: 'red' },
            ],
          },
          {
            hint: 'Try at 2: 2 vs 4, no.',
            ...lay(['3', '4a', '1a'], '2a', [], ['s4']),
            board: [
              { label: 'try at', value: '2' },
              { label: 'compare', value: '2 vs 4: no', tone: 'red' },
            ],
          },
          {
            hint: 'Try at 0: 0 vs 4, no. The whole left side of 3 has no fit.',
            ...lay(['3', '4a', '1a', '2a'], '0', [], ['s4']),
            board: [
              { label: 'try at', value: '0' },
              { label: 'compare', value: '0 vs 4: no', tone: 'red' },
              { label: 'left side', value: 'false' },
            ],
          },
          {
            hint: 'Try at the right 4: 4 = 4, 1 = 1, 2 = 2, and every spot below is empty in both. Fit!',
            ...lay(['3', '4a', '1a', '2a', '0'], null, ['4b', '1b', '2b', 's4', 's1', 's2']),
            edges: [
              { from: '4b', to: '1b', tone: 'green', style: 'bold' },
              { from: '4b', to: '2b', tone: 'green', style: 'bold' },
              { from: 's4', to: 's1', tone: 'green', style: 'bold' },
              { from: 's4', to: 's2', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'try at', value: 'right 4' },
              { label: 'sameTree', value: 'true', tone: 'green' },
              { label: 'isSubtree', value: 'true', tone: 'pink' },
            ],
            say: { text: 'the first fit ends the search', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The right 4 is an exact copy',
      tone: 'pink',
      body: [
        'isSubtree returned [[pink|true]]: the branch under the right 4 is exactly the sticker.',
        'The left 4 came close, but its extra 0 made it a different tree.',
      ],
      note: 'isSubtree([3, 4, 4, 1, 2, 1, 2, null, null, 0], [4, 1, 2]) → true.',
      scene: {
        ...tree,
        headline: 'The matching branch',
        frames: [
          {
            hint: 'Pink branch = pink sticker. The left 4’s branch has one node too many.',
            nodes: {
              '4b': 'done',
              '1b': 'done',
              '2b': 'done',
              s4: 'done',
              s1: 'done',
              s2: 'done',
              '3': 'dim',
              '4a': 'dim',
              '1a': 'dim',
              '2a': 'dim',
              '0': 'current',
            },
            tones: {
              '4b': 'pink',
              '1b': 'pink',
              '2b': 'pink',
              s4: 'pink',
              s1: 'pink',
              s2: 'pink',
              '0': 'red',
            },
            labels: LABELS,
            edges: [
              { from: '4b', to: '1b', tone: 'pink', style: 'bold' },
              { from: '4b', to: '2b', tone: 'pink', style: 'bold' },
              { from: 's4', to: 's1', tone: 'pink', style: 'bold' },
              { from: 's4', to: 's2', tone: 'pink', style: 'bold' },
            ],
            board: [{ label: 'isSubtree', value: 'true', tone: 'pink' }],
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
        'Two small functions. isSubtree walks the big tree trying each node; sameTree compares two trees spot by spot.',
      ],
      note: 'Worst case each of the n nodes starts a comparison of up to m sticker nodes.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isSubtree(root, sub *TreeNode) bool {\n\tif root == nil {\n\t\treturn sub == nil\n\t}\n\tif sameTree(root, sub) {\n\t\treturn true\n\t}\n\treturn isSubtree(root.Left, sub) || isSubtree(root.Right, sub)\n}\n\nfunc sameTree(a, b *TreeNode) bool {\n\tif a == nil && b == nil {\n\t\treturn true\n\t}\n\tif a == nil || b == nil || a.Val != b.Val {\n\t\treturn false\n\t}\n\treturn sameTree(a.Left, b.Left) && sameTree(a.Right, b.Right)\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'ran out of big tree?',
            tone: 'yellow',
            role: 'guard',
            why: "The search walks below the leaves; an empty spot can't hold a real sticker.",
          },
          {
            match: 'return sub == nil',
            note: 'empty branch fits only an empty sticker',
            tone: 'yellow',
            role: 'result',
            why: 'Only an empty sticker matches nothing, so for our 4-1-2 sticker this says false.',
          },
          {
            match: 'if sameTree(root, sub) {',
            note: 'lay the sticker here (right 4: yes)',
            tone: 'green',
            role: 'recurse',
            why: 'The sticker could start at any node, so first try it right here.',
          },
          {
            match: 'return true',
            note: 'it fits exactly',
            tone: 'green',
            role: 'result',
            why: 'One exact fit anywhere is enough; the right 4 ends the search.',
          },
          {
            match: 'return isSubtree(root.Left, sub) || isSubtree(root.Right, sub)',
            note: 'no fit: left side, then right side',
            tone: 'purple',
            role: 'recurse',
            why: 'No fit here, so try every node below; || stops as soon as one side finds it.',
          },
          {
            match: 'if a == nil && b == nil {',
            note: 'both spots empty: match',
            tone: 'green',
            role: 'guard',
            why: 'Two empty spots have the same shape, so they agree.',
          },
          {
            match: 'return true',
            note: 'nothing to disagree about',
            tone: 'green',
            role: 'result',
            why: "This is how the leaves 1 and 2 under the right 4 match the sticker's leaves.",
          },
          {
            match: 'if a == nil || b == nil || a.Val != b.Val {',
            note: 'one empty or numbers differ (0 vs empty)',
            tone: 'red',
            role: 'compare',
            why: "The left 4's extra 0 meets an empty sticker spot, so the shapes differ.",
          },
          {
            match: 'return false',
            note: 'no match here',
            tone: 'red',
            role: 'result',
            why: 'Any single difference means the two trees are not the same.',
          },
          {
            match: 'return sameTree(a.Left, b.Left) && sameTree(a.Right, b.Right)',
            note: 'left with left, right with right',
            tone: 'orange',
            role: 'recurse',
            why: 'Same number at the top, so both sides must match too, spot by spot.',
          },
        ],
        cost: {
          time: 'n start nodes × up to m compares → O(n·m)',
          space: 'recursion as deep as the trees → O(h)',
        },
      },
    },
  ],
};

export default spec;
