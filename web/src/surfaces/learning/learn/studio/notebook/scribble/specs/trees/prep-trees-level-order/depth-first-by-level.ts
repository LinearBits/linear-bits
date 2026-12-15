import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 9, 20, 4, null, 15, 7] → [[3], [9, 20], [4, 15, 7]].
 * This is the main explainer's tree [3, 9, 20, null, null, 15, 7] plus one node, 4, under 9.
 * Why: on the main tree a left-first dive happens to visit 3, 9, 20, 15, 7, the same order
 * as floor by floor, so it never shows the dive jumping between buckets. With the 4 it does.
 * Instrumented variant (visit(node, depth), left kid before right kid):
 *   visit(3, 0)  depth 0 == 0 buckets → new bucket 0   levels [[3]]
 *   visit(9, 1)  new bucket 1                          levels [[3] [9]]
 *   visit(4, 2)  new bucket 2                          levels [[3] [9] [4]]
 *   4's two kids and 9's right kid are nil → return at once
 *   visit(20, 1) bucket 1 exists → append              levels [[3] [9 20] [4]]
 *   visit(15, 2) append                                levels [[3] [9 20] [4 15]]
 *   visit(7, 2)  append                                levels [[3] [9 20] [4 15 7]]
 *   return [[3] [9 20] [4 15 7]]
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 6 },
    { id: '9', x: 26, y: 46 },
    { id: '20', x: 74, y: 46 },
    { id: '4', x: 12, y: 88 },
    { id: '15', x: 58, y: 88 },
    { id: '7', x: 90, y: 88 },
  ],
  edges: [
    { from: '3', to: '9' },
    { from: '3', to: '20' },
    { from: '9', to: '4' },
    { from: '20', to: '15' },
    { from: '20', to: '7' },
  ],
};

const FLOOR: Record<string, 'pink' | 'blue' | 'green'> = {
  '3': 'pink',
  '9': 'blue',
  '20': 'blue',
  '4': 'green',
  '15': 'green',
  '7': 'green',
};

