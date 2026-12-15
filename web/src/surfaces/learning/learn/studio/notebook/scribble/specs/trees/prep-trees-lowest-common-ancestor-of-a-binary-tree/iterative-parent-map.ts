import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p = node 6, q = node 4 → node 5
 * (same as the main explainer).
 * Instrumented variant (stack: push Right, then Left, so Left is popped first):
 *   start stack [3], book {3: nil}
 *   pop 3: push 1, 5            book +1→3, +5→3   stack [1 5]
 *   pop 5: push 2, 6            book +2→5, +6→5   stack [1 2 6]
 *   pop 6: it is p, seen p      no kids           stack [1 2]
 *   pop 2: push 4, 7            book +4→2, +7→2   stack [1 4 7]
 *   pop 7: no kids                                stack [1 4]
 *   pop 4: it is q, seen q → both seen, loop stops stack [1]  (book: 7 entries; 0, 8 never written)
 *   mark p's line: 6, 5, 3 (parent of 3 is nil)
 *   climb from q: 4 not marked → 2 not marked → 5 marked → return 5
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '3', x: 50, y: 5 },
    { id: '5', x: 26, y: 32 },
    { id: '1', x: 74, y: 32 },
    { id: '6', x: 12, y: 60 },
    { id: '2', x: 38, y: 60 },
    { id: '0', x: 62, y: 60 },
    { id: '8', x: 88, y: 60 },
    { id: '7', x: 28, y: 90 },
    { id: '4', x: 50, y: 90 },
  ],
  edges: [
    { from: '3', to: '5' },
    { from: '3', to: '1' },
    { from: '5', to: '6' },
    { from: '5', to: '2' },
    { from: '1', to: '0' },
    { from: '1', to: '8' },
    { from: '2', to: '7' },
    { from: '2', to: '4' },
  ],
};

/** The parent book once the search stops: 7 entries, written as tags. */
const BOOK: Record<string, string> = {
  '3': '↑nil',
  '1': '↑3',
  '5': '↑3',
  '2': '↑5',
  '6': '↑5',
  '4': '↑2',
  '7': '↑2',
};

const book = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, BOOK[id] ?? '']));

/** Popped people visited (p blue, q purple once met), stacked people dashed, the one popped now orange. */
function search(
  popped: string[],
  now: string | null,
  stacked: string[],
  written: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of stacked) nodes[id] = 'frontier';
  for (const id of popped) nodes[id] = 'visited';
  if (popped.includes('6')) {
    nodes['6'] = 'done';
    tones['6'] = 'blue';
  }
  if (popped.includes('4')) {
    nodes['4'] = 'done';
    tones['4'] = 'purple';
  }
  if (now) {
    nodes[now] = 'current';
    if (!tones[now]) tones[now] = 'orange';
  }
  return { nodes, tones, tags: book(...written) };
}

/** p's marked line blue, q's climb purple; the meeting person pink. */
function climb(
  marked: string[],
  climbed: string[],
  now: string,
  meet = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {
    '1': 'dim',
    '0': 'dim',
    '8': 'dim',
    '7': 'dim',
  };
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of marked) {
    nodes[id] = 'done';
    tones[id] = 'blue';
  }
  for (const id of climbed) {
    nodes[id] = 'visited';
    tones[id] = 'purple';
  }
  nodes[now] = 'current';
  tones[now] = meet ? 'pink' : (tones[now] ?? 'orange');
  return { nodes, tones, tags: book('3', '5', '6', '2', '4') };
}

