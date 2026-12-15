import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → [4, 3, 2, 1]; the list is unchanged afterwards.
 * Instrumented trace:
 *   call 1 › call 2 › call 3 › call 4 › call nil → returns []
 *   back in 4: append 4 → [4]
 *   back in 3: append 3 → [4, 3]
 *   back in 2: append 2 → [4, 3, 2]
 *   back in 1: append 1 → [4, 3, 2, 1]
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

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-print-from-end',
  title: 'How Print From End works',
  kicker: 'A one-way train, read from the last car back to the engine',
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
        footer: 'Arrows only point forward. How do we go backwards?',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Turn the train around?',
      tone: 'pink',
      body: [
        'One idea: flip every arrow, read the train, flip it all back. That [[red|changes the list]] while we work — not allowed here.',
        'Better: every car first asks the cars behind it for **their** numbers backwards, then adds its own number at the end.',
      ],
      note: 'The computer remembers every car still waiting for an answer. That memory is the call stack.',
      scene: {
        kind: 'cards',
        headline: 'Flip the arrows, or ask the rest?',
        cards: [
          {
            title: 'Flip the train',
            lines: ['reverse every arrow', 'read it, flip it back', 'the list gets changed'],
            value: 'no',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Ask the rest',
            lines: ['rest backwards first', 'then add my own number', 'no arrow ever moves'],
            value: '1 pass',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Rest first',
      title: 'My answer = the rest’s answer + me',
      tone: 'orange',
      body: [
        'Car 1 does not need to see the back of the train. It only needs one fact: what do cars [[purple|2, 3, 4]] say, backwards?',
        'If they say 4, 3, 2, car 1 just adds [[blue|1]] at the end. Each car asks the same small question of the car behind it.',
      ],
      note: 'The last question has an easy answer: past the last car (nil) there is nothing to say → [].',
      scene: {
        ...train,
        headline: 'Car 1 waits for the rest to answer',
        frames: [
          {
            hint: 'Car 1 asks cars 2, 3, 4 for their numbers backwards — then puts its own 1 last.',
            nodes: { '1': 'current', '2': 'frontier', '3': 'frontier', '4': 'frontier' },
            edges: [{ from: '1', to: '2', tone: 'orange' }],
            board: [
              { label: 'rest says', value: '4, 3, 2', tone: 'purple' },
              { label: 'car 1 adds', value: '1', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Walk to the end',
      title: 'Ask, ask, ask… until nil',
      tone: 'blue',
      body: [
        'Each call steps one car back and waits. The [[purple|stack]] shows the cars still waiting — the newest on the right.',
        'Nothing is written down yet: every car is waiting for the answer from behind it.',
      ],
      note: 'The shaded item is the top of the stack: the call running right now.',
      scene: {
        ...train,
        headline: 'Every call waits for the one behind',
        frames: [
          {
            hint: 'printFromEnd(1): not nil, so first ask the rest — call printFromEnd(2).',
            nodes: { '1': 'current' },
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'out', value: 'not yet', tone: 'pink' }],
          },
          {
            hint: 'printFromEnd(2) also waits for its rest: call printFromEnd(3).',
            nodes: { '1': 'visited', '2': 'current' },
            edges: [{ from: '1', to: '2', tone: 'orange' }],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [{ label: 'out', value: 'not yet', tone: 'pink' }],
          },
          {
            hint: 'printFromEnd(3) waits too: call printFromEnd(4).',
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['1', '2', '3'] },
            board: [{ label: 'out', value: 'not yet', tone: 'pink' }],
          },
          {
            hint: 'printFromEnd(4): its Next is nil, but it still asks — call printFromEnd(nil).',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
              { from: '3', to: '4', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
            board: [{ label: 'out', value: 'not yet', tone: 'pink' }],
          },
          {
            hint: 'printFromEnd(nil): no car here. The easy answer: an empty list [].',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              nil: 'current',
            },
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
              { from: '3', to: '4', tone: 'orange' },
              { from: '4', to: 'nil', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4', 'nil'] },
            board: [{ label: 'returns', value: '[]', tone: 'pink' }],
            say: { text: 'five calls open, nothing written yet', tone: 'ink' },
          },
        ],
      },
    },
    {
      id: 'unwind',
      label: 'Unwind',
      title: 'Answers come back, numbers go on',
      tone: 'green',
      body: [
        'Now the answers travel back toward the front. Each waiting car takes the list it is handed and adds [[blue|its own number]] at the end.',
        'The last car finishes first, so its number lands first.',
      ],
      note: 'Ticked cars have added their number. The arrows themselves never change.',
      scene: {
        ...train,
        headline: 'The stack pops, out grows',
        frames: [
          {
            hint: 'Back in car 4: it gets [] and appends 4 → [4]. Hand that back.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'done' },
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
            board: [{ label: 'out', value: '[4]', tone: 'pink' }],
          },
          {
            hint: 'Back in car 3: it gets [4] and appends 3 → [4, 3].',
            nodes: { '1': 'visited', '2': 'visited', '3': 'done', '4': 'done' },
            strip: { label: 'stack', items: ['1', '2', '3'] },
            board: [{ label: 'out', value: '[4, 3]', tone: 'pink' }],
          },
          {
            hint: 'Back in car 2: it gets [4, 3] and appends 2 → [4, 3, 2].',
            nodes: { '1': 'visited', '2': 'done', '3': 'done', '4': 'done' },
            strip: { label: 'stack', items: ['1', '2'] },
            board: [{ label: 'out', value: '[4, 3, 2]', tone: 'pink' }],
          },
          {
            hint: 'Back in car 1: it gets [4, 3, 2] and appends 1 → [4, 3, 2, 1]. Done!',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'out', value: '[4, 3, 2, 1]', tone: 'pink' }],
            say: { text: 'the first call is the last to finish', tone: 'green' },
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
        'The first call returns [[pink|[4, 3, 2, 1]]] — the cars read from the back.',
        'And the train is exactly as we found it: 1 → 2 → 3 → 4. We only **read** the arrows; we never changed one.',
      ],
      note: 'Answer: [4, 3, 2, 1].',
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
        'The function calls itself on head.Next first — that is the walk to the end — and appends head.Val only after that call comes back.',
      ],
      note: 'Ask first, add second — that order is the whole trick. Add first and the numbers come out 1, 2, 3, 4.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc printFromEnd(head *ListNode) []int {\n\tif head == nil {\n\t\treturn []int{}\n\t}\n\tout := printFromEnd(head.Next)\n\tout = append(out, head.Val)\n\treturn out\n}\n',
        notes: [
          {
            match: 'type ListNode struct {',
            note: 'a car: its number and the car behind',
            tone: 'blue',
            role: 'setup',
            why: "Each car knows only the car behind it, so the back of the train can't be reached without walking.",
          },
          {
            match: 'if head == nil {',
            note: 'past the last car: nothing to say',
            tone: 'red',
            role: 'guard',
            why: 'The smallest question has an answer without asking anyone: no cars, no numbers. This stops the asking.',
          },
          {
            match: 'return []int{}',
            note: 'the easy answer: []',
            tone: 'red',
            role: 'result',
            why: 'An empty list that car 4 can add its number to.',
          },
          {
            match: 'out := printFromEnd(head.Next)',
            note: 'ask the rest first — the stack grows',
            tone: 'purple',
            role: 'recurse',
            why: 'Car 1 waits for cars 2, 3, 4 to answer backwards before it writes anything.',
          },
          {
            match: 'out = append(out, head.Val)',
            note: 'then add my own number at the end',
            tone: 'pink',
            role: 'push',
            why: 'Appending after the call comes back makes car 4 land first and car 1 last: 4, 3, 2, 1.',
          },
          {
            match: 'return out',
            note: 'hand it back to the car in front',
            tone: 'green',
            role: 'result',
            why: 'We only read the arrows, so the train is still 1 → 2 → 3 → 4 afterwards.',
          },
        ],
        cost: {
          time: 'one call per car → O(n)',
          space: 'n waiting calls on the stack + the output → O(n)',
        },
      },
    },
  ],
};

export default spec;
