import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [-10, 9, 20, null, null, 15, -7] → 35 (the path 15 – 20).
 * Instrumented catalog solution, post-order (left gain, right gain after the floor at 0):
 *   9:   0, 0   bend 9   > -2147483648 → res 9    returns 9
 *   15:  0, 0   bend 15  > 9           → res 15   returns 15
 *   -7:  0, 0   bend -7  ≤ 15                     returns -7
 *   20:  raw 15, -7 → 15, 0   bend 35 > 15 → res 35   returns 35
 *   -10: 9, 35  bend 34 ≤ 35                      returns 25
 *   maxPathSum = 35.  (The classic [-10,9,20,null,null,15,7] gives 42; -7 is used here so the
 *   floor at 0 and a best path that skips the root both show.)
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '-10', x: 50, y: 6 },
    { id: '9', x: 26, y: 42 },
    { id: '20', x: 74, y: 42 },
    { id: '15', x: 60, y: 80 },
    { id: '-7', x: 88, y: 80 },
  ],
  edges: [
    { from: '-10', to: '9' },
    { from: '-10', to: '20' },
    { from: '20', to: '15' },
    { from: '20', to: '-7' },
  ],
};

/** Finished nodes green (red if they sent up a negative gain), tagged with that gain; the current node orange. */
function post(
  sent: Record<string, string>,
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of Object.keys(sent)) {
    nodes[id] = 'done';
    tones[id] = sent[id]?.includes('-') ? 'red' : 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: sent };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-maximum-path-sum',
  title: 'How Max Path Sum works',
  kicker: 'Coin rooms and toll rooms: find the richest walk that never visits a room twice',
  steps: [
    {
      id: 'story',
      label: 'Coins and tolls',
      title: 'The richest walk through the tree',
      tone: 'teal',
      body: [
        'Five rooms hang in a tree. Rooms with a plus number hold [[green|coins]]; rooms with a minus number charge a [[red|toll]].',
        'Walk along the ladders, never entering a room twice, and add up the numbers. The walk can start and end in **any** room, but needs at least one. What is the best total?',
      ],
      note: 'The walk does not have to touch the top room at all.',
      scene: {
        kind: 'story',
        headline: 'Tree [-10, 9, 20, -, -, 15, -7]',
        props: [
          { icon: 'coin', label: 'Coin rooms', sub: '9, 20, 15', tone: 'green', badge: '+' },
          { icon: 'lock', label: 'Toll rooms', sub: '-10, -7', tone: 'red', badge: '−' },
          { icon: 'trophy', label: 'Best walk', sub: 'biggest total', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A walk goes up and down ladders, each room at most once.',
      },
    },
    {
      id: 'every-walk',
      label: 'Try every walk?',
      title: 'Try every pair of end rooms?',
      tone: 'pink',
      body: [
        'Every walk is fixed by its two end rooms, so you could try every pair and add up the rooms between them.',
        'That is about n × n pairs, and each sum can take n steps. It explodes fast.',
      ],
      note: 'We want one trip through the tree that does all the adding as it goes.',
      scene: {
        kind: 'growth',
        headline: 'Pairs of end rooms to check',
        rows: [
          { left: '5 rooms', right: '15 walks' },
          { left: '100 rooms', right: '5,050 walks' },
          { left: '10,000 rooms', right: '50 million walks' },
        ],
        mood: 'worried',
        footer: 'And every one of those walks still has to be added up.',
      },
    },
    {
      id: 'shapes',
      label: 'Two walk shapes',
      title: 'Two ways a walk can use a room',
      tone: 'purple',
      body: [
        'Look at room 20. A walk can **bend** there: come up one arm, go down the other, and stop. It can never climb on to -10, or it would pass 20 twice.',
        'Or it can **pass through** 20 on its way up to -10. Then it only brings [[purple|one arm]] with it.',
      ],
      note: 'So each room works out two numbers: its best bend, and its best one-arm walk to send up.',
      scene: {
        kind: 'cards',
        headline: 'A walk that touches room 20',
        cards: [
          {
            title: 'Bend at 20',
            lines: ['up one arm', 'down the other arm', 'ends there'],
            tone: 'orange',
            icon: 'map',
          },
          {
            title: 'Pass through 20',
            lines: ['up one arm', 'on up to room -10', 'room for one arm only'],
            tone: 'purple',
            icon: 'stairs',
          },
        ],
        footer: 'Every possible walk turns at one room: its highest room.',
      },
    },
    {
      id: 'idea',
      label: 'Bend or send up',
      title: 'Each room asks two questions',
      tone: 'orange',
      body: [
        'Each room hears one number from each child: the best **gain** of a walk that starts at that child and goes down. A negative gain is [[red|dropped]] (counted as 0): better to not go there.',
        'Then: **bend here** = me + left + right, a walk that turns at me. **Send up** = me + the bigger side, because a walk going on to my parent can only bring one arm.',
      ],
      note: 'The best bend seen anywhere is the answer. Send-up values only feed the parent.',
      scene: {
        ...tree,
        headline: 'Room 20 hears 15 and -7',
        frames: [
          {
            hint: '15 says “my best gain is 15”. -7 says “-7”: taking it only costs coins.',
            nodes: { '20': 'current', '15': 'done', '-7': 'done' },
            tones: { '20': 'orange', '15': 'green', '-7': 'red' },
            tags: { '15': '↑15', '-7': '↑-7' },
          },
          {
            hint: 'Drop the negative arm: -7 counts as 0. Bend at 20: 15 + 20 + 0 = 35.',
            nodes: { '20': 'current', '15': 'done', '-7': 'dim' },
            tones: { '20': 'orange', '15': 'green' },
            tags: { '15': '↑15', '-7': '→0', '20': '35' },
            edges: [
              { from: '20', to: '15', tone: 'green', style: 'bold' },
              { from: '20', to: '-7', tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'bend at 20', value: '15 + 20 + 0 = 35', tone: 'orange' }],
          },
          {
            hint: 'Send up to -10: only one arm can come along, the bigger one: 20 + 15 = 35.',
            nodes: { '20': 'current', '15': 'done', '-7': 'dim', '-10': 'frontier' },
            tones: { '20': 'orange', '15': 'green' },
            tags: { '15': '↑15', '20': '↑35' },
            edges: [
              { from: '20', to: '15', tone: 'green', style: 'bold' },
              { from: '-10', to: '20', tone: 'orange', style: 'bold' },
            ],
            board: [{ label: 'send up', value: '20 + 15 = 35', tone: 'orange' }],
            say: { text: 'bend → maybe the answer; send up → for the parent', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up walk',
      title: 'Children first, then the parent',
      tone: 'green',
      body: [
        'A room needs both children’s gains first, so the walk visits **left, right, then me** (post-order). An empty child gives 0.',
        'The tag on a finished room is the gain it [[green|sent up]] ([[red|red]] if negative). The board keeps the best bend so far, [[pink|res]].',
      ],
      note: 'res starts at -2147483648 (that is -1 << 31), so even an all-negative tree gets a real answer.',
      scene: {
        ...tree,
        headline: 'Tags = gain sent up to the parent',
        frames: [
          {
            hint: 'Start: nothing visited yet. res is a huge negative number.',
            board: [{ label: 'res', value: '-2147483648', tone: 'pink' }],
          },
          {
            hint: 'Room 9 has no children: 0 and 0. Bend 9 beats res, so res = 9. Send up 9.',
            ...post({ '9': '↑9' }, '9'),
            board: [
              { label: 'bend', value: '9 + 0 + 0 = 9' },
              { label: 'res', value: '9', tone: 'pink' },
            ],
          },
          {
            hint: 'Over to 20’s side. Room 15: bend 15 beats 9, so res = 15. Send up 15.',
            ...post({ '9': '↑9', '15': '↑15' }, '15'),
            board: [
              { label: 'bend', value: '15 + 0 + 0 = 15' },
              { label: 'res', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'Room -7: bend -7 doesn’t beat 15. It still sends up -7; its parent decides.',
            ...post({ '9': '↑9', '15': '↑15', '-7': '↑-7' }, '-7'),
            board: [
              { label: 'bend', value: '-7 + 0 + 0 = -7' },
              { label: 'res', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'Room 20 hears 15 and -7. Drop -7 to 0. Bend 35 beats 15: res = 35. Send up 35.',
            ...post({ '9': '↑9', '15': '↑15', '-7': '↑-7', '20': '↑35' }, '20'),
            edges: [
              { from: '20', to: '15', tone: 'green', style: 'bold' },
              { from: '20', to: '-7', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'bend', value: '20 + 15 + 0 = 35' },
              { label: 'res', value: '35', tone: 'pink' },
            ],
          },
          {
            hint: 'Room -10 hears 9 and 35. Bend: -10 + 9 + 35 = 34. Not better than 35: res stays.',
            ...post({ '9': '↑9', '15': '↑15', '-7': '↑-7', '20': '↑35', '-10': '↑25' }, '-10'),
            edges: [
              { from: '-10', to: '9', tone: 'orange' },
              { from: '-10', to: '20', tone: 'orange' },
            ],
            board: [
              { label: 'bend', value: '-10 + 9 + 35 = 34' },
              { label: 'res', value: '35', tone: 'pink' },
            ],
            say: { text: 'the -10 toll costs more than room 9 brings', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The best walk: 15 – 20',
      tone: 'pink',
      body: [
        'The best total is [[pink|35]]: walk from room 15 up to room 20 and stop. It never touches the top room.',
        'Going on through -10 to 9 would give 34: paying the 10-coin toll to collect 9 coins is a bad deal.',
      ],
      note: 'maxPathSum([-10, 9, 20, null, null, 15, -7]) → 35.',
      scene: {
        ...tree,
        headline: '15 + 20 = 35',
        frames: [
          {
            hint: 'The winning bend happened at room 20, with only its left arm.',
            nodes: { '15': 'done', '20': 'done', '-10': 'dim', '9': 'dim', '-7': 'dim' },
            tones: { '15': 'pink', '20': 'pink' },
            edges: [{ from: '20', to: '15', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'answer', value: '35', tone: 'pink' },
              { label: 'via the top', value: '34', tone: 'red' },
            ],
            say: { text: 'best walk: 15 → 20', tone: 'pink' },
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
        'One post-order dfs. Each call returns the gain it sends up, and on the way it checks whether bending here beats res.',
      ],
      note: 'Each room is visited once, so the whole thing is one trip through the tree.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc maxPathSum(root *TreeNode) int {\n\tres := -1 << 31\n\tvar dfs func(node *TreeNode) int\n\tdfs = func(node *TreeNode) int {\n\t\tif node == nil {\n\t\t\treturn 0\n\t\t}\n\t\tleft := dfs(node.Left)\n\t\tright := dfs(node.Right)\n\t\tif left < 0 {\n\t\t\tleft = 0\n\t\t}\n\t\tif right < 0 {\n\t\t\tright = 0\n\t\t}\n\t\tif node.Val+left+right > res {\n\t\t\tres = node.Val + left + right\n\t\t}\n\t\tif left > right {\n\t\t\treturn node.Val + left\n\t\t}\n\t\treturn node.Val + right\n\t}\n\tdfs(root)\n\treturn res\n}\n',
        notes: [
          {
            match: 'res := -1 << 31',
            note: 'best bend so far: start very low',
            tone: 'pink',
            role: 'setup',
            why: 'Every room might be negative, so [[pink|res]] starts below any real total and the first bend always beats it.',
          },
          {
            match: 'var dfs func(node *TreeNode) int',
            note: 'name the helper first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the function body can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) int {',
            note: 'gain of a walk down from node',
            tone: 'green',
            role: 'recurse',
            why: 'The helper returns the best gain going down, and quietly updates res with the best bend as it goes.',
          },
          {
            match: 'if node == nil {',
            note: 'no room here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty children happen at every leaf; they must give a gain without crashing.',
          },
          {
            match: 'return 0',
            note: 'empty child: gain 0',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing below adds nothing, so 0 is the honest gain of an empty arm.',
          },
          {
            match: 'left := dfs(node.Left)',
            note: 'children first (post-order)',
            tone: 'green',
            role: 'recurse',
            why: "A room can only judge its bend after it hears both children's gains, so the left arm is asked first.",
          },
          {
            match: 'right := dfs(node.Right)',
            note: 'then the right arm',
            tone: 'green',
            role: 'recurse',
            why: 'Room 20 needs both numbers: 15 from the left, -7 from the right.',
          },
          {
            match: 'if left < 0 {',
            note: 'left arm costs coins?',
            tone: 'red',
            role: 'compare',
            why: 'A negative arm only loses coins, so the walk would rather not go there at all.',
          },
          {
            match: 'left = 0',
            note: 'drop it: count it as 0',
            tone: 'red',
            role: 'update',
            why: 'Counting a bad arm as 0 means skipping it, which is always allowed.',
          },
          {
            match: 'if right < 0 {',
            note: 'right arm costs coins?',
            tone: 'red',
            role: 'compare',
            why: "Room 20's right child -7 sends up -7, which would only lower any walk.",
          },
          {
            match: 'right = 0',
            note: 'drop a negative arm, like -7',
            tone: 'red',
            role: 'update',
            why: 'Room 20 now uses 15 and 0, not 15 and -7.',
          },
          {
            match: 'if node.Val+left+right > res {',
            note: 'bend here: 20 + 15 + 0 = 35',
            tone: 'orange',
            role: 'compare',
            why: 'A walk that turns at this room may be the best anywhere, so compare it with [[pink|res]].',
          },
          {
            match: 'res = node.Val + left + right',
            note: 'new best walk',
            tone: 'pink',
            role: 'update',
            why: 'The best bend is kept outside the recursion because it never goes up to a parent.',
          },
          {
            match: 'if left > right {',
            note: 'which arm is richer?',
            tone: 'green',
            role: 'compare',
            why: 'A walk that goes on to the parent can only bring one arm, so pick the better one.',
          },
          {
            match: 'return node.Val + left',
            note: 'send up the bigger arm: 20 + 15',
            tone: 'green',
            role: 'result',
            why: "Room 20's left gain 15 beats 0, so it sends 35 up: the most a parent's walk can collect through it.",
          },
          {
            match: 'return node.Val + right',
            note: 'right richer (or tie): -10 + 35',
            tone: 'green',
            role: 'result',
            why: "Room -10's right gain 35 beats 9, so it sends 25 up; a tie lands here too, with the same total.",
          },
          {
            match: 'dfs(root)',
            note: 'walk the whole tree',
            tone: 'green',
            role: 'recurse',
            why: 'We only need the side effect on res; the gain the top room sends up is thrown away.',
          },
          {
            match: 'return res',
            note: 'the best bend anywhere: 35',
            tone: 'pink',
            role: 'result',
            why: 'The answer is the best bend, 15 – 20, which never touches the top room.',
          },
        ],
        cost: {
          time: 'every room visited once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
