import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 6, 7] → 4 (same as the reference spec).
 * (1 on top; 2 left, 3 right; 4 and 5 under 2; 6 is 3's right child; 7 is 4's left child.)
 * Instrumented breadth-first variant (queue shown front first):
 *   row start: size 1, height 1, queue [1]
 *     pop 1 → [2, 3]
 *   row start: size 2, height 2, queue [2, 3]
 *     pop 2 → [3, 4, 5]; pop 3 → [4, 5, 6]
 *   row start: size 3, height 3, queue [4, 5, 6]
 *     pop 4 → [5, 6, 7]; pop 5 → [6, 7]; pop 6 → [7]
 *   row start: size 1, height 4, queue [7]
 *     pop 7 → []
 *   queue empty → getHeight = 4. Longest queue: 3.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '4', x: 16, y: 60 },
    { id: '5', x: 40, y: 60 },
    { id: '6', x: 84, y: 60 },
    { id: '7', x: 8, y: 88 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '4', to: '7' },
  ],
};

const ROW: Record<string, string> = {
  '1': 'row 1',
  '2': 'row 2',
  '3': 'row 2',
  '4': 'row 3',
  '5': 'row 3',
  '6': 'row 3',
  '7': 'row 4',
};

/** Served nodes green with their row as a tag, waiting ones frontier, the one being served orange. */
function serve(
  served: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'blue';
  }
  for (const id of served) {
    nodes[id] = 'done';
    tones[id] = 'green';
    tags[id] = ROW[id]!;
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
    tags[now] = ROW[now]!;
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-get-height',
  solution: {
    approachId: 'breadth-first-levels',
    label: 'Breadth-first levels',
    file: 'variants/breadth-first.go',
  },
  title: 'Get Height by counting rows',
  kicker: 'Serve the birdhouses one row at a time and count the rows',
  steps: [
    {
      id: 'story',
      label: 'Birdhouse tree',
      title: 'How tall is the birdhouse tree?',
      tone: 'teal',
      body: [
        'Seven birdhouses hang on a tree. Each one can have a birdhouse below it on the left and one on the right.',
        'A squirrel starts at the top and climbs straight down as far as it can. Count the birdhouses on the [[teal|longest]] climb, top one included. That count is the tree’s **height**.',
      ],
      note: 'No birdhouses at all? Then the height is 0.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 6, 7]',
        props: [
          { icon: 'tree', label: 'Birdhouse tree', sub: '7 birdhouses', tone: 'teal', badge: '7' },
          { icon: 'stairs', label: 'Climb down', sub: 'top to the bottom', tone: 'orange' },
          { icon: 'trophy', label: 'Height', sub: 'longest climb', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint' },
        ],
        footer: 'This time: count the rows of birdhouses, top to bottom.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask the kids, or count the rows?',
      tone: 'pink',
      body: [
        'The main way asks every birdhouse for its own height: each one says 1 + the taller of its two kids, and the answers flow up from the bottom.',
        'This way never asks anyone. It [[green|serves the tree one row at a time]], top row first, with a waiting line (a **queue**), and simply counts how many rows there are.',
      ],
      note: 'Both visit every birdhouse once. The difference is what they keep in memory while they work.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the height',
        cards: [
          {
            title: 'Ask the kids',
            lines: ['each kid says its height', 'I am 1 + the taller', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Count the rows',
            lines: ['serve one row at a time', 'kids wait in a queue', 'height = rows served'],
            value: 'O(n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the row counting.',
      },
    },
    {
      id: 'idea',
      label: 'Rows = height',
      title: 'The longest climb crosses every row',
      tone: 'orange',
      body: [
        'Group the birdhouses into rows by how far down they hang: 1 on top, then 2 and 3, then 4, 5 and 6, then 7 alone.',
        'The longest climb steps down [[orange|one row at a time]] and reaches the bottom row. So it passes exactly one birdhouse per row: **height = number of rows**.',
      ],
      note: 'No need to know which climb is longest. Just count the rows.',
      scene: {
        ...tree,
        headline: 'Tags = the row each birdhouse hangs in',
        frames: [
          {
            hint: 'Four rows: 1 | 2, 3 | 4, 5, 6 | 7. The climb 1 – 2 – 4 – 7 visits each row once.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
              '7': 'done',
            },
            tones: {
              '1': 'pink',
              '2': 'orange',
              '3': 'orange',
              '4': 'green',
              '5': 'green',
              '6': 'green',
              '7': 'blue',
            },
            tags: ROW,
            edges: [
              { from: '1', to: '2', tone: 'ink', style: 'bold' },
              { from: '2', to: '4', tone: 'ink', style: 'bold' },
              { from: '4', to: '7', tone: 'ink', style: 'bold' },
            ],
            board: [
              { label: 'rows', value: '4', tone: 'orange' },
              { label: 'climb', value: '1-2-4-7' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Row by row',
      title: 'Serve one whole row, then the next',
      tone: 'green',
      body: [
        'Before each row, count who is waiting in the queue: that is the [[purple|row size]]. Add 1 to the height, then serve exactly that many birdhouses.',
        'Serving a birdhouse sends its kids to the **back** of the queue. They are the next row, so they wait until this row is finished.',
      ],
      note: 'Blue = waiting in the queue. Green = served, tagged with its row. Orange = being served now.',
      scene: {
        ...tree,
        headline: 'Breadth-first: one row at a time',
        frames: [
          {
            hint: 'Start: only the top birdhouse waits in the queue. No rows counted yet.',
            ...serve([], ['1'], null),
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'height', value: '0' }],
          },
          {
            hint: 'Row 1 has 1 birdhouse waiting: height = 1. Serve 1; its kids 2 and 3 join the queue.',
            ...serve([], ['2', '3'], '1'),
            edges: [
              { from: '1', to: '2', tone: 'orange', style: 'bold' },
              { from: '1', to: '3', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['2', '3'] },
            board: [
              { label: 'row size', value: '1', tone: 'purple' },
              { label: 'served', value: '1 of 1' },
              { label: 'height', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 2 has 2 waiting: height = 2. Serve 2; its kids 4 and 5 join the back.',
            ...serve(['1'], ['3', '4', '5'], '2'),
            edges: [
              { from: '2', to: '4', tone: 'orange', style: 'bold' },
              { from: '2', to: '5', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['3', '4', '5'] },
            board: [
              { label: 'row size', value: '2', tone: 'purple' },
              { label: 'served', value: '1 of 2' },
              { label: 'height', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Serve 3; its only kid, 6, joins the back. That was 2 of 2: row 2 is done.',
            ...serve(['1', '2'], ['4', '5', '6'], '3'),
            edges: [{ from: '3', to: '6', tone: 'orange', style: 'bold' }],
            strip: { label: 'queue', items: ['4', '5', '6'] },
            board: [
              { label: 'row size', value: '2', tone: 'purple' },
              { label: 'served', value: '2 of 2' },
              { label: 'height', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 3 has 3 waiting: height = 3. Serve 4; its kid 7 joins the back.',
            ...serve(['1', '2', '3'], ['5', '6', '7'], '4'),
            edges: [{ from: '4', to: '7', tone: 'orange', style: 'bold' }],
            strip: { label: 'queue', items: ['5', '6', '7'] },
            board: [
              { label: 'row size', value: '3', tone: 'purple' },
              { label: 'served', value: '1 of 3' },
              { label: 'height', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Serve 5: it has no kids, so nobody joins the queue.',
            ...serve(['1', '2', '3', '4'], ['6', '7'], '5'),
            strip: { label: 'queue', items: ['6', '7'] },
            board: [
              { label: 'row size', value: '3', tone: 'purple' },
              { label: 'served', value: '2 of 3' },
              { label: 'height', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Serve 6: no kids either. That was 3 of 3: row 3 is done.',
            ...serve(['1', '2', '3', '4', '5'], ['7'], '6'),
            strip: { label: 'queue', items: ['7'] },
            board: [
              { label: 'row size', value: '3', tone: 'purple' },
              { label: 'served', value: '3 of 3' },
              { label: 'height', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 4 has 1 waiting: height = 4. Serve 7: no kids, so the queue is now empty.',
            ...serve(['1', '2', '3', '4', '5', '6'], [], '7'),
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'row size', value: '1', tone: 'purple' },
              { label: 'served', value: '1 of 1' },
              { label: 'height', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'Nobody is waiting, so there is no row 5. The loop stops and returns height = 4.',
            ...serve(['1', '2', '3', '4', '5', '6', '7'], [], null),
            strip: { label: 'queue', items: [] },
            board: [{ label: 'returns', value: '4', tone: 'pink' }],
            say: { text: 'an empty queue means every row is counted', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four rows, so 4 birdhouses tall',
      tone: 'pink',
      body: [
        'The loop ran [[pink|4 times]], once per row, so getHeight returns 4.',
        'That matches the longest climb 1 → 2 → 4 → 7: one birdhouse from each of the four rows.',
      ],
      note: 'getHeight([1, 2, 3, 4, 5, null, 6, 7]) → 4.',
      scene: {
        ...tree,
        headline: 'One row per loop round',
        frames: [
          {
            hint: 'Every birdhouse served once, in 4 rows. The pink climb touches all 4.',
            ...serve(['1', '2', '3', '4', '5', '6', '7'], [], null),
            tones: {
              '1': 'pink',
              '2': 'pink',
              '3': 'green',
              '4': 'pink',
              '5': 'green',
              '6': 'green',
              '7': 'pink',
            },
            edges: [
              { from: '1', to: '2', tone: 'pink', style: 'bold' },
              { from: '2', to: '4', tone: 'pink', style: 'bold' },
              { from: '4', to: '7', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'rows', value: '4' },
              { label: 'height', value: '4', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'memory',
      label: 'What it remembers',
      title: 'A climb in memory, or a whole row?',
      tone: 'purple',
      body: [
        'Both ways serve each birdhouse once, so both take **O(n)** time.',
        'Asking the kids keeps one climb in memory: as deep as the tree. Counting rows keeps the waiting row: here at most [[purple|3]] birdhouses, but a bushy tree’s bottom row holds about half of all n.',
      ],
      note: 'Tall, thin tree: counting rows uses less memory. Wide, bushy tree: asking the kids does.',
      scene: {
        kind: 'cards',
        headline: 'What each way holds while it works',
        cards: [
          {
            title: 'Ask the kids',
            lines: ['remembers one climb', 'as deep as the tree', 'worst: a tall thin tree'],
            value: 'O(h)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Count the rows',
            lines: [
              'remembers the next row',
              'here: at most 3 waiting',
              'worst: a wide bushy tree',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'chart',
          },
        ],
        footer: 'Same time, different memory.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop is one row: levelSize freezes how many are waiting, and height goes up by 1. The inner loop serves exactly that many and queues their kids.',
      ],
      note: 'No recursion at all: the queue does the remembering.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc getHeight(root *TreeNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\tqueue := []*TreeNode{root}\n\theight := 0\n\tfor len(queue) > 0 {\n\t\tlevelSize := len(queue)\n\t\theight++\n\t\tfor count := 0; count < levelSize; count++ {\n\t\t\tnode := queue[0]\n\t\t\tqueue = queue[1:]\n\t\t\tif node.Left != nil {\n\t\t\t\tqueue = append(queue, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tqueue = append(queue, node.Right)\n\t\t\t}\n\t\t}\n\t}\n\treturn height\n}',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no birdhouses: height 0',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no rows to count.',
          },
          {
            match: 'return 0',
            note: 'zero rows',
            tone: 'yellow',
            role: 'result',
            why: 'Height counts birdhouses, so no tree means 0.',
          },
          {
            match: 'queue := []*TreeNode{root}',
            note: 'the queue starts with the top',
            tone: 'blue',
            role: 'setup',
            why: 'A queue serves birdhouses in the order they joined, so rows come out one after another.',
          },
          {
            match: 'height := 0',
            note: 'rows counted so far',
            tone: 'orange',
            role: 'setup',
            why: 'Nobody is asked for a height; the answer is just a count of rows.',
          },
          {
            match: 'for len(queue) > 0 {',
            note: 'one row per round',
            tone: 'blue',
            role: 'loop',
            why: 'Each round serves a whole row, so the number of rounds is the height.',
          },
          {
            match: 'levelSize := len(queue)',
            note: 'everyone waiting = one row',
            tone: 'purple',
            role: 'setup',
            why: 'Kids added during this round join behind, so freezing the size keeps them for the next row.',
          },
          {
            match: 'height++',
            note: 'a new row: one more birdhouse tall',
            tone: 'orange',
            role: 'update',
            why: 'The longest climb passes one birdhouse per row, so each row adds 1.',
          },
          {
            match: 'for count := 0; count < levelSize; count++ {',
            note: 'serve exactly this row',
            tone: 'green',
            role: 'loop',
            why: 'Serving exactly levelSize keeps rows from mixing.',
          },
          {
            match: 'node := queue[0]',
            note: 'the front of the queue…',
            tone: 'green',
            role: 'lookup',
            why: 'First in, first out: the oldest birdhouse waiting is the next in its row.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'it leaves the line',
            tone: 'green',
            role: 'pop',
            why: 'Slicing off the front drops served birdhouses, so the queue only holds about one row.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a kid on the left?',
            tone: 'teal',
            role: 'guard',
            why: 'Only real birdhouses join the queue.',
          },
          {
            match: 'queue = append(queue, node.Left)',
            note: 'kids wait at the back: next row',
            tone: 'teal',
            role: 'push',
            why: 'Joining at the back means they wait until this whole row is served.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a kid on the right?',
            tone: 'teal',
            role: 'guard',
            why: '3 has only a right kid, 6, so each side is checked on its own.',
          },
          {
            match: 'queue = append(queue, node.Right)',
            note: 'it joins the next row too',
            tone: 'teal',
            role: 'push',
            why: 'The queue never holds more than one row plus its kids: at most 3 here.',
          },
          {
            match: 'return height',
            note: 'rows counted = height (4)',
            tone: 'pink',
            role: 'result',
            why: 'The loop ran once per row, 4 times, matching the climb 1 → 2 → 4 → 7.',
          },
        ],
        cost: {
          time: 'every birdhouse served once → O(n)',
          space: 'the queue can hold a whole row → O(n)',
        },
      },
    },
  ],
};

export default spec;
