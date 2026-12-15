import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: height = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] → 6
 * (water per bar 0, 0, 1, 0, 1, 2, 1, 0, 0, 1, 0, 0).
 * Instrumented catalog solution (Python and Go agree), one line per loop turn
 * (l, r = the bars compared; the lower one is settled, then its pointer moves):
 *   l0  r11  0 < 1  → left  bar 0  new wall  maxL 0          water 0
 *   l1  r11  1 = 1  → right bar 11 new wall  maxR 1          water 0
 *   l1  r10  1 < 2  → left  bar 1  new wall  maxL 1          water 0
 *   l2  r10  0 < 2  → left  bar 2  +1 (1 − 0)                water 1
 *   l3  r10  2 = 2  → right bar 10 new wall  maxR 2          water 1
 *   l3  r9   2 > 1  → right bar 9  +1 (2 − 1)                water 2
 *   l3  r8   2 = 2  → right bar 8  new wall  maxR 2          water 2
 *   l3  r7   2 < 3  → left  bar 3  new wall  maxL 2          water 2
 *   l4  r7   1 < 3  → left  bar 4  +1 (2 − 1)                water 3
 *   l5  r7   0 < 3  → left  bar 5  +2 (2 − 0)                water 5
 *   l6  r7   1 < 3  → left  bar 6  +1 (2 − 1)                water 6
 *   l = r = 7 → stop, return 6.
 */

const bars = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1];

type Marks = NonNullable<ArrayFrame['marks']>;

/** Water on these pillars, each at the height of the wall that settled it. */
const pools = (settled: number[]): Marks => {
  const level: Record<number, number> = { 2: 1, 9: 2, 4: 2, 5: 2, 6: 2 };
  return settled.map((i) => ({
    from: i,
    tone: 'blue' as const,
    style: 'water' as const,
    level: level[i]!,
  }));
};

const walls = (left: number | null, right: number | null): Marks => [
  ...(left !== null ? [{ from: left, tone: 'blue' as const, style: 'fill' as const }] : []),
  ...(right !== null ? [{ from: right, tone: 'orange' as const, style: 'fill' as const }] : []),
];

const lr = (l: number, r: number): NonNullable<ArrayFrame['pointers']> => [
  { at: l, label: 'l', tone: 'blue' },
  { at: r, label: 'r', tone: 'orange' },
];

const chips = (maxL: number, maxR: number, water: number): NonNullable<ArrayFrame['board']> => [
  { label: 'maxL', value: String(maxL), tone: 'blue' },
  { label: 'maxR', value: String(maxR), tone: 'orange' },
  { label: 'water', value: String(water), tone: 'teal' },
];

