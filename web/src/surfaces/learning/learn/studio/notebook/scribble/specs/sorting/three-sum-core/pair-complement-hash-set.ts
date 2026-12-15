import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: cards [-1, 0, 1, 2, -1, -4] → sorted [-4, -1, -1, 0, 1, 2] →
 * [[-1, -1, 2], [-1, 0, 1]] (the reference example). Instrumented Go trace
 * (need = −first − third; the notebook holds the cards the third finger passed):
 *   first=0 (−4): third −1 need 5 · −1 need 5 · 0 need 4 · 1 need 3 · 2 need 2 → nothing
 *   first=1 (−1): third −1 need 2 · 0 need 1 · 1 need 0 ✓ (−1, 0, 1) · 2 need −1 ✓ (−1, −1, 2)
 *   first=2 (−1): twin of the card before → skip
 *   first=3 (0): third 1 need −1 · 2 need −2 → nothing
 *   first=4 (1): third 2 need −3 → nothing.  first=5 (2): no cards to its right.
 *   found order [[-1 0 1] [-1 -1 2]] → sorted [[-1 -1 2] [-1 0 1]]. 12 notebook looks.
 * Repeat walk: [-2, 0, 0, 2, 2] → [[-2, 0, 2]]:
 *   first=0 (−2): 0 need 2 · 0 need 2 · 2 need 0 ✓ new · 2 need 0 ✓ already found → skip
 *   first=1 (0): 0 need 0 (notebook empty) · 2 need −2 · 2 need −2 → nothing
 *   first=2 (0): twin, skip · first=3 (2): 2 need −4 · first=4 (2): twin, skip
 */

const sorted = [-4, -1, -1, 0, 1, 2];
const dupes = [-2, 0, 0, 2, 2];

const hands = (first: number, third?: number): NonNullable<ArrayFrame['pointers']> =>
  third === undefined
    ? [{ at: first, label: 'first', tone: 'purple' }]
    : [
        { at: first, label: 'first', tone: 'purple' },
        { at: third, label: 'third', tone: 'orange' },
      ];

