import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: cards [5, 2, 4, 6, 1, 3] → [1, 2, 3, 4, 5, 6]. Halve [left, right) for each key:
 *   key 2: mid 0 = 5 > 2 → right 0                         → gap 0, shift 1
 *   key 4: mid 1 = 5 > 4 → right 1; mid 0 = 2 ≤ 4 → left 1  → gap 1, shift 1
 *   key 6: mid 1 = 4 ≤ 6 → left 2; mid 2 = 5 ≤ 6 → left 3  → gap 3, shift 0
 *   key 1: mid 2 = 5, mid 1 = 4, mid 0 = 2, all > 1 → right 0 → gap 0, shift 4
 *   key 3: mid 2 = 4 > 3 → right 2; mid 1 = 2 ≤ 3 → left 2  → gap 2, shift 3
 * 10 peeks, 9 shifts (the main way: 12 checks, 9 shifts on this deal).
 */

const deal = [5, 2, 4, 6, 1, 3];
const beforeOne = [2, 4, 5, 6, 1, 3];
const beforeThree = [1, 2, 4, 5, 6, 3];
const sorted = [1, 2, 3, 4, 5, 6];

const spec: ScribbleSpec = {
  itemId: 'insertion-sort',
  solution: {
    approachId: 'binary-position-insertion',
    label: 'Binary-position insertion',
    file: 'variants/binary-position-insertion.go',
  },
  title: 'Insertion sort by halving the hand',
  kicker: 'Six cards dealt one at a time, and a halving hunt for each card’s spot',
  steps: [
    {
      id: 'story',
      label: 'The card hand',
      title: 'Sort your hand as you go',
      tone: 'teal',
      body: [
        'You are dealt six cards, one at a time: [[teal|5, 2, 4, 6, 1, 3]].',
        'Like most card players, you keep your hand **sorted as it grows**: each new card goes into the spot where it fits.',
      ],
      note: 'The cards on the left are always sorted. Only the new card needs a home.',
      scene: {
        kind: 'story',
        headline: 'Keep your hand sorted as cards arrive',
        props: [
          { icon: 'cards', label: 'Six cards', sub: '5 2 4 6 1 3', tone: 'teal' },
          { icon: 'person', label: 'Your hand', sub: 'always sorted', tone: 'green' },
          { icon: 'magnifier', label: 'New card', sub: 'find its spot', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 2, to: 1, label: 'slides in', tone: 'faint', dashed: true },
        ],
        footer: 'This time: halve the hand to find each new card’s spot.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Card by card, or halve the hand?',
      tone: 'pink',
      body: [
        'The main way walks the new card left, checking **one card at a time**, until it meets a card that is not bigger.',
        'This way finds the spot first by [[green|halving]]: peek at the middle card of the sorted part, throw away the half where the spot can’t be, repeat. Then the bigger cards shift right and the new card drops in.',
      ],
      note: 'Honest trade: far fewer checks on a messy hand, but just as many shifts — so still O(n²) in the worst case.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the spot',
        cards: [
          {
            title: 'Slide it in',
            lines: ['walk the new card left', 'check card by card', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Halve to find',
            lines: ['peek at the middle card', 'halve until the gap shows', 'then shift and drop'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the halving hunt.',
      },
    },
    {
      id: 'idea',
      label: 'Find the border',
      title: 'The spot is a border',
      tone: 'orange',
      body: [
        'Picture the hand just before the last card: [[green|1 2 4 5 6]] is sorted, and the new card is the [[orange|3]].',
        'The sorted cards split in two: cards [[blue|not bigger than 3]] on the left, cards [[orange|bigger than 3]] on the right. The 3 belongs exactly on the border — and a border can be found by halving.',
      ],
      note: 'One question per peek: is this card bigger than the key?',
      scene: {
        kind: 'array',
        headline: 'Not bigger | bigger',
        rows: [{ values: beforeThree }],
        frames: [
          {
            hint: '1 and 2 are not bigger than 3; 4, 5 and 6 are. The border is slot 2.',
            pointers: [{ at: 5, label: 'index', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 5, to: 2, tone: 'orange', label: 'belongs here' }],
            say: { text: '≤ 3 on the left, > 3 on the right', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'keys-2-4-6',
      label: 'Keys 2, 4, 6',
      title: 'Halve, then drop: keys 2, 4 and 6',
      tone: 'blue',
      body: [
        'Hold the new card as the [[orange|key]]. The hunt covers slots [[blue|left]] up to, but not including, [[teal|right]] — the sorted part.',
        'Peek at the [[purple|middle]]. Bigger than the key? The spot is at or before it: right = middle. Otherwise the spot is after it: left = middle + 1.',
      ],
      note: 'When left meets right, that slot is the gap.',
      scene: {
        kind: 'array',
        headline: 'Hunt, shift, drop',
        rows: [{ values: deal }],
        frames: [
          {
            hint: 'Key 2 (slot 1). The sorted part is just slot 0: left = 0, right = 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '2', tone: 'orange' },
              { label: 'peeks', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Middle is slot 0: 5 > 2, so the gap is at or before it. right = 0.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'mid', tone: 'purple' },
              { at: 1, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '2', tone: 'orange' },
              { label: 'peeks', value: '1', tone: 'purple' },
            ],
            say: { text: 'bigger → right = 0', tone: 'teal' },
          },
          {
            hint: 'left = right = 0: that is the gap. The 5 shifts right, and 2 drops into slot 0.',
            values: [[2, 5, 4, 6, 1, 3]],
            pointers: [{ at: 0, label: 'left', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'fill' }],
            hops: [{ from: 1, to: 0, tone: 'orange', label: 'key' }],
            board: [
              { label: 'key', value: '2', tone: 'orange' },
              { label: 'shifts', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Key 4: hunt slots 0–1. Middle is slot 1: 5 > 4, so right = 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'purple' },
              { at: 2, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '4', tone: 'orange' },
              { label: 'peeks', value: '2', tone: 'purple' },
            ],
            say: { text: 'bigger → right = 1', tone: 'teal' },
          },
          {
            hint: 'Hunt slot 0 only. Middle is slot 0: 2 is not bigger than 4, so left = 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'mid', tone: 'purple' },
              { at: 1, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '4', tone: 'orange' },
              { label: 'peeks', value: '3', tone: 'purple' },
            ],
            say: { text: 'not bigger → left = 1', tone: 'blue' },
          },
          {
            hint: 'left = right = 1: the gap. The 5 shifts right, and 4 drops into slot 1.',
            values: [beforeOne],
            pointers: [{ at: 1, label: 'left', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
            hops: [{ from: 2, to: 1, tone: 'orange', label: 'key' }],
            board: [
              { label: 'key', value: '4', tone: 'orange' },
              { label: 'shifts', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Key 6: hunt slots 0–2. Middle is slot 1: 4 is not bigger than 6, so left = 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'purple' },
              { at: 3, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '6', tone: 'orange' },
              { label: 'peeks', value: '4', tone: 'purple' },
            ],
            say: { text: 'not bigger → left = 2', tone: 'blue' },
          },
          {
            hint: 'Hunt slot 2 only. Middle is slot 2: 5 is not bigger than 6, so left = 3.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'purple' },
              { at: 3, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '6', tone: 'orange' },
              { label: 'peeks', value: '5', tone: 'purple' },
            ],
            say: { text: 'not bigger → left = 3', tone: 'blue' },
          },
          {
            hint: 'left = right = 3: the gap is the 6’s own slot. Nothing shifts — 6 stays put.',
            pointers: [{ at: 3, label: 'left', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '6', tone: 'orange' },
              { label: 'shifts', value: '2', tone: 'blue' },
            ],
            say: { text: '0 shifts this time', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'keys-1-3',
      label: 'Keys 1 and 3',
      title: 'Long shifts: keys 1 and 3',
      tone: 'green',
      body: [
        'The 1 needs three peeks to learn that its spot is the very front. Then **all four** sorted cards shift right.',
        'The hunt was quick, but the shifting is the same work as before. The code moves the whole block with one [[blue|copy]].',
      ],
      note: 'Mid-shift a card shows up twice — that’s fine, the key is safe in your hand.',
      scene: {
        kind: 'array',
        headline: 'Hunt, shift the block, drop',
        rows: [{ values: beforeOne }],
        frames: [
          {
            hint: 'Key 1: hunt slots 0–3. Middle is slot 2: 5 > 1, so right = 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'purple' },
              { at: 4, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '1', tone: 'orange' },
              { label: 'peeks', value: '6', tone: 'purple' },
            ],
            say: { text: 'bigger → right = 2', tone: 'teal' },
          },
          {
            hint: 'Hunt slots 0–1. Middle is slot 1: 4 > 1, so right = 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'purple' },
              { at: 2, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '1', tone: 'orange' },
              { label: 'peeks', value: '7', tone: 'purple' },
            ],
            say: { text: 'bigger → right = 1', tone: 'teal' },
          },
          {
            hint: 'Hunt slot 0 only. Middle is slot 0: 2 > 1, so right = 0.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'mid', tone: 'purple' },
              { at: 1, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '1', tone: 'orange' },
              { label: 'peeks', value: '8', tone: 'purple' },
            ],
            say: { text: 'bigger → right = 0', tone: 'teal' },
          },
          {
            hint: 'Gap at slot 0. copy moves the block 2 4 5 6 one slot right, all in one go.',
            values: [[2, 2, 4, 5, 6, 3]],
            pointers: [{ at: 0, label: 'left', tone: 'blue' }],
            marks: [{ from: 1, to: 4, tone: 'blue', style: 'bracket' }],
            hops: [{ from: 3, to: 4, tone: 'blue', label: 'shift right' }],
            board: [
              { label: 'key', value: '1', tone: 'orange' },
              { label: 'shifts', value: '2 + 4 = 6', tone: 'blue' },
            ],
          },
          {
            hint: 'Drop the key into slot 0. Now 1 2 4 5 6 is sorted.',
            values: [beforeThree],
            pointers: [{ at: 0, label: 'left', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: 'placed', tone: 'orange' },
              { label: 'shifts', value: '6', tone: 'blue' },
            ],
          },
          {
            hint: 'Key 3: hunt slots 0–4. Middle is slot 2: 4 > 3, so right = 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'purple' },
              { at: 5, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'teal', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '3', tone: 'orange' },
              { label: 'peeks', value: '9', tone: 'purple' },
            ],
            say: { text: 'bigger → right = 2', tone: 'teal' },
          },
          {
            hint: 'Hunt slots 0–1. Middle is slot 1: 2 is not bigger than 3, so left = 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'purple' },
              { at: 2, label: 'right', tone: 'teal' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'key', value: '3', tone: 'orange' },
              { label: 'peeks', value: '10', tone: 'purple' },
            ],
            say: { text: 'not bigger → left = 2', tone: 'blue' },
          },
          {
            hint: 'Gap at slot 2. copy moves the block 4 5 6 one slot right.',
            values: [[1, 2, 4, 4, 5, 6]],
            pointers: [{ at: 2, label: 'left', tone: 'blue' }],
            marks: [{ from: 3, to: 5, tone: 'blue', style: 'bracket' }],
            hops: [{ from: 4, to: 5, tone: 'blue', label: 'shift right' }],
            board: [
              { label: 'key', value: '3', tone: 'orange' },
              { label: 'shifts', value: '6 + 3 = 9', tone: 'blue' },
            ],
          },
          {
            hint: 'Drop the key into slot 2. All six cards are sorted!',
            values: [sorted],
            pointers: [{ at: 2, label: 'left', tone: 'blue' }],
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            board: [
              { label: 'peeks', value: '10', tone: 'purple' },
              { label: 'shifts', value: '9', tone: 'blue' },
            ],
            say: { text: 'sorted ✓', tone: 'green' },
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
        'The hunts took 10 peeks in all (the main way checks 12 times on this deal), and the shifting took 9 moves — exactly the same as the main way.',
      ],
      note: 'Halving saves looking, not moving.',
      scene: {
        kind: 'array',
        headline: 'A sorted hand',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '5 keys placed: 10 peeks to find the gaps, 9 shifts to open them.',
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'keys', value: '5', tone: 'orange' },
              { label: 'peeks', value: '10', tone: 'purple' },
              { label: 'shifts', value: '9', tone: 'blue' },
            ],
            say: { text: 'sorted in place ✓', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Looks vs moves',
      title: 'Fewer looks, same moves',
      tone: 'purple',
      body: [
        'On a 1,000-card hand dealt in reverse, halving cuts the looking from about half a million checks to under nine thousand peeks. But every card still has to shift: half a million moves either way.',
        'And on a hand that is **already sorted**, the main way checks once per card, while halving still peeks about log₂ n times.',
      ],
      note: 'Halving helps most when comparing two cards is slow and moving them is cheap.',
      scene: {
        kind: 'cards',
        headline: 'Main way vs halving',
        cards: [
          {
            title: 'Our 6 cards',
            lines: ['main: 12 checks', 'halving: 10 peeks', 'both: 9 shifts'],
            value: 'halving',
            tone: 'orange',
          },
          {
            title: 'Reversed 1000',
            lines: ['main: 499,500', 'halving: 8,977', 'shifts: 499,500'],
            value: 'halving',
            tone: 'green',
          },
          {
            title: 'Sorted 1000',
            lines: ['main: 999 checks', 'halving: 7,987', 'shifts: 0'],
            value: 'main',
            tone: 'blue',
          },
        ],
        footer: 'Shifts stay the same, so the worst case is still O(n²).',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop deals the next card. The inner loop is the halving hunt with left and right; copy shifts the block, then the key drops in.',
      ],
      note: 'nums[middle] <= value sends equal cards right, so a new card lands after its twins: equal cards keep their order.',
      scene: {
        kind: 'code',
        code: 'func insertionSort(nums []int) {\n\tfor index := 1; index < len(nums); index++ {\n\t\tvalue := nums[index]\n\t\tleft, right := 0, index\n\t\tfor left < right {\n\t\t\tmiddle := left + (right-left)/2\n\t\t\tif nums[middle] <= value {\n\t\t\t\tleft = middle + 1\n\t\t\t} else {\n\t\t\t\tright = middle\n\t\t\t}\n\t\t}\n\t\tcopy(nums[left+1:index+1], nums[left:index])\n\t\tnums[left] = value\n\t}\n}\n',
        notes: [
          {
            match: 'index := 1; index < len(nums)',
            note: 'deal the next card (slot 0 is sorted alone)',
            tone: 'orange',
            role: 'loop',
            why: 'A hand of one card is already sorted, so the dealing starts with the second card.',
          },
          {
            match: 'value := nums[index]',
            note: 'pick it up: the key',
            tone: 'orange',
            role: 'lookup',
            why: 'The key is saved first because the shift is about to write over its slot.',
          },
          {
            match: 'left, right := 0, index',
            note: 'hunt the sorted part: slots 0 … index − 1',
            tone: 'teal',
            role: 'setup',
            why: 'The spot can be anywhere from the front to just after the last sorted card, so the hunt covers [0, index).',
          },
          {
            match: 'for left < right',
            note: 'until left meets right',
            tone: 'teal',
            role: 'loop',
            why: 'Each peek halves the range, so this loop takes about log n peeks instead of walking card by card.',
          },
          {
            match: 'middle := left + (right-left)/2',
            note: 'peek at the middle card',
            tone: 'purple',
            role: 'lookup',
            why: 'The middle card splits the range in half, so one look throws away half the hunt.',
          },
          {
            match: 'if nums[middle] <= value',
            note: 'not bigger than the key?',
            tone: 'purple',
            role: 'compare',
            why: 'Using ≤ sends equal cards to the left of the gap, so the new card lands after its twins and ties keep their order.',
          },
          {
            match: 'left = middle + 1',
            note: 'then the gap is after it',
            tone: 'blue',
            role: 'move',
            why: 'This card and everything left of it are not bigger, so the border must lie to its right.',
          },
          {
            match: 'right = middle',
            note: 'bigger: the gap is at or before it',
            tone: 'teal',
            role: 'move',
            why: 'The middle card is bigger, so the gap could be right at it — right stays on it instead of skipping past.',
          },
          {
            match: 'copy(nums[left+1:index+1]',
            note: 'shift the bigger block one slot right',
            tone: 'blue',
            role: 'move',
            why: 'Halving found the spot fast, but every bigger card still has to move — so the shifting work is the same as the main way.',
          },
          {
            match: 'nums[left] = value',
            note: 'drop the key into the gap',
            tone: 'green',
            role: 'store',
            why: 'When left meets right it sits on the border, which is exactly where the key belongs.',
          },
        ],
        cost: {
          time: 'log₂ n peeks but up to n shifts per card → O(n²)',
          space: 'the key is the only spare card → O(1)',
        },
      },
    },
  ],
};

export default spec;
