import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p = 5, q = 0 → 3.
 *   3 on top; 5 and 1 under it; 6, 2 under 5; 0, 8 under 1; 7, 4 under 2.
 * Instrumented catalog solution:
 *   findLCA(3): findLCA(5) → 5 (is p, returns at once)
 *               findLCA(1): findLCA(0) → 0 (is q); findLCA(8) → nil; → 0
 *               l = 5, r = 0, both set → LCA 3
 *   depth(3, 5): left 5 is the target → 0; 3 returns 1
 *   depth(3, 0): left side 5, 6, 2, 7, 4 all give -1; right 1: left 0 → 0;
 *                1 returns 1; 3 returns 2
 *   answer 1 + 2 = 3
 * Second case p = 5, q = 4: findLCA(3): l = 5 (early), r = nil (the 1 side has
 * neither) → LCA 5; depth(5, 5) = 0, depth(5, 4) = 2 (5 → 2 → 4) → 2.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 4 },
    { id: '5', x: 26, y: 32 },
    { id: '1', x: 74, y: 32 },
    { id: '6', x: 10, y: 62 },
    { id: '2', x: 38, y: 62 },
    { id: '0', x: 62, y: 62 },
    { id: '8', x: 90, y: 62 },
    { id: '7', x: 28, y: 94 },
    { id: '4', x: 48, y: 94 },
  ],
  edges: [
    { from: '3', to: '5' },
    { from: '3', to: '1' },
    { from: '5', to: '6' },
    { from: '5', to: '2' },
    { from: '1', to: '0' },
    { from: '1', to: '8' },
    { from: '2', to: '7' },
    { from: '2', to: '4' },
  ],
};

type Edge = NonNullable<GraphFrame['edges']>[number];
const bold = (from: string, to: string, tone: Edge['tone']): Edge => ({
  from,
  to,
  tone,
  style: 'bold',
});

const pq = {
  tones: { '5': 'blue', '0': 'pink' },
} as const;