/** Dropped nodes in their floor colour, the node visited now orange. */
function dive(dropped: string[], now: string | null): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of dropped) {
    nodes[id] = 'done';
    const tone = FLOOR[id];
    if (tone) tones[id] = tone;
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const calls = (...items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'prep-trees-level-order',
  solution: {
    approachId: 'depth-first-by-level',
    label: 'Depth-first grouping by level',
    file: 'variants/depth-first-levels.go',
  },
  title: 'Level Order by diving deep',
  kicker: 'Dive down every branch, dropping each node into the album page for its floor',
  steps: [
    {
      id: 'story',
      label: 'Floor pages',
      title: 'One album page for every floor',
      tone: 'teal',
      body: [
        'A tree of numbers stands like a building: 3 on the top floor, 9 and 20 on the next, 4, 15 and 7 at the bottom.',
        'Fill one album page per floor, reading each floor [[teal|left to right]], and stack the pages top to bottom. That stack is the answer.',
      ],
      note: 'This tree has one extra node, 4 under 9, compared with the main way’s tree: it shows the dive best. An empty tree has no floors: the Go code returns nil.',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 9, 20, 4, -, 15, 7]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '6 nodes', tone: 'teal', badge: '6' },
          { icon: 'stairs', label: 'Deep dive', sub: 'carries a depth', tone: 'orange' },
          { icon: 'book', label: 'Album', sub: 'one page a floor', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'dives', tone: 'faint' },
          { from: 1, to: 2, label: 'drops in', tone: 'faint', dashed: true },
        ],
        footer: 'This time: dive down each branch, with no waiting line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A waiting line, or a deep dive?',
      tone: 'pink',
      body: [
        'The main way uses a waiting line: count the line, serve exactly that many nodes, and they are one floor.',
        'This way has [[pink|no line at all]]. It dives down the tree, left before right, carrying a **depth** number. Each node drops its value onto the album page for its depth.',
      ],
      note: 'Both are O(n) time and keep n values in the answer. The line holds about one floor at a time; the dive keeps one open call for each floor on its way down.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the album',
        cards: [
          {
            title: 'BFS levels',
            lines: ['count the line (sz)', 'serve sz nodes = 1 floor', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'Dive by depth',
            lines: ['go left, then right', 'carry the depth along', 'drop into page [depth]'],
            value: 'O(n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the dive.',
      },
    },
    {
      id: 'depth',
      label: 'Depth = page',
      title: 'The depth says which page',
      tone: 'orange',
      body: [
        'Count the steps down from the top: 3 is at depth 0, 9 and 20 at depth 1, and 4, 15, 7 at depth 2.',
        'A node’s depth is the [[orange|page number]] in the album. A new page is opened the first time the dive reaches a depth: when depth equals the number of pages so far.',
      ],
      note: 'Each call hands depth + 1 to its kids, so nobody needs to look at the whole tree.',
      scene: {
        ...tree,
        headline: 'Tags = depth = album page',
        frames: [
          {
            hint: 'Same floor, same depth, same page: pink page 0, blue page 1, green page 2.',
            nodes: {
              '3': 'done',
              '9': 'done',
              '20': 'done',
              '4': 'done',
              '15': 'done',
              '7': 'done',
            },
            tones: FLOOR,
            tags: { '3': 'd0', '9': 'd1', '20': 'd1', '4': 'd2', '15': 'd2', '7': 'd2' },
            say: { text: 'visit(kid, depth + 1)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The dive',
      title: 'Left first, all the way down',
      tone: 'green',
      body: [
        'visit(3, 0) starts the dive. Each call drops its node onto page [depth], then visits the left kid, then the right kid, one floor deeper.',
        'Orange = visited now. Coloured = already dropped onto its page. The stack strip lists the calls still open, newest last.',
      ],
      note: 'A call stays open until both its kids are done, so the stack is never taller than the tree.',
      scene: {
        ...tree,
        headline: 'Pink = page 0, blue = page 1, green = page 2',
        frames: [
          {
            hint: 'visit(3, 0): there are 0 pages and depth is 0, so open page 0 and drop 3 on it.',
            ...dive([], '3'),
            strip: calls('3'),
            board: [
              { label: 'call', value: 'visit(3, 0)' },
              { label: 'levels', value: '[3]', tone: 'pink' },
            ],
          },
          {
            hint: 'Left kid first: visit(9, 1). 1 page so far and depth 1: open page 1, drop 9.',
            ...dive(['3'], '9'),
            edges: [{ from: '3', to: '9', tone: 'orange', style: 'bold' }],
            strip: calls('3', '9'),
            board: [
              { label: 'call', value: 'visit(9, 1)' },
              { label: 'levels', value: '[3] [9]', tone: 'blue' },
            ],
          },
          {
            hint: 'Left again: visit(4, 2). 2 pages and depth 2: open page 2, drop 4.',
            ...dive(['3', '9'], '4'),
            edges: [{ from: '9', to: '4', tone: 'orange', style: 'bold' }],
            strip: calls('3', '9', '4'),
            board: [
              { label: 'call', value: 'visit(4, 2)' },
              { label: 'levels', value: '[3] [9] [4]', tone: 'green' },
            ],
            say: { text: 'page 2 opens before 20 is even seen', tone: 'green' },
          },
          {
            hint: '4 has no kids and 9 has no right kid: those visit(nil) calls return at once.',
            ...dive(['3', '9', '4'], null),
            strip: calls('3'),
            board: [
              { label: 'back at', value: 'visit(3, 0)' },
              { label: 'levels', value: '[3] [9] [4]' },
            ],
          },
          {
            hint: 'Right kid of 3: visit(20, 1). Page 1 already exists, so 20 joins 9 on it.',
            ...dive(['3', '9', '4'], '20'),
            edges: [{ from: '3', to: '20', tone: 'orange', style: 'bold' }],
            strip: calls('3', '20'),
            board: [
              { label: 'call', value: 'visit(20, 1)' },
              { label: 'levels', value: '[3] [9 20] [4]', tone: 'blue' },
            ],
            say: { text: 'back up a floor: page 1 is still open', tone: 'blue' },
          },
          {
            hint: 'visit(15, 2): page 2 exists, so 15 goes after 4.',
            ...dive(['3', '9', '4', '20'], '15'),
            edges: [{ from: '20', to: '15', tone: 'orange', style: 'bold' }],
            strip: calls('3', '20', '15'),
            board: [
              { label: 'call', value: 'visit(15, 2)' },
              { label: 'levels', value: '[3] [9 20] [4 15]', tone: 'green' },
            ],
          },
          {
            hint: 'visit(7, 2): 7 goes after 15. Every node is now on its page.',
            ...dive(['3', '9', '4', '20', '15'], '7'),
            edges: [{ from: '20', to: '7', tone: 'orange', style: 'bold' }],
            strip: calls('3', '20', '7'),
            board: [
              { label: 'call', value: 'visit(7, 2)' },
              { label: 'levels', value: '[3] [9 20] [4 15 7]', tone: 'green' },
            ],
          },
          {
            hint: 'All the open calls return. visit(3, 0) is done, and levels is the answer.',
            ...dive(['3', '9', '4', '20', '15', '7'], null),
            strip: calls(),
            board: [
              { label: 'pages', value: '3' },
              { label: 'levels', value: '[3] [9 20] [4 15 7]', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Why the order holds',
      title: 'Out of order visits, in order pages',
      tone: 'purple',
      body: [
        'The dive visited 3, 9, **4**, 20, 15, 7: it saw 4 before 20. That is not floor order!',
        'But each page only collects nodes of [[purple|one depth]], and left is always visited before right. So on every page, the values still read left to right.',
      ],
      note: 'A node on the left side of a floor is always reached before one further right on the same floor.',
      scene: {
        kind: 'array',
        headline: 'Visit order, and each node’s depth',
        rows: [
          { label: 'visit', values: [3, 9, 4, 20, 15, 7] },
          { label: 'depth', values: [0, 1, 2, 1, 2, 2] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'The dive’s visit order, with the depth each node was visited at.',
            board: [{ label: 'visits', value: '6' }],
          },
          {
            hint: 'Depth 1 picks out 9, then 20: page 1 reads [9, 20].',
            marks: [
              { row: 0, from: 1, tone: 'blue', style: 'fill' },
              { row: 0, from: 3, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'ring' },
              { row: 1, from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'page 1', value: '[9, 20]', tone: 'blue' }],
          },
          {
            hint: 'Depth 2 picks out 4, 15, 7 in that order: page 2 reads [4, 15, 7].',
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 4, to: 5, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 4, to: 5, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'page 2', value: '[4, 15, 7]', tone: 'green' }],
            say: { text: 'one depth at a time: left to right', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three floors, three pages',
      tone: 'pink',
      body: [
        'Read the album top to bottom: [[pink|3]], then [[blue|9, 20]], then [[green|4, 15, 7]].',
        'Every node was visited exactly once, and no queue was needed.',
      ],
      note: 'levelOrder([3, 9, 20, 4, null, 15, 7]) gives three rows: (3), (9, 20), (4, 15, 7).',
      scene: {
        kind: 'array',
        headline: 'levels, one row per depth',
        rows: [
          { label: 'depth 0', values: [3] },
          { label: 'depth 1', values: [9, 20] },
          { label: 'depth 2', values: [4, 15, 7] },
        ],
        frames: [
          {
            hint: 'Each row was opened the first time the dive reached its depth.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'pages', value: '3' },
              { label: 'visits', value: '6' },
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
        'One small visit function carries the depth. It opens a new page when depth reaches the page count, drops the value on page [depth], then visits the left kid and the right kid one floor deeper.',
      ],
      note: 'depth == len(levels) can only be true at a new deepest floor, because pages open one at a time.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc levelOrder(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tlevels := [][]int{}\n\tvar visit func(*TreeNode, int)\n\tvisit = func(node *TreeNode, depth int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tif depth == len(levels) {\n\t\t\tlevels = append(levels, []int{})\n\t\t}\n\t\tlevels[depth] = append(levels[depth], node.Val)\n\t\tvisit(node.Left, depth+1)\n\t\tvisit(node.Right, depth+1)\n\t}\n\tvisit(root, 0)\n\treturn levels\n}',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no root there is nothing to dive into.',
          },
          {
            match: 'return nil',
            note: 'empty tree: no floors',
            tone: 'yellow',
            role: 'result',
            why: 'No floors, so no album pages at all.',
          },
          {
            match: 'levels := [][]int{}',
            note: 'the album starts with no pages',
            tone: 'orange',
            role: 'setup',
            why: 'Pages are opened by the dive itself, the first time it reaches each depth.',
          },
          {
            match: 'var visit func(*TreeNode, int)',
            note: 'name the diver',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(node *TreeNode, depth int) {',
            note: 'carry the depth down the dive',
            tone: 'purple',
            role: 'recurse',
            why: 'Carrying depth replaces the main way’s waiting line: each node knows its page by itself.',
          },
          {
            match: 'if node == nil {',
            note: 'empty spot: go back at once',
            tone: 'yellow',
            role: 'guard',
            why: '4’s kids and 9’s right kid are nil; those calls stop here.',
          },
          {
            match: 'return',
            note: 'nothing to drop',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot has no value and no kids.',
          },
          {
            match: 'if depth == len(levels) {',
            note: 'first time at this depth: open a page',
            tone: 'pink',
            role: 'compare',
            why: 'Pages open one at a time as the dive goes deeper, so a new depth is always the next page.',
          },
          {
            match: 'levels = append(levels, []int{})',
            note: 'a blank page for this floor',
            tone: 'pink',
            role: 'push',
            why: 'Page 2 opens when 4 is visited, before 20 has even been seen.',
          },
          {
            match: 'levels[depth] = append(levels[depth], node.Val)',
            note: 'drop the value on page [depth]',
            tone: 'blue',
            role: 'push',
            why: 'Visits jump between floors (3, 9, 4, 20…), but each value lands on its own floor’s page.',
          },
          {
            match: 'visit(node.Left, depth+1)',
            note: 'left kid first, one floor down',
            tone: 'green',
            role: 'recurse',
            why: 'Left before right keeps every page reading left to right.',
          },
          {
            match: 'visit(node.Right, depth+1)',
            note: 'then the right kid',
            tone: 'green',
            role: 'recurse',
            why: 'The right kid is visited after the whole left side, still in the right spot on its page.',
          },
          {
            match: 'visit(root, 0)',
            note: 'the root is depth 0',
            tone: 'orange',
            role: 'recurse',
            why: 'One dive from the top fills every page; no queue anywhere.',
          },
          {
            match: 'return levels',
            note: 'pages, top floor first',
            tone: 'pink',
            role: 'result',
            why: 'Pages (3), (9, 20), (4, 15, 7): the same album the waiting line builds.',
          },
        ],
        cost: {
          time: 'each node visited once → O(n)',
          space: 'pages hold all n values; calls go h deep → O(n)',
        },
      },
    },
  ],
};

export default spec;
