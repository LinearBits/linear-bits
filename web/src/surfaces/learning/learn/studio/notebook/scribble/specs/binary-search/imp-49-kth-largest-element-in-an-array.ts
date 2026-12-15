import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [3, 2, 1, 5, 6, 4], k = 2 → 5.
 * kthLargest copies a and asks btQuickSelect for k' = n + 1 − k = 5 (5th smallest, spot 4).
 * Trace from the catalog solution (instrumented):
 *   select(0, 5): pivot 3, pos 0.
 *     i 1: 2 < 3 → pos 1, swap(1, 1) (no change). i 2: 1 < 3 → pos 2, swap(2, 2).
 *     i 3, 4, 5: 5, 6, 4 ≥ 3 → skip. Final swap(0, 2) → [1, 2, 3, 5, 6, 4]. pivotIdx 2.
 *     goal 4 > 2 → select(3, 5).
 *   select(3, 5): pivot 5, pos 3.
 *     i 4: 6 ≥ 5 → skip. i 5: 4 < 5 → pos 4, swap(4, 5) → [1, 2, 3, 5, 4, 6].
 *     Final swap(3, 4) → [1, 2, 3, 4, 5, 6]. pivotIdx 4 = goal → return 5.
 */

const start = [3, 2, 1, 5, 6, 4];
const afterFirst = [1, 2, 3, 5, 6, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-49-kth-largest-element-in-an-array',
  title: 'How Kth Largest works',
  kicker: 'Six number cards, one picked as the divider, and only one side kept each time',
  steps: [
    {
      id: 'story',
      label: 'Six cards',
      title: 'Which card is the 2nd biggest?',
      tone: 'teal',
      body: [
        'Six number cards lie on the table in a jumble: **3, 2, 1, 5, 6, 4**.',
        'Find the [[pink|2nd largest]] number. If two cards had the same number, each would count on its own place in the line.',
      ],
      note: 'k = 2 here. k = 1 would mean the biggest card.',
      scene: {
        kind: 'story',
        headline: 'k = 2: the 2nd largest card',
        props: [
          { icon: 'cards', label: 'Six cards', sub: '3 2 1 5 6 4', tone: 'orange', badge: '6' },
          { icon: 'trophy', label: '2nd largest', sub: 'k = 2', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 1, label: 'pick one', tone: 'faint', dashed: true }],
        footer: 'Without sorting the whole pile, if we can.',
      },
    },
    {
      id: 'flip',
      label: 'Count from the left',
      title: '2nd largest = the card in spot 4',
      tone: 'purple',
      body: [
        'Picture the cards sorted small to big. The 2nd largest is 2nd from the right end. With 6 cards that is spot **6 − 2 = 4**, counting from 0.',
        'So the job becomes: find the card that [[purple|belongs in spot 4]]. The code asks for the 5th smallest (n + 1 − k = 5), which is that same spot.',
      ],
      note: 'This sorted row is only a picture of the goal. The code never sorts the cards.',
      scene: {
        kind: 'array',
        headline: 'Where would each card sit if sorted?',
        rows: [{ label: 'sorted', values: [1, 2, 3, 4, 5, 6] }],
        frames: [
          {
            hint: 'Sorted, the 2nd largest sits 2nd from the right: spot 4.',
            pointers: [{ at: 4, label: 'goal', tone: 'green' }],
            marks: [{ from: 4, tone: 'green', style: 'ring' }],
            board: [
              { label: 'goal spot', value: '6 − 2 = 4', tone: 'green' },
              { label: 'k′', value: '5th smallest' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Sort everything?',
      title: 'Sort it all, or only one side?',
      tone: 'pink',
      body: [
        'Sorting every card works, but most of that work is wasted: we never care about the order of the small cards.',
        'Better: pick a **divider** card. Move the smaller cards to its left. The divider then lands in its true sorted spot. Is that spot 4? If not, keep only the side that holds spot 4.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the card for spot 4',
        cards: [
          {
            title: 'Sort all cards',
            lines: ['puts every card', 'in order', 'even ones we skip'],
            value: 'n log n',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Divide and drop',
            lines: ['one divider places', 'itself, then keep', 'only one side'],
            value: 'about n',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'This is called quickselect.',
      },
    },
    {
      id: 'split-one',
      label: 'First divider',
      title: 'Divider 3: smaller cards go left',
      tone: 'orange',
      body: [
        'The first card, [[purple|3]], is the divider. Finger [[blue|pos]] marks the end of the “smaller than 3” pile. Finger [[orange|i]] walks over the other cards.',
        'A card smaller than 3? pos moves one right and that card swaps into pos. At the end, 3 swaps into pos, its true spot.',
      ],
      note: 'Here 2 and 1 are already in place, so their swaps change nothing.',
      scene: {
        kind: 'array',
        headline: 'Split spots 0–5 around 3',
        rows: [{ label: 'cards', values: start }],
        frames: [
          {
            hint: 'Divider = 3, the first card. pos starts on it: no smaller cards yet.',
            pointers: [
              { at: 0, label: 'pivot', tone: 'purple' },
              { at: 0, label: 'pos', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '3', tone: 'purple' },
              { label: 'goal', value: 'spot 4', tone: 'green' },
            ],
          },
          {
            hint: 'i = 1: 2 < 3. pos moves to 1. It swaps with itself, so nothing moves.',
            pointers: [
              { at: 0, label: 'pivot', tone: 'purple' },
              { at: 1, label: 'pos', tone: 'blue' },
              { at: 1, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '3', tone: 'purple' },
              { label: '2 < 3', value: 'pos = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 2: 1 < 3. pos moves to 2. Again it swaps with itself.',
            pointers: [
              { at: 0, label: 'pivot', tone: 'purple' },
              { at: 2, label: 'pos', tone: 'blue' },
              { at: 2, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '3', tone: 'purple' },
              { label: '1 < 3', value: 'pos = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 3, 4, 5: the cards 5, 6, 4 are not smaller than 3. pos stays at 2.',
            pointers: [
              { at: 0, label: 'pivot', tone: 'purple' },
              { at: 2, label: 'pos', tone: 'blue' },
              { at: 5, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, to: 5, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'pivot', value: '3', tone: 'purple' },
              { label: 'skipped', value: '5, 6, 4' },
            ],
          },
          {
            hint: 'Swap the divider into pos: 3 and 1 trade places. 3 is now in spot 2.',
            values: [afterFirst],
            pointers: [{ at: 2, label: 'pos', tone: 'blue' }],
            hops: [{ from: 0, to: 2, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'purple', style: 'done' },
            ],
            board: [
              { label: 'pivot spot', value: '2', tone: 'purple' },
              { label: 'goal', value: 'spot 4', tone: 'green' },
            ],
          },
          {
            hint: 'Goal spot 4 is right of 2. The left side 1, 2 can never hold it: drop it.',
            pointers: [
              { at: 2, label: 'pivot', tone: 'purple' },
              { at: 4, label: 'goal', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'next', value: 'spots 3–5 only', tone: 'green' }],
            say: { text: 'everything left of 3 is smaller, so it is not our card', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'split-two',
      label: 'Second divider',
      title: 'Divider 5 lands right on the goal',
      tone: 'green',
      body: [
        'Only spots 3 to 5 are left: **5, 6, 4**. The first of them, [[purple|5]], is the new divider, and pos starts on it.',
        'This time a real swap happens: 4 is smaller than 5, so it jumps left over the 6.',
      ],
      scene: {
        kind: 'array',
        headline: 'Split spots 3–5 around 5',
        rows: [{ label: 'cards', values: afterFirst }],
        frames: [
          {
            hint: 'Divider = 5 in spot 3. pos starts on it.',
            pointers: [
              { at: 3, label: 'pivot', tone: 'purple' },
              { at: 3, label: 'pos', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '5', tone: 'purple' },
              { label: 'goal', value: 'spot 4', tone: 'green' },
            ],
          },
          {
            hint: 'i = 4: 6 is not smaller than 5. Skip it.',
            pointers: [
              { at: 3, label: 'pivot', tone: 'purple' },
              { at: 3, label: 'pos', tone: 'blue' },
              { at: 4, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '5', tone: 'purple' },
              { label: '6 ≥ 5', value: 'skip' },
            ],
          },
          {
            hint: 'i = 5: 4 < 5. pos moves to 4, and 4 swaps with the 6.',
            values: [[1, 2, 3, 5, 4, 6]],
            pointers: [
              { at: 3, label: 'pivot', tone: 'purple' },
              { at: 4, label: 'pos', tone: 'blue' },
              { at: 5, label: 'i', tone: 'orange' },
            ],
            hops: [{ from: 4, to: 5, tone: 'blue', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'pivot', value: '5', tone: 'purple' },
              { label: '4 < 5', value: 'pos = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Swap the divider into pos: 5 and 4 trade places. 5 lands in spot 4.',
            values: [[1, 2, 3, 4, 5, 6]],
            pointers: [
              { at: 4, label: 'pos', tone: 'blue' },
              { at: 4, label: 'goal', tone: 'green' },
            ],
            hops: [{ from: 3, to: 4, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pivot spot', value: '4', tone: 'purple' },
              { label: 'goal', value: 'spot 4', tone: 'green' },
              { label: 'answer', value: '5', tone: 'green' },
            ],
            say: { text: 'the divider landed on the goal spot: done!', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 2nd largest card is 5',
      tone: 'pink',
      body: [
        'Two dividers were enough. The first, 3, landed in spot 2 and let us drop the cards 1 and 2. The second, 5, landed exactly in spot 4.',
        'So the 2nd largest of 3, 2, 1, 5, 6, 4 is [[green|5]]. Only 6 is bigger.',
      ],
      note: 'The cards ended up fully sorted only by luck. Usually the dropped sides stay jumbled.',
      scene: {
        kind: 'array',
        headline: 'The card in spot 4',
        rows: [{ label: 'cards', values: [1, 2, 3, 4, 5, 6] }],
        frames: [
          {
            hint: 'Spot 4 holds 5. Only the 6 to its right is bigger.',
            pointers: [{ at: 4, label: 'k = 2', tone: 'green' }],
            marks: [
              { from: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'dividers', value: '2 (3, then 5)' },
              { label: 'answer', value: '5', tone: 'green' },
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
        'kthLargest copies the cards and asks for the (n + 1 − k)th smallest. btPartition is one divider pass with pos and i. btQuickSelect keeps only the side that holds the goal spot.',
      ],
      note: 'kthSmallest is a helper for the k-th smallest card; kthLargest does not use it.',
      scene: {
        kind: 'code',
        code: 'func kthLargest(a []int, k int) int {\n\tn := len(a)\n\tarr := make([]int, n)\n\tcopy(arr, a)\n\treturn btQuickSelect(arr, 0, n-1, n+1-k)\n}\n\nfunc kthSmallest(a []int, k int) int {\n\tn := len(a)\n\tarr := make([]int, n)\n\tcopy(arr, a)\n\treturn btQuickSelect(arr, 0, n-1, k)\n}\n\nfunc btQuickSelect(a []int, start, end, k int) int {\n\tif start == end {\n\t\treturn a[start]\n\t}\n\tpivotIdx := btPartition(a, start, end)\n\tif pivotIdx == k-1 {\n\t\treturn a[pivotIdx]\n\t}\n\tif k-1 < pivotIdx {\n\t\treturn btQuickSelect(a, start, pivotIdx-1, k)\n\t}\n\treturn btQuickSelect(a, pivotIdx+1, end, k)\n}\n\nfunc btPartition(a []int, start, end int) int {\n\tpivot := a[start]\n\tpos := start\n\tfor i := start + 1; i <= end; i++ {\n\t\tif a[i] < pivot {\n\t\t\tpos++\n\t\t\ta[pos], a[i] = a[i], a[pos]\n\t\t}\n\t}\n\ta[start], a[pos] = a[pos], a[start]\n\treturn pos\n}\n',
        notes: [
          {
            match: 'n := len(a)',
            note: 'six cards',
            tone: 'teal',
            role: 'setup',
            why: 'n turns "2nd largest" into a spot counted from the small end.',
          },
          {
            match: 'arr := make([]int, n)',
            note: 'room for a copy',
            tone: 'teal',
            role: 'setup',
            why: "The divider passes shuffle cards around; the caller's cards stay untouched.",
          },
          {
            match: 'copy(arr, a)',
            note: 'work on a copy of the cards',
            tone: 'teal',
            role: 'setup',
            why: 'Quickselect swaps in place, so it gets its own copy.',
          },
          {
            match: 'return btQuickSelect(arr, 0, n-1, n+1-k)',
            note: '2nd largest = 5th smallest',
            tone: 'purple',
            role: 'recurse',
            why: '6 + 1 − 2 = 5: the 5th smallest sits in spot 4, same as 2nd from the right.',
          },
          {
            match: 'n := len(a)',
            note: 'the same setup, for kth smallest',
            tone: 'teal',
            role: 'setup',
            why: 'A twin helper that asks for k directly.',
          },
          {
            match: 'arr := make([]int, n)',
            note: 'room for a copy',
            tone: 'teal',
            role: 'setup',
            why: "Same reason: never reorder the caller's cards.",
          },
          {
            match: 'copy(arr, a)',
            note: 'copy the cards',
            tone: 'teal',
            role: 'setup',
            why: 'Quickselect works in place.',
          },
          {
            match: 'return btQuickSelect(arr, 0, n-1, k)',
            note: 'kth smallest needs no flip',
            tone: 'purple',
            role: 'recurse',
            why: 'Counting from the small end already matches the spot.',
          },
          {
            match: 'if start == end',
            note: 'one card left: it must be the one',
            tone: 'teal',
            role: 'guard',
            why: 'A window of one card can only hold the goal spot.',
          },
          {
            match: 'return a[start]',
            note: 'that card is the answer',
            tone: 'teal',
            role: 'result',
            why: 'No divider pass needed.',
          },
          {
            match: 'pivotIdx := btPartition(a, start, end)',
            note: 'split around a divider',
            tone: 'purple',
            role: 'recurse',
            why: 'The divider lands in its true sorted spot: 3 lands in spot 2, then 5 in spot 4.',
          },
          {
            match: 'if pivotIdx == k-1',
            note: 'divider landed on the goal spot',
            tone: 'green',
            role: 'compare',
            why: 'k − 1 turns "5th smallest" into spot 4.',
          },
          {
            match: 'return a[pivotIdx]',
            note: 'answer: 5',
            tone: 'green',
            role: 'result',
            why: 'The second divider lands exactly in spot 4.',
          },
          {
            match: 'if k-1 < pivotIdx',
            note: 'goal is left of the divider?',
            tone: 'blue',
            role: 'compare',
            why: 'Then the cards right of it can be dropped.',
          },
          {
            match: 'return btQuickSelect(a, start, pivotIdx-1, k)',
            note: 'keep the left side',
            tone: 'blue',
            role: 'recurse',
            why: 'Only the side that holds the goal is searched again.',
          },
          {
            match: 'return btQuickSelect(a, pivotIdx+1, end, k)',
            note: 'goal is right: keep the right side',
            tone: 'blue',
            role: 'recurse',
            why: 'Divider 3 lands in spot 2 < 4, so 1, 2 and the divider itself are dropped: only spots 3–5 are searched again.',
          },
          {
            match: 'pivot := a[start]',
            note: 'the first card is the divider',
            tone: 'purple',
            role: 'setup',
            why: '3 in the first pass, 5 in the second.',
          },
          {
            match: 'pos := start',
            note: 'end of the "smaller" pile',
            tone: 'blue',
            role: 'setup',
            why: 'The pile starts empty, right at the divider.',
          },
          {
            match: 'for i := start + 1; i <= end',
            note: 'walk the other cards',
            tone: 'orange',
            role: 'loop',
            why: 'Every card is compared with the divider once.',
          },
          {
            match: 'if a[i] < pivot',
            note: 'smaller card: grow the left pile',
            tone: 'blue',
            role: 'compare',
            why: 'In pass two only the 4 is smaller than 5.',
          },
          {
            match: 'pos++',
            note: 'make room in the pile',
            tone: 'blue',
            role: 'move',
            why: 'The pile grows by one slot.',
          },
          {
            match: 'a[pos], a[i] = a[i], a[pos]',
            note: 'swap the small card into the pile',
            tone: 'blue',
            role: 'move',
            why: '4 jumps left over the 6: 5, 6, 4 → 5, 4, 6.',
          },
          {
            match: 'a[start], a[pos] = a[pos], a[start]',
            note: 'divider swaps into its true spot',
            tone: 'purple',
            role: 'move',
            why: 'Smaller cards on its left, bigger on its right — so its spot is final.',
          },
          {
            match: 'return pos',
            note: "the divider's spot",
            tone: 'purple',
            role: 'result',
            why: 'Tells quickselect which side to keep.',
          },
        ],
        cost: {
          time: 'about n + n/2 + … on average → O(n); worst case O(n²)',
          space: 'a copy of the cards, plus the call stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
