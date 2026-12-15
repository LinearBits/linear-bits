import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, null, 4, 5].
 * serialize → "1,2,3,null,null,4,5,null,null,null,null," and deserialize gives the same tree back.
 * Instrumented level-order variant.
 * serialize (take the queue's front → write; waiting after):
 *   1 → [2 3]   2 → [3 null null]   3 → [null null 4 5]   null → [null 4 5]   null → [4 5]
 *   4 → [5 null null]   5 → [null null null null]   then four null takes empty the queue.
 *   strings.Join(values, ",") + "," → 11 tokens and a trailing comma.
 * deserialize: Split gives 12 tokens, the last one "". Token 0 → root 1, queue [1], index 1.
 *   1 takes "2","3"        index 3   waiting [2 3]
 *   2 takes null,null      index 5   waiting [3]
 *   3 takes "4","5"        index 7   waiting [4 5]
 *   4 takes null,null      index 9   waiting [5]
 *   5 takes null,null      index 11  waiting []  → head = len(queue): loop stops; token 11 "" unread.
 * Graph: n1..n6 are the empty spots (2L, 2R, 4L, 4R, 5L, 5R), drawn with a null label.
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

const ALL = ['1', '2', '3', 'n1', 'n2', '4', '5', 'n3', 'n4', 'n5', 'n6'];
const N = 'null';
const _ = '';

function written(tokens: string[]): string[][] {
  return [[...tokens, ...Array<string>(11 - tokens.length).fill(_)]];
}

/** serialize: the front of the queue was taken and written. */
function take(hint: string, tokens: string[], waiting: string[], took: string): ArrayFrame {
  const last = tokens.length - 1;
  return {
    hint,
    values: written(tokens),
    marks: [
      ...(last > 0
        ? [{ from: 0, to: last - 1, tone: 'green' as const, style: 'done' as const }]
        : []),
      { from: last, tone: took === N ? 'red' : 'orange', style: 'ring' },
    ],
    pointers: [{ at: tokens.length, label: 'next', tone: 'blue' }],
    strip: { label: 'queue', items: waiting },
    board: [
      { label: 'call', value: 'serialize(root)' },
      { label: 'took', value: took, tone: took === N ? 'red' : 'orange' },
    ],
  };
}

/** deserialize: `built` spots are on the page, `parent` just took its two tokens. */
function build(
  hint: string,
  built: string[],
  parent: string | null,
  waiting: string[],
  takes: string | null,
  index: string,
  extra: Pick<GraphFrame, 'edges' | 'say'> = {},
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const labels: NonNullable<GraphFrame['labels']> = {};
  for (const id of built) {
    nodes[id] = id.startsWith('n') ? 'dim' : 'done';
    if (id.startsWith('n')) labels[id] = N;
  }
  if (parent) nodes[parent] = 'current';
  return {
    hint,
    nodes,
    labels,
    hide: ALL.filter((id) => !built.includes(id)),
    strip: { label: 'queue', items: waiting },
    board: [
      { label: 'call', value: 'deserialize(data)' },
      ...(takes ? [{ label: 'takes', value: takes, tone: 'orange' as const }] : []),
      { label: 'index', value: index, tone: 'blue' },
    ],
    ...extra,
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-serialize-and-deserialize-binary-tree',
  solution: {
    approachId: 'level-order-codec',
    label: 'Level-order codec',
    file: 'variants/level-order-codec.go',
  },
  title: 'The tree Codec, floor by floor',
  kicker: 'A machine that writes a tree one floor at a time, and grows it back the same way',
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
      note: 'Any format works, as long as the machine can read its own writing. This one writes the tree floor by floor, left to right.',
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
        footer: 'This time the strip is written one floor at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Branch by branch, or floor by floor?',
      tone: 'pink',
      body: [
        'The main way writes “me, then my whole left side, then my right side” with a recursive walk, and reads it back the same way with one finger.',
        'This way writes the tree [[green|floor by floor]], left to right, using a waiting line: a [[purple|queue]]. The reader grows it floor by floor too: each parent takes the **next two** tokens.',
      ],
      note: 'Both write every ball and every empty spot once. The strips differ, but each machine reads its own strip back perfectly.',
      scene: {
        kind: 'cards',
        headline: 'Two orders for the same strip',
        cards: [
          {
            title: 'Preorder DFS',
            lines: ['me, left side, right side', 'a recursive walk', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Level order',
            lines: ['floor by floor, left first', 'a queue, no recursion', 'parent takes next two'],
            value: 'O(n)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the floor-by-floor machine.',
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
            lines: ['tree in', 'string out', 'floor by floor'],
            tone: 'green',
            icon: 'scroll',
          },
          {
            title: 'deserialize',
            lines: ['string in', 'tree out', 'each parent takes two'],
            tone: 'orange',
            icon: 'tree',
          },
        ],
        footer: 'Both buttons use a queue and the same floor order.',
      },
    },
    {
      id: 'floors',
      label: 'Floor by floor',
      title: 'Read the floors, empty spots too',
      tone: 'purple',
      body: [
        'Write only the numbers, floor by floor: 1,2,3,4,5. Is 4 under 2, or under 3? The strip cannot tell.',
        'So write [[red|null]] for every **empty spot**. Then every ball owns exactly two tokens on the next floor, and nothing is a guess.',
      ],
      note: 'A tree with 5 balls has 6 empty spots. The strip gets 5 + 6 = 11 tokens.',
      scene: {
        ...tree,
        headline: 'Tags = position on the strip',
        frames: [
          {
            hint: 'The tree with just its numbers. Where are the gaps?',
            hide: NILS,
          },
          {
            hint: 'Add a null for every empty spot. 2 gets two, and so do 4 and 5.',
            labels: NULLS,
            nodes: DIM_NILS,
          },
          {
            hint: 'Floor by floor, left to right: 11 tokens in all.',
            labels: NULLS,
            nodes: DIM_NILS,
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
            say: { text: '1, 2, 3, null, null, 4, 5, null, null, null, null', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'serialize',
      label: 'Press serialize',
      title: 'Serialize: take, write, queue kids',
      tone: 'green',
      body: [
        'Take the front of the [[purple|queue]]. A ball? Write its number and add **both** children to the back, even empty ones. A null? Write null and add nothing.',
        'The boxes are the tokens written so far. The commas come at the end, plus one more after the last token.',
      ],
      note: 'An empty spot has no children, so a null never sends anything to the queue.',
      scene: {
        kind: 'array',
        headline: 'Tokens on the strip',
        rows: [{ label: 'strip', values: [_, _, _, _, _, _, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Press serialize. The queue starts with the top ball, 1. Nothing written yet.',
            pointers: [{ at: 0, label: 'next', tone: 'blue' }],
            strip: { label: 'queue', items: ['1'] },
            board: [{ label: 'call', value: 'serialize(root)' }],
          },
          take('Take 1, write 1. Its children 2 and 3 join the queue.', ['1'], ['2', '3'], '1'),
          take(
            'Take 2, write 2. Its two empty spots join as null, null.',
            ['1', '2'],
            ['3', N, N],
            '2',
          ),
          take(
            'Take 3, write 3. Its children 4 and 5 join behind the nulls.',
            ['1', '2', '3'],
            [N, N, '4', '5'],
            '3',
          ),
          take('Take a null, write null. Nothing joins.', ['1', '2', '3', N], [N, '4', '5'], N),
          take('Take the other null, write null.', ['1', '2', '3', N, N], ['4', '5'], N),
          take(
            'Take 4, write 4. Its two empty spots join: null, null.',
            ['1', '2', '3', N, N, '4'],
            ['5', N, N],
            '4',
          ),
          take(
            'Take 5, write 5. Two more nulls join.',
            ['1', '2', '3', N, N, '4', '5'],
            [N, N, N, N],
            '5',
          ),
          {
            hint: 'Four nulls in a row: write them. The queue is empty. Join with commas.',
            values: written(['1', '2', '3', N, N, '4', '5', N, N, N, N]),
            marks: [
              { from: 0, to: 6, tone: 'green', style: 'done' },
              { from: 7, to: 10, tone: 'red', style: 'bracket' },
            ],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'call', value: 'serialize(root)' },
              { label: 'tokens', value: '11', tone: 'green' },
            ],
            say: { text: '"1,2,3,null,null,4,5,null,null,null,null,"', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'deserialize',
      label: 'Press deserialize',
      title: 'Deserialize: each parent takes two',
      tone: 'orange',
      body: [
        'Cut the strip at the commas. Token 0 is the top ball. Then each parent from the front of the [[purple|queue]] takes the **next two tokens**: left child, then right child.',
        'A number becomes a new ball and joins the queue; a [[red|null]] is an empty spot. [[blue|index]] points at the next unread token.',
      ],
      note: 'The strip ends with a comma, so the cut gives a 12th, empty token. The queue runs dry before index reaches it.',
      scene: {
        ...tree,
        headline: 'Strip: 1,2,3,null,null,4,5,null,…',
        frames: [
          build(
            'Cut: 12 tokens, the last one empty. Token 0 is 1, the top ball. It waits in the queue.',
            ['1'],
            null,
            ['1'],
            null,
            '1',
          ),
          build(
            'Parent 1 takes tokens 1 and 2: balls 2 and 3. Both join the queue.',
            ['1', '2', '3'],
            '1',
            ['2', '3'],
            '2, 3',
            '3',
            {
              edges: [
                { from: '1', to: '2', tone: 'orange', style: 'bold' },
                { from: '1', to: '3', tone: 'orange', style: 'bold' },
              ],
            },
          ),
          build(
            'Parent 2 takes tokens 3 and 4: null, null. Two empty spots, nobody joins.',
            ['1', '2', '3', 'n1', 'n2'],
            '2',
            ['3'],
            'null, null',
            '5',
          ),
          build(
            'Parent 3 takes tokens 5 and 6: balls 4 and 5. They join the queue.',
            ['1', '2', '3', 'n1', 'n2', '4', '5'],
            '3',
            ['4', '5'],
            '4, 5',
            '7',
            {
              edges: [
                { from: '3', to: '4', tone: 'orange', style: 'bold' },
                { from: '3', to: '5', tone: 'orange', style: 'bold' },
              ],
            },
          ),
          build(
            'Parent 4 takes tokens 7 and 8: null, null.',
            ['1', '2', '3', 'n1', 'n2', '4', '5', 'n3', 'n4'],
            '4',
            ['5'],
            'null, null',
            '9',
          ),
          build(
            'Parent 5 takes tokens 9 and 10: null, null. The queue is empty: stop.',
            ALL,
            '5',
            [],
            'null, null',
            '11',
            { say: { text: 'the empty 12th token is never read', tone: 'faint' } },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'Press both buttons',
      title: 'Round trip: the same tree',
      tone: 'pink',
      body: [
        'Press serialize: the strip reads **1,2,3,null,null,4,5,null,null,null,null,**.',
        'Press deserialize on that strip: out comes [[green|1 with children 2 and 3, and 4, 5 under 3]], the very tree we started with.',
      ],
      note: 'The main way’s strip for this tree is 1,2,null,null,3,4,null,null,5,null,null, — same tokens, another order.',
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
              { label: 'gives', value: '"1,2,3,null,null,…"', tone: 'green' },
            ],
            say: { text: '1,2,3,null,null,4,5,null,null,null,null,', tone: 'green' },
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
        'Both buttons run a queue with a head index instead of recursion. serialize writes each token it takes; deserialize hands each parent the next two tokens and queues every new ball.',
      ],
      note: 'head moves along the queue instead of cutting its front off, so taking from the front is cheap.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\ntype TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\ntype Codec struct{}\n\nfunc Constructor() Codec {\n\treturn Codec{}\n}\n\nfunc (c *Codec) serialize(root *TreeNode) string {\n\tif root == nil {\n\t\treturn "null,"\n\t}\n\tvalues := make([]string, 0)\n\tqueue := []*TreeNode{root}\n\thead := 0\n\tfor head < len(queue) {\n\t\tnode := queue[head]\n\t\thead++\n\t\tif node == nil {\n\t\t\tvalues = append(values, "null")\n\t\t\tcontinue\n\t\t}\n\t\tvalues = append(values, strconv.Itoa(node.Val))\n\t\tqueue = append(queue, node.Left, node.Right)\n\t}\n\treturn strings.Join(values, ",") + ","\n}\n\nfunc (c *Codec) deserialize(data string) *TreeNode {\n\ttokens := strings.Split(data, ",")\n\tif len(tokens) == 0 || tokens[0] == "" || tokens[0] == "null" {\n\t\treturn nil\n\t}\n\tvalue, _ := strconv.Atoi(tokens[0])\n\troot := &TreeNode{Val: value}\n\tqueue := []*TreeNode{root}\n\thead := 0\n\tindex := 1\n\tfor head < len(queue) && index < len(tokens) {\n\t\tparent := queue[head]\n\t\thead++\n\t\tif index < len(tokens) && tokens[index] != "" && tokens[index] != "null" {\n\t\t\tleftValue, _ := strconv.Atoi(tokens[index])\n\t\t\tparent.Left = &TreeNode{Val: leftValue}\n\t\t\tqueue = append(queue, parent.Left)\n\t\t}\n\t\tindex++\n\t\tif index < len(tokens) && tokens[index] != "" && tokens[index] != "null" {\n\t\t\trightValue, _ := strconv.Atoi(tokens[index])\n\t\t\tparent.Right = &TreeNode{Val: rightValue}\n\t\t\tqueue = append(queue, parent.Right)\n\t\t}\n\t\tindex++\n\t}\n\treturn root\n}\n',
        notes: [
          {
            match: 'func Constructor() Codec {',
            note: 'an empty machine: no memory needed',
            tone: 'teal',
            role: 'setup',
            why: 'Everything the reader needs is on the strip, so the machine keeps nothing between presses.',
          },
          {
            match: 'return Codec{}',
            note: 'a blank Codec',
            tone: 'teal',
            role: 'result',
            why: 'Both buttons work on their inputs alone.',
          },
          {
            match: 'if root == nil {',
            note: 'no tree to write?',
            tone: 'red',
            role: 'guard',
            why: 'An empty tree still needs a strip the reader can recognise.',
          },
          {
            match: 'return "null,"',
            note: 'empty tree → just "null,"',
            tone: 'red',
            role: 'result',
            why: 'deserialize sees token 0 is null and returns no tree.',
          },
          {
            match: 'values := make([]string, 0)',
            note: 'the tokens written so far',
            tone: 'green',
            role: 'setup',
            why: 'Tokens are collected first and joined with commas at the end.',
          },
          {
            match: 'queue := []*TreeNode{root}',
            note: 'the queue starts with the top ball',
            tone: 'purple',
            role: 'setup',
            why: 'A queue writes the tree floor by floor, instead of the main way’s branch-by-branch recursion.',
          },
          {
            match: 'head := 0',
            note: 'finger on the front',
            tone: 'purple',
            role: 'setup',
            why: 'Moving head is cheaper than cutting the front off the slice.',
          },
          {
            match: 'for head < len(queue) {',
            note: 'until every spot is written',
            tone: 'purple',
            role: 'loop',
            why: 'Balls and empty spots both pass through the queue, so all 11 tokens get written.',
          },
          {
            match: 'node := queue[head]',
            note: 'take the front',
            tone: 'purple',
            role: 'lookup',
            why: 'First in, first out keeps each floor left to right.',
          },
          {
            match: 'head++',
            note: 'move the finger on',
            tone: 'purple',
            role: 'move',
            why: 'The slice is never shifted.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot?',
            tone: 'red',
            role: 'branch',
            why: 'Empty spots must be written, or the reader could not tell whose child 4 is.',
          },
          {
            match: 'values = append(values, "null")',
            note: 'an empty spot → write null',
            tone: 'red',
            role: 'push',
            why: 'Each null fills one of a ball’s two child slots on the strip.',
          },
          {
            match: 'continue',
            note: 'no children to queue',
            tone: 'red',
            role: 'guard',
            why: 'An empty spot has nothing below it.',
          },
          {
            match: 'values = append(values, strconv.Itoa(node.Val))',
            note: 'a ball → write its number',
            tone: 'green',
            role: 'push',
            why: 'Numbers come out floor by floor: 1, 2, 3, then 4, 5.',
          },
          {
            match: 'queue = append(queue, node.Left, node.Right)',
            note: 'both children join, even empty ones',
            tone: 'purple',
            role: 'push',
            why: 'Queuing nils too means every ball owns exactly two tokens on the next floor.',
          },
          {
            match: 'return strings.Join(values, ",") + ","',
            note: 'commas, plus one at the very end',
            tone: 'green',
            role: 'result',
            why: '"1,2,3,null,null,4,5,null,null,null,null," — the extra comma gives the reader one empty token.',
          },
          {
            match: 'tokens := strings.Split(data, ",")',
            note: '12 tokens; the last one is empty',
            tone: 'orange',
            role: 'setup',
            why: 'Cutting at commas turns the strip back into tokens, read in the same floor order.',
          },
          {
            match: 'if len(tokens) == 0 || tokens[0] == "" || tokens[0] == "null" {',
            note: 'nothing on the strip?',
            tone: 'red',
            role: 'guard',
            why: 'A strip that starts with null or nothing is an empty tree.',
          },
          {
            match: 'return nil',
            note: 'no tree',
            tone: 'red',
            role: 'result',
            why: 'Round trip of an empty tree.',
          },
          {
            match: 'value, _ := strconv.Atoi(tokens[0])',
            note: 'token 0: the top ball’s number',
            tone: 'orange',
            role: 'lookup',
            why: 'The first token written was the root.',
          },
          {
            match: 'root := &TreeNode{Val: value}',
            note: 'grow the top ball',
            tone: 'green',
            role: 'setup',
            why: 'Every other ball will hang below this one.',
          },
          {
            match: 'queue := []*TreeNode{root}',
            note: 'parents waiting for children',
            tone: 'purple',
            role: 'setup',
            why: 'Parents are served in the same floor order they were written.',
          },
          {
            match: 'head := 0',
            note: 'finger on the next parent',
            tone: 'purple',
            role: 'setup',
            why: 'Taking from the front is just head++.',
          },
          {
            match: 'index := 1',
            note: 'next unread token',
            tone: 'blue',
            role: 'setup',
            why: 'Token 0 is used; children start at token 1.',
          },
          {
            match: 'for head < len(queue) && index < len(tokens) {',
            note: 'until the queue runs dry',
            tone: 'purple',
            role: 'loop',
            why: 'After ball 5 takes its two nulls the queue is empty, so the 12th, empty token is never read.',
          },
          {
            match: 'parent := queue[head]',
            note: 'next parent from the front',
            tone: 'purple',
            role: 'lookup',
            why: 'Each parent owns the next two tokens, in floor order.',
          },
          {
            match: 'head++',
            note: 'move to the next parent',
            tone: 'purple',
            role: 'move',
            why: 'This parent is done after its two tokens.',
          },
          {
            match: 'if index < len(tokens) && tokens[index] != "" && tokens[index] != "null" {',
            note: 'a real left child?',
            tone: 'blue',
            role: 'compare',
            why: 'null or the empty last token leaves the left spot empty.',
          },
          {
            match: 'leftValue, _ := strconv.Atoi(tokens[index])',
            note: 'read its number',
            tone: 'blue',
            role: 'lookup',
            why: 'Ball 1 reads "2" here.',
          },
          {
            match: 'parent.Left = &TreeNode{Val: leftValue}',
            note: 'token index: the left child',
            tone: 'blue',
            role: 'store',
            why: 'The first of the two tokens always belongs on the left.',
          },
          {
            match: 'queue = append(queue, parent.Left)',
            note: 'it waits for its own children',
            tone: 'purple',
            role: 'push',
            why: 'Its children sit on the next floor of the strip.',
          },
          {
            match: 'index++',
            note: 'left token used',
            tone: 'blue',
            role: 'move',
            why: 'Moved on even for null: an empty spot still used a token.',
          },
          {
            match: 'if index < len(tokens) && tokens[index] != "" && tokens[index] != "null" {',
            note: 'a real right child?',
            tone: 'blue',
            role: 'compare',
            why: 'The second token is the right spot.',
          },
          {
            match: 'rightValue, _ := strconv.Atoi(tokens[index])',
            note: 'read its number',
            tone: 'blue',
            role: 'lookup',
            why: 'Ball 3 reads "5" here.',
          },
          {
            match: 'parent.Right = &TreeNode{Val: rightValue}',
            note: 'the next token: the right child',
            tone: 'blue',
            role: 'store',
            why: 'Right after the left token, so no guessing whose child it is.',
          },
          {
            match: 'queue = append(queue, parent.Right)',
            note: 'it joins the queue too',
            tone: 'purple',
            role: 'push',
            why: 'Only real balls queue; nulls have no children to take.',
          },
          {
            match: 'index++',
            note: 'right token used',
            tone: 'blue',
            role: 'move',
            why: 'Each parent uses exactly two tokens.',
          },
          {
            match: 'return root',
            note: 'the same tree, grown back',
            tone: 'green',
            role: 'result',
            why: '1 with 2 and 3, and 4, 5 under 3.',
          },
        ],
        cost: {
          time: 'each ball and empty spot handled once → O(n)',
          space: 'the strip and the queue → O(n)',
        },
      },
    },
  ],
};

export default spec;
