import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, 5, 6, 7] → [[1, 2, 5], [1, 3, 6], [1, 3, 7]].
 * (1 on top; 2 and 3 under it; 2 has only a right child 5; 6 and 7 under 3.)
 * Instrumented alternate (stack bottom → top, each card = room + its own route):
 *   start          stack (1 [1])
 *   pop 1          push right 3 [1 3], then left 2 [1 2]   stack (3 [1 3]) (2 [1 2])
 *   pop 2          left nil; push 5 [1 2 5]                 stack (3 [1 3]) (5 [1 2 5])
 *   pop 5  leaf →  out [[1 2 5]]                           stack (3 [1 3])
 *   pop 3          push 7 [1 3 7], then 6 [1 3 6]          stack (7 [1 3 7]) (6 [1 3 6])
 *   pop 6  leaf →  out [[1 2 5] [1 3 6]]                   stack (7 [1 3 7])
 *   pop 7  leaf →  out [[1 2 5] [1 3 6] [1 3 7]]           stack empty
 * Numbers written onto cards: 14. Pushing left before right gives [[1 3 7] [1 3 6] [1 2 5]].
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 44 },
    { id: '3', x: 74, y: 44 },
    { id: '5', x: 38, y: 84 },
    { id: '6', x: 62, y: 84 },
    { id: '7', x: 88, y: 84 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '3', to: '7' },
  ],
};

const EDGES: Record<string, [string, string]> = {
  '2': ['1', '2'],
  '3': ['1', '3'],
  '5': ['2', '5'],
  '6': ['3', '6'],
  '7': ['3', '7'],
};

/**
 * Cards still on the stack yellow, popped inner rooms plain visited, saved dead
 * ends green, the room whose card was just popped orange (green at a dead end).
 * The orange line is the route written on that card.
 */
