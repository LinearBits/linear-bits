import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [-1, 0, 3, 5, 9, 12]. target 5 → 3, target 2 → -1 (the reference spec's jars).
 * Instrumented trace of lowerBound(left, right), right left out; a call is written "left-right":
 *   target 5: 0-6 mid 3 (5 ≥ 5) → 0-3 mid 1 (0 < 5) → 2-3 mid 2 (3 < 5) → 3-3 empty → 3;
 *             3 climbs back through 2-3, 0-3, 0-6; nums[3] = 5 → 3.
 *   target 2: 0-6 mid 3 (5 ≥ 2) → 0-3 mid 1 (0 < 2) → 2-3 mid 2 (3 ≥ 2) → 2-2 empty → 2;
 *             nums[2] = 3 ≠ 2 → -1.
 * Both searches make 4 calls and peek at spots 3, 1, 2.
 */

const jars = [-1, 0, 3, 5, 9, 12];

const spec: ScribbleSpec = {
  itemId: 'binary-search-recursive',
  solution: {
    approachId: 'recursive-half-open-lower-bound',
    label: 'Recursive half-open lower bound',
    file: 'variants/recursive-half-open-lower-bound.go',
  },
  title: 'Recursive search, half-open',
  kicker: 'A line of helpers, each passing on half the shelf until a window is empty',
  steps: [
    {
      id: 'story',
      label: 'The helpers',
      title: 'Pass half the shelf to a helper',
      tone: 'teal',
      body: [
        'Six jars stand in order: **−1, 0, 3, 5, 9, 12**. You want the spot of the jar with [[pink|5]], or −1 if there is none.',
        'You peek at the middle jar only. Then you hand a smaller window to a **helper**, who does exactly the same thing. The last helper calls out a spot.',
      ],
      note: 'Each helper is one call of the same function, with its own left and right.',
      scene: {
        kind: 'story',
        headline: 'Each helper peeks once, then passes it on',
        props: [
          { icon: 'shelf', label: 'Six jars', sub: '−1 0 3 5 9 12', tone: 'orange', badge: '6' },
          { icon: 'person', label: 'You', sub: 'peek, then pass', tone: 'blue' },
          { icon: 'robot', label: 'Helper', sub: 'gets half', tone: 'purple' },
          { icon: 'flag', label: 'Answer', sub: 'spot, or −1', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'half', tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'This time helpers find where 5 goes; then you check it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Stop on a match, or find the border?',
      tone: 'pink',
      body: [
        'In the main way each helper peeks at mid and stops the moment it sees the 5. A helper handed an empty window says −1.',
        'Here no helper ever checks for “equal”. Each one only asks [[orange|is mid smaller than 5?]] and passes on half, until a window is empty. That empty spot is the border: where 5 is, or would go. You check it **once**, at the very end.',
      ],
      note: 'Same O(log n) time and stack. It never stops early, so it can peek a little more.',
      scene: {
        kind: 'cards',
        headline: 'Two kinds of helper',
        cards: [
          {
            title: 'Closed calls',
            lines: ['window lo to hi', 'stop when mid is 5', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'Half-open calls',
            lines: ['right end left out', 'find the first lid ≥ 5', 'check once at the end'],
            value: 'O(log n)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Both stack up about log n waiting calls.',
      },
    },
    {
      id: 'rules',
      label: 'Three rules',
      title: 'What every helper does',
      tone: 'purple',
      body: [
        'A helper gets a window from **left** up to **right**, with right left out: 0-6 means spots 0 to 5. If left = right the window is empty: hand back [[purple|left]].',
        'Otherwise peek at mid. Smaller than 5? The border is right of mid: ask about [[blue|mid + 1 to right]]. Big enough? Then mid becomes the new right: ask about [[orange|left to mid]].',
      ],
      note: 'The empty window is the base case. It is what stops the calls.',
      scene: {
        kind: 'cards',
        headline: 'Every call follows the same three rules',
        cards: [
          {
            title: 'Empty window',
            lines: ['left = right', 'hand back left'],
            value: 'stop',
            tone: 'purple',
          },
          {
            title: 'Too small',
            lines: ['lid at mid < 5', 'ask mid+1..right'],
            value: 'go right',
            tone: 'blue',
          },
          {
            title: 'Big enough',
            lines: ['lid at mid ≥ 5', 'ask left..mid'],
            value: 'go left',
            tone: 'orange',
          },
        ],
        footer: 'No “equal” rule: the 5 itself counts as big enough.',
      },
    },
    {
      id: 'walk-five',
      label: 'Find the 5',
      title: 'Calls pile up on the way down',
      tone: 'green',
      body: [
        'Each new call goes on top of the **stack** of calls still waiting. Watch the window shrink: 0-6, 0-3, 2-3, then the empty 3-3.',
        'The very first peek lands on the 5! But helpers never check for equal, so the calls keep going until a window is empty.',
      ],
      note: 'A call written 0-3 searches spots 0, 1 and 2: the 3 is left out.',
      scene: {
        kind: 'array',
        headline: 'Looking for 5',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'The first call gets the whole shelf: 0-6. The 6 is one past the last spot.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['0-6'] },
            board: [{ label: 'call', value: 'lb(0, 6)', tone: 'blue' }],
          },
          {
            hint: 'mid = 3, lid 5. Not smaller than 5, so big enough: mid becomes right. Ask 0-3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3'] },
            board: [
              { label: 'peek', value: 'lid 5 ≥ 5', tone: 'orange' },
              { label: 'call', value: 'lb(0, 3)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 1, lid 0. 0 < 5, too small, so ask a new call about 2-3.',
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 2, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3', '2-3'] },
            board: [
              { label: 'peek', value: 'lid 0 < 5', tone: 'orange' },
              { label: 'call', value: 'lb(2, 3)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 2, lid 3. 3 < 5, too small, so ask a new call about 3-3.',
            pointers: [
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 3, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3', '2-3', '3-3'] },
            board: [
              { label: 'peek', value: 'lid 3 < 5', tone: 'orange' },
              { label: 'call', value: 'lb(3, 3)', tone: 'blue' },
            ],
          },
          {
            hint: '3-3 is empty: left = right. It peeks at nothing and hands back 3.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 3, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3', '2-3', '3-3'] },
            board: [
              { label: 'left = right', value: '3 = 3', tone: 'purple' },
              { label: 'gives', value: '3', tone: 'green' },
            ],
            say: { text: 'four calls deep, three peeks', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'back-up',
      label: 'The spot rides up',
      title: 'The border spot climbs back up',
      tone: 'blue',
      body: [
        'Each call is a circle, with an arrow to the call it asked. The empty call 3-3 hands back **3**, and every waiting call passes it on, unchanged.',
        'Then search does the only equality check there is: is spot 3 on the shelf, and does its lid say 5?',
      ],
      note: 'The tag ↑ shows what each call returns.',
      scene: {
        kind: 'graph',
        headline: 'The calls for “find 5”',
        directed: true,
        nodes: [
          { id: '0-6', x: 50, y: 8 },
          { id: '0-3', x: 50, y: 36 },
          { id: '2-3', x: 50, y: 64 },
          { id: '3-3', x: 50, y: 92 },
        ],
        edges: [
          { from: '0-6', to: '0-3' },
          { from: '0-3', to: '2-3' },
          { from: '2-3', to: '3-3' },
        ],
        frames: [
          {
            hint: '0-6 asked 0-3, 0-3 asked 2-3, and 2-3 asked 3-3. Three calls are waiting.',
            nodes: { '0-6': 'frontier', '0-3': 'frontier', '2-3': 'frontier', '3-3': 'current' },
            edges: [
              { from: '0-6', to: '0-3', tone: 'blue', style: 'bold' },
              { from: '0-3', to: '2-3', tone: 'blue', style: 'bold' },
              { from: '2-3', to: '3-3', tone: 'blue', style: 'bold' },
            ],
            board: [{ label: 'waiting', value: '3 calls' }],
          },
          {
            hint: '3-3 is empty and hands back 3. 2-3 returns that 3 unchanged.',
            nodes: { '0-6': 'frontier', '0-3': 'frontier', '2-3': 'done', '3-3': 'done' },
            tags: { '3-3': '↑3', '2-3': '↑3' },
            edges: [{ from: '2-3', to: '3-3', tone: 'green', style: 'bold' }],
            board: [{ label: '2-3 gives', value: '3', tone: 'green' }],
          },
          {
            hint: '0-3 and then 0-6 pass the 3 back up too. The search gets index = 3.',
            nodes: { '0-6': 'done', '0-3': 'done', '2-3': 'done', '3-3': 'done' },
            tags: { '3-3': '↑3', '2-3': '↑3', '0-3': '↑3', '0-6': '↑3' },
            edges: [
              { from: '0-6', to: '0-3', tone: 'green', style: 'bold' },
              { from: '0-3', to: '2-3', tone: 'green', style: 'bold' },
              { from: '2-3', to: '3-3', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'index', value: '3', tone: 'purple' }],
          },
          {
            hint: 'One check: spot 3 is on the shelf, and its lid is 5, the target. The answer is 3.',
            nodes: { '0-6': 'done', '0-3': 'done', '2-3': 'done', '3-3': 'done' },
            tags: { '3-3': '↑3', '2-3': '↑3', '0-3': '↑3', '0-6': '↑3' },
            edges: [
              { from: '0-6', to: '0-3', tone: 'green', style: 'bold' },
              { from: '0-3', to: '2-3', tone: 'green', style: 'bold' },
              { from: '2-3', to: '3-3', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'nums[3]', value: '5 = 5 ✓', tone: 'green' },
              { label: 'answer', value: '3', tone: 'green' },
            ],
            say: { text: 'the 5 is in spot 3 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-two',
      label: 'A missing number',
      title: 'Looking for a 2 that is not there',
      tone: 'orange',
      body: [
        'Now look for [[pink|2]]. The helpers squeeze to the first jar that is not smaller than 2, and the empty call 2-2 hands back spot **2**.',
        'The check finds a 3 in spot 2, not a 2. So no jar has a 2: the answer is −1.',
      ],
      note: 'If every lid were smaller than the target, the border would be 6, off the shelf. That is why the check asks index < len(nums) first.',
      scene: {
        kind: 'array',
        headline: 'Looking for 2',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'The first call gets the whole shelf again: 0-6.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['0-6'] },
            board: [
              { label: 'want', value: '2', tone: 'pink' },
              { label: 'call', value: 'lb(0, 6)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 3, lid 5. Not smaller than 2: big enough. Ask about 0-3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3'] },
            board: [
              { label: 'peek', value: 'lid 5 ≥ 2', tone: 'orange' },
              { label: 'call', value: 'lb(0, 3)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 1, lid 0. 0 < 2, too small. Ask about 2-3.',
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 2, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3', '2-3'] },
            board: [
              { label: 'peek', value: 'lid 0 < 2', tone: 'orange' },
              { label: 'call', value: 'lb(2, 3)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 2, lid 3. Not smaller than 2: big enough. Ask about 2-2.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 2, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3', '2-3', '2-2'] },
            board: [
              { label: 'peek', value: 'lid 3 ≥ 2', tone: 'orange' },
              { label: 'call', value: 'lb(2, 2)', tone: 'blue' },
            ],
          },
          {
            hint: '2-2 is empty, so it hands back 2. That 2 climbs up through every waiting call.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'green', style: 'fill' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0-6', '0-3', '2-3', '2-2'] },
            board: [
              { label: 'left = right', value: '2 = 2', tone: 'purple' },
              { label: 'gives', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'The check: spot 2 holds a 3, not a 2. No jar has a 2, so the answer is −1.',
            pointers: [{ at: 2, label: 'index', tone: 'red' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'nums[2]', value: '3 ≠ 2', tone: 'red' },
              { label: 'answer', value: '−1', tone: 'red' },
            ],
            say: { text: 'spot 2 is where a 2 would go', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Spot 3 for the 5, −1 for the 2',
      tone: 'pink',
      body: [
        'Finding 5 stacked **4** calls and handed back spot **3**, which holds the 5. Finding 2 also stacked **4** calls and handed back spot 2, which holds a 3, so the answer is **−1**.',
        'Both searches peeked at the very same jars. Each call halves the window, so the stack only grows to about log₂ n calls.',
      ],
      scene: {
        kind: 'array',
        headline: 'What each search peeked at',
        rows: [
          { label: 'find 5', values: jars },
          { label: 'find 2', values: jars },
        ],
        frames: [
          {
            hint: 'Both peeked at spots 3, 1, 2. Find 5 landed on spot 3; find 2 landed on spot 2.',
            pointers: [
              { row: 0, at: 3, label: 'lands', tone: 'green' },
              { row: 1, at: 2, label: 'lands', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'find 5', value: 'spot 3, 4 calls', tone: 'green' },
              { label: 'find 2', value: '−1, 4 calls', tone: 'red' },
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
        'lowerBound is one helper. Its first line is the empty-window rule. Then it peeks at middle and returns what a new call on one part says. search makes the first call and does the one check.',
      ],
      note: 'lowerBound is declared first with var so it can call itself.',
      scene: {
        kind: 'code',
        code: 'func search(nums []int, target int) int {\n\tvar lowerBound func(int, int) int\n\tlowerBound = func(left int, right int) int {\n\t\tif left == right {\n\t\t\treturn left\n\t\t}\n\t\tmiddle := left + (right-left)/2\n\t\tif nums[middle] < target {\n\t\t\treturn lowerBound(middle+1, right)\n\t\t}\n\t\treturn lowerBound(left, middle)\n\t}\n\tindex := lowerBound(0, len(nums))\n\tif index < len(nums) && nums[index] == target {\n\t\treturn index\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'var lowerBound func',
            note: 'one helper = one call of lowerBound',
            tone: 'purple',
            role: 'setup',
            why: 'Go needs the name declared first so the closure can call itself.',
          },
          {
            match: 'lowerBound = func(left int, right int) int {',
            note: 'find the first jar ≥ target in left..right',
            tone: 'purple',
            role: 'recurse',
            why: 'Each call owns a half-open window; recursion keeps the window in its arguments instead of a loop.',
          },
          {
            match: 'if left == right',
            note: 'empty window: the base case',
            tone: 'red',
            role: 'guard',
            why: 'An empty window has nowhere left to look, so the border spot is the answer — 3 for target 5.',
          },
          {
            match: 'return left',
            note: 'hand back the border spot',
            tone: 'red',
            role: 'result',
            why: 'That spot climbs back up through every waiting call unchanged.',
          },
          {
            match: 'middle := left',
            note: 'the middle jar, rounded down',
            tone: 'blue',
            role: 'setup',
            why: 'left + (right-left)/2 never overflows, and always lands inside the window.',
          },
          {
            match: 'if nums[middle] < target {',
            note: 'middle jar too small?',
            tone: 'orange',
            role: 'compare',
            why: 'On a sorted shelf, a too-small middle means every jar before it is too small too.',
          },
          {
            match: 'return lowerBound(middle+1, right)',
            note: 'too small: ask about mid + 1 to right',
            tone: 'orange',
            role: 'recurse',
            why: 'Each call halves the window, so 6 jars need only 4 calls — but each waits on the call stack.',
          },
          {
            match: 'return lowerBound(left, middle)',
            note: 'big enough: mid becomes the new right',
            tone: 'green',
            role: 'recurse',
            why: 'The middle might be the first jar ≥ target, so it stays as the border, not inside.',
          },
          {
            match: 'index := lowerBound(0, len(nums))',
            note: 'the first call gets the whole shelf',
            tone: 'purple',
            role: 'recurse',
            why: 'right = len(nums) is one past the end, so a target bigger than every jar lands at 6.',
          },
          {
            match: 'nums[index] == target',
            note: 'the one check: is it the target?',
            tone: 'green',
            role: 'compare',
            why: 'index < len(nums) comes first, since a target past every jar lands at 6; then one look says whether the target is really there.',
          },
          {
            match: 'return index',
            note: 'yes: that spot is the answer',
            tone: 'green',
            role: 'result',
            why: 'For target 5 the border spot holds 5, so 3 comes back.',
          },
          {
            match: 'return -1',
            note: 'the border jar is not the target',
            tone: 'red',
            role: 'result',
            why: 'Target 2 would go at spot 2, but that jar holds 3, so the answer is −1.',
          },
        ],
        cost: {
          time: 'one peek per call, about log n calls → O(log n)',
          space: 'the stack of waiting calls → O(log n)',
        },
      },
    },
  ],
};

export default spec;
