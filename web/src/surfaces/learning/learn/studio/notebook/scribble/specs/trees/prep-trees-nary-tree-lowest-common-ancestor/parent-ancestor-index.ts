import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): the n-ary tree 1 → (2, 3, 4), 2 → (5, 6, 7), 4 → (8), 6 → (9);
 * a = 5, b = 9 → 2.
 * Instrumented variant:
 *   notebook walk (stack, children pushed left to right, newest popped first):
 *     pop 1 → note 2:1 3:1 4:1, stack [2 3 4] · pop 4 → note 8:4, stack [2 3 8]
 *     pop 8 → [2 3] · pop 3 → [2] · pop 2 → note 5:2 6:2 7:2, stack [5 6 7]
 *     pop 7 → [5 6] · pop 6 → note 9:6, stack [5 9] · pop 9 → [5] · pop 5 → []
 *   climb from a: mark 5, 2, 1 (parent of 1 is nil)
 *   climb from b: 9 not marked · 6 not marked · 2 marked → return 2
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 36 },
    { id: '3', x: 56, y: 36 },
    { id: '4', x: 84, y: 36 },
    { id: '5', x: 8, y: 66 },
    { id: '6', x: 26, y: 66 },
    { id: '7', x: 44, y: 66 },
    { id: '8', x: 84, y: 66 },
    { id: '9', x: 26, y: 94 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
    { from: '2', to: '6' },
    { from: '2', to: '7' },
    { from: '4', to: '8' },
    { from: '6', to: '9' },
  ],
};

const PARENT: Record<string, string> = {
  '1': 'top',
  '2': '↑1',
  '3': '↑1',
  '4': '↑1',
  '5': '↑2',
  '6': '↑2',
  '7': '↑2',
  '8': '↑4',
  '9': '↑6',
};

/**
 * One pop of the notebook walk: popped people done, people waiting on the stack
 * as frontier, the popped one orange; tags = the parent each noted person has.
 */
function notebook(
  noted: string[],
  popped: string[],
  stacked: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of noted) {
    const tag = PARENT[id];
    if (tag) tags[id] = tag;
  }
  for (const id of stacked) nodes[id] = 'frontier';
  for (const id of popped) {
    nodes[id] = 'done';
    tones[id] = 'teal';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags };
}

