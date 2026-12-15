import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example 1 (loop): 3 → 2 → 0 → -4 → back to 2 (loopAt = 1) → true.
 * Instrumented variant (visited = map keyed by node address):
 *   at 3: new (size 1) · at 2: new (2) · at 0: new (3) · at -4: new (4)
 *   at 2 again: seen → return true (4 nodes chalked, 5 checks)
 * Example 2 (no loop): 1 → 2 → 3 → 4 → nil → false.
 *   at 1, 2, 3, 4: new (sizes 1..4) · node = nil → loop ends → return false
 * Identity case (extra, small): three distinct nodes 1 → 2 → 1 → nil.
 *   the variant returns false (three different addresses); a set of VALUES
 *   would see 1 twice and wrongly return true — instrumented both.
 */

const lasso: GraphScene['nodes'] = [
  { id: '3', x: 4, y: 50 },
  { id: '2', x: 32, y: 50 },
  { id: '0', x: 64, y: 8 },
  { id: '-4', x: 64, y: 92 },
];

const loopEdges: GraphScene['edges'] = [
  { from: '3', to: '2' },
  { from: '2', to: '0' },
  { from: '0', to: '-4' },
  { from: '-4', to: '2' },
];

const line: GraphScene['nodes'] = [
  { id: '1', x: 4, y: 50 },
  { id: '2', x: 26, y: 50 },
  { id: '3', x: 48, y: 50 },
  { id: '4', x: 70, y: 50 },
  { id: 'N', x: 92, y: 50 },
];

const lineEdges: GraphScene['edges'] = [
  { from: '1', to: '2' },
  { from: '2', to: '3' },
  { from: '3', to: '4' },
  { from: '4', to: 'N' },
];

/** Three different stones; the first and the last are both painted 1. */
const twins: GraphScene['nodes'] = [
  { id: 'a', x: 8, y: 50 },
  { id: 'b', x: 36, y: 50 },
  { id: 'c', x: 64, y: 50 },
  { id: 'N', x: 92, y: 50 },
];

const twinEdges: GraphScene['edges'] = [
  { from: 'a', to: 'b' },
  { from: 'b', to: 'c' },
  { from: 'c', to: 'N' },
];

const twinLabels = { a: '1', b: '2', c: '1', N: 'nil' };
const twinTags = { a: '#1', b: '#2', c: '#3' };
const chalked = (...items: string[]) => ({ label: 'chalked', items });

