import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { row, stepsPart2 } from './_parts/imp-63-0-1-knapsack/stepsPart2';

/*
 * Example (the classic one): weights [1, 3, 4, 5], values [1, 4, 5, 7],
 * capacity 7 → 9. A camping trip: water bottle 1 kg ★1, snacks 3 kg ★4,
 * sleeping bag 4 kg ★5, boombox 5 kg ★7, and a 7 kg backpack.
 *
 * Instrumented trace of the reference loop (dp after each item, c counts down):
 *   water   (1, ★1): c=7..1 all take             → [0, 1, 1, 1, 1, 1, 1, 1]
 *   snacks  (3, ★4): c=7,6,5,4 take 1+4=5; c=3 take 0+4=4
 *                                                  → [0, 1, 1, 4, 5, 5, 5, 5]
 *   sleeping bag (4, ★5): c=7 take 4+5=9; c=6,5 take 1+5=6; c=4 0+5=5 tie, keep
 *                                                  → [0, 1, 1, 4, 5, 6, 6, 9]
 *   boombox (5, ★7): c=7 1+7=8 < 9 keep; c=6 1+7=8 take; c=5 0+7=7 take
 *                                                  → [0, 1, 1, 4, 5, 7, 8, 9]
 * Counting up for the snacks instead (from the water row) gives
 *   [0, 1, 1, 4, 5, 5, 8, 9]: box 6 = 4 + 4 and box 7 = 5 + 4 reuse the snacks.
 * Greedy by ★ takes boombox + water = ★8 with 1 kg empty; brute force agrees on 9.
 */

