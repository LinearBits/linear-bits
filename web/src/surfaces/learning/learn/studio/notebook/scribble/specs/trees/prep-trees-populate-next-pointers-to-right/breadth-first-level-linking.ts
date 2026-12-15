import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the perfect tree [1, 2, 3, 4, 5, 6, 7] → next links 2→3, 4→5, 5→6, 6→7
 * (1, 3 and 7 end their rows with next = nil).
 * Instrumented alternate (queue is a slice read through head; nothing is removed):
 *   row: head 0, levelEnd 1   take 1 (first, no rope); 2, 3 join → queue [1 2 3];  1.next = nil
 *   row: head 1, levelEnd 3   take 2 (first); 4, 5 join · take 3: 2.next = 3; 6, 7 join;  3.next = nil
 *   row: head 3, levelEnd 7   take 4 (first) · take 5: 4.next = 5 · take 6: 5.next = 6
 *                             · take 7: 6.next = 7;  7.next = nil
 *   head 7 = len(queue) → stop. The slice ends holding all 7 kids.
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

const spec: ScribbleSpec = {
  itemId: 'prep-trees-populate-next-pointers-to-right',
  solution: {
    approachId: 'breadth-first-level-linking',
    label: 'Breadth-first level linking',
    file: 'variants/breadth-first-level-linking.go',
  },
  title: 'Next Pointers with a waiting line',
  kicker: 'Line the pyramid kids up row by row and tie each one to the kid before it',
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
        footer: 'This time: line the kids up and tie each to the next.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk the ropes, or a waiting line?',
      tone: 'pink',
      body: [
        'The main way walks along a row by the ropes it already tied and ties the row below. It needs no extra space at all.',
        'This way is plainer: put the kids in a [[pink|waiting line]] row by row, and tie each kid to the one taken [[green|just before it]] in the same row. It works on any tree, but the line costs space.',
      ],
      note: 'The line is a queue: kids join at the back and are taken from the front.',
      scene: {
        kind: 'cards',
        headline: 'How to visit a row left to right',
        cards: [
          {
            title: 'Walk the ropes',
            lines: ['walk a tied row', 'tie the row under it', 'the main way'],
            value: 'O(1) extra',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Waiting line',
            lines: ['line up row by row', 'tie to the kid before', 'the line holds every kid'],
            value: 'O(n) extra',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the waiting line. n = number of kids.',
      },
    },
    {
      id: 'idea',
      label: 'Rows stand together',
      title: 'In line, a row is a run of neighbours',
      tone: 'orange',
      body: [
        'Each kid taken from the front sends its left kid, then its right kid, to the back. So the line fills up **row by row**, left to right.',
        'That means right neighbours in a row are neighbours in the line. Before a row starts, [[orange|levelEnd = len(queue)]] marks where it stops.',
      ],
      note: 'Kids who join while a row is being taken belong to the next row: they sit after levelEnd.',
      scene: {
        kind: 'array',
        headline: 'The whole line, once every kid has joined',
        rows: [{ label: 'line', values: [1, 2, 3, 4, 5, 6, 7] }],
        frames: [
          {
            hint: 'Kids joined in this order: 1, then 2 3, then 4 5 6 7. One colour per row.',
            marks: [
              { from: 0, tone: 'yellow', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, to: 6, tone: 'purple', style: 'fill' },
            ],
          },
          {
            hint: 'Inside a row, tie each kid to the one before it. A row’s last kid gets nil.',
            marks: [
              { from: 0, tone: 'yellow', style: 'bracket' },
              { from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 6, tone: 'purple', style: 'bracket' },
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 3, to: 4, tone: 'green' },
              { from: 4, to: 5, tone: 'green' },
              { from: 5, to: 6, tone: 'green' },
            ],
            say: { text: 'no rope crosses from one row to the next', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Take and tie',
      title: 'Take from the front, tie to previous',
      tone: 'green',
      body: [
        'Each row: set levelEnd, forget previous, then take kids until head reaches levelEnd. If there was a previous kid in this row, tie [[green|previous.Next = node]]. Send the kid’s children to the back.',
        'When the row runs out, the last kid taken gets [[pink|next = nil]].',
      ],
      note: 'node = kid just taken; previous = the kid before it in its row; end = levelEnd. Grey = taken earlier. Pink ring = holds nil.',
      scene: {
        kind: 'array',
        headline: 'The queue slice, read through head',
        rows: [{ label: 'queue', values: [1, '', '', '', '', '', ''] }],
        frames: [
          {
            hint: 'Start: the line holds just the top kid, 1. head = 0.',
            pointers: [{ at: 0, label: 'head', tone: 'orange' }],
            board: [{ label: 'previous', value: 'nil' }],
          },
          {
            hint: 'Row 0: levelEnd = 1. Take 1: nobody before it, so no rope. Kids 2, 3 join.',
            values: [[1, 2, 3, '', '', '', '']],
            pointers: [
              { at: 0, label: 'node', tone: 'orange' },
              { at: 1, label: 'end', tone: 'blue' },
            ],
            marks: [{ from: 1, to: 2, tone: 'yellow', style: 'fill' }],
            board: [
              { label: 'previous', value: 'nil' },
              { label: 'rope', value: 'none' },
            ],
          },
          {
            hint: 'head = 1 = levelEnd: row 0 is over. The last kid taken, 1, gets next = nil.',
            pointers: [{ at: 1, label: 'end', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: '1.next', value: 'nil', tone: 'pink' }],
          },
          {
            hint: 'Row 1: levelEnd = 3. Take 2: first of its row, no rope. Kids 4, 5 join.',
            values: [[1, 2, 3, 4, 5, '', '']],
            pointers: [
              { at: 1, label: 'node', tone: 'orange' },
              { at: 3, label: 'end', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 3, to: 4, tone: 'yellow', style: 'fill' },
            ],
            board: [
              { label: 'previous', value: 'nil' },
              { label: 'rope', value: 'none' },
            ],
          },
          {
            hint: 'Take 3: previous is 2, so tie 2 → 3. Kids 6, 7 join the back.',
            values: [[1, 2, 3, 4, 5, 6, 7]],
            pointers: [
              { at: 2, label: 'node', tone: 'orange' },
              { at: 3, label: 'end', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 5, to: 6, tone: 'yellow', style: 'fill' },
            ],
            hops: [{ from: 1, to: 2, tone: 'orange', label: 'tie' }],
            board: [
              { label: 'previous', value: '2' },
              { label: 'rope', value: '2 → 3', tone: 'orange' },
            ],
          },
          {
            hint: 'head = 3 = levelEnd: row 1 is over. The last kid taken, 3, gets next = nil.',
            pointers: [{ at: 3, label: 'end', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'green' }],
            board: [{ label: '3.next', value: 'nil', tone: 'pink' }],
          },
          {
            hint: 'Row 2: levelEnd = 7. Take 4: first of its row, no rope. It has no kids.',
            pointers: [
              { at: 3, label: 'node', tone: 'orange' },
              { at: 7, label: 'end', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 2, tone: 'faint', style: 'fill' }],
            hops: [{ from: 1, to: 2, tone: 'green' }],
            board: [
              { label: 'previous', value: 'nil' },
              { label: 'rope', value: 'none' },
            ],
          },
          {
            hint: 'Take 5: previous is 4, so tie 4 → 5.',
            pointers: [
              { at: 4, label: 'node', tone: 'orange' },
              { at: 7, label: 'end', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 3, tone: 'faint', style: 'fill' }],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 3, to: 4, tone: 'orange', label: 'tie' },
            ],
            board: [
              { label: 'previous', value: '4' },
              { label: 'rope', value: '4 → 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Take 6: tie 5 → 6. Cousins from two families stand side by side in line.',
            pointers: [
              { at: 5, label: 'node', tone: 'orange' },
              { at: 7, label: 'end', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 4, tone: 'faint', style: 'fill' }],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 3, to: 4, tone: 'green' },
              { from: 4, to: 5, tone: 'orange', label: 'tie' },
            ],
            board: [
              { label: 'previous', value: '5' },
              { label: 'rope', value: '5 → 6', tone: 'orange' },
            ],
          },
          {
            hint: 'Take 7: tie 6 → 7.',
            pointers: [
              { at: 6, label: 'node', tone: 'orange' },
              { at: 7, label: 'end', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 5, tone: 'faint', style: 'fill' }],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 3, to: 4, tone: 'green' },
              { from: 4, to: 5, tone: 'green' },
              { from: 5, to: 6, tone: 'orange', label: 'tie' },
            ],
            board: [
              { label: 'previous', value: '6' },
              { label: 'rope', value: '6 → 7', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 2 is over: 7 gets next = nil. head = 7 = len(queue), so the loop ends.',
            pointers: [{ at: 7, label: 'head', tone: 'orange' }],
            marks: [
              { from: 0, to: 6, tone: 'faint', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 3, to: 4, tone: 'green' },
              { from: 4, to: 5, tone: 'green' },
              { from: 5, to: 6, tone: 'green' },
            ],
            board: [
              { label: '7.next', value: 'nil', tone: 'pink' },
              { label: 'ropes tied', value: '4', tone: 'green' },
            ],
            say: { text: 'the slice still holds all 7 kids', tone: 'purple' },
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
        'Four ropes were tied: [[green|2 → 3]], [[green|4 → 5]], [[green|5 → 6]] and [[green|6 → 7]]. Kids 1, 3 and 7 end their rows and hold nil.',
        'The same ropes as the main way, found by standing in line instead of walking ropes.',
      ],
      note: 'The function returns the same root, 1; only the next links changed.',
      scene: {
        ...tree,
        headline: 'The ropes the line tied',
        frames: [
          {
            hint: 'Each row reads left to right along its ropes; 1, 3 and 7 hold nil.',
            nodes: { '1': 'done', '3': 'done', '7': 'done' },
            tones: { '1': 'pink', '3': 'pink', '7': 'pink' },
            tags: { '1': 'nil', '3': 'nil', '7': 'nil' },
            edges: [
              { from: '2', to: '3', tone: 'green', style: 'bold' },
              { from: '4', to: '5', tone: 'green', style: 'bold' },
              { from: '5', to: '6', tone: 'green', style: 'bold' },
              { from: '6', to: '7', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'ropes', value: '4', tone: 'green' },
              { label: 'nil', value: '1, 3, 7', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price of a line',
      title: 'The line keeps every kid',
      tone: 'red',
      body: [
        'Every kid joins the line once and is taken once, so the work is one step per kid, just like the main way.',
        'But head only walks forward; nobody is thrown out of the slice. By the end it holds [[red|every kid]]. Walking the ropes needs just three pointers.',
      ],
      note: 'Even a line that dropped kids from the front would still hold a whole bottom row: about half of them.',
      scene: {
        kind: 'growth',
        headline: 'Boxes in the queue slice at the end',
        rows: [
          { left: 'our 7 kids', right: '7 boxes' },
          { left: '1,023 kids', right: '1,023 boxes' },
          { left: '1 million', right: '1 million boxes' },
        ],
        mood: 'worried',
        footer: 'Walking the ropes: leftmost, cur, nextLeft. Always 3.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop runs once per row and fixes levelEnd. The inner loop takes kids with head++, ties previous to each new kid, and sends the children to the back.',
      ],
      note: 'previous starts as nil for each row, so a row’s first kid is never tied to the row above.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n\tNext        *TreeNode\n}\n\nfunc populateNextPointersToRight(root *TreeNode) *TreeNode {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tqueue := []*TreeNode{root}\n\tfor head := 0; head < len(queue); {\n\t\tlevelEnd := len(queue)\n\t\tvar previous *TreeNode\n\t\tfor head < levelEnd {\n\t\t\tnode := queue[head]\n\t\t\thead++\n\t\t\tif previous != nil {\n\t\t\t\tprevious.Next = node\n\t\t\t}\n\t\t\tprevious = node\n\t\t\tif node.Left != nil {\n\t\t\t\tqueue = append(queue, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tqueue = append(queue, node.Right)\n\t\t\t}\n\t\t}\n\t\tprevious.Next = nil\n\t}\n\treturn root\n}',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no pyramid?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no top kid there is nobody to put in line.',
          },
          {
            match: 'return nil',
            note: 'nothing to tie',
            tone: 'yellow',
            role: 'result',
            why: 'An empty tree comes back as it is.',
          },
          {
            match: 'queue := []*TreeNode{root}',
            note: 'the line starts with the top kid',
            tone: 'yellow',
            role: 'setup',
            why: 'The waiting line lines kids up row by row, so right neighbours stand next to each other.',
          },
          {
            match: 'for head := 0; head < len(queue); {',
            note: 'one row per round',
            tone: 'blue',
            role: 'loop',
            why: 'Nobody is removed; the walk ends when head reaches the end of the slice.',
          },
          {
            match: 'levelEnd := len(queue)',
            note: 'this row stops here in line',
            tone: 'blue',
            role: 'setup',
            why: 'Kids who join during the row land after levelEnd, so they wait for the next row.',
          },
          {
            match: 'var previous *TreeNode',
            note: 'nobody before a row’s first kid',
            tone: 'purple',
            role: 'setup',
            why: 'Resetting each row keeps a row’s first kid from being tied to the row above.',
          },
          {
            match: 'for head < levelEnd {',
            note: 'take this row’s kids',
            tone: 'orange',
            role: 'loop',
            why: 'Exactly up to levelEnd: 1, then 2 and 3, then 4 to 7.',
          },
          {
            match: 'node := queue[head]',
            note: 'the kid at the front',
            tone: 'orange',
            role: 'lookup',
            why: 'Reading at head is taking from the front without shrinking the slice.',
          },
          {
            match: 'head++',
            note: '…and move head past them',
            tone: 'orange',
            role: 'move',
            why: 'The slice never shrinks, so by the end it holds every kid: O(n) space.',
          },
          {
            match: 'if previous != nil {',
            note: 'someone before me in this row?',
            tone: 'green',
            role: 'guard',
            why: 'The first kid of a row has nobody to receive a rope from.',
          },
          {
            match: 'previous.Next = node',
            note: 'tie the kid before to this one',
            tone: 'green',
            role: 'move',
            why: 'In line, the kid taken just before is my left neighbour: 4 → 5, 5 → 6, 6 → 7.',
          },
          {
            match: 'previous = node',
            note: 'remember who to tie next',
            tone: 'purple',
            role: 'update',
            why: 'The next kid taken in this row gets this kid’s rope.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a left kid?',
            tone: 'yellow',
            role: 'guard',
            why: 'The bottom row has no kids; this way also works on trees that are not perfect.',
          },
          {
            match: 'queue = append(queue, node.Left)',
            note: 'children join the back…',
            tone: 'yellow',
            role: 'push',
            why: 'Left first keeps the next row in left-to-right order.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a right kid?',
            tone: 'yellow',
            role: 'guard',
            why: 'Each side is checked on its own.',
          },
          {
            match: 'queue = append(queue, node.Right)',
            note: '…left, then right',
            tone: 'yellow',
            role: 'push',
            why: 'The right kid stands right after its sibling in line.',
          },
          {
            match: 'previous.Next = nil',
            note: 'the row’s last kid holds nil',
            tone: 'pink',
            role: 'move',
            why: '1, 3 and 7 end their rows; nobody stands to their right.',
          },
          {
            match: 'return root',
            note: 'same root, ropes tied',
            tone: 'pink',
            role: 'result',
            why: 'Only the next links changed; the pyramid is the same.',
          },
        ],
        cost: {
          time: 'each kid joins once and is taken once → O(n)',
          space: 'the queue slice keeps every kid → O(n)',
        },
      },
    },
  ],
};

export default spec;
