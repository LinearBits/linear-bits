import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [5, 1, 2, 3, 6, null, 4, 7], startValue 7, destValue 6 → "UUR".
 * (5 on top; 1 and 2 under it; 3 and 6 under 1; 4 is 2's right child; 7 is 3's left child.)
 * Instrumented catalog solution:
 *   findPath 7: at 5 "" → at 1 "L" → at 3 "LL" → at 7 "LLL" found.      sp = LLL
 *   findPath 6: at 5 "" → 1 "L" → 3 "LL" → 7 "LLL"; 7's left nil (LLLL), switch to R (LLLR) nil,
 *               pop → "LLL"; 3: switch to R (LLR) nil, pop → "LL"; 1: switch to R → at 6 "LR" found.
 *                                                                       dp = LR
 *   common prefix: i = 0 L == L → i = 1; L != R → stop. i = 1.
 *   3 - 1 = 2 × U, then dp[1:] = R → "UUR".  (Route 7 → 3 → 1 → 6.)
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 6 },
    { id: '1', x: 28, y: 34 },
    { id: '2', x: 72, y: 34 },
    { id: '3', x: 16, y: 62 },
    { id: '6', x: 40, y: 62 },
    { id: '4', x: 86, y: 62 },
    { id: '7', x: 6, y: 90 },
  ],
  edges: [
    { from: '5', to: '1' },
    { from: '5', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '6' },
    { from: '2', to: '4' },
    { from: '3', to: '7' },
  ],
};

type Edge = NonNullable<GraphFrame['edges']>[number];
const bold = (from: string, to: string, tone: Edge['tone']): Edge => ({
  from,
  to,
  tone,
  style: 'bold',
});

