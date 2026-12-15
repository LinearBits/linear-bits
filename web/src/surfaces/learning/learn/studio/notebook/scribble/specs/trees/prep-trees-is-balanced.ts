import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, null, 6, 7, 5] → false.
 * (1 on top; 2 left, 3 right; 4 is 2's only child, on the left; 6 and 7 under 3; 5 is 4's left child.)
 * Instrumented catalog solution:
 *   5: l=0 r=0 → 1
 *   4: l=1 r=0 → 2
 *   2: l=2 r=0 → gap > 1 → -1
 *   1: left -1 → return -1 (right side 3, 6, 7 never visited)
 *   isBalanced = false.
 * Plain heights (getHeight, no flag) for the "top only" trap: 5:1 4:2 2:3 6:1 7:1 3:2,
 * so the root compares 3 vs 2 and looks fine.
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

/** Finished nodes green (red when they reported -1) with their report; the current node orange. */
function post(
  told: Record<string, string>,
  now: string | null,
  skipped: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of skipped) nodes[id] = 'dim';
  for (const [id, said] of Object.entries(told)) {
    nodes[id] = 'done';
    tones[id] = said === '-1' ? 'red' : 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = told[now] === '-1' ? 'red' : 'orange';
  }
  return { nodes, tones, tags: told };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-is-balanced',
  title: 'How Is Balanced works',
  kicker: 'A hanging mobile must balance at every hook, not only the top one',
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
        footer: 'An empty mobile counts as balanced.',
      },
    },
    {
      id: 'ways',
      label: 'Three ways to check',
      title: 'Checking only the top is a trap',
      tone: 'pink',
      body: [
        'Checking only the top hook: its left side is 3 deep, its right side 2. Gap 1, looks fine. But a hook lower down could be lopsided.',
        'Measuring the height again at every hook works, but climbs the same strings over and over. Better: **one** trip that measures and checks at once.',
      ],
      note: 'One trip, bottom-up: each hook reports its height, or a special -1 for “broken below me”.',
      scene: {
        kind: 'cards',
        headline: 'How to test every hook',
        cards: [
          {
            title: 'Top only',
            lines: ['left 3, right 2', 'gap 1: looks ok', 'misses hook 2'],
            value: 'wrong',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Every hook',
            lines: ['height at each', 're-climbs a lot', 'up to n × n'],
            value: 'O(n²)',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'One trip',
            lines: ['height + a flag', '-1 = broken', 'stop early'],
            value: 'O(n)',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'The third way is what the code does.',
      },
    },
    {
      id: 'heights',
      label: 'Look at each hook',
      title: 'Hook 2 hangs lopsided',
      tone: 'purple',
      body: [
        'Tags show the true height under each hook. At the top: 3 vs 2, fine. At hook 3: 1 vs 1, fine.',
        'But hook 2 has hook 4 on its left (height [[purple|2]]) and **nothing** on its right (0). Gap 2: broken.',
      ],
      note: 'So the answer is false, even though the top hook alone looks fine.',
      scene: {
        ...tree,
        headline: 'Tags = height under each hook',
        frames: [
          {
            hint: 'Top: 3 vs 2, ok. Hook 3: 1 vs 1, ok. Hook 2: 2 vs an empty 0: gap 2!',
            nodes: { '2': 'current', '4': 'done', '5': 'done' },
            tones: { '2': 'red', '4': 'purple', '5': 'purple', '1': 'green', '3': 'green' },
            tags: { '1': '4', '2': '3', '3': '2', '4': '2', '5': '1', '6': '1', '7': '1' },
            edges: [{ from: '2', to: '4', tone: 'purple', style: 'bold' }],
            board: [
              { label: 'top', value: '3 vs 2 ok', tone: 'green' },
              { label: 'hook 2', value: '2 vs 0 broken', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Height or -1',
      title: 'One number says two things',
      tone: 'orange',
      body: [
        'Each hook returns one number. Usually it is its **height**. But a height is never negative, so [[red|-1]] is free to mean “something below me is broken”.',
        'A hook that hears -1 from a kid does not even look further: it passes -1 straight up.',
      ],
      note: 'At the end: check(top) == -1 means false, any other number means true.',
      scene: {
        kind: 'cards',
        headline: 'What a hook returns',
        cards: [
          {
            title: 'Sides ok',
            lines: ['gap 0 or 1', '1 + the taller'],
            value: 'height',
            tone: 'green',
            icon: 'scale',
          },
          {
            title: 'Gap > 1',
            lines: ['this hook tips', 'raise the flag'],
            value: '-1',
            tone: 'red',
            icon: 'flag',
          },
          {
            title: 'Kid said -1',
            lines: ['broken below', 'pass it up now'],
            value: '-1',
            tone: 'red',
            icon: 'bomb',
          },
        ],
        footer: 'One trip measures heights and checks gaps at the same time.',
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up walk',
      title: 'Measure, check, report',
      tone: 'green',
      body: [
        'The walk goes **left, right, then me**. Each hook checks its two numbers, then reports a height or -1.',
        'Tags show what each finished hook [[green|reported]]. Red means it reported -1.',
      ],
      note: 'The left side is checked first, so the broken hook is found before the right side is touched.',
      scene: {
        ...tree,
        headline: 'Tags = what each hook reports',
        frames: [
          {
            hint: 'Start at the top. Go down the left side first.',
            ...post({}, '1'),
          },
          {
            hint: 'Hook 5 has two empty sides: 0 and 0. Gap 0, ok: report 1.',
            ...post({ '5': '1' }, '5'),
            board: [
              { label: 'l', value: '0' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Hook 4 hears 1 on the left, 0 on the right. Gap 1, ok: report 2.',
            ...post({ '5': '1', '4': '2' }, '4'),
            edges: [{ from: '4', to: '5', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'l', value: '1' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Hook 2 hears 2 on the left, 0 on the empty right. Gap 2: report -1!',
            ...post({ '5': '1', '4': '2', '2': '-1' }, '2'),
            edges: [{ from: '2', to: '4', tone: 'red', style: 'bold' }],
            board: [
              { label: 'l', value: '2' },
              { label: 'r', value: '0' },
              { label: 'returns', value: '-1 (gap 2)', tone: 'red' },
            ],
          },
          {
            hint: 'The top hears -1 from its left kid: return -1 at once. Hooks 3, 6, 7 are never visited.',
            ...post({ '5': '1', '4': '2', '2': '-1', '1': '-1' }, '1', ['3', '6', '7']),
            edges: [{ from: '1', to: '2', tone: 'red', style: 'bold' }],
            board: [
              { label: 'l', value: '-1' },
              { label: 'returns', value: '-1', tone: 'red' },
              { label: 'isBalanced', value: 'false', tone: 'red' },
            ],
            say: { text: 'one broken hook is enough: skip the rest', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Not balanced: hook 2 tips over',
      tone: 'pink',
      body: [
        'check(top) returned [[red|-1]], so isBalanced says **false**. The trouble is hook 2: 2 deep on the left, empty on the right.',
        'Only 4 of the 7 hooks were visited. The flag made the rest unnecessary.',
      ],
      note: 'isBalanced([1, 2, 3, 4, null, 6, 7, 5]) → false.',
      scene: {
        ...tree,
        headline: 'The lopsided hook',
        frames: [
          {
            hint: 'Hook 2’s left side hangs 2 deep, its right side is empty.',
            nodes: { '2': 'current', '4': 'done', '5': 'done', '3': 'dim', '6': 'dim', '7': 'dim' },
            tones: { '2': 'red', '4': 'purple', '5': 'purple', '1': 'red' },
            tags: { '1': '-1', '2': '-1', '4': '2', '5': '1' },
            edges: [
              { from: '2', to: '4', tone: 'purple', style: 'bold' },
              { from: '4', to: '5', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'answer', value: 'false', tone: 'red' },
              { label: 'visited', value: '4 of 7' },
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
        'check is getHeight with two extra rules: pass a kid’s -1 straight up, and return -1 when the two sides differ by more than 1.',
      ],
      note: 'The early returns are why hooks 3, 6 and 7 were never visited.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc isBalanced(root *TreeNode) bool {\n\tvar check func(*TreeNode) int\n\tcheck = func(node *TreeNode) int {\n\t\tif node == nil {\n\t\t\treturn 0\n\t\t}\n\t\tl := check(node.Left)\n\t\tif l == -1 {\n\t\t\treturn -1\n\t\t}\n\t\tr := check(node.Right)\n\t\tif r == -1 {\n\t\t\treturn -1\n\t\t}\n\t\tif l-r > 1 || r-l > 1 {\n\t\t\treturn -1\n\t\t}\n\t\tif l > r {\n\t\t\treturn l + 1\n\t\t}\n\t\treturn r + 1\n\t}\n\treturn check(root) != -1\n}\n',
        notes: [
          {
            match: 'var check func(*TreeNode) int',
            note: 'name the helper first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the helper can call itself.',
          },
          {
            match: 'check = func(node *TreeNode) int {',
            note: 'height, or -1 if broken',
            tone: 'green',
            role: 'recurse',
            why: 'One trip both measures heights and checks every hook, instead of re-measuring at each hook.',
          },
          {
            match: 'if node == nil {',
            note: 'no hook here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Empty strings are everywhere under the bottom hooks.',
          },
          {
            match: 'return 0',
            note: 'empty side: height 0',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing hanging means zero depth on that side.',
          },
          {
            match: 'l := check(node.Left)',
            note: 'left side first',
            tone: 'green',
            role: 'recurse',
            why: "The left side's height is needed for the gap check, and it may already be broken.",
          },
          {
            match: 'if l == -1 {',
            note: 'kid broken? pass -1 up (the top)',
            tone: 'red',
            role: 'guard',
            why: 'A broken hook anywhere below means the whole mobile fails, so skip the rest.',
          },
          {
            match: 'return -1',
            note: 'pass the flag up',
            tone: 'red',
            role: 'result',
            why: 'The top hears -1 from hook 2 and passes it up without visiting 3, 6, 7.',
          },
          {
            match: 'r := check(node.Right)',
            note: 'then the right side',
            tone: 'green',
            role: 'recurse',
            why: 'Only measured when the left side is fine.',
          },
          {
            match: 'if r == -1 {',
            note: 'right side broken?',
            tone: 'red',
            role: 'guard',
            why: 'Same rule for the right side: a broken kid breaks this hook too.',
          },
          {
            match: 'return -1',
            note: 'pass the flag up',
            tone: 'red',
            role: 'result',
            why: '-1 is never a real height, so it can safely mean "broken".',
          },
          {
            match: 'if l-r > 1 || r-l > 1 {',
            note: 'gap > 1? hook 2: 2 vs 0',
            tone: 'red',
            role: 'compare',
            why: 'Balanced means the two sides differ by at most 1, either way round.',
          },
          {
            match: 'return -1',
            note: 'this hook is lopsided',
            tone: 'red',
            role: 'result',
            why: 'Hook 2 reports -1: 2 deep on the left, empty on the right.',
          },
          {
            match: 'if l > r {',
            note: 'which side is deeper?',
            tone: 'green',
            role: 'compare',
            why: "A hook's height comes from its deeper side.",
          },
          {
            match: 'return l + 1',
            note: 'ok: report 1 + the taller',
            tone: 'green',
            role: 'result',
            why: 'Hook 4 hears 1 and 0 and reports 2.',
          },
          {
            match: 'return r + 1',
            note: 'right taller, or a tie',
            tone: 'green',
            role: 'result',
            why: 'Hook 5 hears 0 and 0 and reports 1.',
          },
          {
            match: 'return check(root) != -1',
            note: 'no flag at the top → balanced',
            tone: 'pink',
            role: 'result',
            why: 'Here the top returns -1, so isBalanced is false.',
          },
        ],
        cost: {
          time: 'every hook visited at most once → O(n)',
          space: 'recursion as deep as the mobile → O(h)',
        },
      },
    },
  ],
};

export default spec;
