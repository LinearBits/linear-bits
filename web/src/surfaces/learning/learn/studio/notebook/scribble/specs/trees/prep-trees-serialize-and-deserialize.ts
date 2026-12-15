import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, null, 4, 5] → "1,2,3,#,#,4,5,#,#,#,#" and the same tree back.
 * Instrumented catalog solution.
 * Serialize (pop from the queue front → token written, queue after):
 *   1 → 1   q [2 3]        2 → 2   q [3 # #]     3 → 3   q [# # 4 5]
 *   # → #   q [# 4 5]      # → #   q [4 5]       4 → 4   q [5 # #]
 *   5 → 5   q [# # # #]    then four # pops empty the queue.
 * Deserialize (parent takes vals[idx], vals[idx+1]):
 *   start root 1, idx 1, q [1]
 *   1 takes 2,3  idx 3  q [2 3]     2 takes #,#  idx 5  q [3]
 *   3 takes 4,5  idx 7  q [4 5]     4 takes #,#  idx 9  q [5]
 *   5 takes #,#  idx 11 = len(vals) → loop stops; tree [1, 2, 3, null, null, 4, 5].
 * Graph: n1..n6 are the empty spots, drawn with a # label.
 */

const NILS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
const HASH: Record<string, string> = Object.fromEntries(NILS.map((id) => [id, '#']));

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 36 },
    { id: '3', x: 74, y: 36 },
    { id: 'n1', x: 12, y: 66 },
    { id: 'n2', x: 38, y: 66 },
    { id: '4', x: 60, y: 66 },
    { id: '5', x: 88, y: 66 },
    { id: 'n3', x: 52, y: 94 },
    { id: 'n4', x: 68, y: 94 },
    { id: 'n5', x: 80, y: 94 },
    { id: 'n6', x: 96, y: 94 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: 'n1' },
    { from: '2', to: 'n2' },
    { from: '3', to: '4' },
    { from: '3', to: '5' },
    { from: '4', to: 'n3' },
    { from: '4', to: 'n4' },
    { from: '5', to: 'n5' },
    { from: '5', to: 'n6' },
  ],
};

const ALL = ['1', '2', '3', 'n1', 'n2', '4', '5', 'n3', 'n4', 'n5', 'n6'];

const _ = '';

function written(tokens: string[]): (string | number)[][] {
  return [[...tokens, ...Array<string>(11 - tokens.length).fill(_)]];
}

function pop(
  hint: string,
  tokens: string[],
  queue: string[],
  took: string,
  extra: Pick<ArrayFrame, 'say'> = {},
): ArrayFrame {
  const last = tokens.length - 1;
  return {
    hint,
    values: written(tokens),
    marks: [
      ...(last > 0
        ? [{ from: 0, to: last - 1, tone: 'green' as const, style: 'done' as const }]
        : []),
      { from: last, tone: 'orange', style: 'ring' },
    ],
    pointers: [{ at: tokens.length, label: 'next', tone: 'blue' }],
    strip: { label: 'queue', items: queue },
    board: [{ label: 'took', value: took, tone: 'orange' }],
    ...extra,
  };
}

