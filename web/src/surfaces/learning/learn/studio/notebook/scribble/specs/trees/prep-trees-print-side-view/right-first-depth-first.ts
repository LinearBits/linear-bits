import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 6, 7] → [1, 3, 6, 7].
 * (1 on top; 2 and 3 under it; 4 and 5 under 2; 6 is 3's right child; 7 is 4's left child.)
 * Instrumented alternate (visit order, right child before left):
 *   visit 1 depth 0  len 0 → write   result [1]
 *   visit 3 depth 1  len 1 → write   result [1 3]
 *   visit 6 depth 2  len 2 → write   result [1 3 6]   (6 has no kids; 3 has no left)
 *   visit 2 depth 1  len 3 → skip
 *   visit 5 depth 2  len 3 → skip
 *   visit 4 depth 2  len 3 → skip    (4 has no right; go left)
 *   visit 7 depth 3  len 3 → write   result [1 3 6 7]
 * Same walk with left before right (run in Go): [1 2 4 7], the view from the left.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 34 },
    { id: '3', x: 72, y: 34 },
    { id: '4', x: 14, y: 62 },
    { id: '5', x: 42, y: 62 },
    { id: '6', x: 86, y: 62 },
    { id: '7', x: 14, y: 90 },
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

const FLOOR = { '1': 'F0', '2': 'F1', '3': 'F1', '4': 'F2', '5': 'F2', '6': 'F2', '7': 'F3' };

const PARENT: Record<string, string> = {
  '2': '1',
  '3': '1',
  '4': '2',
  '5': '2',
  '6': '3',
  '7': '4',
};