const spec: ScribbleSpec = {
  itemId: 'linked-list-cycle',
  solution: {
    approachId: 'identity-visited-set',
    label: 'Identity visited set',
    file: 'variants/identity-visited-set.go',
  },
  title: 'Linked List Cycle with chalk marks',
  kicker: 'Chalk every stone you step on; a chalked stone underfoot means the path loops',
  steps: [
    {
      id: 'story',
      label: 'The stone path',
      title: 'Does the path end, or loop?',
      tone: 'teal',
      body: [
        'A path of stepping stones crosses a pond. Each stone has an arrow painted on it, pointing to the **next** stone. You can only see one arrow at a time.',
        'Either the arrows lead to the far bank (the path ends), or one arrow points back to an earlier stone and the path [[teal|loops forever]]. Which is it? You cross with a stick of [[orange|chalk]] in your pocket.',
      ],
      note: 'In list words: each node points to the next. A **cycle** is when following next pointers reaches the same node twice.',
      scene: {
        kind: 'story',
        headline: 'Follow the arrows: bank, or round and round?',
        props: [
          { icon: 'water', label: 'Stone path', sub: 'one arrow each', tone: 'teal', badge: '4' },
          { icon: 'person', label: 'You', sub: '1 stone a step', tone: 'green' },
          { icon: 'letters', label: 'Chalk', sub: 'mark every stone', tone: 'orange' },
          { icon: 'flag', label: 'Answer', sub: 'loop: yes or no', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'walk', tone: 'faint' },
          { from: 1, to: 2, label: 'mark', tone: 'faint' },
          { from: 2, to: 3, label: 'seen?', tone: 'faint', dashed: true },
        ],
        footer: 'Path 3 → 2 → 0 → -4 → 2. This time: chalk each stone.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two runners, or chalk marks?',
      tone: 'pink',
      body: [
        'The main way sends two runners, a slow tortoise and a fast hare, and needs no chalk at all.',
        'This way is the easy idea: put a [[orange|chalk mark]] on every stone you step on. Step onto a stone that is already chalked and you have been here before: the path [[pink|loops]]. Reach the far bank and it does not.',
      ],
      note: 'Both take O(n) steps. The chalk costs one mark per stone, O(n) memory, while the runners only ever need two pointers.',
      scene: {
        kind: 'cards',
        headline: 'Both find the loop; one needs chalk',
        cards: [
          {
            title: 'Two runners',
            lines: ['slow: 1 stone, fast: 2', 'fast lands on slow → loop', 'the main way'],
            value: '0 marks',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Chalk marks',
            lines: ['chalk each stone you visit', 'chalked again → loop', 'one mark per stone'],
            value: 'n marks',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the chalk marks.',
      },
    },
    {
      id: 'identity',
      label: 'Chalk the stone',
      title: 'Chalk the stone, not its number',
      tone: 'orange',
      body: [
        'Two different stones can carry the **same** number. If you only wrote numbers in a notebook, a path like 1 → 2 → 1 would look like a loop, but it is not.',
        'So the chalk goes on the [[orange|stone itself]]. In Go the chalk is a map keyed by the node’s address, so two nodes holding 1 are still two different keys.',
      ],
      note: 'A tiny extra path, just for this idea: three different stones, the first and the third both painted 1.',
      scene: {
        kind: 'graph',
        headline: 'Two stones are both painted 1',
        directed: true,
        nodes: twins,
        edges: twinEdges,
        frames: [
          {
            hint: 'Start: stones #1 and #3 are different stones, but both are painted 1.',
            labels: twinLabels,
            tags: twinTags,
          },
          {
            hint: 'A notebook of numbers reads 1, 2, 1. It sees 1 twice and wrongly shouts “loop!”.',
            labels: twinLabels,
            tags: twinTags,
            tones: { a: 'red', c: 'red' },
            edges: [
              { from: 'a', to: 'b', tone: 'red' },
              { from: 'b', to: 'c', tone: 'red' },
            ],
            strip: { label: 'numbers', items: ['1', '2', '1'] },
            board: [{ label: 'by number', value: 'loop? wrong!', tone: 'red' }],
          },
          {
            hint: 'Chalk on the stones: #1, #2, #3 are all new, then the bank. No loop.',
            labels: twinLabels,
            tags: twinTags,
            nodes: { a: 'visited', b: 'visited', c: 'visited', N: 'done' },
            edges: [
              { from: 'a', to: 'b', tone: 'green' },
              { from: 'b', to: 'c', tone: 'green' },
              { from: 'c', to: 'N', tone: 'green' },
            ],
            strip: chalked('#1', '#2', '#3'),
            board: [{ label: 'by stone', value: 'no loop ✓', tone: 'green' }],
            say: { text: 'same number, different stone', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'loop-walk',
      label: 'The loop walk',
      title: 'Chalk your way round the loop',
      tone: 'green',
      body: [
        'Start on stone 3. On every stone, look for chalk first. [[green|No chalk]]: chalk it and follow its arrow. [[pink|Chalk]]: you have been here, so the path loops.',
      ],
      note: 'The list of chalked stones is the visited map. A map has no order; the list just shows them in the order they were chalked.',
      scene: {
        kind: 'graph',
        headline: 'Arrow from -4 leads back to 2',
        directed: true,
        nodes: lasso,
        edges: loopEdges,
        frames: [
          {
            hint: 'Start: node is the head, stone 3. Nothing is chalked yet.',
            nodes: { '3': 'current' },
            tags: { '3': 'node' },
            board: [{ label: 'chalk marks', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Stone 3: no chalk. Chalk it, then follow its arrow.',
            nodes: { '3': 'current' },
            tags: { '3': 'node' },
            strip: chalked('3'),
            board: [{ label: 'check', value: '3: no chalk', tone: 'green' }],
          },
          {
            hint: 'Stone 2: no chalk. Chalk it and step on.',
            nodes: { '3': 'visited', '2': 'current' },
            tags: { '2': 'node' },
            edges: [{ from: '3', to: '2', tone: 'green', style: 'bold' }],
            strip: chalked('3', '2'),
            board: [{ label: 'check', value: '2: no chalk', tone: 'green' }],
          },
          {
            hint: 'Stone 0: no chalk. Chalk it and step on.',
            nodes: { '3': 'visited', '2': 'visited', '0': 'current' },
            tags: { '0': 'node' },
            edges: [{ from: '2', to: '0', tone: 'green', style: 'bold' }],
            strip: chalked('3', '2', '0'),
            board: [{ label: 'check', value: '0: no chalk', tone: 'green' }],
          },
          {
            hint: 'Stone -4: no chalk. Chalk it. Its arrow points back to stone 2.',
            nodes: { '3': 'visited', '2': 'visited', '0': 'visited', '-4': 'current' },
            tags: { '-4': 'node' },
            edges: [{ from: '0', to: '-4', tone: 'green', style: 'bold' }],
            strip: chalked('3', '2', '0', '-4'),
            board: [{ label: 'check', value: '-4: no chalk', tone: 'green' }],
          },
          {
            hint: 'Stone 2 again, and it is already chalked! You have been here: the path loops.',
            nodes: { '3': 'visited', '2': 'current', '0': 'visited', '-4': 'visited' },
            tags: { '2': 'node' },
            tones: { '2': 'pink' },
            edges: [{ from: '-4', to: '2', tone: 'pink', style: 'bold' }],
            strip: chalked('3', '2', '0', '-4'),
            board: [
              { label: 'check', value: '2: chalked!', tone: 'pink' },
              { label: 'chalk marks', value: '4', tone: 'orange' },
            ],
            say: { text: 'seen before → return true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'ending-walk',
      label: 'The path that ends',
      title: 'Chalk a path that ends',
      tone: 'blue',
      body: [
        'Now a different path: 1 → 2 → 3 → 4, and stone 4 points to the far bank, [[blue|nil]]. Same rules: check for chalk, chalk, step on.',
      ],
      note: 'Every stone gets chalked exactly once. Reaching nil ends the walk with no repeat.',
      scene: {
        kind: 'graph',
        headline: 'Stone 4 points to the bank (nil)',
        directed: true,
        nodes: line,
        edges: lineEdges,
        frames: [
          {
            hint: 'Start: node is the head, stone 1. Nothing is chalked yet.',
            labels: { N: 'nil' },
            nodes: { '1': 'current' },
            tags: { '1': 'node' },
            board: [{ label: 'chalk marks', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Stone 1: no chalk. Chalk it and step on.',
            labels: { N: 'nil' },
            nodes: { '1': 'current' },
            tags: { '1': 'node' },
            strip: chalked('1'),
          },
          {
            hint: 'Stone 2: no chalk. Chalk it and step on.',
            labels: { N: 'nil' },
            nodes: { '1': 'visited', '2': 'current' },
            tags: { '2': 'node' },
            edges: [{ from: '1', to: '2', tone: 'green', style: 'bold' }],
            strip: chalked('1', '2'),
          },
          {
            hint: 'Stone 3: no chalk. Chalk it and step on.',
            labels: { N: 'nil' },
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tags: { '3': 'node' },
            edges: [{ from: '2', to: '3', tone: 'green', style: 'bold' }],
            strip: chalked('1', '2', '3'),
          },
          {
            hint: 'Stone 4: no chalk. Chalk it. Its arrow points to the bank.',
            labels: { N: 'nil' },
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            tags: { '4': 'node' },
            edges: [{ from: '3', to: '4', tone: 'green', style: 'bold' }],
            strip: chalked('1', '2', '3', '4'),
          },
          {
            hint: 'node is nil: the far bank. No chalked stone came up twice, so no loop.',
            labels: { N: 'nil' },
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'visited', N: 'done' },
            tags: { N: 'node' },
            edges: [{ from: '4', to: 'N', tone: 'blue', style: 'bold' }],
            strip: chalked('1', '2', '3', '4'),
            board: [{ label: 'chalk marks', value: '4', tone: 'orange' }],
            say: { text: 'node == nil → return false', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'On the first path, stone [[pink|2]] turned up chalked on the fifth check, so the answer is **true**: the path loops.',
        'On the second path the walk reached nil after chalking 4 stones, so the answer is **false**.',
      ],
      note: 'Bonus: the first chalked stone you meet again, 2, is exactly where the loop begins. The two runners met on -4 instead.',
      scene: {
        kind: 'graph',
        headline: 'The loop starts at stone 2',
        directed: true,
        nodes: lasso,
        edges: loopEdges,
        frames: [
          {
            hint: 'The loop is 2 → 0 → -4 → 2. The chalk caught the repeat at its door, stone 2.',
            nodes: { '3': 'visited', '2': 'current', '0': 'done', '-4': 'done' },
            tags: { '2': 'again' },
            edges: [
              { from: '2', to: '0', tone: 'pink' },
              { from: '0', to: '-4', tone: 'pink' },
              { from: '-4', to: '2', tone: 'pink' },
            ],
            board: [
              { label: 'loop path', value: 'true', tone: 'pink' },
              { label: 'ending path', value: 'false', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How much chalk',
      title: 'Chalk for every stone',
      tone: 'purple',
      body: [
        'The walk is quick: each stone is checked once, plus one repeat on a looping path. But the chalk grows with the path: one mark for every stone.',
        'That is the trade: the chalk is simple to get right, while the two runners carry no chalk at all.',
      ],
      note: 'Each map lookup is about one step, so the whole walk is O(n) time, the same as the runners.',
      scene: {
        kind: 'growth',
        headline: 'Chalk marks a long path needs',
        rows: [
          { left: '4 stones', right: '4 chalk marks' },
          { left: '1,000 stones', right: '1,000 chalk marks' },
          { left: '1 million', right: '1 million marks' },
        ],
        mood: 'worried',
        footer: 'Two runners: always just 2 pointers.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'visited is the chalk: a map whose keys are node addresses, so it marks stones, not numbers. The for loop is the walk from the head to nil.',
      ],
      note: 'struct{}{} is an empty value: the map only cares whether a key is there.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc hasCycle(head *ListNode) bool {\n\tvisited := make(map[*ListNode]struct{})\n\tfor node := head; node != nil; node = node.Next {\n\t\tif _, seen := visited[node]; seen {\n\t\t\treturn true\n\t\t}\n\t\tvisited[node] = struct{}{}\n\t}\n\treturn false\n}',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'each stone points to the next',
            tone: 'teal',
            role: 'setup',
            why: 'Each stone only knows the next one, so a loop never reaches nil: the walk needs another way to stop.',
          },
          {
            match: 'visited := make',
            note: 'the chalk, keyed by stone',
            tone: 'orange',
            role: 'setup',
            why: 'Keyed by the stone itself, not its number, so two stones that both say 1 stay different.',
          },
          {
            match: 'for node := head',
            note: 'walk until the bank (nil)',
            tone: 'blue',
            role: 'loop',
            why: 'Follows the arrows one stone at a time; with no loop it ends at nil.',
          },
          {
            match: 'if _, seen := visited[node]',
            note: 'chalk on this stone?',
            tone: 'pink',
            role: 'lookup',
            why: 'The map answers “been here?” in one step, at the cost of memory for every stone chalked.',
          },
          {
            match: 'return true',
            note: 'been here before → loop',
            tone: 'pink',
            role: 'result',
            why: 'Stepping on stone 2 again means the path bends back on itself.',
          },
          {
            match: 'visited[node] = struct{}{}',
            note: 'chalk it',
            tone: 'orange',
            role: 'store',
            why: 'Chalks the stone so a second visit will be noticed: 3, 2, 0 and -4 get chalk.',
          },
          {
            match: 'return false',
            note: 'reached nil → no loop',
            tone: 'blue',
            role: 'result',
            why: 'Every stone was new and the path ended, so there is no loop.',
          },
        ],
        cost: {
          time: 'each stone checked once, plus one repeat → O(n)',
          space: 'one chalk mark per stone → O(n)',
        },
      },
    },
  ],
};

export default spec;
