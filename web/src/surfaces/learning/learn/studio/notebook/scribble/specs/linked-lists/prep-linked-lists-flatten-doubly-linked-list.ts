import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: top level 1 ⇄ 2 ⇄ 3 ⇄ 4; 2's child is 5 ⇄ 6 ⇄ 7; 6's child is 8.
 * Answer: 1 ⇄ 2 ⇄ 5 ⇄ 6 ⇄ 8 ⇄ 7 ⇄ 3 ⇄ 4, every child nil.
 * Instrumented catalog solution (stack bottom → top):
 *   start [1]
 *   pop 1 (prev none)  push 2                  → [2]
 *   pop 2 link 1⇄2     push 3, child 5 (clear) → [3 5]
 *   pop 5 link 2⇄5 (2.next was 3)  push 6      → [3 6]
 *   pop 6 link 5⇄6     push 7, child 8 (clear) → [3 7 8]
 *   pop 8 link 6⇄8 (6.next was 7)              → [3 7]
 *   pop 7 link 8⇄7 (7.prev was 6)              → [3]
 *   pop 3 link 7⇄3 (3.prev was 2)  push 4      → [4]
 *   pop 4 link 3⇄4                             → []
 * Between "2.next = 5" and "3.prev = 7" the old 2⇄3 link is half there (3 still
 * points back at 2); same for 6⇄7. Those frames draw it red and dashed.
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
/** A two-way link not yet part of the flat line. */
const old = (from: string, to: string): Edge => ({ from, to, tone: 'faint' });
/** A two-way link in the flat line. */
const flat = (from: string, to: string): Edge => ({ from, to, tone: 'green' });
/** A child pointer (purple arrow down to a side list). */
const child = (from: string, to: string): Edge => ({ from, to, tone: 'purple', style: 'dashed' });
const childGone = (from: string, to: string): Edge => ({
  from,
  to,
  tone: 'purple',
  style: 'cross',
});
/** Only one side still points: the other end has been rewired. */
const half = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'dashed' });
const broken = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

/** Nodes already placed in the flat line (in order), the one just popped, and the stack. */
function state(placed: string[], stack: string[]): Pick<GraphFrame, 'nodes' | 'tags' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tags: Record<string, string> = {};
  placed.forEach((id, i) => {
    nodes[id] = i === placed.length - 1 ? 'current' : 'visited';
    tags[id] = `#${i + 1}`;
  });
  for (const id of stack) nodes[id] = 'frontier';
  return { nodes, tags, strip: { label: 'stack', items: stack } };
}

