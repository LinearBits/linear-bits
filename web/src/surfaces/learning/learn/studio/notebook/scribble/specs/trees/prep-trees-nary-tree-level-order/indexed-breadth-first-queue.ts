import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): the n-ary tree [1, null, 3, 2, 4, null, 5, 6]
 *   → [ [1], [3, 2, 4], [5, 6] ].
 * (1 on top with children 3, 2, 4; 3 has children 5, 6.)
 * Instrumented variant (one queue slice, a head index, nothing removed):
 *   level 1: head 0, levelEnd 1 · read 1 → row [1], queue [1 3 2 4] · result [ [1] ]
 *   level 2: head 1, levelEnd 4 · read 3 → row [3], queue [1 3 2 4 5 6]
 *            · read 2 → row [3 2] · read 4 → row [3 2 4], head 4 · result + [3 2 4]
 *   level 3: head 4, levelEnd 6 · read 5 → row [5] · read 6 → row [5 6], head 6 · result + [5 6]
 *   head 6 = len 6 → stop.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '3', x: 20, y: 46 },
    { id: '2', x: 50, y: 46 },
    { id: '4', x: 80, y: 46 },
    { id: '5', x: 8, y: 88 },
    { id: '6', x: 32, y: 88 },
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
  itemId: 'prep-trees-nary-tree-level-order',
  solution: {
    approachId: 'indexed-breadth-first-queue',
    label: 'Indexed breadth-first queue',
    file: 'variants/indexed-breadth-first-queue.go',
  },
  title: 'N-ary Level Order with one long queue',
  kicker: 'One queue, a finger on the next person, and a mark where each generation ends',
  steps: [
    {
      id: 'story',
      label: 'Family rows',
      title: 'Line the family up by generation',
      tone: 'teal',
      body: [
        'Grandma 1 has three kids: 3, 2 and 4, in that order. Kid 3 has two kids of their own, 5 and 6. Anyone can have **any number** of kids.',
        'Make one row per generation, oldest generation first, and keep each row in [[teal|left-to-right]] order.',
      ],
      note: 'An empty family has no rows: the Go code returns nil.',
      scene: {
        kind: 'story',
        headline: 'Tree 1 → (3, 2, 4), 3 → (5, 6)',
        props: [
          { icon: 'tree', label: 'Family tree', sub: '6 people', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'Grandma 1', sub: 'kids 3, 2, 4', tone: 'pink' },
          { icon: 'book', label: 'Rows list', sub: 'one per generation', tone: 'orange' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'tops', tone: 'faint' },
          { from: 0, to: 2, label: 'rows', tone: 'faint', dashed: true },
        ],
        footer: 'This time: everyone waits in one long queue.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two lists, or one long queue?',
      tone: 'pink',
      body: [
        'The main way keeps two lists: [[orange|level]] for this generation and [[teal|next]] for their kids, and swaps them after every row.',
        'This way keeps [[pink|one queue]] that only grows. A **head** finger points at the next person to read, and before each row we note where that row ends.',
      ],
      note: 'Both read every person once: O(n) time and O(n) space. The main way lets old generations go; this queue keeps all n people until the end.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep generations apart',
        cards: [
          {
            title: 'level + next',
            lines: ['two lists per round', 'next becomes level', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'One long queue',
            lines: ['kids join the back', 'head = next to read', 'mark where the row ends'],
            value: 'O(n)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the one long queue.',
      },
    },
    {
      id: 'queue-order',
      label: 'Queue order',
      title: 'The queue is already row by row',
      tone: 'orange',
      body: [
        'Read people from the front and add each one’s kids at the [[teal|back]]. The kids of a generation are added while that generation is read, so they all land together, in order.',
        'So the queue lines up as 1, then 3, 2, 4, then 5, 6: [[orange|generation after generation]].',
      ],
      note: 'The tags are each person’s spot in the queue, counting from 0.',
      scene: {
        ...tree,
        headline: 'Tags = spot in the queue',
        frames: [
          {
            hint: 'Spots 0 | 1, 2, 3 | 4, 5: each generation fills one unbroken stretch.',
            nodes: { '1': 'done', '3': 'done', '2': 'done', '4': 'done', '5': 'done', '6': 'done' },
            tones: {
              '1': 'pink',
              '3': 'blue',
              '2': 'blue',
              '4': 'blue',
              '5': 'green',
              '6': 'green',
            },
            tags: { '1': '#0', '3': '#1', '2': '#2', '4': '#3', '5': '#4', '6': '#5' },
            say: { text: 'queue: 1 | 3 2 4 | 5 6', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'level-end',
      label: 'Mark the row’s end',
      title: 'Note where the row stops',
      tone: 'purple',
      body: [
        'One problem: while we read a row, its kids are already joining the back. Where does this row stop?',
        'Before reading the row, write down [[purple|levelEnd]], the queue’s length at that moment. Read only up to it. Kids who join later sit past levelEnd and wait for the next row.',
      ],
      note: 'levelEnd − head is also the row’s exact size, so the code makes the row that big up front.',
      scene: {
        kind: 'array',
        headline: 'Reading generation 2: 3, 2, 4',
        rows: [{ label: 'queue', values: [1, 3, 2, 4, _, _] }],
        frames: [
          {
            hint: 'Generation 2 starts: head is at spot 1, the queue is 4 long, so levelEnd = 4.',
            pointers: [
              { at: 1, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'levelEnd', value: '4', tone: 'purple' }],
          },
          {
            hint: 'Reading 3 adds 5 and 6 at the back. They are past levelEnd, so they stay out of this row.',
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
            board: [
              { label: 'levelEnd', value: '4', tone: 'purple' },
              { label: 'queue length', value: '6' },
            ],
            say: { text: 'read up to levelEnd, not to the queue’s end', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read row by row',
      title: 'Read a row, write a row',
      tone: 'green',
      body: [
        'Each round: note levelEnd, then read from head up to it. Every person read goes into the [[orange|row]], and their kids join the back of the queue.',
        'When head reaches levelEnd, the row joins the [[green|result]]. When head reaches the end of the whole queue, we are done.',
      ],
      note: 'Shaded boxes are people already read, in their row’s colour. end = levelEnd.',
      scene: {
        kind: 'array',
        headline: 'The queue, with head and levelEnd',
        rows: [{ label: 'queue', values: [1, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Start: the queue holds only grandma 1. head = 0, result is empty.',
            pointers: [{ at: 0, label: 'head', tone: 'blue' }],
            board: [{ label: 'result', value: '(empty)' }],
          },
          {
            hint: 'Round 1: the queue is 1 long, so levelEnd = 1. Make room for a row of 1.',
            pointers: [
              { at: 0, label: 'head', tone: 'blue' },
              { at: 1, label: 'end', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'row', value: '[_]' },
              { label: 'result', value: '(empty)' },
            ],
          },
          {
            hint: 'Read 1 into the row; 3, 2, 4 join the back. head = 1 = levelEnd: row [1] done.',
            values: [[1, 3, 2, 4, _, _]],
            pointers: [
              { at: 1, label: 'head', tone: 'blue' },
              { at: 1, label: 'end', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'row', value: '[1]', tone: 'pink' },
              { label: 'result', value: '[1]' },
            ],
          },
          {
            hint: 'Round 2: the queue is 4 long, so levelEnd = 4. Room for a row of 4 − 1 = 3.',
            pointers: [
              { at: 1, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'row', value: '[_, _, _]' },
              { label: 'result', value: '[1]' },
            ],
          },
          {
            hint: 'Read 3 into the row; its kids 5 and 6 join the back. head = 2.',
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
            board: [
              { label: 'row', value: '[3, _, _]' },
              { label: 'result', value: '[1]' },
            ],
          },
          {
            hint: 'Read 2 into the row. No kids, nothing joins. head = 3.',
            pointers: [
              { at: 3, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'row', value: '[3, 2, _]' },
              { label: 'result', value: '[1]' },
            ],
          },
          {
            hint: 'Read 4 into the row. head = 4 = levelEnd: row [3, 2, 4] joins the result.',
            pointers: [
              { at: 4, label: 'head', tone: 'blue' },
              { at: 4, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'row', value: '[3, 2, 4]', tone: 'blue' },
              { label: 'result', value: '[1] [3 2 4]' },
            ],
          },
          {
            hint: 'Round 3: the queue is 6 long, so levelEnd = 6. Room for a row of 6 − 4 = 2.',
            pointers: [
              { at: 4, label: 'head', tone: 'blue' },
              { at: 6, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'row', value: '[_, _]' },
              { label: 'result', value: '[1] [3 2 4]' },
            ],
          },
          {
            hint: 'Read 5 into the row. No kids. head = 5.',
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
            board: [
              { label: 'row', value: '[5, _]' },
              { label: 'result', value: '[1] [3 2 4]' },
            ],
          },
          {
            hint: 'Read 6 into the row. head = 6 = levelEnd: row [5, 6] joins the result.',
            pointers: [
              { at: 6, label: 'head', tone: 'blue' },
              { at: 6, label: 'end', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'row', value: '[5, 6]', tone: 'green' },
              { label: 'result', value: '[1] [3 2 4] [5 6]' },
            ],
          },
          {
            hint: 'head = 6 is the whole queue’s length: nobody left to read. Return the result.',
            pointers: [{ at: 6, label: 'head', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'rows', value: '3' },
              { label: 'result', value: '[1] [3 2 4] [5 6]', tone: 'green' },
            ],
            say: { text: 'head ran off the end → stop', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three generations, three rows',
      tone: 'pink',
      body: [
        'The rows read [[pink|1]], then [[blue|3, 2, 4]], then [[green|5, 6]]: one row per generation, each in birth order.',
        'They are just the queue cut at each levelEnd: after spot 0 and after spot 3.',
      ],
      note: 'levelOrder of 1 → (3, 2, 4), 3 → (5, 6) gives the rows (1), (3, 2, 4), (5, 6), the same as the main way.',
      scene: {
        kind: 'array',
        headline: 'result, one row per generation',
        rows: [
          { label: 'row 0', values: [1] },
          { label: 'row 1', values: [3, 2, 4] },
          { label: 'row 2', values: [5, 6] },
        ],
        frames: [
          {
            hint: 'Each row’s length is levelEnd − head at the start of its round: 1, 3, 2.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'rounds', value: '3' },
              { label: 'people', value: '6' },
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
        'The outer loop is one row per round. levelEnd freezes where the row stops, the inner loop reads up to it, and every child joins the back of the same queue.',
      ],
      note: 'queue[head] reads the next person without removing them, so nothing is ever shifted.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc levelOrder(root *NaryNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tqueue := []*NaryNode{root}\n\tresult := make([][]int, 0)\n\thead := 0\n\tfor head < len(queue) {\n\t\tlevelEnd := len(queue)\n\t\trow := make([]int, 0, levelEnd-head)\n\t\tfor head < levelEnd {\n\t\t\tnode := queue[head]\n\t\t\thead++\n\t\t\trow = append(row, node.Val)\n\t\t\tqueue = append(queue, node.Children...)\n\t\t}\n\t\tresult = append(result, row)\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no family?',
            tone: 'yellow',
            role: 'guard',
            why: 'Nobody to put in the queue, so there are no rows.',
          },
          {
            match: 'return nil',
            note: 'empty family: no rows',
            tone: 'yellow',
            role: 'result',
            why: 'The Go code hands back nil for an empty tree.',
          },
          {
            match: 'queue := []*NaryNode{root}',
            note: 'the queue starts with grandma',
            tone: 'pink',
            role: 'setup',
            why: 'One queue that only grows replaces the main way’s two swapping lists.',
          },
          {
            match: 'result := make([][]int, 0)',
            note: 'the rows, none yet',
            tone: 'green',
            role: 'setup',
            why: 'One finished row is added per generation.',
          },
          {
            match: 'head := 0',
            note: 'finger on the next person',
            tone: 'blue',
            role: 'setup',
            why: 'Moving a finger is cheaper than removing people from the front.',
          },
          {
            match: 'for head < len(queue) {',
            note: 'until head runs off the queue',
            tone: 'blue',
            role: 'loop',
            why: 'Each round reads one whole generation.',
          },
          {
            match: 'levelEnd := len(queue)',
            note: 'note where this generation ends',
            tone: 'purple',
            role: 'setup',
            why: 'Kids joining while this row is read sit past levelEnd and wait for the next row.',
          },
          {
            match: 'row := make([]int, 0, levelEnd-head)',
            note: 'room for exactly this generation',
            tone: 'orange',
            role: 'setup',
            why: 'levelEnd − head is the row’s exact size, so the row never has to grow.',
          },
          {
            match: 'for head < levelEnd {',
            note: 'read this generation',
            tone: 'orange',
            role: 'loop',
            why: 'Reading exactly up to levelEnd keeps generations apart.',
          },
          {
            match: 'node := queue[head]',
            note: 'the next person',
            tone: 'orange',
            role: 'lookup',
            why: 'Reading at head serves the front without shifting anyone.',
          },
          {
            match: 'head++',
            note: 'move head on; nobody is removed',
            tone: 'blue',
            role: 'move',
            why: 'The price: old generations stay in the slice until the end.',
          },
          {
            match: 'row = append(row, node.Val)',
            note: 'write this person into the row',
            tone: 'orange',
            role: 'push',
            why: 'People are read in birth order, so the row reads 3, 2, 4.',
          },
          {
            match: 'queue = append(queue, node.Children...)',
            note: 'kids join the back, past levelEnd',
            tone: 'teal',
            role: 'push',
            why: 'A generation’s kids land together, in order, ready for the next row.',
          },
          {
            match: 'result = append(result, row)',
            note: 'one finished row per round',
            tone: 'green',
            role: 'push',
            why: 'Rows are added oldest generation first.',
          },
          {
            match: 'return result',
            note: 'one row per generation',
            tone: 'pink',
            role: 'result',
            why: '[ [1], [3, 2, 4], [5, 6] ], the same as the two-list way.',
          },
        ],
        cost: {
          time: 'every person joins and is read once → O(n)',
          space: 'the queue keeps all n people, plus the rows → O(n)',
        },
      },
    },
  ],
};

export default spec;