const spec: ScribbleSpec = {
  itemId: 'imp-63-0-1-knapsack',
  title: 'How 0/1 Knapsack works',
  kicker: 'A camping trip, a 7 kg backpack, and a cheat sheet',
  steps: [
    {
      id: 'meet',
      label: 'The backpack',
      title: 'Meet the backpack',
      tone: 'teal',
      body: [
        'You’re packing for a camping trip. Your backpack can carry [[teal|7 kg]] — one gram more and it rips.',
        'Each thing you could bring has a [[blue|weight]] and a [[yellow|fun score ★]]. Which ones should go in?',
      ],
      note: 'Goal: the most **★ fun** without going over **7 kg**.',
      scene: {
        kind: 'story',
        headline: 'Most fun in a 7 kg backpack?',
        props: [
          { icon: 'backpack', label: 'Backpack', sub: 'holds 7 kg', tone: 'teal', badge: '7 kg' },
          { icon: 'bottle', label: 'Water', sub: '★1', tone: 'blue', badge: '1 kg' },
          { icon: 'box', label: 'Snacks', sub: '★4', tone: 'orange', badge: '3 kg' },
          {
            icon: 'scroll',
            label: 'Sleep bag',
            sub: '★5, rolled up',
            tone: 'green',
            badge: '4 kg',
          },
          { icon: 'phone', label: 'Boombox', sub: '★7 (music!)', tone: 'purple', badge: '5 kg' },
        ],
        footer: 'Each thing goes in whole, or stays at home.',
      },
    },
    {
      id: 'switch',
      label: 'Take it or leave it',
      title: 'Take it or leave it',
      tone: 'green',
      body: [
        'Every item is a yes/no switch: [[green|1 = in the bag]], [[pink|0 = left at home]]. That’s the “0/1” in the name.',
        'You can’t pack half a boombox, and you only own one of each thing.',
      ],
      note: '4 switches → 2 × 2 × 2 × 2 = 16 possible bags.',
      scene: {
        kind: 'array',
        headline: 'Water, snacks, sleeping bag, boombox',
        showIndex: false,
        rows: [
          { label: 'kg', values: [1, 3, 4, 5] },
          { label: 'fun ★', values: [1, 4, 5, 7] },
          { label: 'in bag?', values: [0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'Four switches, all off: an empty bag. Left to right: water, snacks, sleeping bag, boombox.',
            marks: [{ row: 2, from: 0, to: 3, tone: 'pink', style: 'fill' }],
            board: [{ label: 'this bag', value: '0 0 0 0', tone: 'pink' }],
          },
          {
            hint: 'Flip on the snacks and the sleeping bag: the bag reads 0 1 1 0.',
            values: [
              [1, 3, 4, 5],
              [1, 4, 5, 7],
              [0, 1, 1, 0],
            ],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 1, to: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'this bag', value: '0 1 1 0', tone: 'green' },
              { label: 'weight', value: '3 + 4 = 7 kg', tone: 'green' },
            ],
          },
          {
            hint: 'Each switch is just 0 or 1 — no halves, no copies. Four switches, 16 bags.',
            marks: [{ row: 2, from: 0, to: 3, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'bags', value: '2 × 2 × 2 × 2 = 16', tone: 'purple' }],
            say: { text: 'no half boombox, no second water bottle', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'greedy',
      label: 'The greedy trap',
      title: 'The greedy trap',
      tone: 'pink',
      body: [
        'The obvious move: grab the coolest thing first. [[purple|Boombox, ★7!]] But it eats 5 kg, so only the water fits after it. Total: ★8, with 1 kg sitting empty.',
        '[[orange|Snacks]] + [[green|sleeping bag]] use all 7 kg and score **★9**.',
      ],
      note: 'Grabbing the “best” thing first can waste space. Greedy ≠ best.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack 7 kg',
        cards: [
          {
            title: 'Greedy grab',
            lines: ['boombox first: 5 kg, ★7', 'then only water fits', '6 kg used, 1 kg empty'],
            value: '★8',
            tone: 'red',
            icon: 'phone',
          },
          {
            title: 'Smart pack',
            lines: ['snacks + sleeping bag', '3 kg + 4 kg = all 7 kg', '★4 + ★5'],
            value: '★9',
            tone: 'green',
            icon: 'backpack',
            wins: true,
          },
        ],
        footer: 'Biggest ★ first lost: 8 < 9.',
      },
    },
    {
      id: 'explode',
      label: 'Too many bags',
      title: 'Too many bags to try',
      tone: 'pink',
      body: [
        'So… just check every possible bag? That works for 4 items (16 bags). But each new item [[pink|doubles]] the list.',
        '50 items is over a quadrillion bags. Even at a billion bags a second, that’s about two weeks of nonstop checking.',
      ],
      note: 'Trying every bag = too slow. Time for a cheat sheet.',
      scene: {
        kind: 'growth',
        headline: 'Every new item doubles the bags',
        rows: [
          { left: '4 items', right: '16 bags' },
          { left: '10 items', right: '1,024 bags' },
          { left: '20 items', right: '1,048,576 bags' },
          { left: '50 items', right: '1,125,899,906,842,624' },
        ],
        mood: 'dizzy',
        footer: 'way too slow!',
      },
    },
    {
      id: 'sheet',
      label: 'The cheat sheet',
      title: 'The cheat sheet',
      tone: 'pink',
      body: [
        'Instead of one huge question, ask 8 tiny ones: what’s the most fun for a bag that holds [[pink|0 kg? 1 kg? … 7 kg?]]',
        'Write each answer in a box. With no items yet, every box says 0.',
      ],
      note: '**best[c]** = the most fun with a bag that holds **c** kg. The 7 kg box will be our answer.',
      scene: {
        ...row([0, 0, 0, 0, 0, 0, 0, 0]),
        headline: 'One box per bag size, 0 to 7 kg',
        frames: [
          {
            hint: 'Box c answers: the most ★ that fits in a c kg bag. No items yet, so all 0.',
            marks: [{ from: 0, to: 7, tone: 'pink', style: 'bracket' }],
            pointers: [{ at: 7, label: 'goal', tone: 'pink' }],
            board: [
              { label: 'box c', value: 'best ★ in c kg', tone: 'pink' },
              { label: 'items yet', value: 'none' },
            ],
          },
          {
            hint: 'Now let the items in one at a time, and update every box each time.',
            marks: [{ from: 7, tone: 'pink', style: 'ring' }],
            pointers: [{ at: 7, label: 'goal', tone: 'pink' }],
            board: [
              { label: 'next', value: 'water, 1 kg ★1', tone: 'blue' },
              { label: 'answer', value: 'box 7', tone: 'pink' },
            ],
            say: { text: 'skip it = keep the box · take it = hop back + add ★', tone: 'ink' },
          },
        ],
      },
    },
    {
      id: 'water',
      label: 'Water bottle',
      title: 'Item 1: the water bottle',
      tone: 'blue',
      body: [
        'Now the water bottle gets its turn ([[blue|1 kg, ★1]]). Every box asks one question: **skip it or take it?**',
        'Taking it means: [[blue|hop back 1 kg]] and add ★1 to whatever that box holds. We walk the boxes from right to left.',
      ],
      note: 'Every bag from 1 kg up can fit the water, so those boxes become ★1.',
      scene: {
        ...row([0, 0, 0, 0, 0, 0, 0, 0]),
        headline: 'Water: 1 kg, ★1',
        frames: [
          {
            hint: 'Water’s turn. Start at the biggest bag, box 7, and walk left.',
            pointers: [{ at: 7, label: 'c', tone: 'blue' }],
            board: [{ label: 'item', value: 'water 1 kg ★1', tone: 'blue' }],
          },
          {
            hint: 'Box 7: skip keeps 0. Take = box 6 (0) + ★1 = 1. Take wins.',
            values: [[0, 0, 0, 0, 0, 0, 0, 1]],
            pointers: [{ at: 7, label: 'c', tone: 'blue' }],
            marks: [
              { from: 6, tone: 'blue', style: 'ring' },
              { from: 7, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 6, to: 7, tone: 'blue', label: '+★1' }],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '0 + 1 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 6: box 5 still says 0, so take gives 1 again.',
            values: [[0, 0, 0, 0, 0, 0, 1, 1]],
            pointers: [{ at: 6, label: 'c', tone: 'blue' }],
            marks: [
              { from: 5, tone: 'blue', style: 'ring' },
              { from: 6, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 5, to: 6, tone: 'blue', label: '+★1' }],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '0 + 1 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'Boxes 5, 4, 3, 2 and 1 do the same. Box 1: box 0 (0) + ★1 = 1.',
            values: [[0, 1, 1, 1, 1, 1, 1, 1]],
            pointers: [{ at: 1, label: 'c', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'blue', style: 'ring' },
              { from: 1, to: 5, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '+★1' }],
            board: [
              { label: 'skip', value: '0' },
              { label: 'take', value: '0 + 1 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'Box 0 is a 0 kg bag: the water can’t fit, so the walk stops. Water done.',
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 1, to: 7, tone: 'blue', style: 'done' },
            ],
            board: [{ label: 'row now', value: '0 1 1 1 1 1 1 1', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'snacks',
      label: 'Snacks',
      title: 'Item 2: the snacks',
      tone: 'orange',
      body: [
        'Snacks weigh [[orange|3 kg and give ★4]]. Look at the 4 kg box: skipping keeps ★1.',
        'Taking means hopping back 3 boxes to the 1 kg box (★1) and adding ★4 → **★5**. Take wins!',
      ],
      note: '**Take it** = the box *weight* kg to the left + its ★. **Skip it** = the number already here.',
      scene: {
        ...row([0, 1, 1, 1, 1, 1, 1, 1]),
        headline: 'Snacks: 3 kg, ★4',
        frames: [
          {
            hint: 'Snacks’ turn. The row still holds the water answers. Start at box 7.',
            pointers: [{ at: 7, label: 'c', tone: 'orange' }],
            board: [{ label: 'item', value: 'snacks 3 kg ★4', tone: 'orange' }],
          },
          {
            hint: 'Box 7: skip keeps 1. Take = hop back 3 to box 4 (1) + ★4 = 5. Take wins.',
            values: [[0, 1, 1, 1, 1, 1, 1, 5]],
            pointers: [{ at: 7, label: 'c', tone: 'orange' }],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 7, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 4, to: 7, tone: 'orange', label: '+★4' }],
            board: [
              { label: 'skip', value: '1' },
              { label: 'take', value: '1 + 4 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 6: take = box 3 (1) + ★4 = 5. Beats 1.',
            values: [[0, 1, 1, 1, 1, 1, 5, 5]],
            pointers: [{ at: 6, label: 'c', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 6, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 3, to: 6, tone: 'orange', label: '+★4' }],
            board: [
              { label: 'skip', value: '1' },
              { label: 'take', value: '1 + 4 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 5: take = box 2 (1) + ★4 = 5. Beats 1.',
            values: [[0, 1, 1, 1, 1, 5, 5, 5]],
            pointers: [{ at: 5, label: 'c', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 2, to: 5, tone: 'orange', label: '+★4' }],
            board: [
              { label: 'skip', value: '1' },
              { label: 'take', value: '1 + 4 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 4: skip keeps 1. Hop back 3 to box 1 (1) and add ★4 → 5. Take wins!',
            values: [[0, 1, 1, 1, 5, 5, 5, 5]],
            pointers: [{ at: 4, label: 'c', tone: 'orange' }],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 1, to: 4, tone: 'orange', label: '+★4' }],
            board: [
              { label: 'skip', value: '1' },
              { label: 'take', value: '1 + 4 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 3: take = box 0 (0) + ★4 = 4. Beats 1: just the snacks.',
            values: [[0, 1, 1, 4, 5, 5, 5, 5]],
            pointers: [{ at: 3, label: 'c', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 0, to: 3, tone: 'orange', label: '+★4' }],
            board: [
              { label: 'skip', value: '1' },
              { label: 'take', value: '0 + 4 = 4', tone: 'orange' },
            ],
          },
          {
            hint: 'Boxes 0, 1 and 2 are smaller than 3 kg, so the walk stops. Snacks done.',
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 3, to: 7, tone: 'orange', style: 'done' },
            ],
            board: [{ label: 'row now', value: '0 1 1 4 5 5 5 5', tone: 'orange' }],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