const settle = (i: number): Marks => [{ from: i, tone: 'green', style: 'ring' }];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-trapping-rain-water',
  title: 'How Trapping Rain Water works',
  kicker: 'A skyline after the storm, and two walkers who close in from the ends',
  steps: [
    {
      id: 'story',
      label: 'After the storm',
      title: 'How much rain is trapped?',
      tone: 'teal',
      body: [
        'Twelve pillars stand in a row, each one block wide: 0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1 blocks tall.',
        'A [[blue|rainstorm]] fills every dip between taller pillars. Water runs off the two ends. How many **blocks of water** stay trapped?',
      ],
      note: 'A pillar of height 0 is just bare ground.',
      scene: {
        kind: 'story',
        headline: 'Count the trapped water blocks',
        props: [
          { icon: 'building', label: 'Twelve pillars', sub: '0 1 0 2 1 0 1 3…', tone: 'orange' },
          { icon: 'water', label: 'Rainstorm', sub: 'fills every dip', tone: 'blue' },
          { icon: 'magnifier', label: 'Count water', sub: 'how many blocks?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Water runs off both ends.',
      },
    },
    {
      id: 'one-bar',
      label: 'Water over one bar',
      title: 'Water over one pillar',
      tone: 'blue',
      body: [
        'Water over a pillar is held by the tallest pillar on its [[blue|left]] and the tallest on its [[orange|right]]. It only rises to the **shorter** of those two.',
        'Water on top = that shorter wall − the pillar’s own height.',
      ],
      note: 'water = min(tallest left, tallest right) − height',
      scene: {
        kind: 'array',
        headline: 'The shorter wall decides',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'Pillar 5 (height 0): tallest left 2, tallest right 3. Shorter: 2, so 2 − 0 = 2.',
            pointers: [{ at: 5, label: 'here', tone: 'teal' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'blue', style: 'water', level: 2 },
            ],
            board: [
              { label: 'left wall', value: '2', tone: 'blue' },
              { label: 'right wall', value: '3', tone: 'orange' },
              { label: 'water', value: '2 − 0 = 2', tone: 'teal' },
            ],
          },
          {
            hint: 'Pillar 9 (height 1): tallest left 3, tallest right 2. Shorter: 2, so 2 − 1 = 1.',
            pointers: [{ at: 9, label: 'here', tone: 'teal' }],
            marks: [
              { from: 7, tone: 'blue', style: 'fill' },
              { from: 10, tone: 'orange', style: 'fill' },
              { from: 9, tone: 'blue', style: 'water', level: 2 },
            ],
            board: [
              { label: 'left wall', value: '3', tone: 'blue' },
              { label: 'right wall', value: '2', tone: 'orange' },
              { label: 'water', value: '2 − 1 = 1', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways to count',
      title: 'Scan, stack, or two walkers?',
      tone: 'pink',
      body: [
        'The obvious way: for each pillar, scan left and right for the tallest. About n × n looks.',
        'A stack of dips can do it in one pass, but it needs a whole stack of extra memory. Two [[green|walkers]] closing in from the ends need just four numbers.',
      ],
      note: 'This explainer follows the two walkers — that is what the Go code does.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to count the water',
        cards: [
          {
            title: 'Scan each',
            lines: ['each pillar: find', 'tallest each side', '12 → ~144 looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Stack of dips',
            lines: ['one pass, but', 'a stack of extra', 'pillars to keep'],
            value: 'O(n) mem',
            tone: 'orange',
            icon: 'plates',
          },
          {
            title: 'Two walkers',
            lines: ['one at each end', 'lower steps in', 'four numbers'],
            value: 'O(1) mem',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'safe-side',
      label: 'The lower side is safe',
      title: 'Why the lower side can be settled',
      tone: 'orange',
      body: [
        'l stands on pillar 4 (height 1) and r on pillar 7 (height 3). The tallest pillar the left walker has passed is [[blue|2]].',
        'Pillar 7 is taller than that, so water over pillar 4 can’t spill out to the right. It rises only to the left wall: 2 − 1 = 1, whatever stands in between.',
      ],
      note: 'So: compare the two pillars, and settle the side whose pillar is lower.',
      scene: {
        kind: 'array',
        headline: 'height[l] < height[r]: settle the left',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'l on pillar 4 (1) is lower than r on pillar 7 (3). The left wall maxL is 2.',
            pointers: lr(4, 7),
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'maxL', value: '2', tone: 'blue' },
              { label: 'height[r]', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Pillar 4 holds 2 − 1 = 1 no matter what pillars 5 and 6 look like.',
            pointers: lr(4, 7),
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'water', level: 2 },
              { from: 5, to: 6, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'maxL', value: '2', tone: 'blue' },
              { label: 'height[r]', value: '3', tone: 'orange' },
              { label: 'water', value: '2 − 1 = 1', tone: 'teal' },
            ],
            say: { text: 'the right side is taller: the left wall is the limit', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Close in',
      title: 'Settle one pillar per step',
      tone: 'green',
      body: [
        'Compare the pillars under l and r. Settle the **lower** one: if it is at least as tall as its side’s wall, it becomes the new wall; if not, it holds [[blue|wall − height]] water. Then that walker steps in.',
        'Equal pillars? The code settles the right side.',
      ],
      note: 'Blue fill = the left wall (maxL). Orange fill = the right wall (maxR). Green ring = the pillar being settled.',
      scene: {
        kind: 'array',
        headline: 'The lower pillar is settled',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'l at pillar 0, r at pillar 11. Both walls start at 0. No water yet.',
            pointers: lr(0, 11),
            board: chips(0, 0, 0),
          },
          {
            hint: '0 < 1 → settle left. Pillar 0 (0) is not below maxL 0: it is the left wall. l → 1.',
            pointers: lr(0, 11),
            marks: [...settle(0)],
            board: chips(0, 0, 0),
          },
          {
            hint: '1 vs 1: equal, so settle right. Pillar 11 (1) is the new right wall. r → 10.',
            pointers: lr(1, 11),
            marks: [...walls(null, 11), ...settle(11)],
            board: chips(0, 1, 0),
          },
          {
            hint: '1 < 2 → settle left. Pillar 1 (1) is the new left wall. l → 2.',
            pointers: lr(1, 10),
            marks: [...walls(1, 11), ...settle(1)],
            board: chips(1, 1, 0),
          },
          {
            hint: '0 < 2 → settle left. Pillar 2 (0) is below maxL 1: it holds 1 − 0 = 1. l → 3.',
            pointers: lr(2, 10),
            marks: [...walls(1, 11), ...settle(2), ...pools([2])],
            board: chips(1, 1, 1),
          },
          {
            hint: '2 vs 2: equal, so settle right. Pillar 10 (2) is the new right wall. r → 9.',
            pointers: lr(3, 10),
            marks: [...walls(1, 10), ...settle(10), ...pools([2])],
            board: chips(1, 2, 1),
          },
          {
            hint: '2 > 1 → settle right. Pillar 9 (1) is below maxR 2: it holds 2 − 1 = 1. r → 8.',
            pointers: lr(3, 9),
            marks: [...walls(1, 10), ...settle(9), ...pools([2, 9])],
            board: chips(1, 2, 2),
          },
          {
            hint: '2 vs 2: equal → right. Pillar 8 (2) is not below maxR 2: it is the right wall. r → 7.',
            pointers: lr(3, 8),
            marks: [...walls(1, 8), ...settle(8), ...pools([2, 9])],
            board: chips(1, 2, 2),
          },
          {
            hint: '2 < 3 → settle left. Pillar 3 (2) is the new left wall, maxL = 2. l → 4.',
            pointers: lr(3, 7),
            marks: [...walls(3, 8), ...settle(3), ...pools([2, 9])],
            board: chips(2, 2, 2),
          },
          {
            hint: '1 < 3 → settle left. Pillar 4 holds 2 − 1 = 1. Total 3. l → 5.',
            pointers: lr(4, 7),
            marks: [...walls(3, 8), ...settle(4), ...pools([2, 9, 4])],
            board: chips(2, 2, 3),
          },
          {
            hint: '0 < 3 → settle left. Pillar 5 holds 2 − 0 = 2. Total 5. l → 6.',
            pointers: lr(5, 7),
            marks: [...walls(3, 8), ...settle(5), ...pools([2, 9, 4, 5])],
            board: chips(2, 2, 5),
          },
          {
            hint: '1 < 3 → settle left. Pillar 6 holds 2 − 1 = 1. Total 6. l → 7.',
            pointers: lr(6, 7),
            marks: [...walls(3, 8), ...settle(6), ...pools([2, 9, 4, 5, 6])],
            board: chips(2, 2, 6),
          },
          {
            hint: 'l and r both stand on pillar 7, the tallest. The loop stops: return 6.',
            pointers: lr(7, 7),
            marks: [{ from: 7, tone: 'purple', style: 'fill' }, ...pools([2, 9, 4, 5, 6])],
            board: chips(2, 2, 6),
            say: { text: 'the walkers met at the 3: 6 blocks of water', tone: 'pink' },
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
        'Water sits on pillars 2, 4, 5, 6 and 9: 1 + 1 + 2 + 1 + 1 = [[pink|6 blocks]].',
        'Eleven loop turns for twelve pillars: every pillar but the tallest was settled exactly once.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        headline: 'Three pools, 6 blocks of water',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'Pools: 1 on pillar 2, 1 + 2 + 1 on pillars 4–6, 1 on pillar 9.',
            marks: pools([2, 4, 5, 6, 9]),
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: '1 + 1 + 2 + 1 + 1 = 6 blocks ✓', tone: 'green' },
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
        'l and r are the two walkers. maxL and maxR are the walls: the tallest pillar each walker has settled. water is the running total.',
      ],
      note: 'The outer if picks the lower pillar; inside, a pillar at least as tall as its wall becomes the wall, otherwise it holds water.',
      scene: {
        kind: 'code',
        code: 'func trap(height []int) int {\n\tl, r := 0, len(height)-1\n\tmaxL, maxR := 0, 0\n\twater := 0\n\tfor l < r {\n\t\tif height[l] < height[r] {\n\t\t\tif height[l] >= maxL {\n\t\t\t\tmaxL = height[l]\n\t\t\t} else {\n\t\t\t\twater += maxL - height[l]\n\t\t\t}\n\t\t\tl++\n\t\t} else {\n\t\t\tif height[r] >= maxR {\n\t\t\t\tmaxR = height[r]\n\t\t\t} else {\n\t\t\t\twater += maxR - height[r]\n\t\t\t}\n\t\t\tr--\n\t\t}\n\t}\n\treturn water\n}\n',
        notes: [
          {
            match: 'l, r := 0, len(height)-1',
            note: 'one walker at each end',
            tone: 'teal',
            role: 'setup',
            why: 'Water runs off the ends, so the walk works inward from both of them.',
          },
          {
            match: 'maxL, maxR := 0, 0',
            note: 'both walls start at 0',
            tone: 'purple',
            role: 'setup',
            why: 'Each wall is the tallest pillar its walker has settled so far.',
          },
          {
            match: 'water := 0',
            note: 'trapped water so far',
            tone: 'pink',
            role: 'setup',
            why: 'Each settled pillar adds its share.',
          },
          {
            match: 'for l < r',
            note: 'until the walkers meet',
            tone: 'teal',
            role: 'loop',
            why: 'Each turn settles one pillar; they meet at the tallest one, pillar 7.',
          },
          {
            match: 'if height[l] < height[r]',
            note: 'left pillar lower: settle it',
            tone: 'blue',
            role: 'compare',
            why: "The right side holds something taller, so the left pillar's water depends only on maxL.",
          },
          {
            match: 'if height[l] >= maxL',
            note: 'at least as tall as the left wall?',
            tone: 'blue',
            role: 'compare',
            why: 'Then no water can sit on it — it becomes the wall.',
          },
          {
            match: 'maxL = height[l]',
            note: 'tall enough: a new left wall',
            tone: 'blue',
            role: 'update',
            why: 'Pillar 3 (height 2) becomes the left wall for pillars 4, 5, 6.',
          },
          {
            match: '} else {',
            note: 'below the wall: it holds water',
            tone: 'blue',
            role: 'branch',
            why: 'A dip on the left side, safely held by the taller right side.',
          },
          {
            match: 'water += maxL - height[l]',
            note: 'water up to the left wall',
            tone: 'blue',
            role: 'update',
            why: 'Pillar 5: 2 − 0 = 2 blocks.',
          },
          {
            match: 'l++',
            note: 'left walker steps in',
            tone: 'blue',
            role: 'move',
            why: 'That pillar is settled for good.',
          },
          {
            match: '} else {',
            note: 'equal or right lower: settle right',
            tone: 'orange',
            role: 'branch',
            why: 'On a tie the code settles the right side — both are safe.',
          },
          {
            match: 'if height[r] >= maxR',
            note: 'at least as tall as the right wall?',
            tone: 'orange',
            role: 'compare',
            why: 'Then it holds no water and becomes the right wall.',
          },
          {
            match: 'maxR = height[r]',
            note: 'tall enough: a new right wall',
            tone: 'orange',
            role: 'update',
            why: 'Pillar 10 (height 2) becomes the wall for pillar 9.',
          },
          {
            match: 'water += maxR - height[r]',
            note: 'water up to the right wall',
            tone: 'orange',
            role: 'update',
            why: 'Pillar 9: 2 − 1 = 1 block.',
          },
          {
            match: 'r--',
            note: 'right walker steps in',
            tone: 'orange',
            role: 'move',
            why: 'That pillar is settled for good.',
          },
          {
            match: 'return water',
            note: 'all the trapped water',
            tone: 'pink',
            role: 'result',
            why: '1 + 1 + 2 + 1 + 1 = 6 blocks.',
          },
        ],
        cost: {
          time: 'each pillar is settled once → O(n)',
          space: 'two walkers, two walls and a total → O(1)',
        },
      },
    },
  ],
};

export default spec;
