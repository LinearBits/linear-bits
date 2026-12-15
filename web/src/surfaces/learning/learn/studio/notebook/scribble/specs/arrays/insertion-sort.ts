import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: cards [5, 2, 4, 6, 1, 3] → [1, 2, 3, 4, 5, 6] with 9 shifts in total. */

const deal = [5, 2, 4, 6, 1, 3];
const beforeOne = [2, 4, 5, 6, 1, 3];
const sorted = [1, 2, 3, 4, 5, 6];

const spec: ScribbleSpec = {
  itemId: 'insertion-sort',
  title: 'How Insertion Sort works',
  kicker: 'Six cards dealt one at a time, and a hand that is always sorted',
  steps: [
    {
      id: 'story',
      label: 'The card hand',
      title: 'Sort your hand as you go',
      tone: 'teal',
      body: [
        'You are dealt six cards, one at a time: [[teal|5, 2, 4, 6, 1, 3]].',
        'Like most card players, you keep your hand **sorted as it grows**: each new card slides left past the bigger ones until it fits.',
      ],
      note: 'The cards on the left are always sorted. Only the new card needs a home.',
      scene: {
        kind: 'story',
        headline: 'Keep your hand sorted as cards arrive',
        props: [
          { icon: 'cards', label: 'Six cards', sub: '5 2 4 6 1 3', tone: 'teal' },
          { icon: 'person', label: 'Your hand', sub: 'always sorted', tone: 'green' },
          { icon: 'magnifier', label: 'New card', sub: 'slide it in', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 2, to: 1, label: 'slides in', tone: 'faint', dashed: true },
        ],
        footer: 'One card at a time, from left to right.',
      },
    },
    {
      id: 'two-ways',
      label: 'Re-sort or slide',
      title: 'Start over, or slide it in?',
      tone: 'pink',
      body: [
        'The hand you already hold is sorted. Re-sorting all of it for every new card throws that work away.',
        'Instead, slide only the [[orange|new card]] left, past every bigger card, and drop it into the gap.',
      ],
      note: 'An already-sorted hand? Every new card stops at once — just one check each.',
      scene: {
        kind: 'cards',
        headline: 'A new card arrives…',
        cards: [
          {
            title: 'Re-sort it all',
            lines: ['every new card →', 'sort the whole hand', 'again from scratch'],
            value: 'wasteful',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Slide it in',
            lines: ['the hand is sorted', 'walk the new card left', 'stop at a smaller card'],
            value: 'just right',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Sorted on the left',
      title: 'The left part is always sorted',
      tone: 'orange',
      body: [
        'Picture the hand halfway through the deal. The left part, [[green|2 4 5 6]], is sorted. The next card is the [[orange|1]].',
        'To place it, every card bigger than 1 shifts **one slot right**, and the 1 drops into the hole that opens up.',
      ],
      note: 'Bigger cards move right; the new card moves left.',
      scene: {
        kind: 'array',
        headline: 'Four sorted cards, one new card',
        rows: [{ values: beforeOne }],
        frames: [
          {
            hint: 'Slots 0–3 (2 4 5 6) are sorted. The 1 in slot 4 is the next card to place.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 4, to: 0, tone: 'orange', label: 'belongs here' }],
          },
        ],
      },
    },
    {
      id: 'slow-motion',
      label: 'One card, slowly',
      title: 'Slide the 1 in, slowly',
      tone: 'blue',
      body: [
        'Hold the new card as the [[orange|key]]. Finger [[blue|j]] starts just left of it.',
        'While the card at j is bigger than the key, copy it **one slot right** and move j left. When j runs out (or finds a smaller card), drop the key at j + 1.',
      ],
      note: 'Mid-slide a card shows up twice — that’s fine, the key is safe in your hand.',
      scene: {
        kind: 'array',
        headline: 'key = 1: shift, shift, shift, shift, drop',
        rows: [{ values: beforeOne }],
        frames: [
          {
            hint: 'Pick up the 1 as the key. j starts at slot 3, just left of it.',
            pointers: [
              { at: 3, label: 'j', tone: 'blue' },
              { at: 4, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'key', value: '1', tone: 'orange' }],
          },
          {
            hint: '6 > 1: copy the 6 one slot right, into slot 4. j → 2.',
            values: [[2, 4, 5, 6, 6, 3]],
            pointers: [{ at: 3, label: 'j', tone: 'blue' }],
            hops: [{ from: 3, to: 4, tone: 'blue', label: 'shift' }],
            board: [{ label: 'key', value: '1', tone: 'orange' }],
          },
          {
            hint: '5 > 1: copy the 5 right, into slot 3. j → 1.',
            values: [[2, 4, 5, 5, 6, 3]],
            pointers: [{ at: 2, label: 'j', tone: 'blue' }],
            hops: [{ from: 2, to: 3, tone: 'blue', label: 'shift' }],
            board: [{ label: 'key', value: '1', tone: 'orange' }],
          },
          {
            hint: '4 > 1: copy the 4 right, into slot 2. j → 0.',
            values: [[2, 4, 4, 5, 6, 3]],
            pointers: [{ at: 1, label: 'j', tone: 'blue' }],
            hops: [{ from: 1, to: 2, tone: 'blue', label: 'shift' }],
            board: [{ label: 'key', value: '1', tone: 'orange' }],
          },
          {
            hint: '2 > 1: copy the 2 right, into slot 1. j → −1: nothing left to check.',
            values: [[2, 2, 4, 5, 6, 3]],
            pointers: [{ at: 0, label: 'j', tone: 'blue' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: 'shift' }],
            board: [{ label: 'key', value: '1', tone: 'orange' }],
          },
          {
            hint: 'j = −1 fell off the front. Drop the key into slot j + 1 = 0. Now 1 2 4 5 6 is sorted.',
            values: [[1, 2, 4, 5, 6, 3]],
            pointers: [{ at: -1, label: 'j', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'key', value: 'placed', tone: 'orange' }],
            say: { text: '4 shifts, 1 drop', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'whole-deal',
      label: 'The whole deal',
      title: 'Now the whole deal',
      tone: 'green',
      body: [
        'From the very first card: finger [[orange|i]] picks the next key, and the [[green|sorted part]] grows by one card each time.',
        'Some keys travel far (the 1 goes all the way to the front); the 6 doesn’t move at all.',
      ],
      note: 'Shifts in this deal: 1 + 1 + 0 + 4 + 3 = 9.',
      scene: {
        kind: 'array',
        headline: 'One key per frame',
        rows: [{ values: deal }],
        frames: [
          {
            hint: 'A single card is always sorted: the 5 alone. Start with i = 1.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Key 2: the 5 shifts right, and 2 drops into slot 0.',
            values: [[2, 5, 4, 6, 1, 3]],
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            hops: [{ from: 1, to: 0, tone: 'orange', label: 'key' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Key 4: the 5 shifts right, and 4 drops into slot 1.',
            values: [beforeOne],
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            hops: [{ from: 2, to: 1, tone: 'orange', label: 'key' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Key 6: the 5 before it is smaller, so 6 stays put. No shifting!',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Key 1: 6, 5, 4 and 2 shift right, and 1 drops into slot 0.',
            values: [[1, 2, 4, 5, 6, 3]],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            hops: [{ from: 4, to: 0, tone: 'orange', label: 'key' }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Key 3: 6, 5 and 4 shift right, and 3 drops into slot 2. Sorted!',
            values: [sorted],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            hops: [{ from: 5, to: 2, tone: 'orange', label: 'key' }],
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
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
        'The hand reads [[pink|1 2 3 4 5 6]].',
        'Worst case is a hand dealt in reverse: every key slides to the front, about **n × n ÷ 2** shifts. A hand that is already sorted needs no shifts at all.',
      ],
      note: 'Insertion sort shines on nearly sorted cards.',
      scene: {
        kind: 'array',
        headline: 'A sorted hand',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '5 keys placed, 9 shifts in total. Smallest on the left, biggest on the right.',
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'keys', value: '5', tone: 'orange' },
              { label: 'shifts', value: '9', tone: 'blue' },
            ],
            say: { text: 'sorted in place ✓', tone: 'pink' },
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
        'The outer loop deals the next card; the inner loop does the shifting. Each coloured line is something you just played.',
      ],
      note: 'The inner loop stops at the front (j ≥ 0) or at a card that is not bigger.',
      scene: {
        kind: 'code',
        code: 'func insertionSort(nums []int) {\n\tfor i := 1; i < len(nums); i++ {\n\t\tkey := nums[i]\n\t\tj := i - 1\n\t\tfor j >= 0 && nums[j] > key {\n\t\t\tnums[j+1] = nums[j]\n\t\t\tj--\n\t\t}\n\t\tnums[j+1] = key\n\t}\n}\n',
        notes: [
          {
            match: 'for i := 1',
            note: 'deal the next card (slot 0 is sorted alone)',
            tone: 'orange',
            role: 'loop',
            why: 'One card alone is a sorted hand, so the deal starts with the second card, the 2.',
          },
          {
            match: 'key := nums[i]',
            note: 'pick it up: the key',
            tone: 'orange',
            role: 'setup',
            why: 'The key is held aside because the shifting cards will write over its slot.',
          },
          {
            match: 'j := i - 1',
            note: 'j starts just left of the key',
            tone: 'blue',
            role: 'setup',
            why: 'Everything left of the key is already sorted, so the search for its spot starts right next to it.',
          },
          {
            match: 'for j >= 0 && nums[j] > key',
            note: 'bigger card on the left?',
            tone: 'blue',
            role: 'loop',
            why: 'Keep going while the card is bigger than the key; j ≥ 0 stops a key like the 1 at the front of the hand.',
          },
          {
            match: 'nums[j+1] = nums[j]',
            note: 'copy it one slot right',
            tone: 'blue',
            role: 'move',
            why: 'Shifting one slot right opens a gap — no swaps needed, the key is safe in its variable.',
          },
          {
            match: 'j--',
            note: 'look one card further left',
            tone: 'blue',
            role: 'move',
            why: 'Step left to test the next card of the sorted part.',
          },
          {
            match: 'nums[j+1] = key',
            note: 'drop the key into the gap',
            tone: 'green',
            role: 'store',
            why: 'j stopped on a smaller card (or ran off the front), so the gap is right after it at j + 1.',
          },
        ],
        cost: {
          time: 'up to n × n ÷ 2 shifts → O(n²); sorted hand → O(n)',
          space: 'the key is the only spare card → O(1)',
        },
      },
    },
  ],
};

export default spec;
