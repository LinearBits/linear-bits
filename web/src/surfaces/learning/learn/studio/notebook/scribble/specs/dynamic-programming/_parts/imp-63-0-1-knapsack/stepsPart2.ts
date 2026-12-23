import type { ArrayScene, ScribbleSpec } from '../../../../spec/scribbleSpec';

export const row = (values: number[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [{ label: 'best ★', values }],
});

export const stepsPart2: ScribbleSpec['steps'] = [
  {
    id: 'count-down',
    label: 'Why count down',
    title: 'Why count down?',
    tone: 'green',
    body: [
      'We fill the boxes [[green|right to left]]. Here’s what goes wrong the other way:',
      'Counting up, the 3 kg box grabs the snacks first. Then the 6 kg box hops back onto it and grabs them [[pink|again]] — two bags of snacks! We only have one.',
    ],
    note: 'Counting down means you only look back at boxes that haven’t used this item yet.',
    scene: {
      kind: 'array',
      headline: 'The snacks, walked two ways',
      rows: [
        { label: 'count up', values: [0, 1, 1, 1, 1, 1, 1, 1] },
        { label: 'count down', values: [0, 1, 1, 1, 1, 1, 1, 1] },
      ],
      frames: [
        {
          hint: 'Both rows start from the water row. Top walks up from box 3; bottom walks down from 7.',
          board: [{ label: 'item', value: 'snacks 3 kg ★4', tone: 'orange' }],
        },
        {
          hint: 'Counting up, box 3 goes first: box 0 (0) + ★4 = 4. Box 3 now holds the snacks.',
          values: [
            [0, 1, 1, 4, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1],
          ],
          pointers: [{ row: 0, at: 3, label: 'c', tone: 'red' }],
          marks: [{ row: 0, from: 3, tone: 'orange', style: 'fill' }],
          hops: [{ row: 0, from: 0, to: 3, tone: 'orange', label: '+★4' }],
        },
        {
          hint: 'Boxes 4 and 5 take the snacks too: 1 + 4 = 5 each. So far, so good.',
          values: [
            [0, 1, 1, 4, 5, 5, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1],
          ],
          pointers: [{ row: 0, at: 5, label: 'c', tone: 'red' }],
          marks: [{ row: 0, from: 4, to: 5, tone: 'orange', style: 'fill' }],
          hops: [
            { row: 0, from: 1, to: 4, tone: 'orange', label: '+★4' },
            { row: 0, from: 2, to: 5, tone: 'orange', label: '+★4' },
          ],
        },
        {
          hint: 'Box 6 hops back to box 3 — which already used the snacks! 4 + 4 = 8.',
          values: [
            [0, 1, 1, 4, 5, 5, 8, 1],
            [0, 1, 1, 1, 1, 1, 1, 1],
          ],
          pointers: [{ row: 0, at: 6, label: 'c', tone: 'red' }],
          marks: [
            { row: 0, from: 3, tone: 'red', style: 'ring' },
            { row: 0, from: 6, tone: 'red', style: 'fill' },
          ],
          hops: [{ row: 0, from: 3, to: 6, tone: 'red', label: '+★4 again' }],
          board: [{ label: 'box 6', value: 'snacks + snacks = 8', tone: 'red' }],
          say: { text: 'Two bags of snacks?! We only own one.', tone: 'red' },
        },
        {
          hint: 'Box 7 hops to box 4 (snacks + water, 5) and adds the snacks again: 9. Wrong too.',
          values: [
            [0, 1, 1, 4, 5, 5, 8, 9],
            [0, 1, 1, 1, 1, 1, 1, 1],
          ],
          pointers: [{ row: 0, at: 7, label: 'c', tone: 'red' }],
          marks: [
            { row: 0, from: 4, tone: 'red', style: 'ring' },
            { row: 0, from: 7, tone: 'red', style: 'fill' },
          ],
          hops: [{ row: 0, from: 4, to: 7, tone: 'red', label: '+★4 again' }],
          board: [{ label: 'box 7', value: '5 + 4 = 9 ✗', tone: 'red' }],
        },
        {
          hint: 'Counting down, box 6 goes before box 3. Box 3 still says 1 (no snacks): 1 + 4 = 5.',
          values: [
            [0, 1, 1, 4, 5, 5, 8, 9],
            [0, 1, 1, 1, 1, 1, 5, 5],
          ],
          pointers: [{ row: 1, at: 6, label: 'c', tone: 'green' }],
          marks: [
            { row: 1, from: 3, tone: 'green', style: 'ring' },
            { row: 1, from: 6, tone: 'green', style: 'fill' },
          ],
          hops: [{ row: 1, from: 3, to: 6, tone: 'green', label: '+★4' }],
          board: [{ label: 'box 6', value: '1 + 4 = 5 ✓', tone: 'green' }],
        },
        {
          hint: 'The down walk finishes with snacks used once per box. The up row’s 8 and 9 are fake.',
          values: [
            [0, 1, 1, 4, 5, 5, 8, 9],
            [0, 1, 1, 4, 5, 5, 5, 5],
          ],
          marks: [
            { row: 0, from: 6, to: 7, tone: 'red', style: 'cross' },
            { row: 1, from: 3, to: 7, tone: 'green', style: 'done' },
          ],
          board: [
            { label: 'count up', value: 'box 6 = 8 ✗', tone: 'red' },
            { label: 'count down', value: 'box 6 = 5 ✓', tone: 'green' },
          ],
          say: { text: 'That’s why the loop says c-- (count down).', tone: 'green' },
        },
      ],
    },
  },
  {
    id: 'sleeping-bag',
    label: 'Sleeping bag',
    title: 'Item 3: the sleeping bag',
    tone: 'green',
    body: [
      'Sleeping bag: [[green|4 kg, ★5]]. The 7 kg box hops back 4 to the 3 kg box, which already holds the snacks (★4).',
      '4 + 5 = **★9** — way better than the ★5 it had. Big jump!',
    ],
    note: 'Each box remembers the best combo so far — you never redo old work.',
    scene: {
      ...row([0, 1, 1, 4, 5, 5, 5, 5]),
      headline: 'Sleeping bag: 4 kg, ★5',
      frames: [
        {
          hint: 'Sleeping bag’s turn. The row holds the best for water + snacks. Start at box 7.',
          pointers: [{ at: 7, label: 'c', tone: 'green' }],
          board: [{ label: 'item', value: 'sleep bag 4 kg ★5', tone: 'green' }],
        },
        {
          hint: 'Box 7: hop back 4 to box 3, the snacks (4). 4 + 5 = 9 beats 5!',
          values: [[0, 1, 1, 4, 5, 5, 5, 9]],
          pointers: [{ at: 7, label: 'c', tone: 'green' }],
          marks: [
            { from: 3, tone: 'orange', style: 'ring' },
            { from: 7, tone: 'green', style: 'fill' },
          ],
          hops: [{ from: 3, to: 7, tone: 'green', label: '+★5' }],
          board: [
            { label: 'skip', value: '5' },
            { label: 'take', value: '4 + 5 = 9', tone: 'green' },
          ],
          say: { text: 'Big jump: 5 → 9', tone: 'green' },
        },
        {
          hint: 'Box 6: take = box 2 (1) + ★5 = 6. Beats 5.',
          values: [[0, 1, 1, 4, 5, 5, 6, 9]],
          pointers: [{ at: 6, label: 'c', tone: 'green' }],
          marks: [
            { from: 2, tone: 'green', style: 'ring' },
            { from: 6, tone: 'green', style: 'fill' },
          ],
          hops: [{ from: 2, to: 6, tone: 'green', label: '+★5' }],
          board: [
            { label: 'skip', value: '5' },
            { label: 'take', value: '1 + 5 = 6', tone: 'green' },
          ],
        },
        {
          hint: 'Box 5: take = box 1 (1) + ★5 = 6. Beats 5.',
          values: [[0, 1, 1, 4, 5, 6, 6, 9]],
          pointers: [{ at: 5, label: 'c', tone: 'green' }],
          marks: [
            { from: 1, tone: 'green', style: 'ring' },
            { from: 5, tone: 'green', style: 'fill' },
          ],
          hops: [{ from: 1, to: 5, tone: 'green', label: '+★5' }],
          board: [
            { label: 'skip', value: '5' },
            { label: 'take', value: '1 + 5 = 6', tone: 'green' },
          ],
        },
        {
          hint: 'Box 4: take = box 0 (0) + ★5 = 5. A tie with skip, so the box keeps its 5.',
          pointers: [{ at: 4, label: 'c', tone: 'green' }],
          marks: [
            { from: 0, tone: 'green', style: 'ring' },
            { from: 4, tone: 'faint', style: 'fill' },
          ],
          hops: [{ from: 0, to: 4, tone: 'green', label: '+★5' }],
          board: [
            { label: 'skip', value: '5' },
            { label: 'take', value: '0 + 5 = 5' },
            { label: 'tie', value: 'keep 5' },
          ],
        },
        {
          hint: 'Boxes 0 to 3 are smaller than 4 kg, so the walk stops. Sleeping bag done.',
          marks: [
            { from: 0, to: 3, tone: 'faint', style: 'fill' },
            { from: 4, to: 7, tone: 'green', style: 'done' },
          ],
          board: [{ label: 'row now', value: '0 1 1 4 5 6 6 9', tone: 'green' }],
        },
      ],
    },
  },
  {
    id: 'boombox',
    label: 'Boombox',
    title: 'Item 4: the boombox',
    tone: 'purple',
    body: [
      'Boombox: [[purple|5 kg, ★7]]. This is where greedy lost. For the 7 kg box, taking means ★7 + the 2 kg box (★1) = ★8.',
      'Skipping keeps **★9**. Skip wins, so the boombox stays home.',
    ],
    note: 'The cheat sheet checks both options every time, so a shiny item can’t fool it.',
    scene: {
      ...row([0, 1, 1, 4, 5, 6, 6, 9]),
      headline: 'Boombox: 5 kg, ★7',
      frames: [
        {
          hint: 'Boombox’s turn, the last item. Start at box 7.',
          pointers: [{ at: 7, label: 'c', tone: 'purple' }],
          board: [{ label: 'item', value: 'boombox 5 kg ★7', tone: 'purple' }],
        },
        {
          hint: 'Box 7: take = box 2 (1) + ★7 = 8. Skip keeps 9. Skip wins — boombox stays home.',
          pointers: [{ at: 7, label: 'c', tone: 'purple' }],
          marks: [
            { from: 2, tone: 'purple', style: 'ring' },
            { from: 7, tone: 'pink', style: 'ring' },
          ],
          hops: [{ from: 2, to: 7, tone: 'purple', label: '+★7' }],
          board: [
            { label: 'skip', value: '9', tone: 'pink' },
            { label: 'take', value: '1 + 7 = 8' },
          ],
          say: { text: 'This is where greedy lost: 8 < 9.', tone: 'pink' },
        },
        {
          hint: 'Box 6: take = box 1 (1) + ★7 = 8. Beats 6.',
          values: [[0, 1, 1, 4, 5, 6, 8, 9]],
          pointers: [{ at: 6, label: 'c', tone: 'purple' }],
          marks: [
            { from: 1, tone: 'purple', style: 'ring' },
            { from: 6, tone: 'purple', style: 'fill' },
          ],
          hops: [{ from: 1, to: 6, tone: 'purple', label: '+★7' }],
          board: [
            { label: 'skip', value: '6' },
            { label: 'take', value: '1 + 7 = 8', tone: 'purple' },
          ],
        },
        {
          hint: 'Box 5: take = box 0 (0) + ★7 = 7. Beats 6.',
          values: [[0, 1, 1, 4, 5, 7, 8, 9]],
          pointers: [{ at: 5, label: 'c', tone: 'purple' }],
          marks: [
            { from: 0, tone: 'purple', style: 'ring' },
            { from: 5, tone: 'purple', style: 'fill' },
          ],
          hops: [{ from: 0, to: 5, tone: 'purple', label: '+★7' }],
          board: [
            { label: 'skip', value: '6' },
            { label: 'take', value: '0 + 7 = 7', tone: 'purple' },
          ],
        },
        {
          hint: 'Boxes 0 to 4 are smaller than 5 kg, so the walk stops. Every item has had its turn.',
          marks: [
            { from: 0, to: 4, tone: 'faint', style: 'fill' },
            { from: 5, to: 7, tone: 'purple', style: 'done' },
          ],
          board: [{ label: 'row now', value: '0 1 1 4 5 7 8 9', tone: 'purple' }],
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
      'Every item has had its turn. The last box says [[pink|★9]] — the most fun a 7 kg bag can hold.',
      'Retrace the hops: 9 came from the [[green|sleeping bag]] + the 3 kg box, and that came from the [[orange|snacks]].',
    ],
    note: 'Answer: snacks + sleeping bag = 7 kg, ★9.',
    scene: {
      ...row([0, 1, 1, 4, 5, 7, 8, 9]),
      headline: 'The last box wins',
      frames: [
        {
          hint: 'The finished row. Box 7, the full 7 kg bag, says 9.',
          marks: [
            { from: 7, tone: 'pink', style: 'fill' },
            { from: 7, tone: 'pink', style: 'ring' },
          ],
          pointers: [{ at: 7, label: 'answer', tone: 'pink' }],
          board: [{ label: 'answer', value: '★9', tone: 'pink' }],
        },
        {
          hint: '9 came from the sleeping bag: box 3 (4) + ★5. Hop back 4 kg.',
          marks: [
            { from: 7, tone: 'pink', style: 'ring' },
            { from: 3, tone: 'green', style: 'ring' },
          ],
          hops: [{ from: 7, to: 3, tone: 'green', label: 'sleeping bag' }],
          board: [
            { label: 'answer', value: '★9', tone: 'pink' },
            { label: 'box 7', value: '4 + ★5 = 9', tone: 'green' },
          ],
        },
        {
          hint: 'Box 3’s 4 came from the snacks: box 0 (0) + ★4. Back to the empty bag.',
          marks: [
            { from: 7, tone: 'pink', style: 'ring' },
            { from: 3, tone: 'green', style: 'ring' },
            { from: 0, tone: 'orange', style: 'ring' },
          ],
          hops: [
            { from: 7, to: 3, tone: 'green', label: 'sleeping bag' },
            { from: 3, to: 0, tone: 'orange', label: 'snacks' },
          ],
          board: [
            { label: 'bag', value: 'snacks + sleep bag', tone: 'pink' },
            { label: 'weight', value: '3 + 4 = 7 kg' },
            { label: 'fun', value: '4 + 5 = ★9', tone: 'pink' },
          ],
          say: { text: 'Snacks + sleeping bag: every kg used, ★9.', tone: 'pink' },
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
      'The whole trick fits in about ten lines.',
      'Every coloured line is something you already drew: the [[pink|row of boxes]], [[blue|one item at a time]], the [[green|count-down walk]], and the [[orange|take-or-skip]] choice.',
    ],
    note: '50 items × a 1,000 kg bag = 50,000 checks. Way better than a quadrillion bags.',
    scene: {
      kind: 'code',
      code: 'func knapsack(weights []int, values []int, capacity int) int {\n\tdp := make([]int, capacity+1)\n\tfor i := range weights {\n\t\tw, v := weights[i], values[i]\n\t\tfor c := capacity; c >= w; c-- {\n\t\t\tif dp[c-w]+v > dp[c] {\n\t\t\t\tdp[c] = dp[c-w] + v\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[capacity]\n}\n',
      notes: [
        {
          match: 'dp := make',
          note: 'the cheat sheet: one box per kg, all 0',
          tone: 'pink',
          role: 'setup',
          why: 'Box c answers: the most ★ a bag holding c kg can carry. With no items yet, every box is 0.',
        },
        {
          match: 'for i := range weights',
          note: 'one item at a time',
          tone: 'blue',
          role: 'loop',
          why: 'Each item gets exactly one turn, so it can be packed at most once.',
        },
        {
          match: 'w, v := weights[i]',
          note: 'its kg and its ★',
          tone: 'blue',
          role: 'setup',
          why: 'Taking the item costs w kg of space and earns v fun points.',
        },
        {
          match: 'c >= w; c--',
          note: 'count down, only boxes it fits in',
          tone: 'green',
          role: 'loop',
          why: 'Right to left, each box hops back to boxes not yet touched this turn — so no item is packed twice.',
        },
        {
          match: 'if dp[c-w]+v > dp[c]',
          note: 'take (hop back w, add v) beats skip?',
          tone: 'orange',
          role: 'compare',
          why: 'Taking it means the best bag for c − w kg plus this item’s ★; skipping keeps the box as it is.',
        },
        {
          match: 'dp[c] = dp[c-w] + v',
          note: 'then write the bigger number',
          tone: 'orange',
          role: 'store',
          why: 'The 7 kg box becomes ★4 + ★5 = [[pink|★9]] when the sleeping bag joins the snacks.',
        },
        {
          match: 'return dp[capacity]',
          note: 'the last box is the answer',
          tone: 'pink',
          role: 'result',
          why: 'After every item’s turn, the 7 kg box holds the most fun: [[pink|★9]].',
        },
      ],
      cost: {
        time: 'at most 4 items × 7 boxes = 28 checks → O(n × capacity)',
        space: 'one row of capacity + 1 boxes → O(capacity)',
      },
    },
  },
];
