import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference one): top level 1 ⇄ 2 ⇄ 3 ⇄ 4; 2's child is 5 ⇄ 6 ⇄ 7;
 * 6's child is 8. Answer: 1 ⇄ 2 ⇄ 5 ⇄ 6 ⇄ 8 ⇄ 7 ⇄ 3 ⇄ 4, every child nil.
 * Instrumented variant (stack bottom → top):
 *   start [1]
 *   pop 1 (previous nil, nothing hooked)     push 2                  → [2]
 *   pop 2 hook 1⇄2                            push 3, child 5 (clear) → [3 5]
 *   pop 5 hook 2⇄5 (2.next was 3)             push 6                  → [3 6]
 *   pop 6 hook 5⇄6                            push 7, child 8 (clear) → [3 7 8]
 *   pop 8 hook 6⇄8 (6.next was 7)                                     → [3 7]
 *   pop 7 hook 8⇄7                                                    → [3]
 *   pop 3 hook 7⇄3 (3.prev was 2)             push 4                  → [4]
 *   pop 4 hook 3⇄4                                                    → []
 *   after the loop: previous = 4, 4.next was already nil → set nil;
 *                   head.prev was already nil → set nil.
 * The walk is the reference's; only the end-tidying differs (and on a proper
 * list both tidy lines change nothing — the spec says so).
 */

const levels: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 6, y: 10 },
    { id: '2', x: 22, y: 10 },
    { id: '3', x: 70, y: 10 },
    { id: '4', x: 86, y: 10 },
    { id: '5', x: 22, y: 50 },
    { id: '6', x: 38, y: 50 },
    { id: '7', x: 54, y: 50 },
    { id: '8', x: 38, y: 90 },
  ],
  edges: [
    { from: '1', to: '2', hidden: true },
    { from: '2', to: '3', hidden: true },
    { from: '3', to: '4', hidden: true },
    { from: '5', to: '6', hidden: true },
    { from: '6', to: '7', hidden: true },
    { from: '2', to: '5', hidden: true, directed: true },
    { from: '6', to: '8', hidden: true, directed: true },
    { from: '5', to: '2', hidden: true },
    { from: '8', to: '6', hidden: true },
    { from: '8', to: '7', hidden: true },
    { from: '7', to: '3', hidden: true },
  ],
};

/** Keep only the links this scene's frames draw (every hidden link must be shown). */
function fit(scene: GraphScene): GraphScene {
  const drawn = new Set(
    scene.frames.flatMap((f) => (f.edges ?? []).map((e) => `${e.from}>${e.to}`)),
  );
  return { ...scene, edges: scene.edges.filter((e) => drawn.has(`${e.from}>${e.to}`)) };
}

type Edge = NonNullable<GraphFrame['edges']>[number];
const old = (from: string, to: string): Edge => ({ from, to, tone: 'faint' });
const flat = (from: string, to: string): Edge => ({ from, to, tone: 'green' });
const child = (from: string, to: string): Edge => ({ from, to, tone: 'purple', style: 'dashed' });
const childGone = (from: string, to: string): Edge => ({
  from,
  to,
  tone: 'purple',
  style: 'cross',
});

const ROUTE_EDGES = [
  flat('1', '2'),
  flat('5', '2'),
  flat('5', '6'),
  flat('8', '6'),
  flat('8', '7'),
  flat('7', '3'),
  flat('3', '4'),
];

const ROUTE = [1, 2, 5, 6, 8, 7, 3, 4];

/**
 * One pop of the walk, drawn as the route row filling up: `placed` rooms are
 * in the route, the last one just popped (it is the new prev).
 */
function pop(
  placed: number,
  stack: string[],
  hint: string,
  board: NonNullable<ArrayFrame['board']>,
  say?: ArrayFrame['say'],
): ArrayFrame {
  const values = ROUTE.map((room, i) => (i < placed ? room : ''));
  const frame: ArrayFrame = {
    hint,
    values: [values],
    strip: { label: 'stack', items: stack },
    board,
  };
  if (placed > 0) {
    frame.pointers = [{ at: placed - 1, label: 'prev', tone: 'green' }];
    frame.marks = [
      ...(placed > 1
        ? [{ from: 0, to: placed - 2, tone: 'green' as const, style: 'done' as const }]
        : []),
      { from: placed - 1, tone: 'green', style: 'ring' },
    ];
  }
  if (placed > 1) frame.hops = [{ from: placed - 2, to: placed - 1, tone: 'green', both: true }];
  if (say) frame.say = say;
  return frame;
}