/** Written down pink, visited but hidden faded (dim), the fan in hand orange (pink when written). */
function look(
  written: string[],
  hidden: string[],
  now: string | null,
  writes = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'edges'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of hidden) nodes[id] = 'dim';
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'pink';
  }
  const edges: NonNullable<GraphFrame['edges']> = [];
  if (now) {
    nodes[now] = 'current';
    tones[now] = writes ? 'pink' : 'orange';
    const parent = PARENT[now];
    if (parent) edges.push({ from: parent, to: now, tone: 'orange', style: 'bold' });
  }
  return { nodes, tones, tags: FLOOR, edges };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-side-view',
  solution: {
    approachId: 'right-first-depth-first',
    label: 'Right-first depth-first traversal',
    file: 'variants/right-first-depth-first.go',
  },
  title: 'Side View by a right-first deep walk',
  kicker: 'Walk right side first; the first fan you meet on each row is the one you see',
  steps: [
    {
      id: 'story',
      label: 'Seats in a stadium',
      title: 'Who can you see from the side?',
      tone: 'teal',
      body: [
        'Seven fans sit on the rows of a stadium, one tree of seats. You stand far off on the [[teal|right]] side and look along each row.',
        'In every row you only see the fan nearest you, the **rightmost** one. Write them down from the top row to the bottom.',
      ],
      note: 'A row with only one fan shows that fan, even when the seat is far to the left.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, 5, -, 6, 7]',
        props: [
          { icon: 'building', label: 'Stadium', sub: '7 fans, 4 rows', tone: 'teal', badge: '7' },
          { icon: 'person', label: 'You', sub: 'on the right side', tone: 'orange' },
          { icon: 'book', label: 'Your list', sub: 'one fan per row', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'looks at', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'This time: walk deep, right side first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A line per row, or a deep walk?',
      tone: 'pink',
      body: [
        'The main way lines up each row in a queue and keeps the **last** fan served in the row.',
        'This way needs no line. Walk deep, always trying the [[pink|right]] child before the left. On every row, the first fan you reach is the rightmost one, so [[green|write the first and skip the rest]].',
      ],
      note: 'Both visit every fan once. The deep walk only remembers the way down to where it stands.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make the list',
        cards: [
          {
            title: 'Last of each row',
            lines: ['line up every row', 'keep the last in line', 'the main way'],
            value: 'O(n) space',
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'Right side first',
            lines: [
              'deep walk, right then left',
              'first fan met on a row wins',
              'skip later fans there',
            ],
            value: 'O(h) space',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the deep walk. h = number of rows.',
      },
    },
    {
      id: 'idea',
      label: 'First on a row',
      title: 'One box per row, filled once',
      tone: 'orange',
      body: [
        'result keeps one box per row: box 0 for the top row, box 1 for the next, and so on. So len(result) is the number of rows that already have their fan.',
        'Reaching a fan at some depth: if [[orange|depth == len(result)]], nobody has been seen on that row yet. Write this fan. Otherwise the row is taken: skip.',
      ],
      note: 'Box number = row number. A deep walk reaches row 3 only after rows 0, 1 and 2 have a box.',
      scene: {
        kind: 'array',
        headline: 'result, box number = row',
        rows: [{ label: 'result', values: [1, 3, 6, ''] }],
        frames: [
          {
            hint: 'After 1, 3 and 6, rows 0, 1 and 2 each have their fan. len(result) = 3.',
            marks: [{ from: 0, to: 2, tone: 'pink', style: 'fill' }],
          },
          {
            hint: 'The walk reaches fan 2 at depth 1. Box 1 is already filled by 3: skip 2.',
            pointers: [{ at: 1, label: 'depth', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'depth', value: '1 < len 3 → skip' }],
          },
          {
            hint: 'It reaches fan 7 at depth 3 = len(result): a brand-new row. Write 7.',
            values: [[1, 3, 6, 7]],
            pointers: [{ at: 3, label: 'depth', tone: 'pink' }],
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'depth', value: '3 = len 3 → write', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'why-right',
      label: 'Why right first?',
      title: 'The order decides which fan is first',
      tone: 'purple',
      body: [
        'The rule “write the first fan met on a row” only works if the walk reaches the **rightmost** fan of each row first.',
        'Swap the two calls, left before right, and the same code writes the view from the [[red|left]] side instead.',
      ],
      note: 'We ran it with the calls swapped: it returned [1, 2, 4, 7].',
      scene: {
        kind: 'cards',
        headline: 'Same walk, two visiting orders',
        cards: [
          {
            title: 'Left first',
            lines: ['first fan met = leftmost', 'that is the left view', 'wrong side'],
            value: '1 2 4 7',
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Right first',
            lines: [
              'first fan met = rightmost',
              'the side you look from',
              'visit(node.Right) first',
            ],
            value: '1 3 6 7',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Row 3 has only fan 7, so both views see it.',
      },
    },
    {
      id: 'walk',
      label: 'Walk right first',
      title: 'Go right, then left; write the firsts',
      tone: 'green',
      body: [
        'visit(node, depth): if depth equals len(result), write the fan. Then visit the right child at depth + 1, then the left child.',
        'The right edge of the tree is walked first, so 1, 3, 6 are written at once. Fan 7 is written later, on the way back through the left side.',
      ],
      note: 'Tags = row. Pink = written down (ringed = just now). Orange = a fan in hand whose row is taken. Faded = visited but hidden.',
      scene: {
        ...tree,
        headline: 'Tags = row (F0 is the top)',
        frames: [
          {
            hint: 'Start: visit(1, 0) with an empty result.',
            ...look([], [], null),
            strip: { label: 'result', items: [] },
            board: [{ label: 'len(result)', value: '0' }],
          },
          {
            hint: 'Fan 1 at depth 0. len(result) = 0 = depth: the first on F0. Write 1.',
            ...look([], [], '1', true),
            strip: { label: 'result', items: ['1'] },
            board: [
              { label: 'depth', value: '0' },
              { label: 'len(result)', value: '0 → write', tone: 'pink' },
            ],
          },
          {
            hint: 'Right child first: fan 3 at depth 1. len = 1 = depth: write 3.',
            ...look(['1'], [], '3', true),
            strip: { label: 'result', items: ['1', '3'] },
            board: [
              { label: 'depth', value: '1' },
              { label: 'len(result)', value: '1 → write', tone: 'pink' },
            ],
          },
          {
            hint: 'Right again: fan 6 at depth 2. len = 2 = depth: write 6. It has no kids.',
            ...look(['1', '3'], [], '6', true),
            strip: { label: 'result', items: ['1', '3', '6'] },
            board: [
              { label: 'depth', value: '2' },
              { label: 'len(result)', value: '2 → write', tone: 'pink' },
            ],
          },
          {
            hint: '3 has no left kid. Back at 1, go left: fan 2 at depth 1. len = 3: skip.',
            ...look(['1', '3', '6'], [], '2'),
            strip: { label: 'result', items: ['1', '3', '6'] },
            board: [
              { label: 'depth', value: '1' },
              { label: 'len(result)', value: '3 → skip' },
            ],
          },
          {
            hint: '2’s right first: fan 5 at depth 2. len = 3: skip, 6 already holds F2.',
            ...look(['1', '3', '6'], ['2'], '5'),
            strip: { label: 'result', items: ['1', '3', '6'] },
            board: [
              { label: 'depth', value: '2' },
              { label: 'len(result)', value: '3 → skip' },
            ],
          },
          {
            hint: 'Then 2’s left: fan 4 at depth 2. Skip. 4 has no right kid, so go left.',
            ...look(['1', '3', '6'], ['2', '5'], '4'),
            strip: { label: 'result', items: ['1', '3', '6'] },
            board: [
              { label: 'depth', value: '2' },
              { label: 'len(result)', value: '3 → skip' },
            ],
          },
          {
            hint: 'Fan 7 at depth 3. len = 3 = depth: nobody seen on F3 yet. Write 7!',
            ...look(['1', '3', '6'], ['2', '5', '4'], '7', true),
            strip: { label: 'result', items: ['1', '3', '6', '7'] },
            board: [
              { label: 'depth', value: '3' },
              { label: 'len(result)', value: '3 → write', tone: 'pink' },
            ],
          },
          {
            hint: 'Every fan has been visited. result = [1, 3, 6, 7].',
            ...look(['1', '3', '6', '7'], ['2', '5', '4'], null),
            strip: { label: 'result', items: ['1', '3', '6', '7'] },
            board: [{ label: 'len(result)', value: '4 rows', tone: 'green' }],
            say: { text: '7 sits on the left, yet it is first on F3', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'One fan per row',
      tone: 'pink',
      body: [
        'From the right you see [[pink|1, 3, 6, 7]], one for each of the four rows, top to bottom. The same list the main way makes.',
        'Fans 2, 5 and 4 were visited too, but their rows already had a fan written down.',
      ],
      note: 'printSideView([1, 2, 3, 4, 5, null, 6, 7]) → [1, 3, 6, 7].',
      scene: {
        kind: 'array',
        headline: 'result, one box per row',
        rows: [{ label: 'result', values: [1, 3, 6, 7] }],
        frames: [
          {
            hint: 'Boxes 0 to 2 were written on the first dive down the right edge; box 3 later.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'rows', value: '4' },
              { label: 'skipped', value: '2, 5, 4' },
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
        'A short recursive walk carries the depth. The test depth == len(result) writes only the first fan reached on each row, and calling Right before Left makes that the rightmost.',
      ],
      note: 'A row can only get its box after every row above it has one, so result never has gaps.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc printSideView(root *TreeNode) []int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tresult := []int{}\n\tvar visit func(*TreeNode, int)\n\tvisit = func(node *TreeNode, depth int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tif depth == len(result) {\n\t\t\tresult = append(result, node.Val)\n\t\t}\n\t\tvisit(node.Right, depth+1)\n\t\tvisit(node.Left, depth+1)\n\t}\n\tvisit(root, 0)\n\treturn result\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no stadium?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no top seat there is no row to look along.',
          },
          {
            match: 'return nil',
            note: 'empty tree: nothing to see',
            tone: 'yellow',
            role: 'result',
            why: 'No rows, so no fans in the view.',
          },
          {
            match: 'result := []int{}',
            note: 'one box per row, top down',
            tone: 'pink',
            role: 'setup',
            why: 'Its length doubles as “how many rows already have their fan”, so no extra memory is needed.',
          },
          {
            match: 'var visit func(*TreeNode, int)',
            note: 'name the deep walk',
            tone: 'green',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(node *TreeNode, depth int) {',
            note: 'visit: a fan and their row',
            tone: 'green',
            role: 'recurse',
            why: 'A deep walk replaces the main way’s queue: it only remembers the way down to where it stands.',
          },
          {
            match: 'if node == nil {',
            note: 'no fan here: go back',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty seats end that branch of the walk.',
          },
          {
            match: 'return',
            note: 'back up',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to see in an empty seat.',
          },
          {
            match: 'if depth == len(result) {',
            note: 'first fan met on this row?',
            tone: 'orange',
            role: 'compare',
            why: 'Rows get boxes in order, so a row is unseen exactly when its depth equals the box count.',
          },
          {
            match: 'result = append(result, node.Val)',
            note: 'that is the fan you see',
            tone: 'pink',
            role: 'push',
            why: 'Going right first, the first fan reached on a row is the rightmost: 1, 3, 6, later 7.',
          },
          {
            match: 'visit(node.Right, depth+1)',
            note: 'right side first…',
            tone: 'green',
            role: 'recurse',
            why: 'This order is what makes the first fan the rightmost; swapped, you get the left view.',
          },
          {
            match: 'visit(node.Left, depth+1)',
            note: '…then the left',
            tone: 'green',
            role: 'recurse',
            why: 'Fans 2, 5, 4 are visited here but their rows are taken; 7 is the first on row 3.',
          },
          {
            match: 'visit(root, 0)',
            note: 'start at the top row, depth 0',
            tone: 'blue',
            role: 'recurse',
            why: 'One deep walk fills every box.',
          },
          {
            match: 'return result',
            note: 'one fan per row',
            tone: 'pink',
            role: 'result',
            why: '[1, 3, 6, 7], the same view the queue way finds.',
          },
        ],
        cost: {
          time: 'every fan visited once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
