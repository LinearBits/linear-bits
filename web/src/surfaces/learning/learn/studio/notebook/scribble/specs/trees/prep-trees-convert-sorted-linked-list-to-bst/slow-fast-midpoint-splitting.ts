import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the list -10 → -3 → 0 → 5 → 9 → the tree 0 (left -3 with left child
 * -10, right 9 with left child 5). Instrumented variant, one call per piece:
 *   call(-10→-3→0→5→9): slow/fast start -10/-10; step -3/0 (before -10);
 *     step 0/9 (before -3); fast.Next nil → stop. Cut -3.Next. root 0.
 *   call(-10→-3): step -3/nil (before -10). Cut -10.Next. root -3.
 *     call(-10): loop never runs, before nil, slow == head → no left call. root -10.
 *       right: call(-10.Next = nil) → nil
 *     right of -3: call(-3.Next = nil) → nil
 *   call(5→9) (0.Next is still 5): step 9/nil (before 5). Cut 5.Next. root 9.
 *     call(5): root 5; right call(nil) → nil
 *     right of 9: call(nil) → nil
 * Tree nodes are made in the order 0, -3, -10, 9, 5. Afterwards the input list is
 * in pieces: -10 | -3 | 0 → 5 | 9. Loop rounds in all: 2 + 1 + 1 = 4.
 * Larger runs (same code): 1,000 numbers → 4,049 rounds; 1,000,000 → 9,066,446.
 */

const scene: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 4 },
    { id: '-3', x: 28, y: 30 },
    { id: '9', x: 72, y: 30 },
    { id: '-10', x: 14, y: 56 },
    { id: '5', x: 58, y: 56 },
    { id: 'L-10', x: 10, y: 92 },
    { id: 'L-3', x: 30, y: 92 },
    { id: 'L0', x: 50, y: 92 },
    { id: 'L5', x: 70, y: 92 },
    { id: 'L9', x: 90, y: 92 },
  ],
  edges: [
    { from: '0', to: '-3' },
    { from: '0', to: '9' },
    { from: '-3', to: '-10' },
    { from: '9', to: '5' },
    { from: 'L-10', to: 'L-3', directed: true },
    { from: 'L-3', to: 'L0', directed: true },
    { from: 'L0', to: 'L5', directed: true },
    { from: 'L5', to: 'L9', directed: true },
  ],
};

const TREE = ['0', '-3', '9', '-10', '5'];
const BELT = ['L-10', 'L-3', 'L0', 'L5', 'L9'];
const LABELS = { 'L-10': '-10', 'L-3': '-3', L0: '0', L5: '5', L9: '9' };
const parent: Record<string, string> = { '-3': '0', '9': '0', '-10': '-3', '5': '9' };

type Edge = NonNullable<GraphFrame['edges']>[number];
const CUTS: Record<string, Edge> = {
  '-3': { from: 'L-3', to: 'L0', tone: 'red', style: 'cross' },
  '-10': { from: 'L-10', to: 'L-3', tone: 'red', style: 'cross' },
  '5': { from: 'L5', to: 'L9', tone: 'red', style: 'cross' },
};

/**
 * made: tree nodes built so far (the newest orange when `fresh`); piece: belt
 * numbers in the piece being hunted (yellow, the rest grey); cuts: belt links cut
 * so far, named by the number before the cut (the newest red, older ones faint).
 */