const ALL = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-lowest-common-ancestor',
  solution: {
    approachId: 'parent-ancestor-index',
    label: 'Parent ancestor index',
    file: 'variants/parent-ancestor-index.go',
  },
  title: 'Lowest Common Ancestor by climbing up',
  kicker: 'Write down everyone’s parent, then climb up from both cousins until they meet',
  steps: [
    {
      id: 'story',
      label: 'The family tree',
      title: 'The closest elder two cousins share',
      tone: 'teal',
      body: [
        'A family tree of 9 people. Person 1 is on top, and anyone can have **any number** of children, not just two.',
        'Zoe is person [[blue|5]] and Max is person [[purple|9]]. Find the **lowest** person who has both of them in their family below. That person is their lowest common ancestor.',
      ],
      note: 'A person counts as part of their own family below: if Zoe were Max’s grandma, the answer would be Zoe.',
      scene: {
        kind: 'story',
        headline: 'Tree 1→(2,3,4), 2→(5,6,7), 4→8, 6→9',
        props: [
          { icon: 'tree', label: 'Family tree', sub: '9 people', tone: 'teal', badge: '9' },
          { icon: 'person', label: 'Zoe = 5', sub: 'node a', tone: 'blue' },
          { icon: 'person', label: 'Max = 9', sub: 'node b', tone: 'purple' },
          { icon: 'crown', label: 'Closest elder', sub: 'shared by both', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'This time: first write down who everyone’s parent is.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pass hits up, or climb up?',
      tone: 'pink',
      body: [
        'The main way starts at the top, asks every child “did you find a cousin?”, and the first person to hear [[pink|two hits]] is the answer.',
        'This way starts at the two cousins and climbs. But a person only knows their children, not their parent, so first [[green|write every parent down]] in a notebook. Then the cousins can simply climb up.',
      ],
      note: 'Both take O(n) time. The notebook remembers a parent for all n people, so this way needs O(n) space instead of the main way’s O(h).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the closest shared elder',
        cards: [
          {
            title: 'Hits travel up',
            lines: ['ask every child for hits', 'two hits: that is the LCA', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'envelope',
          },
          {
            title: 'Parent notebook',
            lines: ['note everyone’s parent', 'Zoe climbs up, marking', 'Max climbs to a mark'],
            value: 'O(n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the parent notebook.',
      },
    },
    {
      id: 'notebook-idea',
      label: 'The notebook',
      title: 'With parents written down, climb up',
      tone: 'orange',
      body: [
        'Each person only lists their children. If we write next to every person [[orange|who their parent is]], anyone can climb up the tree, one parent at a time.',
        'Zoe climbs and leaves a mark on every elder she passes. Max climbs too, and the [[pink|first marked]] person he meets is the answer.',
      ],
      note: 'Max’s climb meets Zoe’s marks at the lowest shared elder, because he climbs from the bottom up.',
      scene: {
        ...tree,
        headline: 'Tags = each person’s parent',
        frames: [
          {
            hint: 'The finished notebook: next to each person, their parent. Person 1 is the top.',
            nodes: { '1': 'visited' },
            tones: { '1': 'teal' },
            tags: PARENT,
          },
          {
            hint: 'Now Max can climb: 9 says ↑6, 6 says ↑2, 2 says ↑1.',
            nodes: { '9': 'current', '6': 'visited', '2': 'visited', '1': 'visited' },
            tones: { '9': 'purple', '6': 'purple', '2': 'purple', '1': 'purple' },
            tags: PARENT,
            edges: [
              { from: '6', to: '9', tone: 'purple', style: 'bold' },
              { from: '2', to: '6', tone: 'purple', style: 'bold' },
              { from: '1', to: '2', tone: 'purple', style: 'bold' },
            ],
            say: { text: 'the notebook turns “down only” into “up too”', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill-notebook',
      label: 'Fill the notebook',
      title: 'Visit everyone once, noting parents',
      tone: 'teal',
      body: [
        'Use a to-do stack. Pop the newest person, and for each of their children write “parent = me” in the notebook, then push the child.',
        'The stack pops the [[orange|newest]] person first, so person 4 is visited before 2. The order does not matter: every child gets its parent noted exactly once.',
      ],
      note: 'Tags = notes in the notebook. Dashed = waiting on the stack. Teal = already popped.',
      scene: {
        ...tree,
        headline: 'Tags = each noted person’s parent',
        frames: [
          {
            hint: 'Start: the notebook says 1 is the top (no parent). The stack holds 1.',
            ...notebook(['1'], [], ['1'], null),
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'noted', value: '1 of 9' }],
          },
          {
            hint: 'Pop 1. Note 2, 3 and 4: parent 1. Push them; 4 is on top.',
            ...notebook(['1', '2', '3', '4'], [], ['2', '3', '4'], '1'),
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['2', '3', '4'] },
            board: [
              { label: 'pop', value: '1', tone: 'orange' },
              { label: 'noted', value: '4 of 9' },
            ],
          },
          {
            hint: 'Pop 4. Note 8: parent 4. Push 8.',
            ...notebook(['1', '2', '3', '4', '8'], ['1'], ['2', '3', '8'], '4'),
            edges: [{ from: '4', to: '8', tone: 'orange' }],
            strip: { label: 'stack', items: ['2', '3', '8'] },
            board: [
              { label: 'pop', value: '4', tone: 'orange' },
              { label: 'noted', value: '5 of 9' },
            ],
          },
          {
            hint: 'Pop 8. No children, nothing to note.',
            ...notebook(['1', '2', '3', '4', '8'], ['1', '4'], ['2', '3'], '8'),
            strip: { label: 'stack', items: ['2', '3'] },
            board: [
              { label: 'pop', value: '8', tone: 'orange' },
              { label: 'noted', value: '5 of 9' },
            ],
          },
          {
            hint: 'Pop 3. No children either.',
            ...notebook(['1', '2', '3', '4', '8'], ['1', '4', '8'], ['2'], '3'),
            strip: { label: 'stack', items: ['2'] },
            board: [
              { label: 'pop', value: '3', tone: 'orange' },
              { label: 'noted', value: '5 of 9' },
            ],
          },
          {
            hint: 'Pop 2. Note 5, 6 and 7: parent 2. Push them; 7 is on top.',
            ...notebook(
              ['1', '2', '3', '4', '8', '5', '6', '7'],
              ['1', '4', '8', '3'],
              ['5', '6', '7'],
              '2',
            ),
            edges: [
              { from: '2', to: '5', tone: 'orange' },
              { from: '2', to: '6', tone: 'orange' },
              { from: '2', to: '7', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['5', '6', '7'] },
            board: [
              { label: 'pop', value: '2', tone: 'orange' },
              { label: 'noted', value: '8 of 9' },
            ],
          },
          {
            hint: 'Pop 7. No children.',
            ...notebook(
              ['1', '2', '3', '4', '8', '5', '6', '7'],
              ['1', '4', '8', '3', '2'],
              ['5', '6'],
              '7',
            ),
            strip: { label: 'stack', items: ['5', '6'] },
            board: [
              { label: 'pop', value: '7', tone: 'orange' },
              { label: 'noted', value: '8 of 9' },
            ],
          },
          {
            hint: 'Pop 6. Note 9: parent 6. Push 9. Everyone is in the notebook now.',
            ...notebook(ALL, ['1', '4', '8', '3', '2', '7'], ['5', '9'], '6'),
            edges: [{ from: '6', to: '9', tone: 'orange' }],
            strip: { label: 'stack', items: ['5', '9'] },
            board: [
              { label: 'pop', value: '6', tone: 'orange' },
              { label: 'noted', value: '9 of 9', tone: 'teal' },
            ],
          },
          {
            hint: 'Pop 9, then pop 5. Neither has children. The stack is empty: the walk stops.',
            ...notebook(ALL, ['1', '4', '8', '3', '2', '7', '6', '9', '5'], [], null),
            strip: { label: 'stack', items: [] },
            board: [{ label: 'noted', value: '9 of 9', tone: 'teal' }],
            say: { text: 'notebook done: every person knows their parent', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'zoe-climbs',
      label: 'Zoe climbs',
      title: 'Zoe climbs up, marking every elder',
      tone: 'blue',
      body: [
        'Start at Zoe (5). Mark her, then look up her parent in the notebook and step there. Keep going until there is [[blue|no parent left]].',
        'Zoe counts as her own elder here, so she gets a mark too.',
      ],
      note: 'The marks are the ancestors set in the code: 5, 2 and 1.',
      scene: {
        ...tree,
        headline: 'Blue = marked by Zoe',
        frames: [
          {
            hint: 'Start at 5: mark it. The notebook says 5’s parent is 2.',
            nodes: { '5': 'current' },
            tones: { '5': 'blue' },
            tags: { '5': '↑2' },
            board: [{ label: 'marked', value: '5', tone: 'blue' }],
          },
          {
            hint: 'Step to 2: mark it. 2’s parent is 1.',
            nodes: { '5': 'done', '2': 'current' },
            tones: { '5': 'blue', '2': 'blue' },
            tags: { '2': '↑1' },
            edges: [{ from: '2', to: '5', tone: 'blue', style: 'bold' }],
            board: [{ label: 'marked', value: '5, 2', tone: 'blue' }],
          },
          {
            hint: 'Step to 1: mark it. 1 is the top: no parent, so Zoe’s climb ends.',
            nodes: { '5': 'done', '2': 'done', '1': 'current' },
            tones: { '5': 'blue', '2': 'blue', '1': 'blue' },
            tags: { '1': 'top' },
            edges: [
              { from: '2', to: '5', tone: 'blue', style: 'bold' },
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
            ],
            board: [{ label: 'marked', value: '5, 2, 1', tone: 'blue' }],
            say: { text: 'three marks: 5, 2, 1', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'max-climbs',
      label: 'Max climbs',
      title: 'Max climbs until he finds a mark',
      tone: 'purple',
      body: [
        'Now start at Max (9). At each step ask: [[blue|is this person marked]]? If not, step up to the parent and ask again.',
        'The first marked person Max reaches is the [[pink|lowest]] elder they share.',
      ],
      note: 'Max never reaches 1: the climb stops at the first mark.',
      scene: {
        ...tree,
        headline: 'Blue = Zoe’s marks; purple = Max’s climb',
        frames: [
          {
            hint: 'Start at 9. Is 9 marked? No. Its parent is 6.',
            nodes: { '5': 'done', '2': 'done', '1': 'done', '9': 'current' },
            tones: { '5': 'blue', '2': 'blue', '1': 'blue', '9': 'purple' },
            tags: { '9': '↑6' },
            board: [
              { label: 'at', value: '9', tone: 'purple' },
              { label: 'marked?', value: 'no' },
            ],
          },
          {
            hint: 'Step to 6. Is 6 marked? No. Its parent is 2.',
            nodes: { '5': 'done', '2': 'done', '1': 'done', '9': 'visited', '6': 'current' },
            tones: { '5': 'blue', '2': 'blue', '1': 'blue', '9': 'purple', '6': 'purple' },
            tags: { '6': '↑2' },
            edges: [{ from: '6', to: '9', tone: 'purple', style: 'bold' }],
            board: [
              { label: 'at', value: '6', tone: 'purple' },
              { label: 'marked?', value: 'no' },
            ],
          },
          {
            hint: 'Step to 2. Is 2 marked? Yes, Zoe passed here! Return 2.',
            nodes: { '5': 'done', '1': 'done', '9': 'visited', '6': 'visited', '2': 'current' },
            tones: { '5': 'blue', '1': 'blue', '9': 'purple', '6': 'purple', '2': 'pink' },
            tags: { '2': 'LCA' },
            edges: [
              { from: '6', to: '9', tone: 'purple', style: 'bold' },
              { from: '2', to: '6', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'at', value: '2', tone: 'pink' },
              { label: 'marked?', value: 'yes', tone: 'pink' },
            ],
            say: { text: 'first marked person → the answer', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Their closest shared elder is 2',
      tone: 'pink',
      body: [
        'Person [[pink|2]] is where Max’s climb first touched Zoe’s marks: the lowest person with both cousins in the family below.',
        'Person 1 is marked too, but Max stopped at 2 before he could get that high.',
      ],
      note: 'lowestCommonAncestor(root 1, a = 5, b = 9) → node 2, the same as the main way.',
      scene: {
        ...tree,
        headline: 'The LCA of 5 and 9',
        frames: [
          {
            hint: 'From 2, one branch goes down to Zoe and another goes down through 6 to Max.',
            nodes: {
              '2': 'done',
              '5': 'done',
              '6': 'done',
              '9': 'done',
              '1': 'dim',
              '3': 'dim',
              '4': 'dim',
              '7': 'dim',
              '8': 'dim',
            },
            tones: { '2': 'pink', '5': 'blue', '6': 'purple', '9': 'purple' },
            tags: { '2': 'LCA' },
            edges: [
              { from: '2', to: '5', tone: 'blue', style: 'bold' },
              { from: '2', to: '6', tone: 'purple', style: 'bold' },
              { from: '6', to: '9', tone: 'purple', style: 'bold' },
            ],
            board: [{ label: 'LCA(5, 9)', value: '2', tone: 'pink' }],
            say: { text: 'the first of Zoe’s marks that Max reaches', tone: 'pink' },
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
        'Part one fills the parents map with a stack walk. Then it checks both cousins are in the map, marks Zoe’s climb in ancestors, and climbs from Max to the first mark.',
      ],
      note: 'If a or b is not in the tree, the map has no entry for it and the code returns nil.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc findLowestCommonAncestor(root, a, b *NaryNode) *NaryNode {\n\tif root == nil || a == nil || b == nil {\n\t\treturn nil\n\t}\n\tparents := map[*NaryNode]*NaryNode{root: nil}\n\tstack := []*NaryNode{root}\n\tfor len(stack) > 0 {\n\t\tlast := len(stack) - 1\n\t\tnode := stack[last]\n\t\tstack = stack[:last]\n\t\tfor _, child := range node.Children {\n\t\t\tparents[child] = node\n\t\t\tstack = append(stack, child)\n\t\t}\n\t}\n\tif _, found := parents[a]; !found {\n\t\treturn nil\n\t}\n\tif _, found := parents[b]; !found {\n\t\treturn nil\n\t}\n\tancestors := make(map[*NaryNode]bool)\n\tfor node := a; node != nil; node = parents[node] {\n\t\tancestors[node] = true\n\t}\n\tfor node := b; node != nil; node = parents[node] {\n\t\tif ancestors[node] {\n\t\t\treturn node\n\t\t}\n\t}\n\treturn nil\n}',
        notes: [
          {
            match: 'if root == nil || a == nil || b == nil {',
            note: 'nobody to look for?',
            tone: 'yellow',
            role: 'guard',
            why: 'Without a tree or both cousins, there is no elder to find.',
          },
          {
            match: 'return nil',
            note: 'no answer',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing to climb from.',
          },
          {
            match: 'parents := map[*NaryNode]*NaryNode{root: nil}',
            note: 'the notebook: the top has no parent',
            tone: 'teal',
            role: 'setup',
            why: 'People only list their children; this map lets anyone climb up, at O(n) memory.',
          },
          {
            match: 'stack := []*NaryNode{root}',
            note: 'the to-do stack starts at 1',
            tone: 'teal',
            role: 'setup',
            why: 'Any walk that meets everyone once will do; a stack is the simplest.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until everyone is visited',
            tone: 'teal',
            role: 'loop',
            why: 'Every child must get its parent noted before anyone can climb.',
          },
          {
            match: 'last := len(stack) - 1',
            note: 'where the top is',
            tone: 'orange',
            role: 'setup',
            why: 'The newest person sits at the end of the slice.',
          },
          {
            match: 'node := stack[last]',
            note: 'the newest person, on top',
            tone: 'orange',
            role: 'lookup',
            why: 'Newest first means 4 is visited before 2; the order does not matter for the notebook.',
          },
          {
            match: 'stack = stack[:last]',
            note: 'off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Shrinking the slice drops the top without copying.',
          },
          {
            match: 'for _, child := range node.Children {',
            note: 'each of my children',
            tone: 'orange',
            role: 'loop',
            why: 'Anyone can have any number of children, so all of them are noted.',
          },
          {
            match: 'parents[child] = node',
            note: 'note: this child’s parent is me',
            tone: 'orange',
            role: 'store',
            why: 'Each child gets exactly one note: 9 gets “parent 6”.',
          },
          {
            match: 'stack = append(stack, child)',
            note: 'visit them later',
            tone: 'teal',
            role: 'push',
            why: 'Their own children still need notes.',
          },
          {
            match: 'if _, found := parents[a]; !found {',
            note: 'a cousin missing from the tree? nil',
            tone: 'yellow',
            role: 'guard',
            why: 'Everyone in the tree has a note (the top has nil), so no note means not in the tree.',
          },
          {
            match: 'return nil',
            note: 'Zoe is not here',
            tone: 'yellow',
            role: 'result',
            why: 'No shared elder exists.',
          },
          {
            match: 'if _, found := parents[b]; !found {',
            note: 'is Max in the tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'Same check for the second cousin.',
          },
          {
            match: 'return nil',
            note: 'Max is not here',
            tone: 'yellow',
            role: 'result',
            why: 'No shared elder exists.',
          },
          {
            match: 'ancestors := make(map[*NaryNode]bool)',
            note: 'marks for Zoe’s climb',
            tone: 'blue',
            role: 'setup',
            why: 'A set gives Max a one-step check at each person he climbs past.',
          },
          {
            match: 'for node := a; node != nil; node = parents[node] {',
            note: 'Zoe climbs: 5, 2, 1',
            tone: 'blue',
            role: 'loop',
            why: 'The notebook says nil above 1, which ends her climb.',
          },
          {
            match: 'ancestors[node] = true',
            note: 'leave a mark on each elder',
            tone: 'blue',
            role: 'store',
            why: 'Zoe marks herself too, since a person counts as their own elder.',
          },
          {
            match: 'for node := b; node != nil; node = parents[node] {',
            note: 'Max climbs: 9, 6, 2…',
            tone: 'purple',
            role: 'loop',
            why: 'Climbing from the bottom, his first mark is the lowest shared elder.',
          },
          {
            match: 'if ancestors[node] {',
            note: 'first marked person = the LCA',
            tone: 'pink',
            role: 'lookup',
            why: '9 and 6 are unmarked; 2 is marked.',
          },
          {
            match: 'return node',
            note: 'their closest shared elder: 2',
            tone: 'pink',
            role: 'result',
            why: 'Max stops at 2 and never reaches 1.',
          },
          {
            match: 'return nil',
            note: 'no shared elder',
            tone: 'red',
            role: 'result',
            why: 'Can’t happen once both cousins are in the tree: the top is always shared.',
          },
        ],
        cost: {
          time: 'one walk to note parents + two climbs → O(n)',
          space: 'parent notebook + marks + stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
