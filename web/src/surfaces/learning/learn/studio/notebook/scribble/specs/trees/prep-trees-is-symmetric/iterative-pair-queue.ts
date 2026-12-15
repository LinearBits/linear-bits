import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 2, 3, 4, 4, 3] → true (same as the main explainer).
 * (Node ids: 2L/2R are the left/right 2; 3L, 4L hang under 2L; 4R, 3R hang under 2R.)
 * Instrumented variant (queue of mirror pairs, front first; - = nil):
 *   start  queue [(2L,2R)]
 *   pop 1  (2L,2R) 2 = 2 → push (3L,3R), (4L,4R)       queue [(3L,3R) (4L,4R)]
 *   pop 2  (3L,3R) 3 = 3 → push (-,-), (-,-)           queue [(4L,4R) (-,-) (-,-)]
 *   pop 3  (4L,4R) 4 = 4 → push (-,-), (-,-)           queue [(-,-) ×4]
 *   pop 4–7  (-,-) both nil → continue                 queue empty → true (7 pops)
 * Trap tree [1, 2, 2, null, 3, null, 3] → false:
 *   pop 1  (2L,2R) 2 = 2 → push (-,3R), (3L,-)
 *   pop 2  (-,3R) one nil → return false (2 pops; (3L,-) is never checked).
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

/**
 * The root sits on the fold (tag), matched pairs green, the pair popped now
 * orange with a/b tags, pairs still waiting in the queue dashed.
 */
function pairs(
  matched: string[],
  now: [string, string] | null,
  waiting: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = { '1': 'fold' };
  for (const id of waiting) nodes[id] = 'frontier';
  for (const id of matched) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    const [a, b] = now;
    nodes[a] = 'current';
    nodes[b] = 'current';
    tones[a] = 'orange';
    tones[b] = 'orange';
    tags[a] = 'a';
    tags[b] = 'b';
  }
  return { nodes, tones, tags };
}

