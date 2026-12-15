import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the n-ary tree [1, null, 3, 2, 4, null, 5, 6] → [[1], [3, 2, 4], [5, 6]].
 * (1 on top with children 3, 2, 4; 3 has children 5, 6.)
 * Instrumented catalog solution:
 *   level [1]:     i0 node 1 → row [1]        next [3 2 4]   res [[1]]
 *   level [3 2 4]: i0 node 3 → row [3 _ _]    next [5 6]
 *                  i1 node 2 → row [3 2 _]    next [5 6]
 *                  i2 node 4 → row [3 2 4]    next [5 6]     res [[1] [3 2 4]]
 *   level [5 6]:   i0 node 5 → row [5 _]      next []
 *                  i1 node 6 → row [5 6]      next []        res [[1] [3 2 4] [5 6]]
 *   level [] → stop.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '3', x: 20, y: 46 },
    { id: '2', x: 50, y: 46 },
    { id: '4', x: 80, y: 46 },
    { id: '5', x: 8, y: 88 },
    { id: '6', x: 32, y: 88 },
  ],
  edges: [
    { from: '1', to: '3' },
    { from: '1', to: '2' },
    { from: '1', to: '4' },
    { from: '3', to: '5' },
    { from: '3', to: '6' },
  ],
};

const FLOOR: Record<string, 'pink' | 'blue' | 'green'> = {
  '1': 'pink',
  '3': 'blue',
  '2': 'blue',
  '4': 'blue',
  '5': 'green',
  '6': 'green',
};

