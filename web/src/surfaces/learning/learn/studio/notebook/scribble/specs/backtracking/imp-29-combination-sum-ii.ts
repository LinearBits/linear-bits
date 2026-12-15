import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: candidates = [2, 5, 2, 1, 2], target = 5 → [[1 2 2] [5]] (Go output, same order).
 * Sorted: [1, 2, 2, 2, 5]. Instrumented trace (idx = the call's start, left = target):
 *   call idx0 left5 []      take i0 (1)
 *   call idx1 left4 [1]     take i1 (2)
 *   call idx2 left2 [1 2]   take i2 (2)            (i == idx, so this twin is allowed)
 *   call idx3 left0 [1 2 2] SAVE
 *   back in idx2 [1 2]: skip twin i3; i4: 5 > 2 → stop
 *   back in idx1 [1]:   skip twins i2, i3; i4: 5 > 4 → stop
 *   back in idx0 []:    take i1 (2)
 *   call idx2 left3 [2]     take i2 (2)
 *   call idx3 left1 [2 2]   i3: 2 > 1 → stop at once
 *   back in idx2 [2]:   skip twin i3; i4: 5 > 3 → stop
 *   back in idx0 []:    skip twins i2, i3; take i4 (5) → call idx5 left0 [5] SAVE; end of list.
 * Without the twin skip the answer would be [1 2 2] three times plus [5].
 */

const sorted = [1, 2, 2, 2, 5];

type Pointers = NonNullable<ArrayFrame['pointers']>;
const at = (idx: number, i: number): Pointers =>
  idx === i
    ? [{ at: i, label: 'idx=i', tone: 'purple' }]
    : [
        { at: idx, label: 'idx', tone: 'blue' },
        { at: i, label: 'i', tone: 'purple' },
      ];

type Mark = NonNullable<ArrayFrame['marks']>[number];
const used = (from: number, to?: number): Mark =>
  to === undefined
    ? { from, tone: 'orange', style: 'fill' }
    : { from, to, tone: 'orange', style: 'fill' };
const twin = (from: number, to?: number): Mark =>
  to === undefined
    ? { from, tone: 'faint', style: 'cross' }
    : { from, to, tone: 'faint', style: 'cross' };
const tooBig = (from: number): Mark => ({ from, tone: 'red', style: 'cross' });

const chips = (left: number, found: number): NonNullable<ArrayFrame['board']> => [
  { label: 'left to pay', value: String(left), tone: 'blue' },
  { label: 'found', value: String(found), tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-29-combination-sum-ii',
  title: 'How Combination Sum II works',
  kicker: 'A handful of coins, a 5-cent sticker, and three coins that look alike',
  steps: [
    {
      id: 'story',
      label: 'Pay exactly 5',
      title: 'Pay exactly 5 cents',
      tone: 'teal',
      body: [
        'Your pocket holds five coins: **2, 5, 2, 1, 2** cents. A sticker costs exactly **5** cents, and the shop gives no change.',
        'List every different handful that adds up to 5. Each coin can be spent only once, and three 2-cent coins look the same, so 1 + 2 + 2 is written only **once**.',
      ],
      note: 'Two handfuls are the same when they hold the same numbers, whichever 2-cent coins you grabbed.',
      scene: {
        kind: 'story',
        headline: 'Which coins make exactly 5?',
        props: [
          { icon: 'coin', label: 'Five coins', sub: '2 5 2 1 2', tone: 'orange', badge: '5' },
          { icon: 'ticket', label: 'Sticker', sub: 'costs 5', tone: 'teal', badge: '5¢' },
          { icon: 'book', label: 'Every handful', sub: 'each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pay exactly', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Each coin once. No handful written twice.',
      },
    },
    {
      id: 'counts',
      label: 'Every handful?',
      title: 'Trying every handful doubles',
      tone: 'pink',
      body: [
        'Each coin is in the handful or not. Five coins make 2 × 2 × 2 × 2 × 2 = 32 handfuls to add up.',
        'Every new coin doubles that. We want to skip handfuls that are already too expensive, and handfuls we have already written.',
      ],
      note: 'Sorting the coins helps with both.',
      scene: {
        kind: 'growth',
        headline: 'How many handfuls to try?',
        rows: [
          { left: '5 coins', right: '32 handfuls' },
          { left: '10 coins', right: '1,024 handfuls' },
          { left: '20 coins', right: '1,048,576 handfuls' },
        ],
        mood: 'worried',
        footer: 'n coins → 2ⁿ handfuls.',
      },
    },
    {
      id: 'twins',
      label: 'The twin trap',
      title: 'Three 2-cent coins, one answer',
      tone: 'orange',
      body: [
        'Treat the three 2-cent coins as different coins and 1 + 2 + 2 shows up **three** times: two of the three 2s can be picked in 3 ways.',
        'The fix: [[orange|sort]] the coins so the twins sit side by side. When choosing the next coin, use only the **first** of a run of twins.',
      ],
      note: 'Checked: without the twin rule the answer is [1 2 2] three times, plus [5].',
      scene: {
        kind: 'cards',
        headline: 'Same handful, three times?',
        cards: [
          {
            title: 'Twins apart',
            lines: ['1 + 2 + 2 (2s #1, #2)', '1 + 2 + 2 (2s #1, #3)', '1 + 2 + 2 (2s #2, #3)'],
            value: '3 times',
            tone: 'red',
            icon: 'coin',
          },
          {
            title: 'First twin only',
            lines: ['sort: 1 2 2 2 5', 'each choice: one 2', '1 + 2 + 2 just once'],
            value: 'once',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'Two rules',
      title: 'Sort, then two rules',
      tone: 'blue',
      body: [
        'Each step picks the next coin from spot [[blue|idx]] onward. Rule 1: skip a coin equal to the one just before it, unless it is the first coin tried at this step.',
        'Rule 2: the coins are sorted, so once a coin costs more than what is [[blue|left to pay]], every later coin does too. Stop.',
      ],
      note: 'Rule 1 still lets one handful hold two 2s: the second 2 is picked at a deeper step.',
      scene: {
        kind: 'array',
        headline: 'Line the coins up',
        rows: [{ label: 'coins', values: [2, 5, 2, 1, 2] }],
        frames: [
          {
            hint: 'The coins as they came out of the pocket.',
          },
          {
            hint: 'Sorted: 1 2 2 2 5. The three twins now sit side by side.',
            values: [sorted],
            fresh: true,
            marks: [{ from: 1, to: 3, tone: 'orange', style: 'bracket' }],
          },
          {
            hint: 'Rule 1, choosing the first coin: the 2 at spot 1 is tried, the 2s at spots 2, 3 skipped.',
            pointers: [{ at: 0, label: 'idx', tone: 'blue' }],
            marks: [{ from: 1, tone: 'orange', style: 'ring' }, twin(2, 3)],
          },
          {
            hint: 'Rule 2: with 2 left to pay, the 5 is too much. Stop the loop there.',
            marks: [tooBig(4)],
            board: [{ label: 'left to pay', value: '2', tone: 'blue' }],
            say: { text: 'sorted: everything after 5 is bigger too', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Pick the coins',
      title: 'Pick, go deeper, put back',
      tone: 'green',
      body: [
        '[[orange|Shaded]] coins are in the hand. [[blue|idx]] is where this step starts looking, [[purple|i]] is the coin it is trying. Faint crosses are skipped twins, red crosses mean “too much, stop”.',
        'When nothing is left to pay, save the hand. Then put the last coin back and try the next one.',
      ],
      note: 'Going back up a step undoes one pick. The hand on the strip shrinks by one coin.',
      scene: {
        kind: 'array',
        headline: 'Sorted coins: 1 2 2 2 5',
        rows: [{ label: 'coins', values: sorted }],
        frames: [
          {
            hint: 'Start: an empty hand, 5 left to pay. Look from spot 0.',
            pointers: [{ at: 0, label: 'idx', tone: 'blue' }],
            strip: { label: 'hand', items: [] },
            board: chips(5, 0),
          },
          {
            hint: 'Take the 1 → hand [1], 4 left. The next step looks from spot 1.',
            pointers: at(0, 0),
            marks: [used(0)],
            strip: { label: 'hand', items: ['1'] },
            board: chips(4, 0),
          },
          {
            hint: 'Take the 2 at spot 1 → [1, 2], 2 left. The next step looks from spot 2.',
            pointers: at(1, 1),
            marks: [used(0, 1)],
            strip: { label: 'hand', items: ['1', '2'] },
            board: chips(2, 0),
          },
          {
            hint: 'The 2 at spot 2 is a twin, but the first try of this step: allowed. 0 left: save!',
            pointers: at(2, 2),
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            strip: { label: 'hand', items: ['1', '2', '2'] },
            board: chips(0, 1),
            say: { text: 'saved [1 2 2]', tone: 'green' },
          },
          {
            hint: 'Put that 2 back. Spot 3 is a twin of spot 2: skip. The 5 is more than 2: stop.',
            pointers: at(2, 4),
            marks: [used(0, 1), twin(3), tooBig(4)],
            strip: { label: 'hand', items: ['1', '2'] },
            board: chips(2, 1),
          },
          {
            hint: 'Put the 2 back, hand [1]. Spots 2 and 3 are twins of spot 1: skip. 5 > 4: stop.',
            pointers: at(1, 4),
            marks: [used(0), twin(2, 3), tooBig(4)],
            strip: { label: 'hand', items: ['1'] },
            board: chips(4, 1),
          },
          {
            hint: 'Put the 1 back. The first step tries spot 1: hand [2], 3 left.',
            pointers: at(0, 1),
            marks: [used(1)],
            strip: { label: 'hand', items: ['2'] },
            board: chips(3, 1),
          },
          {
            hint: 'Take the 2 at spot 2 → [2, 2], 1 left. Next coin is a 2, more than 1: dead end.',
            pointers: at(2, 2),
            marks: [used(1, 2), tooBig(3)],
            strip: { label: 'hand', items: ['2', '2'] },
            board: chips(1, 1),
          },
          {
            hint: 'Back to hand [2]. Spot 3 is a twin: skip. The 5 is more than 3: stop.',
            pointers: at(2, 4),
            marks: [used(1), twin(3), tooBig(4)],
            strip: { label: 'hand', items: ['2'] },
            board: chips(3, 1),
          },
          {
            hint: 'Back to the empty hand. Spots 2, 3 are twins: skip. Take the 5: 0 left, save!',
            pointers: at(0, 4),
            marks: [twin(2, 3), { from: 4, tone: 'green', style: 'done' }],
            strip: { label: 'hand', items: ['5'] },
            board: chips(0, 2),
            say: { text: 'saved [5]', tone: 'green' },
          },
          {
            hint: 'No coin after the 5. The first step is finished: 2 handfuls found.',
            strip: { label: 'hand', items: [] },
            board: [
              { label: 'found', value: '2', tone: 'green' },
              { label: 'answer', value: '[1 2 2] [5]', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The whole search as a tree',
      tone: 'pink',
      body: [
        'Every step of the walk is one node. The tag is what is still **left to pay**. Two leaves reach [[green|0]]: those are the answers.',
        'Skipped twins never even become nodes. That is where the repeats would have come from.',
      ],
      note: 'Answer: [1 2 2] and [5]. Any order is allowed.',
      scene: {
        kind: 'graph',
        headline: 'Every step, with what is left to pay',
        directed: true,
        nodes: [
          { id: '{}', x: 50, y: 5 },
          { id: '1', x: 20, y: 35 },
          { id: '2', x: 50, y: 35 },
          { id: '5', x: 80, y: 35 },
          { id: '12', x: 20, y: 65 },
          { id: '22', x: 50, y: 65 },
          { id: '122', x: 20, y: 95 },
        ],
        edges: [
          { from: '{}', to: '1' },
          { from: '{}', to: '2' },
          { from: '{}', to: '5' },
          { from: '1', to: '12' },
          { from: '2', to: '22' },
          { from: '12', to: '122' },
        ],
        frames: [
          {
            hint: 'Green leaves paid exactly. {2, 2} has 1 left and no coin small enough.',
            nodes: { '122': 'done', '5': 'done', '22': 'dim' },
            tags: { '{}': '5', '1': '4', '2': '3', '5': '0', '12': '2', '22': '1', '122': '0' },
            edges: [
              { from: '{}', to: '1', tone: 'green', style: 'bold' },
              { from: '1', to: '12', tone: 'green', style: 'bold' },
              { from: '12', to: '122', tone: 'green', style: 'bold' },
              { from: '{}', to: '5', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'answer 1', value: '1 + 2 + 2', tone: 'green' },
              { label: 'answer 2', value: '5', tone: 'green' },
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
        'btCombSum is one step of the walk. target is what is left to pay, idx is where it starts looking, and path is the hand.',
      ],
      note: 'The loop’s own test, target >= a[i], is rule 2. So target < 0 is only a safety net.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\nfunc combinationSumK(a []int, target int) [][]int {\n\tsorted := make([]int, len(a))\n\tcopy(sorted, a)\n\tsort.Ints(sorted)\n\tres := make([][]int, 0)\n\tbtCombSum(sorted, 0, target, []int{}, &res)\n\treturn res\n}\n\nfunc btCombSum(a []int, idx, target int, path []int, res *[][]int) {\n\tif target < 0 {\n\t\treturn\n\t}\n\tif target == 0 {\n\t\trow := make([]int, len(path))\n\t\tcopy(row, path)\n\t\t*res = append(*res, row)\n\t\treturn\n\t}\n\tfor i := idx; i < len(a) && target >= a[i]; i++ {\n\t\tif i > idx && a[i] == a[i-1] {\n\t\t\tcontinue\n\t\t}\n\t\tbtCombSum(a, i+1, target-a[i], append(path, a[i]), res)\n\t}\n}\n',
        notes: [
          {
            match: 'sorted := make([]int, len(a))',
            note: 'a spare pocket for the coins',
            tone: 'blue',
            role: 'setup',
            why: "We sort a copy so the caller's coins [2 5 2 1 2] stay in their original order.",
          },
          {
            match: 'copy(sorted, a)',
            note: 'pour the coins into it',
            tone: 'blue',
            role: 'store',
            why: 'Fills the spare slice with the same five coins before sorting them.',
          },
          {
            match: 'sort.Ints(sorted)',
            note: 'twins side by side',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted [1 2 2 2 5] puts the three 2s together, so rule 1 can spot a twin, and rule 2 can stop at the first coin too big.',
          },
          {
            match: 'res := make([][]int, 0)',
            note: 'an empty list of handfuls',
            tone: 'green',
            role: 'setup',
            why: 'Every handful that pays exactly 5 gets added here; it stays empty if nothing fits.',
          },
          {
            match: 'btCombSum(sorted, 0, target, []int{}, &res)',
            note: 'start: empty hand, 5 left to pay',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the search tree: look from coin 0, with the full 5 cents still to pay.',
          },
          {
            match: 'return res',
            note: '[[1 2 2] [5]]',
            tone: 'green',
            role: 'result',
            why: 'After the whole tree is walked, only the two leaves that reached 0 were saved: [1 2 2] and [5].',
          },
          {
            match: 'if target < 0 {',
            note: 'overpaid (rule 2 stops this first)',
            tone: 'teal',
            role: 'guard',
            why: 'A safety net: the loop already refuses coins bigger than what is left, so on this example the target never goes below 0.',
          },
          {
            match: 'return',
            note: 'too much: give up this hand',
            tone: 'teal',
            role: 'guard',
            why: 'An overpaid hand can never come back to exactly 5, so there is nothing to explore below it.',
          },
          {
            match: 'if target == 0 {',
            note: 'paid exactly: save a copy',
            tone: 'green',
            role: 'guard',
            why: 'Left to pay is 0, so the hand is an answer leaf. Adding any coin would overpay.',
          },
          {
            match: 'row := make([]int, len(path))',
            note: 'a fresh row for this hand',
            tone: 'green',
            role: 'setup',
            why: "path's memory is reused by the next try, so the saved hand needs its own slice.",
          },
          {
            match: 'copy(row, path)',
            note: 'copy the coins in the hand',
            tone: 'green',
            role: 'store',
            why: 'Freezes the hand as it is now, like [1 2 2], before the walk puts coins back.',
          },
          {
            match: '*res = append(*res, row)',
            note: 'add the handful to the answer',
            tone: 'green',
            role: 'push',
            why: 'One of the two green 0 leaves in the tree: this hand pays exactly 5 cents.',
          },
          {
            match: 'return',
            note: 'done here, go back up',
            tone: 'green',
            role: 'guard',
            why: 'Any more coins would overpay, so this call ends and the parent tries its next coin.',
          },
          {
            match: 'for i := idx; i < len(a) && target >= a[i]; i++ {',
            note: 'rule 2: coin too big? stop',
            tone: 'red',
            role: 'loop',
            why: 'Coins are sorted, so once one costs more than what is left, every later coin does too. That red cross ends the whole loop.',
          },
          {
            match: 'if i > idx && a[i] == a[i-1] {',
            note: 'rule 1: skip a later twin',
            tone: 'orange',
            role: 'compare',
            why: 'The first 2 tried at this step already explored every hand that starts with a 2 here. A twin after it would only repeat them.',
          },
          {
            match: 'continue',
            note: 'faint cross: try the next coin',
            tone: 'orange',
            role: 'guard',
            why: 'Skipping the twin is what stops [1 2 2] from being written three times.',
          },
          {
            match: 'btCombSum(a, i+1, target-a[i], append(path, a[i]), res)',
            note: 'spend coin i; look only after it',
            tone: 'purple',
            role: 'recurse',
            why: 'Each coin can be spent once, so the deeper step starts at i+1 with a[i] less to pay.',
          },
        ],
        cost: {
          time: 'sort, then at most 2ⁿ hands, n to copy each → O(n · 2ⁿ)',
          space: 'the path and n nested calls → O(n), plus the answer',
        },
      },
    },
  ],
};

export default spec;
