import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: [7, 2, 9, 4, 1, 6, 3] → [3, 6, 1, 4, 9, 2, 7] (3 swaps); even line [5, 8, 3, 1] → [1, 3, 8, 5]. */

const line = [7, 2, 9, 4, 1, 6, 3];
const flipped = [3, 6, 1, 4, 9, 2, 7];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-reverse-array',
  title: 'How Reverse Array works',
  kicker: 'Seven friends, one photo, and a line that has to face the other way',
  steps: [
    {
      id: 'story',
      label: 'The photo line',
      title: 'Flip the line',
      tone: 'teal',
      body: [
        'Seven friends stand in a line for a photo, wearing shirts [[teal|7, 2, 9, 4, 1, 6, 3]].',
        'The photographer shouts: “Flip it — last one first!” There is no room for a second line, so everyone has to swap places **inside this one**.',
      ],
      note: 'Goal: 3, 6, 1, 4, 9, 2, 7 — the same shirts, back to front.',
      scene: {
        kind: 'story',
        headline: 'Same friends, opposite order',
        props: [
          { icon: 'person', label: 'Seven friends', sub: '7 2 9 4 1 6 3', tone: 'teal' },
          { icon: 'phone', label: 'Photographer', sub: '“flip the line!”', tone: 'orange' },
          { icon: 'flag', label: 'Goal', sub: '3 6 1 4 9 2 7', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No second line: friends may only swap places.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to flip',
      title: 'A second line, or swaps?',
      tone: 'pink',
      body: [
        'The obvious way: start a **new line**, calling friends from the back one by one. It works — but you need room for seven more spots.',
        'The smart way: the two friends at the [[orange|ends]] swap, then the next two in, and so on. No extra room at all.',
      ],
      note: 'A new line costs n extra spots. Swapping costs two fingers to point with.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to flip a line',
        cards: [
          {
            title: 'Build a new line',
            lines: ['call friends from the back', 'needs n extra spots', 'then copy them all back'],
            value: 'n spots',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Swap the ends',
            lines: ['first ↔ last, then step in', 'only n ÷ 2 swaps', 'zero extra spots'],
            value: 'in place',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'The problem says O(1) extra space — so we swap.',
      },
    },
    {
      id: 'mirror',
      label: 'Mirror partners',
      title: 'Everyone has a mirror partner',
      tone: 'orange',
      body: [
        'Fold the line in half like paper. Spot 0 lands on spot 6, spot 1 on spot 5, spot 2 on spot 4. Those are **swap partners**.',
        'Spot 3 is the fold itself — the middle friend has no partner and [[orange|never moves]].',
      ],
      note: 'In a line of n, spot i swaps with spot n − 1 − i.',
      scene: {
        kind: 'array',
        headline: 'Fold the line: partners share a colour',
        rows: [{ values: line }],
        frames: [
          {
            hint: 'Partners 0↔6, 1↔5 and 2↔4 share a colour. Spot 3, the middle, stays put.',
            marks: [
              { from: 0, tone: 'teal', style: 'fill' },
              { from: 6, tone: 'teal', style: 'fill' },
              { from: 1, tone: 'yellow', style: 'fill' },
              { from: 5, tone: 'yellow', style: 'fill' },
              { from: 2, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 0, to: 6, tone: 'teal', label: 'partners', both: true }],
            say: { text: '7 friends → 3 swaps, and 1 friend stays put', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'swap-walk',
      label: 'Swap from the ends',
      title: 'Two fingers walk inward',
      tone: 'green',
      body: [
        'Put finger [[blue|i]] on the first friend and finger [[orange|j]] on the last. Swap them, then move **both fingers one step inward**.',
        'Keep going while i is still left of j. Press play to watch.',
      ],
      note: 'Each swap fixes two friends at once — the green ticks never move again.',
      scene: {
        kind: 'array',
        headline: 'Swap, step in, repeat',
        rows: [{ values: line }],
        frames: [
          {
            hint: 'Start: i = 0 (shirt 7) and j = 6 (shirt 3).',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 6, label: 'j', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 0, j = 6: swap 7 and 3. Both ends are now right.',
            values: [[3, 2, 9, 4, 1, 6, 7]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 6, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 6, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 6, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'Step in: i = 1, j = 5. Swap 2 and 6.',
            values: [[3, 6, 9, 4, 1, 2, 7]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 5, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'Step in: i = 2, j = 4. Swap 9 and 1.',
            values: [[3, 6, 1, 4, 9, 2, 7]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 4, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'Step in: i = 3, j = 3. They meet in the middle, so i < j is false — stop.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            say: { text: '3 swaps and done — shirt 4 never moved', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'even-line',
      label: 'An even line',
      title: 'What if nobody is in the middle?',
      tone: 'purple',
      body: [
        'With four friends, [[purple|5, 8, 3, 1]], there is no middle friend. The fingers swap twice and then **pass each other**.',
        'That is why the loop checks i < j and not i ≠ j: once i is right of j, every pair has already been swapped.',
      ],
      note: 'Odd line: the fingers meet. Even line: they cross. Either way, stop.',
      scene: {
        kind: 'array',
        headline: 'Four friends, two swaps',
        rows: [{ values: [5, 8, 3, 1] }],
        frames: [
          {
            hint: 'Start: i = 0 (shirt 5) and j = 3 (shirt 1).',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap 5 and 1, then both fingers step in.',
            values: [[1, 8, 3, 5]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'i = 1, j = 2: swap 8 and 3.',
            values: [[1, 3, 8, 5]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 2, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Step in: i = 2, j = 1. The fingers crossed, so i < j is false — stop.',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            say: { text: '1, 3, 8, 5 — flipped ✓', tone: 'green' },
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
        'The line now reads [[pink|3, 6, 1, 4, 9, 2, 7]] — exactly the old line read from right to left.',
        'Seven friends took three swaps. A line of n always takes n ÷ 2 swaps (rounded down), and no extra spots.',
      ],
      note: 'Nothing is returned: nums itself is the answer.',
      scene: {
        kind: 'array',
        headline: 'Flipped in place',
        rows: [{ values: flipped }],
        frames: [
          {
            hint: '7 2 9 4 1 6 3 became 3 6 1 4 9 2 7, using the same seven spots.',
            marks: [{ from: 0, to: 6, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'nums', value: '3 6 1 4 9 2 7', tone: 'pink' },
              { label: 'swaps', value: '3', tone: 'purple' },
            ],
            say: { text: 'back to front ✓', tone: 'green' },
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
        'The whole trick fits in one loop: two fingers, one swap, step inward. Each coloured line is something you already played.',
      ],
      note: 'Go can swap two boxes in one line: a, b = b, a.',
      scene: {
        kind: 'code',
        code: 'func reverseArray(nums []int) {\n\tfor i, j := 0, len(nums)-1; i < j; i, j = i+1, j-1 {\n\t\tnums[i], nums[j] = nums[j], nums[i]\n\t}\n}\n',
        notes: [
          {
            match: 'func reverseArray',
            note: 'no new slice: the line flips in place',
            tone: 'green',
            role: 'setup',
            why: 'The function returns nothing — the caller’s own slice is changed, so no second line is needed.',
          },
          {
            match: 'for i, j := 0, len(nums)-1',
            note: 'fingers at both ends; step in while i < j',
            tone: 'blue',
            role: 'loop',
            why: 'i < j (not i ≠ j) stops an even line like 5 8 3 1 once the fingers pass each other.',
          },
          {
            match: 'nums[i], nums[j] = ',
            note: 'the two friends swap places',
            tone: 'purple',
            role: 'move',
            why: 'Mirror partners swap in one move; seven friends need just three swaps, and the middle one stays.',
          },
        ],
        cost: {
          time: 'n ÷ 2 swaps, each one instant → O(n)',
          space: 'two fingers (i and j), no second line → O(1)',
        },
      },
    },
  ],
};

export default spec;