/** Build frame: `built` nodes are on the page (done), the parent is current, the rest hidden. */
function build(
  hint: string,
  built: string[],
  parent: string | null,
  queue: string[],
  board: GraphFrame['board'],
  extra: Pick<GraphFrame, 'edges' | 'say'> = {},
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const labels: NonNullable<GraphFrame['labels']> = {};
  for (const id of built) {
    nodes[id] = id.startsWith('n') ? 'dim' : 'done';
    if (id.startsWith('n')) labels[id] = '#';
  }
  if (parent) nodes[parent] = 'current';
  return {
    hint,
    nodes,
    labels,
    hide: ALL.filter((id) => !built.includes(id)),
    strip: { label: 'queue', items: queue },
    ...(board ? { board } : {}),
    ...extra,
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-serialize-and-deserialize',
  title: 'How Serialize and Deserialize works',
  kicker: 'Text a whole tree to a friend: one line of numbers, with a # for every gap',
  steps: [
    {
      id: 'story',
      label: 'Text a tree',
      title: 'Send a tree as one line of text',
      tone: 'teal',
      body: [
        'You built a tree of numbered balls and sticks. Your friend wants an exact copy, but you can only send **one line of text**.',
        'Write the tree as a string (**serialize**), then show your friend can rebuild the very same shape from it (**deserialize**).',
      ],
      note: 'The reference writes floor by floor, with commas between tokens. An empty tree is the empty string.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, -, 4, 5]',
        props: [
          { icon: 'tree', label: 'Your tree', sub: '5 balls', tone: 'teal', badge: '5' },
          { icon: 'phone', label: 'One text', sub: 'tokens + commas', tone: 'orange' },
          { icon: 'tree', label: 'Friend’s copy', sub: 'same shape', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'serialize', tone: 'faint' },
          { from: 1, to: 2, label: 'deserialize', tone: 'faint' },
        ],
        footer: 'The copy must match every value and every branch.',
      },
    },
    {
      id: 'gaps',
      label: 'Why write gaps?',
      title: 'Numbers alone lose the shape',
      tone: 'pink',
      body: [
        'Write just the numbers floor by floor: 1,2,3,4,5. Is 4 under 2, or under 3? The text cannot say. Many trees read the same.',
        'So write a [[red|#]] for every **empty spot** too. Then each parent always owns exactly two tokens, and nothing is a guess.',
      ],
      note: 'An empty spot is a missing child: 2 has none at all here, so it gets two #s.',
      scene: {
        kind: 'cards',
        headline: 'Where do 4 and 5 hang?',
        cards: [
          {
            title: 'Numbers only',
            lines: ['1,2,3,4,5', '4 under 2? under 3?', 'many trees, one text'],
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'With # for gaps',
            lines: ['1,2,3,#,#,4,5,#,#,#,#', '2 has two empty spots', 'so 4 and 5 are under 3'],
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'A # is a placeholder: “nothing hangs here”.',
      },
    },
    {
      id: 'floors',
      label: 'Floor by floor',
      title: 'Read the tree floor by floor',
      tone: 'blue',
      body: [
        'Draw the empty spots as [[red|#]] balls. Now read the floors top to bottom, each floor left to right. Tags show the reading order.',
        'A waiting line, a [[purple|queue]], gives that order: take the front, write it, and send its two children (even empty ones) to the back.',
      ],
      note: 'A # has no children, so nothing joins the queue behind it.',
      scene: {
        ...tree,
        headline: 'Tags = position in the text',
        frames: [
          {
            hint: 'The tree with just its numbers. Where are the gaps?',
            hide: NILS,
          },
          {
            hint: 'Add a # for every empty spot. 2 gets two, and so do 4 and 5.',
            labels: HASH,
            nodes: { n1: 'dim', n2: 'dim', n3: 'dim', n4: 'dim', n5: 'dim', n6: 'dim' },
          },
          {
            hint: 'Floor by floor, left to right: 11 tokens in all.',
            labels: HASH,
            nodes: { n1: 'dim', n2: 'dim', n3: 'dim', n4: 'dim', n5: 'dim', n6: 'dim' },
            tags: {
              '1': '1st',
              '2': '2nd',
              '3': '3rd',
              n1: '4th',
              n2: '5th',
              '4': '6th',
              '5': '7th',
              n3: '8th',
              n4: '9th',
              n5: '10th',
              n6: '11th',
            },
            say: { text: '1, 2, 3, #, #, 4, 5, #, #, #, #', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'serialize',
      label: 'Write the text',
      title: 'Serialize: take, write, queue kids',
      tone: 'green',
      body: [
        'Take the front of the [[purple|queue]]. A ball? Write its number and add **both** children to the back. A #? Write # and add nothing.',
        'The boxes are the tokens written so far; the commas come at the end.',
      ],
      note: 'The queue never needs the # children of a #: empty spots have no children.',
      scene: {
        kind: 'array',
        headline: 'Tokens of the text',
        rows: [{ label: 'text', values: [_, _, _, _, _, _, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Start: the queue holds just the top ball, 1. Nothing written yet.',
            pointers: [{ at: 0, label: 'next', tone: 'blue' }],
            strip: { label: 'queue', items: ['1'] },
          },
          pop('Take 1, write 1. Its children 2 and 3 join the queue.', ['1'], ['2', '3'], '1'),
          pop(
            'Take 2, write 2. Its two empty spots join as #, #.',
            ['1', '2'],
            ['3', '#', '#'],
            '2',
          ),
          pop(
            'Take 3, write 3. Its children 4 and 5 join behind the #s.',
            ['1', '2', '3'],
            ['#', '#', '4', '5'],
            '3',
          ),
          pop('Take a #, write #. Nothing joins.', ['1', '2', '3', '#'], ['#', '4', '5'], '#'),
          pop('Take the other #, write #.', ['1', '2', '3', '#', '#'], ['4', '5'], '#'),
          pop(
            'Take 4, write 4. Its two empty spots join: #, #.',
            ['1', '2', '3', '#', '#', '4'],
            ['5', '#', '#'],
            '4',
          ),
          pop(
            'Take 5, write 5. Two more #s join.',
            ['1', '2', '3', '#', '#', '4', '5'],
            ['#', '#', '#', '#'],
            '5',
          ),
          {
            hint: 'Four # in a row: write #, #, #, #. The queue is empty. Glue with commas.',
            values: written(['1', '2', '3', '#', '#', '4', '5', '#', '#', '#', '#']),
            marks: [
              { from: 0, to: 6, tone: 'green', style: 'done' },
              { from: 7, to: 10, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'tokens', value: '11', tone: 'green' }],
            say: { text: '"1,2,3,#,#,4,5,#,#,#,#"', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'deserialize',
      label: 'Rebuild the tree',
      title: 'Deserialize: each parent takes two',
      tone: 'orange',
      body: [
        'Cut the text at the commas. The first token is the top ball. Then each parent from the [[purple|queue]] takes the **next two tokens**: left child, then right child.',
        'A number becomes a new ball and joins the queue; a # is an empty spot. [[blue|idx]] points at the next unread token.',
      ],
      note: 'The loop stops when the queue runs dry or the tokens run out.',
      scene: {
        ...tree,
        headline: 'Tokens: 1,2,3,#,#,4,5,#,#,#,#',
        frames: [
          build(
            'Start: token 0 is 1, the top ball. It waits in the queue.',
            ['1'],
            null,
            ['1'],
            [{ label: 'idx', value: '1', tone: 'blue' }],
          ),
          build(
            'Parent 1 takes tokens 1 and 2: balls 2 and 3. Both join the queue.',
            ['1', '2', '3'],
            '1',
            ['2', '3'],
            [
              { label: 'takes', value: '2, 3', tone: 'orange' },
              { label: 'idx', value: '3', tone: 'blue' },
            ],
            {
              edges: [
                { from: '1', to: '2', tone: 'orange', style: 'bold' },
                { from: '1', to: '3', tone: 'orange', style: 'bold' },
              ],
            },
          ),
          build(
            'Parent 2 takes tokens 3 and 4: #, #. Two empty spots, nobody joins.',
            ['1', '2', '3', 'n1', 'n2'],
            '2',
            ['3'],
            [
              { label: 'takes', value: '#, #', tone: 'orange' },
              { label: 'idx', value: '5', tone: 'blue' },
            ],
          ),
          build(
            'Parent 3 takes tokens 5 and 6: balls 4 and 5. They join the queue.',
            ['1', '2', '3', 'n1', 'n2', '4', '5'],
            '3',
            ['4', '5'],
            [
              { label: 'takes', value: '4, 5', tone: 'orange' },
              { label: 'idx', value: '7', tone: 'blue' },
            ],
            {
              edges: [
                { from: '3', to: '4', tone: 'orange', style: 'bold' },
                { from: '3', to: '5', tone: 'orange', style: 'bold' },
              ],
            },
          ),
          build(
            'Parent 4 takes tokens 7 and 8: #, #.',
            ['1', '2', '3', 'n1', 'n2', '4', '5', 'n3', 'n4'],
            '4',
            ['5'],
            [
              { label: 'takes', value: '#, #', tone: 'orange' },
              { label: 'idx', value: '9', tone: 'blue' },
            ],
          ),
          build(
            'Parent 5 takes tokens 9 and 10: #, #. idx is 11, the end. Done!',
            ALL,
            '5',
            [],
            [
              { label: 'takes', value: '#, #', tone: 'orange' },
              { label: 'idx', value: '11 = end', tone: 'blue' },
            ],
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The text and the same tree back',
      tone: 'pink',
      body: [
        'The function gives back two things: the text **"1,2,3,#,#,4,5,#,#,#,#"** and the tree rebuilt from it.',
        'The rebuilt tree is **[1, 2, 3, null, null, 4, 5]**: same numbers, same branches.',
      ],
      note: 'Rebuild works because the writer and the reader use the same floor-by-floor order.',
      scene: {
        ...tree,
        headline: 'The rebuilt tree',
        frames: [
          {
            hint: 'Every ball and every empty spot is back where it was.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { '1': 'green', '2': 'green', '3': 'green', '4': 'green', '5': 'green' },
            hide: NILS,
            board: [
              { label: 'balls', value: '5' },
              { label: 'tokens', value: '11' },
            ],
            say: { text: '"1,2,3,#,#,4,5,#,#,#,#"', tone: 'pink' },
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
        'serializeAndDeserialize runs the writing queue, glues the tokens with commas, then hands the text to deserializeTree. itoa, joinComma, splitComma and atoi are small hand-made helpers.',
      ],
      note: 'The rebuild queue never shrinks: head walks along it instead.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc serializeAndDeserialize(root *TreeNode) (string, *TreeNode) {\n\tif root == nil {\n\t\treturn "", nil\n\t}\n\tvar parts []string\n\tq := []*TreeNode{root}\n\tfor len(q) > 0 {\n\t\tnode := q[0]\n\t\tq = q[1:]\n\t\tif node == nil {\n\t\t\tparts = append(parts, "#")\n\t\t\tcontinue\n\t\t}\n\t\tparts = append(parts, itoa(node.Val))\n\t\tq = append(q, node.Left, node.Right)\n\t}\n\tdata := joinComma(parts)\n\treturn data, deserializeTree(data)\n}\n\nfunc itoa(n int) string {\n\tif n == 0 {\n\t\treturn "0"\n\t}\n\tneg := n < 0\n\tvar magnitude uint\n\tif neg {\n\t\tmagnitude = uint(-(n + 1))\n\t\tmagnitude++\n\t} else {\n\t\tmagnitude = uint(n)\n\t}\n\tvar d []byte\n\tfor magnitude > 0 {\n\t\td = append(d, byte(\'0\'+magnitude%10))\n\t\tmagnitude /= 10\n\t}\n\tif neg {\n\t\td = append(d, \'-\')\n\t}\n\tfor i, j := 0, len(d)-1; i < j; i, j = i+1, j-1 {\n\t\td[i], d[j] = d[j], d[i]\n\t}\n\treturn string(d)\n}\n\nfunc joinComma(parts []string) string {\n\tif len(parts) == 0 {\n\t\treturn ""\n\t}\n\tsize := len(parts) - 1\n\tfor _, part := range parts {\n\t\tsize += len(part)\n\t}\n\tbuf := make([]byte, 0, size)\n\tfor i, part := range parts {\n\t\tif i > 0 {\n\t\t\tbuf = append(buf, 44)\n\t\t}\n\t\tbuf = append(buf, part...)\n\t}\n\treturn string(buf)\n}\n\nfunc splitComma(s string) []string {\n\tout := []string{}\n\tstart := 0\n\tfor i := 0; i <= len(s); i++ {\n\t\tif i == len(s) || s[i] == \',\' {\n\t\t\tout = append(out, s[start:i])\n\t\t\tstart = i + 1\n\t\t}\n\t}\n\treturn out\n}\n\nfunc atoi(s string) int {\n\tif s == "#" || s == "" {\n\t\treturn 0\n\t}\n\tneg := false\n\ti := 0\n\tif s[0] == \'-\' {\n\t\tneg = true\n\t\ti = 1\n\t}\n\tn := 0\n\tfor ; i < len(s); i++ {\n\t\tdigit := int(s[i] - \'0\')\n\t\tif neg {\n\t\t\tn = n*10 - digit\n\t\t} else {\n\t\t\tn = n*10 + digit\n\t\t}\n\t}\n\treturn n\n}\n\nfunc deserializeTree(data string) *TreeNode {\n\tif data == "" {\n\t\treturn nil\n\t}\n\tvals := splitComma(data)\n\tif len(vals) == 0 || vals[0] == "#" {\n\t\treturn nil\n\t}\n\troot := &TreeNode{Val: atoi(vals[0])}\n\tq := []*TreeNode{root}\n\tidx := 1\n\tfor head := 0; head < len(q) && idx < len(vals); head++ {\n\t\tparent := q[head]\n\t\tif vals[idx] != "#" {\n\t\t\tparent.Left = &TreeNode{Val: atoi(vals[idx])}\n\t\t\tq = append(q, parent.Left)\n\t\t}\n\t\tidx++\n\t\tif idx < len(vals) && vals[idx] != "#" {\n\t\t\tparent.Right = &TreeNode{Val: atoi(vals[idx])}\n\t\t\tq = append(q, parent.Right)\n\t\t}\n\t\tidx++\n\t}\n\treturn root\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has nothing to write and nothing to rebuild.',
          },
          {
            match: 'return "", nil',
            note: 'empty text, no tree',
            tone: 'yellow',
            role: 'result',
            why: 'Both answers are empty for an empty tree.',
          },
          {
            match: 'var parts []string',
            note: 'the tokens written so far',
            tone: 'green',
            role: 'setup',
            why: 'Tokens are collected first and glued with commas at the end.',
          },
          {
            match: 'q := []*TreeNode{root}',
            note: 'the queue starts with the top ball',
            tone: 'purple',
            role: 'setup',
            why: 'A queue reads floor by floor, left to right.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'until the queue is empty',
            tone: 'purple',
            role: 'loop',
            why: 'Every ball and every empty spot comes out once.',
          },
          {
            match: 'node := q[0]',
            note: 'the front of the queue',
            tone: 'purple',
            role: 'lookup',
            why: 'The front is the next spot in reading order.',
          },
          {
            match: 'q = q[1:]',
            note: 'take it off the front',
            tone: 'purple',
            role: 'pop',
            why: 'Each spot is written once.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot?',
            tone: 'red',
            role: 'branch',
            why: 'Empty spots are in the queue on purpose, so they get written as #.',
          },
          {
            match: 'parts = append(parts, "#")',
            note: 'an empty spot → write #',
            tone: 'red',
            role: 'push',
            why: 'The # tells the reader this parent has no child here.',
          },
          {
            match: 'continue',
            note: 'an empty spot has no kids',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to queue under a #.',
          },
          {
            match: 'parts = append(parts, itoa(node.Val))',
            note: "write the ball's number",
            tone: 'green',
            role: 'push',
            why: '1, then 2, then 3 are written floor by floor.',
          },
          {
            match: 'q = append(q, node.Left, node.Right)',
            note: 'both children join, even empty ones',
            tone: 'purple',
            role: 'push',
            why: 'Queueing empty kids too means every parent owns exactly two tokens.',
          },
          {
            match: 'data := joinComma(parts)',
            note: 'glue the tokens with commas',
            tone: 'green',
            role: 'recurse',
            why: 'The tokens become one line: 1,2,3,#,#,4,5,#,#,#,#.',
          },
          {
            match: 'return data, deserializeTree(data)',
            note: 'the text and the tree back',
            tone: 'pink',
            role: 'result',
            why: 'Rebuilding from the text proves the text kept the whole shape.',
          },
          {
            match: 'if n == 0 {',
            note: 'the number zero?',
            tone: 'teal',
            role: 'guard',
            why: 'The digit loop below writes nothing for 0, so it needs its own answer.',
          },
          {
            match: 'return "0"',
            note: 'zero is just "0"',
            tone: 'teal',
            role: 'result',
            why: 'Without this, 0 would become an empty token.',
          },
          {
            match: 'neg := n < 0',
            note: 'remember the minus sign',
            tone: 'teal',
            role: 'setup',
            why: 'Digits are made from the size; the sign is added back at the end.',
          },
          {
            match: 'var magnitude uint',
            note: 'the size, with no sign',
            tone: 'teal',
            role: 'setup',
            why: 'An unsigned size can hold even the most negative int.',
          },
          {
            match: 'if neg {',
            note: 'a negative number?',
            tone: 'teal',
            role: 'branch',
            why: 'The size of a negative number is worked out carefully below.',
          },
          {
            match: 'magnitude = uint(-(n + 1))',
            note: 'size minus one, safely',
            tone: 'teal',
            role: 'update',
            why: "Flipping n + 1 can't overflow, even for the smallest int.",
          },
          {
            match: 'magnitude++',
            note: 'add the one back',
            tone: 'teal',
            role: 'update',
            why: 'Now magnitude is the true size of n.',
          },
          {
            match: 'magnitude = uint(n)',
            note: 'positive: size is n',
            tone: 'teal',
            role: 'update',
            why: 'A positive number is already its own size.',
          },
          {
            match: 'var d []byte',
            note: 'the digits, back to front',
            tone: 'teal',
            role: 'setup',
            why: 'Digits come out last-first, so they are flipped at the end.',
          },
          {
            match: 'for magnitude > 0 {',
            note: 'one digit per turn',
            tone: 'teal',
            role: 'loop',
            why: 'Each turn peels off the last digit until nothing is left.',
          },
          {
            match: "d = append(d, byte('0'+magnitude%10))",
            note: 'the last digit as a character',
            tone: 'teal',
            role: 'push',
            why: "magnitude % 10 is the last digit; '0' + it is its character.",
          },
          {
            match: 'magnitude /= 10',
            note: 'drop the last digit',
            tone: 'teal',
            role: 'update',
            why: 'Dividing by 10 moves to the next digit.',
          },
          {
            match: 'if neg {',
            note: 'was it negative?',
            tone: 'teal',
            role: 'branch',
            why: 'The sign goes on the end now, and becomes the front after flipping.',
          },
          {
            match: "d = append(d, '-')",
            note: 'add the minus sign',
            tone: 'teal',
            role: 'push',
            why: 'It lands at the front once the digits are flipped.',
          },
          {
            match: 'for i, j := 0, len(d)-1; i < j; i, j = i+1, j-1 {',
            note: 'flip the digits around',
            tone: 'teal',
            role: 'loop',
            why: 'Two fingers walk in from both ends and swap until they meet.',
          },
          {
            match: 'd[i], d[j] = d[j], d[i]',
            note: 'swap the two ends',
            tone: 'teal',
            role: 'move',
            why: 'After the flip the digits read in normal order.',
          },
          {
            match: 'return string(d)',
            note: 'the number as text',
            tone: 'teal',
            role: 'result',
            why: 'This token goes onto the line.',
          },
          {
            match: 'if len(parts) == 0 {',
            note: 'no tokens?',
            tone: 'green',
            role: 'guard',
            why: 'With nothing to join, the answer is empty text.',
          },
          {
            match: 'return ""',
            note: 'empty text',
            tone: 'green',
            role: 'result',
            why: 'No tokens means an empty line.',
          },
          {
            match: 'size := len(parts) - 1',
            note: 'room for the commas',
            tone: 'green',
            role: 'setup',
            why: 'n tokens need n − 1 commas between them.',
          },
          {
            match: 'for _, part := range parts {',
            note: "add each token's length",
            tone: 'green',
            role: 'loop',
            why: 'Knowing the final size lets the buffer be made once.',
          },
          {
            match: 'size += len(part)',
            note: 'grow the size',
            tone: 'green',
            role: 'update',
            why: 'The total is every token plus every comma.',
          },
          {
            match: 'buf := make([]byte, 0, size)',
            note: 'the line, room made up front',
            tone: 'green',
            role: 'setup',
            why: 'Making room once avoids regrowing the buffer while gluing.',
          },
          {
            match: 'for i, part := range parts {',
            note: 'glue each token',
            tone: 'green',
            role: 'loop',
            why: 'Tokens go in order, floor by floor.',
          },
          {
            match: 'if i > 0 {',
            note: 'not the first token?',
            tone: 'green',
            role: 'guard',
            why: 'Commas go between tokens, not before the first.',
          },
          {
            match: 'buf = append(buf, 44)',
            note: 'add a comma (byte 44)',
            tone: 'green',
            role: 'push',
            why: "44 is the code for ','.",
          },
          {
            match: 'buf = append(buf, part...)',
            note: 'add the token',
            tone: 'green',
            role: 'push',
            why: "The token's characters follow its comma.",
          },
          {
            match: 'return string(buf)',
            note: '1,2,3,#,#,4,5,#,#,#,#',
            tone: 'green',
            role: 'result',
            why: 'The whole tree as one line of text.',
          },
          {
            match: 'out := []string{}',
            note: 'the tokens cut out',
            tone: 'orange',
            role: 'setup',
            why: 'Cutting the text gives back the same token list.',
          },
          {
            match: 'start := 0',
            note: 'where this token began',
            tone: 'orange',
            role: 'setup',
            why: 'Each token runs from start to the next comma.',
          },
          {
            match: 'for i := 0; i <= len(s); i++ {',
            note: 'walk every character, plus the end',
            tone: 'orange',
            role: 'loop',
            why: 'Going one past the end lets the last token, with no comma after it, be cut too.',
          },
          {
            match: "if i == len(s) || s[i] == ',' {",
            note: 'a comma, or the end?',
            tone: 'orange',
            role: 'compare',
            why: 'Either one ends the current token.',
          },
          {
            match: 'out = append(out, s[start:i])',
            note: 'cut out the token',
            tone: 'orange',
            role: 'push',
            why: 'The characters between start and i are one token.',
          },
          {
            match: 'start = i + 1',
            note: 'the next token starts after it',
            tone: 'orange',
            role: 'update',
            why: 'Skip the comma itself.',
          },
          {
            match: 'return out',
            note: 'the tokens again',
            tone: 'orange',
            role: 'result',
            why: '11 tokens: 1, 2, 3, #, #, 4, 5, #, #, #, #.',
          },
          {
            match: 'if s == "#" || s == "" {',
            note: 'not a number?',
            tone: 'orange',
            role: 'guard',
            why: 'A # or empty token has no digits to read.',
          },
          {
            match: 'return 0',
            note: 'treat it as 0',
            tone: 'orange',
            role: 'result',
            why: 'The caller checks for # before using this anyway.',
          },
          {
            match: 'neg := false',
            note: 'no minus sign yet',
            tone: 'orange',
            role: 'setup',
            why: 'A leading - flips the sign of the whole number.',
          },
          {
            match: 'i := 0',
            note: 'start at the first character',
            tone: 'orange',
            role: 'setup',
            why: 'Moves past the minus sign if there is one.',
          },
          {
            match: "if s[0] == '-' {",
            note: 'starts with a minus?',
            tone: 'orange',
            role: 'compare',
            why: 'Negative numbers need their digits subtracted.',
          },
          {
            match: 'neg = true',
            note: 'remember it is negative',
            tone: 'orange',
            role: 'update',
            why: 'Each digit will be subtracted instead of added.',
          },
          {
            match: 'i = 1',
            note: 'skip the minus sign',
            tone: 'orange',
            role: 'move',
            why: "Digits begin after the '-'.",
          },
          {
            match: 'n := 0',
            note: 'the number being built',
            tone: 'orange',
            role: 'setup',
            why: 'Each digit is added on the right.',
          },
          {
            match: 'for ; i < len(s); i++ {',
            note: 'read each digit',
            tone: 'orange',
            role: 'loop',
            why: 'Left to right, one digit at a time.',
          },
          {
            match: "digit := int(s[i] - '0')",
            note: 'character → digit',
            tone: 'orange',
            role: 'lookup',
            why: "'5' minus '0' is 5.",
          },
          {
            match: 'if neg {',
            note: 'building a negative?',
            tone: 'orange',
            role: 'branch',
            why: 'Subtracting digits keeps the most negative int from overflowing.',
          },
          {
            match: 'n = n*10 - digit',
            note: 'shift left, subtract digit',
            tone: 'orange',
            role: 'update',
            why: 'Builds the negative number directly.',
          },
          {
            match: 'n = n*10 + digit',
            note: 'shift left, add digit',
            tone: 'orange',
            role: 'update',
            why: '"12" becomes 1, then 12.',
          },
          {
            match: 'return n',
            note: 'the number',
            tone: 'orange',
            role: 'result',
            why: 'The token as an int, ready for a new ball.',
          },
          {
            match: 'if data == "" {',
            note: 'empty text?',
            tone: 'yellow',
            role: 'guard',
            why: 'No text means no tree to rebuild.',
          },
          {
            match: 'return nil',
            note: 'no tree',
            tone: 'yellow',
            role: 'result',
            why: 'An empty line gives back no tree.',
          },
          {
            match: 'vals := splitComma(data)',
            note: 'cut the text back into tokens',
            tone: 'orange',
            role: 'recurse',
            why: 'The tokens come back in the same floor-by-floor order they were written.',
          },
          {
            match: 'if len(vals) == 0 || vals[0] == "#" {',
            note: 'the top spot is empty?',
            tone: 'yellow',
            role: 'guard',
            why: 'If the first token is #, the whole tree is empty.',
          },
          {
            match: 'return nil',
            note: 'empty tree',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing to build.',
          },
          {
            match: 'root := &TreeNode{Val: atoi(vals[0])}',
            note: 'token 0 is the top ball',
            tone: 'orange',
            role: 'setup',
            why: 'The first token written was the top ball, 1.',
          },
          {
            match: 'q := []*TreeNode{root}',
            note: 'parents waiting for their kids',
            tone: 'purple',
            role: 'setup',
            why: 'Parents take their two tokens in the same order they were written.',
          },
          {
            match: 'idx := 1',
            note: 'next unread token',
            tone: 'blue',
            role: 'setup',
            why: "Token 0 is used; the top ball's kids start at token 1.",
          },
          {
            match: 'for head := 0; head < len(q) && idx < len(vals); head++ {',
            note: 'next parent, while tokens remain',
            tone: 'purple',
            role: 'loop',
            why: 'Each parent owns the next two tokens; stop when tokens run out.',
          },
          {
            match: 'parent := q[head]',
            note: 'next parent from the queue',
            tone: 'purple',
            role: 'lookup',
            why: 'Parents come out floor by floor: 1, 2, 3, 4, 5.',
          },
          {
            match: 'if vals[idx] != "#" {',
            note: 'a left child here?',
            tone: 'blue',
            role: 'compare',
            why: '# means an empty left spot.',
          },
          {
            match: 'parent.Left = &TreeNode{Val: atoi(vals[idx])}',
            note: 'token idx: the left child',
            tone: 'blue',
            role: 'store',
            why: '1 takes 2 as its left child.',
          },
          {
            match: 'q = append(q, parent.Left)',
            note: 'it waits for its own kids',
            tone: 'purple',
            role: 'push',
            why: 'The new ball will claim two tokens later.',
          },
          {
            match: 'idx++',
            note: 'on to the right token',
            tone: 'blue',
            role: 'move',
            why: "The next token is this parent's right spot.",
          },
          {
            match: 'if idx < len(vals) && vals[idx] != "#" {',
            note: 'a right child here?',
            tone: 'blue',
            role: 'compare',
            why: "Check a token is left, then that it isn't #.",
          },
          {
            match: 'parent.Right = &TreeNode{Val: atoi(vals[idx])}',
            note: 'token idx + 1: the right child',
            tone: 'blue',
            role: 'store',
            why: '1 takes 3 as its right child.',
          },
          {
            match: 'q = append(q, parent.Right)',
            note: 'it waits too',
            tone: 'purple',
            role: 'push',
            why: '3 will later take 4 and 5.',
          },
          {
            match: 'idx++',
            note: "on to the next parent's tokens",
            tone: 'blue',
            role: 'move',
            why: 'After 5 takes #, #, idx reaches 11 and the loop stops.',
          },
          {
            match: 'return root',
            note: 'the same tree back',
            tone: 'pink',
            role: 'result',
            why: '[1, 2, 3, null, null, 4, 5], same numbers and branches.',
          },
        ],
        cost: {
          time: 'every ball and # written once, read once → O(n)',
          space: 'the queue and the tokens → O(n)',
        },
      },
    },
  ],
};

export default spec;