function state(
  made: string[],
  fresh: boolean,
  piece: string[],
  cuts: string[],
  newCut = false,
): Omit<GraphFrame, 'hint'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const edges: NonNullable<GraphFrame['edges']> = [];
  const newest = fresh ? made.at(-1) : undefined;
  for (const id of BELT) nodes[id] = piece.includes(id) ? 'frontier' : 'dim';
  for (const id of piece) tones[id] = 'yellow';
  for (const id of made) {
    nodes[id] = id === newest ? 'current' : 'done';
    tones[id] = id === newest ? 'orange' : 'green';
    const above = parent[id];
    if (above && made.includes(above)) {
      edges.push({ from: above, to: id, tone: id === newest ? 'orange' : 'green', style: 'bold' });
    }
  }
  cuts.forEach((at, i) => {
    const cut = CUTS[at];
    if (cut) edges.push(newCut && i === cuts.length - 1 ? cut : { ...cut, tone: 'faint' });
  });
  return {
    nodes,
    tones,
    edges,
    labels: LABELS,
    hide: TREE.filter((id) => !made.includes(id)),
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-convert-sorted-linked-list-to-bst',
  solution: {
    approachId: 'slow-fast-midpoint-splitting',
    label: 'Slow-fast midpoint splitting',
    file: 'variants/slow-fast-midpoint-splitting.go',
  },
  title: 'Sorted List to BST by cutting in half',
  kicker: 'Find the belt’s middle with a slow and a fast finger, cut there, then repeat',
  steps: [
    {
      id: 'story',
      label: 'Belt into a tree',
      title: 'Hang a sorted belt on a balanced tree',
      tone: 'teal',
      body: [
        'Numbers ride a conveyor belt in sorted order: [[teal|−10 → −3 → 0 → 5 → 9]]. You can only look at a number by stepping along from the front.',
        'Hang them all on a search tree (smaller left, bigger right) that is **balanced**: at every node, the two sides differ in height by at most 1.',
      ],
      note: 'A belt is a linked list: no jumping to the middle, only stepping to the next. An empty belt gives an empty tree (nil).',
      scene: {
        kind: 'story',
        headline: 'Step by step along the belt',
        props: [
          { icon: 'chain', label: 'Sorted belt', sub: '−10 −3 0 5 9', tone: 'teal', badge: '5' },
          { icon: 'robot', label: 'Builder', sub: 'finds the middle', tone: 'orange' },
          { icon: 'tree', label: 'Balanced tree', sub: 'sides differ ≤ 1', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'halve it', tone: 'faint' },
          { from: 1, to: 2, label: 'hang', tone: 'faint', dashed: true },
        ],
        footer: 'This time: hunt for the middle, cut the belt, repeat.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Take the front, or hunt the middle?',
      tone: 'pink',
      body: [
        'The main way never hunts: it counts the belt once, fills the tree in inorder, and always takes the number at the **front**.',
        'This way [[green|hunts the middle]], like the sorted-array version: a fast finger jumps two numbers while a slow one steps one. Every level of the tree hunts again, so it costs **n log n**, and it [[red|cuts the input belt]] into pieces.',
      ],
      note: 'It is slower and it breaks the input list, but each step is easy to picture: find the middle, hang it, do both halves.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to use a belt',
        cards: [
          {
            title: 'Take the front',
            lines: ['count the belt once', 'fill the tree inorder', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'Hunt + cut',
            lines: ['slow and fast fingers', 'cut before the middle', 'repeat on each half'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the hunt.',
      },
    },
    {
      id: 'slow-fast',
      label: 'Slow and fast',
      title: 'Fast runs twice as far as slow',
      tone: 'orange',
      body: [
        'Put two fingers on the front. Each round, [[orange|fast]] jumps two numbers and [[blue|slow]] steps one, and [[purple|before]] remembers where slow just was.',
        'When fast can’t jump two any more, it is at the end, and slow has gone half as far: **the middle**.',
      ],
      note: 'before is the number just in front of the middle. The cut happens there.',
      scene: {
        kind: 'array',
        headline: 'Hunt the whole belt',
        rows: [{ label: 'belt', values: [-10, -3, 0, 5, 9] }],
        frames: [
          {
            hint: 'slow and fast both start at the front, −10. before is nil.',
            pointers: [
              { at: 0, label: 'slow', tone: 'blue' },
              { at: 0, label: 'fast', tone: 'orange' },
            ],
            board: [{ label: 'before', value: 'nil', tone: 'purple' }],
          },
          {
            hint: 'fast.Next exists: before = −10, slow steps to −3, fast jumps to 0.',
            pointers: [
              { at: 0, label: 'before', tone: 'purple' },
              { at: 1, label: 'slow', tone: 'blue' },
              { at: 2, label: 'fast', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 2, tone: 'orange' }],
            board: [
              { label: 'before', value: '-10', tone: 'purple' },
              { label: 'round', value: '1' },
            ],
          },
          {
            hint: 'Again: before = −3, slow steps to 0, fast jumps to 9.',
            pointers: [
              { at: 1, label: 'before', tone: 'purple' },
              { at: 2, label: 'slow', tone: 'blue' },
              { at: 4, label: 'fast', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 4, tone: 'orange' }],
            board: [
              { label: 'before', value: '-3', tone: 'purple' },
              { label: 'round', value: '2' },
            ],
          },
          {
            hint: 'fast.Next is nil: stop. fast went 4 numbers, slow 2, so slow sits on the middle, 0.',
            pointers: [
              { at: 1, label: 'before', tone: 'purple' },
              { at: 2, label: 'slow', tone: 'blue' },
              { at: 4, label: 'fast', tone: 'orange' },
            ],
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            board: [
              { label: 'middle', value: '0', tone: 'green' },
              { label: 'before', value: '-3', tone: 'purple' },
            ],
            say: { text: 'slow = the middle', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cut-walk',
      label: 'Hunt, cut, hang',
      title: 'Cut before the middle, hang it, repeat',
      tone: 'blue',
      body: [
        'Each call hunts its piece of belt, cuts the link [[red|before]] the middle (so the left piece ends there), and hangs the middle as a new tree node.',
        'Then the left piece builds its left side and the part after the middle builds its right side.',
      ],
      note: 'Yellow = the piece being hunted. A red cross = the link cut just now; faint crosses were cut earlier.',
      scene: {
        ...scene,
        headline: 'hunt · cut · hang · do both halves',
        frames: [
          {
            ...state([], false, BELT, []),
            hint: 'The whole belt is one piece, −10 to 9. No tree node exists yet.',
            board: [{ label: 'piece', value: '-10 … 9' }],
          },
          {
            ...state(['0'], true, BELT, ['-3'], true),
            hint: 'Hunt the whole belt: slow stops on 0, before is −3. Cut −3 → 0 and hang 0 on top.',
            tags: { L0: 'mid', 'L-3': 'bef' },
            board: [
              { label: 'piece', value: '-10 … 9' },
              { label: 'middle', value: '0', tone: 'green' },
              { label: 'cut', value: '-3.Next = nil', tone: 'red' },
            ],
          },
          {
            ...state(['0', '-3'], true, ['L-10', 'L-3'], ['-3', '-10'], true),
            hint: 'Left piece −10 → −3: slow stops on −3, before is −10. Cut it; −3 hangs left of 0.',
            tags: { 'L-3': 'mid', 'L-10': 'bef' },
            board: [
              { label: 'piece', value: '-10 → -3' },
              { label: 'middle', value: '-3', tone: 'green' },
              { label: 'cut', value: '-10.Next = nil', tone: 'red' },
            ],
          },
          {
            ...state(['0', '-3', '-10'], true, ['L-10'], ['-3', '-10']),
            hint: 'Piece −10 alone: fast can’t jump, so slow stays on −10. slow is head: no left call.',
            tags: { 'L-10': 'mid' },
            board: [
              { label: 'piece', value: '-10' },
              { label: 'middle', value: '-10', tone: 'green' },
              { label: 'cut', value: 'none' },
            ],
          },
          {
            ...state(['0', '-3', '-10'], false, [], ['-3', '-10']),
            hint: '−10.Next and −3.Next were both cut, so both right pieces are empty: nil.',
            board: [
              { label: 'right of -10', value: 'nil', tone: 'red' },
              { label: 'right of -3', value: 'nil', tone: 'red' },
            ],
            say: { text: '0’s left side is done', tone: 'blue' },
          },
          {
            ...state(['0', '-3', '-10', '9'], true, ['L5', 'L9'], ['-3', '-10', '5'], true),
            hint: 'Right of 0: 0.Next is still 5, so the piece is 5 → 9. slow stops on 9; cut 5 → 9.',
            tags: { L9: 'mid', L5: 'bef' },
            board: [
              { label: 'piece', value: '5 → 9' },
              { label: 'middle', value: '9', tone: 'green' },
              { label: 'cut', value: '5.Next = nil', tone: 'red' },
            ],
          },
          {
            ...state(['0', '-3', '-10', '9', '5'], true, ['L5'], ['-3', '-10', '5']),
            hint: 'Piece 5 alone becomes 9’s left side. Its right side and 9’s right side are nil.',
            tags: { L5: 'mid' },
            board: [
              { label: 'piece', value: '5' },
              { label: 'middle', value: '5', tone: 'green' },
              { label: 'cut', value: 'none' },
            ],
          },
          {
            ...state(['0', '-3', '-10', '9', '5'], false, [], ['-3', '-10', '5']),
            hint: 'Done: return 0. The input belt is now in pieces: −10 | −3 | 0 → 5 | 9.',
            board: [{ label: 'rounds', value: '2 + 1 + 1 = 4' }],
            say: { text: 'the input list got cut up', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'guards',
      label: 'Two small guards',
      title: 'A piece with just one number',
      tone: 'yellow',
      body: [
        'A one-number piece, like −10 alone, needs care. fast.Next is nil, so the loop never runs: beforeMiddle stays nil and there is [[yellow|nothing to cut]].',
        'And slow is still head, so there is no left piece. Without the slow != head check, the call would hand the same one-number piece to itself forever.',
      ],
      note: 'Any piece of 2 or more runs the loop at least once, so its middle is never the head.',
      scene: {
        kind: 'cards',
        headline: 'Piece −10: what the guards do',
        cards: [
          {
            title: 'before is nil',
            lines: ['the loop never runs', 'beforeMiddle stays nil', 'skip the cut'],
            value: 'no cut',
            tone: 'purple',
            icon: 'key',
          },
          {
            title: 'slow == head',
            lines: ['the middle is the head', 'nothing is left of it', 'skip the left call'],
            value: 'no left',
            tone: 'orange',
            icon: 'lock',
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The finished tree',
      title: 'A balanced search tree, by halving',
      tone: 'green',
      body: [
        'The tree is 0 on top, −3 and 9 under it, −10 left of −3 and 5 left of 9. Inorder reads [[green|−10, −3, 0, 5, 9]].',
        'Heights: at 0 both sides are 2 tall; at −3 and at 9 the sides are 1 and 0. Balanced.',
      ],
      note: 'convertSortedLinkedListToBst returns node 0. The main way builds −10 with −3 on its right instead; both trees are accepted.',
      scene: {
        ...scene,
        headline: 'Every number hung once',
        frames: [
          {
            ...state(['0', '-3', '-10', '9', '5'], false, [], ['-3', '-10', '5']),
            hint: 'Tags show heights: 3 at the top, 2 under it, 1 at the bottom.',
            tags: { '0': 'h 3', '-3': 'h 2', '9': 'h 2', '-10': 'h 1', '5': 'h 1' },
            say: { text: 'balanced, and inorder matches the belt', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many rounds',
      title: 'Every level hunts again',
      tone: 'purple',
      body: [
        'Each level of the tree hunts through all of its pieces, about half of the belt in rounds. There are about log n levels, so the rounds add up to roughly **n log n**.',
        'The main way counts the belt once and then steps once per node: about 2n.',
      ],
      note: 'A round = one step for slow and one jump of two for fast.',
      scene: {
        kind: 'growth',
        headline: 'Hunt rounds for a belt of n numbers',
        rows: [
          { left: '5 numbers', right: '4 rounds' },
          { left: '1,000', right: '4,049 rounds' },
          { left: '1 million', right: '~9 million rounds' },
        ],
        mood: 'worried',
        footer: 'Take-the-front: about 2 million steps for 1 million.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One call per piece: hunt the middle with slow and fast, cut the link before it, hang it, then call again on the piece before the cut and the piece after the middle.',
      ],
      note: 'The cut ends the left piece just before the middle, so the left call’s own hunt stops at that nil.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\ntype ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc convertSortedLinkedListToBst(head *ListNode) *TreeNode {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tvar beforeMiddle *ListNode\n\tslow, fast := head, head\n\tfor fast != nil && fast.Next != nil {\n\t\tbeforeMiddle = slow\n\t\tslow = slow.Next\n\t\tfast = fast.Next.Next\n\t}\n\tif beforeMiddle != nil {\n\t\tbeforeMiddle.Next = nil\n\t}\n\troot := &TreeNode{Val: slow.Val}\n\tif slow != head {\n\t\troot.Left = convertSortedLinkedListToBst(head)\n\t}\n\troot.Right = convertSortedLinkedListToBst(slow.Next)\n\treturn root\n}\n',
        notes: [
          {
            match: 'if head == nil {',
            note: 'nothing on this piece?',
            tone: 'red',
            role: 'guard',
            why: 'Right pieces after the last number are empty; they must stop the recursion.',
          },
          {
            match: 'return nil',
            note: 'empty piece: nil',
            tone: 'red',
            role: 'result',
            why: 'An empty piece of belt hangs nothing, so that side of the node stays empty.',
          },
          {
            match: 'var beforeMiddle *ListNode',
            note: 'the number just before the middle',
            tone: 'purple',
            role: 'setup',
            why: 'A list can’t step backwards, so the cut point has to be remembered on the way.',
          },
          {
            match: 'slow, fast := head, head',
            note: 'both fingers start at the front',
            tone: 'blue',
            role: 'setup',
            why: 'A linked list has no index to jump to, so the middle must be hunted by stepping.',
          },
          {
            match: 'for fast != nil && fast.Next != nil {',
            note: 'fast can still jump two',
            tone: 'orange',
            role: 'loop',
            why: 'When fast runs out of room, slow has gone half as far: the middle. Here 2 rounds land on 0.',
          },
          {
            match: 'beforeMiddle = slow',
            note: 'remember the number before slow',
            tone: 'purple',
            role: 'update',
            why: 'After the loop it points one step behind slow, exactly where the belt must be cut.',
          },
          {
            match: 'slow = slow.Next',
            note: 'slow steps one',
            tone: 'blue',
            role: 'move',
            why: 'Slow moves at half speed, so it ends in the middle.',
          },
          {
            match: 'fast = fast.Next.Next',
            note: 'fast jumps two; slow stepped one',
            tone: 'orange',
            role: 'move',
            why: 'Fast reaches the end twice as quickly, which is what places slow in the middle.',
          },
          {
            match: 'if beforeMiddle != nil {',
            note: 'something before the middle?',
            tone: 'yellow',
            role: 'guard',
            why: 'In a one-number piece the loop never ran, so there is nothing to cut.',
          },
          {
            match: 'beforeMiddle.Next = nil',
            note: 'cut the belt before the middle',
            tone: 'red',
            role: 'move',
            why: 'The cut ends the left piece so its own hunt stops there; the price is that the input list breaks.',
          },
          {
            match: 'root := &TreeNode{Val: slow.Val}',
            note: 'hang the middle on top',
            tone: 'green',
            role: 'setup',
            why: 'The middle number splits the piece evenly, which keeps the tree balanced.',
          },
          {
            match: 'if slow != head {',
            note: 'a 1-number piece has no left side',
            tone: 'yellow',
            role: 'guard',
            why: 'Without this check, a piece like -10 alone would hand itself to itself forever.',
          },
          {
            match: 'root.Left = convertSortedLinkedListToBst(head)',
            note: 'left piece: head up to the cut',
            tone: 'blue',
            role: 'recurse',
            why: 'The smaller numbers end at the cut, so they build the left side. Each level hunts again: n log n.',
          },
          {
            match: 'root.Right = convertSortedLinkedListToBst(slow.Next)',
            note: 'right piece: after the middle',
            tone: 'purple',
            role: 'recurse',
            why: 'The link after the middle was never cut, so 0.Next still leads to 5 → 9.',
          },
          {
            match: 'return root',
            note: 'this piece’s tree',
            tone: 'green',
            role: 'result',
            why: 'The first call returns node 0 with both sides built.',
          },
        ],
        cost: {
          time: 'a middle hunt at every level of the tree → O(n log n)',
          space: 'n tree nodes; the calls go only log n deep → O(n)',
        },
      },
    },
  ],
};

export default spec;
