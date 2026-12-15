import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [3, 5, 8, 0, 0, 0, 0], m = 3, b = [1, 4, 6, 9], n = 4
 *   → a = [1, 3, 4, 5, 6, 8, 9].
 * The smaller front book goes onto the spare table (a tie takes yours):
 *   3 vs 1 → 1 · 3 vs 4 → 3 · 5 vs 4 → 4 · 5 vs 6 → 5 · 8 vs 6 → 6 · 8 vs 9 → 8
 *   yours used up (left = 3) → box leftover 9 → table 1 3 4 5 6 8 9 → copied onto the shelf.
 * Second walk: a = [1, 2, 7, 0, 0], m = 3, b = [5, 6], n = 2:
 *   1, 2, 5, 6, then your leftover 7 → [1, 2, 5, 6, 7].
 */

const e = '';
const shelf: ArrayScene['rows'] = [
  { label: 'shelf', values: [3, 5, 8, 0, 0, 0, 0] },
  { label: 'box', values: [1, 4, 6, 9] },
  { label: 'table', values: [e, e, e, e, e, e, e] },
];
const shelfRow = [3, 5, 8, 0, 0, 0, 0];
const boxRow = [1, 4, 6, 9];

const smallShelf: ArrayScene['rows'] = [
  { label: 'shelf', values: [1, 2, 7, 0, 0] },
  { label: 'box', values: [5, 6] },
  { label: 'table', values: [e, e, e, e, e] },
];
const smallShelfRow = [1, 2, 7, 0, 0];
const smallBoxRow = [5, 6];

