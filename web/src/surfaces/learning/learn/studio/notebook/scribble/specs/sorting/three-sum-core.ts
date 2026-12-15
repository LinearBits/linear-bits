import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: cards [-1, 0, 1, 2, -1, -4] → sorted [-4, -1, -1, 0, 1, 2] →
 * [[-1, -1, 2], [-1, 0, 1]]. Trace from the catalog solution:
 *   i=0 (−4): l 1→2→3→4 (sums −3, −3, −2, −1, all too small), l meets r.
 *   i=1 (−1): l=2 r=5 sum 0 → found; l=3 r=4 sum 0 → found; l=4 r=3, stop.
 *   i=2 (−1): same as the card before → skip.
 *   i=3 (0):  l=4 r=5 sum 3, too big → r=4, l meets r.
 * Duplicate walk: [-2, 0, 0, 2, 2] → [[-2, 0, 2]]:
 *   i=0: l=1 r=4 sum 0 → found; l=2 r=3, l=2 is another 0 → l=3, l meets r.
 *   i=1 (0): l=2 r=4 sum 2 → r=3, sum 2 → r=2, stop.  i=2 (0): skip.
 */

const sorted = [-4, -1, -1, 0, 1, 2];
const dupes = [-2, 0, 0, 2, 2];

const fingers = (i: number, l: number, r: number): NonNullable<ArrayFrame['pointers']> => [
  { at: i, label: 'i', tone: 'purple' },
  { at: l, label: 'l', tone: 'blue' },
  { at: r, label: 'r', tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'three-sum-core',
  title: 'How 3Sum works',
  kicker: 'A robot on a number line, six step cards, and two fingers that squeeze',
  steps: [
    {
      id: 'story',
      label: 'Back home',
      title: 'Three cards that bring you home',
      tone: 'teal',
      body: [
        'A robot stands on a number line at **0**, its home. Each card is a move: **+2** means two steps forward, **−4** means four steps back, **0** means stay put.',
        'Your cards: −1, 0, 1, 2, −1, −4. Find **every** set of three cards that takes the robot exactly back home. Their numbers add up to 0.',
      ],
      note: 'Each card can be used once per set. Two sets with the same numbers count only once. No set works? The answer is an empty list.',
      scene: {
        kind: 'story',
        headline: 'Which three cards add up to 0?',
        props: [
          { icon: 'robot', label: 'Robot', sub: 'starts at 0', tone: 'teal' },
          { icon: 'cards', label: 'Six cards', sub: '−1 0 1 2 −1 −4', tone: 'orange', badge: '6' },
          { icon: 'house', label: 'Home again', sub: 'sum = 0', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'play 3 cards', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Example: −1 + 0 + 1 = 0, back home!',
      },
    },
    {
      id: 'every-trio',
      label: 'Try every trio?',
      title: 'Trying every three is slow',
      tone: 'pink',
      body: [
        'The first idea: pick three cards in every possible way and add them up.',
        'Six cards give 20 sets of three. But that number grows really fast. Double the cards and the work goes up about **eight times**.',
      ],
      note: 'A game with 1,000 cards would need over 166 million sums.',
      scene: {
        kind: 'growth',
        headline: 'How many sets of three?',
        rows: [
          { left: '6 cards', right: '20 sets' },
          { left: '100 cards', right: '161,700 sets' },
          { left: '1,000 cards', right: '166 million sets' },
        ],
        mood: 'worried',
        footer: 'And the same answer can show up twice. Look next.',
      },
    },
    {
      id: 'twins',
      label: 'The twin trap',
      title: 'Two −1 cards, one answer',
      tone: 'orange',
      body: [
        'There are **two** −1 cards. Trying every set finds −1, 0, 1 with the first −1, and then again with the second −1.',
        'But the answer wants each set of numbers only [[orange|once]]. We need a way that never writes the same set twice.',
      ],
      note: 'Same numbers = same answer, even if they came from different cards.',
      scene: {
        kind: 'cards',
        headline: 'Same numbers, written twice?',
        cards: [
          {
            title: 'Every trio',
            lines: ['−1 0 1 (first −1)', '−1 0 1 (second −1)', 'written twice!'],
            value: 'oops',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Wanted',
            lines: ['−1 0 1', 'written once', 'twins are skipped'],
            value: 'once',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Sorting the cards fixes both problems at once.',
      },
    },
    {
      id: 'sort',
      label: 'Sort the cards',
      title: 'Line the cards up in order',
      tone: 'blue',
      body: [
        'First, sort: smallest on the left, biggest on the right. Now the two −1 cards sit **side by side**, so a twin is easy to spot: it matches its left neighbour.',
        'Then hold one card with finger [[purple|i]]. The other two must add up to the opposite of it. Hunt for them with two fingers: [[blue|l]] just right of i, [[orange|r]] at the far end.',
      ],
      note: 'Holding −4 means the other two must make +4.',
      scene: {
        kind: 'array',
        headline: 'Sorted, with three fingers',
        rows: [{ label: 'cards', values: [-1, 0, 1, 2, -1, -4] }],
        frames: [
          {
            hint: 'The cards as they came.',
          },
          {
            hint: 'Sorted: −4, −1, −1, 0, 1, 2. The two −1 cards are now neighbours.',
            values: [sorted],
            fresh: true,
            marks: [{ from: 1, to: 2, tone: 'orange', style: 'bracket' }],
          },
          {
            hint: 'i holds the first card. l starts next to it, r at the far end.',
            pointers: fingers(0, 1, 5),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
          },
        ],
      },
    },
    {
      id: 'squeeze',
      label: 'The squeeze rule',
      title: 'Too small? Too big? Move one finger',
      tone: 'purple',
      body: [
        'Add the three cards. If the sum is [[blue|too small]], move **l** right: the cards get bigger that way.',
        'If the sum is [[orange|too big]], move **r** left: the cards get smaller that way. If it is exactly 0, write the set down and move both.',
      ],
      note: 'Because the cards are sorted, each move tells you something. No guessing needed.',
      scene: {
        kind: 'cards',
        headline: 'Each sum tells you which finger moves',
        cards: [
          {
            title: 'Too small',
            lines: ['sum below 0', 'want bigger ones', 'move l right →'],
            value: 'l →',
            tone: 'blue',
          },
          {
            title: 'Exactly 0',
            lines: ['home! write it', 'down, then move', 'both fingers'],
            value: '✓',
            tone: 'green',
          },
          {
            title: 'Too big',
            lines: ['sum above 0', 'want smaller ones', '← move r left'],
            value: '← r',
            tone: 'orange',
          },
        ],
        footer: 'When l and r meet, this i is done. Move i one step.',
      },
    },
    {
      id: 'walk',
      label: 'Squeeze it',
      title: 'Find every set of three',
      tone: 'green',
      body: [
        'Press play. Finger [[purple|i]] holds one card at a time. For each one, [[blue|l]] and [[orange|r]] squeeze toward each other.',
        'Watch i skip the second −1. It would find exactly the same sets as the first −1.',
      ],
      note: 'i stops two cards before the end: it needs room for l and r.',
      scene: {
        kind: 'array',
        headline: 'Sorted cards, sum must be 0',
        rows: [{ label: 'cards', values: sorted }],
        frames: [
          {
            hint: 'Hold −4. −4 + −1 + 2 = −3: too small. Move l right.',
            pointers: fingers(0, 1, 5),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '−3', tone: 'blue' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'Another −1: still −3. Too small. Move l right.',
            pointers: fingers(0, 2, 5),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '−3', tone: 'blue' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: '−4 + 0 + 2 = −2. Still too small. Move l right.',
            pointers: fingers(0, 3, 5),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '−2', tone: 'blue' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: '−4 + 1 + 2 = −1. Too small again. l moves right and meets r: −4 is done.',
            pointers: fingers(0, 4, 5),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '−1', tone: 'blue' },
              { label: 'found', value: '0 sets' },
            ],
            say: { text: 'even the two biggest cards can’t lift −4 to 0', tone: 'faint' },
          },
          {
            hint: 'Hold the first −1. −1 + −1 + 2 = 0. Home! Write down −1, −1, 2.',
            pointers: fingers(1, 2, 5),
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '0', tone: 'green' },
              { label: 'found', value: '1 set', tone: 'green' },
            ],
            say: { text: '−1, −1, 2 ✓', tone: 'green' },
          },
          {
            hint: 'Both fingers move in. −1 + 0 + 1 = 0. Home! Then they cross, so −1 is done.',
            pointers: fingers(1, 3, 4),
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'green', style: 'ring' },
              { from: 3, to: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '0', tone: 'green' },
              { label: 'found', value: '2 sets', tone: 'green' },
            ],
            say: { text: '−1, 0, 1 ✓', tone: 'green' },
          },
          {
            hint: 'i moves to the second −1. It matches its left neighbour, so skip it.',
            pointers: [{ at: 2, label: 'i', tone: 'purple' }],
            marks: [{ from: 2, tone: 'red', style: 'cross' }],
            hops: [{ from: 2, to: 1, tone: 'red', label: 'twin!' }],
            board: [{ label: 'found', value: '2 sets', tone: 'green' }],
            say: { text: 'a twin would find the same sets again', tone: 'red' },
          },
          {
            hint: 'Hold 0. 0 + 1 + 2 = 3: too big. Move r left. It meets l: 0 is done.',
            pointers: fingers(3, 4, 5),
            marks: [{ from: 3, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '3', tone: 'orange' },
              { label: 'found', value: '2 sets', tone: 'green' },
            ],
          },
          {
            hint: 'Only 1 and 2 are left. That is two cards, and a set needs three. Stop.',
            marks: [{ from: 4, to: 5, tone: 'faint', style: 'bracket' }],
            board: [{ label: 'found', value: '2 sets', tone: 'green' }],
            say: { text: 'answer: [−1, −1, 2] and [−1, 0, 1]', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'twins-after',
      label: 'More twins',
      title: 'Skip twins after a find, too',
      tone: 'orange',
      body: [
        'Twins can also hide where **l** and **r** land. New cards: −2, 0, 0, 2, 2.',
        'After a find, l keeps stepping right while it sits on the same number as before. r does the same going left. So −2, 0, 2 is written only once.',
      ],
      note: 'i skips twins at the start of a round; l and r skip twins after a find.',
      scene: {
        kind: 'array',
        headline: 'Cards −2, 0, 0, 2, 2 (sorted)',
        rows: [{ label: 'cards', values: dupes }],
        frames: [
          {
            hint: 'Hold −2. −2 + 0 + 2 = 0. Home! Write down −2, 0, 2.',
            pointers: fingers(0, 1, 4),
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 0, to: 1, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '0', tone: 'green' },
              { label: 'found', value: '1 set', tone: 'green' },
            ],
          },
          {
            hint: 'Both move in. l lands on another 0, a twin, so l steps again and meets r.',
            pointers: [
              { at: 0, label: 'i', tone: 'purple' },
              { at: 3, label: 'l = r', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 2, to: 3, tone: 'blue', label: 'skip twin' }],
            board: [{ label: 'found', value: '1 set', tone: 'green' }],
            say: { text: 'without the skip: −2, 0, 2 again', tone: 'red' },
          },
          {
            hint: 'Hold 0. 0 + 0 + 2 = 2: too big. Move r left.',
            pointers: fingers(1, 2, 4),
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '2', tone: 'orange' },
              { label: 'found', value: '1 set', tone: 'green' },
            ],
          },
          {
            hint: '0 + 0 + 2 = 2 again. Too big. r moves left and meets l: 0 is done.',
            pointers: fingers(1, 2, 3),
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'sum', value: '2', tone: 'orange' },
              { label: 'found', value: '1 set', tone: 'green' },
            ],
          },
          {
            hint: 'i moves to the second 0: a twin of its left neighbour. Skip it. Done!',
            pointers: [{ at: 2, label: 'i', tone: 'purple' }],
            marks: [{ from: 2, tone: 'red', style: 'cross' }],
            hops: [{ from: 2, to: 1, tone: 'red', label: 'twin!' }],
            board: [{ label: 'found', value: '1 set', tone: 'green' }],
            say: { text: 'answer: [−2, 0, 2], written once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two ways home',
      tone: 'pink',
      body: [
        'For −1, 0, 1, 2, −1, −4 the robot gets home with **−1, −1, 2** or with **−1, 0, 1**.',
        'Each set is written once, even though there were two −1 cards. And the fingers checked only **7** sums, not all 20.',
      ],
      note: 'Answer: (−1, −1, 2) and (−1, 0, 1).',
      scene: {
        kind: 'array',
        headline: 'The two sets that add up to 0',
        showIndex: false,
        rows: [
          { label: 'set 1', values: [-1, -1, 2] },
          { label: 'set 2', values: [-1, 0, 1] },
        ],
        frames: [
          {
            hint: '−1 + −1 + 2 = 0 and −1 + 0 + 1 = 0.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'sets', value: '2', tone: 'green' },
              { label: 'sums tried', value: '7 of 20' },
            ],
            say: { text: 'both bring the robot back to 0 ✓', tone: 'green' },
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
        'sort.Ints lines the cards up. The outer loop is finger i; the inner loop is the squeeze of l and r. The three twin checks skip twins for i, l and r.',
      ],
      note: 'res is a slice of sets; each set is a slice of three numbers.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc threeSum(nums []int) [][]int {\n\tsort.Ints(nums)\n\tres := [][]int{}\n\tn := len(nums)\n\tfor i := 0; i < n-2; i++ {\n\t\tif i > 0 && nums[i] == nums[i-1] {\n\t\t\tcontinue\n\t\t}\n\t\tl, r := i+1, n-1\n\t\tfor l < r {\n\t\t\tsum := nums[i] + nums[l] + nums[r]\n\t\t\tif sum == 0 {\n\t\t\t\tres = append(res, []int{nums[i], nums[l], nums[r]})\n\t\t\t\tl++\n\t\t\t\tr--\n\t\t\t\tfor l < r && nums[l] == nums[l-1] {\n\t\t\t\t\tl++\n\t\t\t\t}\n\t\t\t\tfor l < r && nums[r] == nums[r+1] {\n\t\t\t\t\tr--\n\t\t\t\t}\n\t\t\t} else if sum < 0 {\n\t\t\t\tl++\n\t\t\t} else {\n\t\t\t\tr--\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'sort.Ints(nums)',
            note: 'line the cards up, smallest first',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted cards put twins side by side and let two fingers squeeze.',
          },
          {
            match: 'res := [][]int{}',
            note: 'the answer list',
            tone: 'green',
            role: 'setup',
            why: 'Empty, not nil, so “no sets” still prints as [].',
          },
          {
            match: 'n := len(nums)',
            note: 'six cards',
            tone: 'teal',
            role: 'setup',
            why: 'The fingers are bounded by n.',
          },
          {
            match: 'for i := 0; i < n-2',
            note: 'finger i, leaving room for l and r',
            tone: 'purple',
            role: 'loop',
            why: 'i holds one card; the other two must add up to its opposite.',
          },
          {
            match: 'nums[i] == nums[i-1]',
            note: 'a twin of the last i: skip it',
            tone: 'red',
            role: 'compare',
            why: 'The second −1 would find exactly the same sets as the first.',
          },
          {
            match: 'continue',
            note: 'skip this card',
            tone: 'red',
            role: 'guard',
            why: 'Skipping twins keeps every set written once.',
          },
          {
            match: 'l, r := i+1, n-1',
            note: 'l next to i, r at the far end',
            tone: 'blue',
            role: 'setup',
            why: 'The smallest and biggest cards left give the widest range of sums.',
          },
          {
            match: 'for l < r',
            note: 'squeeze until the fingers meet',
            tone: 'purple',
            role: 'loop',
            why: 'Each step moves one finger, so each i costs one walk.',
          },
          {
            match: 'sum := nums[i]',
            note: 'add the three cards under the fingers',
            tone: 'green',
            role: 'setup',
            why: 'The total decides the move: 0 is home, below 0 needs a bigger card from l, above 0 a smaller one from r.',
          },
          {
            match: 'if sum == 0',
            note: 'back home?',
            tone: 'green',
            role: 'compare',
            why: '−1 + −1 + 2 = 0 and −1 + 0 + 1 = 0.',
          },
          {
            match: 'res = append',
            note: 'home! write the set down',
            tone: 'green',
            role: 'push',
            why: 'The cards are sorted, so the set comes out in order.',
          },
          {
            match: 'l++',
            note: 'move both fingers in',
            tone: 'blue',
            role: 'move',
            why: 'Both cards are used; moving just one would need a twin to match.',
          },
          {
            match: 'r--',
            note: '…from both sides',
            tone: 'orange',
            role: 'move',
            why: 'Squeeze in from the right too.',
          },
          {
            match: 'nums[l] == nums[l-1]',
            note: 'l skips twins after a find',
            tone: 'red',
            role: 'loop',
            why: 'Landing on the same number would write the same set again.',
          },
          {
            match: 'l++',
            note: 'next different card',
            tone: 'blue',
            role: 'move',
            why: 'Step past the twin.',
          },
          {
            match: 'nums[r] == nums[r+1]',
            note: 'r skips twins after a find',
            tone: 'red',
            role: 'loop',
            why: 'Same idea for r, going left.',
          },
          {
            match: 'r--',
            note: 'next different card',
            tone: 'orange',
            role: 'move',
            why: 'Step past the twin.',
          },
          {
            match: 'else if sum < 0',
            note: 'too small: move l right',
            tone: 'blue',
            role: 'compare',
            why: 'Cards get bigger to the right, so only l can raise the sum.',
          },
          {
            match: 'l++',
            note: 'a bigger card for l',
            tone: 'blue',
            role: 'move',
            why: 'With i = −4, l walks right four times and never reaches 0.',
          },
          {
            match: '} else {',
            note: 'too big: move r left',
            tone: 'orange',
            role: 'branch',
            why: 'Cards get smaller to the left, so r lowers the sum.',
          },
          {
            match: 'r--',
            note: 'a smaller card for r',
            tone: 'orange',
            role: 'move',
            why: 'Step r one card left.',
          },
          {
            match: 'return res',
            note: 'every way home',
            tone: 'pink',
            role: 'result',
            why: '[−1, −1, 2] and [−1, 0, 1], each once.',
          },
        ],
        cost: {
          time: 'sort, then one squeeze per i → O(n²)',
          space: 'only the fingers, besides the answer → O(1) extra',
        },
      },
    },
  ],
};

export default spec;
