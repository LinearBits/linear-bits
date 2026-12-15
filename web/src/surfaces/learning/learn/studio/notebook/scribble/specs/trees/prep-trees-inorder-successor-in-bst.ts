import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the BST [5, 3, 6, 2, 4, null, null, 1], p = 3 → 4.
 * (5 on top; 3 left, 6 right; 2 and 4 under 3; 1 is 2's left child.)
 * Instrumented catalog solution:
 *   p = 3:
 *     cur 5: 3 < 5  → res = 5, go left → 3
 *     cur 3: 3 >= 3 → go right → 4
 *     cur 4: 3 < 4  → res = 4, go left → nil
 *     result 4
 *   p = 4 (successor is an ancestor):
 *     cur 5: 4 < 5  → res = 5, go left → 3
 *     cur 3: 4 >= 3 → go right → 4
 *     cur 4: 4 >= 4 → go right → nil
 *     result 5
 *   p = 6 → cur 5 right → cur 6 right → nil, result nil (6 is the largest).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 4 },
    { id: '3', x: 28, y: 32 },
    { id: '6', x: 74, y: 32 },
    { id: '2', x: 14, y: 60 },
    { id: '4', x: 42, y: 60 },
    { id: '1', x: 6, y: 88 },
  ],
  edges: [
    { from: '5', to: '3' },
    { from: '5', to: '6' },
    { from: '3', to: '2' },
    { from: '3', to: '4' },
    { from: '2', to: '1' },
  ],
};

