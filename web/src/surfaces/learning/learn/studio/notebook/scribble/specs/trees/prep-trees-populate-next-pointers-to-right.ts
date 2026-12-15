import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the perfect tree [1, 2, 3, 4, 5, 6, 7] → next links 2→3, 4→5, 5→6, 6→7
 * (1, 3 and 7 keep next = nil).
 * Instrumented catalog solution:
 *   floor leftmost 1:  cur 1: 2.next = 3;  1.next nil → 3 keeps nil;  nextLeft = 2;  cur = nil
 *   floor leftmost 2:  cur 2: 4.next = 5;  2.next = 3 → 5.next = 3.left = 6;  nextLeft = 4
 *                      cur 3: 6.next = 7;  3.next nil → 7 keeps nil;  cur = nil
 *   leftmost 4: 4.left is nil → stop.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 26, y: 44 },
    { id: '3', x: 74, y: 44 },
    { id: '4', x: 12, y: 84 },
    { id: '5', x: 38, y: 84 },
    { id: '6', x: 62, y: 84 },
    { id: '7', x: 88, y: 84 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
    { from: '3', to: '6' },
    { from: '3', to: '7' },
    { from: '2', to: '3', directed: true, hidden: true },
    { from: '4', to: '5', directed: true, hidden: true },
    { from: '5', to: '6', directed: true, hidden: true },
    { from: '6', to: '7', directed: true, hidden: true },
  ],
};