/** Read nodes in their floor colour, collected-for-next as frontier, the node being read orange. */
function read(
  done: string[],
  next: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of done) {
    nodes[id] = 'done';
    const tone = FLOOR[id];
    if (tone) tones[id] = tone;
  }
  for (const id of next) nodes[id] = 'frontier';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return { nodes, tones };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-level-order',
  title: 'How N-ary Level Order works',
  kicker: 'Anyone may have any number of kids: list the family one generation at a time',
  steps: [
    {
      id: 'story',
      label: 'Family rows',
      title: 'Line the family up by generation',
      tone: 'teal',
      body: [
        'Grandma 1 has three kids: 3, 2 and 4, in that order. Kid 3 has two kids of their own, 5 and 6. Anyone can have **any number** of kids.',
        'Make one row per generation, oldest generation first, and keep each row in [[teal|left-to-right]] order.',
      ],
      note: 'An empty family has no rows: the Go code returns nil.',
      scene: {
        kind: 'story',
        headline: 'Tree 1 → (3, 2, 4), 3 → (5, 6)',
        props: [
          { icon: 'tree', label: 'Family tree', sub: '6 people', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'Grandma 1', sub: 'kids 3, 2, 4', tone: 'pink' },
          { icon: 'book', label: 'Rows list', sub: 'one per generation', tone: 'orange' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'tops', tone: 'faint' },
          { from: 0, to: 2, label: 'rows', tone: 'faint', dashed: true },
        ],
        footer: 'Each person only knows their own list of kids.',
      },
    },
    {
      id: 'deep-first',
      label: 'Go deep first?',
      title: 'Follow one family line to the end?',
      tone: 'pink',
      body: [
        'Walking deep first visits 1, then 3, then 3’s kids 5 and 6, and only then 2 and 4. Generations get **mixed up**: 5 comes before 2.',
        'We want whole generations at a time, so we read one row completely before going down.',
      ],
      note: 'Deep-first could still work if every node carried its depth, but floor by floor needs no extra bookkeeping.',
      scene: {
        kind: 'cards',
        headline: 'Two orders to visit the family',
        cards: [
          {
            title: 'Deep first',
            lines: ['1, 3, 5, 6, 2, 4', '5 and 6 come before 2', 'generations mixed'],
            value: '1 3 5 6 2 4',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Row by row',
            lines: ['finish one generation', 'then the next one down', 'rows come out ready'],
            value: '1|3 2 4|5 6',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Row by row matches the answer’s shape.',
      },
    },
    {
      id: 'two-lists',
      label: 'Two lists',
      title: 'Hold this row, collect the next',
      tone: 'orange',
      body: [
        'Keep two lists: [[orange|level]], the generation being read, and [[teal|next]], every kid of that generation in order.',
        'Read level left to right. For each person, write their value into the row and tip their whole kid list onto the end of next. When the row is done, next becomes level.',
      ],
      note: 'Kids are added in the same left-to-right order the parents are read, so next is already in order.',
      scene: {
        ...tree,
        headline: 'Reading generation 1',
        frames: [
          {
            hint: 'While level holds 3, 2, 4, their kids 5 and 6 pile up in next.',
            nodes: {
              '1': 'done',
              '3': 'current',
              '2': 'current',
              '4': 'current',
              '5': 'frontier',
              '6': 'frontier',
            },
            tones: {
              '1': 'pink',
              '3': 'orange',
              '2': 'orange',
              '4': 'orange',
              '5': 'teal',
              '6': 'teal',
            },
            tags: { '3': 'level', '2': 'level', '4': 'level', '5': 'next', '6': 'next' },
            say: { text: 'next = all kids of level, left to right', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'no-queue',
      label: 'No counting needed',
      title: 'Why not one queue?',
      tone: 'purple',
      body: [
        'A binary tree walk often uses one queue and counts it each round. That works here too.',
        'With two lists the count is free: level **is** exactly one generation, so its length is the row’s length. When next comes back empty, there is no generation left.',
      ],
      note: 'Both ways touch every person once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep generations apart',
        cards: [
          {
            title: 'One queue',
            lines: ['count it every round', 'kids join the back', 'stop when it is empty'],
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'level + next',
            lines: ['level = this generation', 'next = all their kids', 'swap; stop when empty'],
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'The Go code uses level + next.',
      },
    },
    {
      id: 'walk',
      label: 'Row by row',
      title: 'Read a row, collect the kids',
      tone: 'green',
      body: [
        'Each round makes one row. Orange = the person being read. Dashed = still waiting to be read. Coloured = already written in a row.',
      ],
      note: 'The strip is next, growing as each person’s kids are tipped in.',
      scene: {
        ...tree,
        headline: 'Pink = row 0, blue = row 1, green = row 2',
        frames: [
          {
            hint: 'Start: level holds just Grandma 1. next is empty.',
            ...read([], [], null),
            nodes: { '1': 'frontier' },
            strip: { label: 'next', items: [] },
            board: [
              { label: 'level', value: '1' },
              { label: 'row', value: '[_]' },
            ],
          },
          {
            hint: 'Read 1 into the row. Tip her kids 3, 2, 4 into next. Row [1] done; next becomes level.',
            ...read([], ['3', '2', '4'], '1'),
            edges: [
              { from: '1', to: '3', tone: 'orange' },
              { from: '1', to: '2', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
            ],
            strip: { label: 'next', items: ['3', '2', '4'] },
            board: [
              { label: 'level', value: '1' },
              { label: 'row', value: '[1]', tone: 'pink' },
              { label: 'res rows', value: '1' },
            ],
          },
          {
            hint: 'Level is now 3, 2, 4. Read 3; tip its kids 5 and 6 into next.',
            ...read(['1'], ['2', '4', '5', '6'], '3'),
            edges: [
              { from: '3', to: '5', tone: 'orange' },
              { from: '3', to: '6', tone: 'orange' },
            ],
            strip: { label: 'next', items: ['5', '6'] },
            board: [
              { label: 'level', value: '3 2 4' },
              { label: 'row', value: '[3, _, _]' },
              { label: 'res rows', value: '1' },
            ],
          },
          {
            hint: 'Read 2. It has no kids, so next stays 5, 6.',
            ...read(['1', '3'], ['4', '5', '6'], '2'),
            strip: { label: 'next', items: ['5', '6'] },
            board: [
              { label: 'level', value: '3 2 4' },
              { label: 'row', value: '[3, 2, _]' },
              { label: 'res rows', value: '1' },
            ],
          },
          {
            hint: 'Read 4; no kids either. Row [3, 2, 4] done; next becomes level.',
            ...read(['1', '3', '2'], ['5', '6'], '4'),
            strip: { label: 'next', items: ['5', '6'] },
            board: [
              { label: 'level', value: '3 2 4' },
              { label: 'row', value: '[3, 2, 4]', tone: 'blue' },
              { label: 'res rows', value: '2' },
            ],
          },
          {
            hint: 'Level is now 5, 6. Read 5; no kids.',
            ...read(['1', '3', '2', '4'], ['6'], '5'),
            strip: { label: 'next', items: [] },
            board: [
              { label: 'level', value: '5 6' },
              { label: 'row', value: '[5, _]' },
              { label: 'res rows', value: '2' },
            ],
          },
          {
            hint: 'Read 6; no kids. Row [5, 6] done. next is empty, so level is empty: stop.',
            ...read(['1', '3', '2', '4', '5'], [], '6'),
            strip: { label: 'next', items: [] },
            board: [
              { label: 'level', value: '5 6' },
              { label: 'row', value: '[5, 6]', tone: 'green' },
              { label: 'res rows', value: '3' },
            ],
            say: { text: 'nobody left to read', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three generations, three rows',
      tone: 'pink',
      body: [
        'The rows read [[pink|1]], then [[blue|3, 2, 4]], then [[green|5, 6]]: one row per generation, each in birth order.',
        'Every person was read once and tipped into next once.',
      ],
      note: 'levelOrder of 1 → (3, 2, 4), 3 → (5, 6) gives the rows (1), (3, 2, 4), (5, 6).',
      scene: {
        kind: 'array',
        headline: 'res, one row per generation',
        rows: [
          { label: 'row 0', values: [1] },
          { label: 'row 1', values: [3, 2, 4] },
          { label: 'row 2', values: [5, 6] },
        ],
        frames: [
          {
            hint: 'Each row’s length is the size of level in that round: 1, 3, 2.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'rounds', value: '3' },
              { label: 'people', value: '6' },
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
        'One loop per generation. Inside it, each person writes their value into row and tips all their kids onto next. Then next becomes level for the following round.',
      ],
      note: 'node.Children... adds the whole kid list at once, in order.',
      scene: {
        kind: 'code',
        code: 'type NaryNode struct {\n\tVal      int\n\tChildren []*NaryNode\n}\n\nfunc levelOrder(root *NaryNode) [][]int {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tres := make([][]int, 0)\n\tlevel := []*NaryNode{root}\n\tfor len(level) > 0 {\n\t\trow := make([]int, len(level))\n\t\tnext := make([]*NaryNode, 0)\n\t\tfor i, node := range level {\n\t\t\trow[i] = node.Val\n\t\t\tnext = append(next, node.Children...)\n\t\t}\n\t\tres = append(res, row)\n\t\tlevel = next\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'if root == nil {',
            note: 'no family?',
            tone: 'yellow',
            role: 'guard',
            why: 'Without a root there is no first generation to start from.',
          },
          {
            match: 'return nil',
            note: 'empty family: no rows',
            tone: 'yellow',
            role: 'result',
            why: 'No people means no rows.',
          },
          {
            match: 'res := make([][]int, 0)',
            note: 'the rows, oldest first',
            tone: 'pink',
            role: 'setup',
            why: 'Each finished generation becomes one row here.',
          },
          {
            match: 'level := []*NaryNode{root}',
            note: 'first generation: just the root',
            tone: 'pink',
            role: 'setup',
            why: 'The walk reads one whole generation at a time, starting with grandma.',
          },
          {
            match: 'for len(level) > 0 {',
            note: 'one round per generation',
            tone: 'orange',
            role: 'loop',
            why: 'When a generation has no kids, next comes back empty and the walk stops.',
          },
          {
            match: 'row := make([]int, len(level))',
            note: 'one row, as long as this generation',
            tone: 'orange',
            role: 'setup',
            why: "level is exactly one generation, so its length is the row's length.",
          },
          {
            match: 'next := make([]*NaryNode, 0)',
            note: 'collect the next generation',
            tone: 'teal',
            role: 'setup',
            why: "Kids are gathered separately so they don't mix into the row being read.",
          },
          {
            match: 'for i, node := range level {',
            note: 'read this generation left to right',
            tone: 'orange',
            role: 'loop',
            why: 'Reading in list order keeps each row in birth order: 3, 2, 4.',
          },
          {
            match: 'row[i] = node.Val',
            note: 'write this person into the row',
            tone: 'blue',
            role: 'store',
            why: 'The i-th person in level is the i-th in the row.',
          },
          {
            match: 'next = append(next, node.Children...)',
            note: 'tip all their kids into next',
            tone: 'teal',
            role: 'push',
            why: "Kids stay in order, and 3's kids 5, 6 come before any later cousin's.",
          },
          {
            match: 'res = append(res, row)',
            note: 'save the finished row',
            tone: 'pink',
            role: 'push',
            why: 'The generation is complete once every person in level was read.',
          },
          {
            match: 'level = next',
            note: 'next generation becomes level',
            tone: 'green',
            role: 'move',
            why: 'Go down one generation for the next round.',
          },
          {
            match: 'return res',
            note: '[1] [3 2 4] [5 6]',
            tone: 'pink',
            role: 'result',
            why: 'One row per generation, oldest first.',
          },
        ],
        cost: {
          time: 'every person read once → O(n)',
          space: 'level + next hold at most two generations → O(w)',
        },
      },
    },
  ],
};

export default spec;
