import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the N-ary tree [1, null, 3, 2, 4, null, 5, 6] → 3.
 * (1 on top with children 3, 2, 4 in that order; 3 has children 5 and 6.)
 * Instrumented catalog solution (children in list order):
 *   5 returns 1
 *   at 3: child 5 h=1 vs height=0 → take (height 1)
 *   6 returns 1
 *   at 3: child 6 h=1 vs height=1 → keep
 *   3 returns 2
 *   at 1: child 3 h=2 vs height=0 → take (height 2)
 *   2 returns 1;  at 1: child 2 h=1 vs 2 → keep
 *   4 returns 1;  at 1: child 4 h=1 vs 2 → keep
 *   1 returns 3
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '3', x: 20, y: 44 },
    { id: '2', x: 50, y: 44 },
    { id: '4', x: 80, y: 44 },
    { id: '5', x: 9, y: 84 },
    { id: '6', x: 31, y: 84 },
  ],
  edges: [
    { from: '1', to: '3' },
    { from: '1', to: '2' },
    { from: '1', to: '4' },
    { from: '3', to: '5' },
    { from: '3', to: '6' },
  ],
};

/** Finished nodes green with the height they returned; the current node orange. */
function post(
  told: Record<string, string>,
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of Object.keys(told)) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones, tags: told };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-height',
  title: 'How N-ary Tree Height works',
  kicker: 'A family tree where anyone can have any number of kids: how many generations?',
  steps: [
    {
      id: 'story',
      label: 'A family tree',
      title: 'How many generations deep?',
      tone: 'teal',
      body: [
        'Grandma 1 has three kids: 3, 2 and 4. Kid 3 has two kids of their own, 5 and 6. Anyone may have **any number** of kids, even none.',
        'How many generations does the family have, from grandma down to the youngest line? That is the tree’s [[teal|height]]: the number of people on the longest line down.',
      ],
      note: 'An empty family has height 0.',
      scene: {
        kind: 'story',
        headline: 'Tree [1, -, 3, 2, 4, -, 5, 6]',
        props: [
          { icon: 'person', label: 'Grandma 1', sub: '3 kids', tone: 'teal', badge: '3' },
          { icon: 'tree', label: 'Family tree', sub: '6 people', tone: 'green' },
          { icon: 'calendar', label: 'Generations', sub: 'longest line down', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'tops', tone: 'faint' },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'In the list form, “-” ends one person’s list of kids.',
      },
    },
    {
      id: 'two-vs-many',
      label: 'Two kids or many',
      title: 'No more left and right',
      tone: 'pink',
      body: [
        'In a binary tree you ask exactly two kids and take the taller. Here a person may have [[pink|zero, two or ten]] kids.',
        'So instead of comparing two numbers, walk the list of kids and **keep the tallest so far**.',
      ],
      note: 'Same rule as before: my height = 1 + my tallest kid.',
      scene: {
        kind: 'cards',
        headline: 'Same rule, different number of kids',
        cards: [
          {
            title: 'Binary tree',
            lines: ['ask left and right', 'take the bigger one', 'always two questions'],
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'N-ary tree',
            lines: ['ask every kid in the list', 'keep the tallest so far', 'loop, then add 1'],
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'A loop with a running best replaces “max of two”.',
      },
    },
    {
      id: 'leaf',
      label: 'No kids',
      title: 'A person with no kids',
      tone: 'yellow',
      body: [
        'Person 5 has an empty list of kids. The loop runs zero times, so the best stays [[yellow|0]].',
        'Then add 1 for person 5 themself: height **1**. Every person without kids reports 1.',
      ],
      note: 'No special case needed: the empty loop does the work.',
      scene: {
        ...tree,
        headline: 'No kids? Then report 1',
        frames: [
          {
            hint: '5, 6, 2 and 4 have no kids. Each loop is empty: 0 + 1 = 1.',
            nodes: { '5': 'done', '6': 'done', '2': 'done', '4': 'done' },
            tones: { '5': 'yellow', '6': 'yellow', '2': 'yellow', '4': 'yellow' },
            tags: { '5': '1', '6': '1', '2': '1', '4': '1' },
            board: [
              { label: 'kids', value: 'none' },
              { label: 'height', value: '0' },
              { label: 'returns', value: '0 + 1 = 1', tone: 'yellow' },
            ],
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Keep the tallest',
      title: 'Grandma keeps the tallest answer',
      tone: 'orange',
      body: [
        'Grandma asks her kids one by one: 3 says [[green|2]], 2 says 1, 4 says 1.',
        'She keeps a running best called **height**. A new answer replaces it only when it is bigger. At the end she reports best + 1.',
      ],
      note: 'A tie (1 vs 1) does not replace the best: the code uses h > height.',
      scene: {
        kind: 'array',
        headline: 'Grandma’s kids and the height each one says',
        rows: [
          { label: 'kid', values: [3, 2, 4] },
          { label: 'says', values: [2, 1, 1] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Before asking anyone, the best is 0.',
            board: [{ label: 'height', value: '0' }],
          },
          {
            hint: 'Kid 3 says 2. 2 > 0, so the best becomes 2.',
            pointers: [{ row: 1, at: 0, label: 'h', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'height', value: '0 → 2', tone: 'green' }],
          },
          {
            hint: 'Kid 2 says 1. 1 > 2? No: keep 2.',
            pointers: [{ row: 1, at: 1, label: 'h', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'height', value: '2' }],
          },
          {
            hint: 'Kid 4 says 1. Still not bigger: keep 2. Grandma reports 2 + 1 = 3.',
            pointers: [{ row: 1, at: 2, label: 'h', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 1, to: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'height', value: '2' },
              { label: 'returns', value: '2 + 1 = 3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Bottom-up walk',
      title: 'Ask the kids, deepest first',
      tone: 'green',
      body: [
        'The walk asks each kid in list order, and each kid first asks **its** kids. A person answers only after hearing from all of them.',
        'Tags show the height each finished person [[green|returned]]. The board shows the running best of the person being asked.',
      ],
      note: 'Kid 3 is asked first, so grandma’s best jumps to 2 right away.',
      scene: {
        ...tree,
        headline: 'Tags = height returned to the parent',
        frames: [
          {
            hint: 'Start at grandma 1. Her best is 0. First kid in her list: 3.',
            ...post({}, '1'),
            board: [
              { label: 'at', value: '1' },
              { label: 'height', value: '0' },
            ],
          },
          {
            hint: 'Person 3 asks its first kid, 5. 5 has no kids: returns 1. 1 > 0: 3’s best = 1.',
            ...post({ '5': '1' }, '3'),
            edges: [{ from: '3', to: '5', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'at', value: '3' },
              { label: 'child h', value: '1' },
              { label: 'height', value: '0 → 1', tone: 'green' },
            ],
          },
          {
            hint: 'Next kid, 6, also returns 1. 1 > 1? No: 3’s best stays 1.',
            ...post({ '5': '1', '6': '1' }, '3'),
            edges: [{ from: '3', to: '6', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'at', value: '3' },
              { label: 'child h', value: '1' },
              { label: 'height', value: '1' },
            ],
          },
          {
            hint: 'Person 3 is done: returns 1 + 1 = 2. Grandma: 2 > 0, her best = 2.',
            ...post({ '5': '1', '6': '1', '3': '2' }, '1'),
            edges: [{ from: '1', to: '3', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'at', value: '1' },
              { label: 'child h', value: '2' },
              { label: 'height', value: '0 → 2', tone: 'green' },
            ],
          },
          {
            hint: 'Kid 2 has no kids: returns 1. 1 > 2? No: grandma keeps 2.',
            ...post({ '5': '1', '6': '1', '3': '2', '2': '1' }, '1'),
            edges: [{ from: '1', to: '2', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'at', value: '1' },
              { label: 'child h', value: '1' },
              { label: 'height', value: '2' },
            ],
          },
          {
            hint: 'Kid 4 returns 1 too. Not bigger: grandma still keeps 2.',
            ...post({ '5': '1', '6': '1', '3': '2', '2': '1', '4': '1' }, '1'),
            edges: [{ from: '1', to: '4', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'at', value: '1' },
              { label: 'child h', value: '1' },
              { label: 'height', value: '2' },
            ],
          },
          {
            hint: 'All kids heard. Grandma returns 2 + 1 = 3.',
            ...post({ '5': '1', '6': '1', '3': '2', '2': '1', '4': '1', '1': '3' }, null),
            board: [
              { label: 'at', value: '1' },
              { label: 'height', value: '2' },
              { label: 'returns', value: '2 + 1 = 3', tone: 'pink' },
            ],
            say: { text: 'the top’s answer is the whole family’s height', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three generations',
      tone: 'pink',
      body: [
        'Grandma returned [[pink|3]]. The longest line down is 1 → 3 → 5 (and 1 → 3 → 6 ties it): three people.',
        'Kids 2 and 4 have no kids, so their lines are only two people long.',
      ],
      note: 'getHeight([1, null, 3, 2, 4, null, 5, 6]) → 3.',
      scene: {
        ...tree,
        headline: 'Longest line down: 1 – 3 – 5',
        frames: [
          {
            hint: 'Three people on the pink line, so the height is 3.',
            nodes: { '1': 'done', '3': 'done', '5': 'done', '6': 'dim', '2': 'dim', '4': 'dim' },
            tones: { '1': 'pink', '3': 'pink', '5': 'pink' },
            tags: { '1': '3', '3': '2', '5': '1' },
            edges: [
              { from: '1', to: '3', tone: 'pink', style: 'bold' },
              { from: '3', to: '5', tone: 'pink', style: 'bold' },
            ],
            board: [{ label: 'height', value: '3', tone: 'pink' }],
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
        'Empty tree: 0. Otherwise loop over the kids, keep the tallest answer in height, and return height + 1.',
      ],
      note: 'The loop body is the “keep the tallest” row from step 4.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc getHeight(root *NaryNode) int {\n\tif root == nil {\n\t\treturn 0\n\t}\n\theight := 0\n\tfor _, child := range root.Children {\n\t\tif h := getHeight(child); h > height {\n\t\t\theight = h\n\t\t}\n\t}\n\treturn height + 1\n}\n',
        notes: [
          {
            match: 'Children []*NaryNode',
            note: 'any number of kids',
            tone: 'teal',
            role: 'setup',
            why: 'A list instead of Left and Right is why the code loops over kids instead of comparing two.',
          },
          {
            match: 'if root == nil {',
            note: 'no family at all?',
            tone: 'yellow',
            role: 'guard',
            why: 'The function may be handed an empty tree.',
          },
          {
            match: 'return 0',
            note: 'empty tree: height 0',
            tone: 'yellow',
            role: 'result',
            why: 'No people means no generations.',
          },
          {
            match: 'height := 0',
            note: 'the running best starts at 0',
            tone: 'orange',
            role: 'setup',
            why: 'A person with no kids keeps 0 and reports 0 + 1 = 1, like person 5.',
          },
          {
            match: 'for _, child := range root.Children {',
            note: 'ask each kid in order',
            tone: 'green',
            role: 'loop',
            why: 'Any number of kids can answer, so walk the whole list.',
          },
          {
            match: 'if h := getHeight(child); h > height {',
            note: 'bigger than the best? (3 says 2)',
            tone: 'green',
            role: 'compare',
            why: "Only the tallest kid's line matters for the longest line down.",
          },
          {
            match: 'height = h',
            note: 'new running best',
            tone: 'orange',
            role: 'update',
            why: 'Grandma takes 2 from kid 3; kids 2 and 4 say 1 and change nothing.',
          },
          {
            match: 'return height + 1',
            note: 'add me: 2 + 1 = 3',
            tone: 'pink',
            role: 'result',
            why: "This person adds one generation on top of their tallest kid's line.",
          },
        ],
        cost: {
          time: 'every person asked once → O(n)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