const stack = (...items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree',
  solution: {
    approachId: 'iterative-parent-map',
    label: 'Iterative parent map',
    file: 'variants/iterative.go',
  },
  title: 'LCA with a parent book',
  kicker: 'Write down everyone’s parent, mark one relative’s line, climb from the other',
  steps: [
    {
      id: 'story',
      label: 'Family tree',
      title: 'The nearest shared ancestor',
      tone: 'teal',
      body: [
        'A family tree of 9 people, each with at most two kids. Person [[blue|6]] and person [[purple|4]] want to find the **lowest** person who has both of them in their family below.',
        'That person is their lowest common ancestor (LCA). A person counts as part of their own family, so the LCA could even be 6 or 4.',
      ],
      note: 'p and q are two different people, and both are in the tree.',
      scene: {
        kind: 'story',
        headline: 'Tree [3, 5, 1, 6, 2, 0, 8, -, -, 7, 4]',
        props: [
          { icon: 'tree', label: 'Family tree', sub: '9 people', tone: 'teal', badge: '9' },
          { icon: 'person', label: 'p = 6', sub: 'one relative', tone: 'blue' },
          { icon: 'person', label: 'q = 4', sub: 'the other one', tone: 'purple' },
          { icon: 'crown', label: 'LCA = ?', sub: 'lowest shared', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write parents in a book, then climb up.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask the kids, or keep a parent book?',
      tone: 'pink',
      body: [
        'The main way asks every person what their family below holds, with a function that calls itself and hands answers up.',
        'This way **never calls itself**. A stack walks the tree and writes each kid’s [[orange|parent]] in a book, stopping as soon as p and q are both found. Then it climbs.',
      ],
      note: 'Both are O(n) time. The book can hold a line for every person, O(n) memory, where the main way only needs O(h) for its calls.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shared ancestor',
        cards: [
          {
            title: 'Recursive DFS',
            lines: ['ask each kid what it found', 'two finds meet = the LCA', 'the main way'],
            value: 'O(h) space',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Parent book',
            lines: [
              'write each kid’s parent',
              'mark p’s line to the top',
              'climb from q to a mark',
            ],
            value: 'O(n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the parent book.',
      },
    },
    {
      id: 'book-idea',
      label: 'The parent book',
      title: 'Nobody can climb without a parent',
      tone: 'orange',
      body: [
        'Each person only knows their **kids**, so nobody can climb up. Fix that first: walk the tree and write each kid’s parent in a [[orange|parent book]].',
        'Then two climbs: mark everyone on p’s line up to the top, and climb from q until you reach someone marked.',
      ],
      note: 'Tags ↑ are entries in the book: ↑5 means “my parent is 5”. The top person’s parent is nil.',
      scene: {
        ...tree,
        headline: 'Tags ↑ = what the parent book says',
        frames: [
          {
            hint: '4 wants to climb, but it only knows its own kids: none.',
            nodes: { '4': 'current' },
            tones: { '4': 'purple', '6': 'blue' },
            tags: { '4': '↑ ?' },
          },
          {
            hint: 'With the book, 4 can climb: 4 ↑ 2 ↑ 5 ↑ 3, and 3’s parent is nil.',
            nodes: { '4': 'current', '2': 'visited', '5': 'visited', '3': 'visited' },
            tones: { '4': 'purple', '6': 'blue' },
            tags: book('4', '2', '5', '3'),
            edges: [
              { from: '2', to: '4', tone: 'orange', style: 'bold' },
              { from: '5', to: '2', tone: 'orange', style: 'bold' },
              { from: '3', to: '5', tone: 'orange', style: 'bold' },
            ],
            say: { text: 'the book turns kid links into up links', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'write-book',
      label: 'Write the book',
      title: 'A stack walk writes every parent',
      tone: 'green',
      body: [
        'Pop a person off the stack. If it is p or q, tick it. Push the right kid, then the left kid, writing “my parent is you” for each. The left kid is on top, so it is popped first.',
        'Stop as soon as **both** p and q are ticked.',
      ],
      note: 'Orange = popped now, dashed = waiting on the stack, light green = already popped. Blue = p found, purple = q found.',
      scene: {
        ...tree,
        headline: 'Tags ↑ = entries written so far',
        frames: [
          {
            hint: 'Start: the stack holds the top person, 3. The book already says 3 has no parent.',
            ...search([], null, ['3'], ['3']),
            strip: stack('3'),
            board: [
              { label: 'found', value: 'none yet' },
              { label: 'book', value: '1 name' },
            ],
          },
          {
            hint: 'Pop 3: not p or q. Push its right kid 1, then its left kid 5. Both get ↑3.',
            ...search([], '3', ['1', '5'], ['3', '1', '5']),
            strip: stack('1', '5'),
            board: [
              { label: 'pop', value: '3' },
              { label: 'found', value: 'none yet' },
              { label: 'book', value: '3 names' },
            ],
          },
          {
            hint: 'Pop 5, the top of the stack. Push 2, then 6. Both get ↑5.',
            ...search(['3'], '5', ['1', '2', '6'], ['3', '1', '5', '2', '6']),
            strip: stack('1', '2', '6'),
            board: [
              { label: 'pop', value: '5' },
              { label: 'found', value: 'none yet' },
              { label: 'book', value: '5 names' },
            ],
          },
          {
            hint: 'Pop 6: it is p! Tick it. 6 has no kids, so nothing is pushed.',
            ...search(['3', '5'], '6', ['1', '2'], ['3', '1', '5', '2', '6']),
            tones: { '6': 'blue' },
            strip: stack('1', '2'),
            board: [
              { label: 'pop', value: '6' },
              { label: 'found', value: 'p = 6', tone: 'blue' },
              { label: 'book', value: '5 names' },
            ],
          },
          {
            hint: 'Pop 2: push 4, then 7. Both get ↑2.',
            ...search(['3', '5', '6'], '2', ['1', '4', '7'], Object.keys(BOOK)),
            strip: stack('1', '4', '7'),
            board: [
              { label: 'pop', value: '2' },
              { label: 'found', value: 'p = 6', tone: 'blue' },
              { label: 'book', value: '7 names' },
            ],
          },
          {
            hint: 'Pop 7: not p or q, and no kids.',
            ...search(['3', '5', '6', '2'], '7', ['1', '4'], Object.keys(BOOK)),
            strip: stack('1', '4'),
            board: [
              { label: 'pop', value: '7' },
              { label: 'found', value: 'p = 6', tone: 'blue' },
              { label: 'book', value: '7 names' },
            ],
          },
          {
            hint: 'Pop 4: it is q! Both are ticked, so the walk stops. 1 is still on the stack.',
            ...search(['3', '5', '6', '2', '7'], '4', ['1'], Object.keys(BOOK)),
            tones: { '6': 'blue', '4': 'purple' },
            strip: stack('1'),
            board: [
              { label: 'pop', value: '4' },
              { label: 'found', value: 'p and q', tone: 'purple' },
              { label: 'book', value: '7 names' },
            ],
            say: { text: '0 and 8 are never even written down', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'climb',
      label: 'Mark and climb',
      title: 'Mark p’s line, then climb from q',
      tone: 'purple',
      body: [
        'Start at p and follow the book upwards, marking everyone: 6, 5, 3. Above 3 the book says nil, so that loop ends.',
        'Now start at q and climb until you stand on someone [[pink|marked]]. Climbing from below, the first marked person is the lowest one both share.',
      ],
      note: 'Blue = marked (on p’s line). Purple = where q has climbed. Pink = the first marked person q reaches.',
      scene: {
        ...tree,
        headline: 'Blue = marked, purple = q’s climb',
        frames: [
          {
            hint: 'Mark p = 6. The book says 6’s parent is 5: step there.',
            ...climb(['6'], [], '6'),
            board: [{ label: 'marked', value: '6', tone: 'blue' }],
          },
          {
            hint: 'Mark 5. Its parent is 3: step there.',
            ...climb(['6', '5'], [], '5'),
            edges: [{ from: '5', to: '6', tone: 'blue', style: 'bold' }],
            board: [{ label: 'marked', value: '6, 5', tone: 'blue' }],
          },
          {
            hint: 'Mark 3. Its parent is nil, so p’s line is done.',
            ...climb(['6', '5', '3'], [], '3'),
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '3', to: '5', tone: 'blue', style: 'bold' },
            ],
            board: [{ label: 'marked', value: '6, 5, 3', tone: 'blue' }],
          },
          {
            hint: 'Now q = 4. Is 4 marked? No: climb to its parent, 2.',
            ...climb(['6', '5', '3'], [], '4'),
            tones: { '6': 'blue', '5': 'blue', '3': 'blue', '4': 'purple' },
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '3', to: '5', tone: 'blue', style: 'bold' },
            ],
            board: [
              { label: 'marked', value: '6, 5, 3', tone: 'blue' },
              { label: 'q at', value: '4: not marked', tone: 'purple' },
            ],
          },
          {
            hint: 'Is 2 marked? No: climb to its parent, 5.',
            ...climb(['6', '5', '3'], ['4'], '2'),
            tones: { '6': 'blue', '5': 'blue', '3': 'blue', '4': 'purple', '2': 'purple' },
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '3', to: '5', tone: 'blue', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'marked', value: '6, 5, 3', tone: 'blue' },
              { label: 'q at', value: '2: not marked', tone: 'purple' },
            ],
          },
          {
            hint: 'Is 5 marked? Yes! The loop stops and returns 5.',
            ...climb(['6', '3'], ['4', '2'], '5', true),
            tags: { '5': 'LCA' },
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '3', to: '5', tone: 'blue', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
              { from: '5', to: '2', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'marked', value: '6, 5, 3', tone: 'blue' },
              { label: 'q at', value: '5: marked!', tone: 'pink' },
              { label: 'answer', value: '5', tone: 'pink' },
            ],
            say: { text: 'first marked person from below → the LCA', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The LCA of 6 and 4 is 5',
      tone: 'pink',
      body: [
        '5 is the lowest person with both 6 and 4 in their family. 3 is marked too, but q’s climb reached 5 first, so 3 is never checked.',
        'The search stopped early: only 6 people were popped, and 0 and 8 were never written in the book.',
      ],
      note: 'lowestCommonAncestorIter(tree, 6, 4) → node 5.',
      scene: {
        ...tree,
        headline: '6 and 4 meet at 5',
        frames: [
          {
            hint: '6 ↑ 5 and 4 ↑ 2 ↑ 5. The first marked person q’s climb reaches is 5.',
            nodes: {
              '6': 'done',
              '4': 'done',
              '2': 'done',
              '5': 'current',
              '3': 'visited',
              '1': 'dim',
              '0': 'dim',
              '8': 'dim',
              '7': 'dim',
            },
            tones: { '6': 'blue', '4': 'purple', '2': 'purple', '5': 'pink' },
            edges: [
              { from: '5', to: '6', tone: 'blue', style: 'bold' },
              { from: '5', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
            ],
            tags: { '5': 'LCA' },
            board: [
              { label: 'LCA(6, 4)', value: '5', tone: 'pink' },
              { label: 'popped', value: '6 people' },
              { label: 'book', value: '7 names' },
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
        'Three loops. The first walks the tree with a stack, writing the parent book until both p and q are seen. The second marks p’s line. The third climbs from q to the first mark.',
      ],
      note: 'If p or q is missing from the tree, the search runs out of people and the code returns nil.',
      scene: {
        kind: 'code',
        code: 'func lowestCommonAncestorIter(root, p, q *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tparent := map[*TreeNode]*TreeNode{root: nil}\n\tseen := map[*TreeNode]bool{}\n\tstack := []*TreeNode{root}\n\tfor len(stack) > 0 && (!seen[p] || !seen[q]) {\n\t\tnode := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tif node == p || node == q {\n\t\t\tseen[node] = true\n\t\t}\n\t\tif node.Right != nil {\n\t\t\tparent[node.Right] = node\n\t\t\tstack = append(stack, node.Right)\n\t\t}\n\t\tif node.Left != nil {\n\t\t\tparent[node.Left] = node\n\t\t\tstack = append(stack, node.Left)\n\t\t}\n\t}\n\tif !seen[p] || !seen[q] {\n\t\treturn nil\n\t}\n\tancestors := map[*TreeNode]bool{}\n\tfor p != nil {\n\t\tancestors[p] = true\n\t\tp = parent[p]\n\t}\n\tfor !ancestors[q] {\n\t\tq = parent[q]\n\t}\n\treturn q\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no family tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no root there is nobody to push or write in the book.',
          },
          {
            match: 'return nil',
            note: 'no LCA',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree can’t hold p or q.',
          },
          {
            match: 'parent := map[*TreeNode]*TreeNode{root: nil}',
            note: 'the parent book: the top has none',
            tone: 'orange',
            role: 'setup',
            why: 'People only know their kids; the book adds the missing upward arrows, at up to O(n) memory.',
          },
          {
            match: 'seen := map[*TreeNode]bool{}',
            note: 'ticks for p and q',
            tone: 'purple',
            role: 'setup',
            why: 'Knowing when both are found lets the walk stop early.',
          },
          {
            match: 'stack := []*TreeNode{root}',
            note: 'the walk starts at the top',
            tone: 'blue',
            role: 'setup',
            why: 'An explicit stack replaces the main way’s recursive calls.',
          },
          {
            match: 'for len(stack) > 0 && (!seen[p] || !seen[q]) {',
            note: 'stop once both p and q are found',
            tone: 'green',
            role: 'loop',
            why: 'Once both are ticked their lines are in the book, so 0 and 8 never get written.',
          },
          {
            match: 'node := stack[len(stack)-1]',
            note: 'the person on top of the stack',
            tone: 'blue',
            role: 'lookup',
            why: 'The last person pushed comes off first, so the walk goes deep, left side first.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'blue',
            role: 'pop',
            why: 'Shrinking the slice drops the top without copying.',
          },
          {
            match: 'if node == p || node == q {',
            note: 'is this p or q?',
            tone: 'purple',
            role: 'compare',
            why: 'Compared as pointers: the very same person, not just the same number.',
          },
          {
            match: 'seen[node] = true',
            note: 'met p or q: tick it',
            tone: 'purple',
            role: 'store',
            why: '6 is ticked third, 4 sixth; then the loop stops.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a right kid?',
            tone: 'teal',
            role: 'guard',
            why: 'Only real kids get a line in the book.',
          },
          {
            match: 'parent[node.Right] = node',
            note: 'write the kid’s parent',
            tone: 'teal',
            role: 'store',
            why: 'Now the right kid can climb up to this person later.',
          },
          {
            match: 'stack = append(stack, node.Right)',
            note: 'right waits underneath',
            tone: 'teal',
            role: 'push',
            why: 'Pushed first, so it comes off after the left side.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a left kid?',
            tone: 'blue',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'parent[node.Left] = node',
            note: 'write its parent too',
            tone: 'blue',
            role: 'store',
            why: '5 gets “my parent is 3”, 6 gets “my parent is 5”.',
          },
          {
            match: 'stack = append(stack, node.Left)',
            note: 'left pushed last, so popped first',
            tone: 'blue',
            role: 'push',
            why: 'Left on top keeps the same order the recursive walk would visit.',
          },
          {
            match: 'if !seen[p] || !seen[q] {',
            note: 'one of them missing?',
            tone: 'red',
            role: 'guard',
            why: 'If the walk ran out without both ticks, the climbs below would fall off the book.',
          },
          {
            match: 'return nil',
            note: 'not both in the tree',
            tone: 'red',
            role: 'result',
            why: 'No shared ancestor can be named.',
          },
          {
            match: 'ancestors := map[*TreeNode]bool{}',
            note: 'marks for p’s line',
            tone: 'blue',
            role: 'setup',
            why: 'A set gives a one-step check for each person q climbs past.',
          },
          {
            match: 'for p != nil {',
            note: 'climb from p to the top',
            tone: 'blue',
            role: 'loop',
            why: 'The book says nil above 3, which ends the climb.',
          },
          {
            match: 'ancestors[p] = true',
            note: 'mark p’s line up to the top',
            tone: 'blue',
            role: 'store',
            why: 'p is marked too, because a person counts as their own ancestor.',
          },
          {
            match: 'p = parent[p]',
            note: 'one step up the book',
            tone: 'blue',
            role: 'move',
            why: '6 → 5 → 3 → nil.',
          },
          {
            match: 'for !ancestors[q] {',
            note: 'climb from q until a mark',
            tone: 'purple',
            role: 'loop',
            why: 'From below, the first marked person is the lowest one both share.',
          },
          {
            match: 'q = parent[q]',
            note: 'one step up',
            tone: 'purple',
            role: 'move',
            why: '4 → 2 → 5, and 5 is marked.',
          },
          {
            match: 'return q',
            note: 'first marked person: the LCA',
            tone: 'pink',
            role: 'result',
            why: '5 is returned; 3 is marked too but never reached.',
          },
        ],
        cost: {
          time: 'each person popped at most once → O(n)',
          space: 'the parent book, stack and marks → O(n)',
        },
      },
    },
  ],
};

export default spec;
