import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: root [3, 4, 4, 1, 2, 1, 2, null, null, 0], sub [4, 1, 2] → true (same as the
 * reference spec). (3 on top; two 4s below it. The left 4 has kids 1 and 2, and that 2 has a
 * left kid 0. The right 4 has kids 1 and 2 with nothing below.)
 * Instrumented signature variant (pre-order: me, then left side, then right side):
 *   sub  → V4| V1| N| N| V2| N| N|                                  (7 pieces, 17 letters)
 *   root → V3| V4| V1| N| N| V2| V0| N| N| N| V4| V1| N| N| V2| N| N|  (17 pieces, 42 letters)
 *   Pieces 1–9 are the left 4's branch, pieces 10–16 the right 4's branch.
 *   Searching (a match must start at a V, since the sticker's text does):
 *     at V3| (letter 0): 1 letter matches, then 3 ≠ 4
 *     at V4| (letter 3): 13 letters match (V4|V1|N|N|V2|), then V0| ≠ N|
 *     at V1| (6), V2| (13), V0| (16): 1 letter each, then the number differs
 *     at V4| (letter 25): all 17 letters match → strings.Index = 25, isSubtree = true
 */

const sticker: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '4', x: 50, y: 8 },
    { id: '1', x: 28, y: 44 },
    { id: '2', x: 72, y: 44 },
    { id: 'n1', x: 14, y: 84 },
    { id: 'n2', x: 40, y: 84 },
    { id: 'n3', x: 60, y: 84 },
    { id: 'n4', x: 86, y: 84 },
  ],
  edges: [
    { from: '4', to: '1' },
    { from: '4', to: '2' },
    { from: '1', to: 'n1' },
    { from: '1', to: 'n2' },
    { from: '2', to: 'n3' },
    { from: '2', to: 'n4' },
  ],
};

const LABELS = {
  '4a': '4',
  '4b': '4',
  '1a': '1',
  '2a': '2',
  '1b': '1',
  '2b': '2',
  s4: '4',
  s1: '1',
  s2: '2',
};

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 34, y: 4 },
    { id: '4a', x: 16, y: 32 },
    { id: '4b', x: 52, y: 32 },
    { id: '1a', x: 6, y: 60 },
    { id: '2a', x: 26, y: 60 },
    { id: '1b', x: 44, y: 60 },
    { id: '2b', x: 62, y: 60 },
    { id: '0', x: 20, y: 88 },
    { id: 's4', x: 87, y: 32 },
    { id: 's1', x: 78, y: 60 },
    { id: 's2', x: 96, y: 60 },
  ],
  edges: [
    { from: '3', to: '4a' },
    { from: '3', to: '4b' },
    { from: '4a', to: '1a' },
    { from: '4a', to: '2a' },
    { from: '2a', to: '0' },
    { from: '4b', to: '1b' },
    { from: '4b', to: '2b' },
    { from: 's4', to: 's1' },
    { from: 's4', to: 's2' },
  ],
};

