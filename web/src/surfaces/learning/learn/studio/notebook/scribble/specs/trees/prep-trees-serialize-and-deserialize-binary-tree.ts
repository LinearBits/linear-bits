import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, null, 4, 5].
 * serialize → "1,2,null,null,3,4,null,null,5,null,null," and deserialize gives the same tree back.
 * Instrumented catalog solution.
 * serialize (preorder; the spot written):
 *   1, 2, 2L null, 2R null, 3, 4, 4L null, 4R null, 5, 5L null, 5R null
 * deserialize: Split gives 12 tokens, the last one "" (after the trailing comma).
 *   idx 0  "1"    new node 1 (the top)       open spots []
 *   idx 1  "2"    new node 2 in 1's left     [1L]
 *   idx 2  null   2's left is empty          [1L 2L]
 *   idx 3  null   2's right is empty         [1L 2R]
 *   idx 4  "3"    new node 3 in 1's right    [1R]
 *   idx 5  "4"    new node 4 in 3's left     [1R 3L]
 *   idx 6  null   4's left empty             [1R 3L 4L]
 *   idx 7  null   4's right empty            [1R 3L 4R]
 *   idx 8  "5"    new node 5 in 3's right    [1R 3R]
 *   idx 9  null   5's left empty             [1R 3R 5L]
 *   idx 10 null   5's right empty            [1R 3R 5R]
 *   final idx 11: the empty token 11 is never read.
 * Go evaluates Left: dfs() before Right: dfs() (left-to-right call order), same as Python.
 */

const NILS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
const NULLS: Record<string, string> = Object.fromEntries(NILS.map((id) => [id, 'null']));
const DIM_NILS = Object.fromEntries(NILS.map((id) => [id, 'dim' as const]));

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

const PRE = ['1', '2', 'n1', 'n2', '3', '4', 'n3', 'n4', '5', 'n5', 'n6'];

/** Serialize frame after writing the first k spots (preorder); `now` = the spots just written. */
function wrote(k: number, now: string[], hint: string, text: string): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = { ...DIM_NILS };
  const tags: NonNullable<GraphFrame['tags']> = {};
  PRE.slice(0, k).forEach((id, i) => {
    nodes[id] = now.includes(id) ? 'current' : 'done';
    tags[id] = `#${i + 1}`;
  });
  return {
    hint,
    labels: NULLS,
    nodes,
    tags,
    board: [{ label: 'tokens', value: String(k), tone: 'green' }],
    say: { text, tone: 'green' },
  };
}

const TOKENS = ['1', '2', 'null', 'null', '3', '4', 'null', 'null', '5', 'null', 'null', ''];

