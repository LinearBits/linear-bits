import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, null, 6, 7, 5] → false (same as the reference spec).
 * (1 on top; 2 left, 3 right; 4 is 2's only child, on the left; 6 and 7 under 3; 5 is 4's left child.)
 * Instrumented top-down variant:
 *   balanced(1): height(left 2) → 5:1, 4:2, 2:3   height(right 3) → 6:1, 7:1, 3:2
 *                3 − 2 = 1, ok (6 measurements so far)
 *   balanced(2): height(left 4) → 5:1, 4:2 (measured again)   height(right nil) = 0
 *                2 − 0 = 2 → false (8 measurements in all)
 *   && stops: balanced(3) never runs.  isBalanced = false.
 * Perfect (balanced) trees, all hooks tested: 7 nodes → 10 measurements, 15 → 34,
 * 1,023 → 8,194, 1,048,575 → 18,874,370.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 4 },
    { id: '2', x: 28, y: 32 },
    { id: '3', x: 72, y: 32 },
    { id: '4', x: 16, y: 60 },
    { id: '6', x: 62, y: 60 },
    { id: '7', x: 84, y: 60 },
    { id: '5', x: 8, y: 88 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '6' },
    { from: '3', to: '7' },
    { from: '4', to: '5' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-balanced',
  solution: {
    approachId: 'top-down-height-check',
    label: 'Top-down height checks',
    file: 'variants/top-down-height-check.go',
  },
  title: 'Is Balanced by measuring every hook',
  kicker: 'At every hook, measure both sides from scratch, then test the hooks below',
  steps: [
    {
      id: 'story',
      label: 'A hanging mobile',
      title: 'Does the mobile hang straight?',
      tone: 'teal',
      body: [
        'A toy mobile hangs from the ceiling. Every hook holds up to two strings, left and right, and each string can carry more hooks below.',
        'A hook is [[green|balanced]] when its two sides are about equally deep: their heights differ by **at most 1**. The mobile is balanced only if **every** hook is.',
      ],
      note: 'Height = number of hooks on the longest way down. An empty side has height 0.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, 2, 3, 4, -, 6, 7, 5]',
        props: [
          { icon: 'tree', label: 'Mobile', sub: '7 hooks', tone: 'teal', badge: '7' },
          { icon: 'scale', label: 'Each hook', sub: 'sides differ ≤ 1', tone: 'orange' },
          { icon: 'flag', label: 'Balanced?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'check', tone: 'faint' },
          { from: 1, to: 2, label: 'all ok?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: measure both sides at every single hook.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One trip, or a test at every hook?',
      tone: 'pink',
      body: [
        'The main way makes one trip from the bottom up: each hook reports its height, or -1 for “broken below me”, so every hook is measured only once.',
        'This way is the plain recipe: at each hook, [[green|measure both sides from scratch]] and compare. Easy to write, but the strings low down get climbed again for **every** hook above them.',
      ],
      note: 'Same mobile, same answer. The cost is repeated measuring.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test every hook',
        cards: [
          {
            title: 'One trip',
            lines: ['height + a -1 flag', 'each hook measured once', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Test each hook',
            lines: ['measure both sides fresh', 'gap > 1? false', 'then test both kids'],
            value: 'O(n·h)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the hook-by-hook test.',
      },
    },
    {
      id: 'idea',
      label: 'The hook test',
      title: 'Measure, compare, go down',
      tone: 'orange',
      body: [
        'The test at one hook has three parts. **Measure** how deep its left side and right side hang. **Compare**: a gap bigger than 1 means [[red|false]] straight away.',
        'Gap fine? Then **go down** and run the same test on the left kid, then on the right kid. Only when every hook passes is the answer true.',
      ],
      note: 'Measuring is its own little walk to the bottom of a side. Nothing is remembered between hooks.',
      scene: {
        kind: 'cards',
        headline: 'The test at one hook',
        cards: [
          {
            title: 'Measure',
            lines: ['left side: L', 'right side: R'],
            value: 'L, R',
            tone: 'purple',
            icon: 'stairs',
          },
          {
            title: 'Compare',
            lines: ['gap = L − R', 'more than 1?'],
            value: 'false',
            tone: 'red',
            icon: 'scale',
          },
          {
            title: 'Go down',
            lines: ['test left kid', 'then right kid'],
            value: '↓',
            tone: 'green',
            icon: 'tree',
          },
        ],
        footer: 'The top hook is tested first, then the ones below it.',
      },
    },
    {
      id: 'test-top',
      label: 'Test hook 1',
      title: 'The top hook: 3 against 2',
      tone: 'green',
      body: [
        'Start at the top. Measure its left side: climb down to the bottom and count back up. Then measure its right side the same way.',
        'Tags show each height the measuring finds. [[purple|Purple]] = the left side, [[teal|teal]] = the right side.',
      ],
      note: 'That is 6 hooks measured just to test the top one.',
      scene: {
        ...tree,
        headline: 'Testing hook 1: tags = measured height',
        frames: [
          {
            hint: 'Start at hook 1. First measure its left side, from scratch.',
            nodes: { '1': 'current' },
            tones: { '1': 'orange' },
            board: [{ label: 'testing', value: 'hook 1' }],
          },
          {
            hint: 'Left side: 5 hangs 1 deep, 4 is 2, 2 is 3. So L = 3.',
            nodes: { '1': 'current', '2': 'done', '4': 'done', '5': 'done' },
            tones: { '1': 'orange', '2': 'purple', '4': 'purple', '5': 'purple' },
            tags: { '5': '1', '4': '2', '2': '3' },
            edges: [
              { from: '1', to: '2', tone: 'purple', style: 'bold' },
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
              { from: '4', to: '5', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'testing', value: 'hook 1' },
              { label: 'L', value: '3', tone: 'purple' },
              { label: 'measured', value: '3 hooks' },
            ],
          },
          {
            hint: 'Right side: 6 and 7 hang 1 deep, so 3 is 2. R = 2.',
            nodes: {
              '1': 'current',
              '2': 'done',
              '4': 'done',
              '5': 'done',
              '3': 'done',
              '6': 'done',
              '7': 'done',
            },
            tones: {
              '1': 'orange',
              '2': 'purple',
              '4': 'purple',
              '5': 'purple',
              '3': 'teal',
              '6': 'teal',
              '7': 'teal',
            },
            tags: { '5': '1', '4': '2', '2': '3', '6': '1', '7': '1', '3': '2' },
            edges: [
              { from: '1', to: '3', tone: 'teal', style: 'bold' },
              { from: '3', to: '6', tone: 'teal', style: 'bold' },
              { from: '3', to: '7', tone: 'teal', style: 'bold' },
            ],
            board: [
              { label: 'testing', value: 'hook 1' },
              { label: 'L', value: '3', tone: 'purple' },
              { label: 'R', value: '2', tone: 'teal' },
              { label: 'measured', value: '6 hooks' },
            ],
          },
          {
            hint: 'Gap = 3 − 2 = 1: hook 1 is fine. Now run the same test on its left kid, 2.',
            nodes: { '1': 'done', '2': 'frontier' },
            tones: { '1': 'green' },
            tags: { '1': 'ok' },
            board: [
              { label: 'gap', value: '3 − 2 = 1', tone: 'green' },
              { label: 'hook 1', value: 'ok', tone: 'green' },
              { label: 'next', value: 'hook 2' },
            ],
          },
        ],
      },
    },
    {
      id: 'test-two',
      label: 'Test hook 2',
      title: 'Hook 2 measures all over again',
      tone: 'red',
      body: [
        'Hook 2 knows nothing about the measuring hook 1 just did. It climbs down its left side [[orange|again]]: 5 is 1 deep, 4 is 2.',
        'Its right side is empty: 0. The gap is 2, so hook 2 tips and the answer is **false**.',
      ],
      note: 'balanced(left) && balanced(right): once the left test says false, the right test never runs.',
      scene: {
        ...tree,
        headline: 'Testing hook 2: tags = measured height',
        frames: [
          {
            hint: 'Hook 2 measures its left side from scratch: 5 is 1 deep, 4 is 2. L = 2.',
            nodes: { '1': 'done', '2': 'current', '4': 'done', '5': 'done' },
            tones: { '1': 'green', '2': 'orange', '4': 'orange', '5': 'orange' },
            tags: { '1': 'ok', '5': '1', '4': '2' },
            edges: [
              { from: '2', to: '4', tone: 'orange', style: 'bold' },
              { from: '4', to: '5', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'testing', value: 'hook 2' },
              { label: 'L', value: '2', tone: 'orange' },
              { label: 'measured', value: '8 hooks' },
            ],
            say: { text: '4 and 5 are measured for the second time', tone: 'orange' },
          },
          {
            hint: 'Its right side is empty, so R = 0. Gap = 2 − 0 = 2, more than 1: false!',
            nodes: { '1': 'done', '2': 'current', '4': 'done', '5': 'done' },
            tones: { '1': 'green', '2': 'red', '4': 'orange', '5': 'orange' },
            tags: { '1': 'ok', '5': '1', '4': '2' },
            board: [
              { label: 'L', value: '2', tone: 'orange' },
              { label: 'R', value: '0 (empty)' },
              { label: 'gap', value: '2 → false', tone: 'red' },
            ],
          },
          {
            hint: 'false flows up to the top. Hooks 3, 6 and 7 never get their own test.',
            nodes: { '1': 'current', '2': 'current', '3': 'dim', '6': 'dim', '7': 'dim' },
            tones: { '1': 'red', '2': 'red' },
            tags: { '2': 'tips' },
            edges: [{ from: '1', to: '2', tone: 'red', style: 'bold' }],
            board: [{ label: 'isBalanced', value: 'false', tone: 'red' }],
            say: { text: 'one false test is enough: && skips the rest', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Not balanced, after 8 measurements',
      tone: 'pink',
      body: [
        'isBalanced returns [[red|false]]: hook 2 hangs 2 deep on the left and is empty on the right.',
        'Count the work: 8 measurements for a 7-hook mobile. Hooks 4 and 5 were measured **twice**, once for each hook above them that ran a test.',
      ],
      note: 'isBalanced([1, 2, 3, 4, null, 6, 7, 5]) → false.',
      scene: {
        ...tree,
        headline: 'Tags = times each hook was measured',
        frames: [
          {
            hint: '2, 3, 6 and 7 were measured once; 4 and 5 twice. The top is never measured itself.',
            nodes: {
              '1': 'current',
              '2': 'current',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
              '7': 'done',
            },
            tones: {
              '1': 'red',
              '2': 'red',
              '3': 'green',
              '4': 'orange',
              '5': 'orange',
              '6': 'green',
              '7': 'green',
            },
            tags: { '2': '1×', '3': '1×', '4': '2×', '5': '2×', '6': '1×', '7': '1×' },
            board: [
              { label: 'answer', value: 'false', tone: 'red' },
              { label: 'measured', value: '8 times' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The repeated work',
      title: 'Re-measuring grows with the depth',
      tone: 'purple',
      body: [
        'A hook gets measured once for **every hook above it** that runs a test. So the total is about n hooks × how deep they hang.',
        'On a balanced mobile every hook passes and gets tested, so the depth is about log n: [[purple|n log n]] measurements, against just n for the one-trip way.',
      ],
      note: 'O(n·h) is the general limit; a balanced mobile, where h ≈ log n, is the case that runs to the end.',
      scene: {
        kind: 'growth',
        headline: 'Measurements on perfectly balanced mobiles',
        rows: [
          { left: '7 hooks', right: '10 vs 7' },
          { left: '15 hooks', right: '34 vs 15' },
          { left: '1,023 hooks', right: '8,194 vs 1,023' },
          { left: '~1 million', right: '~19 million vs ~1M' },
        ],
        mood: 'worried',
        footer: 'Left: this way. Right: the one trip, one per hook.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Two helpers. height measures one side all the way down. balanced is the hook test: measure both sides, compare, then test both kids.',
      ],
      note: 'balanced calls height afresh at every hook: that is the repeated measuring.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isBalanced(root *TreeNode) bool {\n\tvar height func(*TreeNode) int\n\theight = func(node *TreeNode) int {\n\t\tif node == nil {\n\t\t\treturn 0\n\t\t}\n\t\tleft := height(node.Left)\n\t\tright := height(node.Right)\n\t\tif left > right {\n\t\t\treturn left + 1\n\t\t}\n\t\treturn right + 1\n\t}\n\tvar balanced func(*TreeNode) bool\n\tbalanced = func(node *TreeNode) bool {\n\t\tif node == nil {\n\t\t\treturn true\n\t\t}\n\t\tdifference := height(node.Left) - height(node.Right)\n\t\tif difference < -1 || difference > 1 {\n\t\t\treturn false\n\t\t}\n\t\treturn balanced(node.Left) && balanced(node.Right)\n\t}\n\treturn balanced(root)\n}\n',
        notes: [
          {
            match: 'var height func(*TreeNode) int',
            note: 'name the measurer',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring height first lets it call itself.',
          },
          {
            match: 'height = func(node *TreeNode) int {',
            note: 'height: climb a side, count back up',
            tone: 'purple',
            role: 'recurse',
            why: 'It remembers nothing, so every call measures its whole side again from scratch.',
          },
          {
            match: 'if node == nil {',
            note: 'nothing here?',
            tone: 'yellow',
            role: 'guard',
            why: 'The bottom of every side is an empty spot.',
          },
          {
            match: 'return 0',
            note: 'empty side: 0 deep',
            tone: 'yellow',
            role: 'result',
            why: 'An empty side adds no hooks, so 2’s empty right is 0 deep.',
          },
          {
            match: 'left := height(node.Left)',
            note: 'measure: climb the whole side',
            tone: 'purple',
            role: 'recurse',
            why: 'Measuring 2’s left climbs down to 5 and back up.',
          },
          {
            match: 'right := height(node.Right)',
            note: 'and the other side',
            tone: 'teal',
            role: 'recurse',
            why: 'Both sides must be known to report this hook’s height.',
          },
          {
            match: 'if left > right {',
            note: 'which side is deeper?',
            tone: 'purple',
            role: 'compare',
            why: 'Height follows the longest way down.',
          },
          {
            match: 'return left + 1',
            note: '1 + the deeper side',
            tone: 'purple',
            role: 'result',
            why: 'Hook 2 reports 3: its left side is 2 deep, plus itself.',
          },
          {
            match: 'return right + 1',
            note: 'or 1 + the right side',
            tone: 'teal',
            role: 'result',
            why: 'On a tie either side gives the same height.',
          },
          {
            match: 'var balanced func(*TreeNode) bool',
            note: 'name the hook test',
            tone: 'green',
            role: 'setup',
            why: 'Declaring balanced first lets it call itself on each kid.',
          },
          {
            match: 'balanced = func(node *TreeNode) bool {',
            note: 'test one hook, then its kids',
            tone: 'green',
            role: 'recurse',
            why: 'The plain recipe: every hook runs its own test, top down.',
          },
          {
            match: 'if node == nil {',
            note: 'no hook here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Below the last hook there is nothing to tip over.',
          },
          {
            match: 'return true',
            note: 'an empty spot is balanced',
            tone: 'yellow',
            role: 'result',
            why: 'An empty spot can’t break the rule.',
          },
          {
            match: 'difference := height(node.Left) - height(node.Right)',
            note: 'measure both sides fresh, every hook',
            tone: 'orange',
            role: 'recurse',
            why: 'Nothing is reused from the hook above, so hooks 4 and 5 get measured twice: the n·h cost.',
          },
          {
            match: 'if difference < -1 || difference > 1 {',
            note: 'gap > 1? hook 2: 2 − 0 = 2',
            tone: 'red',
            role: 'compare',
            why: 'Either side may be the deeper one, so both directions are checked.',
          },
          {
            match: 'return false',
            note: 'this hook tips: not balanced',
            tone: 'red',
            role: 'result',
            why: 'One tipped hook is enough to make the whole mobile unbalanced.',
          },
          {
            match: 'return balanced(node.Left) && balanced(node.Right)',
            note: 'then test both kids; && stops early',
            tone: 'green',
            role: 'recurse',
            why: 'Once hook 2 says false, hook 3 is never tested.',
          },
          {
            match: 'return balanced(root)',
            note: 'start the test at the top hook',
            tone: 'pink',
            role: 'result',
            why: 'The answer for the whole mobile: false here, after 8 measurements.',
          },
        ],
        cost: {
          time: 'each hook re-measures all below it → O(n·h)',
          space: 'recursion as deep as the mobile → O(h)',
        },
      },
    },
  ],
};

export default spec;