const BIG_1 = ['V3|', 'V4|', 'V1|', 'N|', 'N|', 'V2|', 'V0|', 'N|', 'N|', 'N|'];
const BIG_2 = ['V4|', 'V1|', 'N|', 'N|', 'V2|', 'N|', 'N|'];
const STICKER = ['V4|', 'V1|', 'N|', 'N|', 'V2|', 'N|', 'N|'];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-subtree',
  solution: {
    approachId: 'preorder-null-signature',
    label: 'Preorder null signature',
    file: 'variants/preorder-null-signature.go',
  },
  title: 'Is Subtree by writing trees as text',
  kicker: 'Write both trees as text, empty spots too, and search for one in the other',
  steps: [
    {
      id: 'story',
      label: 'The sticker',
      title: 'Find the branch that matches',
      tone: 'teal',
      body: [
        'You have a big number tree and a small [[purple|sticker]] tree: a 4 with kids 1 and 2.',
        'Is there a node in the big tree where the sticker fits **exactly**: that node and everything below it, same numbers, same shape, nothing extra?',
      ],
      note: 'An empty sticker fits every tree.',
      scene: {
        kind: 'story',
        headline: 'root [3, 4, 4, 1, 2, 1, 2, -, -, 0]',
        props: [
          { icon: 'tree', label: 'Big tree', sub: '8 nodes', tone: 'teal', badge: '8' },
          { icon: 'puzzle', label: 'Sticker', sub: 'sub [4, 1, 2]', tone: 'purple', badge: '3' },
          { icon: 'magnifier', label: 'Exact fit?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'inside?', tone: 'faint' },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write both trees down as text and compare.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Lay the sticker, or search the text?',
      tone: 'pink',
      body: [
        'The main way lays the sticker on every node of the big tree and compares the two trees spot by spot.',
        'This way turns both trees into [[green|text]], one piece per node and an **N** for every empty spot. Then one text search asks: does the sticker’s text appear inside the big tree’s text?',
      ],
      note: 'Same answer. The text way needs room for both texts; the main way only remembers one path.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the matching branch',
        cards: [
          {
            title: 'Same tree check',
            lines: ['lay the sticker on a node', 'compare spot by spot', 'the main way'],
            value: 'O(n·m)',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'Write as text',
            lines: [
              'write both trees as text',
              'mark every empty spot',
              'find one text in the other',
            ],
            value: 'O(N·M)',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the text search. N and M = text lengths.',
      },
    },
    {
      id: 'write',
      label: 'Tree → text',
      title: 'Write the sticker as text',
      tone: 'orange',
      body: [
        'Visit the tree **pre-order**: write the node first, then its whole left side, then its whole right side.',
        'A node writes [[purple|V]], its number and a bar: **V4|**. An empty spot writes [[yellow|N|]]. Those N’s record the shape: where the tree stops.',
      ],
      note: 'The sticker’s text: V4|V1|N|N|V2|N|N| (17 letters).',
      scene: {
        ...sticker,
        headline: 'The sticker, written pre-order',
        frames: [
          {
            hint: 'Start at the sticker’s top, 4. Nothing is written yet.',
            nodes: { '4': 'current' },
            tones: { '4': 'orange' },
            hide: ['n1', 'n2', 'n3', 'n4'],
            strip: { label: 'text', items: [] },
          },
          {
            hint: 'Visit 4: write V4|. Then go down its left side.',
            nodes: { '4': 'done', '1': 'frontier' },
            tones: { '4': 'purple' },
            hide: ['n1', 'n2', 'n3', 'n4'],
            edges: [{ from: '4', to: '1', tone: 'orange', style: 'bold' }],
            strip: { label: 'text', items: ['V4|'] },
          },
          {
            hint: 'Visit 1: write V1|. Then its left spot.',
            nodes: { '4': 'done', '1': 'current' },
            tones: { '4': 'purple', '1': 'orange' },
            hide: ['n1', 'n2', 'n3', 'n4'],
            strip: { label: 'text', items: ['V4|', 'V1|'] },
          },
          {
            hint: '1’s left spot is empty: write N|.',
            nodes: { '4': 'done', '1': 'done', n1: 'current' },
            tones: { '4': 'purple', '1': 'purple', n1: 'yellow' },
            labels: { n1: 'N' },
            hide: ['n2', 'n3', 'n4'],
            strip: { label: 'text', items: ['V4|', 'V1|', 'N|'] },
          },
          {
            hint: '1’s right spot is empty too: N|. Its side is done, so on to 4’s right side.',
            nodes: { '4': 'done', '1': 'done', n1: 'done', n2: 'current' },
            tones: { '4': 'purple', '1': 'purple', n1: 'yellow', n2: 'yellow' },
            labels: { n1: 'N', n2: 'N' },
            hide: ['n3', 'n4'],
            strip: { label: 'text', items: ['V4|', 'V1|', 'N|', 'N|'] },
          },
          {
            hint: 'Visit 2: write V2|.',
            nodes: { '4': 'done', '1': 'done', n1: 'done', n2: 'done', '2': 'current' },
            tones: { '4': 'purple', '1': 'purple', n1: 'yellow', n2: 'yellow', '2': 'orange' },
            labels: { n1: 'N', n2: 'N' },
            hide: ['n3', 'n4'],
            edges: [{ from: '4', to: '2', tone: 'orange', style: 'bold' }],
            strip: { label: 'text', items: ['V4|', 'V1|', 'N|', 'N|', 'V2|'] },
          },
          {
            hint: '2’s two spots are empty: N| and N|. The sticker’s text is finished.',
            nodes: {
              '4': 'done',
              '1': 'done',
              '2': 'done',
              n1: 'done',
              n2: 'done',
              n3: 'done',
              n4: 'done',
            },
            tones: {
              '4': 'purple',
              '1': 'purple',
              '2': 'purple',
              n1: 'yellow',
              n2: 'yellow',
              n3: 'yellow',
              n4: 'yellow',
            },
            labels: { n1: 'N', n2: 'N', n3: 'N', n4: 'N' },
            strip: { label: 'text', items: STICKER },
            board: [{ label: 'sticker', value: 'V4|V1|N|N|V2|N|N|', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'why-marks',
      label: 'Why V, | and N',
      title: 'Without the marks, fakes slip in',
      tone: 'purple',
      body: [
        'Write only the numbers and the left 4’s branch reads 4 1 2 0. The sticker’s 4 1 2 is right there inside it, yet that branch has an extra 0. The [[yellow|N]]s keep the shape, so that fake match is gone.',
        'Without V and |, the number 12 would contain a 2. With them, **V12|** never contains **V2|**.',
      ],
      note: 'Each mark fixes one way a text match could lie about the trees.',
      scene: {
        kind: 'cards',
        headline: 'What each mark protects',
        cards: [
          {
            title: 'No N marks',
            lines: ['left 4: 4 1 2 0', 'holds 4 1 2', 'shape is lost'],
            value: 'fake',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'No V or |',
            lines: ['12 holds a 2', 'numbers blur'],
            value: 'fake',
            tone: 'orange',
            icon: 'letters',
          },
          {
            title: 'V, | and N',
            lines: ['V starts a number', '| ends a piece', 'N = empty spot'],
            value: 'exact',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'With all three, a text match means a real branch match.',
      },
    },
    {
      id: 'big-text',
      label: 'The big text',
      title: 'Every branch is one unbroken run',
      tone: 'teal',
      body: [
        'Write the big tree the same way: 17 pieces, 42 letters. Pre-order writes a node’s whole branch **in one go** before moving on.',
        'So each branch of the big tree is one unbroken run of the text. A branch that matches the sticker writes [[purple|exactly the sticker’s text]].',
      ],
      note: 'The text wraps onto a second line here only to fit the page.',
      scene: {
        kind: 'array',
        headline: 'The big tree’s text, piece by piece',
        showIndex: false,
        rows: [
          { label: 'big', values: BIG_1 },
          { label: 'big (cont)', values: BIG_2 },
        ],
        frames: [
          {
            hint: 'First comes the top, 3. Then its whole left side, then its whole right side.',
            marks: [{ row: 0, from: 0, tone: 'teal', style: 'fill' }],
            board: [
              { label: 'pieces', value: '17' },
              { label: 'letters', value: '42' },
            ],
          },
          {
            hint: 'The left 4’s branch is one run: V4| through to the last N| on the first line.',
            marks: [
              { row: 0, from: 0, tone: 'teal', style: 'fill' },
              { row: 0, from: 1, to: 9, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'left 4', value: '9 pieces', tone: 'orange' }],
          },
          {
            hint: 'V0| N| N| is the extra 0 and its two empty spots. The last N| is 2’s empty right.',
            marks: [
              { row: 0, from: 1, to: 9, tone: 'orange', style: 'bracket' },
              { row: 0, from: 6, to: 8, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'extra 0', value: 'V0|N|N|', tone: 'red' }],
          },
          {
            hint: 'The right 4’s branch is the run on the second line: V4| V1| N| N| V2| N| N|.',
            marks: [{ row: 1, from: 0, to: 6, tone: 'green', style: 'bracket' }],
            board: [{ label: 'right 4', value: '7 pieces', tone: 'green' }],
            say: { text: 'the very same pieces as the sticker’s text', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Search the text',
      title: 'Find the sticker’s text inside',
      tone: 'green',
      body: [
        'Now slide the sticker’s text along the big text and compare letter by letter. It starts with V, and V only ever starts a node’s piece, so only V pieces can start a match.',
        '[[green|Green]] = letters that matched, [[red|red]] = the first one that differed.',
      ],
      note: 'In Go this whole search is one call: strings.Contains(big, sticker).',
      scene: {
        kind: 'array',
        headline: 'Big text (top two rows) vs sticker text',
        showIndex: false,
        rows: [
          { label: 'big', values: BIG_1 },
          { label: 'big (cont)', values: BIG_2 },
          { label: 'sticker', values: STICKER },
        ],
        frames: [
          {
            hint: 'Two texts: 42 letters to search, 17 letters to find.',
            board: [
              { label: 'big', value: '42 letters' },
              { label: 'sticker', value: '17 letters', tone: 'purple' },
            ],
          },
          {
            hint: 'Start at V3|: the V matches, but 3 is not 4. No match here.',
            pointers: [{ row: 0, at: 0, label: 'try', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'ring' },
              { row: 2, from: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'at V3|', value: 'V3| ≠ V4|', tone: 'red' }],
          },
          {
            hint: 'Start at the left 4: V4| V1| N| N| V2| all match the sticker’s first five pieces…',
            pointers: [{ row: 0, at: 1, label: 'try', tone: 'orange' }],
            marks: [
              { row: 0, from: 1, to: 5, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'matched', value: '13 letters', tone: 'green' }],
          },
          {
            hint: '…then V0| meets the sticker’s N|. The extra 0 breaks it: no match.',
            pointers: [{ row: 0, at: 1, label: 'try', tone: 'orange' }],
            marks: [
              { row: 0, from: 1, to: 5, tone: 'green', style: 'fill' },
              { row: 0, from: 6, tone: 'red', style: 'ring' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'matched', value: '13 of 17' },
              { label: 'then', value: 'V0| ≠ N|', tone: 'red' },
            ],
          },
          {
            hint: 'Starts at V1|, V2| and V0| fail at their number: 1, 2 and 0 are not 4.',
            pointers: [
              { row: 0, at: 2, label: 'try', tone: 'orange' },
              { row: 0, at: 5, label: 'try', tone: 'orange' },
              { row: 0, at: 6, label: 'try', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 0, from: 5, to: 6, tone: 'red', style: 'ring' },
              { row: 2, from: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'each', value: '≠ V4|', tone: 'red' }],
          },
          {
            hint: 'Start at the right 4: all 7 pieces, all 17 letters match. Found, 25 letters in!',
            pointers: [{ row: 1, at: 0, label: 'try', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 6, tone: 'green', style: 'done' },
              { row: 2, from: 0, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'matched', value: '17 of 17', tone: 'green' },
              { label: 'Contains', value: 'true', tone: 'pink' },
            ],
            say: { text: 'the sticker’s text is inside the big text', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The text match is the right 4',
      tone: 'pink',
      body: [
        'isSubtree returns [[pink|true]]. The run of text that matched is exactly what the right 4’s branch wrote.',
        'The left 4 came close, but its text has an extra V0|N|N| in the middle, so it could never match.',
      ],
      note: 'isSubtree([3, 4, 4, 1, 2, 1, 2, null, null, 0], [4, 1, 2]) → true. An empty sticker writes just N|, which every text contains.',
      scene: {
        ...tree,
        headline: 'The branch whose text matched',
        frames: [
          {
            hint: 'Pink branch = pink sticker: same numbers and the same empty spots.',
            nodes: {
              '4b': 'done',
              '1b': 'done',
              '2b': 'done',
              s4: 'done',
              s1: 'done',
              s2: 'done',
              '3': 'dim',
              '4a': 'dim',
              '1a': 'dim',
              '2a': 'dim',
              '0': 'current',
            },
            tones: {
              '4b': 'pink',
              '1b': 'pink',
              '2b': 'pink',
              s4: 'pink',
              s1: 'pink',
              s2: 'pink',
              '0': 'red',
            },
            labels: LABELS,
            edges: [
              { from: '4b', to: '1b', tone: 'pink', style: 'bold' },
              { from: '4b', to: '2b', tone: 'pink', style: 'bold' },
              { from: 's4', to: 's1', tone: 'pink', style: 'bold' },
              { from: 's4', to: 's2', tone: 'pink', style: 'bold' },
            ],
            board: [{ label: 'isSubtree', value: 'true', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What it costs',
      title: 'Cheap to write, a search to find',
      tone: 'purple',
      body: [
        'Writing each text visits every node and every empty spot once. The search is the costly part: at worst, every start spot of the big text compares up to the whole sticker text.',
        'And both texts sit in memory: [[purple|42 + 17 letters]] here, where the main way only remembers one path down the trees.',
      ],
      note: 'N = big text length (42), M = sticker text length (17).',
      scene: {
        kind: 'cards',
        headline: 'What the text trick costs',
        cards: [
          {
            title: 'Write texts',
            lines: ['each node once', 'and each N spot'],
            value: 'N + M',
            tone: 'teal',
            icon: 'letters',
          },
          {
            title: 'Search',
            lines: ['each start spot', 'up to M letters'],
            value: 'N × M',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Memory',
            lines: ['both texts kept', '42 + 17 letters'],
            value: 'N + M',
            tone: 'purple',
            icon: 'scroll',
          },
        ],
        footer: 'The main way: O(n·m) time but only O(h) memory.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'preorderSignature writes a tree as text with a strings.Builder: V, the number and | for a node, N| for an empty spot. isSubtree is then a single text search.',
      ],
      note: 'The Builder adds each piece to the end, so writing a text takes time in step with its length.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\ntype TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc preorderSignature(root *TreeNode) string {\n\tvar output strings.Builder\n\tvar visit func(*TreeNode)\n\tvisit = func(node *TreeNode) {\n\t\tif node == nil {\n\t\t\toutput.WriteString("N|")\n\t\t\treturn\n\t\t}\n\t\toutput.WriteString("V")\n\t\toutput.WriteString(strconv.Itoa(node.Val))\n\t\toutput.WriteString("|")\n\t\tvisit(node.Left)\n\t\tvisit(node.Right)\n\t}\n\tvisit(root)\n\treturn output.String()\n}\n\nfunc isSubtree(root *TreeNode, sub *TreeNode) bool {\n\treturn strings.Contains(preorderSignature(root), preorderSignature(sub))\n}\n',
        notes: [
          {
            match: 'func preorderSignature(root *TreeNode) string {',
            note: 'write a tree as text, node first',
            tone: 'teal',
            role: 'setup',
            why: 'Turning trees into text lets one string search replace laying the sticker on every node.',
          },
          {
            match: 'var output strings.Builder',
            note: 'the text, built piece by piece',
            tone: 'teal',
            role: 'setup',
            why: 'A Builder adds to the end cheaply, so writing is in step with the text’s length.',
          },
          {
            match: 'var visit func(*TreeNode)',
            note: 'name the writer',
            tone: 'orange',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(node *TreeNode) {',
            note: 'visit: me, then left, then right',
            tone: 'orange',
            role: 'recurse',
            why: 'Pre-order writes each branch as one unbroken run, so a matching branch is a matching run.',
          },
          {
            match: 'if node == nil {',
            note: 'an empty spot?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty spots must be written too, or different shapes would give the same text.',
          },
          {
            match: 'output.WriteString("N|")',
            note: 'empty spot: write N|',
            tone: 'yellow',
            role: 'push',
            why: 'The N’s record where the tree stops, which rules out the left 4 with its extra 0.',
          },
          {
            match: 'return',
            note: 'nothing below',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot has no kids to write.',
          },
          {
            match: 'output.WriteString("V")',
            note: 'V starts a node’s piece',
            tone: 'purple',
            role: 'push',
            why: 'Matches can only start at a V, so a number is never matched from its middle.',
          },
          {
            match: 'output.WriteString(strconv.Itoa(node.Val))',
            note: 'then its number',
            tone: 'purple',
            role: 'push',
            why: 'Itoa spells the value out in full, digits and any minus sign, so 12 and -5 are compared as whole numbers, never as single digits.',
          },
          {
            match: 'output.WriteString("|")',
            note: '| ends the piece',
            tone: 'purple',
            role: 'push',
            why: 'The bar stops V1| from matching the start of V12|.',
          },
          {
            match: 'visit(node.Left)',
            note: 'then the whole left side…',
            tone: 'orange',
            role: 'recurse',
            why: 'The left branch is finished before the right one starts.',
          },
          {
            match: 'visit(node.Right)',
            note: '…then the whole right side',
            tone: 'orange',
            role: 'recurse',
            why: 'So the right 4’s branch writes V4|V1|N|N|V2|N|N| in one go.',
          },
          {
            match: 'visit(root)',
            note: 'write the whole tree',
            tone: 'teal',
            role: 'recurse',
            why: 'An empty tree writes just N|, which every tree’s text contains.',
          },
          {
            match: 'return output.String()',
            note: 'the finished text',
            tone: 'teal',
            role: 'result',
            why: 'The big tree gives 42 letters, the sticker 17; both stay in memory.',
          },
          {
            match: 'return strings.Contains(preorderSignature(root), preorderSignature(sub))',
            note: 'is the sticker’s text inside the big one?',
            tone: 'green',
            role: 'result',
            why: 'One text search answers it: the sticker’s text is found where the right 4’s branch was written.',
          },
        ],
        cost: {
          time: 'each start spot vs up to M letters → O(N·M)',
          space: 'both texts are kept → O(N + M)',
        },
      },
    },
  ],
};

export default spec;
