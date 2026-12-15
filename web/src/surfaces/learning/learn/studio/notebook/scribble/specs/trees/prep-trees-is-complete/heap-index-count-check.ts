import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 7] → false (same as the reference spec).
 * (1 on top; 2 left, 3 right; 4 and 5 under 2; 3 has no left child, only a right child 7.)
 * Seat numbers (heap indexes): root 1, left kid 2i, right kid 2i + 1. Here every kid's
 * name happens to equal its seat number; the empty seat under 3 would be seat 6.
 * Instrumented heap-index variant (queue shown front first, as seat numbers):
 *   serve 1 seat 1, count 1 ✓ → add 2 (seat 2), 3 (seat 3)    queue [2, 3]
 *   serve 2 seat 2, count 2 ✓ → add 4 (seat 4), 5 (seat 5)    queue [3, 4, 5]
 *   serve 3 seat 3, count 3 ✓ → no left kid; add 7 (seat 7)   queue [4, 5, 7]
 *   serve 4 seat 4, count 4 ✓                                 queue [5, 7]
 *   serve 5 seat 5, count 5 ✓                                 queue [7]
 *   serve 7 seat 7, count 6 ✗ → return false
 * Contrast [1, 2, 3, 4, 5, 6]: seats 1..6 served with counts 1..6 → true.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '4', x: 16, y: 60 },
    { id: '5', x: 40, y: 60 },
    { id: 'nil', x: 62, y: 60 },
    { id: '7', x: 84, y: 60 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: 'nil' },
    { from: '3', to: '7' },
  ],
};

const SEAT: Record<string, string> = {
  '1': '#1',
  '2': '#2',
  '3': '#3',
  '4': '#4',
  '5': '#5',
  '7': '#7',
};

