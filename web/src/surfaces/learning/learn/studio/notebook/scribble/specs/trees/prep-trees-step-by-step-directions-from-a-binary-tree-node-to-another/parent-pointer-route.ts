import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [5, 1, 2, 3, 6, null, 4, 7], startValue 7, destValue 6 → "UUR".
 * (5 on top; 1 and 2 under it; 3 and 6 under 1; 4 is 2's right child; 7 is 3's left child.)
 * Instrumented parent-pointer variant:
 *   stack walk (pop → notes written; stack after):
 *     start [5]
 *     pop 5 → 1: up 5 via L, 2: up 5 via R     [1 2]
 *     pop 2 → 4: up 2 via R                    [1 4]
 *     pop 4 → nothing                          [1]
 *     pop 1 → 3: up 1 via L, 6: up 1 via R     [3 6]
 *     pop 6 → nothing                          [3]
 *     pop 3 → 7: up 3 via L                    [7]
 *     pop 7 → nothing                          []
 *   climb from 7, marking steps: 7:0, 3:1, 1:2, 5:3.
 *   climb from 6: 6 unmarked → down "R", up to 1; 1 marked (2 steps) → stop.
 *   result: 2 × U, then down read backwards ("R") → "UUR".
 * Up arrows (parent pointers) are hidden one-way edges child → parent.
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

/** Child → parent, in the order the stack walk writes them down. */
const UP: [string, string][] = [
  ['1', '5'],
  ['2', '5'],
  ['4', '2'],
  ['3', '1'],
  ['6', '1'],
  ['7', '3'],
];
const LETTER: Record<string, string> = {
  '1': 'L',
  '2': 'R',
  '4': 'R',
  '3': 'L',
  '6': 'R',
  '7': 'L',
};

const withUp: Omit<GraphScene, 'frames' | 'headline'> = {
  ...tree,
  edges: [...tree.edges, ...UP.map(([from, to]) => ({ from, to, hidden: true, directed: true }))],
};

type Edge = NonNullable<GraphFrame['edges']>[number];
const up = (from: string, to: string): Edge => ({ from, to, tone: 'purple', style: 'dashed' });
const climb = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });
const allUp = (except: string[] = []): Edge[] =>
  UP.filter(([from]) => !except.includes(from)).map(([from, to]) => up(from, to));

