import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, null, 5, null, 4, 7] → [1, 3, 4, 7].
 * (1 on top; 2 left, 3 right; 5 is 2's right child; 4 is 3's right child; 7 is 5's left child.)
 * Instrumented Go (queue is one slice; head walks along it, nothing is removed):
 *   floor 0: levelEnd 1. take 1 → queue [1 2 3], head 1 = levelEnd → add 1     res [1]
 *   floor 1: levelEnd 3. take 2 → queue [1 2 3 5], head 2
 *                        take 3 → queue [1 2 3 5 4], head 3 = levelEnd → add 3  res [1 3]
 *   floor 2: levelEnd 5. take 5 → queue [1 2 3 5 4 7], head 4
 *                        take 4 → head 5 = levelEnd → add 4                    res [1 3 4]
 *   floor 3: levelEnd 6. take 7 → head 6 = levelEnd → add 7                    res [1 3 4 7]
 *   head 6 = len(queue) → done.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '5', x: 42, y: 60 },
    { id: '4', x: 88, y: 60 },
    { id: '7', x: 30, y: 88 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '5' },
    { from: '3', to: '4' },
    { from: '5', to: '7' },
  ],
};

const DEPTH = { '1': 'd0', '2': 'd1', '3': 'd1', '5': 'd2', '4': 'd2', '7': 'd3' };

/**
 * Seen-from-the-right lanterns pink, taken-but-hidden ones faded grey (dim), lanterns waiting in the
 * queue yellow, the lantern just taken ringed (pink if it was added, orange if not).
 */
