import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [1, 2, 3] → 8 subsets.
 * Instrumented trace (each call saves its path on entry), save order:
 *   #1 []  #2 [1]  #3 [1 2]  #4 [1 2 3]  #5 [1 3]  #6 [2]  #7 [2 3]  #8 [3]
 * Go prints [[] [1] [1 2] [1 2 3] [1 3] [2] [2 3] [3]] — the same order.
 * "Any order" picking would make 16 lists (1 + 3 + 6 + 6) for these 8 packs.
 */

const o = '·';

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '{}', x: 50, y: 5 },
    { id: '1', x: 20, y: 35 },
    { id: '2', x: 60, y: 35 },
    { id: '3', x: 86, y: 35 },
    { id: '12', x: 8, y: 65 },
    { id: '13', x: 32, y: 65 },
    { id: '23', x: 60, y: 65 },
    { id: '123', x: 8, y: 95 },
  ],
  edges: [
    { from: '{}', to: '1' },
    { from: '{}', to: '2' },
    { from: '{}', to: '3' },
    { from: '1', to: '12' },
    { from: '1', to: '13' },
    { from: '12', to: '123' },
    { from: '2', to: '23' },
  ],
};

const order = ['{}', '1', '12', '123', '13', '2', '23', '3'];
/** Save-order tags for the first `count` packs. */
const saved = (count: number): Record<string, string> =>
  Object.fromEntries(order.slice(0, count).map((id, i) => [id, `#${i + 1}`]));
const hiddenAfter = (count: number) => order.slice(count);

type Edge = NonNullable<GraphFrame['edges']>[number];
const walk = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });

