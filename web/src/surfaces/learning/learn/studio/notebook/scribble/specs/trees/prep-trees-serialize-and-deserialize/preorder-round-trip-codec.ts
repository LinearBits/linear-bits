import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, null, 4, 5] → "1,2,#,#,3,4,#,#,5,#,#" and the same tree back.
 * Instrumented preorder variant. encode (spot written → tokens so far; call chain = spots open):
 *   top 1    1L 2    2L #    2R #    1R 3    3L 4    4L #    4R #    3R 5    5L #    5R #
 *   tokens [1 2 # # 3 4 # # 5 # #], joined "1,2,#,#,3,4,#,#,5,#,#".
 * decode reads the same tokens slice with one shared index (Left: decode() runs before Right):
 *   idx 0 "1" top [top]          idx 1 "2" 1L [top 1L]        idx 2 "#" 2L [top 1L 2L]
 *   idx 3 "#" 2R [top 1L 2R]     idx 4 "3" 1R [top 1R]        idx 5 "4" 3L [top 1R 3L]
 *   idx 6 "#" 4L [top 1R 3L 4L]  idx 7 "#" 4R [top 1R 3L 4R]  idx 8 "5" 3R [top 1R 3R]
 *   idx 9 "#" 5L [top 1R 3R 5L]  idx 10 "#" 5R [top 1R 3R 5R] → index 11 = len, tree rebuilt.
 * The encode call chain is the same list of open spots at every token.
 * Graph: n1..n6 are the empty spots (2L, 2R, 4L, 4R, 5L, 5R), drawn with a # label.
 */

const NILS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
const HASH: Record<string, string> = Object.fromEntries(NILS.map((id) => [id, '#']));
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

/** Preorder: me, my whole left side, my whole right side. */
const PRE = ['1', '2', 'n1', 'n2', '3', '4', 'n3', 'n4', '5', 'n5', 'n6'];
const TOKENS = ['1', '2', '#', '#', '3', '4', '#', '#', '5', '#', '#'];
/** The open spots (the chain of calls) when token k is written or read. */
const CHAIN = [
  ['top'],
  ['top', '1L'],
  ['top', '1L', '2L'],
  ['top', '1L', '2R'],
  ['top', '1R'],
  ['top', '1R', '3L'],
  ['top', '1R', '3L', '4L'],
  ['top', '1R', '3L', '4R'],
  ['top', '1R', '3R'],
  ['top', '1R', '3R', '5L'],
  ['top', '1R', '3R', '5R'],
];
const SPOT = [
  'the top',
  '1’s left',
  '2’s left',
  '2’s right',
  '1’s right',
  '3’s left',
  '4’s left',
  '4’s right',
  '3’s right',
  '5’s left',
  '5’s right',
];

const _ = '';

/** Serialize frame after writing token k. */
function write(k: number, hint: string, extra: Pick<ArrayFrame, 'say'> = {}): ArrayFrame {
  const token = TOKENS[k] ?? '';
  return {
    hint,
    values: [[...TOKENS.slice(0, k + 1), ...Array<string>(10 - k).fill(_)]],
    marks: [
      ...(k > 0 ? [{ from: 0, to: k - 1, tone: 'green' as const, style: 'done' as const }] : []),
      { from: k, tone: token === '#' ? 'red' : 'orange', style: 'ring' },
    ],
    pointers: [{ at: k + 1, label: 'next', tone: 'blue' }],
    strip: { label: 'stack', items: CHAIN[k] ?? [] },
    board: [{ label: 'spot', value: SPOT[k] ?? '', tone: token === '#' ? 'red' : 'orange' }],
    ...extra,
  };
}

/** Deserialize frame after reading token idx: the first idx + 1 spots are on the page. */
function read(
  idx: number,
  hint: string,
  extra: Pick<GraphFrame, 'say' | 'edges'> = {},
): GraphFrame {
  const built = PRE.slice(0, idx + 1);
  const now = PRE[idx] ?? '';
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const labels: NonNullable<GraphFrame['labels']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of built) {
    nodes[id] = id.startsWith('n') ? 'dim' : 'done';
    if (id.startsWith('n')) labels[id] = '#';
  }
  nodes[now] = 'current';
  if (now.startsWith('n')) tones[now] = 'red';
  return {
    hint,
    nodes,
    labels,
    tones,
    hide: PRE.filter((id) => !built.includes(id)),
    strip: { label: 'stack', items: CHAIN[idx] ?? [] },
    board: [
      { label: 'idx', value: String(idx), tone: 'blue' },
      { label: 'token', value: TOKENS[idx] ?? '', tone: now.startsWith('n') ? 'red' : 'orange' },
      { label: 'fills', value: SPOT[idx] ?? '' },
    ],
    ...extra,
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-serialize-and-deserialize',
  solution: {
    approachId: 'preorder-round-trip-codec',
    label: 'Preorder round-trip codec',
    file: 'variants/preorder-round-trip-codec.go',
  },
  title: 'Serialize a tree in preorder',
  kicker: 'Write a ball, then its left side, then its right. Read it back the same way',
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
      note: 'This way writes each ball before its children, left side first, with commas between tokens. An empty tree is the empty string.',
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
        footer: 'This time: me first, then my whole left side, then my right.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Floor by floor, or branch by branch?',
      tone: 'pink',
      body: [
        'The main way writes the tree **floor by floor** with a waiting line (a queue), then rebuilds it by handing each parent the next two tokens.',
        'This way writes a ball, then its [[green|whole left side]], then its whole right side. The reader replays that exact walk, so it needs no queue: just [[blue|one finger]] on the next token.',
      ],
      note: 'Both write every ball and every empty spot once. The texts differ, but each one rebuilds the same tree.',
      scene: {
        kind: 'cards',
        headline: 'Two orders for the same tokens',
        cards: [
          {
            title: 'Floor by floor',
            lines: ['a queue, floor by floor', 'parent takes next two', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Me, left, right',
            lines: ['write me, then my left side', 'then my right side', 'read back in that order'],
            value: 'O(n)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow me, left, right: called preorder.',
      },
    },
    {
      id: 'gaps',
      label: 'Why write gaps?',
      title: 'Numbers alone lose the shape',
      tone: 'orange',
      body: [
        'Write just the numbers in the order me, left, right: 1,2,3,4,5. Is 3 the left child of 2, or the right child of 1? The text cannot say.',
        'So write a [[red|#]] for every **empty spot** too. Two #s right after 2 say “2 has nothing below it”, so 3 must hang on 1’s right.',
      ],
      note: 'A tree with 5 balls has 6 empty spots, so the text has 5 + 6 = 11 tokens.',
      scene: {
        kind: 'cards',
        headline: 'Where does 3 hang?',
        cards: [
          {
            title: 'Numbers only',
            lines: ['1,2,3,4,5', '3 under 2? under 1?', 'many trees, one text'],
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'With # for gaps',
            lines: ['1,2,#,#,3,4,#,#,5,#,#', 'two #s: 2 is finished', 'so 3 is 1’s right'],
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'A # is a placeholder: “nothing hangs here”.',
      },
    },
    {
      id: 'order',
      label: 'Me, left, right',
      title: 'The order: me, then left, then right',
      tone: 'blue',
      body: [
        'Draw the empty spots as [[red|#]] balls. Start at the top: write the ball, then finish its **entire** left side before you even look right.',
        'Tags show where each token lands in the text. 2 and its two #s come before 3, because they are all on 1’s left.',
      ],
      note: 'The writer and the reader both follow this one order. That is the whole trick.',
      scene: {
        ...tree,
        headline: 'Tags = position in the text',
        frames: [
          {
            hint: 'The tree with its six empty spots drawn as #.',
            labels: HASH,
            nodes: DIM_NILS,
          },
          {
            hint: 'Me, left, right, all the way down: 11 tokens in all.',
            labels: HASH,
            nodes: DIM_NILS,
            tags: {
              '1': '1st',
              '2': '2nd',
              n1: '3rd',
              n2: '4th',
              '3': '5th',
              '4': '6th',
              n3: '7th',
              n4: '8th',
              '5': '9th',
              n5: '10th',
              n6: '11th',
            },
            say: { text: '1, 2, #, #, 3, 4, #, #, 5, #, #', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'serialize',
      label: 'Write the text',
      title: 'Serialize: write me, then dive left',
      tone: 'green',
      body: [
        'encode writes the ball’s number, then calls itself on the left child, then on the right child. An empty spot writes [[red|#]] and goes back up.',
        'The [[purple|stack]] lists the calls still open, from the top ball down to the spot being written. The boxes are the tokens so far; the commas are added at the very end.',
      ],
      note: 'A spot like 1R means “1’s right child”. It only joins the stack once 1’s whole left side is done.',
      scene: {
        kind: 'array',
        headline: 'Tokens of the text',
        rows: [{ label: 'tokens', values: [_, _, _, _, _, _, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Start at the top ball. Nothing written yet.',
            pointers: [{ at: 0, label: 'next', tone: 'blue' }],
            strip: { label: 'stack', items: [] },
          },
          write(0, 'At the top: write 1. Then dive into 1’s left side.'),
          write(1, '1’s left is ball 2: write 2. Then 2’s left side.'),
          write(2, '2’s left spot is empty: write # and go back up to 2.'),
          write(3, '2’s right spot is empty too: #. Ball 2 is finished.'),
          write(4, 'Back to 1’s right side: ball 3. Write 3.'),
          write(5, '3’s left is ball 4: write 4.'),
          write(6, '4’s left spot is empty: #.'),
          write(7, '4’s right spot is empty: #. Ball 4 is finished.'),
          write(8, '3’s right is ball 5: write 5.'),
          write(9, '5’s left spot is empty: #.'),
          write(10, '5’s right spot is empty: #. Every spot is written.', {
            say: { text: 'join with commas: "1,2,#,#,3,4,#,#,5,#,#"', tone: 'green' },
          }),
        ],
      },
    },
    {
      id: 'deserialize',
      label: 'Rebuild the tree',
      title: 'Deserialize: replay the same walk',
      tone: 'orange',
      body: [
        'One finger, [[blue|idx]], points at the next token. Each token fills the next open spot, in the same me, left, right order.',
        'A number becomes a new ball, which then fills its own left spot, then its right. A [[red|#]] leaves its spot empty and hands control back up.',
      ],
      note: 'decode reads the tokens slice, not the joined text. In Go a ball is finished only once both its sides are back; we draw it when its number is read.',
      scene: {
        ...tree,
        headline: 'Tokens 1,2,#,#,3,4,#,#,5,#,#',
        frames: [
          read(0, 'idx 0 is 1: a new ball, the top. Now fill its left spot.'),
          read(1, 'idx 1 is 2: a new ball in 1’s left spot. Now fill 2’s left.', {
            edges: [{ from: '1', to: '2', tone: 'orange', style: 'bold' }],
          }),
          read(2, 'idx 2 is #: 2’s left spot stays empty. Next, 2’s right.'),
          read(3, 'idx 3 is #: 2’s right is empty too. Ball 2 is finished.'),
          read(4, 'Back to 1’s right spot. idx 4 is 3: a new ball.', {
            edges: [{ from: '1', to: '3', tone: 'orange', style: 'bold' }],
          }),
          read(5, 'idx 5 is 4: a new ball in 3’s left spot.', {
            edges: [{ from: '3', to: '4', tone: 'orange', style: 'bold' }],
          }),
          read(6, 'idx 6 is #: 4’s left spot is empty.'),
          read(7, 'idx 7 is #: 4’s right spot is empty. Ball 4 is finished.'),
          read(8, 'idx 8 is 5: a new ball in 3’s right spot.', {
            edges: [{ from: '3', to: '5', tone: 'orange', style: 'bold' }],
          }),
          read(9, 'idx 9 is #: 5’s left spot is empty.'),
          read(10, 'idx 10 is #: 5’s right is empty. idx moves to 11, the end.', {
            say: { text: 'every token used exactly once', tone: 'green' },
          }),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The text and the same tree back',
      tone: 'pink',
      body: [
        'The function gives back two things: the text **"1,2,#,#,3,4,#,#,5,#,#"** and the tree rebuilt from its tokens.',
        'The rebuilt tree is **[1, 2, 3, null, null, 4, 5]**: same numbers, same branches.',
      ],
      note: 'The main way’s text for this tree is 1,2,3,#,#,4,5,#,#,#,#: same tokens, another order.',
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
            say: { text: '"1,2,#,#,3,4,#,#,5,#,#"', tone: 'pink' },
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
        'encode is a recursive me, left, right walk that appends tokens. decode is the same walk reading them back with one shared index. strings.Join adds the commas.',
      ],
      note: 'Go runs Left: decode() before Right: decode(), so the left spot is filled first.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\ntype TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc serializeAndDeserialize(root *TreeNode) (string, *TreeNode) {\n\tif root == nil {\n\t\treturn "", nil\n\t}\n\ttokens := make([]string, 0)\n\tvar encode func(*TreeNode)\n\tencode = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\ttokens = append(tokens, "#")\n\t\t\treturn\n\t\t}\n\t\ttokens = append(tokens, strconv.Itoa(node.Val))\n\t\tencode(node.Left)\n\t\tencode(node.Right)\n\t}\n\tencode(root)\n\tindex := 0\n\tvar decode func() *TreeNode\n\tdecode = func() *TreeNode {\n\t\ttoken := tokens[index]\n\t\tindex++\n\t\tif token == "#" {\n\t\t\treturn nil\n\t\t}\n\t\tvalue, _ := strconv.Atoi(token)\n\t\treturn &TreeNode{Val: value, Left: decode(), Right: decode()}\n\t}\n\tdata := strings.Join(tokens, ",")\n\treturn data, decode()\n}',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'teal',
            role: 'guard',
            why: 'There is nothing to write or rebuild.',
          },
          {
            match: 'return "", nil',
            note: 'empty tree → empty text',
            tone: 'teal',
            role: 'result',
            why: 'The empty string stands for the empty tree.',
          },
          {
            match: 'tokens := make([]string, 0)',
            note: 'the tokens written so far',
            tone: 'green',
            role: 'setup',
            why: 'The reader uses this same slice, so the text never has to be split again.',
          },
          {
            match: 'var encode func(*TreeNode)',
            note: 'name the writer',
            tone: 'green',
            role: 'setup',
            why: 'Declaring encode first lets the closure call itself.',
          },
          {
            match: 'encode = func(node *TreeNode) {',
            note: 'encode: me, left, right',
            tone: 'green',
            role: 'recurse',
            why: 'Branch by branch, so the reader can replay the same walk with one finger and no queue.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot?',
            tone: 'red',
            role: 'guard',
            why: 'Empty spots must be written, or 3 could be 2’s child or 1’s.',
          },
          {
            match: 'tokens = append(tokens, "#")',
            note: 'an empty spot → write #',
            tone: 'red',
            role: 'push',
            why: 'Two #s after 2 say 2 has nothing below it.',
          },
          {
            match: 'return',
            note: 'back up',
            tone: 'red',
            role: 'guard',
            why: 'An empty spot has no sides to write.',
          },
          {
            match: 'tokens = append(tokens, strconv.Itoa(node.Val))',
            note: 'me first: write my number',
            tone: 'green',
            role: 'push',
            why: 'Writing a ball before its children lets the reader make it before filling its spots.',
          },
          {
            match: 'encode(node.Left)',
            note: 'then my whole left side',
            tone: 'green',
            role: 'recurse',
            why: '2 and its two #s come before 3, because they are on 1’s left.',
          },
          {
            match: 'encode(node.Right)',
            note: 'then my whole right side',
            tone: 'green',
            role: 'recurse',
            why: 'The right side only starts once the left is fully written.',
          },
          {
            match: 'encode(root)',
            note: 'write the whole tree',
            tone: 'green',
            role: 'recurse',
            why: '11 tokens: 5 balls and 6 empty spots.',
          },
          {
            match: 'index := 0',
            note: 'one finger on the tokens',
            tone: 'blue',
            role: 'setup',
            why: 'Shared by every decode call, so each token is read exactly once, in order.',
          },
          {
            match: 'var decode func() *TreeNode',
            note: 'name the reader',
            tone: 'orange',
            role: 'setup',
            why: 'Declaring decode first lets it call itself.',
          },
          {
            match: 'decode = func() *TreeNode {',
            note: 'decode: fill the next open spot',
            tone: 'orange',
            role: 'recurse',
            why: 'It replays encode’s walk, so tokens land in the spots they came from.',
          },
          {
            match: 'token := tokens[index]',
            note: 'the token under the finger',
            tone: 'blue',
            role: 'lookup',
            why: 'The next token always belongs to the next open spot.',
          },
          {
            match: 'index++',
            note: 'move the finger on',
            tone: 'blue',
            role: 'move',
            why: 'No token is read twice.',
          },
          {
            match: 'if token == "#" {',
            note: '# → this spot stays empty',
            tone: 'red',
            role: 'compare',
            why: 'A # ends this branch and hands control back up.',
          },
          {
            match: 'return nil',
            note: 'an empty spot',
            tone: 'red',
            role: 'result',
            why: 'The parent stores nil on that side.',
          },
          {
            match: 'value, _ := strconv.Atoi(token)',
            note: 'the ball’s number',
            tone: 'orange',
            role: 'lookup',
            why: 'Any other token is a number.',
          },
          {
            match: 'return &TreeNode{Val: value, Left: decode(), Right: decode()}',
            note: 'fill left, then right, then finish the ball',
            tone: 'orange',
            role: 'recurse',
            why: 'Go runs Left: decode() first, matching encode’s left-before-right order.',
          },
          {
            match: 'data := strings.Join(tokens, ",")',
            note: 'glue the tokens with commas',
            tone: 'purple',
            role: 'setup',
            why: '"1,2,#,#,3,4,#,#,5,#,#" is the one line sent.',
          },
          {
            match: 'return data, decode()',
            note: 'the text and the tree rebuilt',
            tone: 'pink',
            role: 'result',
            why: 'decode rebuilds [1, 2, 3, null, null, 4, 5] from the same tokens.',
          },
        ],
        cost: {
          time: 'each ball and # written once, read once → O(n)',
          space: 'the tokens O(n) + the recursion O(h)',
        },
      },
    },
  ],
};

export default spec;