const spec: ScribbleSpec = {
  itemId: 'three-sum-core',
  solution: {
    approachId: 'pair-complement-hash-set',
    label: 'Pair complement hash set',
    file: 'variants/pair-complement-hash-set.go',
  },
  title: '3Sum with a seen-cards notebook',
  kicker: 'Hold one card, walk another, and ask a notebook for the missing middle card',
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
        footer: 'This time: hold one card, and note the cards you pass.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Squeeze, or look it up?',
      tone: 'pink',
      body: [
        'The main way sorts, holds one card with finger i, and [[blue|squeezes]] two more fingers l and r toward each other until the three cards add up to 0.',
        'This way also sorts and holds a first card. Then a [[orange|third]] finger walks right, and the middle card is looked up in a [[green|notebook]] of the cards it has already passed.',
      ],
      note: 'Both take about n² steps. The notebook costs extra memory, a found list throws out repeated sets, and the K sets found are sorted at the end.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the trios',
        cards: [
          {
            title: 'Squeeze',
            lines: ['sort, hold card i', 'squeeze l and r inward', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Seen notebook',
            lines: ['hold the first card', 'note each card you pass', 'look up the missing one'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the notebook. Sorting the sets adds K log K.',
      },
    },
    {
      id: 'key-idea',
      label: 'The forced card',
      title: 'Two cards decide the third',
      tone: 'orange',
      body: [
        'Once the [[purple|first]] and the [[orange|third]] card are picked, the middle card has no choice: it must be **0 − first − third**. That number is the complement.',
        'So no squeezing: just ask the [[green|notebook]] whether a card with that number was passed on the way.',
      ],
      note: 'The notebook only holds cards between first and third, so the set always comes out smallest first.',
      scene: {
        kind: 'array',
        headline: 'Holding −1, the third card is 1',
        rows: [{ label: 'sorted', values: sorted }],
        frames: [
          {
            hint: 'first is −1, third is 1. The middle card must be −(−1) − 1 = 0.',
            pointers: hands(1, 4),
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'need', value: '−(−1) − 1 = 0', tone: 'orange' }],
          },
          {
            hint: 'The notebook holds the cards passed: −1 and 0. There is a 0, so −1, 0, 1 works!',
            pointers: hands(1, 4),
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['−1', '0'] },
            board: [{ label: 'need', value: '0: in the notebook', tone: 'green' }],
            say: { text: '−1 + 0 + 1 = 0 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'hold-minus-4',
      label: 'Hold −4',
      title: 'Hold −4 and walk the third card',
      tone: 'blue',
      body: [
        'Sort first: −4, −1, −1, 0, 1, 2. Hold −4. The [[orange|third]] finger starts just right of it and walks to the end.',
        'At each card: work out the middle card it needs, look in the notebook, then **write the card down** for the cards still to come.',
      ],
      note: 'The notebook is a set: writing −1 twice keeps just one −1.',
      scene: {
        kind: 'array',
        headline: 'first = −4, so the other two must make +4',
        rows: [{ label: 'sorted', values: sorted }],
        frames: [
          {
            hint: 'Hold −4. Its notebook starts empty.',
            pointers: hands(0),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: [] },
            board: [{ label: 'found', value: '0 sets' }],
          },
          {
            hint: 'third = −1: the middle card would be 4 + 1 = 5. Not in the notebook. Write −1 in.',
            pointers: hands(0, 1),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1'] },
            board: [
              { label: 'need', value: '5', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'third = −1 again: still needs 5. No. −1 is already written down.',
            pointers: hands(0, 2),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1'] },
            board: [
              { label: 'need', value: '5', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'third = 0: needs 4. No. Write 0 in.',
            pointers: hands(0, 3),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1', '0'] },
            board: [
              { label: 'need', value: '4', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'third = 1: needs 3. No. Write 1 in.',
            pointers: hands(0, 4),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1', '0', '1'] },
            board: [
              { label: 'need', value: '3', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'third = 2: needs 2. The notebook has −1, 0, 1: no 2. Write 2 in. −4 is done, no set.',
            pointers: hands(0, 5),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1', '0', '1', '2'] },
            board: [
              { label: 'need', value: '2', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
            say: { text: 'no two other cards make +4', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'hold-minus-1',
      label: 'Hold −1',
      title: 'Hold the first −1: two sets!',
      tone: 'green',
      body: [
        'Move first to the next card, the first −1, and start a **fresh** notebook. Now the other two must make +1.',
        'The last two looks both hit, so two sets are written down.',
      ],
      note: 'Each new first card gets its own empty notebook.',
      scene: {
        kind: 'array',
        headline: 'first = −1, so the other two must make +1',
        rows: [{ label: 'sorted', values: sorted }],
        frames: [
          {
            hint: 'Hold −1. A fresh, empty notebook.',
            pointers: hands(1),
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: [] },
            board: [{ label: 'found', value: '0 sets' }],
          },
          {
            hint: 'third = −1: needs 1 + 1 = 2. No. Write −1 in.',
            pointers: hands(1, 2),
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1'] },
            board: [
              { label: 'need', value: '2', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'third = 0: needs 1. No. Write 0 in.',
            pointers: hands(1, 3),
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['−1', '0'] },
            board: [
              { label: 'need', value: '1', tone: 'orange' },
              { label: 'found', value: '0 sets' },
            ],
          },
          {
            hint: 'third = 1: needs 0. The notebook has a 0! Write down −1, 0, 1. Then write 1 in.',
            pointers: hands(1, 4),
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['−1', '0', '1'] },
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'found', value: '1 set', tone: 'green' },
            ],
            say: { text: '−1, 0, 1 ✓', tone: 'green' },
          },
          {
            hint: 'third = 2: needs −1. The notebook has a −1! Write down −1, −1, 2. Then write 2 in.',
            pointers: hands(1, 5),
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['−1', '0', '1', '2'] },
            board: [
              { label: 'need', value: '−1', tone: 'green' },
              { label: 'found', value: '2 sets', tone: 'green' },
            ],
            say: { text: '−1, −1, 2 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'the-rest',
      label: 'The rest',
      title: 'Skip the twin, try the rest',
      tone: 'purple',
      body: [
        'The second −1 matches its left neighbour, so it is **skipped**: it would only find the same sets again.',
        'Then 0, 1 and 2 each get a turn as the first card. Their notebooks never hold the card they need.',
      ],
      note: 'first walks all the way to the end; the last cards just have little or nothing to their right.',
      scene: {
        kind: 'array',
        headline: 'The last first cards',
        rows: [{ label: 'sorted', values: sorted }],
        frames: [
          {
            hint: 'first = the second −1. Same as its left neighbour: skip it.',
            pointers: hands(2),
            marks: [{ from: 2, tone: 'red', style: 'cross' }],
            hops: [{ from: 2, to: 1, tone: 'red', label: 'twin!' }],
            board: [{ label: 'found', value: '2 sets', tone: 'green' }],
          },
          {
            hint: 'Hold 0. third = 1: needs −1, but the fresh notebook is empty. Write 1 in.',
            pointers: hands(3, 4),
            marks: [{ from: 3, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['1'] },
            board: [
              { label: 'need', value: '−1', tone: 'orange' },
              { label: 'found', value: '2 sets', tone: 'green' },
            ],
          },
          {
            hint: 'third = 2: needs −2. The notebook only has 1: no. Write 2 in. 0 is done.',
            pointers: hands(3, 5),
            marks: [{ from: 3, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['1', '2'] },
            board: [
              { label: 'need', value: '−2', tone: 'orange' },
              { label: 'found', value: '2 sets', tone: 'green' },
            ],
          },
          {
            hint: 'Hold 1. third = 2: needs −3, but the fresh notebook is empty. No. Write 2 in.',
            pointers: hands(4, 5),
            marks: [{ from: 4, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['2'] },
            board: [
              { label: 'need', value: '−3', tone: 'orange' },
              { label: 'found', value: '2 sets', tone: 'green' },
            ],
          },
          {
            hint: 'Hold 2. No cards to its right, so nothing to look up. The search is over.',
            pointers: hands(5),
            marks: [{ from: 5, tone: 'faint', style: 'fill' }],
            board: [{ label: 'found', value: '2 sets', tone: 'green' }],
            say: { text: '12 notebook looks in all', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'repeats',
      label: 'Repeated sets',
      title: 'The found list stops repeats',
      tone: 'orange',
      body: [
        'New cards: −2, 0, 0, 2, 2. Hold −2. **Both** 2s find a 0 in the notebook, so −2, 0, 2 turns up twice.',
        'A second notebook, the [[orange|found]] list, remembers every set already written down. The repeat is thrown away.',
      ],
      note: 'Skipping a twin first card is not enough here: the twins are third cards.',
      scene: {
        kind: 'array',
        headline: 'Cards −2, 0, 0, 2, 2 (sorted)',
        rows: [{ label: 'sorted', values: dupes }],
        frames: [
          {
            hint: 'Hold −2. The other two must make +2. The notebook is empty.',
            pointers: hands(0),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: [] },
            board: [{ label: 'found', value: 'none yet' }],
          },
          {
            hint: 'third = 0: needs 2. No. Write 0 in.',
            pointers: hands(0, 1),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['0'] },
            board: [
              { label: 'need', value: '2', tone: 'orange' },
              { label: 'found', value: 'none yet' },
            ],
          },
          {
            hint: 'third = the other 0: needs 2 again. No.',
            pointers: hands(0, 2),
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'seen', items: ['0'] },
            board: [
              { label: 'need', value: '2', tone: 'orange' },
              { label: 'found', value: 'none yet' },
            ],
          },
          {
            hint: 'third = 2: needs 0. Yes! −2, 0, 2 is new: write it down. Then write 2 in.',
            pointers: hands(0, 3),
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['0', '2'] },
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'found', value: '−2, 0, 2', tone: 'green' },
            ],
            say: { text: '−2, 0, 2 ✓ (new)', tone: 'green' },
          },
          {
            hint: 'third = the other 2: needs 0. Yes again, but −2, 0, 2 is already found. Skip it.',
            pointers: hands(0, 4),
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'seen', items: ['0', '2'] },
            board: [
              { label: 'need', value: '0', tone: 'orange' },
              { label: 'found', value: '−2, 0, 2', tone: 'green' },
            ],
            say: { text: 'already in the found list: thrown away', tone: 'red' },
          },
          {
            hint: 'Hold 0: the next 0 needs 0, but the notebook is still empty then. Each 2 needs −2. No.',
            pointers: hands(1),
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            board: [{ label: 'found', value: '−2, 0, 2', tone: 'green' }],
          },
          {
            hint: 'The second 0 and the second 2 are twins: skipped. Holding 2 needs −4. Done.',
            pointers: hands(3),
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'found', value: '−2, 0, 2', tone: 'green' }],
            say: { text: 'answer: [−2, 0, 2], written once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sort-sets',
      label: 'Sort the sets',
      title: 'Line the sets up at the end',
      tone: 'blue',
      body: [
        'Back to our six cards. The sets were found in the order −1, 0, 1 and then −1, −1, 2.',
        'At the end the code **sorts** the sets: compare the first numbers, and on a tie the second ones. −1 = −1, then −1 is smaller than 0.',
      ],
      note: 'This sort is the K log K part of the cost. K is tiny here: 2 sets.',
      scene: {
        kind: 'array',
        headline: 'The found sets, then sorted',
        showIndex: false,
        rows: [
          { label: 'set 1', values: [-1, 0, 1] },
          { label: 'set 2', values: [-1, -1, 2] },
        ],
        frames: [
          {
            hint: 'In the order they were found: −1, 0, 1 first.',
            marks: [
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'compare', value: '0 vs −1', tone: 'orange' }],
          },
          {
            hint: 'Sorted: −1, −1, 2 comes first, because its second number is smaller.',
            fresh: true,
            values: [
              [-1, -1, 2],
              [-1, 0, 1],
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'sets', value: '2, sorted', tone: 'green' }],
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
        'Each set is written once, even though there were two −1 cards. The notebook was asked **12** times.',
      ],
      note: 'Answer: (−1, −1, 2) and (−1, 0, 1), the same sets the squeeze finds.',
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
              { label: 'looks', value: '12' },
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
        'The outer loop is the first card; previous is the notebook, fresh for each first card. second is the forced middle card, and found is the list that stops repeats. sort.Slice lines the sets up at the end.',
      ],
      note: 'A [3]int can be a map key, so a whole set fits in the found list.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc threeSum(nums []int) [][]int {\n\tsort.Ints(nums)\n\tresult := make([][]int, 0)\n\tfound := make(map[[3]int]bool)\n\tfor first := 0; first < len(nums); first++ {\n\t\tif first > 0 && nums[first] == nums[first-1] {\n\t\t\tcontinue\n\t\t}\n\t\tprevious := make(map[int]bool)\n\t\tfor third := first + 1; third < len(nums); third++ {\n\t\t\tsecond := -nums[first] - nums[third]\n\t\t\tif previous[second] {\n\t\t\t\ttriple := [3]int{nums[first], second, nums[third]}\n\t\t\t\tif !found[triple] {\n\t\t\t\t\tfound[triple] = true\n\t\t\t\t\tresult = append(result, []int{triple[0], triple[1], triple[2]})\n\t\t\t\t}\n\t\t\t}\n\t\t\tprevious[nums[third]] = true\n\t\t}\n\t}\n\tsort.Slice(result, func(left int, right int) bool {\n\t\tfor index := 0; index < 3; index++ {\n\t\t\tif result[left][index] != result[right][index] {\n\t\t\t\treturn result[left][index] < result[right][index]\n\t\t\t}\n\t\t}\n\t\treturn false\n\t})\n\treturn result\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s sorting helpers',
            tone: 'blue',
            role: 'setup',
            why: 'Sorting is used twice: to line up the cards, and to line up the sets at the end.',
          },
          {
            match: 'sort.Ints(nums)',
            note: 'line the cards up, smallest first',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted cards put twins side by side, so a repeated first card is easy to skip.',
          },
          {
            match: 'result := make([][]int, 0)',
            note: 'the list of sets, empty for now',
            tone: 'green',
            role: 'setup',
            why: 'Starting empty, not nil, means "no sets" comes back as an empty list.',
          },
          {
            match: 'found := make(map[[3]int]bool)',
            note: 'the sets already written down',
            tone: 'orange',
            role: 'setup',
            why: 'This way can meet the same set twice (two 2s both find a 0), so a second notebook stops repeats.',
          },
          {
            match: 'first := 0; first < len(nums)',
            note: 'hold each card as the first',
            tone: 'purple',
            role: 'loop',
            why: 'Every card gets a turn as the first card of a set.',
          },
          {
            match: 'if first > 0 && nums[first] == nums[first-1]',
            note: 'a twin of the last first card: skip',
            tone: 'red',
            role: 'guard',
            why: 'The second −1 would only find the same sets as the first −1 did.',
          },
          {
            match: 'continue',
            note: 'skip to the next first card',
            tone: 'red',
            role: 'guard',
            why: 'Skipping twins saves a whole walk of the third finger.',
          },
          {
            match: 'previous := make(map[int]bool)',
            note: 'a fresh notebook for each first card',
            tone: 'green',
            role: 'setup',
            why: 'The middle card must sit between first and third, so only cards passed in this walk count.',
          },
          {
            match: 'third := first + 1; third < len(nums)',
            note: 'the third card walks to the right',
            tone: 'orange',
            role: 'loop',
            why: 'Instead of squeezing two fingers, one finger walks and the notebook supplies the middle card.',
          },
          {
            match: 'second := -nums[first] - nums[third]',
            note: 'the forced middle card',
            tone: 'orange',
            role: 'update',
            why: 'The three must add to 0, so first and third leave the middle no choice: 0 − first − third.',
          },
          {
            match: 'if previous[second]',
            note: 'was that card passed already?',
            tone: 'green',
            role: 'lookup',
            why: 'One notebook look replaces a search: holding −1 with third 1, the needed 0 was passed just before.',
          },
          {
            match: 'triple := [3]int{nums[first], second, nums[third]}',
            note: 'the set, smallest to biggest',
            tone: 'orange',
            role: 'setup',
            why: 'The cards are sorted, so first ≤ second ≤ third, and a repeat set always looks identical.',
          },
          {
            match: 'if !found[triple]',
            note: 'a new set, not a repeat?',
            tone: 'orange',
            role: 'lookup',
            why: 'With −2, 0, 0, 2, 2 the second 2 finds −2, 0, 2 again — this check throws that repeat away.',
          },
          {
            match: 'found[triple] = true',
            note: 'remember this set',
            tone: 'orange',
            role: 'store',
            why: 'Marking it now stops any later walk from writing the same set again.',
          },
          {
            match: 'result = append(result, []int{',
            note: 'write the set down',
            tone: 'green',
            role: 'push',
            why: 'Holding −1 writes −1, 0, 1 and then −1, −1, 2 — in the order they are found.',
          },
          {
            match: 'previous[nums[third]] = true',
            note: 'note the card just passed',
            tone: 'green',
            role: 'store',
            why: 'Written after the look, so a card can never be its own middle card.',
          },
          {
            match: 'sort.Slice(result, func(left int, right int) bool {',
            note: 'line the sets up at the end',
            tone: 'blue',
            role: 'sort',
            why: 'Sets come out in finding order, not sorted order, so they are lined up before returning.',
          },
          {
            match: 'index := 0; index < 3',
            note: 'compare the sets number by number',
            tone: 'blue',
            role: 'loop',
            why: 'Like words in a dictionary: the first number decides, and on a tie the next one does.',
          },
          {
            match: 'if result[left][index] != result[right][index]',
            note: 'first place they differ?',
            tone: 'blue',
            role: 'compare',
            why: '−1, −1, 2 and −1, 0, 1 tie on −1, so the second number decides.',
          },
          {
            match: 'return result[left][index] < result[right][index]',
            note: 'the smaller number goes first',
            tone: 'blue',
            role: 'result',
            why: '−1 is smaller than 0, so −1, −1, 2 comes first.',
          },
          {
            match: 'return false',
            note: 'equal sets: keep their order',
            tone: 'blue',
            role: 'result',
            why: 'Two identical sets are never "less", which is what sort.Slice expects.',
          },
          {
            match: 'return result',
            note: 'every set that brings it home',
            tone: 'pink',
            role: 'result',
            why: 'The list holds −1, −1, 2 and −1, 0, 1, each once, in order.',
          },
        ],
        cost: {
          time: 'n² notebook looks, then sort K sets → O(n² + K log K)',
          space: 'a notebook of up to n cards + K sets → O(n + K)',
        },
      },
    },
  ],
};

export default spec;