const chips = (path: string, count: number): NonNullable<GraphFrame['board']> => [
  { label: 'path', value: path, tone: 'orange' },
  { label: 'saved', value: String(count), tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'subsets',
  title: 'How Subsets works',
  kicker: 'Three stickers, eight sticker packs, and a rule: only reach to the right',
  steps: [
    {
      id: 'story',
      label: 'Sticker packs',
      title: 'Every pack you could make',
      tone: 'teal',
      body: [
        'You have three stickers, numbered **1**, **2** and **3**. A sticker pack holds any of them: one, two, all three, or none at all.',
        'List **every** different pack. A pack with 1 and 2 is the same pack as one with 2 and 1.',
      ],
      note: 'The empty pack counts too. The stickers are all different numbers.',
      scene: {
        kind: 'story',
        headline: 'List every possible pack',
        props: [
          { icon: 'gift', label: 'Stickers', sub: '1, 2, 3', tone: 'orange', badge: '3' },
          { icon: 'box', label: 'A pack', sub: 'any of them', tone: 'teal' },
          { icon: 'book', label: 'Every pack', sub: 'each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick some', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Order inside a pack does not matter.',
      },
    },
    {
      id: 'doubling',
      label: 'Packs double',
      title: 'Each sticker doubles the packs',
      tone: 'pink',
      body: [
        'Each sticker is either **in** the pack or **out**. That is 2 choices per sticker, so 3 stickers make 2 × 2 × 2 = 8 packs.',
        'One more sticker doubles the list again. There is no shortcut: every pack has to be written down.',
      ],
      note: 'So the goal is not to be clever about speed. It is to write each pack exactly once.',
      scene: {
        kind: 'growth',
        headline: 'How many packs?',
        rows: [
          { left: '3 stickers', right: '8 packs' },
          { left: '10 stickers', right: '1,024 packs' },
          { left: '20 stickers', right: '1,048,576 packs' },
        ],
        mood: 'worried',
        footer: 'n stickers → 2ⁿ packs.',
      },
    },
    {
      id: 'twice',
      label: 'The double trap',
      title: 'Pick in any order? Packs repeat',
      tone: 'orange',
      body: [
        'If you add stickers in any order, you get “1 then 2” and also “2 then 1”. That is the same pack, written twice.',
        'The fix: after you add a sticker, only add stickers to its [[orange|right]]. Then 2 can follow 1, but 1 can never follow 2.',
      ],
      note: 'Checked: any-order picking makes 16 lists for just 8 packs.',
      scene: {
        kind: 'cards',
        headline: 'Same pack, twice?',
        cards: [
          {
            title: 'Any order',
            lines: ['1 then 2 → {1, 2}', '2 then 1 → {1, 2} again', '16 lists for 8 packs'],
            value: 'twice',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Rightward only',
            lines: ['after 1: add 2 or 3', 'after 2: add only 3', 'every pack once'],
            value: '8',
            tone: 'green',
            icon: 'gift',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'one-call',
      label: 'One call',
      title: 'What one call does',
      tone: 'blue',
      body: [
        'Each call gets the pack so far (the [[orange|path]]) and a spot [[blue|idx]]: the first sticker it may still add.',
        'First it **saves a copy** of the path. Then, for each sticker from idx on, it adds that sticker and makes a deeper call that starts just right of it.',
      ],
      note: 'Here is the call with path {1}. The {1, 2} branch runs fully before {1, 3} begins.',
      scene: {
        kind: 'array',
        headline: 'The call with path {1}, idx = 1',
        rows: [{ label: 'stickers', values: [1, 2, 3] }],
        frames: [
          {
            hint: 'Step 1: save a copy of the path {1}. Sticker 1 sits left of idx: never again here.',
            pointers: [{ at: 1, label: 'idx', tone: 'blue' }],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            strip: { label: 'path', items: ['1'] },
            board: [{ label: 'saved', value: '{1}', tone: 'green' }],
          },
          {
            hint: 'i = 1: add sticker 2 → path {1, 2}. Go deeper, starting at spot 2.',
            pointers: [
              { at: 1, label: 'idx', tone: 'blue' },
              { at: 1, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'path', items: ['1', '2'] },
            board: [{ label: 'next call', value: 'idx = 2', tone: 'blue' }],
          },
          {
            hint: 'Back from that branch. i = 2: add sticker 3 → path {1, 3}. Go deeper from spot 3.',
            pointers: [
              { at: 1, label: 'idx', tone: 'blue' },
              { at: 2, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'path', items: ['1', '3'] },
            board: [{ label: 'next call', value: 'idx = 3', tone: 'blue' }],
          },
          {
            hint: 'i = 3 is past the end. This call is finished, so go back up.',
            pointers: [
              { at: 1, label: 'idx', tone: 'blue' },
              { at: 3, label: 'i', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            strip: { label: 'path', items: ['1'] },
            say: { text: 'idx moves right: no sticker comes back', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'Grow the tree',
      title: 'Every call is a node in a tree',
      tone: 'green',
      body: [
        'Draw each call as a node named after its pack. A line goes down when a sticker is added. The tag is the order the pack was saved.',
        '[[orange|Orange]] lines are the path right now. Green nodes are finished.',
      ],
      note: 'Saves happen on the way **down**, so every node in the tree is one pack.',
      scene: {
        ...tree,
        headline: 'Each node is a saved pack',
        frames: [
          {
            hint: 'The first call: empty path. Save the empty pack { } as #1.',
            nodes: { '{}': 'current' },
            tags: saved(1),
            hide: hiddenAfter(1),
            board: chips('{ }', 1),
          },
          {
            hint: 'Add 1 → {1}. A new call: save it as #2.',
            nodes: { '{}': 'visited', '1': 'current' },
            tags: saved(2),
            hide: hiddenAfter(2),
            edges: [walk('{}', '1')],
            board: chips('{1}', 2),
          },
          {
            hint: 'Add 2 (right of 1) → {1, 2}. Save #3.',
            nodes: { '{}': 'visited', '1': 'visited', '12': 'current' },
            tags: saved(3),
            hide: hiddenAfter(3),
            edges: [walk('{}', '1'), walk('1', '12')],
            board: chips('{1, 2}', 3),
          },
          {
            hint: 'Add 3 → {1, 2, 3}. Save #4. Nothing is right of 3, so this call ends.',
            nodes: { '{}': 'visited', '1': 'visited', '12': 'visited', '123': 'current' },
            tags: saved(4),
            hide: hiddenAfter(4),
            edges: [walk('{}', '1'), walk('1', '12'), walk('12', '123')],
            board: chips('{1, 2, 3}', 4),
          },
          {
            hint: 'Back up to {1, 2}: nothing left. Back to {1}: add its next sticker, 3 → {1, 3}. #5.',
            nodes: {
              '{}': 'visited',
              '1': 'visited',
              '12': 'done',
              '123': 'done',
              '13': 'current',
            },
            tags: saved(5),
            hide: hiddenAfter(5),
            edges: [walk('{}', '1'), walk('1', '13')],
            board: chips('{1, 3}', 5),
          },
          {
            hint: 'The {1} branch is done. Back at { }, add 2 → {2}. Save #6.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '123': 'done',
              '13': 'done',
              '2': 'current',
            },
            tags: saved(6),
            hide: hiddenAfter(6),
            edges: [walk('{}', '2')],
            board: chips('{2}', 6),
          },
          {
            hint: 'From {2} only 3 is to the right → {2, 3}. Save #7.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '123': 'done',
              '13': 'done',
              '2': 'visited',
              '23': 'current',
            },
            tags: saved(7),
            hide: hiddenAfter(7),
            edges: [walk('{}', '2'), walk('2', '23')],
            board: chips('{2, 3}', 7),
          },
          {
            hint: 'Back at { }, add 3 → {3}. Save #8. Nothing to its right: all done!',
            nodes: {
              '{}': 'done',
              '1': 'done',
              '12': 'done',
              '123': 'done',
              '13': 'done',
              '2': 'done',
              '23': 'done',
              '3': 'current',
            },
            tags: saved(8),
            edges: [walk('{}', '3')],
            board: chips('{3}', 8),
            say: { text: '8 nodes = 8 packs, each once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Eight packs, in save order',
      tone: 'pink',
      body: [
        'Read the tags #1 to #8 off the tree. Each row below is one pack: a number means that sticker is in, a dot means it is out.',
        'All 8 in-or-out patterns show up, and none twice.',
      ],
      note: 'Answer: [ ], [1], [1 2], [1 2 3], [1 3], [2], [2 3], [3]. Any order is allowed.',
      scene: {
        kind: 'grid',
        headline: 'One row per pack',
        rowLabels: ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8'],
        colLabels: ['1', '2', '3'],
        cells: [
          [o, o, o],
          [1, o, o],
          [1, 2, o],
          [1, 2, 3],
          [1, o, 3],
          [o, 2, o],
          [o, 2, 3],
          [o, o, 3],
        ],
        frames: [
          {
            hint: 'Shaded = in the pack. Row #1 is the empty pack, row #4 has all three.',
            marks: [
              { r: 1, c: 0, r2: 4, c2: 0, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, r2: 3, c2: 1, tone: 'blue', style: 'fill' },
              { r: 5, c: 1, r2: 6, c2: 1, tone: 'blue', style: 'fill' },
              { r: 3, c: 2, r2: 4, c2: 2, tone: 'green', style: 'fill' },
              { r: 6, c: 2, r2: 7, c2: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'packs', value: '8 = 2³', tone: 'pink' }],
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
        'btSubsets is one node of the tree: save a copy of path, then for each sticker from idx on, add it and call deeper with idx just past it.',
      ],
      note: 'The copy matters: append can reuse the same memory, so the next branch would scribble over a saved pack.',
      scene: {
        kind: 'code',
        code: 'func allSubsets(a []int) [][]int {\n\tres := make([][]int, 0)\n\tbtSubsets(a, 0, []int{}, &res)\n\treturn res\n}\n\nfunc btSubsets(a []int, idx int, path []int, res *[][]int) {\n\trow := make([]int, len(path))\n\tcopy(row, path)\n\t*res = append(*res, row)\n\tfor i := idx; i < len(a); i++ {\n\t\tbtSubsets(a, i+1, append(path, a[i]), res)\n\t}\n}\n',
        notes: [
          {
            match: 'res := make([][]int, 0)',
            note: 'an empty list of packs',
            tone: 'green',
            role: 'setup',
            why: 'Every call adds its pack here, so after the walk it holds all 8.',
          },
          {
            match: 'btSubsets(a, 0, []int{}, &res)',
            note: 'start: empty pack, from spot 0',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the tree is the empty pack { }, and every sticker is still allowed.',
          },
          {
            match: 'return res',
            note: 'all 8 packs, in save order',
            tone: 'pink',
            role: 'result',
            why: '[ ], [1], [1 2], [1 2 3], [1 3], [2], [2 3], [3]: the tags #1 to #8 read off the tree.',
          },
          {
            match: 'row := make([]int, len(path))',
            note: 'save a copy: path keeps changing',
            tone: 'pink',
            role: 'setup',
            why: "append can reuse path's memory, so the next branch would scribble over a saved pack without its own row.",
          },
          {
            match: 'copy(row, path)',
            note: 'copy the stickers into it',
            tone: 'pink',
            role: 'store',
            why: 'Freezes the pack as it is right now, like {1, 2}.',
          },
          {
            match: '*res = append(*res, row)',
            note: 'every call saves its pack',
            tone: 'green',
            role: 'push',
            why: 'Saving on the way down, before the loop, makes every node of the tree a pack, not just the leaves.',
          },
          {
            match: 'for i := idx; i < len(a); i++ {',
            note: 'only stickers from idx on',
            tone: 'blue',
            role: 'loop',
            why: 'Only stickers to the right are added, so {2, 1} is never built after {1, 2}: each pack appears once.',
          },
          {
            match: 'btSubsets(a, i+1, append(path, a[i]), res)',
            note: 'add sticker i, go deeper right of it',
            tone: 'orange',
            role: 'recurse',
            why: 'i+1 means the deeper call starts just right of the sticker it added.',
          },
        ],
        cost: {
          time: '2ⁿ packs, each copied in up to n steps → O(n · 2ⁿ)',
          space: 'the answer is O(n · 2ⁿ); the path is at most n deep',
        },
      },
    },
  ],
};

export default spec;
