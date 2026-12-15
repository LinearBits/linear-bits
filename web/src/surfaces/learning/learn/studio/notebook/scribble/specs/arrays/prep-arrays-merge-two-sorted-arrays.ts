import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [3, 5, 8, 0, 0, 0, 0], m = 3, b = [1, 4, 6, 9], n = 4
 *   → a = [1, 3, 4, 5, 6, 8, 9].
 * Second walk: a = [1, 2, 7, 0, 0], m = 3, b = [5, 6], n = 2 → [1, 2, 5, 6, 7].
 */

const shelf: ArrayScene['rows'] = [
  { label: 'shelf', values: [3, 5, 8, 0, 0, 0, 0] },
  { label: 'box', values: [1, 4, 6, 9] },
];

const smallShelf: ArrayScene['rows'] = [
  { label: 'shelf', values: [1, 2, 7, 0, 0] },
  { label: 'box', values: [5, 6] },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-merge-two-sorted-arrays',
  title: 'How Merge Two Sorted Arrays works',
  kicker: 'A comic shelf with empty slots, a box of new volumes, and a back-first fill',
  steps: [
    {
      id: 'story',
      label: 'The comic shelf',
      title: 'One shelf, all in order',
      tone: 'teal',
      body: [
        'Your shelf holds comic volumes 3, 5 and 8, in order, followed by [[yellow|four empty slots]] (the code marks them with 0).',
        'Your cousin hands you a box with volumes 1, 4, 6 and 9, also in order. Get all seven onto the shelf in order — **without a second shelf**.',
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
        footer: 'No spare shelf: everything happens in place.',
      },
    },
    {
      id: 'two-ways',
      label: 'Front or back?',
      title: 'Start at the front, or the back?',
      tone: 'pink',
      body: [
        'Starting at the front goes wrong straight away: volume 1 belongs in slot 0, but your 3 is sitting there. You would have to shove every book one slot right.',
        'Starting at the [[green|back]] is calm: the back slots are empty, so the biggest volume can drop straight into the last slot.',
      ],
      note: 'Fill the shelf from right to left, biggest first.',
      scene: {
        kind: 'cards',
        headline: 'Where to put the first book?',
        cards: [
          {
            title: 'Front first',
            lines: ['volume 1 goes in slot 0…', '…but your 3 is there', 'shove every book right'],
            value: 'messy',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Back first',
            lines: [
              'biggest goes in the last slot',
              'the back slots are empty',
              'nothing gets squashed',
            ],
            value: 'clean',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Biggest goes last',
      title: 'Compare the two biggest',
      tone: 'orange',
      body: [
        'The biggest volume of all is either the [[blue|last one on your shelf]] (8) or the [[orange|last one in the box]] (9). Whichever is bigger goes in the [[purple|last slot]].',
        'Then do it again for the next slot to the left, and the next.',
      ],
      note: 'i = your last book, j = the box’s last book, k = the slot to fill.',
      scene: {
        kind: 'array',
        headline: 'Your 8 or the box’s 9?',
        rows: shelf,
        frames: [
          {
            hint: 'Your biggest is 8, the box’s biggest is 9. The bigger one belongs in slot 6.',
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 0, at: 6, label: 'k', tone: 'purple' },
              { row: 1, at: 3, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'yellow', style: 'fill' },
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            say: { text: '9 > 8, so 9 goes in the last slot', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill from the back',
      title: 'Fill the shelf from the back',
      tone: 'green',
      body: [
        'Each move: compare your last unplaced book with the box’s last book, put the [[purple|bigger]] one in slot k, and step k one slot left.',
        'When one of yours moves, its old slot still shows the number — that copy is now free to be overwritten.',
      ],
      note: 'Green ticks = slots that are final. Yellow = slots still empty.',
      scene: {
        kind: 'array',
        headline: 'Bigger of the two → slot k',
        rows: shelf,
        frames: [
          {
            hint: 'Slot 6: your 8 vs the box’s 9 → 9 is bigger. Slot 6 gets 9.',
            values: [
              [3, 5, 8, 0, 0, 0, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 0, at: 6, label: 'k', tone: 'purple' },
              { row: 1, at: 3, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 5, tone: 'yellow', style: 'fill' },
              { row: 0, from: 6, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 3], to: [0, 6], tone: 'orange' }],
            board: [
              { label: 'compare', value: '8 vs 9', tone: 'purple' },
              { label: 'slot 6', value: '9', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 5: your 8 vs the box’s 6 → your 8 moves back to slot 5.',
            values: [
              [3, 5, 8, 0, 0, 8, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 0, at: 5, label: 'k', tone: 'purple' },
              { row: 1, at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'yellow', style: 'fill' },
              { row: 0, from: 5, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'faint', style: 'cross' },
            ],
            hops: [{ row: 0, from: 2, to: 5, tone: 'blue', label: 'move' }],
            board: [
              { label: 'compare', value: '8 vs 6', tone: 'purple' },
              { label: 'slot 5', value: '8', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 4: your 5 vs the box’s 6 → 6 is bigger. Slot 4 gets 6.',
            values: [
              [3, 5, 8, 0, 6, 8, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 0, at: 4, label: 'k', tone: 'purple' },
              { row: 1, at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'yellow', style: 'fill' },
              { row: 0, from: 4, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [1, 2], to: [0, 4], tone: 'orange' }],
            board: [
              { label: 'compare', value: '5 vs 6', tone: 'purple' },
              { label: 'slot 4', value: '6', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 3: your 5 vs the box’s 4 → your 5 moves back to slot 3.',
            values: [
              [3, 5, 8, 5, 6, 8, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 0, at: 3, label: 'k', tone: 'purple' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'cross' },
            ],
            hops: [{ row: 0, from: 1, to: 3, tone: 'blue', label: 'move' }],
            board: [
              { label: 'compare', value: '5 vs 4', tone: 'purple' },
              { label: 'slot 3', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 2: your 3 vs the box’s 4 → 4 is bigger. It goes over the old copy of 8.',
            values: [
              [3, 5, 4, 5, 6, 8, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 0, at: 2, label: 'k', tone: 'purple' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 2, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [1, 1], to: [0, 2], tone: 'orange' }],
            board: [
              { label: 'compare', value: '3 vs 4', tone: 'purple' },
              { label: 'slot 2', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 1: your 3 vs the box’s 1 → your 3 moves back to slot 1. All yours are placed.',
            values: [
              [3, 3, 4, 5, 6, 8, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 0, at: 1, label: 'k', tone: 'purple' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 1, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 3, tone: 'faint', style: 'cross' },
            ],
            hops: [{ row: 0, from: 0, to: 1, tone: 'blue', label: 'move' }],
            board: [
              { label: 'compare', value: '3 vs 1', tone: 'purple' },
              { label: 'slot 1', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 0: none of yours left (i = −1), so the box’s 1 goes in. The box is empty — done!',
            values: [
              [1, 3, 4, 5, 6, 8, 9],
              [1, 4, 6, 9],
            ],
            pointers: [
              { row: 0, at: -1, label: 'i', tone: 'blue' },
              { row: 0, at: 0, label: 'k', tone: 'purple' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 3, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [1, 0], to: [0, 0], tone: 'orange' }],
            board: [
              { label: 'compare', value: 'none vs 1', tone: 'purple' },
              { label: 'slot 0', value: '1', tone: 'green' },
            ],
            say: { text: 'j < 0: the box is empty, stop', tone: 'teal' },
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
        'The shelf now reads [[pink|1, 3, 4, 5, 6, 8, 9]] — all seven volumes in order, in the same shelf.',
        'Each slot was written exactly once, from right to left, and no book was ever squashed before it was placed.',
      ],
      note: 'The function returns nothing: the answer is the shelf itself.',
      scene: {
        kind: 'array',
        headline: 'All seven, in order',
        rows: [
          { label: 'shelf', values: [1, 3, 4, 5, 6, 8, 9] },
          { label: 'box', values: [1, 4, 6, 9] },
        ],
        frames: [
          {
            hint: 'Seven slots, seven volumes, smallest to biggest.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'pink', style: 'fill' },
              { row: 0, from: 0, to: 6, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'shelf', value: '1 3 4 5 6 8 9', tone: 'pink' }],
            say: { text: 'in order, in place ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'box-first',
      label: 'Box empties first',
      title: 'When the box runs out first',
      tone: 'purple',
      body: [
        'A smaller shelf: yours 1, 2, 7 plus two empty slots, and a box with 5 and 6. The loop only runs **while the box has books**.',
        'Once the box is empty, your remaining books are already in the right slots — so the code stops right there.',
      ],
      note: 'That is why the loop is “for j >= 0”: your leftovers never need moving.',
      scene: {
        kind: 'array',
        headline: 'Yours: 1 2 7 · box: 5 6',
        rows: smallShelf,
        frames: [
          {
            hint: 'Slot 4: your 7 vs the box’s 6 → your 7 moves back to slot 4.',
            values: [
              [1, 2, 7, 0, 7],
              [5, 6],
            ],
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 0, at: 4, label: 'k', tone: 'purple' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'yellow', style: 'fill' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
            ],
            hops: [{ row: 0, from: 2, to: 4, tone: 'blue', label: 'move' }],
            board: [
              { label: 'compare', value: '7 vs 6', tone: 'purple' },
              { label: 'slot 4', value: '7', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 3: your 2 vs the box’s 6 → 6 is bigger. Slot 3 gets 6.',
            values: [
              [1, 2, 7, 6, 7],
              [5, 6],
            ],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 0, at: 3, label: 'k', tone: 'purple' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 3, to: 4, tone: 'green', style: 'done' }],
            links: [{ from: [1, 1], to: [0, 3], tone: 'orange' }],
            board: [
              { label: 'compare', value: '2 vs 6', tone: 'purple' },
              { label: 'slot 3', value: '6', tone: 'green' },
            ],
          },
          {
            hint: 'Slot 2: your 2 vs the box’s 5 → 5 goes in, over the old copy of 7.',
            values: [
              [1, 2, 5, 6, 7],
              [5, 6],
            ],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 0, at: 2, label: 'k', tone: 'purple' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 2, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [1, 0], to: [0, 2], tone: 'orange' }],
            board: [
              { label: 'compare', value: '2 vs 5', tone: 'purple' },
              { label: 'slot 2', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'The box is empty (j = −1), so the loop stops. Your 1 and 2 never had to move.',
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: -1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 0, from: 0, to: 1, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'shelf', value: '1 2 5 6 7', tone: 'pink' }],
            say: { text: 'already in place — nothing left to do', tone: 'blue' },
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
        'Three fingers: i on your last unplaced book, j on the box’s last book, k on the slot being filled. Every turn of the loop fills one slot.',
      ],
      note: 'No extra shelf: the merge happens inside a itself.',
      scene: {
        kind: 'code',
        code: 'func mergeTwoSortedArrays(a []int, m int, b []int, n int) {\n\ti, j, k := m-1, n-1, m+n-1\n\tfor j >= 0 {\n\t\tif i >= 0 && a[i] > b[j] {\n\t\t\ta[k] = a[i]\n\t\t\ti--\n\t\t} else {\n\t\t\ta[k] = b[j]\n\t\t\tj--\n\t\t}\n\t\tk--\n\t}\n}\n',
        notes: [
          {
            match: 'i, j, k :=',
            note: 'i: your last, j: box’s last, k: last slot',
            tone: 'purple',
            role: 'setup',
            why: 'Filling from the back means the empty slots get written first, so no book is squashed.',
          },
          {
            match: 'for j >= 0',
            note: 'until the box is empty',
            tone: 'orange',
            role: 'loop',
            why: 'When the box empties, your remaining books already sit in the right slots.',
          },
          {
            match: 'i >= 0 && a[i] > b[j]',
            note: 'you still have books, and yours is bigger?',
            tone: 'blue',
            role: 'compare',
            why: 'The biggest unplaced book is one of the two last ones; i ≥ 0 stops once your books run out.',
          },
          {
            match: 'a[k] = a[i]',
            note: 'move your book back to slot k',
            tone: 'blue',
            role: 'store',
            why: 'Your 8 moves to slot 5; its old slot is free to be overwritten.',
          },
          {
            match: 'i--',
            note: 'your next book to the left',
            tone: 'blue',
            role: 'move',
            why: 'That book is placed, so look at the one before it.',
          },
          {
            match: 'a[k] = b[j]',
            note: 'else the box’s book goes in slot k',
            tone: 'orange',
            role: 'store',
            why: 'Ties go to the box too — either order is fine for equal volumes.',
          },
          {
            match: 'j--',
            note: 'next book in the box',
            tone: 'orange',
            role: 'move',
            why: 'One fewer book in the box.',
          },
          {
            match: 'k--',
            note: 'next slot to the left',
            tone: 'purple',
            role: 'move',
            why: 'Each slot is written once, right to left.',
          },
        ],
        cost: {
          time: 'each slot is written at most once → O(m + n)',
          space: 'done in place on the same shelf → O(1)',
        },
      },
    },
  ],
};

export default spec;
