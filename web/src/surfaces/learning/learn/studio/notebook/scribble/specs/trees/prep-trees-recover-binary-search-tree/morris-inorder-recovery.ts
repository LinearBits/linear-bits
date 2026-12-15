import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the BST [4, 2, 6, 1, 3, 5, 7] with 2 and 6 swapped → [4, 6, 2, 1, 3, 5, 7].
 * recoverTree fixes it back to [4, 2, 6, 1, 3, 5, 7].
 * Instrumented Morris variant, one line per loop turn (cur = current):
 *    1 cur 4  left side: predecessor search 6, 3 → 3.Right empty → signpost 3 → 4, go left to 6
 *    2 cur 6  predecessor 1 → signpost 1 → 6, go left to 1
 *    3 cur 1  no left: VISIT #1, prev -              → follow 1.Right (signpost) to 6
 *    4 cur 6  predecessor 1 points at 6 → remove it, VISIT #2, prev 1 ok → right to 3
 *    5 cur 3  no left: VISIT #3, prev 6 > 3 DIP → first 6, second 3 → follow signpost to 4
 *    6 cur 4  search 6, 3: 3 points at 4 → remove it, VISIT #4, prev 3 ok → right to 2
 *    7 cur 2  predecessor 5 → signpost 5 → 2, go left to 5
 *    8 cur 5  no left: VISIT #5, prev 4 ok → follow signpost to 2
 *    9 cur 2  5 points at 2 → remove it, VISIT #6, prev 5 > 2 DIP → second 2 → right to 7
 *   10 cur 7  no left: VISIT #7, prev 2 ok → right is nil, loop ends
 *   swap first (6) and second (2) → in order 1 2 3 4 5 6 7.
 * Signposts are hidden directed edges 3→4, 1→6, 5→2, shown dashed while they exist.
 */

const base: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '4', x: 50, y: 6 },
    { id: '6', x: 28, y: 42 },
    { id: '2', x: 72, y: 42 },
    { id: '1', x: 14, y: 80 },
    { id: '3', x: 40, y: 80 },
    { id: '5', x: 60, y: 80 },
    { id: '7', x: 86, y: 80 },
  ],
  edges: [
    { from: '4', to: '6' },
    { from: '4', to: '2' },
    { from: '6', to: '1' },
    { from: '6', to: '3' },
    { from: '2', to: '5' },
    { from: '2', to: '7' },
  ],
};

/** The tree plus the signposts (hidden one-way edges) a scene ties: [from, to] pairs. */
const tree = (...signs: [string, string][]): Omit<GraphScene, 'frames' | 'headline'> => ({
  ...base,
  edges: [
    ...base.edges,
    ...signs.map(([from, to]) => ({ from, to, hidden: true, directed: true })),
  ],
});

type Edge = NonNullable<GraphFrame['edges']>[number];
const sign = (from: string, to: string): Edge => ({ from, to, tone: 'purple', style: 'dashed' });
const pulled = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });
const search = (from: string, to: string): Edge => ({ from, to, tone: 'blue', style: 'bold' });

const ORDER = ['1', '6', '3', '4', '5', '2', '7'];

