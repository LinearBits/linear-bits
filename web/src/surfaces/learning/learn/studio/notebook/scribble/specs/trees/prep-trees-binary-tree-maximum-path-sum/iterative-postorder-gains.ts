import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [-10, 9, 20, null, null, 15, -7] → 35 (the path 15 – 20).
 * Instrumented Go (stack bottom → top; ✓ = a card with done = true):
 *   start best = root.Val = -10            [ -10 ]
 *   pop -10, open → push -10✓, 20, 9       [ -10✓ 20 9 ]
 *   pop 9, open → push 9✓, nil, nil        [ -10✓ 20 9✓ nil nil ]
 *   pop nil, pop nil (skipped)             [ -10✓ 20 9✓ ]
 *   pop 9✓: gains 0, 0 → bend 9 > -10 → best 9; gains[9] = 9          [ -10✓ 20 ]
 *   pop 20, open → push 20✓, -7, 15        [ -10✓ 20✓ -7 15 ]
 *   pop 15, open → push 15✓, nil, nil; skip both nils
 *   pop 15✓: 0, 0 → bend 15 > 9 → best 15; gains[15] = 15             [ -10✓ 20✓ -7 ]
 *   pop -7, open → push -7✓, nil, nil; skip both nils
 *   pop -7✓: 0, 0 → bend -7, best stays 15; gains[-7] = -7            [ -10✓ 20✓ ]
 *   pop 20✓: map 15, -7 → 15, 0 → bend 35 > 15 → best 35; gains[20] = 35   [ -10✓ ]
 *   pop -10✓: map 9, 35 → bend 34, best stays 35; gains[-10] = 25          [ ]
 *   maxPathSum = 35.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '-10', x: 50, y: 6 },
    { id: '9', x: 26, y: 42 },
    { id: '20', x: 74, y: 42 },
    { id: '15', x: 60, y: 80 },
    { id: '-7', x: 88, y: 80 },
  ],
  edges: [
    { from: '-10', to: '9' },
    { from: '-10', to: '20' },
    { from: '20', to: '15' },
    { from: '20', to: '-7' },
  ],
};

/**
 * Finished rooms green (red if their gain is negative), tagged with the gain in the map;
 * opened rooms (a ✓ card waits on the pile) a light green wash; unopened cards on the pile yellow;
 * the room just popped orange.
 */