const goCode =
  'func mergeTwoSortedArrays(a []int, m int, b []int, n int) {\n\tmerged := make([]int, 0, m+n)\n\tleft, right := 0, 0\n\tfor left < m && right < n {\n\t\tif a[left] <= b[right] {\n\t\t\tmerged = append(merged, a[left])\n\t\t\tleft++\n\t\t} else {\n\t\t\tmerged = append(merged, b[right])\n\t\t\tright++\n\t\t}\n\t}\n\tmerged = append(merged, a[left:m]...)\n\tmerged = append(merged, b[right:n]...)\n\tcopy(a, merged)\n}\n';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-merge-two-sorted-arrays',
  solution: {
    approachId: 'front-buffer-merge',
    label: 'Front-buffer merge',
    file: 'variants/front-buffer-merge.go',
  },
  title: 'Merge sorted arrays on a spare table',
  kicker: 'A comic shelf, a box of new volumes, and a spare table to line them up on',
  steps: [
    {
      id: 'story',
      label: 'The comic shelf',
      title: 'One shelf, all in order',
      tone: 'teal',
      body: [
        'Your shelf holds comic volumes 3, 5 and 8, in order, followed by [[yellow|four empty slots]] (the code marks them with 0).',
        'Your cousin hands you a box with volumes 1, 4, 6 and 9, also in order. Get all seven onto **your shelf**, in order.',
      ],
      note: 'The shelf has exactly enough slots: 3 of yours + 4 from the box = 7.',
      scene: {
        kind: 'story',
        headline: 'Fit seven volumes in order on one shelf',
        props: [
          { icon: 'shelf', label: 'Your shelf', sub: '3 5 8 + 4 empty', tone: 'blue' },
          { icon: 'box', label: 'Cousin’s box', sub: '1 4 6 9', tone: 'orange' },
          { icon: 'book', label: 'All in order', sub: 'on one shelf', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'fit in', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: line them up on a spare table, then copy back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill from the back, or a spare table?',
      tone: 'pink',
      body: [
        'The main way fills your shelf [[green|from the back]], biggest first, straight into the empty slots — no extra space at all.',
        'This way starts at the **front** instead. Front-first on the shelf itself would squash your books, so it lines the books up on a [[orange|spare table]] first, then copies the table back onto the shelf.',
      ],
      note: 'Both are O(m + n), but this way moves each book twice: onto the table, then back. And the spare table is as long as the whole shelf.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to merge',
        cards: [
          {
            title: 'Back first',
            lines: ['biggest into the last slot', 'fill right to left', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Spare table',
            lines: ['smaller front book first', 'line them up on a table', 'then copy it all back'],
            value: 'O(m+n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the spare table.',
      },
    },
    {
      id: 'idea',
      label: 'Smaller front first',
      title: 'The smaller front book goes first',
      tone: 'orange',
      body: [
        'Your smallest book is the [[blue|front one on your shelf]]; the box’s smallest is [[orange|its front one]]. The smaller of those two is the smallest book of all — it starts the table.',
        'Then compare the next two fronts, and the next. On a tie, **your** book goes first.',
      ],
      note: 'left = your next book, right = the box’s next book.',
      scene: {
        kind: 'array',
        headline: 'Your 3 or the box’s 1?',
        rows: shelf,
        frames: [
          {
            hint: 'Your front book is 3, the box’s front book is 1. The smaller one, 1, goes first.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
            ],
            say: { text: '1 < 3, so 1 starts the table', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the table',
      title: 'Line the books up on the table',
      tone: 'green',
      body: [
        'Each move: compare your next book with the box’s next book, put the [[green|smaller]] one at the end of the table, and step that finger along.',
        'Your shelf isn’t touched yet. Crossed-out books are already on the table.',
      ],
      note: 'Green ticks = table slots filled, in order, from the front.',
      scene: {
        kind: 'array',
        headline: 'Smaller of the two → end of the table',
        rows: shelf,
        frames: [
          {
            hint: 'The table is empty. left starts on your 3, right on the box’s 1.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: '3 vs 1: the box’s 1 is smaller. It goes to table slot 0, and right steps on.',
            values: [shelfRow, boxRow, [1, e, e, e, e, e, e]],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 0], to: [2, 0], tone: 'orange' }],
            board: [
              { label: 'compare', value: '3 vs 1', tone: 'purple' },
              { label: 'slot 0', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '3 vs 4: your 3 is smaller. It goes to slot 1, and left steps on.',
            values: [shelfRow, boxRow, [1, 3, e, e, e, e, e]],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 0], to: [2, 1], tone: 'blue' }],
            board: [
              { label: 'compare', value: '3 vs 4', tone: 'purple' },
              { label: 'slot 1', value: '3', tone: 'green' },
            ],
          },
          {
            hint: '5 vs 4: the box’s 4 is smaller. It goes to slot 2.',
            values: [shelfRow, boxRow, [1, 3, 4, e, e, e, e]],
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 1], to: [2, 2], tone: 'orange' }],
            board: [
              { label: 'compare', value: '5 vs 4', tone: 'purple' },
              { label: 'slot 2', value: '4', tone: 'green' },
            ],
          },
          {
            hint: '5 vs 6: your 5 is smaller. It goes to slot 3.',
            values: [shelfRow, boxRow, [1, 3, 4, 5, e, e, e]],
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 1], to: [2, 3], tone: 'blue' }],
            board: [
              { label: 'compare', value: '5 vs 6', tone: 'purple' },
              { label: 'slot 3', value: '5', tone: 'green' },
            ],
          },
          {
            hint: '8 vs 6: the box’s 6 is smaller. It goes to slot 4.',
            values: [shelfRow, boxRow, [1, 3, 4, 5, 6, e, e]],
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 2], to: [2, 4], tone: 'orange' }],
            board: [
              { label: 'compare', value: '8 vs 6', tone: 'purple' },
              { label: 'slot 4', value: '6', tone: 'green' },
            ],
          },
          {
            hint: '8 vs 9: your 8 is smaller. It goes to slot 5, and left steps on to 3.',
            values: [shelfRow, boxRow, [1, 3, 4, 5, 6, 8, e]],
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 5, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 2], to: [2, 5], tone: 'blue' }],
            board: [
              { label: 'compare', value: '8 vs 9', tone: 'purple' },
              { label: 'slot 5', value: '8', tone: 'green' },
            ],
          },
          {
            hint: 'left = 3 = m: your books are used up, so the loop stops. The box’s 9 is left over.',
            values: [shelfRow, boxRow, [1, 3, 4, 5, 6, 8, 9]],
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'blue' },
              { row: 1, at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 6, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 3], to: [2, 6], tone: 'orange' }],
            board: [
              { label: 'leftover', value: 'box: 9', tone: 'orange' },
              { label: 'slot 6', value: '9', tone: 'green' },
            ],
            say: { text: 'the leftovers go on the end: just 9', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'copy-back',
      label: 'Copy back',
      title: 'Copy the table onto the shelf',
      tone: 'purple',
      body: [
        'The table now reads 1, 3, 4, 5, 6, 8, 9. One last move: [[purple|copy]] it slot by slot over your shelf — your old books and the empty slots are written over.',
        'Then the spare table can go away.',
      ],
      note: 'copy(a, merged) writes all seven slots of a in one go.',
      scene: {
        kind: 'array',
        headline: 'Table → shelf, slot for slot',
        rows: [
          { label: 'shelf', values: [3, 5, 8, 0, 0, 0, 0] },
          { label: 'table', values: [1, 3, 4, 5, 6, 8, 9] },
        ],
        frames: [
          {
            hint: 'The table holds the merged order. The shelf still reads 3 5 8 and four empty slots.',
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 1, from: 0, to: 6, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'copy(a, merged): all seven books go from the table onto the shelf.',
            values: [
              [1, 3, 4, 5, 6, 8, 9],
              [1, 3, 4, 5, 6, 8, 9],
            ],
            marks: [{ row: 0, from: 0, to: 6, tone: 'green', style: 'done' }],
            links: [0, 1, 2, 3, 4, 5, 6].map((slot) => ({
              from: [1, slot] as [number, number],
              to: [0, slot] as [number, number],
              tone: 'purple' as const,
            })),
            say: { text: 'shelf = table ✓', tone: 'green' },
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
        'The shelf now reads [[pink|1, 3, 4, 5, 6, 8, 9]] — all seven volumes in order, on your shelf.',
        'Every book was handled twice: once onto the table, once back onto the shelf.',
      ],
      note: 'The function returns nothing: the answer is the shelf itself.',
      scene: {
        kind: 'array',
        headline: 'All seven, in order',
        rows: [{ label: 'shelf', values: [1, 3, 4, 5, 6, 8, 9] }],
        frames: [
          {
            hint: 'Seven slots, seven volumes, smallest to biggest.',
            marks: [
              { from: 0, to: 6, tone: 'pink', style: 'fill' },
              { from: 0, to: 6, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'shelf', value: '1 3 4 5 6 8 9', tone: 'pink' }],
            say: { text: 'in order, on your shelf ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'your-leftovers',
      label: 'Your books left over',
      title: 'When your books are left over',
      tone: 'purple',
      body: [
        'A smaller shelf: yours 1, 2, 7 plus two empty slots, and a box with 5 and 6. This time the [[orange|box runs out first]].',
        'Your 7 is still waiting, so the code appends **your** leftovers to the table before copying back.',
      ],
      note: 'When the loop stops, one of the two piles is empty — so only one leftover pile is ever added.',
      scene: {
        kind: 'array',
        headline: 'Yours: 1 2 7 · box: 5 6',
        rows: smallShelf,
        frames: [
          {
            hint: 'The table is empty. left starts on your 1, right on the box’s 5.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' }],
          },
          {
            hint: '1 vs 5: your 1 is smaller. It goes to slot 0.',
            values: [smallShelfRow, smallBoxRow, [1, e, e, e, e]],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 0], to: [2, 0], tone: 'blue' }],
            board: [{ label: 'compare', value: '1 vs 5', tone: 'purple' }],
          },
          {
            hint: '2 vs 5: your 2 is smaller. It goes to slot 1.',
            values: [smallShelfRow, smallBoxRow, [1, 2, e, e, e]],
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 1], to: [2, 1], tone: 'blue' }],
            board: [{ label: 'compare', value: '2 vs 5', tone: 'purple' }],
          },
          {
            hint: '7 vs 5: the box’s 5 is smaller. It goes to slot 2.',
            values: [smallShelfRow, smallBoxRow, [1, 2, 5, e, e]],
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 0], to: [2, 2], tone: 'orange' }],
            board: [{ label: 'compare', value: '7 vs 5', tone: 'purple' }],
          },
          {
            hint: '7 vs 6: the box’s 6 is smaller. It goes to slot 3.',
            values: [smallShelfRow, smallBoxRow, [1, 2, 5, 6, e]],
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 1], to: [2, 3], tone: 'orange' }],
            board: [{ label: 'compare', value: '7 vs 6', tone: 'purple' }],
          },
          {
            hint: 'right = 2 = n: the box is empty, so the loop stops. a[left:m] adds your 7 to slot 4.',
            values: [smallShelfRow, smallBoxRow, [1, 2, 5, 6, 7]],
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
              { row: 0, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 2], to: [2, 4], tone: 'blue' }],
            board: [{ label: 'leftover', value: 'yours: 7', tone: 'blue' }],
          },
          {
            hint: 'Copy the table back: the shelf now reads 1 2 5 6 7.',
            values: [
              [1, 2, 5, 6, 7],
              [5, 6],
              [1, 2, 5, 6, 7],
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'shelf', value: '1 2 5 6 7', tone: 'pink' }],
            say: { text: 'in order ✓', tone: 'green' },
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
        'merged is the spare table. The loop compares the two front books; the two appends add whichever pile is left over; copy puts the table back on the shelf.',
      ],
      note: '<= takes your book on a tie, so equal books keep their old order.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'merged := make([]int, 0, m+n)',
            note: 'the spare table, room for m + n',
            tone: 'orange',
            role: 'setup',
            why: 'Going front first on the shelf would squash your books, so this way pays m + n extra slots for a table.',
          },
          {
            match: 'left, right := 0, 0',
            note: 'both fingers start at the front',
            tone: 'purple',
            role: 'setup',
            why: 'Both piles are sorted, so their smallest books sit at the front.',
          },
          {
            match: 'for left < m && right < n',
            note: 'while both piles have books',
            tone: 'purple',
            role: 'loop',
            why: 'Only m counts on your shelf: the zeros after it are empty slots, not books.',
          },
          {
            match: 'if a[left] <= b[right]',
            note: 'yours smaller (or a tie)?',
            tone: 'blue',
            role: 'compare',
            why: 'The smaller front book is the smallest of all left; a tie takes yours, keeping equal books in order.',
          },
          {
            match: 'merged = append(merged, a[left])',
            note: 'your book goes on the table',
            tone: 'blue',
            role: 'push',
            why: 'Your front book is next in order, so it joins the end of the table.',
          },
          {
            match: 'left++',
            note: 'next book on your shelf',
            tone: 'blue',
            role: 'move',
            why: 'That book is on the table now, so your finger steps to the next one.',
          },
          {
            match: 'merged = append(merged, b[right])',
            note: 'else the box’s book goes on',
            tone: 'orange',
            role: 'push',
            why: 'The box’s front book is strictly smaller, so it goes first — like 1 before your 3.',
          },
          {
            match: 'right++',
            note: 'next book in the box',
            tone: 'orange',
            role: 'move',
            why: 'That book is on the table now, so the box finger steps on.',
          },
          {
            match: 'merged = append(merged, a[left:m]...)',
            note: 'your leftovers, if any',
            tone: 'blue',
            role: 'push',
            why: 'Unlike filling from the back, your leftovers are not already in place — like the 7, they must join the table too.',
          },
          {
            match: 'merged = append(merged, b[right:n]...)',
            note: 'the box’s leftovers, if any',
            tone: 'orange',
            role: 'push',
            why: 'In the first walk your books run out first, so the box’s 9 is added here.',
          },
          {
            match: 'copy(a, merged)',
            note: 'the table back onto the shelf',
            tone: 'green',
            role: 'store',
            why: 'The answer must live on your shelf, so every book is handled a second time when the table is copied back.',
          },
        ],
        cost: {
          time: 'each book onto the table, then back → O(m + n)',
          space: 'a spare table for all m + n books → O(m + n)',
        },
      },
    },
  ],
};

export default spec;