const spec: ScribbleSpec = {
  itemId: 'prep-trees-find-distance-of-two-nodes',
  title: 'How Distance of Two Nodes works',
  kicker: 'Two friends in one treehouse: how many ladders apart are they?',
  steps: [
    {
      id: 'story',
      label: 'Ladders apart',
      title: 'How many ladders between two rooms?',
      tone: 'teal',
      body: [
        'A treehouse of rooms joined by ladders. Room [[teal|3]] is on top. Friend P lives in room [[blue|5]], friend Q in room [[pink|0]].',
        'How many ladders does P climb to reach Q? Each ladder is one **edge**, and the path can only go along ladders.',
      ],
      note: 'Every room has a different number, so “room 5” means exactly one room. Here the answer is 3: 5 → 3 → 1 → 0.',
      scene: {
        kind: 'story',
        headline: 'Count the ladders from P to Q',
        props: [
          { icon: 'tree', label: 'Treehouse', sub: '9 rooms, ladders', tone: 'teal', badge: '9' },
          { icon: 'person', label: 'P in room 5', sub: 'starts here', tone: 'blue' },
          { icon: 'person', label: 'Q in room 0', sub: 'wants a visit', tone: 'pink' },
        ],
        arrows: [{ from: 1, to: 2, label: 'ladders?', tone: 'faint', dashed: true }],
        footer: 'A path in a tree goes up to a fork, then down.',
      },
    },
    {
      id: 'two-ways',
      label: 'Map or fork',
      title: 'Make a map, or find the fork?',
      tone: 'pink',
      body: [
        'One idea: write down every room’s parent so you can walk up as well as down, then spread out from P until you reach Q. That needs a [[red|whole extra map]].',
        'Smarter: any tree path climbs up to **one** fork room, then goes down. Find that fork, the lowest common ancestor (LCA), then count down from it to each friend.',
      ],
      note: 'Distance = ladders from the fork down to P + ladders from the fork down to Q.',
      scene: {
        kind: 'cards',
        headline: 'Walk anywhere, or walk to the fork?',
        cards: [
          {
            title: 'Parent map',
            lines: ['note every parent', 'spread out from P', 'until Q is reached'],
            value: '+n map',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Fork + depths',
            lines: ['find the fork (LCA)', 'count down to P', 'count down to Q'],
            value: 'no map',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'fork',
      label: 'The fork',
      title: 'Up to the fork, down to the friend',
      tone: 'orange',
      body: [
        'P’s path to Q climbs from 5 up to [[orange|3]], then goes down 3 → 1 → 0. Room 3 is the lowest room that has both friends under it: the fork.',
        'So the answer splits in two: depth of 5 under 3 (1 ladder) plus depth of 0 under 3 (2 ladders).',
      ],
      note: 'Tags show how many ladders each friend is below the fork.',
      scene: {
        ...tree,
        headline: 'Distance = down to P + down to Q',
        frames: [
          {
            hint: 'The path 5 → 3 → 1 → 0. The highest room on it, 3, is the fork.',
            nodes: { '3': 'current', '5': 'done', '1': 'visited', '0': 'done' },
            tones: { '3': 'orange', '5': 'blue', '1': 'yellow', '0': 'pink' },
            tags: { '3': 'fork', '5': 'P', '0': 'Q' },
            edges: [bold('3', '5', 'blue'), bold('3', '1', 'pink'), bold('1', '0', 'pink')],
          },
          {
            hint: 'From the fork: 1 ladder down to P, 2 ladders down to Q.',
            nodes: { '3': 'current', '5': 'done', '1': 'visited', '0': 'done' },
            tones: { '3': 'orange', '5': 'blue', '1': 'yellow', '0': 'pink' },
            tags: { '3': 'fork', '5': '1', '1': '1', '0': '2' },
            edges: [bold('3', '5', 'blue'), bold('3', '1', 'pink'), bold('1', '0', 'pink')],
            say: { text: '1 + 2 = 3 ladders', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'find-fork',
      label: 'Finding the fork',
      title: 'Ask each side: did you see a friend?',
      tone: 'blue',
      body: [
        'findLCA(room) asks: is this room P or Q? Then report it at once. Otherwise ask the left side and the right side.',
        'If **both** sides report a friend, this room is the fork. If only one side does, pass its answer up. Tags show what each call returns.',
      ],
      note: 'A call that finds P stops right there: it never looks at the rooms below P.',
      scene: {
        ...tree,
        headline: 'Tags: what findLCA returns',
        frames: [
          {
            hint: 'findLCA(3): 3 is neither friend. Ask its left side first.',
            nodes: { '3': 'current' },
            tones: { '3': 'orange', ...pq.tones },
          },
          {
            hint: 'findLCA(5): 5 is P! Return 5 at once. Rooms 6, 2, 7, 4 are never visited.',
            nodes: {
              '3': 'visited',
              '5': 'current',
              '6': 'dim',
              '2': 'dim',
              '7': 'dim',
              '4': 'dim',
            },
            tones: { '3': 'orange', ...pq.tones },
            tags: { '5': '5' },
            edges: [bold('3', '5', 'blue')],
          },
          {
            hint: 'Now 3’s right side: findLCA(1) asks its left, findLCA(0). 0 is Q: return 0.',
            nodes: {
              '3': 'visited',
              '5': 'done',
              '1': 'visited',
              '0': 'current',
              '6': 'dim',
              '2': 'dim',
              '7': 'dim',
              '4': 'dim',
            },
            tones: { '3': 'orange', '1': 'yellow', ...pq.tones },
            tags: { '5': '5', '0': '0' },
            edges: [bold('1', '0', 'pink')],
          },
          {
            hint: 'findLCA(8): no friend below it, so nil. Only 1’s left saw a friend: 1 passes 0 up.',
            nodes: {
              '3': 'visited',
              '5': 'done',
              '1': 'current',
              '0': 'done',
              '8': 'done',
              '6': 'dim',
              '2': 'dim',
              '7': 'dim',
              '4': 'dim',
            },
            tones: { '3': 'orange', '1': 'yellow', '8': 'red', ...pq.tones },
            tags: { '5': '5', '0': '0', '8': 'nil', '1': '0' },
            edges: [bold('3', '1', 'pink'), bold('1', '0', 'pink')],
          },
          {
            hint: 'Back at 3: the left said 5, the right said 0. Both sides saw a friend, so 3 is the fork.',
            nodes: {
              '3': 'current',
              '5': 'done',
              '1': 'done',
              '0': 'done',
              '6': 'dim',
              '2': 'dim',
              '7': 'dim',
              '4': 'dim',
            },
            tones: { '3': 'orange', '1': 'yellow', ...pq.tones },
            tags: { '5': '5', '1': '0', '3': 'fork' },
            edges: [bold('3', '5', 'blue'), bold('3', '1', 'pink'), bold('1', '0', 'pink')],
            board: [{ label: 'lca', value: '3', tone: 'orange' }],
            say: { text: 'l = 5 and r = 0: the fork is 3', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'depths',
      label: 'Count down',
      title: 'Count the ladders down from the fork',
      tone: 'purple',
      body: [
        'depth(room, target) searches below the room. The target itself says 0. A room that finds it on one side says that side’s answer + 1. A side without it says [[red|−1]], “not here”.',
      ],
      note: 'depth tries the left side first, so finding Q makes it search all of 5’s side before turning right.',
      scene: {
        ...tree,
        headline: 'Tags: what depth returns',
        frames: [
          {
            hint: 'depth(3, P): 3’s left is 5, the target: 0. So 3 says 0 + 1 = 1.',
            nodes: { '3': 'current', '5': 'done' },
            tones: { '3': 'orange', ...pq.tones },
            tags: { '5': '0', '3': '1' },
            edges: [bold('3', '5', 'blue')],
            board: [{ label: 'depth(P)', value: '1', tone: 'blue' }],
          },
          {
            hint: 'depth(3, Q): search the left side first. 5, 6, 2, 7, 4 hold no Q: all say −1.',
            nodes: { '3': 'current', '5': 'dim', '6': 'dim', '2': 'dim', '7': 'dim', '4': 'dim' },
            tones: {
              '3': 'orange',
              '5': 'red',
              '6': 'red',
              '2': 'red',
              '7': 'red',
              '4': 'red',
              '0': 'pink',
            },
            tags: { '5': '-1', '6': '-1', '2': '-1', '7': '-1', '4': '-1' },
            board: [
              { label: 'depth(P)', value: '1', tone: 'blue' },
              { label: 'left side', value: '-1', tone: 'red' },
            ],
          },
          {
            hint: 'Then the right: 1’s left is 0, the target: 0. 1 says 1, and 3 says 1 + 1 = 2.',
            nodes: { '3': 'current', '1': 'visited', '0': 'done' },
            tones: { '3': 'orange', '1': 'yellow', '5': 'blue', '0': 'pink' },
            tags: { '0': '0', '1': '1', '3': '2' },
            edges: [bold('3', '1', 'pink'), bold('1', '0', 'pink')],
            board: [
              { label: 'depth(P)', value: '1', tone: 'blue' },
              { label: 'depth(Q)', value: '2', tone: 'pink' },
            ],
            say: { text: '1 + 2 = 3', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Three ladders',
      title: 'P climbs 3 ladders to Q',
      tone: 'green',
      body: [
        'Up one ladder from 5 to the fork 3, then down two ladders, 3 → 1 → 0. [[green|1 + 2 = 3]].',
      ],
      note: 'findDistanceOfTwoNodes returns 3.',
      scene: {
        ...tree,
        headline: '5 → 3 → 1 → 0',
        frames: [
          {
            hint: 'Tags count the ladders walked so far: 0 at P, 1 at the fork, 3 at Q.',
            nodes: { '3': 'current', '5': 'done', '1': 'visited', '0': 'done' },
            tones: { '3': 'orange', '5': 'blue', '1': 'yellow', '0': 'pink' },
            tags: { '5': 'P 0', '3': '1', '1': '2', '0': 'Q 3' },
            edges: [bold('3', '5', 'green'), bold('3', '1', 'green'), bold('1', '0', 'green')],
            board: [{ label: 'distance', value: '3', tone: 'green' }],
            say: { text: '3 ladders from P to Q', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'one-above',
      label: 'P above Q',
      title: 'When one friend lives above the other',
      tone: 'yellow',
      body: [
        'Now Q lives in room [[pink|4]], under P’s room 5. findLCA(5) stops at once (5 is P), and the 1 side has no friend, so the fork is **5 itself**.',
        'Then depth(5, P) = 0 and depth(5, Q) = 2. Distance 0 + 2 = 2.',
      ],
      note: 'The early return is right here: if P is above Q, P is the fork, so nothing below P needs searching.',
      scene: {
        ...tree,
        headline: 'p = 5, q = 4',
        frames: [
          {
            hint: 'findLCA(3): left says 5 (P, early stop); the 1 side says nil. So the fork is 5.',
            nodes: {
              '3': 'visited',
              '5': 'current',
              '1': 'done',
              '0': 'done',
              '8': 'done',
              '6': 'dim',
              '2': 'dim',
              '7': 'dim',
              '4': 'done',
            },
            tones: { '5': 'blue', '4': 'pink', '1': 'red', '0': 'red', '8': 'red' },
            tags: { '5': 'fork', '1': 'nil', '0': 'nil', '8': 'nil', '4': 'Q' },
            edges: [bold('3', '5', 'blue')],
          },
          {
            hint: 'depth(5, Q): 6 says −1. At 2: 7 says −1, 4 says 0, so 2 says 1 and 5 says 2.',
            nodes: { '5': 'current', '6': 'dim', '2': 'visited', '7': 'dim', '4': 'done' },
            tones: { '5': 'blue', '6': 'red', '2': 'yellow', '7': 'red', '4': 'pink' },
            tags: { '5': '2', '6': '-1', '2': '1', '7': '-1', '4': '0' },
            edges: [bold('5', '2', 'pink'), bold('2', '4', 'pink')],
            board: [
              { label: 'depth(P)', value: '0', tone: 'blue' },
              { label: 'depth(Q)', value: '2', tone: 'pink' },
              { label: 'distance', value: '2', tone: 'green' },
            ],
            say: { text: '0 + 2 = 2', tone: 'yellow' },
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
        'Three small pieces: findLCA finds the fork, depth counts ladders down from it, and the top function adds the two depths.',
      ],
      note: 'Rooms are compared by pointer (root == p), which is fine because values are unique.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc findDistanceOfTwoNodes(root, p, q *TreeNode) int {\n\tlca := findLCA(root, p, q)\n\treturn depth(lca, p) + depth(lca, q)\n}\n\nfunc findLCA(root, p, q *TreeNode) *TreeNode {\n\tif root == nil || root == p || root == q {\n\t\treturn root\n\t}\n\tl := findLCA(root.Left, p, q)\n\tr := findLCA(root.Right, p, q)\n\tif l != nil && r != nil {\n\t\treturn root\n\t}\n\tif l != nil {\n\t\treturn l\n\t}\n\treturn r\n}\n\nfunc depth(root, target *TreeNode) int {\n\tif root == nil {\n\t\treturn -1\n\t}\n\tif root == target {\n\t\treturn 0\n\t}\n\td := depth(root.Left, target)\n\tif d >= 0 {\n\t\treturn d + 1\n\t}\n\td = depth(root.Right, target)\n\tif d >= 0 {\n\t\treturn d + 1\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'lca := findLCA(root, p, q)',
            note: 'find the fork: 3',
            tone: 'orange',
            role: 'recurse',
            why: 'Every tree path climbs to one fork room then goes down, so find that fork first.',
          },
          {
            match: 'return depth(lca, p) + depth(lca, q)',
            note: '1 + 2 = 3 ladders',
            tone: 'green',
            role: 'result',
            why: 'Ladders up from P to the fork plus ladders down to Q is the whole path.',
          },
          {
            match: 'if root == nil || root == p || root == q {',
            note: 'a friend: report it at once',
            tone: 'blue',
            role: 'guard',
            why: 'Finding a friend (or nothing) ends this search; if the other friend hides below, this room is the fork anyway.',
          },
          {
            match: 'return root',
            note: 'report P, Q, or nil',
            tone: 'blue',
            role: 'result',
            why: 'Room 5 is P, so it reports 5 without looking further down.',
          },
          {
            match: 'l := findLCA(root.Left, p, q)',
            note: 'ask the left side',
            tone: 'blue',
            role: 'recurse',
            why: 'The fork test needs to know whether each side holds a friend.',
          },
          {
            match: 'r := findLCA(root.Right, p, q)',
            note: 'ask the right side',
            tone: 'blue',
            role: 'recurse',
            why: 'At room 3 the left says 5 and the right says 0.',
          },
          {
            match: 'if l != nil && r != nil {',
            note: 'both sides saw a friend: fork',
            tone: 'orange',
            role: 'compare',
            why: 'Friends on both sides means the path must turn here: 3 is the lowest such room.',
          },
          {
            match: 'return root',
            note: 'this room is the fork',
            tone: 'orange',
            role: 'result',
            why: 'Room 3 reports itself as the LCA.',
          },
          {
            match: 'if l != nil {',
            note: 'only the left saw one?',
            tone: 'yellow',
            role: 'branch',
            why: 'With one side empty, whatever that side found is the best answer so far.',
          },
          {
            match: 'return l',
            note: 'one side only: pass it up',
            tone: 'yellow',
            role: 'result',
            why: "Room 1's left said 0, so room 1 passes 0 up to 3.",
          },
          {
            match: 'return r',
            note: "else pass up the right's answer",
            tone: 'yellow',
            role: 'result',
            why: "The right's answer may be a friend, the fork, or nil if neither side had one.",
          },
          {
            match: 'if root == nil {',
            note: 'fell off the tree?',
            tone: 'red',
            role: 'guard',
            why: 'Searching past a leaf means the target is not on this side.',
          },
          {
            match: 'return -1',
            note: 'nothing here: −1',
            tone: 'red',
            role: 'result',
            why: '-1 means "not here", which can\'t be confused with a real depth of 0.',
          },
          {
            match: 'if root == target {',
            note: 'is this the friend?',
            tone: 'pink',
            role: 'compare',
            why: 'The search stops at the target room.',
          },
          {
            match: 'return 0',
            note: 'the target itself: 0',
            tone: 'pink',
            role: 'result',
            why: 'Zero ladders from the target to itself; each room above adds one.',
          },
          {
            match: 'd := depth(root.Left, target)',
            note: 'look on the left first',
            tone: 'purple',
            role: 'recurse',
            why: 'The target is below on one side or the other.',
          },
          {
            match: 'if d >= 0 {',
            note: 'found on the left?',
            tone: 'purple',
            role: 'compare',
            why: "A real depth is 0 or more; -1 means the left side doesn't have it.",
          },
          {
            match: 'return d + 1',
            note: 'found below: one more ladder',
            tone: 'purple',
            role: 'result',
            why: 'From the fork 3, 5 is found on the left at 0, so 3 says 1.',
          },
          {
            match: 'd = depth(root.Right, target)',
            note: 'else look on the right',
            tone: 'purple',
            role: 'recurse',
            why: 'Only searched when the left side came back empty.',
          },
          {
            match: 'if d >= 0 {',
            note: 'found on the right?',
            tone: 'purple',
            role: 'compare',
            why: "For Q = 0, room 3's left gives -1 but the right gives 1.",
          },
          {
            match: 'return d + 1',
            note: 'one more ladder: 3 says 2',
            tone: 'purple',
            role: 'result',
            why: 'Room 1 found 0 at depth 0, says 1; room 3 adds one more for 2.',
          },
          {
            match: 'return -1',
            note: 'neither side has it',
            tone: 'red',
            role: 'result',
            why: 'The parent then tries its other side.',
          },
        ],
        cost: {
          time: 'findLCA + two depth searches, each O(n) → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