const popped = (room: string) => ({ label: 'pop', value: room, tone: 'orange' as const });
const pushed = (rooms: string) => ({ label: 'push', value: rooms, tone: 'purple' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-flatten-doubly-linked-list',
  solution: {
    approachId: 'iterative-stack',
    label: 'Iterative depth-first stack',
    file: 'variants/iterative-stack.go',
  },
  title: 'Flatten with a stack, tidy at the end',
  kicker: 'A to-do pile of rooms, popped into one route, with both ends tidied last',
  steps: [
    {
      id: 'story',
      label: 'The museum tour',
      title: 'Side wings, right after their door',
      tone: 'teal',
      body: [
        'A museum hallway has rooms [[teal|1, 2, 3, 4]]. Room 2 has a side door to a wing with rooms 5, 6, 7, and room 6 has a little closet, room 8.',
        'Make **one** walking route: whenever a room has a side door, visit that whole wing right away, then come back and carry on down the hallway.',
      ],
      note: 'Every room stays the same room — we only change which room each door leads to.',
      scene: {
        kind: 'story',
        headline: 'Turn three levels into one route',
        props: [
          { icon: 'building', label: 'Hallway', sub: 'rooms 1 2 3 4', tone: 'teal' },
          { icon: 'door', label: 'Side wing', sub: 'from 2: 5 6 7', tone: 'purple' },
          { icon: 'box', label: 'Closet', sub: 'from 6: room 8', tone: 'orange' },
          { icon: 'map', label: 'One route', sub: 'wings in place', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Same stack walk as the main way, but tidy both ends last.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Same stack, different bookkeeping',
      tone: 'pink',
      body: [
        'The main way is already a stack walk: pop a room, hook it after prev, push its next and then its child. Inside the loop it also sets the very first room’s prev to nil.',
        'This version runs the [[green|same walk]] but drops that special case. When the loop ends it [[orange|tidies both ends]] once: the last room’s next and the head’s prev become nil.',
      ],
      note: 'Honest bit: on a proper list both ends are nil already. The tidy-up is a safety net, not a speed-up.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to write the stack walk',
        cards: [
          {
            title: 'DFS flatten',
            lines: ['pop, hook after prev', 'push next, then child', 'first room: prev = nil'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'door',
          },
          {
            title: 'Tidy at the end',
            lines: ['the same pop and push', 'no first-room case', 'fix head and tail after'],
            value: 'O(n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Same speed, same route — only the edge cases move.',
      },
    },
    {
      id: 'idea',
      label: 'The to-do pile',
      title: 'Push next first, child on top',
      tone: 'orange',
      body: [
        'The stack is a [[orange|to-do pile]] of rooms. Popping a room hooks it after the previous one. Then it pushes its **next** room, and then its **child** on top.',
        'The child is on top, so the side trip comes first. The next room waits underneath until the whole wing is done.',
      ],
      note: 'Pushing the child also clears the child arrow: in the flat list nobody has a child.',
      scene: fit({
        ...levels,
        headline: 'At room 2: push 3, then push 5 on top',
        frames: [
          {
            hint: 'Room 2 pushes its next (3), then its child (5). 5 is on top, so 5 comes next.',
            nodes: { '1': 'visited', '2': 'current', '3': 'frontier', '5': 'frontier' },
            tags: { '1': '#1', '2': '#2' },
            strip: { label: 'stack', items: ['3', '5'] },
            edges: [
              flat('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              childGone('2', '5'),
              child('6', '8'),
            ],
            board: [{ label: 'prev', value: '2', tone: 'green' }],
          },
        ],
      }),
    },
    {
      id: 'walk',
      label: 'Pop into a route',
      title: 'Pop, hook on, push',
      tone: 'green',
      body: [
        'Watch the pops come out **in route order**. Each popped room is hooked after [[green|prev]] both ways (⇄), then pushes its next and its child.',
        'The very first pop has no prev, so this version hooks nothing and moves on.',
      ],
      note: 'Hooking 5 after 2 overwrites 2’s old next (3). Nothing is lost: 3 is still waiting on the stack.',
      scene: {
        kind: 'array',
        headline: 'The route so far, and the to-do stack',
        rows: [{ label: 'route', values: ['', '', '', '', '', '', '', ''] }],
        frames: [
          {
            hint: 'Start: the stack holds only the head, room 1. No prev yet.',
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'prev', value: 'none', tone: 'green' }],
          },
          pop(
            1,
            ['2'],
            'Pop 1. There is no prev yet, so nothing to hook. Push its next, 2. Now prev = 1.',
            [popped('1'), pushed('2')],
          ),
          pop(
            2,
            ['3', '5'],
            'Pop 2, hook 1 ⇄ 2. Push next 3, then child 5 on top; clear 2’s child.',
            [popped('2'), pushed('3, then 5')],
          ),
          pop(
            3,
            ['3', '6'],
            'Pop 5, hook 2 ⇄ 5. 2’s next was 3 — but 3 waits on the stack. Push 6.',
            [popped('5'), pushed('6')],
          ),
          pop(
            4,
            ['3', '7', '8'],
            'Pop 6, hook 5 ⇄ 6. Push next 7, then child 8 on top; clear 6’s child.',
            [popped('6'), pushed('7, then 8')],
          ),
          pop(5, ['3', '7'], 'Pop 8, hook 6 ⇄ 8. Room 8 has no next and no child.', [
            popped('8'),
            pushed('nothing'),
          ]),
          pop(
            6,
            ['3'],
            'Pop 7, hook 8 ⇄ 7. The wing is done — 3 is back on top.',
            [popped('7'), pushed('nothing')],
            { text: 'back to the hallway', tone: 'green' },
          ),
          pop(7, ['4'], 'Pop 3, hook 7 ⇄ 3. Push its next, 4.', [popped('3'), pushed('4')]),
          pop(8, [], 'Pop 4, hook 3 ⇄ 4. The stack is empty: the loop ends with prev on 4.', [
            popped('4'),
            pushed('nothing'),
          ]),
        ],
      },
    },
    {
      id: 'tidy',
      label: 'Tidy both ends',
      title: 'After the loop: fix the two ends',
      tone: 'yellow',
      body: [
        'The loop never touched the first room’s prev, and it never cleared the last room’s next. So this version fixes both ends **once**, after the loop.',
        'On our museum both were [[yellow|already nil]]: room 4 had no next, and room 1 had no prev. The two lines are a safety net.',
      ],
      note: 'The last room popped can never have a next — a next would have been pushed and popped after it.',
      scene: fit({
        ...levels,
        headline: 'Green = the finished route',
        frames: [
          {
            hint: 'prev is the tail, room 4. Set 4.next = nil: nothing comes after the tail.',
            nodes: { '4': 'current', '1': 'visited' },
            tones: { '4': 'yellow' },
            tags: { '4': 'tail', '1': 'head' },
            edges: ROUTE_EDGES,
            board: [{ label: '4.next', value: 'nil (it was nil)', tone: 'yellow' }],
          },
          {
            hint: 'Then head.prev = nil: nothing comes before room 1.',
            nodes: { '1': 'current', '4': 'visited' },
            tones: { '1': 'yellow' },
            tags: { '4': 'tail', '1': 'head' },
            edges: ROUTE_EDGES,
            board: [{ label: '1.prev', value: 'nil (it was nil)', tone: 'yellow' }],
            say: { text: 'return head: room 1', tone: 'pink' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Follow the green links from the head: [[pink|1, 2, 5, 6, 8, 7, 3, 4]]. Each wing sits right after the room that opened it.',
        'Every link works both ways, and no room has a child arrow any more. The function returns the head, room 1.',
      ],
      note: 'Answer: 1 ⇄ 2 ⇄ 5 ⇄ 6 ⇄ 8 ⇄ 7 ⇄ 3 ⇄ 4 — the same route as the main way.',
      scene: fit({
        ...levels,
        headline: 'One level, in route order',
        frames: [
          {
            hint: 'The rooms did not move — only their links did. #1 to #8 is the route.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '5': 'done',
              '6': 'done',
              '8': 'done',
              '7': 'done',
              '3': 'done',
              '4': 'done',
            },
            tags: {
              '1': '#1',
              '2': '#2',
              '5': '#3',
              '6': '#4',
              '8': '#5',
              '7': '#6',
              '3': '#7',
              '4': '#8',
            },
            edges: ROUTE_EDGES,
            board: [{ label: 'route', value: '1 2 5 6 8 7 3 4', tone: 'pink' }],
          },
        ],
      }),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The stack is a Go slice; last is the top. The loop pops, hooks after previous, and pushes next before child, just like the main way. The two lines after the loop, which tidy the ends, are the only real change.',
      ],
      note: 'Each room is pushed and popped once.',
      scene: {
        kind: 'code',
        code: 'type MultilevelNode struct {\n\tVal        int\n\tPrev, Next *MultilevelNode\n\tChild      *MultilevelNode\n}\n\nfunc flattenDoublyLinkedList(head *MultilevelNode) *MultilevelNode {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tstack := []*MultilevelNode{head}\n\tvar previous *MultilevelNode\n\tfor len(stack) > 0 {\n\t\tlast := len(stack) - 1\n\t\tnode := stack[last]\n\t\tstack = stack[:last]\n\t\tif previous != nil {\n\t\t\tprevious.Next = node\n\t\t\tnode.Prev = previous\n\t\t}\n\t\tif node.Next != nil {\n\t\t\tstack = append(stack, node.Next)\n\t\t}\n\t\tif node.Child != nil {\n\t\t\tstack = append(stack, node.Child)\n\t\t\tnode.Child = nil\n\t\t}\n\t\tprevious = node\n\t}\n\tif previous != nil {\n\t\tprevious.Next = nil\n\t}\n\thead.Prev = nil\n\treturn head\n}',
        notes: [
          {
            match: 'if head == nil',
            note: 'no rooms at all?',
            tone: 'red',
            role: 'guard',
            why: 'An empty building flattens to nothing, and head.Prev below would crash.',
          },
          {
            match: 'return nil',
            note: 'nothing to flatten',
            tone: 'red',
            role: 'guard',
            why: 'Leaves before head goes on the stack and before head.Prev is set; the example has rooms.',
          },
          {
            match: 'stack := []*MultilevelNode{head}',
            note: 'the to-do stack starts with room 1',
            tone: 'orange',
            role: 'setup',
            why: 'The stack holds rooms still to visit, in place of the call stack of the recursive way.',
          },
          {
            match: 'var previous *MultilevelNode',
            note: 'no prev yet',
            tone: 'green',
            role: 'setup',
            why: 'The last room joined to the route; nothing yet.',
          },
          {
            match: 'for len(stack) > 0',
            note: 'until the to-do pile is empty',
            tone: 'orange',
            role: 'loop',
            why: 'Every room goes on the pile once and comes off once.',
          },
          {
            match: 'last := len(stack) - 1',
            note: 'the top of the pile',
            tone: 'orange',
            role: 'lookup',
            why: 'The last item of the slice is the top of the stack.',
          },
          {
            match: 'node := stack[last]',
            note: 'take the top room…',
            tone: 'orange',
            role: 'pop',
            why: 'The top room is the next one on the route.',
          },
          {
            match: 'stack = stack[:last]',
            note: '…and pop it',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinks the slice, so the room is off the pile.',
          },
          {
            match: 'if previous != nil',
            note: 'a room before it?',
            tone: 'green',
            role: 'guard',
            why: 'The first room has nothing to hook onto.',
          },
          {
            match: 'previous.Next = node',
            note: 'hook it after prev…',
            tone: 'green',
            role: 'move',
            why: '2 now points to 5, its child, instead of 3.',
          },
          {
            match: 'node.Prev = previous',
            note: '…both ways',
            tone: 'green',
            role: 'move',
            why: 'And 5 points back to 2, so the route works both ways.',
          },
          {
            match: 'if node.Next != nil',
            note: 'a next room on this floor?',
            tone: 'teal',
            role: 'guard',
            why: 'The end of a floor has no next room to save for later.',
          },
          {
            match: 'stack = append(stack, node.Next)',
            note: 'push next first (it waits)',
            tone: 'teal',
            role: 'push',
            why: 'Pushed first, so it waits under the child: 3 waits while 5, 6, 8, 7 go.',
          },
          {
            match: 'if node.Child != nil',
            note: 'a floor below?',
            tone: 'purple',
            role: 'guard',
            why: 'Only rooms with a child have a floor to visit first.',
          },
          {
            match: 'stack = append(stack, node.Child)',
            note: 'push child on top (goes first)',
            tone: 'purple',
            role: 'push',
            why: 'On top, so the child floor is walked before the rest of this floor.',
          },
          {
            match: 'node.Child = nil',
            note: 'clear the child arrow',
            tone: 'purple',
            role: 'store',
            why: 'The child is now on the route, so its down-arrow must go.',
          },
          {
            match: 'previous = node',
            note: 'this room is the new prev',
            tone: 'green',
            role: 'update',
            why: 'The next room popped will hook onto this one.',
          },
          {
            match: 'if previous != nil',
            note: 'a last room on the route?',
            tone: 'yellow',
            role: 'guard',
            why: 'Guards the tidy-up, since only a non-empty route has a last room.',
          },
          {
            match: 'previous.Next = nil',
            note: 'tidy the tail: nothing after it',
            tone: 'yellow',
            role: 'store',
            why: 'The last room might still point to an old room, so make the route end here.',
          },
          {
            match: 'head.Prev = nil',
            note: 'tidy the head: nothing before it',
            tone: 'yellow',
            role: 'store',
            why: 'The route’s first room must have nothing before it.',
          },
          {
            match: 'return head',
            note: 'room 1 starts the flat route',
            tone: 'green',
            role: 'result',
            why: 'The first room never moves, so head now leads 1 ⇄ 2 ⇄ 5 ⇄ 6 ⇄ 8 ⇄ 7 ⇄ 3 ⇄ 4.',
          },
        ],
        cost: {
          time: 'every room pushed and popped once → O(n)',
          space: 'the stack of waiting rooms → O(n) at worst',
        },
      },
    },
  ],
};

export default spec;