/** The same tree with only some of the next ropes available to draw. */
function withRopes(...ropes: string[]): Omit<GraphScene, 'frames' | 'headline'> {
  return {
    ...tree,
    edges: tree.edges.filter((edge) => !edge.hidden || ropes.includes(`${edge.from}${edge.to}`)),
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-populate-next-pointers-to-right',
  title: 'How Populate Next Pointers works',
  kicker: 'Kids in a human pyramid each pass a rope to the kid on their right',
  steps: [
    {
      id: 'story',
      label: 'Human pyramid',
      title: 'Hold hands with your right neighbour',
      tone: 'teal',
      body: [
        'Seven kids build a perfect pyramid: 1 on top, 2 and 3 in the middle row, 4, 5, 6, 7 at the bottom. Every kid in an upper row stands on exactly two kids.',
        'Each kid must pass a rope, called **next**, to the kid right beside them in the same row. The last kid in a row holds [[teal|nothing]] (nil).',
      ],
      note: 'Perfect means every row is completely full, so every kid above stands on a left and a right kid.',
      scene: {
        kind: 'story',
        headline: 'Perfect tree [1, 2, 3, 4, 5, 6, 7]',
        props: [
          { icon: 'person', label: 'Pyramid', sub: '7 kids, 3 rows', tone: 'teal', badge: '7' },
          { icon: 'chain', label: 'Ropes', sub: 'next → right', tone: 'orange' },
          { icon: 'flag', label: 'Row end', sub: 'next = nil', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pass', tone: 'faint' },
          { from: 1, to: 2, label: 'last kid', tone: 'faint', dashed: true },
        ],
        footer: 'An empty pyramid stays empty: return nil.',
      },
    },
    {
      id: 'queue-or-ropes',
      label: 'Queue or ropes?',
      title: 'Don’t line everyone up',
      tone: 'pink',
      body: [
        'One way: put the kids in a waiting line row by row and tie each kid to the next one in line. That works, but the line gets as long as the bottom row: **half the kids**.',
        'Better: once a row is tied, the ropes themselves let you walk along it. Walk along one row and tie the row [[green|below]]. No extra line at all.',
      ],
      note: 'The ropes you just tied become the path for the next row.',
      scene: {
        kind: 'cards',
        headline: 'How to visit a row left to right',
        cards: [
          {
            title: 'Waiting line',
            lines: ['queue holds a whole row', 'tie each kid to the next', 'extra space ≈ n / 2'],
            value: 'O(n) extra',
            tone: 'red',
            icon: 'ticket',
          },
          {
            title: 'Walk the ropes',
            lines: ['walk a tied row', 'tie the row under it', 'just two finger pointers'],
            value: 'O(1) extra',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
        footer: 'Start at the top: a row of one kid is already “tied”.',
      },
    },
    {
      id: 'siblings',
      label: 'Rope 1: siblings',
      title: 'Your own two kids are easy',
      tone: 'orange',
      body: [
        'Stand on kid **cur**. The two kids under cur are neighbours, so tie [[orange|cur.Left.Next = cur.Right]].',
        'Under 2 that ties 4 → 5. Under 3 it ties 6 → 7.',
      ],
      note: 'This rope never crosses between two different parents.',
      scene: {
        ...withRopes('45', '67'),
        headline: 'Sibling ropes stay under one parent',
        frames: [
          {
            hint: 'Kid 2 stands on 4 and 5: tie 4 → 5.',
            nodes: { '2': 'current', '4': 'frontier', '5': 'frontier' },
            tones: { '2': 'orange', '4': 'orange', '5': 'orange' },
            edges: [{ from: '4', to: '5', tone: 'orange', style: 'bold' }],
          },
          {
            hint: 'Kid 3 stands on 6 and 7: tie 6 → 7.',
            nodes: { '3': 'current', '6': 'frontier', '7': 'frontier' },
            tones: { '3': 'orange', '6': 'orange', '7': 'orange' },
            edges: [{ from: '6', to: '7', tone: 'orange', style: 'bold' }],
          },
        ],
      },
    },
    {
      id: 'cousins',
      label: 'Rope 2: cousins',
      title: 'The gap between two families',
      tone: 'purple',
      body: [
        'Kid 5 is a right kid. Its neighbour, 6, belongs to a **different** parent. How does 5 find 6?',
        'Through the row above: 2 already holds a rope to 3. So tie [[purple|cur.Right.Next = cur.Next.Left]]: 2’s next is 3, and 3’s left kid is 6, so 5 → 6.',
      ],
      note: 'If cur.Next is nil, cur is the last of its row, so its right kid is last too and keeps nil.',
      scene: {
        ...withRopes('23', '56'),
        headline: 'Cousin ropes use the rope above',
        frames: [
          {
            hint: 'Stand on 2. Its rope points to 3, and 3’s left kid is 6.',
            nodes: { '2': 'current', '3': 'visited', '6': 'frontier' },
            tones: { '2': 'orange', '3': 'purple', '6': 'purple' },
            edges: [
              { from: '2', to: '3', tone: 'purple', style: 'bold' },
              { from: '3', to: '6', tone: 'purple' },
            ],
          },
          {
            hint: 'So tie 2’s right kid, 5, to 6.',
            nodes: { '2': 'current', '5': 'frontier', '6': 'frontier' },
            tones: { '2': 'orange', '5': 'purple', '6': 'purple' },
            edges: [
              { from: '2', to: '3', tone: 'faint' },
              { from: '5', to: '6', tone: 'purple', style: 'bold' },
            ],
            say: { text: '5.next = 2.next.left = 6', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Tie row by row',
      title: 'Walk one row, tie the row below',
      tone: 'green',
      body: [
        '**leftmost** marks the first kid of the row we walk. **cur** walks along that row by its ropes. For each cur, tie the sibling rope and, if cur has a next, the cousin rope.',
        'Then drop to the first kid of the row below, [[green|nextLeft]], and repeat until that row has no kids under it.',
      ],
      note: 'Green ropes are tied. Orange = the kid we stand on.',
      scene: {
        ...tree,
        headline: 'Ropes appear as they are tied',
        frames: [
          {
            hint: 'Start: leftmost = 1, the top row. No ropes yet.',
            nodes: { '1': 'current' },
            tones: { '1': 'orange' },
            board: [
              { label: 'leftmost', value: '1' },
              { label: 'cur', value: '1' },
            ],
          },
          {
            hint: 'cur = 1: tie its kids, 2 → 3. Remember nextLeft = 2.',
            nodes: { '1': 'current', '2': 'frontier', '3': 'frontier' },
            tones: { '1': 'orange', '2': 'green', '3': 'green' },
            edges: [{ from: '2', to: '3', tone: 'green', style: 'bold' }],
            board: [
              { label: 'leftmost', value: '1' },
              { label: 'cur', value: '1' },
              { label: 'nextLeft', value: '2', tone: 'green' },
            ],
          },
          {
            hint: '1.next is nil: no cousin rope, 3 keeps nil. cur = nil, so the row is done.',
            nodes: { '1': 'done', '3': 'frontier' },
            tones: { '3': 'pink' },
            tags: { '1': 'nil', '3': 'nil' },
            edges: [{ from: '2', to: '3', tone: 'green' }],
            board: [
              { label: 'leftmost', value: '1' },
              { label: 'cur', value: 'nil' },
              { label: 'nextLeft', value: '2' },
            ],
          },
          {
            hint: 'Drop down: leftmost = 2. cur = 2: tie its kids, 4 → 5. nextLeft = 4.',
            nodes: { '1': 'done', '2': 'current', '4': 'frontier', '5': 'frontier' },
            tones: { '2': 'orange', '4': 'green', '5': 'green' },
            tags: { '1': 'nil', '3': 'nil' },
            edges: [
              { from: '2', to: '3', tone: 'green' },
              { from: '4', to: '5', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'leftmost', value: '2' },
              { label: 'cur', value: '2' },
              { label: 'nextLeft', value: '4', tone: 'green' },
            ],
          },
          {
            hint: '2.next is 3, so tie the cousin rope 5 → 3.left, which is 6.',
            nodes: { '1': 'done', '2': 'current', '5': 'frontier', '6': 'frontier' },
            tones: { '2': 'orange', '5': 'purple', '6': 'purple' },
            tags: { '1': 'nil', '3': 'nil' },
            edges: [
              { from: '2', to: '3', tone: 'purple', style: 'bold' },
              { from: '4', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'leftmost', value: '2' },
              { label: 'cur', value: '2' },
              { label: 'nextLeft', value: '4' },
            ],
          },
          {
            hint: 'Follow the rope: cur = 3. Tie its kids, 6 → 7.',
            nodes: { '1': 'done', '2': 'done', '3': 'current', '6': 'frontier', '7': 'frontier' },
            tones: { '3': 'orange', '6': 'green', '7': 'green' },
            tags: { '1': 'nil', '3': 'nil' },
            edges: [
              { from: '2', to: '3', tone: 'orange', style: 'bold' },
              { from: '4', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'green' },
              { from: '6', to: '7', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'leftmost', value: '2' },
              { label: 'cur', value: '3' },
              { label: 'nextLeft', value: '4' },
            ],
          },
          {
            hint: '3.next is nil: 7 keeps nil. cur = nil, so this row is done too.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '7': 'frontier' },
            tones: { '7': 'pink' },
            tags: { '1': 'nil', '3': 'nil', '7': 'nil' },
            edges: [
              { from: '2', to: '3', tone: 'green' },
              { from: '4', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'green' },
              { from: '6', to: '7', tone: 'green' },
            ],
            board: [
              { label: 'leftmost', value: '2' },
              { label: 'cur', value: 'nil' },
              { label: 'nextLeft', value: '4' },
            ],
          },
          {
            hint: 'Drop down: leftmost = 4. 4 has no kids under it, so the loop stops.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'current' },
            tones: { '4': 'orange' },
            tags: { '1': 'nil', '3': 'nil', '7': 'nil' },
            edges: [
              { from: '2', to: '3', tone: 'green' },
              { from: '4', to: '5', tone: 'green' },
              { from: '5', to: '6', tone: 'green' },
              { from: '6', to: '7', tone: 'green' },
            ],
            board: [
              { label: 'leftmost', value: '4' },
              { label: '4.Left', value: 'nil → stop', tone: 'pink' },
            ],
            say: { text: 'the bottom row needs no walk', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every row is a little chain',
      tone: 'pink',
      body: [
        'Four ropes were tied: [[green|2 → 3]], [[green|4 → 5]], [[purple|5 → 6]] and [[green|6 → 7]]. Kids 1, 3 and 7 end their rows and hold nil.',
        'Now you can walk each row left to right just by following next.',
      ],
      note: 'The function returns the same root, 1; only the next links changed.',
      scene: {
        kind: 'array',
        headline: 'Each row, read along its ropes',
        rows: [
          { label: 'row 0', values: [1, 'nil'] },
          { label: 'row 1', values: [2, 3, 'nil'] },
          { label: 'row 2', values: [4, 5, 6, 7, 'nil'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Each row ends in nil. The rope 5 → 6 crosses between two families.',
            hops: [
              { row: 1, from: 0, to: 1, tone: 'green' },
              { row: 2, from: 0, to: 1, tone: 'green' },
              { row: 2, from: 1, to: 2, tone: 'purple', label: 'cousin' },
              { row: 2, from: 2, to: 3, tone: 'green' },
            ],
            marks: [
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 2, tone: 'pink', style: 'ring' },
              { row: 2, from: 4, tone: 'pink', style: 'ring' },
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
        'Two loops: the outer one drops a row at a time with leftmost; the inner one walks that row with cur = cur.Next, tying the two ropes under each kid.',
      ],
      note: 'The outer loop stops at the bottom row, whose kids have no children to tie.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n\tNext        *TreeNode\n}\n\nfunc populateNextPointersToRight(root *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tleftmost := root\n\tfor leftmost.Left != nil {\n\t\tcur := leftmost\n\t\tvar nextLeft *TreeNode\n\t\tfor cur != nil {\n\t\t\tif cur.Left != nil {\n\t\t\t\tcur.Left.Next = cur.Right\n\t\t\t\tif cur.Next != nil {\n\t\t\t\t\tcur.Right.Next = cur.Next.Left\n\t\t\t\t}\n\t\t\t\tif nextLeft == nil {\n\t\t\t\t\tnextLeft = cur.Left\n\t\t\t\t}\n\t\t\t}\n\t\t\tcur = cur.Next\n\t\t}\n\t\tleftmost = nextLeft\n\t}\n\treturn root\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no pyramid?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no kids there is no row to walk and no rope to tie.',
          },
          {
            match: 'return nil',
            note: 'nothing to tie',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree comes back as it was.',
          },
          {
            match: 'leftmost := root',
            note: 'start at the top row',
            tone: 'green',
            role: 'setup',
            why: 'Each round walks one row, starting from its first kid.',
          },
          {
            match: 'for leftmost.Left != nil {',
            note: 'a row below exists? keep going',
            tone: 'green',
            role: 'loop',
            why: 'In a perfect pyramid, if the first kid has no kids, no one in the row does.',
          },
          {
            match: 'cur := leftmost',
            note: 'start at the row’s first kid',
            tone: 'orange',
            role: 'setup',
            why: 'cur walks the row by its ropes, so no waiting line is needed.',
          },
          {
            match: 'var nextLeft *TreeNode',
            note: 'first kid of the row below: unknown',
            tone: 'green',
            role: 'setup',
            why: 'The next round needs to know where the row below starts.',
          },
          {
            match: 'for cur != nil {',
            note: 'walk along this row',
            tone: 'orange',
            role: 'loop',
            why: "The row's ropes, already tied, lead from kid to kid until nil.",
          },
          {
            match: 'if cur.Left != nil {',
            note: 'cur has kids?',
            tone: 'orange',
            role: 'guard',
            why: 'Only kids with someone under them have ropes to tie below.',
          },
          {
            match: 'cur.Left.Next = cur.Right',
            note: 'rope 1: sibling',
            tone: 'orange',
            role: 'move',
            why: "cur's own two kids stand side by side: 4 → 5 under 2.",
          },
          {
            match: 'if cur.Next != nil {',
            note: 'a neighbour on the right? then a cousin rope',
            tone: 'pink',
            role: 'guard',
            why: 'The last kid in a row has no neighbour, so its right kid keeps nil.',
          },
          {
            match: 'cur.Right.Next = cur.Next.Left',
            note: 'rope 2: cousin via the rope above',
            tone: 'purple',
            role: 'move',
            why: "2's rope to 3 leads to 3's left kid, so 5 → 6.",
          },
          {
            match: 'if nextLeft == nil {',
            note: 'first kids seen in this row?',
            tone: 'green',
            role: 'guard',
            why: "Only the very first parent's left kid starts the row below.",
          },
          {
            match: 'nextLeft = cur.Left',
            note: 'first kid of the row below',
            tone: 'green',
            role: 'store',
            why: 'Under row 2, 3, the next row starts at 4.',
          },
          {
            match: 'cur = cur.Next',
            note: 'walk along the row by its rope',
            tone: 'orange',
            role: 'move',
            why: 'The rope tied in the round before is how cur reaches 3 from 2.',
          },
          {
            match: 'leftmost = nextLeft',
            note: 'drop down a row',
            tone: 'green',
            role: 'move',
            why: 'The row just tied is walked in the next round.',
          },
          {
            match: 'return root',
            note: 'every row is a chain',
            tone: 'green',
            role: 'result',
            why: 'The same tree, now with each row tied left to right.',
          },
        ],
        cost: {
          time: 'each kid stood on once → O(n)',
          space: 'just leftmost, cur and nextLeft → O(1)',
        },
      },
    },
  ],
};

export default spec;
