import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, null, 5, 6, null, 7] → [7, 5, 6].
 * (1 on top; 2 and 3 under it; 4 is 2's only (left) child; 5 and 6 under 3;
 *  7 is 4's only (right) child.)
 * Instrumented alternate (frontier → next, one round per line):
 *   round 1  [1]      1 inner → [2 3]                         expanded
 *   round 2  [2 3]    2 inner → [4] · 3 inner → [4 5 6]        expanded
 *   round 3  [4 5 6]  4 inner → [7] · 5 tip → [7 5] · 6 tip → [7 5 6]   expanded
 *   round 4  [7 5 6]  all tips → [7 5 6]                       not expanded → stop
 *   out [7 5 6]. Entries written into next: 2 + 3 + 3 + 3 = 11.
 * Larger trees (same code, counted): 1,023-knot perfect tree 1,534 writes;
 * 1,001-knot comb (a spine with a tip off every knot) 126,251 writes.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 28, y: 34 },
    { id: '3', x: 72, y: 34 },
    { id: '4', x: 16, y: 62 },
    { id: '5', x: 60, y: 62 },
    { id: '6', x: 86, y: 62 },
    { id: '7', x: 28, y: 90 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '5' },
    { from: '3', to: '6' },
    { from: '4', to: '7' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-print-leaves',
  solution: {
    approachId: 'breadth-first-leaf-filter',
    label: 'Breadth-first leaf filter',
    file: 'variants/breadth-first-leaf-filter.go',
  },
  title: 'Print Leaves by frontier rounds',
  kicker: 'Swap every inner knot in a row for its kids until only tips are left',
  steps: [
    {
      id: 'story',
      label: 'Fruit at the tips',
      title: 'Pick only the fruit at the tips',
      tone: 'teal',
      body: [
        'Seven numbered knots sit on a tree. Fruit only grows at a **tip**: a knot with no branch going on, to the left or to the right.',
        'Pick every tip and drop its number in the basket, sweeping the tree from [[teal|left to right]].',
      ],
      note: 'A tip is called a leaf. An empty tree has no leaves: the answer is [].',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, -, 5, 6, -, 7]',
        props: [
          { icon: 'tree', label: 'Fruit tree', sub: '7 knots', tone: 'teal', badge: '7' },
          { icon: 'person', label: 'Picker', sub: 'left to right', tone: 'orange' },
          { icon: 'backpack', label: 'Basket', sub: 'tip numbers', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'climbs', tone: 'faint' },
          { from: 1, to: 2, label: 'drops in', tone: 'faint', dashed: true },
        ],
        footer: 'This time: open the tree up one floor at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A deep walk, or a growing row?',
      tone: 'pink',
      body: [
        'The main way is a deep walk that always finishes the left side first, picking tips as it meets them.',
        'This way keeps a [[pink|row of knots]], left to right, called the frontier. Each round, every inner knot is [[green|swapped for its kids in its own seat]], and tips stay where they are. When nothing can be swapped, the row is the answer.',
      ],
      note: 'The price: a tip found early is copied again in every later round.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to sweep the tips',
        cards: [
          {
            title: 'Deep, left first',
            lines: ['finish the left side', 'then the right side', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Frontier rounds',
            lines: [
              'a row of knots, left → right',
              'swap inner knots for kids',
              'tips keep their seats',
            ],
            value: 'O(n·h)',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Here we follow the frontier. h = number of floors.',
      },
    },
    {
      id: 'idea',
      label: 'Tips keep their seats',
      title: 'Swap knots for kids, in place',
      tone: 'orange',
      body: [
        'Reading plain floors would put 7 last, because it hangs lowest. The frontier avoids that: 7 takes the seat of its parent 4, which sat [[orange|left of 5 and 6]].',
        'Kids always land exactly where their parent sat, so the row keeps the tree’s left-to-right order.',
      ],
      note: 'Yellow = an inner knot in the frontier, green = a tip in the frontier. Faded = already swapped for its kids. Tags = seat in the row.',
      scene: {
        ...tree,
        headline: 'The frontier after each round',
        frames: [
          {
            hint: 'Start: the frontier is just the top knot, 1.',
            nodes: { '1': 'frontier' },
            tones: { '1': 'yellow' },
            tags: { '1': '1st' },
          },
          {
            hint: 'Round 1: 1 is inner, so its kids 2 and 3 take its seat.',
            nodes: { '1': 'dim', '2': 'frontier', '3': 'frontier' },
            tones: { '2': 'yellow', '3': 'yellow' },
            tags: { '2': '1st', '3': '2nd' },
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Round 2: 2 becomes 4, and 3 becomes 5, 6. Now 5 and 6 are tips; 4 is not.',
            nodes: {
              '1': 'dim',
              '2': 'dim',
              '3': 'dim',
              '4': 'frontier',
              '5': 'done',
              '6': 'done',
            },
            tones: { '4': 'yellow', '5': 'green', '6': 'green' },
            tags: { '4': '1st', '5': '2nd', '6': '3rd' },
            edges: [
              { from: '2', to: '4', tone: 'orange' },
              { from: '3', to: '5', tone: 'orange' },
              { from: '3', to: '6', tone: 'orange' },
            ],
          },
          {
            hint: 'Round 3: 4 becomes 7 in its own seat. 5 and 6 stay put, so 7 stays first.',
            nodes: {
              '1': 'dim',
              '2': 'dim',
              '3': 'dim',
              '4': 'dim',
              '5': 'done',
              '6': 'done',
              '7': 'done',
            },
            tones: { '5': 'green', '6': 'green', '7': 'green' },
            tags: { '7': '1st', '5': '2nd', '6': '3rd' },
            edges: [{ from: '4', to: '7', tone: 'orange' }],
            say: { text: 'all tips now: 7, 5, 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Round by round',
      title: 'Build next from the frontier',
      tone: 'green',
      body: [
        'Each round starts an empty row **next** and sets expanded to false. Walk the frontier left to right: a tip is copied into next as it is; an inner knot sets expanded and puts its kids in, left then right.',
        'Then next becomes the frontier. Stop after a round in which [[pink|nothing expanded]].',
      ],
      note: 'node = the knot being read. Green = a tip, copied as it is. Orange = an inner knot’s kids.',
      scene: {
        kind: 'array',
        headline: 'frontier on top, the next row below',
        rows: [
          { label: 'frontier', values: [1, '', ''] },
          { label: 'next', values: ['', '', ''] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Round 1: frontier = [1]. next starts empty, expanded = false.',
            board: [
              { label: 'round', value: '1' },
              { label: 'expanded', value: 'false' },
            ],
          },
          {
            hint: '1 has kids, so expanded = true. Its kids 2 and 3 go into next.',
            values: [
              [1, '', ''],
              [2, 3, ''],
            ],
            pointers: [{ row: 0, at: 0, label: 'node', tone: 'orange' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'round', value: '1' },
              { label: 'expanded', value: 'true', tone: 'orange' },
            ],
          },
          {
            hint: 'Round 2: frontier = [2, 3]. A new empty next; expanded = false.',
            values: [
              [2, 3, ''],
              ['', '', ''],
            ],
            fresh: true,
            board: [
              { label: 'round', value: '2' },
              { label: 'expanded', value: 'false' },
            ],
          },
          {
            hint: '2 is inner: its only kid, 4, goes into next.',
            values: [
              [2, 3, ''],
              [4, '', ''],
            ],
            pointers: [{ row: 0, at: 0, label: 'node', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'fill' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'round', value: '2' },
              { label: 'expanded', value: 'true', tone: 'orange' },
            ],
          },
          {
            hint: '3 is inner: its kids 5 and 6 go in after 4.',
            values: [
              [2, 3, ''],
              [4, 5, 6],
            ],
            pointers: [{ row: 0, at: 1, label: 'node', tone: 'orange' }],
            marks: [{ row: 1, from: 1, to: 2, tone: 'orange', style: 'fill' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange' }],
            board: [
              { label: 'round', value: '2' },
              { label: 'expanded', value: 'true', tone: 'orange' },
            ],
          },
          {
            hint: 'Round 3: frontier = [4, 5, 6]. A new empty next; expanded = false.',
            values: [
              [4, 5, 6],
              ['', '', ''],
            ],
            fresh: true,
            board: [
              { label: 'round', value: '3' },
              { label: 'expanded', value: 'false' },
            ],
          },
          {
            hint: '4 is inner: its only kid, 7, takes the first seat of next.',
            values: [
              [4, 5, 6],
              [7, '', ''],
            ],
            pointers: [{ row: 0, at: 0, label: 'node', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'fill' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'round', value: '3' },
              { label: 'expanded', value: 'true', tone: 'orange' },
            ],
          },
          {
            hint: '5 is a tip: copy it into next just as it is.',
            values: [
              [4, 5, 6],
              [7, 5, ''],
            ],
            pointers: [{ row: 0, at: 1, label: 'node', tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'green' }],
            board: [
              { label: 'round', value: '3' },
              { label: 'expanded', value: 'true' },
            ],
          },
          {
            hint: '6 is a tip: copy it too. next = [7, 5, 6].',
            values: [
              [4, 5, 6],
              [7, 5, 6],
            ],
            pointers: [{ row: 0, at: 2, label: 'node', tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'green' }],
            board: [
              { label: 'round', value: '3' },
              { label: 'expanded', value: 'true' },
            ],
          },
          {
            hint: 'Round 4: frontier = [7, 5, 6]. All three are tips, so each is copied again.',
            values: [
              [7, 5, 6],
              [7, 5, 6],
            ],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'round', value: '4' },
              { label: 'expanded', value: 'false', tone: 'pink' },
            ],
          },
          {
            hint: 'expanded stayed false: nothing was swapped, so the loop stops. Read the row.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'rounds', value: '4' },
              { label: 'out', value: '[7 5 6]', tone: 'green' },
            ],
            say: { text: 'the last frontier holds only tips', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The basket reads 7, 5, 6',
      tone: 'pink',
      body: [
        'The last frontier is [[pink|7, 5, 6]], and the code copies its values into out. 7 comes first even though it hangs lowest: it sits in the seat that 2, then 4, held.',
      ],
      note: 'printLeaves([1, 2, 3, 4, null, 5, 6, null, 7]) → [7, 5, 6].',
      scene: {
        kind: 'array',
        headline: 'out, read off the final frontier',
        rows: [{ label: 'out', values: [7, 5, 6] }],
        frames: [
          {
            hint: 'Seat 0 came down from 2’s side; seats 1 and 2 came from 3’s kids.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, to: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'knots', value: '7' },
              { label: 'leaves', value: '3' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Copies pile up',
      title: 'Early tips get copied every round',
      tone: 'red',
      body: [
        'Our tree needed 4 rounds, writing 2 + 3 + 3 + 3 = 11 entries into next. Tips 5 and 6 were copied twice.',
        'On a **comb** (a long spine with a tip off every knot) each top tip is copied in every later round. The deep walk visits each knot [[green|once]].',
      ],
      note: 'Counted by running the code on each tree.',
      scene: {
        kind: 'growth',
        headline: 'Entries written into next, all rounds',
        rows: [
          { left: 'our 7 knots', right: '11 entries' },
          { left: '1,023 bushy', right: '1,534 entries' },
          { left: '1,001 comb', right: '126,251 entries' },
        ],
        mood: 'worried',
        footer: 'Deep walk: 7, 1,023 and 1,001 visits.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop is one round. Inside it, next is rebuilt from the frontier: tips copied as they are, inner knots replaced by their kids. Then the tips are read off.',
      ],
      note: 'expanded starts true so the first round always runs, then is reset to false at the top of every round.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\n// The frontier lists, left to right, the leaves found so far and the nodes still\n// to expand. Each round replaces every inner node by its children in place, so\n// leaves keep their left-to-right order. Rounds rewrite the frontier: O(n*h) time.\nfunc printLeaves(root *TreeNode) []int {\n\tif root == nil {\n\t\treturn []int{}\n\t}\n\tfrontier := []*TreeNode{root}\n\tfor expanded := true; expanded; {\n\t\texpanded = false\n\t\tnext := make([]*TreeNode, 0, len(frontier))\n\t\tfor _, node := range frontier {\n\t\t\tif node.Left == nil && node.Right == nil {\n\t\t\t\tnext = append(next, node)\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\texpanded = true\n\t\t\tif node.Left != nil {\n\t\t\t\tnext = append(next, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tnext = append(next, node.Right)\n\t\t\t}\n\t\t}\n\t\tfrontier = next\n\t}\n\tout := make([]int, 0, len(frontier))\n\tfor _, leaf := range frontier {\n\t\tout = append(out, leaf.Val)\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty tree has no tips.',
          },
          {
            match: 'return []int{}',
            note: 'an empty basket',
            tone: 'yellow',
            role: 'result',
            why: 'An empty list, not nil.',
          },
          {
            match: 'frontier := []*TreeNode{root}',
            note: 'first frontier: the top knot',
            tone: 'yellow',
            role: 'setup',
            why: 'The row of knots replaces the main way’s deep walk.',
          },
          {
            match: 'for expanded := true; expanded; {',
            note: 'another round while something grew',
            tone: 'purple',
            role: 'loop',
            why: 'Starting true makes the first round run; the last round finds only tips.',
          },
          {
            match: 'expanded = false',
            note: 'nothing swapped yet this round',
            tone: 'purple',
            role: 'update',
            why: 'If it stays false, every knot in the row is a tip.',
          },
          {
            match: 'next := make([]*TreeNode, 0, len(frontier))',
            note: 'a fresh, empty next row',
            tone: 'blue',
            role: 'setup',
            why: 'Each round rebuilds the whole row, which is why early tips get copied again.',
          },
          {
            match: 'for _, node := range frontier {',
            note: 'read the row left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Reading in order keeps every seat in its place.',
          },
          {
            match: 'if node.Left == nil && node.Right == nil {',
            note: 'a tip?',
            tone: 'green',
            role: 'compare',
            why: 'A tip has nothing to swap in.',
          },
          {
            match: 'next = append(next, node)',
            note: 'a tip keeps its seat',
            tone: 'green',
            role: 'push',
            why: 'Tips 5 and 6 are copied again in round 4: the cost of this way.',
          },
          {
            match: 'continue',
            note: 'next knot',
            tone: 'green',
            role: 'guard',
            why: 'A tip has no kids to add.',
          },
          {
            match: 'expanded = true',
            note: 'an inner knot: swap it',
            tone: 'orange',
            role: 'update',
            why: 'Something grew, so another round is needed.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a left kid?',
            tone: 'orange',
            role: 'guard',
            why: 'Some knots have only one kid, like 4 with just 7.',
          },
          {
            match: 'next = append(next, node.Left)',
            note: 'its kids take its seat: left…',
            tone: 'orange',
            role: 'push',
            why: 'Kids land where their parent sat, so 7 ends up left of 5 and 6.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a right kid?',
            tone: 'orange',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'next = append(next, node.Right)',
            note: '…then right',
            tone: 'orange',
            role: 'push',
            why: 'Left then right keeps the tree’s order inside the seat.',
          },
          {
            match: 'frontier = next',
            note: 'next becomes the frontier',
            tone: 'blue',
            role: 'update',
            why: 'The new row is read in the next round.',
          },
          {
            match: 'out := make([]int, 0, len(frontier))',
            note: 'the basket',
            tone: 'pink',
            role: 'setup',
            why: 'The final row is all tips, so its size is the answer’s size.',
          },
          {
            match: 'for _, leaf := range frontier {',
            note: 'every tip, in seat order',
            tone: 'pink',
            role: 'loop',
            why: 'The row already holds the tips left to right.',
          },
          {
            match: 'out = append(out, leaf.Val)',
            note: 'read the tips, left to right',
            tone: 'pink',
            role: 'push',
            why: 'Only the numbers go in the basket: 7, 5, 6.',
          },
          {
            match: 'return out',
            note: 'the basket: 7, 5, 6',
            tone: 'pink',
            role: 'result',
            why: 'Same as the deep walk, after 11 writes into next rows.',
          },
        ],
        cost: {
          time: 'each round rewrites the whole frontier → O(n·h)',
          space: 'the frontier and next rows → O(n)',
        },
      },
    },
  ],
};

export default spec;