const prevChip = (prev: string) => ({ label: 'prev', value: prev, tone: 'green' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-flatten-doubly-linked-list',
  title: 'How Flatten a Multilevel List works',
  kicker: 'A museum hallway with side wings, turned into one walking route',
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
        footer: 'Each wing goes right after the room that opens it.',
      },
    },
    {
      id: 'map',
      label: 'Three levels',
      title: 'A list with lists hanging off it',
      tone: 'blue',
      body: [
        'Each room is a node with **prev** and **next** (the two-way grey links) and maybe a **child**: the [[purple|purple arrow]] down to a side list.',
        'Flat means: one row of two-way links, and no child arrows left.',
      ],
      scene: fit({
        ...levels,
        headline: 'Grey = prev/next, purple = child',
        frames: [
          {
            hint: 'Top level 1 2 3 4. Child of 2: 5 6 7. Child of 6: 8.',
            nodes: { '1': 'current' },
            tags: { '1': 'head' },
            tones: { '5': 'purple', '6': 'purple', '7': 'purple', '8': 'orange' },
            edges: [
              old('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              child('2', '5'),
              child('6', '8'),
            ],
          },
        ],
      }),
    },
    {
      id: 'two-ways',
      label: 'Which order?',
      title: 'Floor by floor goes wrong',
      tone: 'pink',
      body: [
        'Gluing each level after the one above gives 1 2 3 4 5 6 7 8. But then wing 5 6 7 comes after room 4 — far from its door in room 2.',
        'The right route takes each side trip [[green|the moment you reach its door]]: 1 2 5 6 8 7 3 4.',
      ],
      note: 'Side trip first, then the rest of the hallway: that is a depth-first walk.',
      scene: {
        kind: 'cards',
        headline: 'Level by level, or side trip first?',
        cards: [
          {
            title: 'Level by level',
            lines: ['all of the top level', 'then every wing after', 'wing far from its door'],
            value: '1…4 5…8',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Side trip first',
            lines: ['reach a door → go in', 'finish the wing', 'come back, carry on'],
            value: '1 2 5 6 8',
            tone: 'green',
            icon: 'door',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The stack trick',
      title: 'Push next first, child on top',
      tone: 'orange',
      body: [
        'Keep a [[orange|stack]] of rooms still to visit. Take the top room, hook it after the previous one, then push its **next** room, and then its **child** on top.',
        'The child is on top, so the side trip pops first. The next room waits underneath until the whole wing is done.',
      ],
      note: 'Pushing the child also clears the child arrow: in the flat list nobody has a child.',
      scene: fit({
        ...levels,
        headline: 'At room 2: push 3, then push 5 on top',
        frames: [
          {
            hint: 'Room 2 pushes its next (3), then its child (5). 5 is on top, so 5 comes next.',
            ...state(['1', '2'], ['3', '5']),
            edges: [
              flat('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              childGone('2', '5'),
              child('6', '8'),
            ],
            board: [prevChip('2')],
          },
        ],
      }),
    },
    {
      id: 'walk',
      label: 'Flatten it',
      title: 'Pop, hook on, push',
      tone: 'green',
      body: [
        'Each move pops the top room, hooks it after [[green|prev]] (both ways), pushes its next and then its child, and makes it the new prev.',
        'Tags #1, #2… show each room’s place in the flat route. Dashed rings are rooms waiting on the stack.',
      ],
      note: 'Red dashes: a link where only one side still points — the other side was already rewired.',
      scene: {
        ...levels,
        headline: 'Green = the flat route so far',
        frames: [
          {
            hint: 'Start: the stack holds only the head, room 1. No prev yet.',
            nodes: { '1': 'frontier' },
            strip: { label: 'stack', items: ['1'] },
            edges: [
              old('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              child('2', '5'),
              child('6', '8'),
            ],
            board: [prevChip('none')],
          },
          {
            hint: 'Pop 1. Nothing before it, so its prev stays empty. Push its next, 2.',
            ...state(['1'], ['2']),
            edges: [
              old('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              child('2', '5'),
              child('6', '8'),
            ],
            board: [prevChip('1')],
          },
          {
            hint: 'Pop 2, hook 1 ⇄ 2. Push next 3, then child 5 — and clear 2’s child arrow.',
            ...state(['1', '2'], ['3', '5']),
            edges: [
              flat('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              childGone('2', '5'),
              child('6', '8'),
            ],
            board: [prevChip('2')],
          },
          {
            hint: 'Pop 5, hook 2 ⇄ 5. Now 2’s next is 5, not 3 (3 still points back at 2). Push 6.',
            ...state(['1', '2', '5'], ['3', '6']),
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              half('2', '3'),
              old('3', '4'),
              old('5', '6'),
              old('6', '7'),
              child('6', '8'),
            ],
            board: [prevChip('5')],
          },
          {
            hint: 'Pop 6, hook 5 ⇄ 6. Push next 7, then child 8 on top, and clear 6’s child.',
            ...state(['1', '2', '5', '6'], ['3', '7', '8']),
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              half('2', '3'),
              old('3', '4'),
              flat('5', '6'),
              old('6', '7'),
              childGone('6', '8'),
            ],
            board: [prevChip('6')],
          },
          {
            hint: 'Pop 8, hook 6 ⇄ 8. 6’s next is now 8, not 7. Room 8 has nothing to push.',
            ...state(['1', '2', '5', '6', '8'], ['3', '7']),
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              half('2', '3'),
              old('3', '4'),
              flat('5', '6'),
              flat('8', '6'),
              half('6', '7'),
            ],
            board: [prevChip('8')],
          },
          {
            hint: 'Pop 7, hook 8 ⇄ 7. 7’s prev is now 8, so the old 6 ⇄ 7 link is gone.',
            ...state(['1', '2', '5', '6', '8', '7'], ['3']),
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              half('2', '3'),
              old('3', '4'),
              flat('5', '6'),
              flat('8', '6'),
              broken('6', '7'),
              flat('8', '7'),
            ],
            board: [prevChip('7')],
            say: { text: 'the wing is done — back to the hallway', tone: 'green' },
          },
          {
            hint: 'Pop 3, hook 7 ⇄ 3. 3’s prev is now 7, so 2 ⇄ 3 is gone. Push next 4.',
            ...state(['1', '2', '5', '6', '8', '7', '3'], ['4']),
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              broken('2', '3'),
              old('3', '4'),
              flat('5', '6'),
              flat('8', '6'),
              flat('8', '7'),
              flat('7', '3'),
            ],
            board: [prevChip('3')],
          },
          {
            hint: 'Pop 4, hook 3 ⇄ 4. The stack is empty: the route is flat.',
            ...state(['1', '2', '5', '6', '8', '7', '3', '4'], []),
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              flat('3', '4'),
              flat('5', '6'),
              flat('8', '6'),
              flat('8', '7'),
              flat('7', '3'),
            ],
            board: [prevChip('4')],
          },
        ],
      },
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
      note: 'Answer: 1 ⇄ 2 ⇄ 5 ⇄ 6 ⇄ 8 ⇄ 7 ⇄ 3 ⇄ 4.',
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
            edges: [
              flat('1', '2'),
              flat('5', '2'),
              flat('5', '6'),
              flat('8', '6'),
              flat('8', '7'),
              flat('7', '3'),
              flat('3', '4'),
            ],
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
        'The stack is a Go slice: the last element is the top. Each pass pops one room, hooks it after prev, and pushes next before child.',
      ],
      note: 'Each room is pushed and popped once.',
      scene: {
        kind: 'code',
        code: 'type MultilevelNode struct {\n\tVal        int\n\tPrev, Next *MultilevelNode\n\tChild      *MultilevelNode\n}\n\nfunc flattenDoublyLinkedList(head *MultilevelNode) *MultilevelNode {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tstack := []*MultilevelNode{head}\n\tvar prev *MultilevelNode\n\tfor len(stack) > 0 {\n\t\tnode := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif prev != nil {\n\t\t\tprev.Next = node\n\t\t\tnode.Prev = prev\n\t\t} else {\n\t\t\tnode.Prev = nil\n\t\t}\n\t\tif node.Next != nil {\n\t\t\tstack = append(stack, node.Next)\n\t\t}\n\t\tif node.Child != nil {\n\t\t\tstack = append(stack, node.Child)\n\t\t\tnode.Child = nil\n\t\t}\n\t\tprev = node\n\t}\n\treturn head\n}\n',
        notes: [
          {
            match: 'Prev, Next *MultilevelNode',
            note: 'the two-way grey links',
            tone: 'blue',
            role: 'setup',
            why: 'Both must be fixed, so the flat route can be walked forwards and backwards.',
          },
          {
            match: 'Child      *MultilevelNode',
            note: 'the purple arrow to a side list',
            tone: 'purple',
            role: 'setup',
            why: 'Flat means every child arrow is gone at the end.',
          },
          {
            match: 'if head == nil {',
            note: 'no rooms → nothing to flatten',
            tone: 'red',
            role: 'guard',
            why: 'An empty hallway stays empty.',
          },
          {
            match: 'return nil',
            note: 'empty route',
            tone: 'red',
            role: 'result',
            why: 'Nothing to hand back.',
          },
          {
            match: 'stack := []*MultilevelNode{head}',
            note: 'the stack starts with room 1',
            tone: 'orange',
            role: 'setup',
            why: 'The stack holds rooms still to visit; its top is always the next room on the route.',
          },
          {
            match: 'var prev *MultilevelNode',
            note: 'no room on the route yet',
            tone: 'green',
            role: 'setup',
            why: 'prev is the last room hooked on; each popped room goes after it.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'rooms still waiting?',
            tone: 'orange',
            role: 'loop',
            why: 'Every room is pushed once and popped once, so the loop visits all 8.',
          },
          {
            match: 'node := stack[len(stack)-1]',
            note: 'take the top room…',
            tone: 'orange',
            role: 'lookup',
            why: 'The last element of a Go slice is the top of the stack.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: '…and pop it',
            tone: 'orange',
            role: 'pop',
            why: 'Shortens the slice by one, removing the top room.',
          },
          {
            match: 'if prev != nil {',
            note: 'is there a room before it?',
            tone: 'green',
            role: 'branch',
            why: 'Only room 1 has nothing before it.',
          },
          {
            match: 'prev.Next = node',
            note: 'hook it after prev…',
            tone: 'green',
            role: 'move',
            why: '2.next becomes 5, not 3: the side wing goes right after its door.',
          },
          {
            match: 'node.Prev = prev',
            note: '…both ways',
            tone: 'green',
            role: 'move',
            why: 'Fixes the back link too, so 3 stops pointing back at 2 when it is hooked after 7.',
          },
          {
            match: 'node.Prev = nil',
            note: 'the first room has no prev',
            tone: 'green',
            role: 'store',
            why: 'Room 1 starts the route.',
          },
          {
            match: 'if node.Next != nil {',
            note: 'has a next room?',
            tone: 'teal',
            role: 'guard',
            why: 'The end of a level has no next to push.',
          },
          {
            match: 'stack = append(stack, node.Next)',
            note: 'push next first (it waits)',
            tone: 'teal',
            role: 'push',
            why: 'Pushed under the child, so room 3 waits until the whole wing 5 6 8 7 is done.',
          },
          {
            match: 'if node.Child != nil {',
            note: 'a side door here?',
            tone: 'purple',
            role: 'guard',
            why: 'Rooms 2 and 6 open side wings.',
          },
          {
            match: 'stack = append(stack, node.Child)',
            note: 'push child on top (goes first)',
            tone: 'purple',
            role: 'push',
            why: 'On top of the stack, so the side trip is popped next, the moment we reach its door.',
          },
          {
            match: 'node.Child = nil',
            note: 'clear the child arrow',
            tone: 'purple',
            role: 'store',
            why: 'The wing is now on the main route, so the purple arrow must go.',
          },
          {
            match: 'prev = node',
            note: 'this room is the new prev',
            tone: 'green',
            role: 'move',
            why: 'The next popped room hooks after this one.',
          },
          {
            match: 'return head',
            note: '1, 2, 5, 6, 8, 7, 3, 4',
            tone: 'pink',
            role: 'result',
            why: 'The route still starts at room 1, so the old head is the answer.',
          },
        ],
        cost: {
          time: 'every room pushed and popped once → O(n)',
          space: 'the stack holds waiting rooms → O(n) at worst',
        },
      },
    },
  ],
};

export default spec;
