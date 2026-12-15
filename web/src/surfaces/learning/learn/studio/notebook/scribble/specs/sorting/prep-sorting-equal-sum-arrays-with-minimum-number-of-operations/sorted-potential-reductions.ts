import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: tower A = [1, 2, 3] (6 pips), tower B = [6, 4, 3, 5] (18 pips) → 3,
 * the reference's example. Trace from the Go variant:
 *   sums 6 and 18, no swap, difference 12.
 *   changes: A gives 6 − face = 5, 4, 3; B gives face − 1 = 5, 3, 2, 4
 *   → [5, 4, 3, 5, 3, 2, 4]; sorted biggest first → [5, 5, 4, 4, 3, 3, 2].
 *   take 5 → 7 (ops 1); take 5 → 2 (ops 2); take 4 → −2 (ops 3);
 *   next loop turn: difference ≤ 0 → break. Return 3.
 * Impossible: [1, 1, 1, 1, 1, 1, 1] vs [6] → 7 > 1 × 6 → −1 before any list.
 */

const towerA = [1, 2, 3];
const towerB = [6, 4, 3, 5];
const blank = ['', '', '', '', '', '', ''];
const listed = [5, 4, 3, 5, 3, 2, 4];
const sorted = [5, 5, 4, 4, 3, 3, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
  solution: {
    approachId: 'sorted-potential-reductions',
    label: 'Sorted potential reductions',
    file: 'variants/sorted-potential-reductions.go',
  },
  title: 'Equal Sum Arrays by sorted fixes',
  kicker: 'Two towers of dice, one list of fixes, and the biggest fixes spent first',
  steps: [
    {
      id: 'story',
      label: 'Two dice towers',
      title: 'Make both towers show the same',
      tone: 'teal',
      body: [
        'Two towers of dice. Each die shows one face, and its dots are called **pips**. Tower **A** shows 1, 2, 3: that is 6 pips. Tower **B** shows 6, 4, 3, 5: that is 18 pips.',
        'One move: pick up any die and turn it to any face, 1 to 6. What is the **fewest** moves that make both towers show the same total?',
      ],
      note: 'You can turn dice in either tower. If the towers can never match, the answer is −1.',
      scene: {
        kind: 'story',
        headline: 'Fewest turns to balance the towers?',
        props: [
          { icon: 'dice', label: 'Tower A', sub: '1, 2, 3 = 6 pips', tone: 'blue', badge: '6' },
          { icon: 'scale', label: 'Balance', sub: 'same total?', tone: 'purple' },
          { icon: 'dice', label: 'Tower B', sub: '6, 4, 3, 5 = 18', tone: 'orange', badge: '18' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 2, to: 1, tone: 'faint', dashed: true },
        ],
        footer: 'Gap: 18 − 6 = 12 pips. This time: list every fix, then sort.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count in buckets, or sort a list?',
      tone: 'pink',
      body: [
        'Both ways give each die a **fix**: the most one turn of it can close the gap. Both spend the biggest fixes first. They differ in how they find the biggest.',
        'The main way drops every fix into six [[purple|buckets]] (sizes 0 to 5) and empties them from 5 down. This way writes all the fixes in one [[green|list]] and **sorts** it, biggest first.',
      ],
      note: 'Sorting m + n fixes costs O((m + n) log(m + n)) time and O(m + n) space. Six buckets need one pass and six boxes, so they win on huge towers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to line up the fixes',
        cards: [
          {
            title: 'Six buckets',
            lines: ['count fixes by size 0–5', 'empty bucket 5 first', 'no sorting at all'],
            value: 'one pass',
            tone: 'purple',
            icon: 'box',
          },
          {
            title: 'Sorted list',
            lines: ['one fix per die, in a list', 'sort it, biggest first', 'take from the front'],
            value: 'one sort',
            tone: 'green',
            icon: 'dice',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted list.',
      },
    },
    {
      id: 'fixes',
      label: 'Each die’s fix',
      title: 'Every die writes down its fix',
      tone: 'blue',
      body: [
        'Tower A is short, so its dice should go [[blue|up]]: the highest a die can climb is 6, a fix of **6 − face**. Tower B is tall, so its dice go [[orange|down]] to 1: a fix of **face − 1**.',
        'The code makes sure the short tower comes first (it swaps them if not), then writes every fix into one list, the short tower’s dice first.',
      ],
      note: 'A fix can be used partly: a 4-fix can close just 2 if that is all the gap needs. It is still one move.',
      scene: {
        kind: 'array',
        headline: 'One fix per die, in one list',
        rows: [
          { label: 'tower A', values: towerA, showIndex: false },
          { label: 'tower B', values: towerB, showIndex: false },
          { label: 'fixes', values: blank, showIndex: true },
        ],
        frames: [
          {
            hint: 'A has 6 pips and B has 18. A is already the short one, so no swap. Gap: 12.',
            board: [
              { label: 'tower A', value: '6 pips', tone: 'blue' },
              { label: 'tower B', value: '18 pips', tone: 'orange' },
              { label: 'gap', value: '12' },
            ],
          },
          {
            hint: 'A goes up: 1 → 6 is a fix of 5, 2 → 6 is 4, and 3 → 6 is 3.',
            values: [towerA, towerB, [5, 4, 3, '', '', '', '']],
            links: [
              { from: [0, 0], to: [2, 0], tone: 'blue', label: '+5' },
              { from: [0, 1], to: [2, 1], tone: 'blue', label: '+4' },
              { from: [0, 2], to: [2, 2], tone: 'blue', label: '+3' },
            ],
            board: [
              { label: 'listed', value: '3 fixes' },
              { label: 'gap', value: '12' },
            ],
          },
          {
            hint: 'B goes down: 6 → 1 is a fix of 5, 4 → 1 is 3, 3 → 1 is 2, and 5 → 1 is 4.',
            values: [towerA, towerB, listed],
            links: [
              { from: [1, 0], to: [2, 3], tone: 'orange', label: '−5' },
              { from: [1, 1], to: [2, 4], tone: 'orange', label: '−3' },
              { from: [1, 2], to: [2, 5], tone: 'orange', label: '−2' },
              { from: [1, 3], to: [2, 6], tone: 'orange', label: '−4' },
            ],
            board: [
              { label: 'listed', value: '7 fixes' },
              { label: 'gap', value: '12' },
            ],
            say: { text: 'seven dice, seven fixes', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort the list',
      title: 'Sort the fixes, biggest first',
      tone: 'purple',
      body: [
        'To use **few** moves, each move should close as much as it can. So sort the list with the biggest fixes at the front: 5, 5, 4, 4, 3, 3, 2.',
        'After sorting, the list no longer says which die each fix came from. That is fine: the code only counts moves. It never turns a real die.',
      ],
      note: 'sort.Reverse flips the order, so sort.Sort puts the big numbers first.',
      scene: {
        kind: 'array',
        headline: 'The seven fixes',
        rows: [{ label: 'fixes', values: listed }],
        frames: [
          {
            hint: 'The fixes in the order the dice gave them: A’s three, then B’s four.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 6, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'gap', value: '12' }],
          },
          {
            hint: 'Sorted, biggest first: 5, 5, 4, 4, 3, 3, 2.',
            values: [sorted],
            fresh: true,
            marks: [{ from: 0, to: 1, tone: 'green', style: 'ring' }],
            board: [{ label: 'gap', value: '12' }],
            say: { text: 'the two biggest fixes are both 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'spend',
      label: 'Spend from the front',
      title: 'Take fixes until the gap closes',
      tone: 'green',
      body: [
        'Walk the sorted list from the front. Each fix taken is **one move**, and it shrinks the gap by that fix.',
        'Before each fix, the loop asks: is the gap already 0 or less? Then stop. The bottom row writes the gap after each move.',
      ],
      note: 'A gap below 0 means the last die went too far. Turn it only part-way instead: still one move.',
      scene: {
        kind: 'array',
        headline: 'Gap 12, biggest fixes first',
        rows: [
          { label: 'fixes', values: sorted },
          { label: 'gap left', values: blank },
        ],
        frames: [
          {
            hint: 'Gap 12, no moves yet. Start at the front of the list.',
            pointers: [{ at: 0, label: 'next', tone: 'purple' }],
            board: [
              { label: 'gap', value: '12' },
              { label: 'moves', value: '0' },
            ],
          },
          {
            hint: 'Gap 12 is above 0: take the first 5. Gap 12 − 5 = 7. One move.',
            values: [sorted, [7, '', '', '', '', '', '']],
            pointers: [{ at: 0, label: 'take', tone: 'purple' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'gap', value: '7' },
              { label: 'moves', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Gap 7 is above 0: take the next 5. Gap 7 − 5 = 2. Two moves.',
            values: [sorted, [7, 2, '', '', '', '', '']],
            pointers: [{ at: 1, label: 'take', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'done' },
              { row: 0, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'gap', value: '2' },
              { label: 'moves', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Gap 2 is above 0: take a 4. Gap 2 − 4 = −2. Three moves.',
            values: [sorted, [7, 2, '−2', '', '', '', '']],
            pointers: [{ at: 2, label: 'take', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'done' },
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'gap', value: '−2', tone: 'red' },
              { label: 'moves', value: '3', tone: 'green' },
            ],
            say: { text: 'only 2 of that 4 was needed: a part-turn', tone: 'blue' },
          },
          {
            hint: 'Gap −2 is not above 0: stop. The 4, 3, 3, 2 at the back are never used.',
            pointers: [{ at: 3, label: 'next', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, to: 6, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'gap', value: '−2 (stop)' },
              { label: 'moves', value: '3', tone: 'green' },
            ],
            say: { text: 'answer: 3 moves', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'never',
      label: 'The −1 trap',
      title: 'Sometimes the towers can never match',
      tone: 'red',
      body: [
        'A new game. Tower A has **seven** dice, all showing 1. Tower B has **one** die, showing 6.',
        'Seven dice always show at least 7 pips. One die shows at most 6. No turns can ever make them match, so the answer is [[red|−1]].',
      ],
      note: 'The code checks this first, before it lists a single fix: more than six times the dice of the other tower means −1.',
      scene: {
        kind: 'array',
        headline: 'Seven dice against one die',
        rows: [
          { label: 'tower A', values: [1, 1, 1, 1, 1, 1, 1], showIndex: false },
          { label: 'tower B', values: [6], showIndex: false },
        ],
        frames: [
          {
            hint: 'Tower A: seven 1s, 7 pips. Tower B: one 6, 6 pips. A gap of only 1!',
            board: [
              { label: 'tower A', value: '7 pips', tone: 'blue' },
              { label: 'tower B', value: '6 pips', tone: 'orange' },
              { label: 'gap', value: '1' },
            ],
          },
          {
            hint: 'Tower A cannot go down: every die is already a 1. Its lowest is 7.',
            marks: [{ row: 0, from: 0, to: 6, tone: 'blue', style: 'fill' }],
            board: [{ label: 'A lowest', value: '7 pips', tone: 'blue' }],
          },
          {
            hint: 'Tower B cannot go up: its one die is already a 6. Its highest is 6.',
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'A lowest', value: '7 pips', tone: 'blue' },
              { label: 'B highest', value: '6 pips', tone: 'orange' },
            ],
          },
          {
            hint: '7 dice is more than 6 × 1 die, so the towers can never meet. Answer: −1.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '−1', tone: 'red' }],
            say: { text: '7 > 6 × 1 → −1, no list, no sort', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three turns balance the towers',
      tone: 'pink',
      body: [
        'The first three fixes, 5 + 5 + 4 = 14, are enough for a gap of 12. One way to spend them: A’s 1 → 6, B’s 6 → 1, and A’s 2 turned only part-way, to 4.',
        'Two moves can’t work: the two biggest fixes close only 10 of the 12.',
      ],
      note: 'Answer: 3.',
      scene: {
        kind: 'array',
        headline: 'Both towers after three turns',
        showIndex: false,
        rows: [
          { label: 'tower A', values: [6, 4, 3] },
          { label: 'tower B', values: [1, 4, 3, 5] },
        ],
        frames: [
          {
            hint: '6 + 4 + 3 = 13 and 1 + 4 + 3 + 5 = 13.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'tower A', value: '13 pips', tone: 'blue' },
              { label: 'tower B', value: '13 pips', tone: 'orange' },
              { label: 'moves', value: '3', tone: 'green' },
            ],
            say: { text: 'balanced ✓', tone: 'green' },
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
        'nums1 and nums2 are the two towers. changes is the list of fixes, and the last loop spends it from the front. The code only counts: it never changes a die.',
      ],
      note: 'The last check is a safety net: once the size check passes, all the fixes together always cover the gap.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc minOperations(nums1 []int, nums2 []int) int {\n\tif len(nums1) > len(nums2)*6 || len(nums2) > len(nums1)*6 {\n\t\treturn -1\n\t}\n\tsum1, sum2 := 0, 0\n\tfor _, value := range nums1 {\n\t\tsum1 += value\n\t}\n\tfor _, value := range nums2 {\n\t\tsum2 += value\n\t}\n\tif sum1 > sum2 {\n\t\tnums1, nums2 = nums2, nums1\n\t\tsum1, sum2 = sum2, sum1\n\t}\n\tdifference := sum2 - sum1\n\tchanges := make([]int, 0, len(nums1)+len(nums2))\n\tfor _, value := range nums1 {\n\t\tchanges = append(changes, 6-value)\n\t}\n\tfor _, value := range nums2 {\n\t\tchanges = append(changes, value-1)\n\t}\n\tsort.Sort(sort.Reverse(sort.IntSlice(changes)))\n\toperations := 0\n\tfor _, change := range changes {\n\t\tif difference <= 0 {\n\t\t\tbreak\n\t\t}\n\t\tdifference -= change\n\t\toperations++\n\t}\n\tif difference > 0 {\n\t\treturn -1\n\t}\n\treturn operations\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s ready-made sort',
            tone: 'purple',
            role: 'setup',
            why: 'This way finds the biggest fixes by sorting a list, where the main way drops them into six buckets.',
          },
          {
            match: 'if len(nums1) > len(nums2)*6 || len(nums2) > len(nums1)*6',
            note: 'too few dice to ever catch up: −1',
            tone: 'red',
            role: 'guard',
            why: 'Seven dice show at least 7 pips and one die at most 6, so no turns can ever make them match.',
          },
          {
            match: 'return -1',
            note: 'no way to balance them',
            tone: 'red',
            role: 'result',
            why: 'Answering −1 up front means the list of fixes is never even built.',
          },
          {
            match: 'sum1, sum2 := 0, 0',
            note: 'add up the pips of each tower',
            tone: 'purple',
            role: 'setup',
            why: 'The gap between the two totals is what the moves must close.',
          },
          {
            match: 'for _, value := range nums1',
            note: 'every die of tower 1',
            tone: 'purple',
            role: 'loop',
            why: 'Every die counts toward its tower’s total.',
          },
          {
            match: 'sum1 += value',
            note: 'add its pips',
            tone: 'purple',
            role: 'update',
            why: 'Tower A adds up to 1 + 2 + 3 = 6.',
          },
          {
            match: 'for _, value := range nums2',
            note: 'every die of tower 2',
            tone: 'purple',
            role: 'loop',
            why: 'The other tower is totalled the same way.',
          },
          {
            match: 'sum2 += value',
            note: 'add its pips',
            tone: 'purple',
            role: 'update',
            why: 'Tower B adds up to 6 + 4 + 3 + 5 = 18.',
          },
          {
            match: 'if sum1 > sum2',
            note: 'make tower 1 the short one',
            tone: 'blue',
            role: 'compare',
            why: 'With the short tower always first, the code knows which dice go up and which go down.',
          },
          {
            match: 'nums1, nums2 = nums2, nums1',
            note: 'swap the towers',
            tone: 'blue',
            role: 'move',
            why: 'Here A is already short, so no swap happens.',
          },
          {
            match: 'sum1, sum2 = sum2, sum1',
            note: 'swap their totals too',
            tone: 'blue',
            role: 'move',
            why: 'The totals must follow their towers, or the gap would come out negative.',
          },
          {
            match: 'difference := sum2 - sum1',
            note: 'the gap to close',
            tone: 'purple',
            role: 'setup',
            why: 'Tall minus short: 18 − 6 = 12 pips to close.',
          },
          {
            match: 'changes := make([]int, 0, len(nums1)+len(nums2))',
            note: 'the list: one fix per die',
            tone: 'teal',
            role: 'setup',
            why: 'Every die gets one fix in a list — sorting it is what this way trades for the main way’s buckets.',
          },
          {
            match: 'for _, value := range nums1',
            note: 'each die of the short tower',
            tone: 'blue',
            role: 'loop',
            why: 'Every die of the short tower can help by turning up.',
          },
          {
            match: 'changes = append(changes, 6-value)',
            note: 'short tower: a die turns up to 6',
            tone: 'blue',
            role: 'push',
            why: 'The most a short-tower die can add is turning it to 6: the 1 gives a fix of 5.',
          },
          {
            match: 'for _, value := range nums2',
            note: 'each die of the tall tower',
            tone: 'orange',
            role: 'loop',
            why: 'Every die of the tall tower can help by turning down.',
          },
          {
            match: 'changes = append(changes, value-1)',
            note: 'tall tower: a die turns down to 1',
            tone: 'orange',
            role: 'push',
            why: 'The most a tall-tower die can take away is turning it to 1: the 6 gives a fix of 5.',
          },
          {
            match: 'sort.Sort(sort.Reverse(sort.IntSlice(changes)))',
            note: 'biggest fixes first',
            tone: 'purple',
            role: 'sort',
            why: 'Biggest first makes every move close as much as it can: 5, 5, 4, 4, 3, 3, 2. This costs O(n log n).',
          },
          {
            match: 'operations := 0',
            note: 'no moves yet',
            tone: 'green',
            role: 'setup',
            why: 'Each fix taken is one move, so the count starts at 0.',
          },
          {
            match: 'for _, change := range changes',
            note: 'walk the list from the front',
            tone: 'green',
            role: 'loop',
            why: 'The list is sorted, so walking from the front spends the biggest fixes first.',
          },
          {
            match: 'if difference <= 0',
            note: 'gap closed: stop taking fixes',
            tone: 'green',
            role: 'guard',
            why: 'A fix can be used part-way, so overshooting below 0 still means the towers can match.',
          },
          {
            match: 'break',
            note: 'stop: enough moves',
            tone: 'green',
            role: 'guard',
            why: 'After 5 + 5 + 4 the gap is −2, so no more moves are needed.',
          },
          {
            match: 'difference -= change',
            note: 'one fix, one move',
            tone: 'green',
            role: 'update',
            why: 'The gap goes 12 → 7 → 2 → −2 as the three biggest fixes are taken.',
          },
          {
            match: 'operations++',
            note: 'count the move',
            tone: 'green',
            role: 'update',
            why: 'Every fix taken costs exactly one turn of one die.',
          },
          {
            match: 'if difference > 0',
            note: 'safety net: never true after the check',
            tone: 'red',
            role: 'guard',
            why: 'The first check already ruled out impossible towers, so all fixes together always close the gap.',
          },
          {
            match: 'return -1',
            note: 'gap still open: impossible',
            tone: 'red',
            role: 'result',
            why: 'Kept as a safety net: if fixes ran out with a gap left, the towers could not match.',
          },
          {
            match: 'return operations',
            note: 'the fewest moves: 3',
            tone: 'pink',
            role: 'result',
            why: 'Taking the biggest fixes first means no smaller count of moves could close the gap.',
          },
        ],
        cost: {
          time: 'sort all m + n fixes → O((m + n) log(m + n))',
          space: 'a list with one fix per die → O(m + n)',
        },
      },
    },
  ],
};

export default spec;
