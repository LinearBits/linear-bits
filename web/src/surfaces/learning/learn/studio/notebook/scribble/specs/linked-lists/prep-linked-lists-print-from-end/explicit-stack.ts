import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → [4, 3, 2, 1] (same as the reference); the list is unchanged.
 * Instrumented trace of the explicit-stack walk:
 *   push 1 → [1], push 2 → [1 2], push 3 → [1 2 3], push 4 → [1 2 3 4]; current = nil
 *   index 3: append 4 → [4]      index 2: append 3 → [4 3]
 *   index 1: append 2 → [4 3 2]  index 0: append 1 → [4 3 2 1]; index −1 stops the loop
 *   the stack slice is still [1 2 3 4] — it is read backwards, never popped.
 */

const train: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 6, y: 40 },
    { id: '2', x: 28, y: 40 },
    { id: '3', x: 50, y: 40 },
    { id: '4', x: 72, y: 40 },
    { id: 'nil', x: 94, y: 40 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
    { from: '4', to: 'nil' },
  ],
};

const stack = [1, 2, 3, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-print-from-end',
  solution: {
    approachId: 'explicit-stack',
    label: 'Explicit stack',
    file: 'variants/explicit-stack.go',
  },
  title: 'Print From End with a stack',
  kicker: 'Walk the train once, pile up its numbers, then read the pile from the top',
  steps: [
    {
      id: 'story',
      label: 'The one-way train',
      title: 'Read the train back to front',
      tone: 'teal',
      body: [
        'A toy train has four cars numbered [[blue|1, 2, 3, 4]]. Each car only knows the car behind it, so you can only walk from the front to the back.',
        'Read the numbers from the **last** car to the first — and do not uncouple a single car.',
      ],
      note: 'The cars are a linked list: each node holds a number and a Next arrow.',
      scene: {
        kind: 'story',
        headline: 'Say the numbers from the back: 4 3 2 1',
        props: [
          { icon: 'car', label: 'Four cars', sub: '1 → 2 → 3 → 4', tone: 'blue', badge: '4' },
          { icon: 'scroll', label: 'Read out', sub: '4, 3, 2, 1', tone: 'pink' },
          { icon: 'lock', label: 'Hands off', sub: 'no car moves', tone: 'orange' },
        ],
        arrows: [{ from: 0, to: 1, tone: 'faint', dashed: true }],
        footer: 'This time: pile the numbers up, then read the pile.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Waiting calls, or a pile you can see?',
      tone: 'pink',
      body: [
        'The main way asks the rest of the train first: each car waits for the cars behind it, then adds its own number. Those waiting calls are a stack the computer keeps for us.',
        'This way builds that stack **ourselves**: walk front to back once, put each number on a [[purple|pile]], then read the pile from the top down.',
      ],
      note: 'Same O(n) time and O(n) memory both ways. This one just never has n calls open at once.',
      scene: {
        kind: 'cards',
        headline: 'A hidden stack, or one in plain sight',
        cards: [
          {
            title: 'Ask the rest',
            lines: ['each car asks the rest', 'adds its own number last', 'the main way'],
            value: 'n calls',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Pile it up',
            lines: ['walk the train once', 'push each number on a pile', 'read the pile top-down'],
            value: 'one slice',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
        footer: 'Here we follow the pile.',
      },
    },
    {
      id: 'idea',
      label: 'Last in, first out',
      title: 'A pile hands back its newest first',
      tone: 'orange',
      body: [
        'Put plates on a pile: 1, then 2, then 3, then 4. Which one can you grab first? The [[pink|top]] one — the 4, the last one you put down.',
        'So pushing the cars front to back and reading the pile from the top gives the numbers [[green|back to front]].',
      ],
      note: 'Our pile is a Go slice lying on its side: index 0 is the bottom, the last index is the top.',
      scene: {
        kind: 'array',
        headline: 'Last in, first out',
        rows: [{ label: 'stack', values: stack }],
        frames: [
          {
            hint: 'Pushed in the order 1, 2, 3, 4: the 1 lies at the bottom, the 4 on top.',
            pointers: [
              { at: 0, label: 'bottom', tone: 'blue' },
              { at: 3, label: 'top', tone: 'pink' },
            ],
            marks: [{ from: 3, tone: 'pink', style: 'ring' }],
            board: [{ label: 'pushed', value: '1, 2, 3, 4', tone: 'purple' }],
          },
          {
            hint: 'Read from the top down: 4, 3, 2, 1 — exactly the train from the back.',
            pointers: [{ at: 3, label: 'top', tone: 'pink' }],
            marks: [{ from: 3, tone: 'pink', style: 'ring' }],
            hops: [{ from: 3, to: 0, tone: 'green', label: 'read' }],
            board: [{ label: 'read', value: '4, 3, 2, 1', tone: 'green' }],
            say: { text: 'newest first', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the pile',
      title: 'Walk the train, fill the pile',
      tone: 'blue',
      body: [
        '[[orange|current]] starts on car 1. At each car, push its number onto the [[purple|stack]], then step to the next car.',
        'When current reaches nil, every number is on the pile — and the 4 is on top.',
      ],
      note: 'Only reading here: current.Next is followed, never changed. The shaded item is the top.',
      scene: {
        ...train,
        headline: 'Push, step, push, step…',
        frames: [
          {
            hint: 'head is not nil, so begin: an empty stack, and current on car 1.',
            nodes: { '1': 'current' },
            tags: { '1': 'cur' },
            board: [{ label: 'stack', value: 'empty', tone: 'purple' }],
          },
          {
            hint: 'Push car 1’s number: stack = [1]. current steps to car 2.',
            nodes: { '1': 'done', '2': 'current' },
            tags: { '2': 'cur' },
            edges: [{ from: '1', to: '2', tone: 'orange' }],
            strip: { label: 'stack', items: ['1'] },
          },
          {
            hint: 'Push 2: stack = [1, 2]. current steps to car 3.',
            nodes: { '1': 'done', '2': 'done', '3': 'current' },
            tags: { '3': 'cur' },
            edges: [{ from: '2', to: '3', tone: 'orange' }],
            strip: { label: 'stack', items: ['1', '2'] },
          },
          {
            hint: 'Push 3: stack = [1, 2, 3]. current steps to car 4.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'current' },
            tags: { '4': 'cur' },
            edges: [{ from: '3', to: '4', tone: 'orange' }],
            strip: { label: 'stack', items: ['1', '2', '3'] },
          },
          {
            hint: 'Push 4: stack = [1, 2, 3, 4]. current steps to nil, so the walk ends.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', nil: 'current' },
            tags: { nil: 'cur' },
            edges: [{ from: '4', to: 'nil', tone: 'orange' }],
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
            say: { text: 'all four on the pile, 4 on top', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'read-back',
      label: 'Read it back',
      title: 'Read the pile from the top',
      tone: 'green',
      body: [
        'result starts empty, with room for 4 numbers. [[orange|index]] starts at the top of the pile, len(stack) − 1 = 3, and walks down to 0.',
        'Each step copies stack[index] onto the end of result. The pile is only **read** — nothing is taken off it.',
      ],
      note: 'Reading backwards by index does the same job as popping, and leaves the stack as it was.',
      scene: {
        kind: 'array',
        headline: 'Top of the pile → end of result',
        rows: [
          { label: 'stack', values: stack },
          { label: 'result', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: result is empty. index = len(stack) − 1 = 3, the top of the pile.',
            pointers: [{ row: 0, at: 3, label: 'index', tone: 'orange' }],
            board: [{ label: 'result', value: '[ ]', tone: 'pink' }],
          },
          {
            hint: 'index 3: append stack[3] = 4, so result = [4]. Then index steps down.',
            values: [stack, [4, '', '', '']],
            pointers: [{ row: 0, at: 3, label: 'index', tone: 'orange' }],
            links: [{ from: [0, 3], to: [1, 0], tone: 'pink' }],
            board: [{ label: 'result', value: '[4]', tone: 'pink' }],
          },
          {
            hint: 'index 2: append stack[2] = 3, so result = [4, 3].',
            values: [stack, [4, 3, '', '']],
            pointers: [{ row: 0, at: 2, label: 'index', tone: 'orange' }],
            marks: [{ row: 0, from: 3, tone: 'green', style: 'done' }],
            links: [{ from: [0, 2], to: [1, 1], tone: 'pink' }],
            board: [{ label: 'result', value: '[4, 3]', tone: 'pink' }],
          },
          {
            hint: 'index 1: append stack[1] = 2, so result = [4, 3, 2].',
            values: [stack, [4, 3, 2, '']],
            pointers: [{ row: 0, at: 1, label: 'index', tone: 'orange' }],
            marks: [{ row: 0, from: 2, to: 3, tone: 'green', style: 'done' }],
            links: [{ from: [0, 1], to: [1, 2], tone: 'pink' }],
            board: [{ label: 'result', value: '[4, 3, 2]', tone: 'pink' }],
          },
          {
            hint: 'index 0: append stack[0] = 1, so result = [4, 3, 2, 1].',
            values: [stack, [4, 3, 2, 1]],
            pointers: [{ row: 0, at: 0, label: 'index', tone: 'orange' }],
            marks: [{ row: 0, from: 1, to: 3, tone: 'green', style: 'done' }],
            links: [{ from: [0, 0], to: [1, 3], tone: 'pink' }],
            board: [{ label: 'result', value: '[4, 3, 2, 1]', tone: 'pink' }],
          },
          {
            hint: 'index becomes −1, below the bottom of the pile, so the loop stops.',
            pointers: [{ row: 0, at: -1, label: 'index', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'result', value: '[4, 3, 2, 1]', tone: 'pink' },
              { label: 'stack', value: 'still [1, 2, 3, 4]', tone: 'purple' },
            ],
            say: { text: 'every number copied, top to bottom', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Backwards, and nothing moved',
      tone: 'pink',
      body: [
        'The function returns [[pink|4, 3, 2, 1]] — the cars read from the back.',
        'And the train is exactly as we found it: 1 → 2 → 3 → 4. We only **read** the arrows; we never changed one.',
      ],
      note: 'Answer: [4, 3, 2, 1]. An empty train (head = nil) returns [] straight away.',
      scene: {
        ...train,
        headline: 'Same train, numbers read from the back',
        frames: [
          {
            hint: 'The arrows still run 1 → 2 → 3 → 4 → nil.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: { '1': '4th', '2': '3rd', '3': '2nd', '4': '1st' },
            board: [
              { label: 'returns', value: '[4, 3, 2, 1]', tone: 'pink' },
              { label: 'list', value: 'unchanged', tone: 'green' },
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
        'The first loop is the walk that fills the pile. The second loop reads it from the top: index runs from len(stack) − 1 down to 0.',
      ],
      note: 'Two plain loops, no calls: the stack is a slice we can see.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc printFromEnd(head *ListNode) []int {\n\tif head == nil {\n\t\treturn []int{}\n\t}\n\tstack := make([]int, 0)\n\tfor current := head; current != nil; current = current.Next {\n\t\tstack = append(stack, current.Val)\n\t}\n\tresult := make([]int, 0, len(stack))\n\tfor index := len(stack) - 1; index >= 0; index-- {\n\t\tresult = append(result, stack[index])\n\t}\n\treturn result\n}',
        notes: [
          {
            match: 'if head == nil',
            note: 'no train: return an empty list',
            tone: 'red',
            role: 'guard',
            why: 'An empty train prints nothing.',
          },
          {
            match: 'return []int{}',
            note: 'nothing to print',
            tone: 'red',
            role: 'guard',
            why: 'An empty slice, not nil, so the caller still gets a list; the 4-car train skips it.',
          },
          {
            match: 'stack := make([]int, 0)',
            note: 'the pile starts empty',
            tone: 'purple',
            role: 'setup',
            why: 'A slice used as a stack replaces the call stack of the recursive way.',
          },
          {
            match: 'for current := head; current != nil',
            note: 'walk the train front to back once',
            tone: 'blue',
            role: 'loop',
            why: 'The list only goes forwards, so it is walked once to collect its numbers.',
          },
          {
            match: 'stack = append(stack, current.Val)',
            note: 'push this car’s number on top',
            tone: 'purple',
            role: 'push',
            why: '1, 2, 3, 4 go on: the last number ends on top.',
          },
          {
            match: 'result := make([]int, 0, len(stack))',
            note: 'room for every number',
            tone: 'green',
            role: 'setup',
            why: 'Exactly one slot per number, so it never regrows.',
          },
          {
            match: 'for index := len(stack) - 1',
            note: 'start at the top, walk down to 0',
            tone: 'orange',
            role: 'loop',
            why: 'Reading from index 3 down to 0 is reading from the top of the pile.',
          },
          {
            match: 'result = append(result, stack[index])',
            note: 'copy the top-most unread number',
            tone: 'pink',
            role: 'push',
            why: '4, then 3, 2, 1: the pile read backwards, never popped.',
          },
          {
            match: 'return result',
            note: 'tail to head; the list is untouched',
            tone: 'green',
            role: 'result',
            why: '[4 3 2 1], and the train itself is unchanged.',
          },
        ],
        cost: {
          time: 'one walk to fill, one to read back → O(n)',
          space: 'the stack and the result, n each → O(n)',
        },
      },
    },
  ],
};

export default spec;