const spec: ScribbleSpec = {
  itemId: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
  title: 'How Tree Directions work',
  kicker: 'A robot in a tree can only go Left, Right or Up. Write its shortest route',
  steps: [
    {
      id: 'story',
      label: 'The robot',
      title: 'Guide the robot from 7 to 6',
      tone: 'teal',
      body: [
        'A little robot lives in a tree of numbered rooms. It sits in room [[orange|7]] and wants to visit room [[green|6]].',
        'It knows three moves: **L** (down to the left child), **R** (down to the right child) and **U** (up to the parent). Write the shortest list of moves.',
      ],
      note: 'Every room has a different number from 1 to n, and start and destination are different rooms.',
      scene: {
        kind: 'story',
        headline: 'Tree [5, 1, 2, 3, 6, -, 4, 7]',
        props: [
          { icon: 'robot', label: 'Robot in 7', sub: 'the start', tone: 'orange' },
          { icon: 'tree', label: 'Room tree', sub: '7 rooms', tone: 'teal', badge: '7' },
          { icon: 'flag', label: 'Room 6', sub: 'the goal', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'L / R / U', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The answer is a string of L, R and U letters.',
      },
    },
    {
      id: 'obvious',
      label: 'Search from 7?',
      title: 'Search outward from room 7?',
      tone: 'pink',
      body: [
        'Room 7 does not know who its parent is. To search outward from it, you would first have to write down every room’s parent, then explore in all directions.',
        'But the **top room** knows the way down to everybody. Ask it for two routes instead.',
      ],
      note: 'Going down from the top only needs L and R. The U moves come later, for free.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to plan the trip',
        cards: [
          {
            title: 'Search from 7',
            lines: ['note every parent first', 'explore up and down', 'extra map of parents'],
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Ask the top',
            lines: ['top → 7: one route', 'top → 6: another', 'glue them together'],
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Both are O(n); only one needs no parent map.',
      },
    },
    {
      id: 'idea',
      label: 'Two routes, one fork',
      title: 'Both routes start the same way',
      tone: 'orange',
      body: [
        'From the top, room 7 is [[orange|L L L]] and room 6 is [[green|L R]]. Both begin with the same **L**: down to room 1, the place where the routes fork.',
        'So the robot climbs **U** from 7 up to the fork, once for every leftover letter of its own route, then follows the rest of 6’s route.',
      ],
      note: 'The fork is the lowest room that has both 7 and 6 below it.',
      scene: {
        ...tree,
        headline: 'Routes from the top room 5',
        frames: [
          {
            hint: 'Robot in 7 (orange), goal 6 (green).',
            nodes: { '7': 'current', '6': 'frontier' },
            tones: { '7': 'orange', '6': 'green' },
          },
          {
            hint: 'Top to 7: L, L, L. Top to 6: L, R. They share the first L, down to room 1.',
            nodes: { '7': 'current', '6': 'frontier', '1': 'visited', '5': 'visited' },
            tones: { '7': 'orange', '6': 'green', '1': 'purple' },
            edges: [
              bold('5', '1', 'purple'),
              bold('1', '3', 'orange'),
              bold('3', '7', 'orange'),
              bold('1', '6', 'green'),
            ],
            board: [
              { label: 'to 7', value: 'L L L', tone: 'orange' },
              { label: 'to 6', value: 'L R', tone: 'green' },
              { label: 'shared', value: 'L', tone: 'purple' },
            ],
          },
          {
            hint: 'Drop the shared L. Two leftover letters for 7 become U, U; 6 still needs R.',
            nodes: { '7': 'current', '6': 'frontier', '1': 'visited' },
            tones: { '7': 'orange', '6': 'green', '1': 'purple' },
            tags: { '7': 'U', '3': 'U', '1': 'R' },
            edges: [bold('1', '3', 'orange'), bold('3', '7', 'orange'), bold('1', '6', 'green')],
            say: { text: '2 leftover letters → U U, then R', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'find-start',
      label: 'Route to 7',
      title: 'Find the route from the top to 7',
      tone: 'blue',
      body: [
        'findPath walks down from the top. Before going left it writes **L**; if the left side has no 7, it changes that letter to **R** and tries the right side.',
        'This time the left side works at every room: L, L, L.',
      ],
      note: 'The letters live in one shared list, sp. They are the route so far.',
      scene: {
        ...tree,
        headline: 'Looking for room 7',
        frames: [
          {
            hint: 'Start at the top room 5. Not 7. The route is empty.',
            nodes: { '5': 'current', '7': 'frontier' },
            tones: { '7': 'orange' },
            board: [{ label: 'sp', value: '(empty)', tone: 'orange' }],
          },
          {
            hint: 'Write L and go to room 1. Not 7 yet.',
            nodes: { '5': 'visited', '1': 'current', '7': 'frontier' },
            tones: { '7': 'orange' },
            edges: [bold('5', '1', 'orange')],
            board: [{ label: 'sp', value: 'L', tone: 'orange' }],
          },
          {
            hint: 'Write L and go to room 3. Not 7 yet.',
            nodes: { '5': 'visited', '1': 'visited', '3': 'current', '7': 'frontier' },
            tones: { '7': 'orange' },
            edges: [bold('5', '1', 'orange'), bold('1', '3', 'orange')],
            board: [{ label: 'sp', value: 'L L', tone: 'orange' }],
          },
          {
            hint: 'Write L and go to room 7. Found it! The route is L L L.',
            nodes: { '5': 'visited', '1': 'visited', '3': 'visited', '7': 'current' },
            tones: { '7': 'orange' },
            edges: [bold('5', '1', 'orange'), bold('1', '3', 'orange'), bold('3', '7', 'orange')],
            board: [{ label: 'sp', value: 'L L L', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'find-dest',
      label: 'Route to 6',
      title: 'Find the route to 6: back up, try R',
      tone: 'green',
      body: [
        'The same walk looks for 6. It first goes left, left, left, all the way to 7, and finds nothing there.',
        'At a dead end it **rubs out** the last letter and backs up; one room up it swaps L for **R** and tries the right side.',
      ],
      note: 'Left is always tried first, so dead ends on the left are explored before the right.',
      scene: {
        ...tree,
        headline: 'Looking for room 6',
        frames: [
          {
            hint: 'Start at the top room 5 again, with an empty route.',
            nodes: { '5': 'current', '6': 'frontier' },
            tones: { '6': 'green' },
            board: [{ label: 'dp', value: '(empty)', tone: 'green' }],
          },
          {
            hint: 'Left, left, left: L L L reaches room 7. Not 6.',
            nodes: {
              '5': 'visited',
              '1': 'visited',
              '3': 'visited',
              '7': 'current',
              '6': 'frontier',
            },
            tones: { '6': 'green' },
            edges: [bold('5', '1', 'green'), bold('1', '3', 'green'), bold('3', '7', 'green')],
            board: [{ label: 'dp', value: 'L L L', tone: 'green' }],
          },
          {
            hint: '7 is a dead end: its L and R tries find nothing. Back at 3, swap its L for R.',
            nodes: { '5': 'visited', '1': 'visited', '3': 'current', '7': 'dim', '6': 'frontier' },
            tones: { '6': 'green', '7': 'red' },
            edges: [
              bold('5', '1', 'green'),
              bold('1', '3', 'green'),
              { from: '3', to: '7', tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'dp', value: 'L L R', tone: 'green' }],
          },
          {
            hint: '3 has no right child either: rub out the R. Back at 1, swap its L for R.',
            nodes: { '5': 'visited', '1': 'current', '3': 'dim', '7': 'dim', '6': 'frontier' },
            tones: { '6': 'green', '3': 'red', '7': 'red' },
            edges: [bold('5', '1', 'green'), { from: '1', to: '3', tone: 'red', style: 'cross' }],
            board: [{ label: 'dp', value: 'L R', tone: 'green' }],
          },
          {
            hint: 'Go right from 1: room 6! The route is L R.',
            nodes: { '5': 'visited', '1': 'visited', '3': 'dim', '7': 'dim', '6': 'current' },
            tones: { '6': 'green' },
            edges: [bold('5', '1', 'green'), bold('1', '6', 'green')],
            board: [{ label: 'dp', value: 'L R', tone: 'green' }],
            say: { text: 'L then R: down to 1, then right to 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'glue',
      label: 'Glue the routes',
      title: 'Skip the shared start, then glue',
      tone: 'purple',
      body: [
        'Line the two routes up. Move [[purple|i]] along while the letters match: that is the shared trip down to the fork.',
        'Every letter of sp after i becomes a [[orange|U]] (climb back up). Then copy dp from i on.',
      ],
      note: 'If one room sits above the other, a whole route is shared and only U letters or only L/R letters are left.',
      scene: {
        kind: 'array',
        headline: 'sp, dp and the route',
        rows: [
          { label: 'sp (to 7)', values: ['L', 'L', 'L'] },
          { label: 'dp (to 6)', values: ['L', 'R'] },
          { label: 'route', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'i starts at 0, at the first letter of both routes.',
            pointers: [{ row: 1, at: 0, label: 'i', tone: 'purple' }],
          },
          {
            hint: 'sp[0] = L and dp[0] = L: same move. i moves on to 1.',
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'purple', label: 'same' }],
            pointers: [{ row: 1, at: 1, label: 'i', tone: 'purple' }],
          },
          {
            hint: 'sp[1] = L but dp[1] = R: the routes fork. Stop at i = 1; the shared L is skipped.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            pointers: [{ row: 1, at: 1, label: 'i', tone: 'purple' }],
            board: [{ label: 'i', value: '1', tone: 'purple' }],
          },
          {
            hint: 'sp has 2 letters after i: write U, U.',
            values: [
              ['L', 'L', 'L'],
              ['L', 'R'],
              ['U', 'U', ''],
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { row: 2, from: 0, to: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'U count', value: '3 − 1 = 2', tone: 'orange' }],
          },
          {
            hint: 'Then copy dp from i on: R. The route is U U R.',
            values: [
              ['L', 'L', 'L'],
              ['L', 'R'],
              ['U', 'U', 'R'],
            ],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, to: 1, tone: 'orange', style: 'fill' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [1, 1], to: [2, 2], tone: 'green', label: 'copy' }],
            board: [{ label: 'route', value: 'UUR', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The robot’s route: U U R',
      tone: 'pink',
      body: [
        'getDirections gives **"UUR"**: up from 7 to 3, up from 3 to 1, then right from 1 to 6.',
        'Three moves, and no room is visited twice. That is the shortest trip.',
      ],
      note: 'Room 1 is the fork: the robot never needs to climb all the way to the top.',
      scene: {
        ...tree,
        headline: 'Route 7 → 3 → 1 → 6',
        frames: [
          {
            hint: 'Tags = the move made in each room: U from 7, U from 3, R from 1.',
            nodes: { '7': 'current', '3': 'visited', '1': 'visited', '6': 'done' },
            tones: { '7': 'orange', '1': 'purple', '6': 'green' },
            tags: { '7': 'U', '3': 'U', '1': 'R', '6': 'goal' },
            edges: [bold('3', '7', 'orange'), bold('1', '3', 'orange'), bold('1', '6', 'green')],
            board: [
              { label: 'moves', value: '3' },
              { label: 'answer', value: '"UUR"', tone: 'pink' },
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
        'findPath writes L, tries left, swaps to R, tries right, and rubs the letter out on a dead end. Two calls give sp and dp; a loop skips their shared start; U letters and the rest of dp make the answer.',
      ],
      note: 'The route is a byte slice shared by every call, passed as a pointer so all calls edit the same letters.',
      scene: {
        kind: 'code',
        code: "import \"strings\"\n\ntype TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc getDirections(root *TreeNode, startValue int, destValue int) string {\n\tvar findPath func(node *TreeNode, val int, path *[]byte) bool\n\tfindPath = func(node *TreeNode, val int, path *[]byte) bool {\n\t\tif node == nil {\n\t\t\treturn false\n\t\t}\n\t\tif node.Val == val {\n\t\t\treturn true\n\t\t}\n\t\t*path = append(*path, 'L')\n\t\tif findPath(node.Left, val, path) {\n\t\t\treturn true\n\t\t}\n\t\t(*path)[len(*path)-1] = 'R'\n\t\tif findPath(node.Right, val, path) {\n\t\t\treturn true\n\t\t}\n\t\t*path = (*path)[:len(*path)-1]\n\t\treturn false\n\t}\n\tvar sp, dp []byte\n\tfindPath(root, startValue, &sp)\n\tfindPath(root, destValue, &dp)\n\ti := 0\n\tfor i < len(sp) && i < len(dp) && sp[i] == dp[i] {\n\t\ti++\n\t}\n\tvar sb strings.Builder\n\tfor k := i; k < len(sp); k++ {\n\t\tsb.WriteByte('U')\n\t}\n\tsb.Write(dp[i:])\n\treturn sb.String()\n}\n",
        notes: [
          {
            match: 'var findPath func(node *TreeNode, val int, path *[]byte) bool',
            note: 'name the route finder',
            tone: 'blue',
            role: 'setup',
            why: 'Go needs the name declared before the finder can call itself.',
          },
          {
            match: 'findPath = func(node *TreeNode, val int, path *[]byte) bool {',
            note: 'route from the top to val',
            tone: 'blue',
            role: 'recurse',
            why: 'The top room knows the way down to everyone, so routes are found from there.',
          },
          {
            match: 'if node == nil {',
            note: 'walked off the tree?',
            tone: 'red',
            role: 'guard',
            why: "A missing room can't be the target.",
          },
          {
            match: 'return false',
            note: 'not down here',
            tone: 'red',
            role: 'result',
            why: 'Tells the caller to try another side.',
          },
          {
            match: 'if node.Val == val {',
            note: 'found the room: keep the route',
            tone: 'green',
            role: 'compare',
            why: 'The letters written so far are exactly the way down.',
          },
          {
            match: 'return true',
            note: 'stop: route complete',
            tone: 'green',
            role: 'result',
            why: 'For 7 the route is L, L, L.',
          },
          {
            match: "*path = append(*path, 'L')",
            note: 'try the left side: write L',
            tone: 'blue',
            role: 'push',
            why: 'The letter is written before going down, so it is on the route if the left side works.',
          },
          {
            match: 'if findPath(node.Left, val, path) {',
            note: 'is it on the left?',
            tone: 'blue',
            role: 'recurse',
            why: 'Search the left side first.',
          },
          {
            match: 'return true',
            note: 'found on the left',
            tone: 'blue',
            role: 'result',
            why: 'Keep the L and pass success up.',
          },
          {
            match: "(*path)[len(*path)-1] = 'R'",
            note: 'left failed: swap L for R',
            tone: 'blue',
            role: 'update',
            why: 'At room 1, looking for 6, the left side failed, so L becomes R.',
          },
          {
            match: 'if findPath(node.Right, val, path) {',
            note: 'is it on the right?',
            tone: 'blue',
            role: 'recurse',
            why: 'Search the right side next.',
          },
          {
            match: 'return true',
            note: 'found on the right',
            tone: 'blue',
            role: 'result',
            why: "Room 6 is room 1's right child: route L R.",
          },
          {
            match: '*path = (*path)[:len(*path)-1]',
            note: 'dead end: rub the letter out',
            tone: 'red',
            role: 'pop',
            why: "Neither side has it, so this room isn't on the route.",
          },
          {
            match: 'return false',
            note: 'not under this room',
            tone: 'red',
            role: 'result',
            why: 'The parent will try its other side.',
          },
          {
            match: 'var sp, dp []byte',
            note: 'the two routes',
            tone: 'orange',
            role: 'setup',
            why: 'One route from the top to the start, one to the goal.',
          },
          {
            match: 'findPath(root, startValue, &sp)',
            note: 'top → 7: L L L',
            tone: 'orange',
            role: 'recurse',
            why: "Room 7 doesn't know its parent, so ask the top room for its route.",
          },
          {
            match: 'findPath(root, destValue, &dp)',
            note: 'top → 6: L R',
            tone: 'green',
            role: 'recurse',
            why: "The same walk gives the goal's route.",
          },
          {
            match: 'i := 0',
            note: 'letters shared so far',
            tone: 'purple',
            role: 'setup',
            why: 'Both routes start the same way down to the fork.',
          },
          {
            match: 'for i < len(sp) && i < len(dp) && sp[i] == dp[i] {',
            note: 'skip the shared start (i = 1)',
            tone: 'purple',
            role: 'loop',
            why: 'The shared letters lead to the fork, room 1; the robot never walks them.',
          },
          {
            match: 'i++',
            note: 'one more shared letter',
            tone: 'purple',
            role: 'update',
            why: 'L matches L, then L vs R stops it.',
          },
          {
            match: 'var sb strings.Builder',
            note: "the robot's moves",
            tone: 'orange',
            role: 'setup',
            why: 'Moves are written one by one.',
          },
          {
            match: 'for k := i; k < len(sp); k++ {',
            note: 'each leftover letter of sp',
            tone: 'orange',
            role: 'loop',
            why: 'Every step down from the fork to 7 must be climbed back up.',
          },
          {
            match: "sb.WriteByte('U')",
            note: 'one U per leftover letter of sp',
            tone: 'orange',
            role: 'push',
            why: 'Two leftover letters, so U U.',
          },
          {
            match: 'sb.Write(dp[i:])',
            note: 'then the rest of dp: R',
            tone: 'green',
            role: 'push',
            why: "From the fork, follow the goal's route the rest of the way.",
          },
          {
            match: 'return sb.String()',
            note: '"UUR"',
            tone: 'pink',
            role: 'result',
            why: 'Up to 3, up to 1, right to 6: the shortest trip.',
          },
        ],
        cost: {
          time: 'two walks over the tree → O(n)',
          space: 'the routes and the recursion → O(h)',
        },
      },
    },
  ],
};

export default spec;