/** One loop turn: `seen` tags visited so far (in order), `cur` is the current node. */
function turn(
  hint: string,
  cur: string,
  seen: number,
  prev: string,
  first: string,
  second: string,
  edges: Edge[],
  say?: GraphFrame['say'],
): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  ORDER.slice(0, seen).forEach((id, i) => {
    nodes[id] = 'done';
    tags[id] = `#${i + 1}`;
  });
  nodes[cur] = 'current';
  if (first !== '-') tones[first] = 'red';
  if (second !== '-') tones[second] = 'orange';
  return {
    hint,
    nodes,
    tags,
    tones,
    edges,
    ...(say ? { say } : {}),
    board: [
      { label: 'cur', value: cur, tone: 'blue' },
      { label: 'prev', value: prev },
      { label: 'first', value: first, tone: 'red' },
      { label: 'second', value: second, tone: 'orange' },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-recover-binary-search-tree',
  solution: {
    approachId: 'morris-inorder-recovery',
    label: 'Morris inorder recovery',
    file: 'variants/morris-inorder-recovery.go',
  },
  title: 'Recover BST with signposts',
  kicker: 'Walk the tree in order with no stack: borrow empty branches as signposts back up',
  steps: [
    {
      id: 'story',
      label: 'Two swapped tags',
      title: 'Someone swapped two tags',
      tone: 'teal',
      body: [
        'A tidy number tree keeps a rule: everything down-left of a tag is **smaller**, everything down-right is **bigger**. That is a binary search tree.',
        'Last night a prankster swapped [[red|two tags]]. Find them and swap them back, without moving a single branch.',
      ],
      note: 'Exactly two tags were swapped, and every number on the tree is different.',
      scene: {
        kind: 'story',
        headline: 'Tree [4, 6, 2, 1, 3, 5, 7]',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '7 tags', tone: 'teal', badge: '7' },
          { icon: 'person', label: 'Prankster', sub: 'swapped 2 tags', tone: 'red' },
          { icon: 'magnifier', label: 'You', sub: 'find and fix', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'swap!', tone: 'red', dashed: true },
          { from: 2, to: 0, label: 'fix it', tone: 'faint' },
        ],
        footer: 'This time: walk the tree with nothing to remember the way.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A memory of the way, or signposts?',
      tone: 'pink',
      body: [
        'The main way walks the tree in order with a recursive function. Each call waits for its left side to finish, so the computer keeps [[blue|one note per level]] to find the way back up.',
        'This way, Morris’s walk, keeps **no** notes. Before going down-left, it ties a [[purple|signpost]] from the bottom of that side back to where it came from, and pulls it out on the way back.',
      ],
      note: 'Same dips, same answer. The trade: some branches get walked twice, and the tree is bent for a while.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to walk in order',
        cards: [
          {
            title: 'In-order DFS',
            lines: ['recursive in-order walk', 'one call per level waits', 'the main way'],
            value: 'O(h) extra',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Morris walk',
            lines: [
              'tie a signpost back up',
              'follow it, then pull it out',
              'a few pointers, no stack',
            ],
            value: 'O(1) extra',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Both are O(n) time. Here we follow the signposts.',
      },
    },
    {
      id: 'dips',
      label: 'The same clue',
      title: 'The clue is still the dips',
      tone: 'orange',
      body: [
        'Read the tree **in order** (left side, the tag, right side) and a tidy tree gives 1 to 7, always going up. The broken one reads 1, 6, 3, 4, 5, 2, 7.',
        'A [[red|dip]] is a bigger number right before a smaller one. [[red|first]] = the big one of the first dip; [[orange|second]] = the small one of the **last** dip.',
      ],
      note: 'If the two swapped tags sat side by side in the line, there would be just one dip, holding both.',
      scene: {
        kind: 'array',
        headline: 'The broken tree read in order',
        rows: [{ label: 'in order', values: [1, 6, 3, 4, 5, 2, 7] }],
        frames: [
          {
            hint: 'The line the walk will meet: 1, 6, 3, 4, 5, 2, 7.',
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'Two dips: 6 before 3, and 5 before 2. first = 6, second = 2.',
            marks: [
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'dip 1', value: '6 > 3', tone: 'orange' },
              { label: 'dip 2', value: '5 > 2', tone: 'orange' },
              { label: 'first', value: '6', tone: 'red' },
              { label: 'second', value: '2', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'signpost',
      label: 'The signpost',
      title: 'Tie a signpost before going left',
      tone: 'purple',
      body: [
        'Standing on 4, we must finish its whole left side first. The last tag of that side in order is its **predecessor**: step left once, then right until you cannot. Here: 6, then 3.',
        '3’s right branch is empty. Borrow it: point it [[purple|back at 4]]. When the walk finishes at 3, it climbs that signpost home.',
      ],
      note: 'If the predecessor already points back at us, we have been here before: the left side is done.',
      scene: {
        ...tree(['3', '4']),
        headline: 'The predecessor of 4',
        frames: [
          {
            hint: 'We stand on 4. It has a left side, so that side must be read first.',
            nodes: { '4': 'current' },
          },
          {
            hint: 'Find 4’s predecessor: one step left to 6, then right as far as possible: 3.',
            nodes: { '4': 'current', '6': 'visited', '3': 'frontier' },
            edges: [search('4', '6'), search('6', '3')],
            say: { text: '3 comes right before 4 in order', tone: 'blue' },
          },
          {
            hint: '3’s right is empty: tie a signpost 3 → 4. Now it is safe to go left.',
            nodes: { '4': 'current', '3': 'frontier' },
            edges: [sign('3', '4')],
            say: { text: 'signpost: 3.Right = 4', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-left',
      label: 'Walk the left side',
      title: 'Down with signposts, up by them',
      tone: 'green',
      body: [
        'A tag with **no** left side is visited at once, then the walk goes right, which may be a signpost. A tag whose predecessor already points back at it is visited too, and the signpost comes out.',
        'Tags show the visit number. At each visit compare with [[blue|prev]]: smaller than prev is a dip.',
      ],
      note: 'Purple dashed arrows are signposts that exist right now. A red cross: pulled out.',
      scene: {
        ...tree(['3', '4'], ['1', '6']),
        headline: 'Tags = in-order visit number',
        frames: [
          turn('Start at the top, 4. No tag visited, no signposts yet.', '4', 0, '-', '-', '-', []),
          turn(
            '4 has a left side: predecessor 3 gets a signpost 3 → 4. Go left to 6.',
            '4',
            0,
            '-',
            '-',
            '-',
            [search('4', '6'), search('6', '3'), sign('3', '4')],
          ),
          turn(
            '6 has a left side: its predecessor is 1. Signpost 1 → 6, go left to 1.',
            '6',
            0,
            '-',
            '-',
            '-',
            [search('6', '1'), sign('1', '6'), sign('3', '4')],
          ),
          turn(
            '1 has no left side: visit it, #1. Nothing before it. Go right: the signpost to 6.',
            '1',
            1,
            '-',
            '-',
            '-',
            [sign('1', '6'), sign('3', '4')],
          ),
          turn(
            'Back on 6. Its predecessor 1 points here: left side done. Pull it, visit 6 (1 < 6).',
            '6',
            2,
            '1',
            '-',
            '-',
            [pulled('1', '6'), sign('3', '4')],
          ),
          turn(
            'Right to 3, no left side. Visit #3: prev 6 > 3, a dip! first = 6, second = 3.',
            '3',
            3,
            '6',
            '6',
            '3',
            [sign('3', '4')],
            { text: 'dip 6 > 3; next, climb the signpost to 4', tone: 'red' },
          ),
          turn(
            'Back on 4: 3 points here, so pull that signpost out. Visit 4 (3 < 4), go right to 2.',
            '4',
            4,
            '3',
            '6',
            '3',
            [search('4', '6'), search('6', '3'), pulled('3', '4')],
          ),
        ],
      },
    },
    {
      id: 'walk-right',
      label: 'Walk the right side',
      title: 'The right side: one more signpost',
      tone: 'blue',
      body: [
        'Tag 2 has a left side too, so it gets the same treatment: signpost from 5, down to 5, back up, pull it out.',
        'The second dip shows up when 2 is visited: [[orange|second]] moves from 3 to 2, and [[red|first]] stays 6.',
      ],
      note: 'When the walk steps right from 7 there is nothing there: the loop ends with every signpost gone.',
      scene: {
        ...tree(['5', '2']),
        headline: 'Tags = in-order visit number',
        frames: [
          turn(
            'On 2. Its predecessor is 5, whose right is empty: signpost 5 → 2. Go left to 5.',
            '2',
            4,
            '4',
            '6',
            '3',
            [search('2', '5'), sign('5', '2')],
          ),
          turn(
            '5 has no left side: visit #5. prev 4 < 5, fine. Go right: the signpost to 2.',
            '5',
            5,
            '4',
            '6',
            '3',
            [sign('5', '2')],
          ),
          turn(
            'Back on 2: pull 5’s signpost, visit #6. prev 5 > 2: second dip! second = 2.',
            '2',
            6,
            '5',
            '6',
            '2',
            [pulled('5', '2')],
            { text: 'first stays 6; second moves from 3 to 2', tone: 'orange' },
          ),
          turn(
            'Right to 7, no left side: visit #7. prev 2 < 7. Its right is empty: done.',
            '7',
            7,
            '2',
            '6',
            '2',
            [],
            { text: 'no signposts left: the tree is its old shape', tone: 'green' },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'Swap them back',
      title: 'Trade the numbers of first and second',
      tone: 'pink',
      body: [
        'first is the tag reading 6, second is the tag reading 2. Swap just their **numbers**: the branches never move, and every signpost is already gone.',
        'The tree is **[4, 2, 6, 1, 3, 5, 7]** again, and reads 1 to 7 in order.',
      ],
      note: 'recoverTree returns nothing: it fixes the tree in place.',
      scene: {
        ...base,
        headline: 'Swap the numbers, keep the branches',
        frames: [
          {
            hint: 'first (red) reads 6, second (orange) reads 2.',
            nodes: { '6': 'current', '2': 'current' },
            tones: { '6': 'red', '2': 'orange' },
            board: [
              { label: 'first', value: '6', tone: 'red' },
              { label: 'second', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap: the left tag now reads 2, the right one 6. Every rule holds again.',
            nodes: {
              '4': 'done',
              '6': 'done',
              '2': 'done',
              '1': 'done',
              '3': 'done',
              '5': 'done',
              '7': 'done',
            },
            tones: { '6': 'green', '2': 'green' },
            labels: { '6': '2', '2': '6' },
            board: [
              { label: 'tree', value: '[4,2,6,1,3,5,7]', tone: 'green' },
              { label: 'in order', value: '1 2 3 4 5 6 7' },
            ],
            say: { text: '2 < 4 < 6: left smaller, right bigger', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What it costs',
      title: 'No stack, a few extra steps',
      tone: 'purple',
      body: [
        'Each signpost costs two predecessor searches: one to tie it, one to find it again. Here: 4 → 6 → 3 twice, 6 → 1 twice and 2 → 5 twice.',
        'Every edge is walked only a few times, so time stays **O(n)**. Memory is just cur, prev, first, second and predecessor: **O(1)**.',
      ],
      note: 'The catch: while the walk runs, the tree has extra links. Nobody else may read it then.',
      scene: {
        kind: 'cards',
        headline: 'Seven tags, two walks compared',
        cards: [
          {
            title: 'Recursion',
            lines: ['one waiting call per level', 'grows with the height', 'tree never changes'],
            value: 'O(h)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Signposts',
            lines: ['5 pointers, any tree', '3 signposts tied, 3 pulled', 'tree bent for a while'],
            value: 'O(1)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Morris fits when memory is tight and the tree is yours.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One loop moves current around the tree. No left side: visit and go right. A left side: find the predecessor; tie a signpost and go left, or pull it, visit, and go right.',
      ],
      note: 'The dip check appears twice: once for tags with no left side, once for tags reached back by a signpost.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc recoverTree(root *TreeNode) {\n\tvar first, second, previous *TreeNode\n\tcurrent := root\n\tfor current != nil {\n\t\tif current.Left == nil {\n\t\t\tif previous != nil && previous.Val > current.Val {\n\t\t\t\tif first == nil {\n\t\t\t\t\tfirst = previous\n\t\t\t\t}\n\t\t\t\tsecond = current\n\t\t\t}\n\t\t\tprevious = current\n\t\t\tcurrent = current.Right\n\t\t\tcontinue\n\t\t}\n\t\tpredecessor := current.Left\n\t\tfor predecessor.Right != nil && predecessor.Right != current {\n\t\t\tpredecessor = predecessor.Right\n\t\t}\n\t\tif predecessor.Right == nil {\n\t\t\tpredecessor.Right = current\n\t\t\tcurrent = current.Left\n\t\t\tcontinue\n\t\t}\n\t\tpredecessor.Right = nil\n\t\tif previous != nil && previous.Val > current.Val {\n\t\t\tif first == nil {\n\t\t\t\tfirst = previous\n\t\t\t}\n\t\t\tsecond = current\n\t\t}\n\t\tprevious = current\n\t\tcurrent = current.Right\n\t}\n\tif first != nil && second != nil {\n\t\tfirst.Val, second.Val = second.Val, first.Val\n\t}\n}\n',
        notes: [
          {
            match: 'var first, second, previous *TreeNode',
            note: 'three bookmarks, all empty',
            tone: 'blue',
            role: 'setup',
            why: 'Morris keeps only a few pointers, no stack: O(1) memory.',
          },
          {
            match: 'current := root',
            note: 'start at the top tag, 4',
            tone: 'blue',
            role: 'setup',
            why: 'One pointer moves around the whole tree.',
          },
          {
            match: 'for current != nil {',
            note: 'until the walk runs off the right',
            tone: 'blue',
            role: 'loop',
            why: 'Signposts always lead back up, so current is nil only after the last tag, 7.',
          },
          {
            match: 'if current.Left == nil {',
            note: 'no left side: visit now',
            tone: 'green',
            role: 'branch',
            why: 'Nothing smaller waits on the left, so this tag is next in order.',
          },
          {
            match: 'if previous != nil && previous.Val > current.Val {',
            note: 'a dip: bigger before smaller',
            tone: 'orange',
            role: 'compare',
            why: 'A tidy tree reads always upward; at tag 3 the reading drops from 6.',
          },
          {
            match: 'if first == nil {',
            note: 'the first dip?',
            tone: 'red',
            role: 'compare',
            why: 'Only the first dip’s big tag is a swapped one.',
          },
          {
            match: 'first = previous',
            note: 'first dip: the big one (6)',
            tone: 'red',
            role: 'store',
            why: 'The prankster’s big tag shows up too early, so it is the big side of the first dip.',
          },
          {
            match: 'second = current',
            note: 'the dip’s small one: 3 for now',
            tone: 'orange',
            role: 'store',
            why: 'If the swapped tags were neighbours this would be the only dip, so 3 is kept for now.',
          },
          {
            match: 'previous = current',
            note: 'remember the last tag visited',
            tone: 'blue',
            role: 'update',
            why: 'The next visit is compared with this one.',
          },
          {
            match: 'current = current.Right',
            note: 'go right (maybe a signpost)',
            tone: 'purple',
            role: 'move',
            why: 'From 1 and 3 and 5, Right is a signpost that carries the walk back up.',
          },
          {
            match: 'continue',
            note: 'next turn',
            tone: 'green',
            role: 'guard',
            why: 'This tag is done; no predecessor search needed.',
          },
          {
            match: 'predecessor := current.Left',
            note: 'one step left…',
            tone: 'blue',
            role: 'setup',
            why: 'The tag just before me in order is the last one of my left side.',
          },
          {
            match: 'for predecessor.Right != nil && predecessor.Right != current {',
            note: '…then right as far as you can',
            tone: 'blue',
            role: 'loop',
            why: 'Stopping at a link back to me tells the second visit apart from the first.',
          },
          {
            match: 'predecessor = predecessor.Right',
            note: '…then right until the end',
            tone: 'blue',
            role: 'move',
            why: 'From 4 this goes 6, then 3.',
          },
          {
            match: 'if predecessor.Right == nil {',
            note: 'no signpost yet? first visit',
            tone: 'purple',
            role: 'branch',
            why: 'An empty right branch is the only memory that says the left side is not done.',
          },
          {
            match: 'predecessor.Right = current',
            note: 'tie the signpost back here',
            tone: 'purple',
            role: 'move',
            why: 'The signpost is the way home after the left side, so no stack of notes is needed.',
          },
          {
            match: 'current = current.Left',
            note: 'go down the left side',
            tone: 'green',
            role: 'move',
            why: 'Smaller tags must be visited first.',
          },
          {
            match: 'continue',
            note: 'come back later',
            tone: 'purple',
            role: 'guard',
            why: 'This tag is visited when the signpost brings the walk back.',
          },
          {
            match: 'predecessor.Right = nil',
            note: 'found it again: pull it out',
            tone: 'red',
            role: 'move',
            why: 'Pulling it out bends the tree back; all three signposts are gone by the end.',
          },
          {
            match: 'if previous != nil && previous.Val > current.Val {',
            note: 'a dip here too?',
            tone: 'orange',
            role: 'compare',
            why: 'Tags reached back by a signpost are visited here, so the dip check is repeated: 5 > 2.',
          },
          {
            match: 'if first == nil {',
            note: 'still no first dip?',
            tone: 'red',
            role: 'compare',
            why: 'first is already 6, so it stays.',
          },
          {
            match: 'first = previous',
            note: 'the big one of the first dip',
            tone: 'red',
            role: 'store',
            why: 'Needed when the first dip is met at a signpost visit.',
          },
          {
            match: 'second = current',
            note: 'last dip’s small one: 3 → 2',
            tone: 'orange',
            role: 'store',
            why: 'The small swapped tag shows up too late, so the last dip names it: 2.',
          },
          {
            match: 'previous = current',
            note: 'remember this tag',
            tone: 'blue',
            role: 'update',
            why: 'The next visit compares against it.',
          },
          {
            match: 'current = current.Right',
            note: 'then go right',
            tone: 'green',
            role: 'move',
            why: 'After a tag come the bigger ones on its right.',
          },
          {
            match: 'if first != nil && second != nil {',
            note: 'two tags found?',
            tone: 'pink',
            role: 'guard',
            why: 'A tidy tree has no dips, and then nothing should be swapped.',
          },
          {
            match: 'first.Val, second.Val = second.Val, first.Val',
            note: 'swap the two numbers back',
            tone: 'pink',
            role: 'move',
            why: 'Only the numbers trade; no branch moves, and the tree reads 1 to 7 again.',
          },
        ],
        cost: {
          time: 'each edge walked a few times → O(n)',
          space: 'five pointers, no stack, no recursion → O(1)',
        },
      },
    },
  ],
};

export default spec;
