import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: tower A = [1, 2, 3] (6 pips), tower B = [6, 4, 3, 5] (18 pips) → 3.
 * Trace from the catalog solution:
 *   sums 6 and 18, no swap, diff 12.
 *   contrib after A: [0, 0, 0, 1, 1, 1]; after B: [0, 0, 1, 2, 2, 2].
 *   c=5: need 3, take 2 → ops 2, diff 2.  c=4: need 1, take 1 → ops 3, diff −2.
 * Impossible: [1, 1, 1, 1, 1, 1, 1] vs [6] → 7 > 1 × 6 → −1.
 */

const towerA = [1, 2, 3];
const towerB = [6, 4, 3, 5];
const empty = [0, 0, 0, 0, 0, 0];
const afterA = [0, 0, 0, 1, 1, 1];
const buckets = [0, 0, 1, 2, 2, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
  title: 'How Equal Sum Arrays works',
  kicker: 'Two towers of dice, a balance, and six buckets of fixes',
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
        footer: 'The gap is 18 − 6 = 12 pips.',
      },
    },
    {
      id: 'every-group',
      label: 'Try every group?',
      title: 'Trying every group of dice is slow',
      tone: 'pink',
      body: [
        'The first idea: try every group of dice to turn, and check if it can close the gap.',
        'Seven dice already give 128 groups. Each extra die **doubles** the count, so big towers blow up fast.',
      ],
      note: 'And for each group you would still have to pick the new faces.',
      scene: {
        kind: 'growth',
        headline: 'How many groups of dice?',
        rows: [
          { left: '7 dice', right: '128 groups' },
          { left: '20 dice', right: 'a million groups' },
          { left: '40 dice', right: 'a trillion groups' },
        ],
        mood: 'worried',
        footer: 'We need a smarter way to pick which dice to turn.',
      },
    },
    {
      id: 'best-fix',
      label: 'Each die’s best fix',
      title: 'How much can one die close the gap?',
      tone: 'blue',
      body: [
        'Tower A is short, so its dice should go [[blue|up]]. The best a die can do is turn to 6. A 1 becomes 6 and closes **5** of the gap.',
        'Tower B is tall, so its dice should go [[orange|down]]. The best is turning to 1. A 6 becomes 1 and also closes **5**.',
        'Call that number the die’s **fix**. A fix can also be used partly: turning a 2 into a 4 closes only 2.',
      ],
      note: 'A die already at its best (a 6 in tower A, a 1 in tower B) has a fix of 0.',
      scene: {
        kind: 'cards',
        headline: 'One die, one move, its biggest fix',
        cards: [
          {
            title: 'Short tower A',
            lines: ['turn a die up to 6', 'fix = 6 − face', '1 → 6 closes 5'],
            value: 'up ↑',
            tone: 'blue',
            icon: 'dice',
          },
          {
            title: 'Tall tower B',
            lines: ['turn a die down to 1', 'fix = face − 1', '6 → 1 closes 5'],
            value: 'down ↓',
            tone: 'orange',
            icon: 'dice',
          },
        ],
        footer: 'Fixes here: A gives 5, 4, 3. B gives 5, 3, 2, 4.',
      },
    },
    {
      id: 'biggest-first',
      label: 'Biggest fix first',
      title: 'Small fixes first wastes moves',
      tone: 'orange',
      body: [
        'Every move uses one fix. To use **few** moves, each move should close as much as it can.',
        'Smallest first: 2 + 3 + 3 + 4 = 12, which takes 4 moves. Biggest first: 5 + 5 = 10, then part of a 4 closes the last 2. Only **3** moves!',
      ],
      note: 'This is a greedy rule: always grab the biggest fix left.',
      scene: {
        kind: 'cards',
        headline: 'Gap 12: which fixes do we spend?',
        cards: [
          {
            title: 'Smallest first',
            lines: ['2 + 3 + 3 + 4 = 12', 'four moves', 'tiny steps add up slowly'],
            value: '4 moves',
            tone: 'red',
          },
          {
            title: 'Biggest first',
            lines: ['5 + 5 = 10', 'then 2 of a 4-fix', 'big steps first'],
            value: '3 moves',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'So we need the fixes in order, biggest first.',
      },
    },
    {
      id: 'buckets',
      label: 'Count, don’t sort',
      title: 'Six buckets instead of sorting',
      tone: 'purple',
      body: [
        'We could sort all the fixes. But a fix is always 0, 1, 2, 3, 4 or 5. So we drop each one into a **bucket** with its size on it.',
        'Counting into six buckets is one quick pass over the dice. No sorting needed, even with a million dice.',
      ],
      note: 'Bucket 0 holds dice that cannot help at all. It is never used.',
      scene: {
        kind: 'array',
        headline: 'Each die drops its fix into a bucket',
        rows: [
          { label: 'tower A', values: towerA, showIndex: false },
          { label: 'tower B', values: towerB, showIndex: false },
          { label: 'buckets', values: empty, showIndex: true },
        ],
        frames: [
          {
            hint: 'Six empty buckets, numbered by fix size: 0 to 5.',
            board: [
              { label: 'tower A', value: '6 pips', tone: 'blue' },
              { label: 'tower B', value: '18 pips', tone: 'orange' },
              { label: 'gap', value: '12' },
            ],
          },
          {
            hint: 'Tower A goes up. 1 gives a 5-fix, 2 gives a 4-fix, 3 gives a 3-fix.',
            values: [towerA, towerB, afterA],
            links: [
              { from: [0, 0], to: [2, 5], tone: 'blue' },
              { from: [0, 1], to: [2, 4], tone: 'blue' },
              { from: [0, 2], to: [2, 3], tone: 'blue' },
            ],
            board: [{ label: 'counted', value: '3 dice' }],
          },
          {
            hint: 'Tower B goes down. 6 gives a 5-fix, 4 a 3-fix, 3 a 2-fix, 5 a 4-fix.',
            values: [towerA, towerB, buckets],
            links: [
              { from: [1, 0], to: [2, 5], tone: 'orange', label: '−5' },
              { from: [1, 1], to: [2, 3], tone: 'orange', label: '−3' },
              { from: [1, 2], to: [2, 2], tone: 'orange', label: '−2' },
              { from: [1, 3], to: [2, 4], tone: 'orange', label: '−4' },
            ],
            board: [{ label: 'counted', value: '7 dice' }],
          },
          {
            hint: 'All seven fixes counted. Bucket 5 holds two of them.',
            marks: [{ row: 2, from: 5, tone: 'green', style: 'ring' }],
            board: [
              { label: 'counted', value: '7 dice' },
              { label: 'gap', value: '12' },
            ],
            say: { text: 'counted, not sorted', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'spend',
      label: 'Spend the fixes',
      title: 'Empty the biggest bucket first',
      tone: 'green',
      body: [
        'Finger [[purple|c]] starts at bucket 5 and walks left. At each bucket it asks: how many fixes of this size does the gap **need**? It takes that many, or all the bucket has.',
        'The code never turns a die. It only counts **moves** and shrinks the **gap**. The towers show what each counted move would be. [[green|Green]] rings mark the turned dice.',
      ],
      note: 'The gap in the code is always tower B’s pips minus tower A’s pips in the picture.',
      scene: {
        kind: 'array',
        headline: 'Gap 12, biggest fixes first',
        rows: [
          { label: 'tower A', values: towerA, showIndex: false },
          { label: 'tower B', values: towerB, showIndex: false },
          { label: 'buckets', values: buckets, showIndex: true },
        ],
        frames: [
          {
            hint: 'Gap 12, no moves yet. Finger c starts at the biggest bucket, 5.',
            pointers: [{ row: 2, at: 5, label: 'c', tone: 'purple' }],
            board: [
              { label: 'gap', value: '12' },
              { label: 'moves', value: '0' },
            ],
          },
          {
            hint: 'Fixes of 5: gap 12 needs three, bucket 5 has two. Take both: gap 12 − 10 = 2.',
            values: [[6, 2, 3], [1, 4, 3, 5], buckets],
            pointers: [{ row: 2, at: 5, label: 'c', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 2, from: 5, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'need', value: '3' },
              { label: 'take', value: '2' },
              { label: 'gap', value: '2' },
              { label: 'moves', value: '2', tone: 'green' },
            ],
            say: { text: 'picture: A’s 1 → 6 and B’s 6 → 1. Now 11 and 13 pips', tone: 'faint' },
          },
          {
            hint: 'Fixes of 4: gap 2 needs one. The code takes a whole 4: gap 2 − 4 = −2.',
            values: [[6, 6, 3], [1, 4, 3, 5], buckets],
            pointers: [{ row: 2, at: 4, label: 'c', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 2, from: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'need', value: '1' },
              { label: 'take', value: '1' },
              { label: 'gap', value: '−2', tone: 'red' },
              { label: 'moves', value: '3', tone: 'green' },
            ],
            say: { text: 'a full 2 → 6 makes A 15 pips: 2 too many!', tone: 'red' },
          },
          {
            hint: 'Gap −2 means we went 2 too far. So turn the 2 only up to 4. Still one move.',
            values: [[6, 4, 3], [1, 4, 3, 5], buckets],
            pointers: [{ row: 2, at: 4, label: 'c', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'tower A', value: '13 pips', tone: 'blue' },
              { label: 'tower B', value: '13 pips', tone: 'orange' },
              { label: 'moves', value: '3', tone: 'green' },
            ],
            say: { text: 'a part-turn: 2 → 4 instead of 2 → 6', tone: 'blue' },
          },
          {
            hint: 'The gap is no longer above 0, so c stops. Buckets 3, 2 and 1 are never opened.',
            marks: [
              { row: 2, from: 4, to: 5, tone: 'green', style: 'done' },
              { row: 2, from: 1, to: 3, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'gap', value: '−2 (stop)' },
              { label: 'moves', value: '3', tone: 'green' },
            ],
            say: { text: 'answer: 3 moves. Both towers show 13 pips ✓', tone: 'green' },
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
      note: 'The code checks this first: one tower with more than six times the dice of the other means −1.',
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
            hint: '7 is more than 6, so the towers can never meet. Answer: −1.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '−1', tone: 'red' }],
            say: { text: '7 dice > 6 × 1 die → −1, no counting needed', tone: 'red' },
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
        'Turn A’s 1 into a 6, B’s 6 into a 1, and A’s 2 into a 4. Both towers now show **13** pips.',
        'Fewer than three can’t work: the two biggest fixes are 5 and 5, and they close only 10 of the 12.',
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
        'nums1 and nums2 are the two towers. contrib is the row of six buckets. The last loop is finger c. The code only counts: it never changes a die.',
      ],
      note: 'need rounds up: a gap of 2 still needs one whole fix of size 4.',
      scene: {
        kind: 'code',
        code: 'func minOperations(nums1 []int, nums2 []int) int {\n\tif len(nums1) > len(nums2)*6 || len(nums2) > len(nums1)*6 {\n\t\treturn -1\n\t}\n\tsum1, sum2 := 0, 0\n\tfor _, x := range nums1 {\n\t\tsum1 += x\n\t}\n\tfor _, x := range nums2 {\n\t\tsum2 += x\n\t}\n\tif sum1 > sum2 {\n\t\tnums1, nums2 = nums2, nums1\n\t\tsum1, sum2 = sum2, sum1\n\t}\n\tdiff := sum2 - sum1\n\tif diff == 0 {\n\t\treturn 0\n\t}\n\tvar contrib [6]int\n\tfor _, x := range nums1 {\n\t\tcontrib[6-x]++\n\t}\n\tfor _, x := range nums2 {\n\t\tcontrib[x-1]++\n\t}\n\tops := 0\n\tfor c := 5; c >= 1 && diff > 0; c-- {\n\t\ttake := contrib[c]\n\t\tneed := (diff + c - 1) / c\n\t\tif take > need {\n\t\t\ttake = need\n\t\t}\n\t\tops += take\n\t\tdiff -= take * c\n\t}\n\tif diff > 0 {\n\t\treturn -1\n\t}\n\treturn ops\n}\n',
        notes: [
          {
            match: 'len(nums1) > len(nums2)*6',
            note: 'too few dice to ever catch up: −1',
            tone: 'red',
            role: 'guard',
            why: 'Seven dice show at least 7; one die shows at most 6 — no turns can make them meet.',
          },
          {
            match: 'return -1',
            note: 'impossible',
            tone: 'red',
            role: 'result',
            why: '−1 means the towers can never match.',
          },
          {
            match: 'sum1, sum2 := 0, 0',
            note: 'add up the pips of each tower',
            tone: 'purple',
            role: 'setup',
            why: 'The gap between the totals is all that matters.',
          },
          {
            match: 'for _, x := range nums1',
            note: 'tower A’s dice',
            tone: 'purple',
            role: 'loop',
            why: 'Count tower A’s pips.',
          },
          {
            match: 'sum1 += x',
            note: 'A’s pips',
            tone: 'purple',
            role: 'update',
            why: '1 + 2 + 3 = 6.',
          },
          {
            match: 'for _, x := range nums2',
            note: 'tower B’s dice',
            tone: 'purple',
            role: 'loop',
            why: 'Count tower B’s pips.',
          },
          {
            match: 'sum2 += x',
            note: 'B’s pips',
            tone: 'purple',
            role: 'update',
            why: '6 + 4 + 3 + 5 = 18.',
          },
          {
            match: 'if sum1 > sum2 {',
            note: 'make tower 1 the short one',
            tone: 'blue',
            role: 'compare',
            why: 'With the short tower always first, the rest of the code needs only one case.',
          },
          {
            match: 'nums1, nums2 = nums2, nums1',
            note: 'swap the towers',
            tone: 'blue',
            role: 'move',
            why: 'Not needed here: A is already the short one.',
          },
          {
            match: 'sum1, sum2 = sum2, sum1',
            note: 'swap their totals too',
            tone: 'blue',
            role: 'move',
            why: 'Keep each total with its tower.',
          },
          {
            match: 'diff := sum2 - sum1',
            note: 'the gap to close',
            tone: 'purple',
            role: 'setup',
            why: '18 − 6 = 12 pips.',
          },
          {
            match: 'if diff == 0 {',
            note: 'already balanced: no turns',
            tone: 'green',
            role: 'guard',
            why: 'Equal towers need zero moves.',
          },
          {
            match: 'return 0',
            note: 'zero moves',
            tone: 'green',
            role: 'guard',
            why: 'Equal totals need no turns; our towers differ by 12 pips, so this line is skipped.',
          },
          {
            match: 'var contrib [6]int',
            note: 'six buckets, one per fix size',
            tone: 'purple',
            role: 'setup',
            why: 'A fix is always 0 to 5, so six counters replace sorting the fixes.',
          },
          {
            match: 'for _, x := range nums1',
            note: 'short tower: turn dice up',
            tone: 'blue',
            role: 'loop',
            why: 'Each die on the short tower can rise to 6.',
          },
          {
            match: 'contrib[6-x]++',
            note: 'short tower: a die turns up to 6',
            tone: 'blue',
            role: 'store',
            why: 'A’s 1 can close 5, its 2 can close 4, its 3 can close 3.',
          },
          {
            match: 'for _, x := range nums2',
            note: 'tall tower: turn dice down',
            tone: 'orange',
            role: 'loop',
            why: 'Each die on the tall tower can drop to 1.',
          },
          {
            match: 'contrib[x-1]++',
            note: 'tall tower: a die turns down to 1',
            tone: 'orange',
            role: 'store',
            why: 'B’s 6 closes 5, 4 closes 3, 3 closes 2, 5 closes 4.',
          },
          {
            match: 'ops := 0',
            note: 'moves so far',
            tone: 'green',
            role: 'setup',
            why: 'Each fix used is one move.',
          },
          {
            match: 'for c := 5; c >= 1',
            note: 'finger c: biggest bucket first',
            tone: 'purple',
            role: 'loop',
            why: 'Biggest fixes first means the fewest moves; stop as soon as the gap is closed.',
          },
          {
            match: 'take := contrib[c]',
            note: 'fixes this bucket has',
            tone: 'green',
            role: 'lookup',
            why: 'Bucket 5 holds 2 fixes (A’s 1 and B’s 6).',
          },
          {
            match: 'need := (diff + c - 1) / c',
            note: 'fixes of size c that close the gap',
            tone: 'green',
            role: 'setup',
            why: 'Rounding up: a gap of 12 needs 3 fixes of size 5.',
          },
          {
            match: 'if take > need {',
            note: 'never take more fixes than needed',
            tone: 'green',
            role: 'compare',
            why: 'Extra moves past closing the gap would be wasted.',
          },
          {
            match: 'take = need',
            note: 'only as many as needed',
            tone: 'green',
            role: 'update',
            why: 'At c = 4 the gap of 2 needs just 1 fix.',
          },
          {
            match: 'ops += take',
            note: 'count the moves',
            tone: 'green',
            role: 'update',
            why: '2 moves at c = 5, 1 more at c = 4: 3.',
          },
          {
            match: 'diff -= take * c',
            note: 'shrink the gap (below 0 = a part-turn)',
            tone: 'green',
            role: 'update',
            why: 'The last die only turns part way, so going below 0 just means a smaller turn: 2 − 4 = −2.',
          },
          {
            match: 'if diff > 0 {',
            note: 'buckets ran dry, gap still open: −1',
            tone: 'red',
            role: 'guard',
            why: 'Every fix used and the towers still differ.',
          },
          {
            match: 'return -1',
            note: 'impossible',
            tone: 'red',
            role: 'result',
            why: 'No set of moves can balance them.',
          },
          {
            match: 'return ops',
            note: 'fewest moves',
            tone: 'pink',
            role: 'result',
            why: 'Three turns balance both towers at 13 pips.',
          },
        ],
        cost: {
          time: 'one pass over every die, then 5 buckets → O(n + m)',
          space: 'six buckets, whatever the towers → O(1)',
        },
      },
    },
  ],
};

export default spec;