/** p in blue, the saved candidate pink, the current node orange, passed nodes visited. */
function look(
  p: string,
  res: string | null,
  cur: string | null,
  passed: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of passed) nodes[id] = 'visited';
  tones[p] = 'blue';
  tags[p] = 'p';
  if (res) {
    nodes[res] = 'done';
    tones[res] = 'pink';
    tags[res] = res === p ? 'p' : 'res';
  }
  if (cur) {
    nodes[cur] = 'current';
    tones[cur] = 'orange';
    tags[cur] = cur === p ? 'p,cur' : cur === res ? 'res' : 'cur';
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-inorder-successor-in-bst',
  title: 'How Inorder Successor works',
  kicker: 'You hold ticket 3. Who in the number tree is next in line?',
  steps: [
    {
      id: 'story',
      label: 'Next in line',
      title: 'Who comes right after you?',
      tone: 'teal',
      body: [
        'Six ticket holders stand on a **search tree**: everyone down-left of a person has a smaller ticket, everyone down-right a bigger one.',
        'You hold ticket [[blue|3]]. Find the person whose ticket is the [[pink|smallest one bigger than 3]]. That is your successor. If nobody is bigger, the answer is nobody (nil).',
      ],
      note: 'All tickets are different, so there is never a tie.',
      scene: {
        kind: 'story',
        headline: 'BST [5, 3, 6, 2, 4, -, -, 1], p = 3',
        props: [
          { icon: 'ticket', label: 'You: ticket 3', sub: 'that is p', tone: 'blue', badge: '3' },
          { icon: 'tree', label: 'Search tree', sub: 'left <, right >', tone: 'green' },
          { icon: 'flag', label: 'Successor', sub: 'next bigger ticket', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'stands in', tone: 'faint' },
          { from: 1, to: 2, label: 'find', tone: 'faint', dashed: true },
        ],
        footer: 'Sorted, the tickets are 1 2 3 4 5 6: the one after 3 is 4.',
      },
    },
    {
      id: 'list-all',
      label: 'Line everyone up?',
      title: 'Line everyone up in order?',
      tone: 'pink',
      body: [
        'Easy way: visit every person in sorted order (an in-order walk), find 3, and take the next one: 4.',
        'That visits the **whole** tree. But a search tree tells you which way to go at every person, like a signpost. One trip down is enough.',
      ],
      note: 'A trip down takes about as many steps as the tree is tall (h), not n.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the next ticket',
        cards: [
          {
            title: 'Line up all',
            lines: ['in-order: 1 2 3 4 5 6', 'find 3, take the next', 'visits all n people'],
            value: 'O(n)',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'One trip down',
            lines: ['follow the signposts', 'remember a candidate', 'about h steps'],
            value: 'O(h)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'In a balanced tree of a million people, h is only about 20.',
      },
    },
    {
      id: 'idea',
      label: 'The signpost rule',
      title: 'Bigger? Remember it, then go left',
      tone: 'orange',
      body: [
        'At each person, compare: is their ticket **bigger** than 3? Then they could be the answer. [[pink|Remember them]], and go left to look for someone bigger than 3 but smaller than them.',
        'Not bigger (smaller or equal)? Then the answer is to the [[orange|right]]. Go right, keep the old candidate.',
      ],
      note: 'Each new candidate is smaller than the last one, so the last one saved is the closest.',
      scene: {
        kind: 'cards',
        headline: 'At each person, compare with p = 3',
        cards: [
          {
            title: 'Ticket > p',
            lines: ['could be the answer', 'save it as res', 'go left: closer?'],
            value: 'save, ←',
            tone: 'pink',
            icon: 'flag',
          },
          {
            title: 'Ticket ≤ p',
            lines: ['too small to be it', 'keep the old res', 'go right: bigger'],
            value: '→',
            tone: 'orange',
            icon: 'stairs',
          },
        ],
        footer: 'Fall off the tree and res is the answer.',
      },
    },
    {
      id: 'walk',
      label: 'Walk for p = 3',
      title: 'One trip down for ticket 3',
      tone: 'green',
      body: [
        'Start at the top with no candidate. At each stop apply the rule, then step left or right. Stop when you step off the tree.',
        'Blue is you (p = 3). Pink is the [[pink|candidate res]] saved so far. Orange is where you stand.',
      ],
      note: 'You pass through your own spot (3) on the way: 3 is not bigger than 3, so go right.',
      scene: {
        ...tree,
        headline: 'p = 3: find the smallest ticket > 3',
        frames: [
          {
            hint: 'Start at the top, 5. No candidate yet.',
            ...look('3', null, '5', []),
            board: [
              { label: 'cur', value: '5' },
              { label: 'res', value: 'nil' },
            ],
          },
          {
            hint: '3 < 5: 5 could be the answer. Save res = 5 and go left to 3.',
            ...look('3', '5', '5', []),
            edges: [{ from: '5', to: '3', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'check', value: '3 < 5 → save' },
              { label: 'res', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'At 3 (that’s you): 3 < 3? No. Too small: go right to 4.',
            ...look('3', '5', '3', []),
            edges: [
              { from: '5', to: '3', tone: 'faint', style: 'bold' },
              { from: '3', to: '4', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'check', value: '3 < 3? no → right' },
              { label: 'res', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'At 4: 3 < 4, a closer candidate! Save res = 4 and go left: nobody there.',
            ...look('3', '4', null, ['5', '3']),
            edges: [
              { from: '5', to: '3', tone: 'faint', style: 'bold' },
              { from: '3', to: '4', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'check', value: '3 < 4 → save' },
              { label: 'res', value: '5 → 4', tone: 'pink' },
            ],
            say: { text: 'fell off the tree: res is the answer', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk-ancestor',
      label: 'Walk for p = 4',
      title: 'When the answer is above you',
      tone: 'purple',
      body: [
        'Try ticket 4. It has nobody below it, so its successor must be **above**. The saved candidate handles that.',
        'The trip saves [[pink|5]] at the top, then only goes right. Nothing replaces 5, so 5 is the answer.',
      ],
      note: 'This is why we remember res instead of only looking below p.',
      scene: {
        ...tree,
        headline: 'p = 4: find the smallest ticket > 4',
        frames: [
          {
            hint: 'Start at the top, 5. 4 < 5: save res = 5, go left.',
            ...look('4', '5', '5', []),
            edges: [{ from: '5', to: '3', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'check', value: '4 < 5 → save' },
              { label: 'res', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'At 3: 4 < 3? No. Go right to 4.',
            ...look('4', '5', '3', []),
            edges: [
              { from: '5', to: '3', tone: 'faint', style: 'bold' },
              { from: '3', to: '4', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'check', value: '4 < 3? no → right' },
              { label: 'res', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'At 4 (that’s you): 4 < 4? No. Go right: nobody there. Stop.',
            ...look('4', '5', '4', ['3']),
            edges: [
              { from: '5', to: '3', tone: 'faint', style: 'bold' },
              { from: '3', to: '4', tone: 'faint', style: 'bold' },
            ],
            board: [
              { label: 'check', value: '4 < 4? no → right' },
              { label: 'res', value: '5', tone: 'pink' },
            ],
            say: { text: 'res = 5, saved on the very first step', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Next in the sorted line',
      tone: 'pink',
      body: [
        'For ticket 3 the trip returned [[pink|4]]. For ticket 4 it returned 5. Check them against the sorted line: each is the very next box.',
        'Ticket 6 is the biggest: the trip only goes right, never saves anyone, and returns **nil**.',
      ],
      note: 'inorderSuccessor(root, p = 3) → node 4.',
      scene: {
        kind: 'array',
        headline: 'All tickets in sorted (in-order) order',
        rows: [{ label: 'in-order', values: [1, 2, 3, 4, 5, 6] }],
        showIndex: false,
        frames: [
          {
            hint: 'p = 3 → 4: the box right after 3.',
            pointers: [
              { at: 2, label: 'p', tone: 'blue' },
              { at: 3, label: 'res', tone: 'pink' },
            ],
            hops: [{ from: 2, to: 3, tone: 'pink', label: 'next' }],
            board: [{ label: 'p = 3', value: '4', tone: 'pink' }],
          },
          {
            hint: 'p = 4 → 5, and p = 6 → nil: there is no box after 6.',
            pointers: [
              { at: 3, label: 'p', tone: 'blue' },
              { at: 4, label: 'res', tone: 'pink' },
              { at: 6, label: 'nil', tone: 'red' },
            ],
            hops: [{ from: 3, to: 4, tone: 'pink', label: 'next' }],
            board: [
              { label: 'p = 4', value: '5', tone: 'pink' },
              { label: 'p = 6', value: 'nil', tone: 'red' },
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
        'One loop, one trip down. The if is the signpost rule: bigger than p means save and go left, otherwise go right.',
      ],
      note: 'No recursion and no list: just two pointers, cur and res.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc inorderSuccessor(root *TreeNode, p *TreeNode) *TreeNode {\n\tvar res *TreeNode\n\tcur := root\n\tfor cur != nil {\n\t\tif p.Val < cur.Val {\n\t\t\tres = cur\n\t\t\tcur = cur.Left\n\t\t} else {\n\t\t\tcur = cur.Right\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'var res *TreeNode',
            note: 'no candidate yet (nil)',
            tone: 'pink',
            role: 'setup',
            why: 'If nobody bigger is ever met, nil is the right answer, like for ticket 6.',
          },
          {
            match: 'cur := root',
            note: 'start at the top, 5',
            tone: 'orange',
            role: 'setup',
            why: "The search tree's signposts start at the top person.",
          },
          {
            match: 'for cur != nil {',
            note: 'until we step off the tree',
            tone: 'yellow',
            role: 'loop',
            why: 'One trip down is enough; each step goes left or right and never comes back up.',
          },
          {
            match: 'if p.Val < cur.Val {',
            note: 'bigger than p?',
            tone: 'orange',
            role: 'compare',
            why: 'Only someone bigger than 3 can be its successor.',
          },
          {
            match: 'res = cur',
            note: 'save it: 5, then 4',
            tone: 'pink',
            role: 'update',
            why: 'Each new candidate is smaller than the last one saved, so it is a closer fit.',
          },
          {
            match: 'cur = cur.Left',
            note: 'look left for a closer one',
            tone: 'green',
            role: 'move',
            why: 'Someone bigger than 3 but smaller than this candidate can only be on its left.',
          },
          {
            match: 'cur = cur.Right',
            note: 'too small: go right',
            tone: 'green',
            role: 'move',
            why: 'This person and their whole left side are 3 or less, so the answer must be to the right.',
          },
          {
            match: 'return res',
            note: 'last saved = successor (4)',
            tone: 'pink',
            role: 'result',
            why: 'The last saved candidate is the smallest ticket bigger than 3.',
          },
        ],
        cost: {
          time: 'one trip down → O(h)',
          space: 'two pointers → O(1)',
        },
      },
    },
  ],
};

export default spec;
