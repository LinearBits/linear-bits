import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-arrays-max-rectangle-in-histogram/expand-around-each-barPart2';

/*
 * Example: heights = [2, 1, 5, 6, 2, 3] → 10 (buildings 2–3, height 5, width 2).
 * Each building in turn sets the height; l and r stretch while neighbours are at least as tall:
 *   c0 (2): l 0, r 0 → 2 × 1 = 2      c1 (1): l 0, r 5 → 1 × 6 = 6
 *   c2 (5): l 2, r 3 → 5 × 2 = 10     c3 (6): l 3, r 3 → 6 × 1 = 6
 *   c4 (2): l 2, r 5 → 2 × 4 = 8      c5 (3): l 5, r 5 → 3 × 1 = 3     best 10
 */

const city = [2, 1, 5, 6, 2, 3];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-rectangle-in-histogram',
  solution: {
    approachId: 'expand-around-each-bar',
    label: 'Expand around each bar',
    file: 'variants/expand-around-each-bar.go',
  },
  title: 'Max rectangle by stretching each bar',
  kicker: 'Six buildings, one giant mural, and every building stretching its own',
  steps: [
    {
      id: 'story',
      label: 'The mural',
      title: 'Paint the biggest mural',
      tone: 'teal',
      body: [
        'Six buildings stand side by side, each one block wide, with heights 2, 1, 5, 6, 2, 3.',
        'You may paint one [[orange|rectangular mural]] across their fronts. It starts at the ground and **can’t go above any roof it covers**. What is the biggest area you can paint?',
      ],
      note: 'Area = width (how many buildings) × height.',
      scene: {
        kind: 'story',
        headline: 'Biggest rectangle on the building fronts?',
        props: [
          { icon: 'building', label: 'Six buildings', sub: '2 1 5 6 2 3', tone: 'blue' },
          { icon: 'flag', label: 'One mural', sub: 'from the ground up', tone: 'orange' },
          { icon: 'trophy', label: 'Biggest area', sub: 'how big?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: let each building stretch its own mural.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A waiting stack, or stretch each?',
      tone: 'pink',
      body: [
        'The main way walks the city once with a [[purple|stack]] of buildings waiting their turn; a shorter newcomer finishes their murals.',
        'This way is plainer: let [[orange|each building in turn]] set the mural’s height, and stretch the mural left and right as far as the roofs allow. No stack — but a lot of walking the same roofs again.',
      ],
      note: 'No extra memory at all, but one building may walk most of the city again.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the biggest mural',
        cards: [
          {
            title: 'Waiting stack',
            lines: ['walk left to right once', 'tall ones wait on a stack', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'building',
          },
          {
            title: 'Stretch each',
            lines: [
              'each building sets height',
              'stretch left, stretch right',
              'stop at a shorter roof',
            ],
            value: 'O(n²)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we stretch a mural around every building.',
      },
    },
    {
      id: 'idea',
      label: 'Who sets the height',
      title: 'Every mural has a shortest building',
      tone: 'orange',
      body: [
        'The biggest mural is as tall as the [[blue|shortest building]] it covers — and that shortest one is one of the six.',
        'So try each building as the height. From it, stretch [[orange|left and right]] while the neighbours are at least as tall. A shorter roof stops the stretch.',
      ],
      note: 'Stretch rule: keep going while the next roof is at least this building’s height.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Building 4 sets the height: 2',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Building 4 is 2 tall. How wide can a 2-tall mural around it go?',
            pointers: [{ at: 4, label: 'c', tone: 'purple' }],
            marks: [{ from: 4, tone: 'purple', style: 'ring' }],
            board: [{ label: 'height', value: '2', tone: 'purple' }],
          },
          {
            hint: 'Left: 6 and 5 are tall enough, 1 is not. Right: 3 is tall enough, then the city ends.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 4, label: 'c', tone: 'purple' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'orange', style: 'fill', level: 2 },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'width', value: '5 − 2 + 1 = 4', tone: 'orange' },
              { label: 'area', value: '2 × 4 = 8', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'buildings-0-1',
      label: 'Buildings 0 and 1',
      title: 'Buildings 0 and 1 stretch out',
      tone: 'green',
      body: [
        'Building 0 is 2 tall, but its right neighbour is only 1: no room to stretch. A 2 × 1 mural.',
        'Building 1 is the shortest of all, so **every** neighbour is tall enough. Its mural stretches across the whole city: 1 × 6.',
      ],
      note: 'l and r start on the building itself and step out one roof at a time — left first, then right.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Orange = the mural so far',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Building 0, height 2. l and r start on it. Nothing is to its left.',
            pointers: [
              { at: 0, label: 'c', tone: 'purple' },
              { at: 0, label: 'l', tone: 'blue' },
              { at: 0, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'orange', style: 'fill', level: 2 },
              { from: 0, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'purple' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Right: building 1 is only 1 tall, below 2 — stop. Mural 2 × 1 = 2. best = 2.',
            pointers: [
              { at: 0, label: 'c', tone: 'purple' },
              { at: 0, label: 'l', tone: 'blue' },
              { at: 0, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'orange', style: 'fill', level: 2 },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'area', value: '2 × 1 = 2', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Building 1, height 1. Left: 2 ≥ 1, so l steps to 0 — the city’s edge.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'c', tone: 'purple' },
              { at: 1, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'fill', level: 1 },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '1', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Now right: 5 ≥ 1, so r steps to 2.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'c', tone: 'purple' },
              { at: 2, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill', level: 1 },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '1', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Right: 6 ≥ 1, so r steps to 3.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'c', tone: 'purple' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'orange', style: 'fill', level: 1 },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '1', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Right: 2 ≥ 1, so r steps to 4.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'c', tone: 'purple' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'fill', level: 1 },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '1', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Right: 3 ≥ 1, so r steps to 5 — the last building.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'c', tone: 'purple' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'orange', style: 'fill', level: 1 },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '1', tone: 'purple' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Width 5 − 0 + 1 = 6. Mural 1 × 6 = 6 beats 2: best = 6.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'c', tone: 'purple' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 5, tone: 'orange', style: 'fill', level: 1 }],
            board: [
              { label: 'width', value: '5 − 0 + 1 = 6', tone: 'orange' },
              { label: 'area', value: '1 × 6 = 6', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'buildings-2-3',
      label: 'Buildings 2 and 3',
      title: 'Building 2 finds the big one',
      tone: 'blue',
      body: [
        'Building 2 is 5 tall. Its left neighbour (1) is too short, but building 3 (6) is tall enough: a 5 × 2 mural — [[pink|10]], a new best.',
        'Building 3 is the tallest. Both its neighbours are shorter, so its mural is just 6 × 1.',
      ],
      note: 'A tall building gets a narrow mural; a short one gets a wide, low one.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Orange = the mural so far',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Building 2, height 5. Left: 1 is below 5, so l stays at 2.',
            pointers: [
              { at: 2, label: 'c', tone: 'purple' },
              { at: 2, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, tone: 'orange', style: 'fill', level: 5 },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '5', tone: 'purple' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Right: 6 ≥ 5, so r steps to 3.',
            pointers: [
              { at: 2, label: 'c', tone: 'purple' },
              { at: 2, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'orange', style: 'fill', level: 5 },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '5', tone: 'purple' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Right: 2 is below 5 — stop. Mural 5 × 2 = 10. A new best!',
            pointers: [
              { at: 2, label: 'c', tone: 'purple' },
              { at: 2, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'orange', style: 'fill', level: 5 },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'width', value: '3 − 2 + 1 = 2', tone: 'orange' },
              { label: 'area', value: '5 × 2 = 10', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Building 3, height 6. Left 5 and right 2 are both shorter: 6 × 1 = 6.',
            pointers: [
              { at: 3, label: 'c', tone: 'purple' },
              { at: 3, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'orange', style: 'fill', level: 6 },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'area', value: '6 × 1 = 6', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'buildings-4-5',
      label: 'Buildings 4 and 5',
      title: 'Short building 4 reaches far',
      tone: 'purple',
      body: [
        'Building 4 is only 2 tall, so it can reach over the tall ones on its left: 6, then 5, until the 1 stops it. On its right, 3 is tall enough.',
        'Building 5 (3 tall) is stopped at once by the 2 on its left: 3 × 1.',
      ],
      note: 'Building 4 steps onto roofs 3 and 2, which building 1 already stepped over. That re-walking is the price of this way.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Orange = the mural so far',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Building 4, height 2. l and r start on it.',
            pointers: [
              { at: 4, label: 'c', tone: 'purple' },
              { at: 4, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 4, tone: 'orange', style: 'fill', level: 2 },
              { from: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'purple' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Left: 6 ≥ 2, so l steps to 3.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 4, label: 'c', tone: 'purple' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'orange', style: 'fill', level: 2 },
              { from: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'purple' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Left: 5 ≥ 2, so l steps to 2.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 4, label: 'c', tone: 'purple' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'orange', style: 'fill', level: 2 },
              { from: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'purple' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Left: 1 is below 2 — stop. Now right: 3 ≥ 2, so r steps to 5.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 4, label: 'c', tone: 'purple' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'orange', style: 'fill', level: 2 },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'height', value: '2', tone: 'purple' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 5 is the last building. Mural 2 × 4 = 8 — not better than 10.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 4, label: 'c', tone: 'purple' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 2, to: 5, tone: 'orange', style: 'fill', level: 2 }],
            board: [
              { label: 'width', value: '5 − 2 + 1 = 4', tone: 'orange' },
              { label: 'area', value: '2 × 4 = 8', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Building 5, height 3. Left: 2 is below 3 — stop. 3 × 1 = 3. Every building had its turn.',
            pointers: [
              { at: 5, label: 'c', tone: 'purple' },
              { at: 5, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 5, tone: 'orange', style: 'fill', level: 3 },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'area', value: '3 × 1 = 3', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
            say: { text: 'return 10', tone: 'pink' },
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
        'The biggest mural covers buildings 2 and 3, five blocks high: 5 × 2 = [[pink|10]]. It was found on building 2’s turn.',
        'Six murals were measured — one per building, each as wide as its own height allowed.',
      ],
      note: 'Answer: 10.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Buildings 2–3, five high',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Height 5 (building 2’s height) × width 2 = 10.',
            marks: [{ from: 2, to: 3, tone: 'pink', style: 'fill', level: 5 }],
            board: [{ label: 'answer', value: '5 × 2 = 10', tone: 'pink' }],
            say: { text: 'the biggest mural ✓', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