function popped(
  room: string | null,
  route: string[],
  waiting: string[],
  passed: string[],
  saved: string[],
  leaf = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'edges' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of passed) nodes[id] = 'visited';
  for (const id of saved) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  if (room) {
    nodes[room] = 'current';
    tones[room] = leaf ? 'green' : 'orange';
  }
  const edges = route.flatMap((id) => {
    const edge = EDGES[id];
    return edge
      ? [{ from: edge[0], to: edge[1], tone: 'orange' as const, style: 'bold' as const }]
      : [];
  });
  return { nodes, tones, edges, strip: { label: 'stack', items: waiting } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-all-root-to-leaf-paths',
  solution: {
    approachId: 'explicit-path-stack',
    label: 'Explicit path stack',
    file: 'variants/explicit-path-stack.go',
  },
  title: 'Root-to-Leaf Paths with route cards',
  kicker: 'Every room waiting on the pile carries its own card with the route to it',
  steps: [
    {
      id: 'story',
      label: 'Cave routes',
      title: 'Write every route to a dead end',
      tone: 'teal',
      body: [
        'A cave starts at room 1. Tunnels lead down to rooms 2 and 3. From 2 one tunnel goes on to 5; from 3, tunnels go to 6 and 7.',
        'A **dead end** is a room with no tunnels onward. For each dead end, write the route from the entrance, room by room. List the routes by their dead ends, [[teal|left to right]].',
      ],
      note: 'An empty cave has no routes at all: the answer is [].',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, 5, 6, 7]',
        props: [
          { icon: 'door', label: 'Entrance', sub: 'room 1', tone: 'teal' },
          { icon: 'map', label: 'Cave', sub: '6 rooms', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Routes', sub: 'one per dead end', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'walk in', tone: 'faint' },
          { from: 1, to: 2, label: 'write down', tone: 'faint', dashed: true },
        ],
        footer: 'This time: each room to visit gets its own route card.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One notebook, or a card per room?',
      tone: 'pink',
      body: [
        'The main way keeps **one** shared notebook: push a room on the way in, pop it on the way out, and photocopy it at each dead end.',
        'This way uses no recursion and nothing to undo. Each room waiting to be visited sits on a [[pink|stack]] with [[green|its own card]]: a fresh copy of the route to it. The price: lots of copying.',
      ],
      note: 'A stack is a pile: the last card put on is the first one taken off.',
      scene: {
        kind: 'cards',
        headline: 'Where does the route live?',
        cards: [
          {
            title: 'One notebook',
            lines: ['push in, pop out', 'copy at a dead end', 'the main way'],
            value: 'O(h) space',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Route cards',
            lines: [
              'a card per waiting room',
              'child card = copy + room',
              'pile of cards, no undo',
            ],
            value: 'O(n·h) space',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the route cards. h = cave depth.',
      },
    },
    {
      id: 'idea',
      label: 'A card of its own',
      title: 'Copy the card, then add the room',
      tone: 'orange',
      body: [
        'Room 3’s card reads 1, 3. To send someone on to room 7, copy that card and write 7 on the end. Do the same, separately, for room 6.',
        'The cards never share boxes, so a card can be saved [[green|as it is]] when its room turns out to be a dead end.',
      ],
      note: 'append(append([]int{}, cur.path...), child) is the copy: a new empty list, the old route, then the child.',
      scene: {
        kind: 'array',
        headline: 'The cards made while visiting room 3',
        rows: [
          { label: 'card 3', values: [1, 3] },
          { label: 'card 7', values: ['', '', ''] },
          { label: 'card 6', values: ['', '', ''] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Room 3’s card: the route to it is 1, 3.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Right child first: copy 1, 3 onto a new card and add 7.',
            values: [
              [1, 3],
              [1, 3, 7],
              ['', '', ''],
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: 'copy' }],
          },
          {
            hint: 'Then the left child: copy room 3’s 1, 3 again and add 6. Two separate cards.',
            values: [
              [1, 3],
              [1, 3, 7],
              [1, 3, 6],
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { row: 2, from: 0, to: 1, tone: 'yellow', style: 'fill' },
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'no shared notebook, nothing to pop', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'right-first',
      label: 'Right goes in first',
      title: 'Push right first, so left pops first',
      tone: 'purple',
      body: [
        'A stack hands back the card put on **last**. The code pushes the right child’s card first and the left child’s card second, so the left one is on top.',
        'That way the left side is explored first and dead ends come out [[purple|left to right]].',
      ],
      note: 'We ran it with left pushed first: the routes came out right to left, [1 3 7], [1 3 6], [1 2 5].',
      scene: {
        kind: 'array',
        headline: 'The stack, bottom to top',
        rows: [{ label: 'stack', values: [1, '', ''] }],
        frames: [
          {
            hint: 'At the start the stack holds one card: room 1.',
            pointers: [{ at: 0, label: 'top', tone: 'purple' }],
            marks: [{ from: 0, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: 'Pop 1. Push its right child 3, then its left child 2.',
            values: [[3, 2, '']],
            fresh: true,
            pointers: [{ at: 1, label: 'top', tone: 'purple' }],
            marks: [{ from: 0, to: 1, tone: 'yellow', style: 'fill' }],
            hops: [{ from: 0, to: 1, tone: 'purple', label: 'then' }],
          },
          {
            hint: 'The top card is 2: the left side is visited before 3.',
            pointers: [{ at: 1, label: 'top', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'last in, first out', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Pop and push',
      title: 'Pop a card; save it or push kids',
      tone: 'green',
      body: [
        'Each turn: pop the top card. A dead end? Its card already holds the full route, so [[green|save it]]. Otherwise push a card for the right child, then for the left.',
      ],
      note: 'Strip = rooms on the stack (top on the right), ringed yellow. Orange line = the popped card’s route. Ticked green = saved; pale green = popped.',
      scene: {
        ...tree,
        headline: 'The stack strip shows rooms waiting',
        frames: [
          {
            hint: 'Start: one card on the stack, room 1 with the route [1].',
            ...popped(null, [], ['1'], [], []),
            board: [{ label: 'saved', value: '0' }],
          },
          {
            hint: 'Pop 1: not a dead end. Push 3 with [1 3], then 2 with [1 2] on top.',
            ...popped('1', ['1'], ['3', '2'], [], []),
            board: [
              { label: 'popped', value: '1 · [1]', tone: 'orange' },
              { label: 'saved', value: '0' },
            ],
          },
          {
            hint: 'Pop 2: its left is nil, so only one card: 5 with [1 2 5].',
            ...popped('2', ['1', '2'], ['3', '5'], ['1'], []),
            board: [
              { label: 'popped', value: '2 · [1 2]', tone: 'orange' },
              { label: 'saved', value: '0' },
            ],
          },
          {
            hint: 'Pop 5: a dead end! Its card is the whole route: save [1 2 5].',
            ...popped('5', ['1', '2', '5'], ['3'], ['1', '2'], [], true),
            board: [
              { label: 'popped', value: '5 · [1 2 5]', tone: 'green' },
              { label: 'saved', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 3: push 7 with [1 3 7], then 6 with [1 3 6] on top.',
            ...popped('3', ['1', '3'], ['7', '6'], ['1', '2'], ['5']),
            board: [
              { label: 'popped', value: '3 · [1 3]', tone: 'orange' },
              { label: 'saved', value: '1' },
            ],
          },
          {
            hint: 'Pop 6: a dead end. Save [1 3 6].',
            ...popped('6', ['1', '3', '6'], ['7'], ['1', '2', '3'], ['5'], true),
            board: [
              { label: 'popped', value: '6 · [1 3 6]', tone: 'green' },
              { label: 'saved', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Pop 7: a dead end. Save [1 3 7]. The stack is empty, so the loop ends.',
            ...popped('7', ['1', '3', '7'], [], ['1', '2', '3'], ['5', '6'], true),
            board: [
              { label: 'popped', value: '7 · [1 3 7]', tone: 'green' },
              { label: 'saved', value: '3', tone: 'green' },
            ],
            say: { text: 'six cards popped, three saved', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three routes, left to right',
      tone: 'pink',
      body: [
        'out holds the cards of the three dead ends, [[pink|1, 2, 5]], [[pink|1, 3, 6]] and [[pink|1, 3, 7]], in the order they were popped: left to right.',
      ],
      note: 'printAllRootToLeafPaths([1, 2, 3, null, 5, 6, 7]) → [ [1, 2, 5], [1, 3, 6], [1, 3, 7] ].',
      scene: {
        kind: 'array',
        headline: 'out: one saved card per dead end',
        rows: [
          { label: 'route 1', values: [1, 2, 5] },
          { label: 'route 2', values: [1, 3, 6] },
          { label: 'route 3', values: [1, 3, 7] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Every saved card starts at 1 and ends at a dead end (green).',
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'green', style: 'done' },
              { row: 2, from: 2, tone: 'green', style: 'done' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'All that copying',
      title: 'Every card is a full copy',
      tone: 'red',
      body: [
        'A card for a room deep down copies the whole route above it. Here the six cards hold 14 numbers in all.',
        'On a long thin cave that adds up fast, and the cards are real memory. The shared notebook never holds more than [[green|one route]] at a time.',
      ],
      note: 'Numbers counted by running the code: every card’s length added up.',
      scene: {
        kind: 'growth',
        headline: 'Numbers written onto route cards',
        rows: [
          { left: 'our 6 rooms', right: '14 numbers' },
          { left: '1,023 bushy', right: '9,217 numbers' },
          { left: '1,000 chain', right: '500,500 numbers' },
        ],
        mood: 'worried',
        footer: 'The notebook way keeps at most h numbers in one list.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Each stack entry is a room plus its own path. Pop one; a leaf’s path goes straight into out. Otherwise build a copied path for each child, right child first.',
      ],
      note: 'continue skips the pushes for a leaf: it has no children to push.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc printAllRootToLeafPaths(root *TreeNode) [][]int {\n\tif root == nil {\n\t\treturn [][]int{}\n\t}\n\ttype entry struct {\n\t\tnode *TreeNode\n\t\tpath []int\n\t}\n\tout := [][]int{}\n\tstack := []entry{{root, []int{root.Val}}}\n\tfor len(stack) > 0 {\n\t\tcur := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif cur.node.Left == nil && cur.node.Right == nil {\n\t\t\tout = append(out, cur.path)\n\t\t\tcontinue\n\t\t}\n\t\tif cur.node.Right != nil {\n\t\t\tp := append(append([]int{}, cur.path...), cur.node.Right.Val)\n\t\t\tstack = append(stack, entry{cur.node.Right, p})\n\t\t}\n\t\tif cur.node.Left != nil {\n\t\t\tp := append(append([]int{}, cur.path...), cur.node.Left.Val)\n\t\t\tstack = append(stack, entry{cur.node.Left, p})\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no cave?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no entrance there are no routes to write.',
          },
          {
            match: 'return [][]int{}',
            note: 'empty cave: no routes',
            tone: 'yellow',
            role: 'result',
            why: 'An empty list, not nil, so the caller gets a real answer.',
          },
          {
            match: 'path []int',
            note: 'every card carries its own route',
            tone: 'orange',
            role: 'setup',
            why: 'Own copies mean nothing has to be undone on the way back, unlike the shared notebook.',
          },
          {
            match: 'out := [][]int{}',
            note: 'the saved routes',
            tone: 'green',
            role: 'setup',
            why: 'One route is added for each dead end, in the order they are popped.',
          },
          {
            match: 'stack := []entry{{root, []int{root.Val}}}',
            note: 'first card: room 1, route [1]',
            tone: 'yellow',
            role: 'setup',
            why: 'An explicit stack replaces the main way’s recursion.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until no card is left',
            tone: 'blue',
            role: 'loop',
            why: 'Every room gets exactly one card, so an empty stack means every route is found.',
          },
          {
            match: 'cur := stack[len(stack)-1]',
            note: 'look at the top card…',
            tone: 'purple',
            role: 'lookup',
            why: 'The last card put on comes off first, so the walk goes deep.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: '…and remove it',
            tone: 'purple',
            role: 'pop',
            why: 'Shrinking the slice drops the card without copying the pile.',
          },
          {
            match: 'if cur.node.Left == nil && cur.node.Right == nil {',
            note: 'no tunnels onward: a dead end',
            tone: 'green',
            role: 'compare',
            why: 'Only dead ends end a route.',
          },
          {
            match: 'out = append(out, cur.path)',
            note: 'save the card as it is',
            tone: 'green',
            role: 'push',
            why: 'No other card shares its boxes, so it can be saved without a photocopy.',
          },
          {
            match: 'continue',
            note: 'no kids to push',
            tone: 'green',
            role: 'guard',
            why: 'A dead end has no children.',
          },
          {
            match: 'if cur.node.Right != nil {',
            note: 'right child’s card goes in first',
            tone: 'pink',
            role: 'guard',
            why: 'Pushed first, the right card comes off after the whole left side.',
          },
          {
            match: 'p := append(append([]int{}, cur.path...), cur.node.Right.Val)',
            note: 'copy the route, add the child',
            tone: 'orange',
            role: 'setup',
            why: 'A fresh copy for each child: this is the memory price, 14 numbers on six cards here.',
          },
          {
            match: 'stack = append(stack, entry{cur.node.Right, p})',
            note: 'right card onto the stack',
            tone: 'pink',
            role: 'push',
            why: 'It waits under the left card.',
          },
          {
            match: 'if cur.node.Left != nil {',
            note: 'left card last, so on top',
            tone: 'pink',
            role: 'guard',
            why: 'Left on top makes dead ends come out left to right.',
          },
          {
            match: 'p := append(append([]int{}, cur.path...), cur.node.Left.Val)',
            note: 'another full copy for the left',
            tone: 'orange',
            role: 'setup',
            why: 'The two children’s cards never share boxes.',
          },
          {
            match: 'stack = append(stack, entry{cur.node.Left, p})',
            note: 'left card on top: next',
            tone: 'pink',
            role: 'push',
            why: 'From room 3, card [1 3 6] sits above [1 3 7].',
          },
          {
            match: 'return out',
            note: 'routes, left to right',
            tone: 'pink',
            role: 'result',
            why: '[1 2 5], [1 3 6], [1 3 7].',
          },
        ],
        cost: {
          time: 'a copied route for every room → O(n · h)',
          space: 'cards on the stack and in out → O(n · h)',
        },
      },
    },
  ],
};

export default spec;