/** Stack-walk frame: `popped` rooms so far (last = current), first `known` up arrows written. */
function pop(
  hint: string,
  popped: string[],
  known: number,
  stack: string[],
  wrote: string,
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  popped.forEach((id, i) => {
    nodes[id] = i === popped.length - 1 ? 'current' : 'visited';
  });
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const [from] of UP.slice(0, known)) tags[from] = LETTER[from] ?? '';
  return {
    hint,
    nodes,
    tags,
    edges: UP.slice(0, known).map(([from, to]) => up(from, to)),
    strip: { label: 'stack', items: stack },
    board: [
      { label: 'pop', value: popped.at(-1) ?? '-', tone: 'blue' },
      { label: 'wrote', value: wrote, tone: 'purple' },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
  solution: {
    approachId: 'parent-pointer-route',
    label: 'Parent-pointer route',
    file: 'variants/parent-pointer-route.go',
  },
  title: 'Tree Directions by climbing up',
  kicker: 'Teach every room where its parent is, then climb from both ends until they meet',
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
        footer: 'This time: first teach every room where its parent is.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask the top, or climb from below?',
      tone: 'pink',
      body: [
        'The main way asks the top room for two routes (top → 7 and top → 6), skips the part they share, and glues the rest together.',
        'This way first walks the whole tree once and writes a [[purple|parent note]] in every room: who is above me, and was I its L or R? Then it climbs from 7 to the top, marking each room, and from 6 up to the first marked room.',
      ],
      note: 'Both are O(n) time. The notes cost memory for every room, where the main way only keeps two routes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to plan the trip',
        cards: [
          {
            title: 'Ask the top',
            lines: ['top → 7 and top → 6', 'skip the shared start', 'the main way'],
            value: 'O(h) extra',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Parent notes',
            lines: ['note every room’s parent', 'climb up from 7 and 6', 'meet at the fork'],
            value: 'O(n) extra',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the parent notes.',
      },
    },
    {
      id: 'idea',
      label: 'Up arrows',
      title: 'Every room knows the way up',
      tone: 'orange',
      body: [
        'Give each room an [[purple|up arrow]] to its parent, and a letter: **L** if it is its parent’s left child, **R** if it is the right one.',
        'Now the robot can climb from anywhere. The fork is the first room on 6’s climb that is also on 7’s climb: there, both trips meet.',
      ],
      note: 'The top room 5 has no parent, so it gets no arrow.',
      scene: {
        ...withUp,
        headline: 'Tags = the letter into each room',
        frames: [
          {
            hint: 'Robot in 7 (orange), goal 6 (green). Rooms only know their children.',
            nodes: { '7': 'current', '6': 'frontier' },
            tones: { '7': 'orange', '6': 'green' },
          },
          {
            hint: 'Add the up arrows. Tags: 7 is 3’s L child, 6 is 1’s R child, and so on.',
            nodes: { '7': 'current', '6': 'frontier' },
            tones: { '7': 'orange', '6': 'green' },
            tags: LETTER,
            edges: allUp(),
          },
          {
            hint: '7’s climb passes 3, 1 and 5. 6’s climb reaches 1 at once: room 1 is the fork.',
            nodes: { '7': 'current', '6': 'frontier', '1': 'visited' },
            tones: { '7': 'orange', '6': 'green', '1': 'purple' },
            edges: [climb('7', '3'), climb('3', '1'), climb('1', '5'), climb('6', '1')],
            say: { text: 'up 2 from 7, then down R to 6', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'notes',
      label: 'Write the notes',
      title: 'Visit every room, note its parent',
      tone: 'blue',
      body: [
        'A [[blue|stack]] of rooms to visit starts with the top. Pop a room; for each child, write the child’s parent note (arrow and letter) and push the child.',
        'The left child is pushed first, so the right child sits on top and is popped first.',
      ],
      note: 'A third map turns a number into its room, so 7 and 6 can be found at the end.',
      scene: {
        ...withUp,
        headline: 'Tags = the letter into each room',
        frames: [
          pop('Start: the stack holds the top room 5. No notes yet.', [], 0, ['5'], '-'),
          pop(
            'Pop 5. Notes: 1 is its L child, 2 its R child. Push 1, then 2.',
            ['5'],
            2,
            ['1', '2'],
            '1 L, 2 R',
          ),
          pop(
            'Pop 2 (the top of the stack). Note: 4 is its R child. Push 4.',
            ['5', '2'],
            3,
            ['1', '4'],
            '4 R',
          ),
          pop('Pop 4. No children, nothing to write.', ['5', '2', '4'], 3, ['1'], '-'),
          pop(
            'Pop 1. Notes: 3 is its L child, 6 its R child. Push 3, then 6.',
            ['5', '2', '4', '1'],
            5,
            ['3', '6'],
            '3 L, 6 R',
          ),
          pop('Pop 6. No children.', ['5', '2', '4', '1', '6'], 5, ['3'], '-'),
          pop(
            'Pop 3. Note: 7 is its L child. Push 7.',
            ['5', '2', '4', '1', '6', '3'],
            6,
            ['7'],
            '7 L',
          ),
          pop(
            'Pop 7. No children. The stack is empty: every room has its note.',
            ['5', '2', '4', '1', '6', '3', '7'],
            6,
            [],
            '-',
          ),
        ],
      },
    },
    {
      id: 'climb-start',
      label: 'Climb from 7',
      title: 'Climb from 7 and count the steps',
      tone: 'orange',
      body: [
        'Follow the up arrows from 7 to the top. Mark each room with the number of [[orange|steps]] it is above 7.',
        'These marks say: “if the fork is here, the robot needs this many U moves”.',
      ],
      note: 'The climb stops after 5: the top has no parent.',
      scene: {
        ...withUp,
        headline: 'Tags = steps above room 7',
        frames: [
          {
            hint: 'Start in 7: 0 steps above itself.',
            nodes: { '7': 'current' },
            tones: { '7': 'orange' },
            tags: { '7': '0' },
            edges: allUp(),
            board: [
              { label: 'room', value: '7', tone: 'orange' },
              { label: 'steps', value: '0' },
            ],
          },
          {
            hint: 'Up to 3: 1 step.',
            nodes: { '7': 'visited', '3': 'current' },
            tones: { '7': 'orange', '3': 'orange' },
            tags: { '7': '0', '3': '1' },
            edges: [...allUp(['7']), climb('7', '3')],
            board: [
              { label: 'room', value: '3', tone: 'orange' },
              { label: 'steps', value: '1' },
            ],
          },
          {
            hint: 'Up to 1: 2 steps.',
            nodes: { '7': 'visited', '3': 'visited', '1': 'current' },
            tones: { '7': 'orange', '3': 'orange', '1': 'orange' },
            tags: { '7': '0', '3': '1', '1': '2' },
            edges: [...allUp(['7', '3']), climb('7', '3'), climb('3', '1')],
            board: [
              { label: 'room', value: '1', tone: 'orange' },
              { label: 'steps', value: '2' },
            ],
          },
          {
            hint: 'Up to 5: 3 steps. 5 has no parent, so the climb ends.',
            nodes: { '7': 'visited', '3': 'visited', '1': 'visited', '5': 'current' },
            tones: { '7': 'orange', '3': 'orange', '1': 'orange', '5': 'orange' },
            tags: { '7': '0', '3': '1', '1': '2', '5': '3' },
            edges: [...allUp(['7', '3', '1']), climb('7', '3'), climb('3', '1'), climb('1', '5')],
            board: [
              { label: 'room', value: '5', tone: 'orange' },
              { label: 'steps', value: '3' },
            ],
            say: { text: 'marked: 7, 3, 1 and 5', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'climb-dest',
      label: 'Climb from 6',
      title: 'Climb from 6 until a marked room',
      tone: 'green',
      body: [
        'Now climb from 6. Before each step up, write down the room’s [[green|letter]]: that is the move the robot will make **down** into it later.',
        'Stop at the first room that carries a step mark. That room is the fork.',
      ],
      note: 'The letters are written from 6 upward, so they come out in reverse order.',
      scene: {
        ...withUp,
        headline: 'Orange tags = steps above 7',
        frames: [
          {
            hint: 'Start in 6. Does it have a step mark? No.',
            nodes: {
              '6': 'current',
              '7': 'visited',
              '3': 'visited',
              '1': 'visited',
              '5': 'visited',
            },
            tones: { '6': 'green', '7': 'orange', '3': 'orange', '1': 'orange', '5': 'orange' },
            tags: { '7': '0', '3': '1', '1': '2', '5': '3' },
            edges: allUp(),
            board: [
              { label: 'room', value: '6', tone: 'green' },
              { label: 'down', value: '(empty)', tone: 'green' },
            ],
          },
          {
            hint: '6 is unmarked: write its letter R, then climb to 1.',
            nodes: {
              '6': 'visited',
              '1': 'current',
              '7': 'visited',
              '3': 'visited',
              '5': 'visited',
            },
            tones: { '6': 'green', '7': 'orange', '3': 'orange', '1': 'orange', '5': 'orange' },
            tags: { '7': '0', '3': '1', '1': '2', '5': '3', '6': 'R' },
            edges: [...allUp(['6']), { from: '6', to: '1', tone: 'green', style: 'bold' }],
            board: [
              { label: 'room', value: '1', tone: 'green' },
              { label: 'down', value: 'R', tone: 'green' },
            ],
          },
          {
            hint: 'Room 1 has a mark: 2 steps above 7. Stop. Room 1 is the fork.',
            nodes: {
              '6': 'visited',
              '1': 'current',
              '7': 'visited',
              '3': 'visited',
              '5': 'visited',
            },
            tones: { '6': 'green', '7': 'orange', '3': 'orange', '1': 'purple', '5': 'orange' },
            tags: { '7': '0', '3': '1', '1': '2', '5': '3', '6': 'R' },
            edges: [...allUp(['6']), { from: '6', to: '1', tone: 'green', style: 'bold' }],
            board: [
              { label: 'fork', value: '1', tone: 'purple' },
              { label: 'U moves', value: '2', tone: 'orange' },
              { label: 'down', value: 'R', tone: 'green' },
            ],
            say: { text: 'the robot never needs to visit room 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'glue',
      label: 'Write the route',
      title: 'U to the fork, then the letters back',
      tone: 'purple',
      body: [
        'The fork’s mark says how many [[orange|U]] moves get the robot from 7 up to it: 2.',
        'Then copy the [[green|down]] letters **backwards**, because they were written from 6 upward. Here there is just one: R.',
      ],
      note: 'If 6 sat right above 7, the climb from 6 would stop at once: only U moves, no letters.',
      scene: {
        kind: 'array',
        headline: 'down letters and the route',
        rows: [
          { label: 'down', values: ['R'] },
          { label: 'route', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'The fork 1 is 2 steps above 7. down holds R.',
            marks: [{ row: 0, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'U moves', value: '2', tone: 'orange' },
              { label: 'down', value: 'R', tone: 'green' },
            ],
          },
          {
            hint: 'Write one U for each step from 7 to the fork: U, U.',
            values: [['R'], ['U', 'U', '']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [{ label: 'route', value: 'UU', tone: 'orange' }],
          },
          {
            hint: 'Then down from its last letter to its first: R. The route is U U R.',
            values: [['R'], ['U', 'U', 'R']],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 2], tone: 'green', label: 'copy' }],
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
      note: 'Same answer as the main way. Only the way of finding the fork changed.',
      scene: {
        ...tree,
        headline: 'Route 7 → 3 → 1 → 6',
        frames: [
          {
            hint: 'Tags = the move made in each room: U from 7, U from 3, R from 1.',
            nodes: { '7': 'current', '3': 'visited', '1': 'visited', '6': 'done' },
            tones: { '7': 'orange', '1': 'purple', '6': 'green' },
            tags: { '7': 'U', '3': 'U', '1': 'R', '6': 'goal' },
            edges: [
              { from: '3', to: '7', tone: 'orange', style: 'bold' },
              { from: '1', to: '3', tone: 'orange', style: 'bold' },
              { from: '1', to: '6', tone: 'green', style: 'bold' },
            ],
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
        'Three maps hold the notes: parent, letter, and number → room. The stack walk fills them. One loop marks 7’s climb with step counts; another climbs from 6 until a mark; the last two loops write the U moves and the letters backwards.',
      ],
      note: 'The step marks live in a fourth map: ancestorSteps[room] = steps above 7.',
      scene: {
        kind: 'code',
        code: "type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc getDirections(root *TreeNode, startValue int, destValue int) string {\n\tif root == nil {\n\t\treturn \"\"\n\t}\n\tparents := map[*TreeNode]*TreeNode{root: nil}\n\tdirections := make(map[*TreeNode]byte)\n\tnodes := map[int]*TreeNode{root.Val: root}\n\tstack := []*TreeNode{root}\n\tfor len(stack) > 0 {\n\t\tlast := len(stack) - 1\n\t\tnode := stack[last]\n\t\tstack = stack[:last]\n\t\tif node.Left != nil {\n\t\t\tparents[node.Left] = node\n\t\t\tdirections[node.Left] = 'L'\n\t\t\tnodes[node.Left.Val] = node.Left\n\t\t\tstack = append(stack, node.Left)\n\t\t}\n\t\tif node.Right != nil {\n\t\t\tparents[node.Right] = node\n\t\t\tdirections[node.Right] = 'R'\n\t\t\tnodes[node.Right.Val] = node.Right\n\t\t\tstack = append(stack, node.Right)\n\t\t}\n\t}\n\tstart, startFound := nodes[startValue]\n\tdestination, destinationFound := nodes[destValue]\n\tif !startFound || !destinationFound {\n\t\treturn \"\"\n\t}\n\tancestorSteps := make(map[*TreeNode]int)\n\tfor node, steps := start, 0; node != nil; node, steps = parents[node], steps+1 {\n\t\tancestorSteps[node] = steps\n\t}\n\tdown := make([]byte, 0)\n\tfor {\n\t\tif _, found := ancestorSteps[destination]; found {\n\t\t\tbreak\n\t\t}\n\t\tdown = append(down, directions[destination])\n\t\tdestination = parents[destination]\n\t}\n\tresult := make([]byte, 0, ancestorSteps[destination]+len(down))\n\tfor step := 0; step < ancestorSteps[destination]; step++ {\n\t\tresult = append(result, 'U')\n\t}\n\tfor index := len(down) - 1; index >= 0; index-- {\n\t\tresult = append(result, down[index])\n\t}\n\treturn string(result)\n}",
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'No rooms means no route.',
          },
          {
            match: 'return ""',
            note: 'no moves',
            tone: 'yellow',
            role: 'result',
            why: 'The empty route.',
          },
          {
            match: 'parents := map[*TreeNode]*TreeNode{root: nil}',
            note: 'up arrows: the top has none',
            tone: 'purple',
            role: 'setup',
            why: 'Rooms only know their kids; these notes let the robot climb, at O(n) memory.',
          },
          {
            match: 'directions := make(map[*TreeNode]byte)',
            note: 'the letter into each room',
            tone: 'purple',
            role: 'setup',
            why: 'The letter is the down move from the parent into this room.',
          },
          {
            match: 'nodes := map[int]*TreeNode{root.Val: root}',
            note: 'number → room',
            tone: 'teal',
            role: 'setup',
            why: 'We are given numbers 7 and 6, so we need a way to find their rooms.',
          },
          {
            match: 'stack := []*TreeNode{root}',
            note: 'visit every room, top first',
            tone: 'blue',
            role: 'setup',
            why: 'Any walk that meets every room once can write the notes.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until every room is noted',
            tone: 'blue',
            role: 'loop',
            why: 'Every child gets its note when its parent is popped.',
          },
          {
            match: 'last := len(stack) - 1',
            note: 'where the top is',
            tone: 'blue',
            role: 'setup',
            why: 'The top of the stack is the end of the slice.',
          },
          {
            match: 'node := stack[last]',
            note: 'the room on top',
            tone: 'blue',
            role: 'lookup',
            why: 'The right child was pushed last, so it comes off first.',
          },
          {
            match: 'stack = stack[:last]',
            note: 'off the stack',
            tone: 'blue',
            role: 'pop',
            why: 'Shrinking the slice drops it without copying.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a left child?',
            tone: 'blue',
            role: 'guard',
            why: 'Only real rooms get notes.',
          },
          {
            match: 'parents[node.Left] = node',
            note: 'its up arrow points here',
            tone: 'purple',
            role: 'store',
            why: '3’s arrow points at 1.',
          },
          {
            match: "directions[node.Left] = 'L'",
            note: 'a left child gets L',
            tone: 'blue',
            role: 'store',
            why: 'Coming down into it from here is an L move.',
          },
          {
            match: 'nodes[node.Left.Val] = node.Left',
            note: 'file it by number',
            tone: 'teal',
            role: 'store',
            why: 'So room 7 can be found by its number.',
          },
          {
            match: 'stack = append(stack, node.Left)',
            note: 'visit it later',
            tone: 'blue',
            role: 'push',
            why: 'Its own kids still need notes.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a right child?',
            tone: 'blue',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'parents[node.Right] = node',
            note: 'its up arrow points here',
            tone: 'purple',
            role: 'store',
            why: '6’s arrow points at 1.',
          },
          {
            match: "directions[node.Right] = 'R'",
            note: 'a right child gets R',
            tone: 'blue',
            role: 'store',
            why: 'Coming down into 6 from 1 is an R move.',
          },
          {
            match: 'nodes[node.Right.Val] = node.Right',
            note: 'file it by number',
            tone: 'teal',
            role: 'store',
            why: 'So room 6 can be found by its number.',
          },
          {
            match: 'stack = append(stack, node.Right)',
            note: 'on top: popped next',
            tone: 'blue',
            role: 'push',
            why: 'Pushed last, the right child comes off first.',
          },
          {
            match: 'start, startFound := nodes[startValue]',
            note: 'find room 7',
            tone: 'orange',
            role: 'lookup',
            why: 'The robot climbs from here.',
          },
          {
            match: 'destination, destinationFound := nodes[destValue]',
            note: 'find room 6',
            tone: 'green',
            role: 'lookup',
            why: 'The second climb starts here.',
          },
          {
            match: 'if !startFound || !destinationFound {',
            note: 'either room missing?',
            tone: 'red',
            role: 'guard',
            why: 'Without both rooms there is no route to write.',
          },
          {
            match: 'return ""',
            note: 'no route',
            tone: 'red',
            role: 'result',
            why: 'Can’t happen when both numbers are in the tree.',
          },
          {
            match: 'ancestorSteps := make(map[*TreeNode]int)',
            note: 'step marks on 7’s climb',
            tone: 'orange',
            role: 'setup',
            why: 'A mark says how many U moves reach that room from 7.',
          },
          {
            match:
              'for node, steps := start, 0; node != nil; node, steps = parents[node], steps+1 {',
            note: 'climb from 7 to the top',
            tone: 'orange',
            role: 'loop',
            why: 'The top has no up arrow, so the climb ends after 5.',
          },
          {
            match: 'ancestorSteps[node] = steps',
            note: 'mark 7, 3, 1, 5 with 0, 1, 2, 3',
            tone: 'orange',
            role: 'store',
            why: 'Whichever room turns out to be the fork already knows its U count.',
          },
          {
            match: 'down := make([]byte, 0)',
            note: 'down letters, from 6 upward',
            tone: 'green',
            role: 'setup',
            why: 'Written while climbing up, so they will need reading backwards.',
          },
          {
            match: 'for {',
            note: 'climb from 6…',
            tone: 'green',
            role: 'loop',
            why: 'The climb ends at the first marked room, which always exists: the top is marked.',
          },
          {
            match: 'if _, found := ancestorSteps[destination]; found {',
            note: 'a marked room: the fork (1)',
            tone: 'purple',
            role: 'lookup',
            why: 'The first room on 6’s climb that is also on 7’s climb is where the two trips meet.',
          },
          {
            match: 'break',
            note: 'stop at the fork',
            tone: 'purple',
            role: 'guard',
            why: 'destination now holds the fork room, 1.',
          },
          {
            match: 'down = append(down, directions[destination])',
            note: 'write 6’s letter R, then climb',
            tone: 'green',
            role: 'push',
            why: 'The robot will later move down into this room with this letter.',
          },
          {
            match: 'destination = parents[destination]',
            note: 'one step up',
            tone: 'green',
            role: 'move',
            why: '6 → 1, and 1 is marked.',
          },
          {
            match: 'result := make([]byte, 0, ancestorSteps[destination]+len(down))',
            note: 'room for the whole route',
            tone: 'pink',
            role: 'setup',
            why: 'U count plus letters: 2 + 1 = 3 moves.',
          },
          {
            match: 'for step := 0; step < ancestorSteps[destination]; step++ {',
            note: 'as many U as the fork’s mark',
            tone: 'orange',
            role: 'loop',
            why: 'The fork 1 is 2 steps above 7.',
          },
          {
            match: "result = append(result, 'U')",
            note: 'one U per step: U, U',
            tone: 'orange',
            role: 'push',
            why: 'Up from 7 to 3, then up to 1.',
          },
          {
            match: 'for index := len(down) - 1; index >= 0; index-- {',
            note: 'the letters, read backwards: R',
            tone: 'green',
            role: 'loop',
            why: 'They were written from 6 upward; the robot walks them from the fork down.',
          },
          {
            match: 'result = append(result, down[index])',
            note: 'add each down move',
            tone: 'green',
            role: 'push',
            why: 'Here just one: R from 1 into 6.',
          },
          {
            match: 'return string(result)',
            note: 'the route: "UUR"',
            tone: 'pink',
            role: 'result',
            why: 'Three moves, the shortest trip from 7 to 6.',
          },
        ],
        cost: {
          time: 'one walk over the tree, two climbs → O(n)',
          space: 'a parent note for every room → O(n)',
        },
      },
    },
  ],
};

export default spec;
