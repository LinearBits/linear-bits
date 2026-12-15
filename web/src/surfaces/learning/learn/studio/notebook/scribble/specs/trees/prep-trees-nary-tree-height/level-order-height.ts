import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): the N-ary tree [1, null, 3, 2, 4, null, 5, 6] → 3.
 * (1 on top with children 3, 2, 4 in that order; 3 has children 5 and 6.)
 * Instrumented variant (the queue slice never shrinks; head walks along it):
 *   round 1: head 0, end 1 · take 1 → queue [1 3 2 4], head 1 · height 1
 *   round 2: head 1, end 4 · take 3 → queue [1 3 2 4 5 6] · take 2 · take 4, head 4 · height 2
 *   round 3: head 4, end 6 · take 5 · take 6, head 6 · height 3
 *   head 6 = len 6 → stop, return 3
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '3', x: 20, y: 44 },
    { id: '2', x: 50, y: 44 },
    { id: '4', x: 80, y: 44 },
    { id: '5', x: 9, y: 84 },
    { id: '6', x: 31, y: 84 },
  ],
  edges: [
    { from: '1', to: '3' },
    { from: '1', to: '2' },
    { from: '1', to: '4' },
    { from: '3', to: '5' },
    { from: '3', to: '6' },
  ],
};

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-height',
  solution: {
    approachId: 'level-order-height',
    label: 'Level-order height',
    file: 'variants/level-order-height.go',
  },
  title: 'N-ary Tree Height by counting rows',
  kicker: 'Line the family up one generation at a time and count the generations',
  steps: [
    {
      id: 'story',
      label: 'A family tree',
      title: 'How many generations deep?',
      tone: 'teal',
      body: [
        'Grandma 1 has three kids: 3, 2 and 4. Kid 3 has two kids of their own, 5 and 6. Anyone may have **any number** of kids, even none.',
        'How many generations does the family have, from grandma down to the youngest line? That is the tree’s [[teal|height]]: the number of people on the longest line down.',
      ],
      note: 'An empty family has height 0.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, -, 3, 2, 4, -, 5, 6]',
        props: [
          { icon: 'person', label: 'Grandma 1', sub: '3 kids', tone: 'teal', badge: '3' },
          { icon: 'tree', label: 'Family tree', sub: '6 people', tone: 'green' },
          { icon: 'calendar', label: 'Generations', sub: 'longest line down', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'tops', tone: 'faint' },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'This time: call the family in one generation at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask the kids, or count the rows?',
      tone: 'pink',
      body: [
        'The main way asks every kid for their height, keeps the tallest answer, and adds 1.',
        'This way never asks anyone anything. It [[pink|lines the family up]], one whole generation after another, and simply [[green|counts the generations]].',
      ],
      note: 'Both meet every person once: O(n). The main way only remembers one line down (O(h)); this queue ends up holding everyone (O(n)).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the height',
        cards: [
          {
            title: 'Ask the kids',
            lines: ['each person asks their kids', 'keep the tallest answer', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Count the rows',
            lines: ['line up by generation', 'one row at a time', 'height = number of rows'],
            value: 'O(n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the row count.',
      },
    },
    {
      id: 'rows',
      label: 'One row each',
      title: 'Every generation is one row',
      tone: 'orange',
      body: [
        'Grandma is row 1. Her kids 3, 2 and 4 are row 2. Their kids 5 and 6 are row 3.',
        'The longest line down passes through [[orange|one person in every row]], so the number of rows **is** the height.',
      ],
      note: 'We never need to know which line is the longest, only how many rows there are.',
      scene: {
        ...tree,
        headline: 'Pink = row 1, blue = row 2, green = row 3',
        frames: [
          {
            hint: 'Three rows of people. The line 1 – 3 – 5 has one person in each row.',
            nodes: { '1': 'done', '3': 'done', '2': 'done', '4': 'done', '5': 'done', '6': 'done' },
            tones: {
              '1': 'pink',
              '3': 'blue',
              '2': 'blue',
              '4': 'blue',
              '5': 'green',
              '6': 'green',
            },
            tags: {
              '1': 'row 1',
              '3': 'row 2',
              '2': 'row 2',
              '4': 'row 2',
              '5': 'row 3',
              '6': 'row 3',
            },
            say: { text: 'height = number of rows', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'end-mark',
      label: 'Mark the row’s end',
      title: 'Freeze where the row ends',
      tone: 'purple',
      body: [
        'Everyone waits in one long queue. **head** points at the next person to call. Kids always join at the [[teal|back]].',
        'Before calling a row, write down [[purple|end]], the queue’s length right now. Kids who join during the row land after end, so they wait for the next row.',
      ],
      note: 'The Go queue never removes anyone: head just moves past them.',
      scene: {
        kind: 'array',
        headline: 'Calling row 2',
        rows: [{ label: 'queue', values: [1, 3, 2, 4, _, _] }],
        frames: [
          {
            hint: 'Row 2 is about to start: head is at 3, and the queue is 4 long, so end = 4.',
            pointers: [
              { at: 1, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
          },
          {
            hint: 'Calling 3 adds its kids 5 and 6 at the back. They are past end, so not in this row.',
            values: [[1, 3, 2, 4, 5, 6]],
            pointers: [
              { at: 2, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { from: 4, to: 5, tone: 'teal', style: 'ring' },
            ],
            say: { text: 'end stays 4: 5 and 6 wait', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Call row by row',
      title: 'Call one row, then count it',
      tone: 'green',
      body: [
        'Each round: freeze end, call everyone from head up to end, and add their kids at the back. When head reaches end, the row is done: [[green|height + 1]].',
        'When head runs past the last person in the queue, nobody is left.',
      ],
      note: 'Shaded boxes are people already called, in their row’s colour.',
      scene: {
        kind: 'array',
        headline: 'The queue, with head and end',
        rows: [{ label: 'queue', values: [1, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Start: the queue holds only grandma 1. head = 0, height = 0.',
            pointers: [{ at: 0, label: 'head', tone: 'blue' }],
            board: [{ label: 'height', value: '0' }],
          },
          {
            hint: 'Round 1: the queue is 1 long, so end = 1. This row is just grandma.',
            pointers: [
              { at: 0, label: 'head', tone: 'blue' },
              { at: 1, label: 'end', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'height', value: '0' }],
          },
          {
            hint: 'Call 1: her kids 3, 2, 4 join the back. head = 1 = end: row done, height 1.',
            values: [[1, 3, 2, 4, _, _]],
            pointers: [
              { at: 1, label: 'head', tone: 'blue' },
              { at: 1, label: 'end', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'pink', style: 'fill' }],
            board: [{ label: 'height', value: '0 → 1', tone: 'green' }],
          },
          {
            hint: 'Round 2: the queue is 4 long, so end = 4. This row is 3, 2, 4.',
            pointers: [
              { at: 1, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'height', value: '1' }],
          },
          {
            hint: 'Call 3: its kids 5 and 6 join the back, after end. head = 2.',
            values: [[1, 3, 2, 4, 5, 6]],
            pointers: [
              { at: 2, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'height', value: '1' }],
          },
          {
            hint: 'Call 2: no kids, nothing joins. head = 3.',
            pointers: [
              { at: 3, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'height', value: '1' }],
          },
          {
            hint: 'Call 4: no kids. head = 4 = end: row done, height 2.',
            pointers: [
              { at: 4, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'height', value: '1 → 2', tone: 'green' }],
          },
          {
            hint: 'Round 3: the queue is 6 long, so end = 6. This row is 5, 6.',
            pointers: [
              { at: 4, label: 'head', tone: 'blue' },
              { at: 6, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'height', value: '2' }],
          },
          {
            hint: 'Call 5: no kids. head = 5.',
            pointers: [
              { at: 5, label: 'head', tone: 'blue' },
              { at: 6, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'green', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'height', value: '2' }],
          },
          {
            hint: 'Call 6: no kids. head = 6 = end: row done, height 3.',
            pointers: [
              { at: 6, label: 'head', tone: 'blue' },
              { at: 6, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'height', value: '2 → 3', tone: 'green' }],
          },
          {
            hint: 'head = 6 is the queue’s length: nobody left to call. Return height 3.',
            pointers: [{ at: 6, label: 'head', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'height', value: '3', tone: 'pink' },
              { label: 'queue', value: '6 people' },
            ],
            say: { text: 'three rows called → height 3', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three generations',
      tone: 'pink',
      body: [
        'The queue was called in [[pink|three rows]]: (1), then (3, 2, 4), then (5, 6). So getHeight returns **3**.',
        'The longest line down, 1 → 3 → 5, has one person in each of those rows.',
      ],
      note: 'getHeight([1, null, 3, 2, 4, null, 5, 6]) → 3, the same as the main way.',
      scene: {
        ...tree,
        headline: 'Three rows → height 3',
        frames: [
          {
            hint: 'One person from each row makes the longest line down: three people.',
            nodes: { '1': 'done', '3': 'done', '5': 'done', '6': 'dim', '2': 'dim', '4': 'dim' },
            tones: { '1': 'pink', '3': 'blue', '5': 'green' },
            tags: { '1': 'row 1', '3': 'row 2', '5': 'row 3' },
            edges: [
              { from: '1', to: '3', tone: 'pink', style: 'bold' },
              { from: '3', to: '5', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'rows', value: '3' },
              { label: 'height', value: '3', tone: 'pink' },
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
        'The outer loop is one row per round. end freezes the row’s size, the inner loop calls everyone up to end, and height counts the rounds.',
      ],
      note: 'queue[head] reads the next person without removing them, so nothing is ever shifted.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc getHeight(root *NaryNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\tqueue := []*NaryNode{root}\n\theight := 0\n\tfor head := 0; head < len(queue); {\n\t\tend := len(queue)\n\t\tfor head < end {\n\t\t\tnode := queue[head]\n\t\t\thead++\n\t\t\tqueue = append(queue, node.Children...)\n\t\t}\n\t\theight++\n\t}\n\treturn height\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no family?',
            tone: 'yellow',
            role: 'guard',
            why: 'With nobody to put in the queue, there are no rows to count.',
          },
          {
            match: 'return 0',
            note: 'empty family: height 0',
            tone: 'yellow',
            role: 'result',
            why: 'Height counts people on the longest line, and there are none.',
          },
          {
            match: 'queue := []*NaryNode{root}',
            note: 'the queue starts with grandma',
            tone: 'pink',
            role: 'setup',
            why: 'A queue calls people in the order they joined, so generations come out one after another.',
          },
          {
            match: 'height := 0',
            note: 'rows counted so far',
            tone: 'green',
            role: 'setup',
            why: 'Nobody is asked their height; the answer is simply the number of rows.',
          },
          {
            match: 'for head := 0; head < len(queue); {',
            note: 'until head passes the last person',
            tone: 'blue',
            role: 'loop',
            why: 'Nobody is removed, so the walk ends when head reaches the end of the slice.',
          },
          {
            match: 'end := len(queue)',
            note: 'freeze where this row ends',
            tone: 'purple',
            role: 'setup',
            why: 'Kids added during this row land after end, so they wait for the next round.',
          },
          {
            match: 'for head < end {',
            note: 'call everyone in this row',
            tone: 'orange',
            role: 'loop',
            why: 'Calling exactly up to end keeps generations from mixing.',
          },
          {
            match: 'node := queue[head]',
            note: 'the next person in line',
            tone: 'orange',
            role: 'lookup',
            why: 'Reading at head calls the front without shifting anyone.',
          },
          {
            match: 'head++',
            note: 'move head on; nobody is removed',
            tone: 'blue',
            role: 'move',
            why: 'Cheap to move, but the queue ends up holding all n people: O(n) memory.',
          },
          {
            match: 'queue = append(queue, node.Children...)',
            note: 'kids join the back, after end',
            tone: 'teal',
            role: 'push',
            why: 'Any number of kids join in one go: grandma adds 3, 2 and 4.',
          },
          {
            match: 'height++',
            note: 'one more row counted',
            tone: 'green',
            role: 'update',
            why: 'The longest line has one person in every row, so each row adds 1.',
          },
          {
            match: 'return height',
            note: '3 rows → height 3',
            tone: 'pink',
            role: 'result',
            why: '(1), (3, 2, 4), (5, 6): three generations.',
          },
        ],
        cost: {
          time: 'every person joins and is called once → O(n)',
          space: 'the queue slice keeps all n people → O(n)',
        },
      },
    },
  ],
};

export default spec;