const queue = (...items: string[]) => ({ label: 'queue', items });

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-symmetric',
  solution: {
    approachId: 'iterative-pair-queue',
    label: 'Iterative mirror-pair queue',
    file: 'variants/iterative-pair-queue.go',
  },
  title: 'Is Symmetric with a queue of twin pairs',
  kicker: 'Twin pairs wait in a line: check the front pair, queue the pairs below it',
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
        footer: 'This time: twin pairs wait in a line, checked one by one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A helper that calls itself, or a queue?',
      tone: 'pink',
      body: [
        'The main way is a helper that calls itself: mirror(a, b) checks one pair of twins, then calls itself on the outer pair and the inner pair below.',
        'This way uses **no recursion**. Twin pairs wait in a [[orange|queue]]: take the front pair, check it, and send the pairs below it to the back of the line.',
      ],
      note: 'Both are O(n) time. The queue can hold a whole floor of pairs, up to O(n) memory; the main way’s calls only stack up as deep as the tree, O(h).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check every twin pair',
        cards: [
          {
            title: 'Mirror compare',
            lines: ['mirror(a, b) calls itself', 'outer pair, then inner', 'the main way'],
            value: 'O(h) space',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Pair queue',
            lines: ['pairs wait in a queue', 'check the front pair', 'push outer + inner pairs'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the pair queue.',
      },
    },
    {
      id: 'pair-rule',
      label: 'One pair at a time',
      title: 'Check a pair, then queue its kids',
      tone: 'orange',
      body: [
        'Take the pair at the front of the line. Two empty spots: fine, drop it. One empty spot, or two different numbers: stop, the answer is [[red|false]].',
        'If they match, two new pairs join the back: the [[purple|outer]] kids (a.Left with b.Right) and the [[teal|inner]] kids (a.Right with b.Left).',
      ],
      note: 'In the queue a pair is written left twin | right twin, like 3|3. A - is an empty spot.',
      scene: {
        ...tree,
        headline: 'One pair in, two pairs out',
        frames: [
          {
            hint: 'The front pair is (2L, 2R). Both hold 2, so they match.',
            nodes: { '2L': 'current', '2R': 'current' },
            tones: { '2L': 'orange', '2R': 'orange' },
            tags: { '2L': 'a', '2R': 'b' },
            strip: queue('2|2'),
            board: [{ label: 'values', value: '2 = 2', tone: 'green' }],
          },
          {
            hint: 'Outer pair (3L, 3R) and inner pair (4L, 4R) join the back of the queue.',
            nodes: {
              '2L': 'done',
              '2R': 'done',
              '3L': 'frontier',
              '3R': 'frontier',
              '4L': 'frontier',
              '4R': 'frontier',
            },
            tones: {
              '2L': 'green',
              '2R': 'green',
              '3L': 'purple',
              '3R': 'purple',
              '4L': 'teal',
              '4R': 'teal',
            },
            tags: { '3L': 'out', '3R': 'out', '4L': 'in', '4R': 'in' },
            edges: [
              { from: '2L', to: '3L', tone: 'purple', style: 'bold' },
              { from: '2R', to: '3R', tone: 'purple', style: 'bold' },
              { from: '2L', to: '4L', tone: 'teal', style: 'bold' },
              { from: '2R', to: '4R', tone: 'teal', style: 'bold' },
            ],
            strip: queue('3|3', '4|4'),
            say: { text: 'a.Left~b.Right, then a.Right~b.Left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Empty the queue',
      title: 'Pop, check, push until the line is empty',
      tone: 'green',
      body: [
        'The root sits right on the fold: it is its own twin, so the code never checks it. The first pair in the line is the root’s two kids.',
        'Orange = the pair popped now. Dashed = waiting in the queue. Green = a pair that matched.',
      ],
      note: 'Empty pairs (-|-) go in the queue too. They are popped and skipped, because two empty spots always match.',
      scene: {
        ...tree,
        headline: 'Tags a and b = the pair popped now',
        frames: [
          {
            hint: 'Start: the root is on the fold. Its kids 2L and 2R go in as the first pair.',
            ...pairs([], null, ['2L', '2R']),
            strip: queue('2|2'),
            board: [{ label: 'pops', value: '0' }],
          },
          {
            hint: 'Pop (2L, 2R): 2 = 2. Push the outer pair (3L, 3R), then the inner pair (4L, 4R).',
            ...pairs([], ['2L', '2R'], ['3L', '3R', '4L', '4R']),
            edges: [
              { from: '1', to: '2L', tone: 'orange', style: 'bold' },
              { from: '1', to: '2R', tone: 'orange', style: 'bold' },
            ],
            strip: queue('3|3', '4|4'),
            board: [
              { label: 'pair', value: '(2L, 2R)' },
              { label: 'values', value: '2 = 2', tone: 'green' },
              { label: 'pops', value: '1' },
            ],
          },
          {
            hint: 'Pop (3L, 3R): 3 = 3. Their kid spots are all empty: push two empty pairs.',
            ...pairs(['2L', '2R'], ['3L', '3R'], ['4L', '4R']),
            edges: [
              { from: '2L', to: '3L', tone: 'orange', style: 'bold' },
              { from: '2R', to: '3R', tone: 'orange', style: 'bold' },
            ],
            strip: queue('4|4', '-|-', '-|-'),
            board: [
              { label: 'pair', value: '(3L, 3R)' },
              { label: 'values', value: '3 = 3', tone: 'green' },
              { label: 'pops', value: '2' },
            ],
          },
          {
            hint: 'Pop (4L, 4R): 4 = 4. Two more empty pairs join the back.',
            ...pairs(['2L', '2R', '3L', '3R'], ['4L', '4R'], []),
            edges: [
              { from: '2L', to: '4L', tone: 'orange', style: 'bold' },
              { from: '2R', to: '4R', tone: 'orange', style: 'bold' },
            ],
            strip: queue('-|-', '-|-', '-|-', '-|-'),
            board: [
              { label: 'pair', value: '(4L, 4R)' },
              { label: 'values', value: '4 = 4', tone: 'green' },
              { label: 'pops', value: '3' },
            ],
          },
          {
            hint: 'Pop (nil, nil): two empty spots match. Nothing to push, so just continue.',
            ...pairs(['2L', '2R', '3L', '3R', '4L', '4R'], null, []),
            strip: queue('-|-', '-|-', '-|-'),
            board: [
              { label: 'pair', value: '(nil, nil)' },
              { label: 'result', value: 'skip' },
              { label: 'pops', value: '4' },
            ],
          },
          {
            hint: 'The last three empty pairs are skipped the same way. The queue is empty: true.',
            ...pairs(['2L', '2R', '3L', '3R', '4L', '4R'], null, []),
            edges: [
              { from: '1', to: '2L', tone: 'green', style: 'bold' },
              { from: '1', to: '2R', tone: 'green', style: 'bold' },
              { from: '2L', to: '3L', tone: 'green', style: 'bold' },
              { from: '2L', to: '4L', tone: 'green', style: 'bold' },
              { from: '2R', to: '4R', tone: 'green', style: 'bold' },
              { from: '2R', to: '3R', tone: 'green', style: 'bold' },
            ],
            strip: queue(),
            board: [
              { label: 'pops', value: '7' },
              { label: 'result', value: 'true', tone: 'green' },
            ],
            say: { text: 'the line ran dry: every pair matched', tone: 'green' },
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
        'But both 3s hang on the right. The pair (2L, 2R) matches and sends (nil, 3R) to the queue: an [[red|empty spot]] facing a 3.',
      ],
      note: 'return false ends the loop at once: the pair (3L, nil) is still in the queue but never checked. Only 2 pops.',
      scene: {
        ...trap,
        headline: 'Tree [1, 2, 2, -, 3, -, 3]',
        frames: [
          {
            hint: 'Start: the first pair is the root’s kids, (2L, 2R).',
            ...pairs([], null, ['2L', '2R']),
            strip: queue('2|2'),
            board: [{ label: 'pops', value: '0' }],
          },
          {
            hint: 'Pop (2L, 2R): 2 = 2. Push the outer pair (nil, 3R), then the inner pair (3L, nil).',
            ...pairs([], ['2L', '2R'], ['3L', '3R']),
            strip: queue('-|3', '3|-'),
            board: [
              { label: 'pair', value: '(2L, 2R)' },
              { label: 'values', value: '2 = 2', tone: 'green' },
              { label: 'pops', value: '1' },
            ],
          },
          {
            hint: 'Pop (nil, 3R): one spot is empty, the other holds 3. Not a mirror: return false.',
            nodes: { '2L': 'done', '2R': 'done', '3R': 'current', '3L': 'dim' },
            tones: { '2L': 'green', '2R': 'green', '3R': 'red' },
            tags: { '1': 'fold', '3R': 'b' },
            edges: [{ from: '2R', to: '3R', tone: 'red', style: 'bold' }],
            strip: queue('3|-'),
            board: [
              { label: 'pair', value: '(nil, 3R)' },
              { label: 'result', value: 'false', tone: 'red' },
              { label: 'pops', value: '2' },
            ],
            say: { text: 'a is empty, b is 3R → not a mirror', tone: 'red' },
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
        '[1, 2, 2, 3, 4, 4, 3] empties its queue without a single mismatch, so the answer is [[green|true]].',
        'Starting from the root’s two kids means each pair is checked **once**: 7 pops. The trap tree stops after 2 pops with [[red|false]].',
      ],
      note: 'isSymmetric([1, 2, 2, 3, 4, 4, 3]) → true. The main way’s mirror(root, root) made 15 calls, seeing each pair twice.',
      scene: {
        ...tree,
        headline: 'Every twin pair matched',
        frames: [
          {
            hint: 'Twins share a colour, and every pair held the same number.',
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
              { label: 'pops', value: '7' },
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
        'One queue of twin pairs. Pop the front pair: two empties are fine, one empty or two different numbers mean false, otherwise push the outer pair and the inner pair.',
      ],
      note: 'queue[0] then queue[1:] is “serve the front”; append is “join the back”.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isSymmetric(root *TreeNode) bool {\n\tif root == nil {\n\t\treturn true\n\t}\n\ttype pair struct {\n\t\tleft  *TreeNode\n\t\tright *TreeNode\n\t}\n\tqueue := []pair{{left: root.Left, right: root.Right}}\n\tfor len(queue) > 0 {\n\t\tcurrent := queue[0]\n\t\tqueue = queue[1:]\n\t\tif current.left == nil && current.right == nil {\n\t\t\tcontinue\n\t\t}\n\t\tif current.left == nil || current.right == nil || current.left.Val != current.right.Val {\n\t\t\treturn false\n\t\t}\n\t\tqueue = append(queue,\n\t\t\tpair{left: current.left.Left, right: current.right.Right},\n\t\t\tpair{left: current.left.Right, right: current.right.Left},\n\t\t)\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree: nothing to fold',
            tone: 'yellow',
            role: 'guard',
            why: 'The first pair reads root.Left and root.Right, which needs a real root.',
          },
          {
            match: 'return true',
            note: 'an empty tree is symmetric',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing can land on empty paper.',
          },
          {
            match: 'queue := []pair{{left: root.Left, right: root.Right}}',
            note: 'first pair: the root’s two kids',
            tone: 'orange',
            role: 'setup',
            why: 'The root sits on the fold, so starting with its kids checks each pair once: 7 pops, not 15 calls.',
          },
          {
            match: 'for len(queue) > 0 {',
            note: 'until the line is empty',
            tone: 'blue',
            role: 'loop',
            why: 'The queue replaces the main way’s recursive calls; an empty line means every pair matched.',
          },
          {
            match: 'current := queue[0]',
            note: 'the front pair…',
            tone: 'blue',
            role: 'lookup',
            why: 'First in, first out: pairs are checked floor by floor.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'it leaves the line',
            tone: 'blue',
            role: 'pop',
            why: 'Slicing off the front serves the pair.',
          },
          {
            match: 'if current.left == nil && current.right == nil {',
            note: 'two empty spots: match, skip',
            tone: 'green',
            role: 'guard',
            why: 'Empty facing empty is a perfect mirror and has no kids to queue.',
          },
          {
            match: 'continue',
            note: 'next pair',
            tone: 'green',
            role: 'guard',
            why: 'Leaves’ empty pairs are popped and dropped here.',
          },
          {
            match:
              'if current.left == nil || current.right == nil || current.left.Val != current.right.Val {',
            note: 'one missing, or different: false',
            tone: 'red',
            role: 'compare',
            why: 'In the trap tree, (nil, 3R) fails here: a number lands on empty paper.',
          },
          {
            match: 'return false',
            note: 'not a mirror',
            tone: 'red',
            role: 'result',
            why: 'One bad pair is enough; the rest of the queue is never checked.',
          },
          {
            match: 'queue = append(queue,',
            note: 'send two pairs to the back',
            tone: 'purple',
            role: 'push',
            why: 'The pairs below this one wait their turn, like a floor-by-floor walk.',
          },
          {
            match: 'pair{left: current.left.Left, right: current.right.Right},',
            note: 'outer pair joins the back',
            tone: 'purple',
            role: 'push',
            why: 'Folding puts the left’s left kid on top of the right’s right kid: 3L with 3R.',
          },
          {
            match: 'pair{left: current.left.Right, right: current.right.Left},',
            note: 'inner pair joins the back',
            tone: 'teal',
            role: 'push',
            why: 'The kids nearest the fold face each other: 4L with 4R.',
          },
          {
            match: 'return true',
            note: 'queue empty: every pair matched',
            tone: 'green',
            role: 'result',
            why: 'No mismatch anywhere, so the tree is its own mirror.',
          },
        ],
        cost: {
          time: 'each node is checked in one pair → O(n)',
          space: 'the queue can hold a whole floor of pairs → O(n)',
        },
      },
    },
  ],
};

export default spec;