function pile(
  gains: Record<string, string>,
  opened: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of opened) nodes[id] = 'visited';
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  for (const id of Object.keys(gains)) {
    nodes[id] = 'done';
    tones[id] = gains[id]?.includes('-') ? 'red' : 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: gains };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-maximum-path-sum',
  solution: {
    approachId: 'iterative-postorder-gains',
    label: 'Iterative postorder gains',
    file: 'variants/iterative-postorder-gains.go',
  },
  title: 'Max Path Sum with your own pile',
  kicker: 'Same coin rooms, but you keep the to-do pile: open each room, then finish it',
  steps: [
    {
      id: 'story',
      label: 'Coins and tolls',
      title: 'The richest walk through the tree',
      tone: 'teal',
      body: [
        'Five rooms hang in a tree. Rooms with a plus number hold [[green|coins]]; rooms with a minus number charge a [[red|toll]].',
        'Walk along the ladders, never entering a room twice, and add up the numbers. The walk can start and end in **any** room, but needs at least one. What is the best total?',
      ],
      note: 'The walk does not have to touch the top room at all.',
      scene: {
        kind: 'story',
        headline: 'Tree [-10, 9, 20, -, -, 15, -7]',
        props: [
          { icon: 'coin', label: 'Coin rooms', sub: '9, 20, 15', tone: 'green', badge: '+' },
          { icon: 'lock', label: 'Toll rooms', sub: '-10, -7', tone: 'red', badge: '−' },
          { icon: 'trophy', label: 'Best walk', sub: 'biggest total', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: no recursion, a pile of to-do cards instead.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Let dfs recurse, or keep your own pile?',
      tone: 'pink',
      body: [
        'The main way is a dfs that calls itself: children first, then the room. The computer quietly keeps the pile of half-done calls.',
        'This way keeps that pile by hand: a [[yellow|stack of cards]]. Each room’s gain goes in a [[green|map]] so its parent can look it up later. A very tall tree can’t overflow the call pile, but the map holds one number per room.',
      ],
      note: 'Same rooms in the same order, same numbers, same answer.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to go children-first',
        cards: [
          {
            title: 'Recursive dfs',
            lines: ['dfs calls itself', 'returns the gain up', 'the main way'],
            value: 'O(h) pile',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'Own card pile',
            lines: ['a stack of to-do cards', 'open a room, then finish', 'gains kept in a map'],
            value: 'O(n) map',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Both visit every room once: O(n) time.',
      },
    },
    {
      id: 'bend',
      label: 'Bend or send up',
      title: 'Each room asks two questions',
      tone: 'orange',
      body: [
        'Each room needs one number from each child: the best **gain** of a walk that starts at that child and goes down. A negative gain is [[red|dropped]] (counted as 0).',
        'Then: **bend here** = me + left + right, a walk that turns at me. **Send up** = me + the bigger side, because a walk going on to my parent can only bring one arm.',
      ],
      note: 'The best bend seen anywhere is the answer. Send-up values go into the map for the parent.',
      scene: {
        ...tree,
        headline: 'Room 20 reads 15 and -7',
        frames: [
          {
            hint: '15’s best gain is 15. -7’s is -7: taking it only costs coins.',
            nodes: { '20': 'current', '15': 'done', '-7': 'done' },
            tones: { '20': 'orange', '15': 'green', '-7': 'red' },
            tags: { '15': '↑15', '-7': '↑-7' },
          },
          {
            hint: 'Drop the negative arm: -7 counts as 0. Bend at 20: 15 + 20 + 0 = 35.',
            nodes: { '20': 'current', '15': 'done', '-7': 'dim' },
            tones: { '20': 'orange', '15': 'green' },
            tags: { '15': '↑15', '-7': '→0', '20': '35' },
            edges: [
              { from: '20', to: '15', tone: 'green', style: 'bold' },
              { from: '20', to: '-7', tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'bend at 20', value: '15 + 20 + 0 = 35', tone: 'orange' }],
          },
          {
            hint: 'Send up to -10: only one arm can come along, the bigger one: 20 + 15 = 35.',
            nodes: { '20': 'current', '15': 'done', '-7': 'dim', '-10': 'frontier' },
            tones: { '20': 'orange', '15': 'green' },
            tags: { '15': '↑15', '20': '↑35' },
            edges: [
              { from: '20', to: '15', tone: 'green', style: 'bold' },
              { from: '-10', to: '20', tone: 'orange', style: 'bold' },
            ],
            board: [{ label: 'send up', value: '20 + 15 = 35', tone: 'orange' }],
            say: { text: 'bend → maybe the answer; send up → for the parent', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Two cards per room',
      title: 'Open a room now, finish it later',
      tone: 'yellow',
      body: [
        'A room can’t be finished until both children are. So each room meets the pile **twice**. The first time it is only **opened**: put it back marked ✓, then its right child, then its left child on top.',
        'The ✓ card sits under its children, so it comes off only after both are finished.',
      ],
      note: 'An empty child still gets a card, nil. Popping a nil card does nothing.',
      scene: {
        ...tree,
        headline: 'Opening the top room',
        frames: [
          {
            hint: 'The pile starts with one card: -10, not opened yet.',
            ...pile({}, [], ['-10'], null),
            strip: { label: 'stack', items: ['-10'] },
            board: [{ label: 'best', value: '-10 (the top room)', tone: 'pink' }],
          },
          {
            hint: 'Pop -10 and open it: push -10✓, then 20, then 9. 9 is on top, so it goes first.',
            ...pile({}, ['-10'], ['20', '9'], '-10'),
            edges: [
              { from: '-10', to: '9', tone: 'yellow' },
              { from: '-10', to: '20', tone: 'yellow' },
            ],
            strip: { label: 'stack', items: ['-10✓', '20', '9'] },
            board: [{ label: 'best', value: '-10', tone: 'pink' }],
            say: { text: 'open: push me✓, right, left', tone: 'yellow' },
          },
        ],
      },
    },
    {
      id: 'left-side',
      label: 'Room 9',
      title: 'Room 9: open, skip nils, finish',
      tone: 'green',
      body: [
        'Room 9 is opened the same way. Its children are empty, so two **nil** cards go on top and are thrown away.',
        'When 9✓ comes off, it reads its children’s gains from the map. They aren’t there, so both read **0**.',
      ],
      note: 'best started at the top room’s own value, -10, so any real bend can beat it.',
      scene: {
        ...tree,
        headline: 'Tags = gain written in the map',
        frames: [
          {
            hint: 'The pile after opening -10: 9 is on top.',
            ...pile({}, ['-10'], ['20', '9'], null),
            strip: { label: 'stack', items: ['-10✓', '20', '9'] },
            board: [{ label: 'best', value: '-10', tone: 'pink' }],
          },
          {
            hint: 'Pop 9 and open it: push 9✓ and its two empty children, nil and nil.',
            ...pile({}, ['-10', '9'], ['20'], '9'),
            strip: { label: 'stack', items: ['-10✓', '20', '9✓', 'nil', 'nil'] },
            board: [{ label: 'best', value: '-10', tone: 'pink' }],
          },
          {
            hint: 'Pop nil, pop nil: empty spots, skipped. 9✓ is on top now.',
            ...pile({}, ['-10', '9'], ['20'], null),
            strip: { label: 'stack', items: ['-10✓', '20', '9✓'] },
            board: [{ label: 'best', value: '-10', tone: 'pink' }],
          },
          {
            hint: 'Pop 9✓: no gains in the map, so 0 and 0. Bend 9 beats -10: best = 9. gains[9] = 9.',
            ...pile({ '9': '↑9' }, ['-10'], ['20'], '9'),
            strip: { label: 'stack', items: ['-10✓', '20'] },
            board: [
              { label: 'bend', value: '9 + 0 + 0 = 9' },
              { label: 'best', value: '9', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'right-side',
      label: 'Room 20, then the top',
      title: 'Room 20’s side, then the top room',
      tone: 'blue',
      body: [
        'Room 20 is opened: -7 goes on the pile, then 15 on top, so 15 is handled first. Each is opened and finished before [[orange|20✓]] comes off.',
        'Last of all, -10✓ comes off. Both its sides are in the map now.',
      ],
      note: 'A negative gain still goes into the map. The parent is the one that drops it to 0.',
      scene: {
        ...tree,
        headline: 'Tags = gain written in the map',
        frames: [
          {
            hint: 'Room 9 is finished. 20 is on top of the pile.',
            ...pile({ '9': '↑9' }, ['-10'], ['20'], null),
            strip: { label: 'stack', items: ['-10✓', '20'] },
            board: [{ label: 'best', value: '9', tone: 'pink' }],
          },
          {
            hint: 'Pop 20 and open it: push 20✓, then -7, then 15 on top.',
            ...pile({ '9': '↑9' }, ['-10', '20'], ['-7', '15'], '20'),
            strip: { label: 'stack', items: ['-10✓', '20✓', '-7', '15'] },
            board: [{ label: 'best', value: '9', tone: 'pink' }],
          },
          {
            hint: 'Pop 15 and open it: push 15✓, nil, nil.',
            ...pile({ '9': '↑9' }, ['-10', '20', '15'], ['-7'], '15'),
            strip: { label: 'stack', items: ['-10✓', '20✓', '-7', '15✓', 'nil', 'nil'] },
            board: [{ label: 'best', value: '9', tone: 'pink' }],
          },
          {
            hint: 'Skip both nils. Pop 15✓: bend 15 beats 9, so best = 15. gains[15] = 15.',
            ...pile({ '9': '↑9', '15': '↑15' }, ['-10', '20'], ['-7'], '15'),
            strip: { label: 'stack', items: ['-10✓', '20✓', '-7'] },
            board: [
              { label: 'bend', value: '15 + 0 + 0 = 15' },
              { label: 'best', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop -7 and open it: push -7✓, nil, nil.',
            ...pile({ '9': '↑9', '15': '↑15' }, ['-10', '20', '-7'], [], '-7'),
            strip: { label: 'stack', items: ['-10✓', '20✓', '-7✓', 'nil', 'nil'] },
            board: [{ label: 'best', value: '15', tone: 'pink' }],
          },
          {
            hint: 'Skip both nils. Pop -7✓: bend -7 loses to 15. gains[-7] = -7 still goes in the map.',
            ...pile({ '9': '↑9', '15': '↑15', '-7': '↑-7' }, ['-10', '20'], [], '-7'),
            strip: { label: 'stack', items: ['-10✓', '20✓'] },
            board: [
              { label: 'bend', value: '-7 + 0 + 0 = -7' },
              { label: 'best', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 20✓: the map says 15 and -7. Drop -7 to 0. Bend 35 beats 15: best = 35.',
            ...pile({ '9': '↑9', '15': '↑15', '-7': '↑-7', '20': '↑35' }, ['-10'], [], '20'),
            edges: [
              { from: '20', to: '15', tone: 'green', style: 'bold' },
              { from: '20', to: '-7', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['-10✓'] },
            board: [
              { label: 'bend', value: '20 + 15 + 0 = 35' },
              { label: 'gains[20]', value: '20 + 15 = 35', tone: 'green' },
              { label: 'best', value: '35', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop -10✓: the map says 9 and 35. Bend -10 + 9 + 35 = 34, less than 35. The pile is empty.',
            ...pile(
              { '9': '↑9', '15': '↑15', '-7': '↑-7', '20': '↑35', '-10': '↑25' },
              [],
              [],
              '-10',
            ),
            edges: [
              { from: '-10', to: '9', tone: 'orange' },
              { from: '-10', to: '20', tone: 'orange' },
            ],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'bend', value: '-10 + 9 + 35 = 34' },
              { label: 'best', value: '35', tone: 'pink' },
            ],
            say: { text: 'the -10 toll costs more than room 9 brings', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The best walk: 15 – 20',
      tone: 'pink',
      body: [
        'The best total is [[pink|35]]: walk from room 15 up to room 20 and stop. It never touches the top room — the same answer the main way finds.',
        'Going on through -10 to 9 would give 34: paying the 10-coin toll to collect 9 coins is a bad deal.',
      ],
      note: 'maxPathSum([-10, 9, 20, null, null, 15, -7]) → 35.',
      scene: {
        ...tree,
        headline: '15 + 20 = 35',
        frames: [
          {
            hint: 'The winning bend happened when 20✓ came off the pile, with only its left arm.',
            nodes: { '15': 'done', '20': 'done', '-10': 'dim', '9': 'dim', '-7': 'dim' },
            tones: { '15': 'pink', '20': 'pink' },
            edges: [{ from: '20', to: '15', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'answer', value: '35', tone: 'pink' },
              { label: 'via the top', value: '34', tone: 'red' },
            ],
            say: { text: 'best walk: 15 → 20', tone: 'pink' },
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
        'A frame is a card: a room and whether it was opened. The loop pops one card at a time: nil is skipped, a closed card is opened, a ✓ card is finished.',
      ],
      note: 'Reading a missing key from a Go map gives 0, so empty children need no special case.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc maxPathSum(root *TreeNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\ttype frame struct {\n\t\tnode *TreeNode\n\t\tdone bool\n\t}\n\tbest := root.Val\n\tgains := map[*TreeNode]int{}\n\tstack := []frame{{root, false}}\n\tfor len(stack) > 0 {\n\t\tf := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif f.node == nil {\n\t\t\tcontinue\n\t\t}\n\t\tif !f.done {\n\t\t\tstack = append(stack, frame{f.node, true}, frame{f.node.Right, false}, frame{f.node.Left, false})\n\t\t\tcontinue\n\t\t}\n\t\tleft, right := gains[f.node.Left], gains[f.node.Right]\n\t\tif left < 0 {\n\t\t\tleft = 0\n\t\t}\n\t\tif right < 0 {\n\t\t\tright = 0\n\t\t}\n\t\tif f.node.Val+left+right > best {\n\t\t\tbest = f.node.Val + left + right\n\t\t}\n\t\tif left > right {\n\t\t\tgains[f.node] = f.node.Val + left\n\t\t} else {\n\t\t\tgains[f.node] = f.node.Val + right\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no rooms: answer 0',
            tone: 'teal',
            role: 'guard',
            why: 'An empty tree has no root.Val to start best with, so it is answered before the pile is built.',
          },
          {
            match: 'return 0',
            note: 'nothing to walk',
            tone: 'teal',
            role: 'result',
            why: 'The walk needs at least one room; with none, 0 is returned straight away.',
          },
          {
            match: 'best := root.Val',
            note: 'best bend so far: the top room, -10',
            tone: 'pink',
            role: 'setup',
            why: 'Starting at a real room’s value, not 0, keeps an all-toll tree honest: its best walk is still negative.',
          },
          {
            match: 'gains := map[*TreeNode]int{}',
            note: 'each finished room’s gain',
            tone: 'green',
            role: 'setup',
            why: 'Without recursion there is no return value to carry a gain up, so the map holds it for the parent.',
          },
          {
            match: 'stack := []frame{{root, false}}',
            note: 'one card to start: -10, not opened',
            tone: 'yellow',
            role: 'setup',
            why: 'The hand-kept pile replaces the call stack the recursive dfs would use.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until the pile is empty',
            tone: 'yellow',
            role: 'loop',
            why: 'Every room is opened once and finished once; when no cards are left, every bend has been tried.',
          },
          {
            match: 'f := stack[len(stack)-1]',
            note: 'look at the top card…',
            tone: 'yellow',
            role: 'lookup',
            why: 'The top card is always the most recent one pushed, so children are handled before the ✓ card under them.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: '…and take it off',
            tone: 'yellow',
            role: 'pop',
            why: 'Shrinking the slice drops the top card without copying the rest of the pile.',
          },
          {
            match: 'if f.node == nil {',
            note: 'a nil card: skip it',
            tone: 'teal',
            role: 'guard',
            why: 'Empty children are pushed without a check, so they are thrown away here instead.',
          },
          {
            match: 'continue',
            note: 'next card',
            tone: 'teal',
            role: 'guard',
            why: 'An empty spot has no gain to compute; its parent will read 0 from the map.',
          },
          {
            match: 'if !f.done {',
            note: 'first time: open the room',
            tone: 'yellow',
            role: 'branch',
            why: 'A room can’t be finished before its children, so the first visit only schedules work.',
          },
          {
            match: 'stack = append(stack, frame{f.node, true}',
            note: 'push me✓, then right, then left',
            tone: 'yellow',
            role: 'push',
            why: 'The ✓ card goes under both children, so it comes off only after their gains are in the map.',
          },
          {
            match: 'continue',
            note: 'children go first',
            tone: 'yellow',
            role: 'guard',
            why: 'Opening is all this card does; the children on top are popped next.',
          },
          {
            match: 'left, right := gains[f.node.Left], gains[f.node.Right]',
            note: 'children’s gains; missing → 0',
            tone: 'green',
            role: 'lookup',
            why: 'A Go map gives 0 for a missing key, so nil children need no special case here.',
          },
          {
            match: 'if left < 0 {',
            note: 'left arm losing coins?',
            tone: 'red',
            role: 'compare',
            why: 'A negative arm only lowers the total, so the walk is better off not going that way.',
          },
          {
            match: 'left = 0',
            note: 'drop it',
            tone: 'red',
            role: 'update',
            why: 'Counting the arm as 0 means "don’t walk down there".',
          },
          {
            match: 'if right < 0 {',
            note: 'right arm losing coins?',
            tone: 'red',
            role: 'compare',
            why: 'Same rule for the right side: room 20 sees -7 here and refuses it.',
          },
          {
            match: 'right = 0',
            note: 'drop a negative arm, like -7',
            tone: 'red',
            role: 'update',
            why: 'With -7 dropped, room 20’s bend is 20 + 15 + 0.',
          },
          {
            match: 'if f.node.Val+left+right > best {',
            note: 'bend here: 20 + 15 + 0 = 35',
            tone: 'orange',
            role: 'compare',
            why: 'A walk that turns at this room can use both arms; it is checked against the best seen anywhere.',
          },
          {
            match: 'best = f.node.Val + left + right',
            note: 'a new best walk',
            tone: 'pink',
            role: 'update',
            why: 'Best climbs -10 → 9 → 15 → 35 as rooms are finished.',
          },
          {
            match: 'if left > right {',
            note: 'which arm is richer?',
            tone: 'green',
            role: 'compare',
            why: 'A walk going on up to the parent can only bring one arm, so it keeps the bigger one.',
          },
          {
            match: 'gains[f.node] = f.node.Val + left',
            note: 'send up the bigger arm',
            tone: 'green',
            role: 'store',
            why: 'Storing the gain in the map is how this room “returns” it to its parent, which is popped later.',
          },
          {
            match: 'gains[f.node] = f.node.Val + right',
            note: 'or me + the right arm',
            tone: 'green',
            role: 'store',
            why: 'Room 20 stores 20 + 15 = 35 here, ready for -10 to read.',
          },
          {
            match: 'return best',
            note: 'the best bend anywhere: 35',
            tone: 'pink',
            role: 'result',
            why: 'Every room has been finished, so best holds the richest walk: 15 – 20.',
          },
        ],
        cost: {
          time: 'each room opened once and finished once → O(n)',
          space: 'the card pile and the gains map → O(n)',
        },
      },
    },
  ],
};

export default spec;
