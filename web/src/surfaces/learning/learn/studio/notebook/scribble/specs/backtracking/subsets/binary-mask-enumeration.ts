import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [1, 2, 3] → 8 subsets (the reference spec's sticker packs).
 * Sticker at index i owns the coin (bit) 1 << i: sticker 1 → 1, sticker 2 → 2, sticker 3 → 4.
 * Instrumented trace (mask → pack, in save order):
 *   0 → []  1 → [1]  2 → [2]  3 → [1 2]  4 → [3]  5 → [1 3]  6 → [2 3]  7 → [1 2 3]
 * Go prints [[] [1] [2] [1 2] [3] [1 3] [2 3] [1 2 3]].
 * Inner loop for mask 6: index 0: 6 & 1 = 0 (out); index 1: 6 & 2 = 2 (in); index 2: 6 & 4 = 4 (in) → [2 3].
 */

const o = '·';
const stickers = [1, 2, 3];
const coins = [1, 2, 4];

type Marks = NonNullable<ArrayFrame['marks']>;

/** Stickers whose coin is part of the mask, shaded on both rows. */
const used = (mask: number): Marks =>
  [0, 1, 2]
    .filter((index) => (mask & (1 << index)) !== 0)
    .flatMap((index): Marks => [
      { row: 0, from: index, tone: 'green', style: 'fill' },
      { row: 1, from: index, tone: 'orange', style: 'ring' },
    ]);

const packs = ['{}', '1', '2', '12', '3', '13', '23', '123'];
const pile = (count: number) => ({ label: 'packs', items: packs.slice(0, count) });

const spec: ScribbleSpec = {
  itemId: 'subsets',
  solution: {
    approachId: 'binary-mask-enumeration',
    label: 'Binary-mask enumeration',
    file: 'variants/binary-mask-enumeration.go',
  },
  title: 'Subsets by counting in binary',
  kicker: 'Count from 0 to 7, and let each number spell out one sticker pack',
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
        footer: 'This time: give every pack its own number.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Grow a tree, or just count?',
      tone: 'pink',
      body: [
        'The main way grows a tree of calls: each call saves its pack, then adds only stickers to its right and calls deeper.',
        'This way has no calls at all. [[green|Count]] 0, 1, 2 … 7, and let each number **spell out** one pack: the number’s bits say which stickers are in.',
      ],
      note: 'Same 8 packs, each once, at the same cost. Only the order they come out in is different.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list every pack',
        cards: [
          {
            title: 'Grow a tree',
            lines: ['save at every call', 'add only to the right', 'the main way'],
            value: 'O(n·2ⁿ)',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Count 0 to 7',
            lines: ['one number = one pack', 'its bits say in or out', 'two plain loops'],
            value: 'O(n·2ⁿ)',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'Here we follow the counting.',
      },
    },
    {
      id: 'coins',
      label: 'A coin each',
      title: 'Every number is a different pack',
      tone: 'orange',
      body: [
        'Give sticker 1 a coin worth **1**, sticker 2 a coin worth **2**, and sticker 3 a coin worth **4**. Each coin is double the one before.',
        'Every number from 0 to 7 can be paid in **exactly one** way with these coins. The coins you use say which stickers are [[green|in]] the pack. That is writing a number in [[orange|binary]]: each coin is one bit.',
      ],
      note: 'Three coins make 8 different sums, 0 to 7: one for each pack, none twice.',
      scene: {
        kind: 'array',
        headline: 'Which pack does the number 5 mean?',
        rows: [
          { label: 'stickers', values: stickers },
          { label: 'coin', values: coins, showIndex: false },
          { label: 'in?', values: [o, o, o], showIndex: false },
        ],
        frames: [
          {
            hint: 'Each sticker owns a coin: sticker 1 is worth 1, sticker 2 is worth 2, sticker 3 worth 4.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'ring' }],
            board: [{ label: 'coins', value: '1, 2, 4', tone: 'orange' }],
          },
          {
            hint: 'Take the number 5. The only way to pay 5 with these coins is 1 + 4.',
            values: [stickers, coins, [1, 0, 1]],
            fresh: true,
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'mask', value: '5 = 1 + 4', tone: 'orange' }],
          },
          {
            hint: 'Coins 1 and 4 belong to stickers 1 and 3. So the number 5 means the pack {1, 3}.',
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [1, 0], to: [0, 0], tone: 'green' },
              { from: [1, 2], to: [0, 2], tone: 'green' },
            ],
            board: [
              { label: 'mask', value: '5 = 1 + 4', tone: 'orange' },
              { label: 'pack', value: '{1, 3}', tone: 'green' },
            ],
            say: { text: 'in binary, 5 is 101: a 1 for each coin used', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'read-a-mask',
      label: 'Read one mask',
      title: 'Ask each sticker: is your coin in?',
      tone: 'blue',
      body: [
        'The inner loop visits one sticker at a time. **1 << index** is that sticker’s coin: 1 << 0 = 1, 1 << 1 = 2, 1 << 2 = 4.',
        '**mask & coin** asks “is this coin part of the mask?” It gives the coin back if yes, and [[red|0]] if no. Here the mask is 6.',
      ],
      note: 'Every mask starts a brand-new empty pack, so no saved pack is ever scribbled over.',
      scene: {
        kind: 'array',
        headline: 'Reading the mask 6',
        rows: [
          { label: 'stickers', values: stickers },
          { label: 'coin', values: coins, showIndex: false },
        ],
        frames: [
          {
            hint: 'mask = 6. Start with an empty pack, then check each sticker’s coin in turn.',
            strip: { label: 'pack', items: [] },
            board: [{ label: 'mask', value: '6', tone: 'orange' }],
          },
          {
            hint: 'index 0: is coin 1 part of 6? 6 & 1 = 0, so no. Sticker 1 stays out.',
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'pack', items: [] },
            board: [
              { label: 'mask', value: '6', tone: 'orange' },
              { label: '6 & 1', value: '0 → out', tone: 'red' },
            ],
          },
          {
            hint: 'index 1: 6 & 2 = 2, not 0, so coin 2 is part of 6. Sticker 2 goes in.',
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'pack', items: ['2'] },
            board: [
              { label: 'mask', value: '6', tone: 'orange' },
              { label: '6 & 2', value: '2 → in', tone: 'green' },
            ],
          },
          {
            hint: 'index 2: 6 & 4 = 4, so coin 4 is part of 6 too. Sticker 3 goes in.',
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'pack', items: ['2', '3'] },
            board: [
              { label: 'mask', value: '6', tone: 'orange' },
              { label: '6 & 4', value: '4 → in', tone: 'green' },
            ],
          },
          {
            hint: 'All three checked. Mask 6 gives the pack {2, 3}: save it.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'pack', items: ['2', '3'] },
            board: [
              { label: 'mask', value: '6 = 2 + 4', tone: 'orange' },
              { label: 'pack', value: '{2, 3}', tone: 'green' },
            ],
            say: { text: 'coins 2 and 4 → stickers 2 and 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'count-up',
      label: 'Count to 7',
      title: 'Count every mask from 0 to 7',
      tone: 'green',
      body: [
        'total = 1 << 3 = **8**, so the outer loop counts masks 0 to 7. Each mask is read the same way, and its pack goes on the pile.',
        'Shaded stickers are in the pack; circled coins add up to the mask.',
      ],
      note: 'The pile writes a pack short: 13 means the pack {1, 3}.',
      scene: {
        kind: 'array',
        headline: 'Masks 0 to 7',
        rows: [
          { label: 'stickers', values: stickers },
          { label: 'coin', values: coins, showIndex: false },
        ],
        frames: [
          {
            hint: 'mask 0 uses no coins, so no sticker is in: the empty pack { }. Save it.',
            strip: pile(1),
            board: [
              { label: 'mask', value: '0 = no coins', tone: 'orange' },
              { label: 'pack', value: '{ }', tone: 'green' },
            ],
          },
          {
            hint: 'mask 1 = coin 1. Only sticker 1 is in: pack {1}.',
            marks: used(1),
            strip: pile(2),
            board: [
              { label: 'mask', value: '1', tone: 'orange' },
              { label: 'pack', value: '{1}', tone: 'green' },
            ],
          },
          {
            hint: 'mask 2 = coin 2. Only sticker 2 is in: pack {2}.',
            marks: used(2),
            strip: pile(3),
            board: [
              { label: 'mask', value: '2', tone: 'orange' },
              { label: 'pack', value: '{2}', tone: 'green' },
            ],
          },
          {
            hint: 'mask 3 = 1 + 2. Stickers 1 and 2 are in: pack {1, 2}.',
            marks: used(3),
            strip: pile(4),
            board: [
              { label: 'mask', value: '3 = 1 + 2', tone: 'orange' },
              { label: 'pack', value: '{1, 2}', tone: 'green' },
            ],
          },
          {
            hint: 'mask 4 = coin 4. Only sticker 3 is in: pack {3}.',
            marks: used(4),
            strip: pile(5),
            board: [
              { label: 'mask', value: '4', tone: 'orange' },
              { label: 'pack', value: '{3}', tone: 'green' },
            ],
          },
          {
            hint: 'mask 5 = 1 + 4. Stickers 1 and 3 are in: pack {1, 3}.',
            marks: used(5),
            strip: pile(6),
            board: [
              { label: 'mask', value: '5 = 1 + 4', tone: 'orange' },
              { label: 'pack', value: '{1, 3}', tone: 'green' },
            ],
          },
          {
            hint: 'mask 6 = 2 + 4. Stickers 2 and 3 are in: pack {2, 3}.',
            marks: used(6),
            strip: pile(7),
            board: [
              { label: 'mask', value: '6 = 2 + 4', tone: 'orange' },
              { label: 'pack', value: '{2, 3}', tone: 'green' },
            ],
          },
          {
            hint: 'mask 7 = 1 + 2 + 4: all three, pack {1, 2, 3}. The next mask, 8, is total: stop.',
            marks: used(7),
            strip: pile(8),
            board: [
              { label: 'mask', value: '7 = 1 + 2 + 4', tone: 'orange' },
              { label: 'pack', value: '{1, 2, 3}', tone: 'green' },
            ],
            say: { text: '8 numbers, 8 packs, each once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Eight packs, in counting order',
      tone: 'pink',
      body: [
        'Read the masks 0 to 7 from top to bottom. Each row is one pack: a number means that sticker is in, a dot means it is out.',
        'Look down each column: sticker 1 is in every **other** row, sticker 2 comes in pairs, sticker 3 in a block of four. That is what counting in binary looks like.',
      ],
      note: 'Answer: [ ], [1], [2], [1 2], [3], [1 3], [2 3], [1 2 3]. Any order is allowed.',
      scene: {
        kind: 'grid',
        headline: 'One row per mask',
        rowLabels: ['0', '1', '2', '3', '4', '5', '6', '7'],
        colLabels: ['1', '2', '3'],
        cells: [
          [o, o, o],
          [1, o, o],
          [o, 2, o],
          [1, 2, o],
          [o, o, 3],
          [1, o, 3],
          [o, 2, 3],
          [1, 2, 3],
        ],
        frames: [
          {
            hint: 'Shaded = in. Sticker 1 flips every row, sticker 2 every 2 rows, sticker 3 every 4.',
            marks: [
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, tone: 'orange', style: 'fill' },
              { r: 5, c: 0, tone: 'orange', style: 'fill' },
              { r: 7, c: 0, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, r2: 3, c2: 1, tone: 'blue', style: 'fill' },
              { r: 6, c: 1, r2: 7, c2: 1, tone: 'blue', style: 'fill' },
              { r: 4, c: 2, r2: 7, c2: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'packs', value: '8 = 2³', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How much work',
      title: 'Every mask checks every sticker',
      tone: 'purple',
      body: [
        'Each mask asks all n stickers about their coin, so 3 stickers cost 8 × 3 = **24** checks. One more sticker doubles the masks.',
        'The main way costs the same, O(n · 2ⁿ): both must write out all 2ⁿ packs. Counting just swaps the tree of calls for two plain loops.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Masks × checks per mask',
        rows: [
          { left: '3 stickers', right: '8 masks × 3 checks' },
          { left: '10 stickers', right: '1,024 masks × 10' },
          { left: '20 stickers', right: '1,048,576 × 20' },
        ],
        mood: 'worried',
        footer: 'Every pack has to be written, so no way can beat 2ⁿ.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'total is 2ⁿ, the number of masks. The outer loop counts the masks. The inner loop asks each sticker whether its coin, 1 << index, is part of the mask.',
      ],
      note: '1 << index means 1 doubled index times: 1, 2, 4 …',
      scene: {
        kind: 'code',
        code: 'func allSubsets(values []int) [][]int {\n\ttotal := 1 << len(values)\n\tsubsets := make([][]int, 0, total)\n\tfor mask := 0; mask < total; mask++ {\n\t\tsubset := []int{}\n\t\tfor index, value := range values {\n\t\t\tif mask&(1<<index) != 0 {\n\t\t\t\tsubset = append(subset, value)\n\t\t\t}\n\t\t}\n\t\tsubsets = append(subsets, subset)\n\t}\n\treturn subsets\n}\n',
        notes: [
          {
            match: 'total := 1 << len(values)',
            note: '2ⁿ masks: 1 << 3 = 8',
            tone: 'purple',
            role: 'setup',
            why: '3 stickers have 2 × 2 × 2 = 8 in-or-out choices, so 8 masks: 0 to 7.',
          },
          {
            match: 'subsets := make([][]int, 0, total)',
            note: 'room for all 8 packs',
            tone: 'pink',
            role: 'setup',
            why: 'The number of packs is known up front, so the list never regrows.',
          },
          {
            match: 'for mask := 0; mask < total',
            note: 'count 0, 1, 2 … 7: one pack each',
            tone: 'orange',
            role: 'loop',
            why: 'Every number from 0 to 7 is a different pack, so counting lists each pack once, with no recursion.',
          },
          {
            match: 'subset := []int{}',
            note: 'a brand-new empty pack',
            tone: 'teal',
            role: 'setup',
            why: 'Each mask starts its own pack, so no saved pack is ever changed.',
          },
          {
            match: 'for index, value := range values',
            note: 'ask every sticker in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Each sticker’s index says which coin (bit) it owns.',
          },
          {
            match: 'mask&(1<<index) != 0',
            note: 'is this sticker’s coin part of mask?',
            tone: 'orange',
            role: 'compare',
            why: 'Mask 6: 6 & 1 = 0 so sticker 1 is out; 6 & 2 = 2 so sticker 2 is in.',
          },
          {
            match: 'subset = append(subset, value)',
            note: 'coin used → the sticker is in',
            tone: 'green',
            role: 'push',
            why: 'Mask 6 collects 2 and 3.',
          },
          {
            match: 'subsets = append(subsets, subset)',
            note: 'save the pack',
            tone: 'pink',
            role: 'push',
            why: 'The finished pack goes on the pile, in mask order: [ ], [1], [2], [1 2] …',
          },
          {
            match: 'return subsets',
            note: 'all 8 packs',
            tone: 'green',
            role: 'result',
            why: '[ ] [1] [2] [1 2] [3] [1 3] [2 3] [1 2 3]: counting order.',
          },
        ],
        cost: {
          time: 'n checks for each of 2ⁿ masks → O(n · 2ⁿ)',
          space: 'the 2ⁿ packs, up to n stickers each → O(n · 2ⁿ)',
        },
      },
    },
  ],
};

export default spec;
