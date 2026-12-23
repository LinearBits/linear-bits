import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/tree-traversals/iterative-stack-and-indexed-queuePart2';
import { stepsPart3 } from '../_parts/tree-traversals/iterative-stack-and-indexed-queuePart3';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top, 2 and 3 under it, 4 and 5 under 2).
 * Instrumented variant (stack bottom → top, after each pop and its pushes):
 *   preorder   [1] · pop 1 [3 2] · pop 2 [3 5 4] · pop 4 [3 5] · pop 5 [3] · pop 3 []
 *              → [1, 2, 4, 5, 3]
 *   inorder    push 1, 2, 4 [1 2 4] · pop 4 (right nil) [1 2] · pop 2 → right 5 [1] ·
 *              push 5 [1 5] · pop 5 [1] · pop 1 → right 3 [] · push 3 [3] · pop 3 []
 *              → [4, 2, 5, 1, 3]
 *   postorder  [1] · pop 1 [2 3] · pop 3 [2] · pop 2 [4 5] · pop 5 [4] · pop 4 []
 *              notebook 1 3 2 5 4 · swap 0↔4 → 4 3 2 5 1 · swap 1↔3 → 4 5 2 3 1
 *   levelorder queue 1 → 1 2 3 → 1 2 3 4 5; head 0..4 takes 1 2 3 4 5; head 5 stops
 *              → [1, 2, 3, 4, 5]
 * An empty tree gives [].
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 42 },
    { id: '3', x: 72, y: 42 },
    { id: '4', x: 14, y: 80 },
    { id: '5', x: 42, y: 80 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
  ],
};

