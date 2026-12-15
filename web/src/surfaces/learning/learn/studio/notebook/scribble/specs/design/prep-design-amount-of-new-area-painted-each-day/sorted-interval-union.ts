import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): paint = [[1,4], [5,7], [0,8], [2,9]] (Mon–Thu) → [3, 2, 3, 1].
 * Trace of variants/sorted-interval-union.go (instrumented), covered = the sorted block list:
 *   Mon [1,4): no blocks, new 3                          → covered [1,4)
 *   Tue [5,7): [1,4) ends before 5 → keep; new 2          → covered [1,4) [5,7)
 *   Wed [0,8): new 8; [1,4) overlaps 3 → 5, merge [0,8); [5,7) overlaps 2 → 3 → covered [0,8)
 *   Thu [2,9): new 7; [0,8) overlaps [2,8) = 6 → 1, merge [0,9)  → covered [0,9)
 * The "today" row's new/old labels are only a picture for our eyes: the code works with
 * lengths of blocks, never single planks.
 */

const _ = '';

/** A 10-box row: `cells` lists [index, text] pairs, the rest empty. */
const row = (...cells: [number, string][]) => {
  const out: string[] = Array.from({ length: 10 }, () => _);
  for (const [at, text] of cells) out[at] = text;
  return out;
};

type Marks = NonNullable<ArrayFrame['marks']>;

/** A painted block [from, to) on the covered row: shaded and bracketed. */
const block = (from: number, to: number): Marks => [
  { row: 0, from, to: to - 1, tone: 'blue', style: 'fill' },
  { row: 0, from, to: to - 1, tone: 'purple', style: 'bracket' },
];

/** Today's stretch [from, to) on the today row. */
const today = (from: number, to: number): Marks[number] => ({
  row: 1,
  from,
  to: to - 1,
  tone: 'orange',
  style: 'bracket',
});

const lanes = (): ArrayScene['rows'] => [
  { label: 'covered', values: row() },
  { label: 'today', values: row() },
];

const thu = row(
  [0, 'Wed'],
  [1, 'Mon'],
  [2, 'Mon'],
  [3, 'Mon'],
  [4, 'Wed'],
  [5, 'Tue'],
  [6, 'Tue'],
  [7, 'Wed'],
  [8, 'Thu'],
);