/** Deserialize frame reading token idx. */
function read(idx: number, hint: string, open: string[], fills: string): ArrayFrame {
  return {
    hint,
    pointers: [{ at: idx, label: 'idx', tone: 'blue' }],
    marks: [
      ...(idx > 0
        ? [{ from: 0, to: idx - 1, tone: 'green' as const, style: 'done' as const }]
        : []),
      { from: idx, tone: TOKENS[idx] === 'null' ? 'red' : 'orange', style: 'ring' },
    ],
    strip: { label: 'stack', items: open },
    board: [
      { label: 'token', value: TOKENS[idx] ?? '', tone: TOKENS[idx] === 'null' ? 'red' : 'orange' },
      { label: 'fills', value: fills },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-serialize-and-deserialize-binary-tree',
  title: 'How the tree Codec works',
  kicker: 'A machine that flattens a tree into text, and grows it back from the text',
  steps: [
    {
      id: 'story',
      label: 'The Codec machine',
      title: 'Flatten a tree, grow it back',
      tone: 'teal',
      body: [
        'A tree of numbered balls has to travel through a mail slot, and only a strip of paper fits. The **Codec** machine writes the tree onto the strip.',
        'At the other end the same machine reads the strip and grows the tree back, exactly the same shape and numbers.',
      ],
      note: 'Any format works, as long as the machine can read its own writing. This one writes “me, then my left, then my right”.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, -, 4, 5]',
        props: [
          { icon: 'tree', label: 'The tree', sub: '5 balls', tone: 'teal', badge: '5' },
          { icon: 'scroll', label: 'Paper strip', sub: 'one line of text', tone: 'orange' },
          { icon: 'tree', label: 'Same tree', sub: 'grown back', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'serialize', tone: 'faint' },
          { from: 1, to: 2, label: 'deserialize', tone: 'faint' },
        ],
        footer: 'deserialize(serialize(root)) must equal root.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The machine has two buttons',
      tone: 'blue',
      body: [
        '[[green|serialize(root)]] takes a tree and gives back a string.',
        '[[orange|deserialize(data)]] takes such a string and gives back a tree. Press one, then the other, and you are back where you began.',
      ],
      note: 'The machine keeps nothing between presses: Constructor() just makes an empty Codec.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'serialize',
            lines: ['tree in', 'string out', 'me, left, right'],
            tone: 'green',
            icon: 'scroll',
          },
          {
            title: 'deserialize',
            lines: ['string in', 'tree out', 'reads in the same order'],
            tone: 'orange',
            icon: 'tree',
          },
        ],
        footer: 'Both buttons follow the very same walk.',
      },
    },
    {
      id: 'why-null',
      label: 'Why write null?',
      title: 'Write the empty spots too',
      tone: 'pink',
      body: [
        'Write only the numbers in the order “me, left, right”: 1,2,3,4,5. Is 3 the right child of 1, or the left child of 2? The strip cannot tell.',
        'So write [[red|null]] for every **empty spot**. Then the reader always knows when a branch has ended.',
      ],
      note: 'A tree with 5 balls has 6 empty spots. The strip gets 5 + 6 = 11 tokens.',
      scene: {
        kind: 'cards',
        headline: 'Where does 3 hang?',
        cards: [
          {
            title: 'Numbers only',
            lines: ['1,2,3,4,5', '3 under 1? under 2?', 'many trees, one strip'],
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'With null spots',
            lines: ['1,2,null,null,3,…', 'two nulls: 2 is done', 'so 3 is 1’s right'],
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'null = “nothing hangs here, this branch is over”.',
      },
    },
    {
      id: 'serialize',
      label: 'Write the strip',
      title: 'Serialize: me, then left, then right',
      tone: 'green',
      body: [
        'Start at the top. Write my number, then write my **whole** left side, then my whole right side. An empty spot writes [[red|null]].',
        'Tags show the order the tokens land on the strip. Every token ends with a comma.',
      ],
      note: 'This order is called preorder: me before my children.',
      scene: {
        ...tree,
        headline: 'Tags = order on the strip',
        frames: [
          {
            hint: 'The tree with its six empty spots drawn as null.',
            labels: NULLS,
            nodes: DIM_NILS,
            board: [{ label: 'tokens', value: '0', tone: 'green' }],
          },
          wrote(1, ['1'], 'Me first: write 1. Then go to my left side.', '1,'),
          wrote(2, ['2'], 'At 2: write 2, then 2’s left side.', '1,2,'),
          wrote(
            4,
            ['n1', 'n2'],
            '2’s left is empty: null. 2’s right is empty: null. 2 is done.',
            '1,2,null,null,',
          ),
          wrote(5, ['3'], 'Back to 1’s right side: write 3.', '1,2,null,null,3,'),
          wrote(6, ['4'], '3’s left side: write 4.', '1,2,null,null,3,4,'),
          wrote(
            8,
            ['n3', 'n4'],
            '4 has two empty spots: null, null.',
            '1,2,null,null,3,4,null,null,',
          ),
          wrote(9, ['5'], '3’s right side: write 5.', '1,2,null,null,3,4,null,null,5,'),
          wrote(
            11,
            ['n5', 'n6'],
            '5’s two empty spots: null, null. All 11 tokens written.',
            '1,2,null,null,3,4,null,null,5,null,null,',
          ),
        ],
      },
    },
    {
      id: 'deserialize',
      label: 'Grow it back',
      title: 'Deserialize: one finger, same walk',
      tone: 'orange',
      body: [
        'Cut the strip at the commas. One shared finger, [[blue|idx]], moves along the tokens. Each token fills the next empty spot in the same “me, left, right” order.',
        'A number makes a new ball, which then fills its own left spot, then its right. A [[red|null]] closes a spot. The stack is the chain of spots being filled.',
      ],
      note: 'The strip ends with a comma, so the cut gives a 12th, empty token. The walk ends before it ever gets there.',
      scene: {
        kind: 'array',
        headline: 'The strip, cut at the commas',
        rows: [{ label: 'tokens', values: TOKENS }],
        frames: [
          {
            hint: '12 tokens. The last one is empty, from the comma at the very end.',
            pointers: [{ at: 0, label: 'idx', tone: 'blue' }],
            marks: [{ from: 11, tone: 'faint', style: 'ring' }],
            strip: { label: 'stack', items: [] },
          },
          read(0, 'Read 1: a new ball 1, the top. Now fill 1’s left spot.', ['top'], 'the top'),
          read(
            1,
            'Read 2: new ball 2 in 1’s left spot. Now fill 2’s left spot.',
            ['top', '1L'],
            '1’s left',
          ),
          read(
            2,
            'null: 2’s left spot stays empty. Next, 2’s right spot.',
            ['top', '1L', '2L'],
            '2’s left',
          ),
          read(
            3,
            'null: 2’s right is empty too. Ball 2 is finished.',
            ['top', '1L', '2R'],
            '2’s right',
          ),
          read(4, 'Back to 1’s right spot. Read 3: a new ball 3.', ['top', '1R'], '1’s right'),
          read(5, 'Read 4: a new ball 4 in 3’s left spot.', ['top', '1R', '3L'], '3’s left'),
          read(6, 'null: 4’s left spot is empty.', ['top', '1R', '3L', '4L'], '4’s left'),
          read(
            7,
            'null: 4’s right spot is empty. Ball 4 is finished.',
            ['top', '1R', '3L', '4R'],
            '4’s right',
          ),
          read(8, 'Read 5: a new ball 5 in 3’s right spot.', ['top', '1R', '3R'], '3’s right'),
          read(9, 'null: 5’s left spot is empty.', ['top', '1R', '3R', '5L'], '5’s left'),
          {
            ...read(
              10,
              'null: 5’s right is empty. Every spot is filled; idx stops at 11.',
              ['top', '1R', '3R', '5R'],
              '5’s right',
            ),
            say: { text: 'the empty 12th token is never read', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Press both buttons',
      title: 'Round trip: the same tree',
      tone: 'pink',
      body: [
        'Press serialize: the strip reads **1,2,null,null,3,4,null,null,5,null,null,**.',
        'Press deserialize on that strip: out comes [[green|1 with children 2 and 3, and 4, 5 under 3]], the very tree we started with.',
      ],
      note: 'Both buttons visit each ball and each empty spot exactly once.',
      scene: {
        ...tree,
        headline: 'Two presses, one tree',
        frames: [
          {
            hint: 'serialize: the tree, empty spots and all, becomes 11 tokens on one strip.',
            labels: NULLS,
            nodes: { ...DIM_NILS, '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            board: [
              { label: 'call', value: 'serialize(root)' },
              { label: 'gives', value: '"1,2,null,null,…"', tone: 'green' },
            ],
            say: { text: '1,2,null,null,3,4,null,null,5,null,null,', tone: 'green' },
          },
          {
            hint: 'deserialize: the strip grows back into the same five balls.',
            hide: NILS,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { '1': 'green', '2': 'green', '3': 'green', '4': 'green', '5': 'green' },
            board: [
              { label: 'call', value: 'deserialize(data)' },
              { label: 'gives', value: '[1,2,3,-,-,4,5]', tone: 'orange' },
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
        'Both buttons are the same recursive walk. serialize writes “me, left, right” into a strings.Builder; deserialize reads the tokens back in that order with one shared idx.',
      ],
      note: 'The composite literal calls dfs() for Left before Right, so the left spot is filled first.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\ntype TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\ntype Codec struct{}\n\nfunc Constructor() Codec { return Codec{} }\n\nfunc (c *Codec) serialize(root *TreeNode) string {\n\tvar sb strings.Builder\n\tvar dfs func(node *TreeNode)\n\tdfs = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\tsb.WriteString("null,")\n\t\t\treturn\n\t\t}\n\t\tsb.WriteString(strconv.Itoa(node.Val) + ",")\n\t\tdfs(node.Left)\n\t\tdfs(node.Right)\n\t}\n\tdfs(root)\n\treturn sb.String()\n}\n\nfunc (c *Codec) deserialize(data string) *TreeNode {\n\ttokens := strings.Split(data, ",")\n\tidx := 0\n\tvar dfs func() *TreeNode\n\tdfs = func() *TreeNode {\n\t\tif idx >= len(tokens) || tokens[idx] == "" || tokens[idx] == "null" {\n\t\t\tidx++\n\t\t\treturn nil\n\t\t}\n\t\tval, _ := strconv.Atoi(tokens[idx])\n\t\tidx++\n\t\treturn &TreeNode{Val: val, Left: dfs(), Right: dfs()}\n\t}\n\treturn dfs()\n}\n',
        notes: [
          {
            match: 'func Constructor() Codec { return Codec{} }',
            note: 'an empty machine: no memory needed',
            tone: 'teal',
            role: 'setup',
            why: 'Everything the machine needs travels on the strip, so it keeps nothing between presses.',
          },
          {
            match: 'var sb strings.Builder',
            note: 'the paper strip',
            tone: 'green',
            role: 'setup',
            why: 'A Builder grows the strip piece by piece without copying it every time.',
          },
          {
            match: 'var dfs func(node *TreeNode)',
            note: 'name the writer first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the writer can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) {',
            note: 'write this ball and below',
            tone: 'green',
            role: 'recurse',
            why: 'Each call writes one spot, then its whole left side, then its whole right side.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot?',
            tone: 'red',
            role: 'guard',
            why: "Empty spots must be written too, or the reader can't tell where a branch ends.",
          },
          {
            match: 'sb.WriteString("null,")',
            note: 'empty spot → write null,',
            tone: 'red',
            role: 'push',
            why: '2 has no kids, so null, null follows it on the strip.',
          },
          {
            match: 'return',
            note: 'nothing below an empty spot',
            tone: 'red',
            role: 'guard',
            why: 'A null has no children to write.',
          },
          {
            match: 'sb.WriteString(strconv.Itoa(node.Val) + ",")',
            note: 'me first: write my number',
            tone: 'green',
            role: 'push',
            why: 'Writing the ball before its kids gives the reader the parent first.',
          },
          {
            match: 'dfs(node.Left)',
            note: 'then my whole left side',
            tone: 'green',
            role: 'recurse',
            why: 'The whole left side goes before the right, so the reader fills spots in the same order.',
          },
          {
            match: 'dfs(node.Right)',
            note: 'then my whole right side',
            tone: 'green',
            role: 'recurse',
            why: "After 2's side ends with null, null, the strip moves on to 3.",
          },
          {
            match: 'dfs(root)',
            note: 'write from the top',
            tone: 'green',
            role: 'recurse',
            why: 'One walk writes all 11 tokens.',
          },
          {
            match: 'return sb.String()',
            note: '1,2,null,null,3,4,…',
            tone: 'green',
            role: 'result',
            why: 'The finished strip, every token ending in a comma.',
          },
          {
            match: 'tokens := strings.Split(data, ",")',
            note: '12 tokens; the last one is empty',
            tone: 'orange',
            role: 'setup',
            why: 'Cutting at commas gives one token per spot; the trailing comma adds an empty last one.',
          },
          {
            match: 'idx := 0',
            note: 'one shared finger on the tokens',
            tone: 'blue',
            role: 'setup',
            why: 'All calls share one finger, so each token is read exactly once, in order.',
          },
          {
            match: 'var dfs func() *TreeNode',
            note: 'name the reader first',
            tone: 'orange',
            role: 'setup',
            why: 'Go needs the name declared before the reader can call itself.',
          },
          {
            match: 'dfs = func() *TreeNode {',
            note: 'fill the next empty spot',
            tone: 'orange',
            role: 'recurse',
            why: 'The reader walks me-left-right, the same order the writer used.',
          },
          {
            match: 'if idx >= len(tokens) || tokens[idx] == "" || tokens[idx] == "null" {',
            note: 'null (or nothing) closes a spot',
            tone: 'red',
            role: 'guard',
            why: 'A null token means this spot is empty; running out of tokens is treated the same.',
          },
          {
            match: 'idx++',
            note: 'step past the null',
            tone: 'blue',
            role: 'move',
            why: 'Even an empty spot used up a token.',
          },
          {
            match: 'return nil',
            note: 'this spot stays empty',
            tone: 'red',
            role: 'result',
            why: "2's two nulls make its left and right empty.",
          },
          {
            match: 'val, _ := strconv.Atoi(tokens[idx])',
            note: 'read the number',
            tone: 'orange',
            role: 'lookup',
            why: 'The token is text, so turn "1" back into 1.',
          },
          {
            match: 'idx++',
            note: 'finger to the next token',
            tone: 'blue',
            role: 'move',
            why: "The next token belongs to this ball's left spot.",
          },
          {
            match: 'return &TreeNode{Val: val, Left: dfs(), Right: dfs()}',
            note: 'new ball, then fill left, then right',
            tone: 'orange',
            role: 'recurse',
            why: 'Go runs Left: dfs() before Right: dfs(), so the left spot reads its tokens first.',
          },
          {
            match: 'return dfs()',
            note: 'grow the tree from token 0',
            tone: 'orange',
            role: 'result',
            why: 'The first token is the top ball; the empty last token is never read.',
          },
        ],
        cost: {
          time: 'each ball and empty spot handled once → O(n)',
          space: 'the strip O(n) + the recursion O(h)',
        },
      },
    },
  ],
};

export default spec;