/** Served kids green, queued ones blue (dashed), the one being served orange; every known seat tagged. The empty seat stays hidden. */
function serve(
  served: string[],
  queued: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'hide'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of queued) {
    nodes[id] = 'frontier';
    tones[id] = 'blue';
    tags[id] = SEAT[id]!;
  }
  for (const id of served) {
    nodes[id] = 'done';
    tones[id] = 'green';
    tags[id] = SEAT[id]!;
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
    tags[now] = SEAT[now]!;
  }
  return { nodes, tones, tags, hide: ['nil'] };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-complete',
  solution: {
    approachId: 'heap-index-count-check',
    label: 'Heap-index count check',
    file: 'variants/heap-index-count-check.go',
  },
  title: 'Is Complete by numbering the seats',
  kicker: 'Number every seat 1, 2, 3, …: the k-th kid served must sit in seat k',
  steps: [
    {
      id: 'story',
      label: 'Cinema seats',
      title: 'Did the kids fill the seats in order?',
      tone: 'teal',
      body: [
        'Kids walk into a cinema shaped like a tree: 1 seat in the top row, 2 in the next, then 4. The usher’s rule: fill each row **left to right**, and only start a new row when the one above is full.',
        'A tree that follows the rule is [[teal|complete]]. Only the last row may be unfinished, and its kids must sit as far left as they can.',
      ],
      note: 'An empty cinema counts as complete.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 7]',
        props: [
          { icon: 'person', label: 'Kids', sub: '6 of them', tone: 'teal', badge: '6' },
          { icon: 'tree', label: 'Seat tree', sub: 'rows of 1, 2, 4', tone: 'green' },
          { icon: 'flag', label: 'Complete?', sub: 'no hole, then kid', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'sit in', tone: 'faint' },
          { from: 1, to: 2, label: 'check', tone: 'faint', dashed: true },
        ],
        footer: 'This time: give every seat a number and look for a skip.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Queue the holes, or number the seats?',
      tone: 'pink',
      body: [
        'The main way puts every empty seat (nil) into the queue too, raises a flag at the first one, and fails if a kid comes out after the flag.',
        'This way never queues an empty seat. Instead every kid carries a [[green|seat number]]. Serving row by row, the kids served 1st, 2nd, 3rd… must sit in seats 1, 2, 3… with no number skipped.',
      ],
      note: 'Same tree, same answer, both O(n). This way swaps the nils in the queue for a number on every kid.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot a hole',
        cards: [
          {
            title: 'Keep the holes',
            lines: ['queue the nils too', 'a kid after a nil: false', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Seat numbers',
            lines: ['number seats 1, 2, 3, …', 'kids: 2i and 2i + 1', 'k-th served: seat k?'],
            value: 'O(n)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the seat numbers.',
      },
    },
    {
      id: 'idea',
      label: 'Number the seats',
      title: 'Every seat has a number',
      tone: 'orange',
      body: [
        'Number the seats row by row, left to right: the top seat is 1. A kid in seat **i** has its left seat at [[green|2 × i]] and its right seat at [[teal|2 × i + 1]].',
        'So kid 3’s two seats are 6 and 7. Seat 6 is empty, but kid 7 sits in seat 7.',
      ],
      note: 'In this tree each kid’s name happens to equal its seat number. The code never reads the names, only the seat numbers.',
      scene: {
        ...tree,
        headline: 'Tags = seat numbers',
        frames: [
          {
            hint: 'Seats 1 to 5 are taken, seat 6 (under 3, on the left) is empty, seat 7 is taken.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '3': 'current',
              '4': 'done',
              '5': 'done',
              nil: 'dim',
              '7': 'done',
            },
            tones: { '3': 'orange', nil: 'orange', '7': 'teal' },
            tags: { ...SEAT, nil: '#6' },
            edges: [
              { from: '3', to: 'nil', tone: 'faint', style: 'dashed' },
              { from: '3', to: '7', tone: 'teal', style: 'bold' },
            ],
            board: [
              { label: 'left seat', value: '2 × 3 = 6', tone: 'green' },
              { label: 'right seat', value: '2 × 3 + 1 = 7', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'rule',
      label: 'Count = seat',
      title: 'No skipped seat numbers',
      tone: 'purple',
      body: [
        'Serve the kids row by row, left to right, and count them. In a complete tree the seats are filled with no gaps, so the kid served [[purple|k-th]] always sits in seat **k**.',
        'An empty seat before a kid makes a seat number go missing. From then on the count falls behind the seat number.',
      ],
      note: 'The first time count ≠ seat, stop: a hole came before a kid.',
      scene: {
        kind: 'cards',
        headline: 'What the counting shows',
        cards: [
          {
            title: 'Packed seats',
            lines: ['seats taken: 1 to n', 'k-th served sits in seat k'],
            value: 'match',
            tone: 'green',
            icon: 'house',
          },
          {
            title: 'A hole first',
            lines: ['a seat number is missing', 'count falls behind'],
            value: 'skip!',
            tone: 'red',
            icon: 'bomb',
          },
        ],
        footer: 'Nils never enter the queue: the numbers find the hole.',
      },
    },
    {
      id: 'walk',
      label: 'Queue walk',
      title: 'Count each kid, check its seat',
      tone: 'green',
      body: [
        'Take the front of the queue and add 1 to the count. Does its seat number equal the count? Then send its kids to the back with seats [[green|2i]] and [[teal|2i + 1]]. An empty seat sends nobody.',
        'The queue shows seat numbers. Blue = waiting, green = served, orange = being served now.',
      ],
      note: 'The empty seat 6 never enters the queue, so it never shows up on the drawing until the end.',
      scene: {
        ...tree,
        headline: 'Breadth-first with seat numbers',
        frames: [
          {
            hint: 'Start: the top kid waits in the queue with seat number 1. Count = 0.',
            ...serve([], ['1'], null),
            strip: { label: 'queue', items: ['#1'] },
            board: [{ label: 'count', value: '0' }],
          },
          {
            hint: 'Serve kid 1: count 1, seat #1. They match. Its kids get seats 2 and 3.',
            ...serve([], ['2', '3'], '1'),
            edges: [
              { from: '1', to: '2', tone: 'green', style: 'bold' },
              { from: '1', to: '3', tone: 'teal', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['#2', '#3'] },
            board: [
              { label: 'count', value: '1' },
              { label: 'seat', value: '#1' },
              { label: 'check', value: '1 = 1 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Serve kid 2: count 2, seat #2, match. Its kids get seats 2 × 2 = 4 and 5.',
            ...serve(['1'], ['3', '4', '5'], '2'),
            edges: [
              { from: '2', to: '4', tone: 'green', style: 'bold' },
              { from: '2', to: '5', tone: 'teal', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['#3', '#4', '#5'] },
            board: [
              { label: 'count', value: '2' },
              { label: 'seat', value: '#2' },
              { label: 'check', value: '2 = 2 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Serve kid 3: count 3, seat #3, match. No left kid; the right kid 7 gets seat 7.',
            ...serve(['1', '2'], ['4', '5', '7'], '3'),
            edges: [{ from: '3', to: '7', tone: 'teal', style: 'bold' }],
            strip: { label: 'queue', items: ['#4', '#5', '#7'] },
            board: [
              { label: 'count', value: '3' },
              { label: 'seat', value: '#3' },
              { label: 'check', value: '3 = 3 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Serve kid 4: count 4, seat #4, match. No kids to send.',
            ...serve(['1', '2', '3'], ['5', '7'], '4'),
            strip: { label: 'queue', items: ['#5', '#7'] },
            board: [
              { label: 'count', value: '4' },
              { label: 'seat', value: '#4' },
              { label: 'check', value: '4 = 4 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Serve kid 5: count 5, seat #5, match. No kids either.',
            ...serve(['1', '2', '3', '4'], ['7'], '5'),
            strip: { label: 'queue', items: ['#7'] },
            board: [
              { label: 'count', value: '5' },
              { label: 'seat', value: '#5' },
              { label: 'check', value: '5 = 5 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'Serve kid 7: count 6, but its seat is #7. Seat 6 was skipped: return false.',
            nodes: {
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              nil: 'dim',
              '7': 'current',
            },
            tones: {
              '1': 'green',
              '2': 'green',
              '3': 'green',
              '4': 'green',
              '5': 'green',
              nil: 'red',
              '7': 'red',
            },
            tags: { ...SEAT, nil: '#6' },
            edges: [
              { from: '3', to: 'nil', tone: 'faint', style: 'dashed' },
              { from: '3', to: '7', tone: 'red', style: 'bold' },
            ],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'count', value: '6' },
              { label: 'seat', value: '#7' },
              { label: 'check', value: '6 ≠ 7 → false', tone: 'red' },
            ],
            say: { text: 'the 6th kid sits in seat 7: seat 6 is a hole', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Not complete: seat 6 was skipped',
      tone: 'pink',
      body: [
        'isComplete returns [[red|false]]. The first five kids matched their seats, but the sixth kid served sat in seat 7.',
        'Compare the complete tree [1, 2, 3, 4, 5, 6]: its six kids fill seats 1 to 6, every count matches, and the queue runs dry. That returns **true**.',
      ],
      note: 'isComplete([1, 2, 3, 4, 5, null, 7]) → false.',
      scene: {
        kind: 'array',
        headline: 'Count of kids served vs their seat numbers',
        showIndex: false,
        rows: [
          { label: 'count', values: [1, 2, 3, 4, 5, 6] },
          { label: 'seat #', values: [1, 2, 3, 4, 5, 7] },
        ],
        frames: [
          {
            hint: 'Our tree: counts 1 to 5 match. The 6th kid sits in seat 7: false.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 0, from: 5, tone: 'red', style: 'ring' },
              { row: 1, from: 5, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 5], to: [1, 5], tone: 'red', label: '6 ≠ 7' }],
            board: [{ label: 'isComplete', value: 'false', tone: 'red' }],
          },
          {
            hint: 'The complete tree [1, 2, 3, 4, 5, 6]: every count matches its seat. true.',
            values: [
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, 4, 5, 6],
            ],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 5, tone: 'green', style: 'done' },
            ],
            board: [{ label: '[1..6]', value: 'true', tone: 'green' }],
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
        'Each queue entry is a kid plus its seat number. head walks along the queue, nodes counts the kids served, and the first time a seat number differs from the count, the answer is false.',
      ],
      note: 'Stopping at the first skip keeps the seat numbers small: they never get past about 2n.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc isComplete(root *TreeNode) bool {\n\tif root == nil {\n\t\treturn true\n\t}\n\ttype entry struct {\n\t\tnode  *TreeNode\n\t\tindex int\n\t}\n\tqueue := []entry{{node: root, index: 1}}\n\tnodes := 0\n\tfor head := 0; head < len(queue); head++ {\n\t\tcurrent := queue[head]\n\t\tnodes++\n\t\t// A complete tree dequeues heap indexes 1, 2, 3, ... with no skips. Stopping at\n\t\t// the first skip also keeps child indexes small, so they never overflow.\n\t\tif current.index != nodes {\n\t\t\treturn false\n\t\t}\n\t\tif current.node.Left != nil {\n\t\t\tqueue = append(queue, entry{node: current.node.Left, index: current.index * 2})\n\t\t}\n\t\tif current.node.Right != nil {\n\t\t\tqueue = append(queue, entry{node: current.node.Right, index: current.index*2 + 1})\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'nobody in the cinema?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no seat 1 to start numbering from.',
          },
          {
            match: 'return true',
            note: 'an empty cinema is complete',
            tone: 'yellow',
            role: 'result',
            why: 'No kids means no rule can be broken.',
          },
          {
            match: 'queue := []entry{{node: root, index: 1}}',
            note: 'the top kid gets seat 1',
            tone: 'blue',
            role: 'setup',
            why: 'Seat numbers replace the main way’s queued nils: holes show up as skipped numbers instead.',
          },
          {
            match: 'nodes := 0',
            note: 'kids counted so far',
            tone: 'purple',
            role: 'setup',
            why: 'In a complete tree the k-th kid served always sits in seat k.',
          },
          {
            match: 'for head := 0; head < len(queue); head++ {',
            note: 'serve row by row, left to right',
            tone: 'blue',
            role: 'loop',
            why: 'head walks along the queue, so kids come out in seat order with no slicing.',
          },
          {
            match: 'current := queue[head]',
            note: 'serve the front of the queue',
            tone: 'green',
            role: 'lookup',
            why: 'Reading at head is serving the front without shrinking the slice.',
          },
          {
            match: 'nodes++',
            note: 'count this kid',
            tone: 'purple',
            role: 'update',
            why: 'The count is what each seat number is checked against.',
          },
          {
            match: 'if current.index != nodes {',
            note: 'seat ≠ count? a seat was skipped',
            tone: 'red',
            role: 'compare',
            why: 'An empty seat before a kid makes the seat numbers jump ahead of the count.',
          },
          {
            match: 'return false',
            note: '6th kid in seat 7: false',
            tone: 'red',
            role: 'result',
            why: 'Kid 7 is the sixth served but sits in seat 7: seat 6 was a hole.',
          },
          {
            match: 'if current.node.Left != nil {',
            note: 'a kid on the left?',
            tone: 'green',
            role: 'guard',
            why: 'Empty seats never enter the queue; only real kids get a number.',
          },
          {
            match:
              'queue = append(queue, entry{node: current.node.Left, index: current.index * 2})',
            note: 'left seat: 2 × i',
            tone: 'green',
            role: 'push',
            why: 'Numbering row by row puts seat i’s left kid in seat 2i: kid 2 sends 4 to seat 4.',
          },
          {
            match: 'if current.node.Right != nil {',
            note: 'a kid on the right?',
            tone: 'teal',
            role: 'guard',
            why: '3 has no left kid but a right one, so each side is checked alone.',
          },
          {
            match:
              'queue = append(queue, entry{node: current.node.Right, index: current.index*2 + 1})',
            note: 'right seat: 2 × i + 1',
            tone: 'teal',
            role: 'push',
            why: 'Kid 7 gets seat 3 × 2 + 1 = 7, even though seat 6 stayed empty.',
          },
          {
            match: 'return true',
            note: 'no skips: complete',
            tone: 'green',
            role: 'result',
            why: 'Every kid sat in the seat matching its count, so no hole came before a kid.',
          },
        ],
        cost: {
          time: 'each kid served once → O(n)',
          space: 'head only moves on: the queue keeps all n kids → O(n)',
        },
      },
    },
  ],
};

export default spec;
