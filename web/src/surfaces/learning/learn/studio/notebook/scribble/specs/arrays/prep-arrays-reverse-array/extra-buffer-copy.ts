import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: [7, 2, 9, 4, 1, 6, 3] → [3, 6, 1, 4, 9, 2, 7].
 * A second line of 7 zeros; each friend at index i goes to spot 6 − i:
 *   7 → 6, 2 → 5, 9 → 4, 4 → 3 (the middle keeps its spot), 1 → 2, 6 → 1, 3 → 0
 *   second line [3, 6, 1, 4, 9, 2, 7], then copy it back over nums.
 */

const line = [7, 2, 9, 4, 1, 6, 3];
const flipped = [3, 6, 1, 4, 9, 2, 7];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-reverse-array',
  solution: {
    approachId: 'extra-buffer-copy',
    label: 'Extra-buffer copy',
    file: 'variants/extra-buffer.go',
  },
  title: 'Reverse Array with a second line',
  kicker: 'Seven friends borrow a second line, step into their mirror spots, then walk back',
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
        footer: 'This time we bend the rule: borrow a second line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap the ends, or borrow a line?',
      tone: 'pink',
      body: [
        'The main way swaps the two friends at the ends, then the next two in, with no extra room at all.',
        'This way is simpler to get right: every friend steps into their [[green|mirror spot]] in a **second line**, and then everyone walks back. No swaps, no fingers to meet — but it borrows n extra spots, which the O(1)-room rule does not allow.',
      ],
      note: 'Both take O(n) time. Only the room differs.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to flip a line',
        cards: [
          {
            title: 'Swap the ends',
            lines: ['first ↔ last, then step in', 'only n ÷ 2 swaps', 'zero extra spots'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Borrow a line',
            lines: ['each friend → mirror spot', 'in a second line', 'then all copy back'],
            value: 'n spots',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the borrowed line, to see what it costs.',
      },
    },
    {
      id: 'mirror',
      label: 'Mirror spots',
      title: 'Everyone has a mirror spot',
      tone: 'orange',
      body: [
        'In a line of 7, the friend at spot i belongs at spot [[orange|7 − 1 − i]] once the line is flipped. Spot 0 goes to 6, spot 1 to 5, and so on.',
        'The middle friend at spot 3 lands on 7 − 1 − 3 = 3: their own spot.',
      ],
      note: 'In a line of n, spot i goes to spot n − 1 − i.',
      scene: {
        kind: 'array',
        headline: 'Where each friend goes',
        rows: [
          { label: 'shirt', values: line },
          { label: 'goes to', values: [6, 5, 4, 3, 2, 1, 0] },
        ],
        frames: [
          {
            hint: 'The friend at spot 0 (shirt 7) goes to spot 7 − 1 − 0 = 6.',
            marks: [
              { row: 0, from: 0, tone: 'teal', style: 'ring' },
              { row: 1, from: 0, tone: 'teal', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'teal', label: '7 − 1 − 0' }],
          },
          {
            hint: 'The middle friend (shirt 4) goes to 7 − 1 − 3 = 3: right where they stand.',
            marks: [
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange', label: '7 − 1 − 3' }],
            say: { text: 'spot i → spot n − 1 − i', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the second line',
      title: 'Each friend steps into their spot',
      tone: 'green',
      body: [
        'The code makes a [[purple|second line]] of 7 spots. A new Go slice starts full of zeros.',
        'Then it walks the first line from left to right, sending each friend to their mirror spot in the second line.',
      ],
      note: 'The first line is only read here — nobody in it moves yet.',
      scene: {
        kind: 'array',
        headline: 'reversed[n − 1 − index] = value',
        rows: [
          { label: 'nums', values: line },
          { label: 'reversed', values: [0, 0, 0, 0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'make gives a second line of 7 spots, all 0.',
            board: [{ label: 'extra spots', value: '7', tone: 'purple' }],
          },
          {
            hint: 'index 0, shirt 7 → spot 6.',
            values: [line, [0, 0, 0, 0, 0, 0, 7]],
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 6], tone: 'teal', label: 'spot 6' }],
            marks: [{ row: 1, from: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'index 1, shirt 2 → spot 5.',
            values: [line, [0, 0, 0, 0, 0, 2, 7]],
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 5], tone: 'teal', label: 'spot 5' }],
            marks: [{ row: 1, from: 5, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'index 2, shirt 9 → spot 4.',
            values: [line, [0, 0, 0, 0, 9, 2, 7]],
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 4], tone: 'teal', label: 'spot 4' }],
            marks: [{ row: 1, from: 4, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'index 3, shirt 4 → spot 3, straight below: the middle keeps its spot.',
            values: [line, [0, 0, 0, 4, 9, 2, 7]],
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange' }],
            marks: [{ row: 1, from: 3, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'index 4, shirt 1 → spot 2.',
            values: [line, [0, 0, 1, 4, 9, 2, 7]],
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 2], tone: 'teal', label: 'spot 2' }],
            marks: [{ row: 1, from: 2, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'index 5, shirt 6 → spot 1.',
            values: [line, [0, 6, 1, 4, 9, 2, 7]],
            pointers: [{ at: 5, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 5], to: [1, 1], tone: 'teal', label: 'spot 1' }],
            marks: [{ row: 1, from: 1, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'index 6, shirt 3 → spot 0. The second line reads 3 6 1 4 9 2 7.',
            values: [line, flipped],
            pointers: [{ at: 6, label: 'index', tone: 'blue' }],
            links: [{ from: [0, 6], to: [1, 0], tone: 'teal', label: 'spot 0' }],
            marks: [{ row: 1, from: 0, to: 6, tone: 'green', style: 'fill' }],
            say: { text: 'the second line is flipped — nums is not, yet', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'copy-back',
      label: 'Walk back',
      title: 'Copy the second line back',
      tone: 'blue',
      body: [
        'The answer has to live in **nums**, the first line. So copy(nums, reversed) writes every spot of the second line back over the first.',
        'After that the borrowed line is not needed any more, and Go throws it away.',
      ],
      note: 'Seven writes to fill the second line, seven more to copy it back.',
      scene: {
        kind: 'array',
        headline: 'copy(nums, reversed)',
        rows: [
          { label: 'nums', values: line },
          { label: 'reversed', values: flipped },
        ],
        frames: [
          {
            hint: 'Before the copy: nums still reads 7 2 9 4 1 6 3.',
            marks: [{ row: 1, from: 0, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'copy writes all seven spots of reversed over nums, left to right.',
            values: [flipped, flipped],
            marks: [
              { row: 0, from: 0, to: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 6, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'copied', value: '7 spots', tone: 'blue' }],
          },
          {
            hint: 'nums is flipped. The borrowed line has done its job and is thrown away.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'pink', style: 'done' },
              { row: 1, from: 0, to: 6, tone: 'faint', style: 'cross' },
            ],
            say: { text: 'borrowed, used, given back', tone: 'blue' },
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
        'Nobody swapped. Instead, seven friends visited a borrowed line of seven spots and came back.',
      ],
      note: 'Nothing is returned: nums itself is the answer.',
      scene: {
        kind: 'array',
        headline: 'Flipped, with a borrowed line',
        rows: [{ values: flipped }],
        frames: [
          {
            hint: '7 2 9 4 1 6 3 became 3 6 1 4 9 2 7.',
            marks: [{ from: 0, to: 6, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'nums', value: '3 6 1 4 9 2 7', tone: 'pink' },
              { label: 'extra spots', value: '7, for a while', tone: 'purple' },
            ],
            say: { text: 'back to front ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Room it borrows',
      title: 'The second line grows with the first',
      tone: 'purple',
      body: [
        'The second line is always as long as the first. Seven friends borrow 7 spots; a million friends borrow a million.',
        'Swapping the ends needs just two fingers, however long the line is.',
      ],
      note: 'That is why the problem asks for O(1) room — and why the main way swaps.',
      scene: {
        kind: 'growth',
        headline: 'Extra spots the second line takes',
        rows: [
          { left: '7 friends', right: '7 extra spots' },
          { left: '1,000 friends', right: '1,000 extra spots' },
          { left: '1 million', right: '1 million extra' },
        ],
        mood: 'worried',
        footer: 'Swap the ends: 0 extra spots, any length.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One loop fills the second line, one copy brings it back. Each coloured line is something you just played.',
      ],
      note: 'copy(dst, src) writes src over dst, spot by spot.',
      scene: {
        kind: 'code',
        code: 'func reverseArray(nums []int) {\n\treversed := make([]int, len(nums))\n\tfor index, value := range nums {\n\t\treversed[len(nums)-1-index] = value\n\t}\n\tcopy(nums, reversed)\n}\n',
        notes: [
          {
            match: 'reversed := make([]int, len(nums))',
            note: 'a second line of n spots, all 0',
            tone: 'purple',
            role: 'setup',
            why: 'The borrowed line is this way’s cost: n extra spots, where swapping the ends needs only two fingers.',
          },
          {
            match: 'for index, value := range nums',
            note: 'each friend in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Every friend is visited once, left to right, so the work is one simple pass.',
          },
          {
            match: 'reversed[len(nums)-1-index] = value',
            note: 'step into the mirror spot',
            tone: 'teal',
            role: 'store',
            why: 'Spot i flips to spot n − 1 − i; writing into a separate line means nobody gets overwritten.',
          },
          {
            match: 'copy(nums, reversed)',
            note: 'everyone walks back into nums',
            tone: 'pink',
            role: 'store',
            why: 'The answer must live in nums, so the flipped line is copied back over it.',
          },
        ],
        cost: {
          time: 'one walk to fill, one copy back → O(n)',
          space: 'a whole second line of n spots → O(n)',
        },
      },
    },
  ],
};

export default spec;
