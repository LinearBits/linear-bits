import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: books [1, 3, 2, 4, 2, 5] → 3 groups: [1], [3, 2, 4, 2], [5] (the reference's).
 * Trace from the Go variant:
 *   suffixMinimum, filled right to left: [1, 2, 2, 2, 2, 5].
 *   chunks = 1, prefixMaximum = 1.
 *   index 0: max 1 ≤ min[1] 2 → cut (2)   index 1: max 3 > 2   index 2: 3 > 2
 *   index 3: max 4 > 2   index 4: max 4 ≤ min[5] 5 → cut (3). Return 3.
 * Copies walk: [2, 1, 3, 4, 4] → suffixMinimum [1, 1, 3, 4, 4]:
 *   index 0: 2 > 1   index 1: 2 ≤ 3 → 2   index 2: 3 ≤ 4 → 3   index 3: 4 ≤ 4 → 4.
 *   (With a strict < the last cut would fail and the answer would be 3.)
 */

const shelf = [1, 3, 2, 4, 2, 5];
const minRight = [1, 2, 2, 2, 2, 5];
const copies = [2, 1, 3, 4, 4];
const copiesMin = [1, 1, 3, 4, 4];

type Marks = NonNullable<ArrayFrame['marks']>;

/** One purple bracket per group on the shelf row, by [from, to] index ranges. */
const groups = (...ranges: [number, number][]): Marks =>
  ranges.map(([from, to]) => ({ row: 0, from, to, tone: 'purple', style: 'bracket' }));

const at = (index: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at: index, label: 'index', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-max-chunks-to-make-sorted-ii',
  solution: {
    approachId: 'prefix-suffix-boundaries',
    label: 'Prefix/suffix boundaries',
    file: 'variants/prefix-suffix-boundaries.go',
  },
  title: 'Max Chunks II by safe-cut checks',
  kicker: 'Six books on a shelf, and a quick test at every gap between them',
  steps: [
    {
      id: 'story',
      label: 'The messy shelf',
      title: 'Most helpers for one shelf',
      tone: 'teal',
      body: [
        'Six numbered books sit on a shelf: 1, 3, 2, 4, 2, 5. There are two copies of book 2.',
        'You cut the row into **groups** of neighbours. Each group goes to its own helper, who sorts only that group and puts it back in the same spot.',
        'The whole shelf must end up in order: 1, 2, 2, 3, 4, 5. What is the **most** groups you can make?',
      ],
      note: 'A group can be one book. One big group always works, so the answer is at least 1.',
      scene: {
        kind: 'story',
        headline: 'Cut into as many groups as you can',
        props: [
          { icon: 'shelf', label: 'Six books', sub: '1 3 2 4 2 5', tone: 'blue', badge: '6' },
          { icon: 'person', label: 'Helpers', sub: 'one per group', tone: 'orange' },
          { icon: 'trophy', label: 'Sorted shelf', sub: '1 2 2 3 4 5', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'sort each', tone: 'faint', dashed: true },
        ],
        footer: 'This time: test each gap between two books for a safe cut.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Stack trays, or test every gap?',
      tone: 'pink',
      body: [
        'The main way stacks [[purple|trays]], one per group, and merges trays when a small book turns up late.',
        'This way tests each **gap** between two books on its own. A cut there is safe when the [[orange|biggest]] book left of it is no bigger than the [[blue|smallest]] book right of it. Count the safe gaps and add 1.',
      ],
      note: 'Both take O(n) time. This way always keeps a full extra row (one smallest-to-the-right per book), so it is O(n) space every time.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the groups',
        cards: [
          {
            title: 'Tray stack',
            lines: ['one tray per group', 'a late small book merges', 'count trays at the end'],
            value: 'one pass',
            tone: 'purple',
            icon: 'plates',
          },
          {
            title: 'Safe cuts',
            lines: ['smallest book to the right', 'biggest book so far', 'cut where big ≤ small'],
            value: 'two passes',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the safe-cut test.',
      },
    },
    {
      id: 'safe-cut',
      label: 'A safe cut',
      title: 'When is a cut safe?',
      tone: 'orange',
      body: [
        'Sorting a group only moves books **inside** it. So after a cut, every book on the left must belong before every book on the right.',
        'That holds exactly when the [[orange|biggest]] book on the left (its max) is no bigger than the [[blue|smallest]] book on the right (its min).',
      ],
      note: 'Equal is fine: two equal books are in order either way round.',
      scene: {
        kind: 'array',
        headline: 'Test one gap at a time',
        rows: [{ label: 'shelf', values: shelf }],
        frames: [
          {
            hint: 'Cut after the 1? Left max: 1. Right min: 2. 1 ≤ 2, so this cut is safe.',
            marks: [
              { from: 0, to: 0, tone: 'orange', style: 'bracket' },
              { from: 1, to: 5, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'left max', value: '1', tone: 'orange' },
              { label: 'right min', value: '2', tone: 'blue' },
            ],
            say: { text: '1 ≤ 2: safe ✓', tone: 'green' },
          },
          {
            hint: 'Cut after the 3? Left max: 3. Right min: 2. 3 > 2: that 2 would have to slide left.',
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { from: 2, to: 5, tone: 'blue', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'left max', value: '3', tone: 'orange' },
              { label: 'right min', value: '2', tone: 'blue' },
            ],
            say: { text: '3 > 2: not safe ✗', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'suffix',
      label: 'Smallest to the right',
      title: 'Fill the smallest-to-the-right row',
      tone: 'blue',
      body: [
        'To test every gap quickly, first walk the shelf **right to left**. Under each book, write the smallest book from there to the end: suffixMinimum.',
        'Each box is just the smaller of its own book and the box to its right.',
      ],
      note: 'One walk fills the whole row. Later, the smallest book right of any gap is one look away.',
      scene: {
        kind: 'array',
        headline: 'suffixMinimum, from the right',
        rows: [
          { label: 'shelf', values: shelf, showIndex: false },
          { label: 'min right', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start at the end: from book 5 on, the smallest is 5 itself.',
            values: [shelf, ['', '', '', '', '', 5]],
            pointers: [{ row: 1, at: 5, label: 'index', tone: 'blue' }],
            marks: [{ row: 1, from: 5, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Index 4: book 2 is smaller than 5. Write 2.',
            values: [shelf, ['', '', '', '', 2, 5]],
            pointers: [{ row: 1, at: 4, label: 'index', tone: 'blue' }],
            marks: [{ row: 1, from: 4, tone: 'blue', style: 'fill' }],
            hops: [{ row: 1, from: 5, to: 4, tone: 'blue', label: 'min' }],
          },
          {
            hint: 'Index 3: book 4 is bigger than 2. Keep 2.',
            values: [shelf, ['', '', '', 2, 2, 5]],
            pointers: [{ row: 1, at: 3, label: 'index', tone: 'blue' }],
            marks: [{ row: 1, from: 3, tone: 'blue', style: 'fill' }],
            hops: [{ row: 1, from: 4, to: 3, tone: 'blue', label: 'min' }],
          },
          {
            hint: 'Index 2: book 2 ties the 2. Still 2.',
            values: [shelf, ['', '', 2, 2, 2, 5]],
            pointers: [{ row: 1, at: 2, label: 'index', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'fill' }],
            hops: [{ row: 1, from: 3, to: 2, tone: 'blue', label: 'min' }],
          },
          {
            hint: 'Index 1: book 3 is bigger than 2. Keep 2.',
            values: [shelf, ['', 2, 2, 2, 2, 5]],
            pointers: [{ row: 1, at: 1, label: 'index', tone: 'blue' }],
            marks: [{ row: 1, from: 1, tone: 'blue', style: 'fill' }],
            hops: [{ row: 1, from: 2, to: 1, tone: 'blue', label: 'min' }],
          },
          {
            hint: 'Index 0: book 1 is smaller than 2. Write 1. The row is full.',
            values: [shelf, minRight],
            pointers: [{ row: 1, at: 0, label: 'index', tone: 'blue' }],
            marks: [{ row: 1, from: 0, to: 5, tone: 'blue', style: 'done' }],
            say: { text: 'min right: 1, 2, 2, 2, 2, 5', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Test every gap',
      title: 'Walk right, testing each gap',
      tone: 'green',
      body: [
        'Now walk **left to right**, keeping the [[orange|biggest]] book seen so far: prefixMaximum. At each gap, compare it with the [[blue|smallest]] book just after the gap.',
        'chunks starts at 1, the whole shelf. Every safe gap adds one more group.',
      ],
      note: 'The loop stops one book early: after the last book there is no gap to test.',
      scene: {
        kind: 'array',
        headline: 'Biggest so far vs smallest after the gap',
        rows: [
          { label: 'shelf', values: shelf },
          { label: 'min right', values: minRight, showIndex: false },
          { label: 'max left', values: ['', '', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'chunks = 1: the whole shelf is one group. prefixMaximum starts at the first book, 1.',
            marks: groups([0, 5]),
            board: [
              { label: 'max so far', value: '1', tone: 'orange' },
              { label: 'chunks', value: '1' },
            ],
          },
          {
            hint: 'Index 0: max so far 1, min after the gap 2. 1 ≤ 2: safe cut! chunks = 2.',
            values: [shelf, minRight, [1, '', '', '', '', '']],
            pointers: at(0),
            links: [{ from: [2, 0], to: [1, 1], tone: 'green', label: '1 ≤ 2' }],
            marks: groups([0, 0], [1, 5]),
            board: [
              { label: 'max so far', value: '1', tone: 'orange' },
              { label: 'chunks', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Index 1: book 3 is the new max. Min after the gap: 2. 3 > 2: no cut.',
            values: [shelf, minRight, [1, 3, '', '', '', '']],
            pointers: at(1),
            links: [{ from: [2, 1], to: [1, 2], tone: 'red', label: '3 > 2' }],
            marks: groups([0, 0], [1, 5]),
            board: [
              { label: 'max so far', value: '3', tone: 'orange' },
              { label: 'chunks', value: '2' },
            ],
          },
          {
            hint: 'Index 2: max still 3, min after the gap 2. 3 > 2: no cut.',
            values: [shelf, minRight, [1, 3, 3, '', '', '']],
            pointers: at(2),
            links: [{ from: [2, 2], to: [1, 3], tone: 'red', label: '3 > 2' }],
            marks: groups([0, 0], [1, 5]),
            board: [
              { label: 'max so far', value: '3', tone: 'orange' },
              { label: 'chunks', value: '2' },
            ],
          },
          {
            hint: 'Index 3: book 4 is the new max. Min after the gap: 2. 4 > 2: no cut.',
            values: [shelf, minRight, [1, 3, 3, 4, '', '']],
            pointers: at(3),
            links: [{ from: [2, 3], to: [1, 4], tone: 'red', label: '4 > 2' }],
            marks: groups([0, 0], [1, 5]),
            board: [
              { label: 'max so far', value: '4', tone: 'orange' },
              { label: 'chunks', value: '2' },
            ],
          },
          {
            hint: 'Index 4: max still 4, min after the gap 5. 4 ≤ 5: safe cut! chunks = 3.',
            values: [shelf, minRight, [1, 3, 3, 4, 4, '']],
            pointers: at(4),
            links: [{ from: [2, 4], to: [1, 5], tone: 'green', label: '4 ≤ 5' }],
            marks: groups([0, 0], [1, 4], [5, 5]),
            board: [
              { label: 'max so far', value: '4', tone: 'orange' },
              { label: 'chunks', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'No gap after the last book, so the loop ends. chunks = 3: 1 | 3 2 4 2 | 5.',
            marks: [
              ...groups([0, 0], [1, 4], [5, 5]),
              { row: 0, from: 0, to: 5, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'chunks', value: '3', tone: 'green' }],
            say: { text: 'two safe gaps + 1 = three groups', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'copies',
      label: 'Equal books',
      title: 'Equal books can stay apart',
      tone: 'purple',
      body: [
        'This puzzle allows copies, so try the shelf 2, 1, 3, 4, 4. Its smallest-to-the-right row is 1, 1, 3, 4, 4.',
        'The last gap sits between two 4s. Max on the left: 4. Min on the right: 4. The test is **no bigger than**, so equal passes: that cut is safe.',
      ],
      note: 'With “smaller than” instead, the two 4s would be glued together and the answer would drop to 3.',
      scene: {
        kind: 'array',
        headline: 'Books 2, 1, 3, 4, 4',
        rows: [
          { label: 'shelf', values: copies },
          { label: 'min right', values: copiesMin, showIndex: false },
          { label: 'max left', values: ['', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'The min-right row, filled right to left: 1, 1, 3, 4, 4. chunks = 1.',
            marks: groups([0, 4]),
            board: [{ label: 'chunks', value: '1' }],
          },
          {
            hint: 'Index 0: max 2, min after the gap 1. 2 > 1: that 1 must slide left. No cut.',
            values: [copies, copiesMin, [2, '', '', '', '']],
            pointers: at(0),
            links: [{ from: [2, 0], to: [1, 1], tone: 'red', label: '2 > 1' }],
            marks: groups([0, 4]),
            board: [{ label: 'chunks', value: '1' }],
          },
          {
            hint: 'Index 1: max still 2, min after the gap 3. 2 ≤ 3: safe! chunks = 2.',
            values: [copies, copiesMin, [2, 2, '', '', '']],
            pointers: at(1),
            links: [{ from: [2, 1], to: [1, 2], tone: 'green', label: '2 ≤ 3' }],
            marks: groups([0, 1], [2, 4]),
            board: [{ label: 'chunks', value: '2', tone: 'green' }],
          },
          {
            hint: 'Index 2: max 3, min after the gap 4. 3 ≤ 4: safe! chunks = 3.',
            values: [copies, copiesMin, [2, 2, 3, '', '']],
            pointers: at(2),
            links: [{ from: [2, 2], to: [1, 3], tone: 'green', label: '3 ≤ 4' }],
            marks: groups([0, 1], [2, 2], [3, 4]),
            board: [{ label: 'chunks', value: '3', tone: 'green' }],
          },
          {
            hint: 'Index 3: max 4, min after the gap 4. 4 ≤ 4: equal is safe! chunks = 4.',
            values: [copies, copiesMin, [2, 2, 3, 4, '']],
            pointers: at(3),
            links: [{ from: [2, 3], to: [1, 4], tone: 'green', label: '4 ≤ 4' }],
            marks: [
              ...groups([0, 1], [2, 2], [3, 3], [4, 4]),
              { row: 0, from: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'chunks', value: '4', tone: 'green' }],
            say: { text: '2 1 | 3 | 4 | 4 → four groups', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three groups for the first shelf',
      tone: 'pink',
      body: [
        'For 1, 3, 2, 4, 2, 5 two gaps passed the test, so chunks = 1 + 2 = **3**: 1 | 3 2 4 2 | 5.',
        'Each helper sorts their group. The middle helper turns 3, 2, 4, 2 into 2, 2, 3, 4, and the whole shelf is in order.',
      ],
      note: 'Answer: 3. (The copies shelf 2, 1, 3, 4, 4 gives 4.)',
      scene: {
        kind: 'array',
        headline: 'Each helper sorts one group',
        rows: [{ label: 'shelf', values: shelf }],
        frames: [
          {
            hint: 'The three groups, cut at the two safe gaps.',
            marks: groups([0, 0], [1, 4], [5, 5]),
            board: [{ label: 'chunks', value: '3', tone: 'green' }],
          },
          {
            hint: 'Each helper sorts their own group. The shelf reads 1, 2, 2, 3, 4, 5. Sorted!',
            values: [[1, 2, 2, 3, 4, 5]],
            marks: [
              ...groups([0, 0], [1, 4], [5, 5]),
              { from: 0, to: 5, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'chunks', value: '3', tone: 'green' }],
            say: { text: 'three helpers, one sorted shelf ✓', tone: 'green' },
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
        'suffixMinimum is the smallest-to-the-right row, filled by the first loop from the back. The second loop walks the gaps, keeping prefixMaximum, and counts every safe cut.',
      ],
      note: 'The test reads suffixMinimum[index+1]: the smallest book just after the gap, not at it.',
      scene: {
        kind: 'code',
        code: 'func maxChunksToSorted(arr []int) int {\n\tif len(arr) == 0 {\n\t\treturn 0\n\t}\n\tsuffixMinimum := make([]int, len(arr))\n\tsuffixMinimum[len(arr)-1] = arr[len(arr)-1]\n\tfor index := len(arr) - 2; index >= 0; index-- {\n\t\tsuffixMinimum[index] = suffixMinimum[index+1]\n\t\tif arr[index] < suffixMinimum[index] {\n\t\t\tsuffixMinimum[index] = arr[index]\n\t\t}\n\t}\n\tchunks := 1\n\tprefixMaximum := arr[0]\n\tfor index := 0; index < len(arr)-1; index++ {\n\t\tif arr[index] > prefixMaximum {\n\t\t\tprefixMaximum = arr[index]\n\t\t}\n\t\tif prefixMaximum <= suffixMinimum[index+1] {\n\t\t\tchunks++\n\t\t}\n\t}\n\treturn chunks\n}\n',
        notes: [
          {
            match: 'if len(arr) == 0',
            note: 'no books, no groups',
            tone: 'red',
            role: 'guard',
            why: 'The rows below start from the first and last book, which an empty shelf does not have.',
          },
          {
            match: 'return 0',
            note: 'nothing to split',
            tone: 'red',
            role: 'result',
            why: 'An empty shelf has no groups at all.',
          },
          {
            match: 'suffixMinimum := make([]int, len(arr))',
            note: 'the smallest-to-the-right row',
            tone: 'blue',
            role: 'setup',
            why: 'Writing the smallest book to the right for every spot lets each gap be tested in one look — at the cost of n boxes.',
          },
          {
            match: 'suffixMinimum[len(arr)-1] = arr[len(arr)-1]',
            note: 'last box: the last book itself',
            tone: 'blue',
            role: 'store',
            why: 'Nothing stands right of the last book, so it is its own smallest.',
          },
          {
            match: 'index := len(arr) - 2; index >= 0',
            note: 'walk right to left',
            tone: 'blue',
            role: 'loop',
            why: 'Each box depends on the box to its right, so the row fills from the back.',
          },
          {
            match: 'suffixMinimum[index] = suffixMinimum[index+1]',
            note: 'copy the smallest from the right',
            tone: 'blue',
            role: 'store',
            why: 'The smallest book further right is still there — unless this book is smaller.',
          },
          {
            match: 'if arr[index] < suffixMinimum[index]',
            note: 'a smaller book? it is the new min',
            tone: 'blue',
            role: 'compare',
            why: 'Each box is the smaller of its own book and the box to its right.',
          },
          {
            match: 'suffixMinimum[index] = arr[index]',
            note: 'this book takes over',
            tone: 'blue',
            role: 'store',
            why: 'The row ends as 1, 2, 2, 2, 2, 5 for our shelf.',
          },
          {
            match: 'chunks := 1',
            note: 'the whole shelf is one group',
            tone: 'purple',
            role: 'setup',
            why: 'Even with no safe cut, the whole shelf is one group; each safe gap adds one more.',
          },
          {
            match: 'prefixMaximum := arr[0]',
            note: 'biggest book so far',
            tone: 'orange',
            role: 'setup',
            why: 'The left side of the first gap holds just the first book.',
          },
          {
            match: 'index := 0; index < len(arr)-1',
            note: 'every gap, left to right',
            tone: 'green',
            role: 'loop',
            why: 'Instead of stacking trays, this way tests each of the n − 1 gaps on its own.',
          },
          {
            match: 'if arr[index] > prefixMaximum',
            note: 'a bigger book on the left?',
            tone: 'orange',
            role: 'compare',
            why: 'The biggest book left of the gap must be known before the gap can be tested.',
          },
          {
            match: 'prefixMaximum = arr[index]',
            note: 'a new biggest book',
            tone: 'orange',
            role: 'update',
            why: 'Once the 3 and then the 4 appear, the max grows and the next gaps fail.',
          },
          {
            match: 'if prefixMaximum <= suffixMinimum[index+1]',
            note: 'max left ≤ min right: a safe cut',
            tone: 'green',
            role: 'compare',
            why: 'Using ≤ lets equal books sit on both sides, like the two 4s in 2, 1, 3, 4, 4.',
          },
          {
            match: 'chunks++',
            note: 'one more group',
            tone: 'green',
            role: 'update',
            why: 'Two gaps pass on our shelf, after the 1 and before the 5, so chunks reaches 3.',
          },
          {
            match: 'return chunks',
            note: 'the number of groups',
            tone: 'pink',
            role: 'result',
            why: 'Every safe gap was counted, so this is the most groups the helpers can share.',
          },
        ],
        cost: {
          time: 'one walk right to left, one left to right → O(n)',
          space: 'a full smallest-to-the-right row → O(n)',
        },
      },
    },
  ],
};

export default spec;