/** Written rooms green, rooms on the pile yellow, the room in hand orange. */
function pile(
  written: string[],
  piled: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of piled) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const stack = (items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'tree-traversals',
  solution: {
    approachId: 'iterative-stack-and-indexed-queue',
    label: 'Iterative stack and indexed queue',
    file: 'variants/iterative-stack-and-indexed-queue.go',
  },
  title: 'Tree Traversals with a pile and a line',
  kicker: 'Five treehouse rooms, four tours, and no function that calls itself',
  steps: [
    {
      id: 'story',
      label: 'The treehouse tour',
      title: 'Visit every room, in a set order',
      tone: 'teal',
      body: [
        'A treehouse has five rooms joined by ladders. Room [[teal|1]] is on top; rooms 2 and 3 hang under it; rooms 4 and 5 hang under room 2.',
        'A guide visits every room and writes its number in a notebook. The **order name** says when to write: preorder, inorder, postorder or levelorder.',
      ],
      note: 'Every room hangs from one room above it and has at most two rooms below: a left one and a right one. That is a binary tree.',
      scene: {
        kind: 'story',
        headline: 'Same rooms, different notebook orders',
        props: [
          { icon: 'tree', label: 'Treehouse', sub: '5 rooms, ladders', tone: 'teal', badge: '5' },
          { icon: 'person', label: 'Guide', sub: 'visits every room', tone: 'orange' },
          { icon: 'book', label: 'Notebook', sub: 'room numbers', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'walks', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'This time the guide keeps a pile of rooms and a line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A function that calls itself, or a pile?',
      tone: 'pink',
      body: [
        'The main way writes each walk as a function that **calls itself** for the left side and the right side. The computer quietly remembers the way back up.',
        'This way does that remembering in the open: a [[yellow|pile]] of rooms still to visit (a stack) for the three deep orders, and a [[purple|line]] with a moving head (a queue) for levelorder.',
      ],
      note: 'Same speed: every room once, O(n) time and O(n) space. Nothing calls itself, so a very tall tree can’t run out of call room. Postorder needs one trick.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember where to go',
        cards: [
          {
            title: 'Recursive walks',
            lines: ['each walk calls itself', 'write before/between/after', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Pile and line',
            lines: [
              'a stack for deep orders',
              'a queue with a moving head',
              'nothing calls itself',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'Same rooms, same notebooks. We follow the pile and line.',
      },
    },
    {
      id: 'pile',
      label: 'Last on, first off',
      title: 'A pile: the last room on comes off first',
      tone: 'yellow',
      body: [
        'A stack works like a pile of plates: you only ever take the **top** one. For preorder, take the top room, write it, then put its [[orange|right]] room on the pile and then its [[blue|left]] room.',
        'The left room went on last, so it comes off first. The left side is walked before the right, just like the main way.',
      ],
      note: 'Yellow rooms are on the pile, waiting. The top of the pile is the right end of the strip.',
      scene: {
        ...tree,
        headline: 'Push right, then left: left comes off first',
        frames: [
          {
            hint: 'The pile holds room 1 alone. The notebook is empty.',
            ...pile([], ['1'], null),
            strip: stack(['1']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Take 1 off the top and write it. Push its right room, 3, first.',
            ...pile([], ['3'], '1'),
            strip: stack(['3']),
            board: [{ label: 'out', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Then push its left room, 2. Room 2 is now on top, so it comes off next.',
            ...pile(['1'], ['3', '2'], null),
            tags: { '2': 'top' },
            strip: stack(['3', '2']),
            board: [{ label: 'out', value: '1', tone: 'orange' }],
            say: { text: 'right goes on first, so left comes off first', tone: 'yellow' },
          },
        ],
      },
    },
    {
      id: 'preorder',
      label: 'Preorder walk',
      title: 'Preorder: pop, write, push right, left',
      tone: 'orange',
      body: [
        'Keep going until the pile is empty: pop the top room, [[orange|write]] it, push its right room, push its left room. A missing room is simply not pushed.',
      ],
      note: 'Green = already in the notebook. Orange = written just now. Yellow = waiting on the pile.',
      scene: {
        ...tree,
        headline: 'preorder: me, left, right',
        frames: [
          {
            hint: 'The pile starts with room 1. The notebook is empty.',
            ...pile([], ['1'], null),
            strip: stack(['1']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Pop 1 and write it. Push 3, then 2: room 2 is on top.',
            ...pile([], ['3', '2'], '1'),
            strip: stack(['3', '2']),
            board: [{ label: 'out', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Pop 2 and write it. Push 5, then 4: room 4 is on top.',
            ...pile(['1'], ['3', '5', '4'], '2'),
            strip: stack(['3', '5', '4']),
            board: [{ label: 'out', value: '1 2', tone: 'orange' }],
          },
          {
            hint: 'Pop 4 and write it. It has no rooms below, so nothing is pushed.',
            ...pile(['1', '2'], ['3', '5'], '4'),
            strip: stack(['3', '5']),
            board: [{ label: 'out', value: '1 2 4', tone: 'orange' }],
          },
          {
            hint: 'Pop 5 and write it. Nothing to push.',
            ...pile(['1', '2', '4'], ['3'], '5'),
            strip: stack(['3']),
            board: [{ label: 'out', value: '1 2 4 5', tone: 'orange' }],
          },
          {
            hint: 'Pop 3 and write it. The pile is empty, so the tour is over.',
            ...pile(['1', '2', '4', '5'], [], '3'),
            strip: stack([]),
            board: [{ label: 'out', value: '1 2 4 5 3', tone: 'orange' }],
            say: { text: 'preorder: 1 2 4 5 3', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'inorder',
      label: 'Inorder walk',
      title: 'Inorder: slide left, then pop',
      tone: 'blue',
      body: [
        'Inorder can’t write a room on arrival. So the guide [[yellow|slides left]] as far as she can, piling every room on the way.',
        'When there is no more left, she pops the top room, [[blue|writes]] it, and steps to its right room. From there she slides left again.',
      ],
      note: 'A room on the pile is waiting for its left side to finish. That is the same wait the main way’s yellow rooms do.',
      scene: {
        ...tree,
        headline: 'inorder: left, me, right',
        frames: [
          {
            hint: 'Start: current is room 1 and the pile is empty.',
            tags: { '1': 'cur' },
            strip: stack([]),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Slide left as far as possible, piling each room on the way: 1, then 2, then 4.',
            ...pile([], ['1', '2', '4'], null),
            strip: stack(['1', '2', '4']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Room 4 has no left room. Pop 4 off the top and write it.',
            ...pile([], ['1', '2'], '4'),
            strip: stack(['1', '2']),
            board: [{ label: 'out', value: '4', tone: 'blue' }],
          },
          {
            hint: '4 has no right room, so pop again: 2. Write it, then step to its right room, 5.',
            ...pile(['4'], ['1'], '2'),
            tags: { '5': 'cur' },
            strip: stack(['1']),
            board: [{ label: 'out', value: '4 2', tone: 'blue' }],
          },
          {
            hint: 'From 5, slide left: pile 5. It has no left room.',
            ...pile(['4', '2'], ['1', '5'], null),
            strip: stack(['1', '5']),
            board: [{ label: 'out', value: '4 2', tone: 'blue' }],
          },
          {
            hint: 'Pop 5 and write it. It has no right room either.',
            ...pile(['4', '2'], ['1'], '5'),
            strip: stack(['1']),
            board: [{ label: 'out', value: '4 2 5', tone: 'blue' }],
          },
          {
            hint: 'Pop 1: its whole left side is done. Write it, then step right to 3.',
            ...pile(['4', '2', '5'], [], '1'),
            tags: { '3': 'cur' },
            strip: stack([]),
            board: [{ label: 'out', value: '4 2 5 1', tone: 'blue' }],
          },
          {
            hint: 'From 3, slide left: pile 3. It has no left room.',
            ...pile(['4', '2', '5', '1'], ['3'], null),
            strip: stack(['3']),
            board: [{ label: 'out', value: '4 2 5 1', tone: 'blue' }],
          },
          {
            hint: 'Pop 3 and write it. No right room and an empty pile: the tour is over.',
            ...pile(['4', '2', '5', '1'], [], '3'),
            strip: stack([]),
            board: [{ label: 'out', value: '4 2 5 1 3', tone: 'blue' }],
            say: { text: 'inorder: 4 2 5 1 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'postorder',
      label: 'Postorder walk',
      title: 'Postorder: me, right, left first',
      tone: 'green',
      body: [
        'Postorder writes a room only when leaving it, which is awkward with a pile. The trick: run the preorder pile with the two pushes swapped, [[blue|left]] first and then [[orange|right]].',
        'Now the right room is on top, so the notebook reads **me, right side, left side**. That is postorder exactly backwards!',
      ],
      note: 'Postorder is left, right, me. Read backwards, that is me, right, left.',
      scene: {
        ...tree,
        headline: 'Pop, write, push left, push right',
        frames: [
          {
            hint: 'The pile starts with room 1. The notebook is empty.',
            ...pile([], ['1'], null),
            strip: stack(['1']),
            board: [{ label: 'out', value: '—' }],
          },
          {
            hint: 'Pop 1 and write it. Push 2, then 3: this time the right room is on top.',
            ...pile([], ['2', '3'], '1'),
            strip: stack(['2', '3']),
            board: [{ label: 'out', value: '1', tone: 'green' }],
          },
          {
            hint: 'Pop 3 and write it. It has no rooms below.',
            ...pile(['1'], ['2'], '3'),
            strip: stack(['2']),
            board: [{ label: 'out', value: '1 3', tone: 'green' }],
          },
          {
            hint: 'Pop 2 and write it. Push 4, then 5: room 5 is on top.',
            ...pile(['1', '3'], ['4', '5'], '2'),
            strip: stack(['4', '5']),
            board: [{ label: 'out', value: '1 3 2', tone: 'green' }],
          },
          {
            hint: 'Pop 5 and write it.',
            ...pile(['1', '3', '2'], ['4'], '5'),
            strip: stack(['4']),
            board: [{ label: 'out', value: '1 3 2 5', tone: 'green' }],
          },
          {
            hint: 'Pop 4 and write it. The pile is empty.',
            ...pile(['1', '3', '2', '5'], [], '4'),
            strip: stack([]),
            board: [{ label: 'out', value: '1 3 2 5 4', tone: 'green' }],
            say: { text: 'me, right, left: 1 3 2 5 4 (backwards!)', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip the notebook',
      title: 'Flip it: swap the ends, step inwards',
      tone: 'green',
      body: [
        'To turn the notebook around, put a finger on each end. [[orange|Swap]] the two numbers, step both fingers one box inwards, and repeat until they meet.',
      ],
      note: 'Five boxes need only two swaps: the middle box stays where it is.',
      scene: {
        kind: 'array',
        headline: 'Reverse 1 3 2 5 4',
        rows: [{ label: 'notebook', values: [1, 3, 2, 5, 4] }],
        frames: [
          {
            hint: 'The notebook reads 1 3 2 5 4. left is on the first box, right on the last.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the two ends: 1 and 4 change places.',
            values: [[4, 3, 2, 5, 1]],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'orange', both: true }],
          },
          {
            hint: 'Step both fingers inwards and swap again: 3 and 5 change places.',
            values: [[4, 5, 2, 3, 1]],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 3, tone: 'orange', both: true }],
          },
          {
            hint: 'The fingers meet on the middle box, so the flip is done: 4 5 2 3 1.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            say: { text: 'postorder: 4 5 2 3 1', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
    ...stepsPart3,
  ],
};

export default spec;