const spec: ScribbleSpec = {
  itemId: 'prep-design-amount-of-new-area-painted-each-day',
  solution: {
    approachId: 'sorted-interval-union',
    label: 'Sorted interval union',
    file: 'variants/sorted-interval-union.go',
  },
  title: 'New paint by merging blocks',
  kicker: 'Keep the painted parts as a few long blocks; subtract what today overlaps',
  steps: [
    {
      id: 'story',
      label: 'The long fence',
      title: 'How much paint is new?',
      tone: 'teal',
      body: [
        'A painter paints one stretch of a long fence each day. Monday’s stretch [[orange|[1, 4)]] means from plank 1 up to, but not including, plank 4: planks 1, 2 and 3.',
        'Some days the roller runs over paint from earlier days. For each day, count only the planks that got paint for the **very first time**.',
      ],
      note: 'Our four days: Mon [1, 4), Tue [5, 7), Wed [0, 8), Thu [2, 9).',
      scene: {
        kind: 'story',
        headline: 'How many planks are NEW each day?',
        props: [
          { icon: 'calendar', label: 'Four days', sub: 'Mon to Thu', tone: 'teal', badge: '4' },
          { icon: 'roller', label: 'Paint roller', sub: 'one stretch a day', tone: 'orange' },
          { icon: 'magnifier', label: 'Count new paint', sub: 'old paint = 0', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the old paint as a list of long blocks.',
      },
    },
    {
      id: 'buttons',
      label: 'One big button',
      title: 'Feed in the days, get the counts',
      tone: 'blue',
      body: [
        'This machine has one button: [[blue|amountPainted(paint)]]. Feed it the list of stretches, one per day. It hands back one number per day: how many planks were new that day.',
      ],
      note: 'The square [ means plank 1 is in. The round ) means plank 4 is out. The end plank is never painted.',
      scene: {
        kind: 'cards',
        headline: 'amountPainted(paint) → one count per day',
        cards: [
          {
            title: 'paint[day]',
            lines: ['that day’s stretch', '[start, end)', '[1, 4) = planks 1, 2, 3'],
            tone: 'orange',
            icon: 'roller',
          },
          {
            title: 'res[day]',
            lines: ['planks painted that day', 'for the very first time', 'old paint counts 0'],
            tone: 'pink',
            icon: 'chart',
          },
        ],
        footer: 'Four days in, four numbers out.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Signs on planks, or painted blocks?',
      tone: 'pink',
      body: [
        'The main way puts a little sign on every painted plank and hops along the signs over old paint. It needs one sign for every plank of the fence.',
        'This way never looks at single planks. It keeps the old paint as a short, sorted list of [[purple|blocks]]. Each day it [[red|subtracts]] the old paint inside today’s stretch and **merges** the blocks it touches.',
      ],
      note: 'The list never has more blocks than days — but every day reads the whole list, so D days cost about D × D steps.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember old paint',
        cards: [
          {
            title: 'Jump signs',
            lines: ['a sign on every plank', 'hop over old paint', 'the main way'],
            value: 'C signs',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Painted blocks',
            lines: ['a sorted list of blocks', 'subtract the overlap', 'merge what touches'],
            value: '≤ D blocks',
            tone: 'purple',
            icon: 'roller',
            wins: true,
          },
        ],
        footer: 'Here we follow the blocks. C = planks, D = days.',
      },
    },
    {
      id: 'three-cases',
      label: 'Three cases',
      title: 'Each old block meets today’s stretch',
      tone: 'purple',
      body: [
        'Start the day by counting **every** plank of today’s stretch as new. Then check the old blocks, left to right.',
        'A block that ends before today, or starts after it, is kept as it is. A block that [[purple|touches]] today has old paint inside today’s stretch: [[red|subtract]] that overlap, and melt the block into today’s block.',
      ],
      note: 'A block that only touches end to end has 0 overlap, but it still melts in.',
      scene: {
        kind: 'cards',
        headline: 'Three things a block can be',
        cards: [
          {
            title: 'Before today',
            lines: ['ends before today', 'keep it'],
            value: 'keep',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'After today',
            lines: ['past today’s end', 'keep it'],
            value: 'keep',
            tone: 'teal',
            icon: 'flag',
          },
          {
            title: 'Touching',
            lines: ['subtract overlap', 'melt into one'],
            value: 'merge',
            tone: 'purple',
            icon: 'puzzle',
          },
        ],
        footer: 'Overlaps are counted by length — no plank-by-plank looks.',
      },
    },
    {
      id: 'mon-tue',
      label: 'Monday and Tuesday',
      title: 'Bare wood: new blocks join the list',
      tone: 'green',
      body: [
        'Top row: the [[purple|covered list]], each block shaded and bracketed. Bottom row: [[orange|today’s stretch]].',
        'Monday and Tuesday meet no old paint, so all their planks are new and each day adds a block.',
      ],
      note: 'The “new” and “old” labels are just for our eyes. The code only works with lengths.',
      scene: {
        kind: 'array',
        headline: 'Monday [1, 4), Tuesday [5, 7)',
        rows: lanes(),
        frames: [
          {
            hint: 'Start: nothing is painted, so the covered list is empty.',
            board: [{ label: 'covered', value: 'empty', tone: 'purple' }],
          },
          {
            hint: 'Monday [1, 4): new = 4 − 1 = 3. No old blocks to check, so all 3 are new.',
            values: [row(), row([1, 'new'], [2, 'new'], [3, 'new'])],
            marks: [
              ...block(1, 4),
              today(1, 4),
              { row: 1, from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'day', value: 'Mon [1, 4)', tone: 'orange' },
              { label: 'new', value: '3', tone: 'green' },
              { label: 'covered', value: '[1, 4)', tone: 'purple' },
            ],
            say: { text: 'Monday gives 3', tone: 'green' },
          },
          {
            hint: 'Tuesday [5, 7): new = 2. Block [1, 4) ends before 5 — before today, so keep it.',
            values: [row(), row()],
            fresh: true,
            marks: [
              ...block(1, 4),
              { row: 0, from: 1, to: 3, tone: 'blue', style: 'ring' },
              today(5, 7),
            ],
            board: [
              { label: 'day', value: 'Tue [5, 7)', tone: 'orange' },
              { label: 'block', value: '[1, 4): keep', tone: 'blue' },
              { label: 'new', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Nothing touched Tuesday, so [5, 7) joins the list after [1, 4). Tuesday: 2 new.',
            values: [row(), row([5, 'new'], [6, 'new'])],
            marks: [
              ...block(1, 4),
              ...block(5, 7),
              today(5, 7),
              { row: 1, from: 5, to: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'day', value: 'Tue [5, 7)', tone: 'orange' },
              { label: 'new', value: '2', tone: 'green' },
              { label: 'covered', value: '[1, 4) [5, 7)', tone: 'purple' },
            ],
            say: { text: 'Tuesday gives 2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'wed-thu',
      label: 'Wednesday, Thursday',
      title: 'Old paint: subtract it, merge the blocks',
      tone: 'blue',
      body: [
        'Wednesday’s stretch covers both old blocks. Each one’s overlap is [[red|subtracted]] from Wednesday’s count, and all of them melt into one block.',
        'Thursday then meets just that one long block: a single subtraction.',
      ],
      scene: {
        kind: 'array',
        headline: 'Wednesday [0, 8), Thursday [2, 9)',
        rows: lanes(),
        frames: [
          {
            hint: 'Wednesday [0, 8): start with new = 8 − 0 = 8. Two old blocks to check.',
            marks: [...block(1, 4), ...block(5, 7), today(0, 8)],
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'covered', value: '[1, 4) [5, 7)', tone: 'purple' },
              { label: 'new', value: '8', tone: 'green' },
            ],
          },
          {
            hint: 'Block [1, 4) overlaps today on planks 1 to 3: 3 old planks. new = 8 − 3 = 5.',
            values: [row(), row([1, 'old'], [2, 'old'], [3, 'old'])],
            marks: [
              ...block(1, 4),
              ...block(5, 7),
              { row: 0, from: 1, to: 3, tone: 'purple', style: 'ring' },
              today(0, 8),
              { row: 1, from: 1, to: 3, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'block', value: '[1, 4)', tone: 'purple' },
              { label: 'overlap', value: '3', tone: 'red' },
              { label: 'new', value: '8 − 3 = 5', tone: 'green' },
              { label: 'merged', value: '[0, 8)', tone: 'purple' },
            ],
            say: { text: 'it touches today, so it melts into [0, 8)', tone: 'purple' },
          },
          {
            hint: 'Block [5, 7) overlaps planks 5 and 6: 2 more old planks. new = 5 − 2 = 3.',
            values: [row(), row([1, 'old'], [2, 'old'], [3, 'old'], [5, 'old'], [6, 'old'])],
            marks: [
              ...block(1, 4),
              ...block(5, 7),
              { row: 0, from: 5, to: 6, tone: 'purple', style: 'ring' },
              today(0, 8),
              { row: 1, from: 1, to: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 5, to: 6, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'block', value: '[5, 7)', tone: 'purple' },
              { label: 'overlap', value: '2', tone: 'red' },
              { label: 'new', value: '5 − 2 = 3', tone: 'green' },
              { label: 'merged', value: '[0, 8)', tone: 'purple' },
            ],
          },
          {
            hint: 'The list is now one block, [0, 8). Wednesday: 3 new — planks 0, 4 and 7.',
            values: [
              row(),
              row(
                [0, 'new'],
                [1, 'old'],
                [2, 'old'],
                [3, 'old'],
                [4, 'new'],
                [5, 'old'],
                [6, 'old'],
                [7, 'new'],
              ),
            ],
            marks: [
              ...block(0, 8),
              today(0, 8),
              { row: 1, from: 1, to: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 5, to: 6, tone: 'red', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'new', value: '3', tone: 'green' },
              { label: 'covered', value: '[0, 8)', tone: 'purple' },
            ],
            say: { text: 'Wednesday gives 3', tone: 'green' },
          },
          {
            hint: 'Thursday [2, 9): new = 7. Block [0, 8) overlaps planks 2 to 7: 6 old. new = 7 − 6 = 1.',
            values: [
              row(),
              row([2, 'old'], [3, 'old'], [4, 'old'], [5, 'old'], [6, 'old'], [7, 'old']),
            ],
            fresh: true,
            marks: [
              ...block(0, 8),
              { row: 0, from: 0, to: 7, tone: 'purple', style: 'ring' },
              today(2, 9),
              { row: 1, from: 2, to: 7, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'block', value: '[0, 8)', tone: 'purple' },
              { label: 'overlap', value: '6', tone: 'red' },
              { label: 'new', value: '7 − 6 = 1', tone: 'green' },
              { label: 'merged', value: '[0, 9)', tone: 'purple' },
            ],
          },
          {
            hint: 'The block grows to [0, 9). Thursday: 1 new plank, plank 8.',
            values: [
              row(),
              row(
                [2, 'old'],
                [3, 'old'],
                [4, 'old'],
                [5, 'old'],
                [6, 'old'],
                [7, 'old'],
                [8, 'new'],
              ),
            ],
            marks: [
              ...block(0, 9),
              today(2, 9),
              { row: 1, from: 2, to: 7, tone: 'red', style: 'fill' },
              { row: 1, from: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'day', value: 'Thu [2, 9)', tone: 'orange' },
              { label: 'new', value: '1', tone: 'green' },
              { label: 'covered', value: '[0, 9)', tone: 'purple' },
            ],
            say: { text: 'Thursday gives 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Count each day’s new paint',
      tone: 'pink',
      body: [
        'The four days gave 3, 2, 3 and 1. Painting the fence by hand shows the same: Monday 3, Tuesday 2, Wednesday 3, Thursday 1.',
        'Check: the list ended as one block, [0, 9) — 9 planks — and 3 + 2 + 3 + 1 = 9. No plank was counted twice.',
      ],
      note: 'Answer: [3, 2, 3, 1].',
      scene: {
        kind: 'array',
        headline: 'Who painted each plank first?',
        rows: [{ label: 'fence', values: thu }],
        frames: [
          {
            hint: 'Each colour is one day. Count the boxes of each colour.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 3, tone: 'teal', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'purple', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
              { from: 8, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'Mon', value: '3', tone: 'teal' },
              { label: 'Tue', value: '2', tone: 'purple' },
              { label: 'Wed', value: '3', tone: 'orange' },
              { label: 'Thu', value: '1', tone: 'pink' },
            ],
            say: { text: 'answer: [3, 2, 3, 1]', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'Every day reads the whole list',
      tone: 'orange',
      body: [
        'Our four days read 0, 1, 2 and 1 blocks. But if the days never touch each other, the list keeps growing — and each day reads one block for every day before it.',
        'The fence’s length costs nothing extra, though: a stretch a billion planks long is still just two numbers.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Blocks read when no two days touch',
        rows: [
          { left: '4 days (ours)', right: '4 reads in all' },
          { left: '1,000 days', right: '~500,000 reads' },
          { left: '100,000 days', right: '~5 billion reads' },
        ],
        mood: 'worried',
        footer: 'Many days? The jump signs win. A huge fence? Blocks win.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'covered is the sorted block list, each block a [start, end) pair. Every day builds a fresh list, merged: blocks before today, today’s grown block, then blocks after it.',
      ],
      note: 'mergedStart and mergedEnd are today’s block, stretching to swallow every block it touches.',
      scene: {
        kind: 'code',
        code: 'func amountPainted(paint [][]int) []int {\n\tcovered := make([][2]int, 0)\n\tresult := make([]int, len(paint))\n\tfor day, segment := range paint {\n\t\tstart, end := segment[0], segment[1]\n\t\tnewArea := end - start\n\t\tmergedStart, mergedEnd := start, end\n\t\tmerged := make([][2]int, 0, len(covered)+1)\n\t\tinserted := false\n\t\tfor _, interval := range covered {\n\t\t\tif interval[1] < mergedStart {\n\t\t\t\tmerged = append(merged, interval)\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tif mergedEnd < interval[0] {\n\t\t\t\tif !inserted {\n\t\t\t\t\tmerged = append(merged, [2]int{mergedStart, mergedEnd})\n\t\t\t\t\tinserted = true\n\t\t\t\t}\n\t\t\t\tmerged = append(merged, interval)\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\toverlapStart := start\n\t\t\tif interval[0] > overlapStart {\n\t\t\t\toverlapStart = interval[0]\n\t\t\t}\n\t\t\toverlapEnd := end\n\t\t\tif interval[1] < overlapEnd {\n\t\t\t\toverlapEnd = interval[1]\n\t\t\t}\n\t\t\tif overlapStart < overlapEnd {\n\t\t\t\tnewArea -= overlapEnd - overlapStart\n\t\t\t}\n\t\t\tif interval[0] < mergedStart {\n\t\t\t\tmergedStart = interval[0]\n\t\t\t}\n\t\t\tif interval[1] > mergedEnd {\n\t\t\t\tmergedEnd = interval[1]\n\t\t\t}\n\t\t}\n\t\tif !inserted {\n\t\t\tmerged = append(merged, [2]int{mergedStart, mergedEnd})\n\t\t}\n\t\tcovered = merged\n\t\tresult[day] = newArea\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'covered := make([][2]int, 0)',
            note: 'the painted blocks, sorted',
            tone: 'purple',
            role: 'setup',
            why: 'Old paint is kept as a few long blocks, not one sign per plank, so a huge fence costs nothing extra.',
          },
          {
            match: 'result := make([]int, len(paint))',
            note: 'one count per day',
            tone: 'pink',
            role: 'setup',
            why: 'The machine hands back one number per day, so the answer list is sized to the days up front.',
          },
          {
            match: 'for day, segment := range paint {',
            note: 'one day at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Days must be handled in order: a plank is only new on the first day the roller reaches it.',
          },
          {
            match: 'start, end := segment[0], segment[1]',
            note: "today's stretch [start, end)",
            tone: 'orange',
            role: 'setup',
            why: 'The stretch includes start but stops just before end, so it covers end − start planks.',
          },
          {
            match: 'newArea := end - start',
            note: 'count the whole stretch as new',
            tone: 'green',
            role: 'setup',
            why: 'Start by assuming every plank is fresh; each overlap with old paint below is then taken away.',
          },
          {
            match: 'mergedStart, mergedEnd := start, end',
            note: "today's block, ready to grow",
            tone: 'orange',
            role: 'setup',
            why: "Today's stretch becomes a block that swallows every old block it touches, keeping the list short.",
          },
          {
            match: 'merged := make([][2]int, 0, len(covered)+1)',
            note: 'the list being rebuilt',
            tone: 'purple',
            role: 'setup',
            why: 'A fresh list is built in left-to-right order, so the blocks stay sorted without any sorting step.',
          },
          {
            match: 'inserted := false',
            note: "today's block not placed yet",
            tone: 'orange',
            role: 'setup',
            why: "Today's block must go in exactly once, at its sorted place, so a flag remembers if it is in.",
          },
          {
            match: 'for _, interval := range covered {',
            note: 'check each old block, left to right',
            tone: 'purple',
            role: 'loop',
            why: 'Every old block is read once per day — this is why the cost grows with the number of blocks.',
          },
          {
            match: 'if interval[1] < mergedStart {',
            note: 'ends before today: keep it',
            tone: 'blue',
            role: 'compare',
            why: "A block that stops before today's block cannot hold paint inside today's stretch, so it stays as is.",
          },
          {
            match: 'merged = append(merged, interval)',
            note: 'copy it over unchanged',
            tone: 'blue',
            role: 'push',
            why: 'Blocks left of today keep their place, so the new list stays sorted.',
          },
          {
            match: 'continue',
            note: 'next block',
            tone: 'blue',
            role: 'move',
            why: 'Nothing to subtract or merge, so skip the overlap work below.',
          },
          {
            match: 'if mergedEnd < interval[0] {',
            note: 'starts after today: keep it',
            tone: 'teal',
            role: 'compare',
            why: "The list is sorted, so the first block past today marks the spot where today's block belongs.",
          },
          {
            match: 'if !inserted {',
            note: "today's block not in yet?",
            tone: 'orange',
            role: 'branch',
            why: "Only the first block to the right should trigger placing today's block, or it would appear twice.",
          },
          {
            match: 'merged = append(merged, [2]int{mergedStart, mergedEnd})',
            note: "place today's block in order",
            tone: 'orange',
            role: 'push',
            why: "Today's block, already grown by every touching block, slots in before the blocks to its right.",
          },
          {
            match: 'inserted = true',
            note: 'mark it placed',
            tone: 'orange',
            role: 'update',
            why: "Later blocks on the right must not add today's block again.",
          },
          {
            match: 'merged = append(merged, interval)',
            note: 'then keep the right-side block',
            tone: 'teal',
            role: 'push',
            why: 'Blocks right of today are untouched and copied after it, still in order.',
          },
          {
            match: 'continue',
            note: 'next block',
            tone: 'teal',
            role: 'move',
            why: 'A block that does not touch today has nothing to subtract or merge.',
          },
          {
            match: 'overlapStart := start',
            note: 'overlap begins at the later start…',
            tone: 'red',
            role: 'setup',
            why: 'The shared part of two stretches starts at whichever starts later.',
          },
          {
            match: 'if interval[0] > overlapStart {',
            note: 'old block starts later?',
            tone: 'red',
            role: 'compare',
            why: "If the old block starts inside today's stretch, the overlap starts there instead.",
          },
          {
            match: 'overlapStart = interval[0]',
            note: 'overlap starts at the block',
            tone: 'red',
            role: 'update',
            why: 'Now overlapStart is the larger of the two starts.',
          },
          {
            match: 'overlapEnd := end',
            note: '…and ends at the earlier end',
            tone: 'red',
            role: 'setup',
            why: 'The shared part stops at whichever stretch ends first.',
          },
          {
            match: 'if interval[1] < overlapEnd {',
            note: 'old block ends sooner?',
            tone: 'red',
            role: 'compare',
            why: "If the old block stops inside today's stretch, the overlap stops there too.",
          },
          {
            match: 'overlapEnd = interval[1]',
            note: 'overlap ends at the block',
            tone: 'red',
            role: 'update',
            why: 'Now overlapEnd is the smaller of the two ends.',
          },
          {
            match: 'if overlapStart < overlapEnd {',
            note: "old paint inside today's stretch…",
            tone: 'red',
            role: 'compare',
            why: 'Blocks that only touch at an edge share no plank; only a real overlap holds old paint to subtract.',
          },
          {
            match: 'newArea -= overlapEnd - overlapStart',
            note: '…is not new: subtract it',
            tone: 'red',
            role: 'update',
            why: 'Old blocks never overlap each other, so each subtraction removes different planks and none is taken twice.',
          },
          {
            match: 'if interval[0] < mergedStart {',
            note: "touching: melt into today's block",
            tone: 'purple',
            role: 'compare',
            why: "A touching block becomes part of today's block, so its left edge may stretch the block left.",
          },
          {
            match: 'mergedStart = interval[0]',
            note: 'grow the block leftward',
            tone: 'purple',
            role: 'update',
            why: 'Merging keeps one block where there were two, so tomorrow reads fewer blocks.',
          },
          {
            match: 'if interval[1] > mergedEnd {',
            note: 'reaches further right?',
            tone: 'purple',
            role: 'compare',
            why: "The melted block must also cover the touching block's right part.",
          },
          {
            match: 'mergedEnd = interval[1]',
            note: 'grow the block rightward',
            tone: 'purple',
            role: 'update',
            why: "After all touching blocks, today's block spans them all — like Wednesday's [1, 4) and [5, 7) melting into [0, 8).",
          },
          {
            match: 'if !inserted {',
            note: 'no block to its right?',
            tone: 'orange',
            role: 'branch',
            why: "If no old block lies right of today, today's block was never placed — it belongs at the end.",
          },
          {
            match: 'merged = append(merged, [2]int{mergedStart, mergedEnd})',
            note: "put today's block last",
            tone: 'orange',
            role: 'push',
            why: 'Placing it at the end keeps the list sorted, since every kept block is to its left.',
          },
          {
            match: 'covered = merged',
            note: 'the new sorted list',
            tone: 'purple',
            role: 'update',
            why: "Tomorrow starts from this list, which already includes today's paint.",
          },
          {
            match: 'result[day] = newArea',
            note: "today's count of new planks",
            tone: 'pink',
            role: 'store',
            why: "What's left after subtracting all old paint is exactly the planks painted for the first time.",
          },
          {
            match: 'return result',
            note: 'gives: the counts, e.g. 3 2 3 1',
            tone: 'pink',
            role: 'result',
            why: 'One count per day, in day order, as the machine promised.',
          },
        ],
        cost: {
          time: 'each day reads the whole list → O(D²) for D days',
          space: 'at most one block per day → O(D)',
        },
      },
    },
  ],
};

export default spec;