function sweep(
  seen: string[],
  hidden: string[],
  queued: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of hidden) nodes[id] = 'dim';
  for (const id of queued) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  for (const id of seen) {
    nodes[id] = 'done';
    tones[id] = 'pink';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = seen.includes(now) ? 'pink' : 'orange';
  }
  return { nodes, tones, tags: DEPTH };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-binary-tree-right-side-view',
  solution: {
    approachId: 'level-order-last-node',
    label: 'Level-order last node',
    file: 'variants/level-order-last-node.go',
  },
  title: 'Right Side View floor by floor',
  kicker: 'Sweep each floor left to right; its last lantern is the one you see',
  steps: [
    {
      id: 'story',
      label: 'Lanterns on a tree',
      title: 'What can you see from the right?',
      tone: 'teal',
      body: [
        'Six lanterns hang on a tree, floor by floor. You stand far off to the [[teal|right]] and look at it.',
        'On each floor you only see the lantern nearest to you, the **rightmost** one. The others hide behind it. List what you see, top floor to bottom.',
      ],
      note: 'A floor with only one lantern shows that lantern, even if it hangs far to the left.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, -, 5, -, 4, 7]',
        props: [
          { icon: 'tree', label: 'Lantern tree', sub: '6 lanterns', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'You', sub: 'on the right side', tone: 'orange' },
          { icon: 'book', label: 'Your list', sub: 'one per floor', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'looks at', tone: 'faint' },
          { from: 1, to: 2, label: 'writes', tone: 'faint', dashed: true },
        ],
        footer: 'This time: sweep each floor, left to right.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'First on a floor, or last on a floor?',
      tone: 'pink',
      body: [
        'The main way walks deep, visiting the right child before the left, and keeps the **first** lantern it reaches on each floor.',
        'This way sweeps the tree [[green|one floor at a time]], left to right, like reading lines of a book. The **last** lantern of each floor is the rightmost one, the one you see.',
      ],
      note: 'Both visit every lantern once. They just meet them in a different order.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find each floor’s rightmost',
        cards: [
          {
            title: 'Right side first',
            lines: ['go deep, right child first', 'keep the first per floor', 'the main way'],
            value: 'first',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Floor by floor',
            lines: [
              'a queue, floor by floor',
              'left to right on a floor',
              'keep the last per floor',
            ],
            value: 'last',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the floor-by-floor sweep.',
      },
    },
    {
      id: 'floors',
      label: 'Number the floors',
      title: 'Every lantern sits on a floor',
      tone: 'blue',
      body: [
        'Call the top floor **depth 0**; each step down a ladder adds 1. The tags show each lantern’s depth.',
        'Your answer needs exactly one lantern per floor, so it has as many numbers as there are floors: here 4.',
      ],
      note: 'Depth 3 has only lantern 7, so 7 must be in the answer.',
      scene: {
        ...tree,
        headline: 'Tags = depth (d0 is the top floor)',
        frames: [
          {
            hint: 'Four floors: d0 has 1; d1 has 2 and 3; d2 has 5 and 4; d3 has only 7.',
            tags: DEPTH,
            tones: { '7': 'red' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The queue',
      title: 'In the queue, each floor sits together',
      tone: 'orange',
      body: [
        'Put the top lantern in a [[yellow|queue]], a waiting line. Each time you take a lantern from the front, its children join the back, left child first.',
        'Then the line holds the floors one after another, each floor left to right. Mark where a floor ends: its **last** lantern is the one you see.',
      ],
      note: 'The code knows where a floor ends: when a floor starts, every lantern still waiting in the queue belongs to it.',
      scene: {
        kind: 'array',
        headline: 'Everyone who ever joins the queue, in order',
        rows: [{ label: 'queue', values: [1, 2, 3, 5, 4, 7] }],
        frames: [
          {
            hint: 'Floors in the line: [1], then [2 3], then [5 4], then [7]. The last of each is circled.',
            marks: [
              { from: 0, to: 0, tone: 'blue', style: 'bracket' },
              { from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 4, tone: 'blue', style: 'bracket' },
              { from: 5, to: 5, tone: 'purple', style: 'bracket' },
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 5, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'last of each floor = seen from the right', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Sweep the floors',
      title: 'Take from the front, add at the back',
      tone: 'green',
      body: [
        'When a floor starts, [[purple|levelEnd]] = how long the queue is. Take lanterns from the front, moving [[blue|head]] on, and line up their children at the back.',
        'When head reaches levelEnd, the lantern just taken was the floor’s last: [[pink|add it]].',
      ],
      note: 'Yellow = waiting in the queue. Pink = in the list. Orange = just taken, not the last. Grey = taken, but hidden behind a pink one.',
      scene: {
        ...tree,
        headline: 'Tags = depth',
        frames: [
          {
            hint: 'The queue holds just the top lantern. Floor 0 starts: levelEnd = 1.',
            ...sweep([], [], ['1'], null),
            strip: { label: 'queue', items: ['1'] },
            board: [
              { label: 'head', value: '0', tone: 'blue' },
              { label: 'levelEnd', value: '1', tone: 'purple' },
              { label: 'res', value: '[]', tone: 'pink' },
            ],
          },
          {
            hint: 'Take 1, line up 2 then 3. head = 1 = levelEnd: 1 is the last on floor 0. Add 1.',
            ...sweep(['1'], [], ['2', '3'], '1'),
            edges: [
              { from: '1', to: '2', tone: 'yellow' },
              { from: '1', to: '3', tone: 'yellow' },
            ],
            strip: { label: 'queue', items: ['2', '3'] },
            board: [
              { label: 'head', value: '1', tone: 'blue' },
              { label: 'levelEnd', value: '1', tone: 'purple' },
              { label: 'res', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Floor 1 starts: levelEnd = 3. Take 2: no left child, line up its right, 5. Not last.',
            ...sweep(['1'], [], ['3', '5'], '2'),
            edges: [{ from: '2', to: '5', tone: 'yellow' }],
            strip: { label: 'queue', items: ['3', '5'] },
            board: [
              { label: 'head', value: '2', tone: 'blue' },
              { label: 'levelEnd', value: '3', tone: 'purple' },
              { label: 'res', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Take 3, line up its right child 4. head = 3 = levelEnd: 3 is floor 1’s last. Add 3.',
            ...sweep(['1', '3'], ['2'], ['5', '4'], '3'),
            edges: [{ from: '3', to: '4', tone: 'yellow' }],
            strip: { label: 'queue', items: ['5', '4'] },
            board: [
              { label: 'head', value: '3', tone: 'blue' },
              { label: 'levelEnd', value: '3', tone: 'purple' },
              { label: 'res', value: '1 3', tone: 'pink' },
            ],
          },
          {
            hint: 'Floor 2 starts: levelEnd = 5. Take 5, line up its left child 7. Not last.',
            ...sweep(['1', '3'], ['2'], ['4', '7'], '5'),
            edges: [{ from: '5', to: '7', tone: 'yellow' }],
            strip: { label: 'queue', items: ['4', '7'] },
            board: [
              { label: 'head', value: '4', tone: 'blue' },
              { label: 'levelEnd', value: '5', tone: 'purple' },
              { label: 'res', value: '1 3', tone: 'pink' },
            ],
          },
          {
            hint: 'Take 4: no children. head = 5 = levelEnd: 4 is floor 2’s last. Add 4.',
            ...sweep(['1', '3', '4'], ['2', '5'], ['7'], '4'),
            strip: { label: 'queue', items: ['7'] },
            board: [
              { label: 'head', value: '5', tone: 'blue' },
              { label: 'levelEnd', value: '5', tone: 'purple' },
              { label: 'res', value: '1 3 4', tone: 'pink' },
            ],
          },
          {
            hint: 'Floor 3 starts: levelEnd = 6. Take 7: no children. head = 6: add 7. Nothing waits.',
            ...sweep(['1', '3', '4', '7'], ['2', '5'], [], '7'),
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'head', value: '6', tone: 'blue' },
              { label: 'levelEnd', value: '6', tone: 'purple' },
              { label: 'res', value: '1 3 4 7', tone: 'pink' },
            ],
            say: { text: '7 is alone on its floor, so it is the last', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'One lantern per floor',
      tone: 'pink',
      body: [
        'From the right you see [[pink|1, 3, 4, 7]]: the last lantern of each of the four floors, top to bottom — the same list the main way makes.',
        'Lanterns 2 and 5 were taken too, but each had a lantern after it on its floor.',
      ],
      note: 'rightSideView([1, 2, 3, null, 5, null, 4, 7]) → [1, 3, 4, 7].',
      scene: {
        kind: 'array',
        headline: 'result, one box per floor',
        rows: [{ label: 'result', values: [1, 3, 4, 7] }],
        frames: [
          {
            hint: 'Box number = floor. Each box was added when head reached that floor’s levelEnd.',
            marks: [{ from: 0, to: 3, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'floors', value: '4' },
              { label: 'hidden', value: '2 and 5' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What it holds',
      title: 'The queue remembers more',
      tone: 'purple',
      body: [
        'Both ways look at every lantern once, so both take O(n) time.',
        'Memory differs. The deep walk only holds one path down the tree. Here the queue is one long slice: head moves along it, but nothing is removed, so it ends up holding [[purple|all 6 lanterns]].',
      ],
      note: 'Even a queue that dropped served lanterns would hold a whole floor at once, up to about half the tree.',
      scene: {
        kind: 'cards',
        headline: 'What each way keeps in memory',
        cards: [
          {
            title: 'Right side first',
            lines: ['one path down the tree', 'plus the list'],
            value: 'O(h)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Floor by floor',
            lines: ['the whole queue slice', 'head only moves along', 'ends with all 6 lanterns'],
            value: 'O(n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Same time; the sweep trades memory for floor order.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop runs one floor at a time; levelEnd marks where the floor stops. The inner loop takes lanterns from the front and lines up their children at the back.',
      ],
      note: 'Taking from the front is just head++: the slice itself never shrinks.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal   int\n\tLeft  *TreeNode\n\tRight *TreeNode\n}\n\nfunc rightSideView(root *TreeNode) []int {\n\tif root == nil {\n\t\treturn []int{}\n\t}\n\tresult := []int{}\n\tqueue := []*TreeNode{root}\n\tfor head := 0; head < len(queue); {\n\t\tlevelEnd := len(queue)\n\t\tfor head < levelEnd {\n\t\t\tnode := queue[head]\n\t\t\thead++\n\t\t\tif node.Left != nil {\n\t\t\t\tqueue = append(queue, node.Left)\n\t\t\t}\n\t\t\tif node.Right != nil {\n\t\t\t\tqueue = append(queue, node.Right)\n\t\t\t}\n\t\t\tif head == levelEnd {\n\t\t\t\tresult = append(result, node.Val)\n\t\t\t}\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no tree: nothing to see, []',
            tone: 'yellow',
            role: 'guard',
            why: 'With no top lantern there is nothing to put in the queue, so the empty list is the answer.',
          },
          {
            match: 'return []int{}',
            note: 'an empty view',
            tone: 'yellow',
            role: 'result',
            why: 'An empty slice, not nil, so the caller always gets a real list back.',
          },
          {
            match: 'result := []int{}',
            note: 'the list of what you see',
            tone: 'pink',
            role: 'setup',
            why: 'It will get exactly one lantern per floor, added when that floor’s last lantern is taken.',
          },
          {
            match: 'queue := []*TreeNode{root}',
            note: 'the line starts with the top lantern',
            tone: 'yellow',
            role: 'setup',
            why: 'A queue serves lanterns in the order they joined, which keeps each floor together, left to right.',
          },
          {
            match: 'for head := 0; head < len(queue); {',
            note: 'one floor per round',
            tone: 'blue',
            role: 'loop',
            why: 'head only moves forward and nothing is removed, so the walk ends when head reaches the end of the slice.',
          },
          {
            match: 'levelEnd := len(queue)',
            note: 'this floor ends here',
            tone: 'purple',
            role: 'setup',
            why: 'When a floor starts, everything still waiting belongs to it, so the queue’s length marks its last lantern.',
          },
          {
            match: 'for head < levelEnd {',
            note: 'take this floor’s lanterns',
            tone: 'blue',
            role: 'loop',
            why: 'Children added during this loop land past levelEnd, so they wait for the next floor’s round.',
          },
          {
            match: 'node := queue[head]',
            note: 'take the lantern at the front…',
            tone: 'blue',
            role: 'lookup',
            why: 'Reading at head is “taking from the front” without shrinking the slice.',
          },
          {
            match: 'head++',
            note: '…and move head on',
            tone: 'blue',
            role: 'move',
            why: 'Moving head is the whole dequeue; the cost is that served lanterns stay in the slice.',
          },
          {
            match: 'if node.Left != nil {',
            note: 'a left child?',
            tone: 'yellow',
            role: 'guard',
            why: 'Only real lanterns join the line; an empty spot would stand in the queue for nothing.',
          },
          {
            match: 'queue = append(queue, node.Left)',
            note: 'children join the back, left first',
            tone: 'yellow',
            role: 'push',
            why: 'Left before right keeps every floor in left-to-right order, so its last one is the rightmost.',
          },
          {
            match: 'if node.Right != nil {',
            note: 'a right child?',
            tone: 'yellow',
            role: 'guard',
            why: 'Lantern 3 has no left child but does have 4 on its right, so each side is checked on its own.',
          },
          {
            match: 'queue = append(queue, node.Right)',
            note: 'right child joins after it',
            tone: 'yellow',
            role: 'push',
            why: 'Joining last on its floor is what makes a right child the lantern you see.',
          },
          {
            match: 'if head == levelEnd {',
            note: 'was that the floor’s last?',
            tone: 'orange',
            role: 'compare',
            why: 'head just passed the floor’s end, so this lantern has nobody to its right on this floor.',
          },
          {
            match: 'result = append(result, node.Val)',
            note: 'yes: the one you see',
            tone: 'pink',
            role: 'push',
            why: 'Floors are finished top to bottom, so the list fills in order: 1, 3, 4, 7.',
          },
          {
            match: 'return result',
            note: 'one lantern per floor',
            tone: 'pink',
            role: 'result',
            why: 'The queue is used up, every floor is done: [1, 3, 4, 7].',
          },
        ],
        cost: {
          time: 'every lantern lined up and taken once → O(n)',
          space: 'the queue slice keeps every lantern → O(n)',
        },
      },
    },
  ],
};

export default spec;
