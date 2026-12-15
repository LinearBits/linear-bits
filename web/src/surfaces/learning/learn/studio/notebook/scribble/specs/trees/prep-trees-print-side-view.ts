import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5, null, 6, 7] → [1, 3, 6, 7].
 * (1 on top; 2 and 3 under it; 4 and 5 under 2; 6 is 3's right child; 7 is 4's left child.)
 * Instrumented catalog solution (queue front → back after the children join):
 *   floor sz 1:  i0 pop 1 (last) → out [1]        q [2 3]
 *   floor sz 2:  i0 pop 2                         q [3 4 5]
 *                i1 pop 3 (last) → out [1 3]      q [4 5 6]
 *   floor sz 3:  i0 pop 4                         q [5 6 7]
 *                i1 pop 5                         q [6 7]
 *                i2 pop 6 (last) → out [1 3 6]    q [7]
 *   floor sz 1:  i0 pop 7 (last) → out [1 3 6 7]  q []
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

/** Seen-from-the-right pink, served but hidden plain visited, waiting in line yellow, in hand orange. */
function serve(
  seen: string[],
  hidden: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of hidden) nodes[id] = 'visited';
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  for (const id of seen) {
    nodes[id] = 'done';
    tones[id] = 'pink';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: FLOOR };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-side-view',
  title: 'How Print Side View works',
  kicker: 'Line up each row of fans; the last one served in a row is the one you see',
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
        footer: 'An empty tree gives nil: nothing to see.',
      },
    },
    {
      id: 'only-right',
      label: 'Just go right?',
      title: 'Following right branches falls short',
      tone: 'pink',
      body: [
        'Tempting: start at the top and keep taking the **right** child: 1, 3, 6. Then 6 has no children, so you stop.',
        'But the bottom row has fan [[red|7]], under the left side. Nobody sits in front of it, so you do see it.',
      ],
      note: 'The rightmost fan of a row can sit on the left half of the tree.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make the list',
        cards: [
          {
            title: 'Right branches',
            lines: ['1 → 3 → 6, then stuck', 'never looks at 2, 4, 5, 7', 'misses the bottom row'],
            value: '1 3 6',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Last of each row',
            lines: ['line up every row', 'left to right', 'keep the last in line'],
            value: '1 3 6 7',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Visiting every fan row by row can’t miss a row.',
      },
    },
    {
      id: 'floors',
      label: 'Number the rows',
      title: 'Four rows, four fans to see',
      tone: 'blue',
      body: [
        'Tag each fan with its row: F0 at the top, then F1, F2, F3. The answer has one fan per row, so it will have **4** numbers.',
        'Row F2 has 4, 5 and 6: you see [[pink|6]]. Row F3 has only 7, so you see 7.',
      ],
      note: 'A row of the tree is also called a level.',
      scene: {
        ...tree,
        headline: 'Tags = row (F0 is the top)',
        frames: [
          {
            hint: 'Rightmost per row: 1 in F0, 3 in F1, 6 in F2, 7 in F3.',
            tags: FLOOR,
            nodes: { '1': 'done', '3': 'done', '6': 'done', '7': 'done' },
            tones: { '1': 'pink', '3': 'pink', '6': 'pink', '7': 'pink' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Count the row first',
      title: 'Count the line before you serve it',
      tone: 'orange',
      body: [
        'Fans wait in a **queue** (a line: join at the back, leave from the front). When a row starts, the line holds exactly that row, left to right.',
        'So first count it: [[orange|sz = len(q)]]. Serve sz fans. The one with i == sz − 1 is the last of its row: the one you see. Children who join meanwhile wait for the next row.',
      ],
      note: 'Without sz you couldn’t tell where one row ends and the next begins.',
      scene: {
        kind: 'array',
        headline: 'The line when row F2 starts',
        rows: [{ label: 'queue', values: [4, 5, 6] }],
        frames: [
          {
            hint: 'Row F2 starts with 4, 5, 6 in line. Count them: sz = 3.',
            marks: [{ from: 0, to: 2, tone: 'yellow', style: 'bracket' }],
            board: [{ label: 'sz', value: '3' }],
          },
          {
            hint: 'i = 0 and i = 1 serve 4 and 5: not the last of the row.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'faint', style: 'fill' }],
            board: [{ label: 'sz', value: '3' }],
          },
          {
            hint: 'i = 2 = sz − 1 serves 6: the last of the row, so you see 6.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'sz', value: '3' },
              { label: 'i == sz-1', value: 'yes → see 6', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Serve row by row',
      title: 'Serve the line, keep each last one',
      tone: 'green',
      body: [
        'Each serve: take the front fan, and if it is the row’s last (i == sz − 1) write it down. Then its left child and right child join the back of the line.',
      ],
      note: 'Pink = written down. Yellow = waiting in line. Grey = served but hidden.',
      scene: {
        ...tree,
        headline: 'Tags = row',
        frames: [
          {
            hint: 'Start: the line holds just the top fan, 1.',
            ...serve([], [], ['1'], null),
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'out', value: '[]' }],
          },
          {
            hint: 'Row F0: sz = 1. Serve 1; i = 0 is the last, write 1. Its children 2, 3 join.',
            ...serve([], [], ['2', '3'], '1'),
            strip: { label: 'queue', items: ['2', '3'] },
            board: [
              { label: 'sz, i', value: '1, 0 → last', tone: 'pink' },
              { label: 'out', value: '[1]' },
            ],
          },
          {
            hint: 'Row F1: sz = 2. Serve 2 (i = 0, not last). Its children 4, 5 join.',
            ...serve(['1'], [], ['3', '4', '5'], '2'),
            strip: { label: 'queue', items: ['3', '4', '5'] },
            board: [
              { label: 'sz, i', value: '2, 0' },
              { label: 'out', value: '[1]' },
            ],
          },
          {
            hint: 'Serve 3 (i = 1 = sz − 1): last of F1, write 3. Its child 6 joins.',
            ...serve(['1'], ['2'], ['4', '5', '6'], '3'),
            strip: { label: 'queue', items: ['4', '5', '6'] },
            board: [
              { label: 'sz, i', value: '2, 1 → last', tone: 'pink' },
              { label: 'out', value: '[1 3]' },
            ],
          },
          {
            hint: 'Row F2: sz = 3. Serve 4 (i = 0). Its child 7 joins, but 7 waits for row F3.',
            ...serve(['1', '3'], ['2'], ['5', '6', '7'], '4'),
            strip: { label: 'queue', items: ['5', '6', '7'] },
            board: [
              { label: 'sz, i', value: '3, 0' },
              { label: 'out', value: '[1 3]' },
            ],
          },
          {
            hint: 'Serve 5 (i = 1): not the last, and it has no children.',
            ...serve(['1', '3'], ['2', '4'], ['6', '7'], '5'),
            strip: { label: 'queue', items: ['6', '7'] },
            board: [
              { label: 'sz, i', value: '3, 1' },
              { label: 'out', value: '[1 3]' },
            ],
          },
          {
            hint: 'Serve 6 (i = 2 = sz − 1): last of F2, write 6. Row F2 is done.',
            ...serve(['1', '3'], ['2', '4', '5'], ['7'], '6'),
            strip: { label: 'queue', items: ['7'] },
            board: [
              { label: 'sz, i', value: '3, 2 → last', tone: 'pink' },
              { label: 'out', value: '[1 3 6]' },
            ],
          },
          {
            hint: 'Row F3: sz = 1. Serve 7; it is the last (and only), write 7. The line is empty.',
            ...serve(['1', '3', '6'], ['2', '4', '5'], [], '7'),
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'sz, i', value: '1, 0 → last', tone: 'pink' },
              { label: 'out', value: '[1 3 6 7]', tone: 'green' },
            ],
            say: { text: '7 sits on the left, yet nothing hides it', tone: 'pink' },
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
        'From the right you see [[pink|1, 3, 6, 7]], one for each of the four rows, top to bottom.',
        'Fans 2, 4 and 5 were served too, but someone to their right sat in the same row.',
      ],
      note: 'printSideView([1, 2, 3, 4, 5, null, 6, 7]) → [1, 3, 6, 7].',
      scene: {
        kind: 'array',
        headline: 'out, one box per row',
        rows: [{ label: 'out', values: [1, 3, 6, 7] }],
        frames: [
          {
            hint: 'Box number = row. Box 3 is fan 7, the only fan in the bottom row.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'rows', value: '4' },
              { label: 'hidden', value: '2, 4, 5' },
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
        'A queue walks the tree row by row. Counting the line at the start of each row, sz, tells the inner loop exactly where the row ends.',
      ],
      note: 'Children join left before right, so the last fan served in a row is its rightmost.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc printSideView(root *TreeNode) []int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tout := []int{}\n\tq := []*TreeNode{root}\n\tfor len(q) > 0 {\n\t\tsz := len(q)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tnode := q[0]\n\t\t\tq = q[1:]\n\t\t\tif i == sz-1 {\n\t\t\t\tout = append(out, node.Val)\n\t\t\t}\n\t\t\tif node.Left != nil {\n\t\t\t\tq = append(q, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tq = append(q, node.Right)\n\t\t\t}\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no stadium?',
            tone: 'yellow',
            role: 'guard',
            why: "With no fans the line can't start.",
          },
          {
            match: 'return nil',
            note: 'empty tree: nothing to see',
            tone: 'yellow',
            role: 'result',
            why: 'No rows means no fans to see.',
          },
          {
            match: 'out := []int{}',
            note: 'the fans you see',
            tone: 'pink',
            role: 'setup',
            why: 'One fan per row goes here, top row first.',
          },
          {
            match: 'q := []*TreeNode{root}',
            note: 'the line starts with the top fan',
            tone: 'yellow',
            role: 'setup',
            why: 'A queue serves fans row by row, left to right.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'one round per row',
            tone: 'orange',
            role: 'loop',
            why: 'Each round serves exactly one row; the line empties after the bottom row.',
          },
          {
            match: 'sz := len(q)',
            note: 'count this row before serving',
            tone: 'orange',
            role: 'setup',
            why: 'Right now the line holds exactly one row: 4, 5, 6 make sz 3.',
          },
          {
            match: 'for i := 0; i < sz; i++ {',
            note: 'serve exactly sz fans',
            tone: 'orange',
            role: 'loop',
            why: 'Children joining during the round belong to the next row.',
          },
          {
            match: 'node := q[0]',
            note: 'the front fan',
            tone: 'orange',
            role: 'lookup',
            why: 'The line hands out each row left to right.',
          },
          {
            match: 'q = q[1:]',
            note: 'serve the front of the line',
            tone: 'orange',
            role: 'pop',
            why: 'A served fan leaves the line.',
          },
          {
            match: 'if i == sz-1 {',
            note: 'last of the row?',
            tone: 'pink',
            role: 'compare',
            why: 'The last fan served in a row is the rightmost, the one nearest you.',
          },
          {
            match: 'out = append(out, node.Val)',
            note: 'that’s the fan you see',
            tone: 'pink',
            role: 'push',
            why: 'Fan 6 is last in row F2, so it is seen; 4 and 5 hide behind it.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'has a left child?',
            tone: 'green',
            role: 'guard',
            why: 'Only real fans join the line.',
          },
          {
            match: 'q = append(q, node.Left)',
            note: 'left child joins the back…',
            tone: 'green',
            role: 'push',
            why: 'Left before right keeps the next row in left-to-right order.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'has a right child?',
            tone: 'green',
            role: 'guard',
            why: 'Same check for the right child.',
          },
          {
            match: 'q = append(q, node.Right)',
            note: '…then the right child',
            tone: 'green',
            role: 'push',
            why: 'It waits for the next round.',
          },
          {
            match: 'return out',
            note: '1, 3, 6, 7',
            tone: 'pink',
            role: 'result',
            why: 'One fan per row, top to bottom; 7 is seen even though it is under the left side.',
          },
        ],
        cost: {
          time: 'every fan served once → O(n)',
          space: 'the line holds up to one whole row → O(n)',
        },
      },
    },
  ],
};

export default spec;
