import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: n = 12 → 3 squares (4 + 4 + 4). Biggest-first gives 9 + 1 + 1 + 1 = 4.
 * The dp row is drawn whole, boxes 0..12, so the index under a box is its order
 * size; box 0 = 0 is the "nothing left over" case the hops land on.
 */

const empty = '';
const final: SpecCell[] = [0, 1, 2, 3, 1, 2, 3, 4, 2, 1, 2, 3, 3];
const upTo = (k: number): SpecCell[] => final.map((v, i) => (i <= k ? v : empty));

const chart: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'fewest', values: upTo(0) }],
};

const spec: ScribbleSpec = {
  itemId: 'imp-64-perfect-squares',
  title: 'How Perfect Squares works',
  kicker: 'Square chocolate boxes of 1, 4 and 9 pieces, and an order of 12',
  steps: [
    {
      id: 'story',
      label: 'The chocolate order',
      title: 'Pack 12 pieces in square boxes',
      tone: 'teal',
      body: [
        'A chocolate shop only sells **square** boxes: 1 × 1 (1 piece), 2 × 2 (4 pieces), 3 × 3 (9 pieces) and so on. Those are the [[teal|perfect squares]].',
        'A customer wants exactly [[orange|12 pieces]]. What is the **fewest boxes** that hold exactly 12?',
      ],
      note: 'You can use the same box size as many times as you like.',
      scene: {
        kind: 'story',
        headline: 'Fewest square boxes for 12 pieces?',
        props: [
          { icon: 'box', label: 'Square boxes', sub: '1, 4, 9 pieces…', tone: 'teal' },
          {
            icon: 'gift',
            label: 'The order',
            sub: 'exactly 12 pieces',
            tone: 'orange',
            badge: '12',
          },
          { icon: 'magnifier', label: 'Fewest boxes', sub: 'how few?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fill', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '16 is too big for 12, so only 1, 4 and 9 matter here.',
      },
    },
    {
      id: 'greedy',
      label: 'Biggest box first?',
      title: 'The biggest-box trap',
      tone: 'pink',
      body: [
        'The obvious move: use the [[red|biggest box]] that fits. A 9-box leaves 3 pieces, and 3 needs three 1-boxes. That’s 4 boxes.',
        'But three [[green|4-boxes]] hold 4 + 4 + 4 = 12 — only **3 boxes**.',
      ],
      note: 'Biggest-first sounds smart but can lose. We need to check every box size.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack 12 pieces',
        cards: [
          {
            title: 'Biggest first',
            lines: ['9-box, 3 pieces left', 'then 1 + 1 + 1', '9 + 1 + 1 + 1 = 12'],
            value: '4 boxes',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Three 4-boxes',
            lines: ['skip the 9-box', '4 + 4 + 4 = 12'],
            value: '3 boxes',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Try every mix?',
      title: 'Trying every mix piles up',
      tone: 'pink',
      body: [
        'To be sure, you could try every box as the last one, then every box before that, and so on, without writing anything down.',
        'For 12 pieces that is 104 tries. For 100 pieces it is about [[pink|2.3 quadrillion]].',
      ],
      note: 'The same smaller orders (like “best for 3 pieces”) get solved again and again.',
      scene: {
        kind: 'growth',
        headline: 'Tries without a notebook',
        rows: [
          { left: '12 pieces', right: '104 tries' },
          { left: '30 pieces', right: '55,778 tries' },
          { left: '50 pieces', right: '60 million tries' },
          { left: '100 pieces', right: '2.3 quadrillion' },
        ],
        mood: 'dizzy',
        footer: 'Solve each small order once, and write it down.',
      },
    },
    {
      id: 'last-box',
      label: 'The last box',
      title: 'Think about the last box',
      tone: 'orange',
      body: [
        'The best packing of 12 has some **last box**: a [[blue|1-box]], a [[orange|4-box]] or a [[purple|9-box]]. Before it, you had packed 11, 8 or 3 pieces.',
        'So fewest(12) = 1 + the smallest of fewest(11), fewest(8) and fewest(3).',
      ],
      note: 'fewest(i) = 1 + smallest fewest(i − square), over every square that fits.',
      scene: {
        ...chart,
        headline: 'Into 12 from 11, 8 or 3',
        frames: [
          {
            hint: 'Add a 1-box to 11, a 4-box to 8, or a 9-box to 3 — all make 12.',
            values: [final.map((_, i) => (i === 12 ? '?' : empty))],
            marks: [{ from: 12, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 11, to: 12, tone: 'blue', label: '+1' },
              { from: 8, to: 12, tone: 'orange', label: '+4' },
              { from: 3, to: 12, tone: 'purple', label: '+9' },
            ],
            say: { text: 'fewest(12) = 1 + smallest of the three', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill-small',
      label: 'Orders 1 to 6',
      title: 'Fill small orders first',
      tone: 'green',
      body: [
        'Write the best answer for every order from 0 up to 12. Each order starts at the worst case — **all 1-boxes** — then tries every square box as the last one.',
        'If the last box uses up every piece, it builds on box 0, the empty order: [[green|0 boxes + 1]].',
      ],
      note: 'Each order only looks at smaller orders, which are already written down.',
      scene: {
        ...chart,
        headline: 'Box i = fewest boxes for i pieces',
        frames: [
          {
            hint: 'Box 0 = 0: an order of 0 pieces needs no boxes at all.',
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Orders 1, 2, 3: only the 1-box fits, so 1, 2 and 3 boxes.',
            values: [upTo(3)],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
            ],
            hops: [
              { from: 0, to: 1, tone: 'blue', label: '+1' },
              { from: 1, to: 2, tone: 'blue', label: '+1' },
              { from: 2, to: 3, tone: 'blue', label: '+1' },
            ],
          },
          {
            hint: 'Order 4: four 1-boxes… or ONE 4-box on top of box 0. Keep 1.',
            values: [upTo(4)],
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { from: 3, to: 4, tone: 'blue', label: '+1' },
              { from: 0, to: 4, tone: 'orange', label: '+4' },
            ],
            board: [
              { label: 'last 1', value: '3 + 1 = 4', tone: 'blue' },
              { label: 'last 4', value: '0 + 1 = 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Order 5: 4 + 1. Both ways give 2 boxes.',
            values: [upTo(5)],
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            marks: [{ from: 5, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 4, to: 5, tone: 'blue', label: '+1' },
              { from: 1, to: 5, tone: 'orange', label: '+4' },
            ],
            board: [
              { label: 'last 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'last 4', value: '1 + 1 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Order 6: 4 + 1 + 1. Both ways give 3 boxes.',
            values: [upTo(6)],
            pointers: [{ at: 6, label: 'i', tone: 'teal' }],
            marks: [{ from: 6, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 5, to: 6, tone: 'blue', label: '+1' },
              { from: 2, to: 6, tone: 'orange', label: '+4' },
            ],
            board: [
              { label: 'last 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'last 4', value: '2 + 1 = 3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'fill-big',
      label: 'Orders 7 to 12',
      title: 'Keep going up to 12',
      tone: 'green',
      body: [
        'From 9 pieces on, the [[purple|9-box]] joins in too. Watch order 12: the 4-box route beats both the 1-box and the 9-box routes.',
      ],
      note: 'Order 12 hops back to order 8 (two 4-boxes) and adds one more 4-box.',
      scene: {
        ...chart,
        headline: 'Box i = fewest boxes for i pieces',
        frames: [
          {
            hint: 'Order 7: order 6 + a 1-box → 4, or order 3 + a 4-box → 4. Keep 4.',
            values: [upTo(7)],
            pointers: [{ at: 7, label: 'i', tone: 'teal' }],
            marks: [{ from: 7, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 6, to: 7, tone: 'blue', label: '+1' },
              { from: 3, to: 7, tone: 'orange', label: '+4' },
            ],
            board: [
              { label: 'last 1', value: '3 + 1 = 4', tone: 'blue' },
              { label: 'last 4', value: '3 + 1 = 4', tone: 'orange' },
            ],
          },
          {
            hint: 'Order 8: a 4-box on top of order 4 (one 4-box) → 2 boxes.',
            values: [upTo(8)],
            pointers: [{ at: 8, label: 'i', tone: 'teal' }],
            marks: [{ from: 8, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 7, to: 8, tone: 'blue', label: '+1' },
              { from: 4, to: 8, tone: 'orange', label: '+4' },
            ],
            board: [
              { label: 'last 1', value: '4 + 1 = 5', tone: 'blue' },
              { label: 'last 4', value: '1 + 1 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Order 9: one 9-box on top of box 0, nothing left over → 1 box.',
            values: [upTo(9)],
            pointers: [{ at: 9, label: 'i', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 9, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { from: 8, to: 9, tone: 'blue', label: '+1' },
              { from: 5, to: 9, tone: 'orange', label: '+4' },
              { from: 0, to: 9, tone: 'purple', label: '+9' },
            ],
            board: [
              { label: 'last 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'last 4', value: '2 + 1 = 3', tone: 'orange' },
              { label: 'last 9', value: '0 + 1 = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Order 10: 9 + 1 → 2 boxes.',
            values: [upTo(10)],
            pointers: [{ at: 10, label: 'i', tone: 'teal' }],
            marks: [{ from: 10, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 9, to: 10, tone: 'blue', label: '+1' },
              { from: 6, to: 10, tone: 'orange', label: '+4' },
              { from: 1, to: 10, tone: 'purple', label: '+9' },
            ],
            board: [
              { label: 'last 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'last 4', value: '3 + 1 = 4', tone: 'orange' },
              { label: 'last 9', value: '1 + 1 = 2', tone: 'purple' },
            ],
          },
          {
            hint: 'Order 11: 9 + 1 + 1 → 3 boxes.',
            values: [upTo(11)],
            pointers: [{ at: 11, label: 'i', tone: 'teal' }],
            marks: [{ from: 11, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 10, to: 11, tone: 'blue', label: '+1' },
              { from: 7, to: 11, tone: 'orange', label: '+4' },
              { from: 2, to: 11, tone: 'purple', label: '+9' },
            ],
            board: [
              { label: 'last 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'last 4', value: '4 + 1 = 5', tone: 'orange' },
              { label: 'last 9', value: '2 + 1 = 3', tone: 'purple' },
            ],
          },
          {
            hint: 'Order 12: last 1 → 4, last 4 → 2 + 1 = 3, last 9 → 4. Keep 3!',
            values: [final],
            pointers: [{ at: 12, label: 'i', tone: 'teal' }],
            marks: [
              { from: 12, tone: 'pink', style: 'fill' },
              { from: 12, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 11, to: 12, tone: 'blue', label: '+1' },
              { from: 8, to: 12, tone: 'orange', label: '+4' },
              { from: 3, to: 12, tone: 'purple', label: '+9' },
            ],
            board: [
              { label: 'last 1', value: '3 + 1 = 4', tone: 'blue' },
              { label: 'last 4', value: '2 + 1 = 3', tone: 'orange' },
              { label: 'last 9', value: '3 + 1 = 4', tone: 'purple' },
            ],
            say: { text: '12 pieces fit in just 3 square boxes', tone: 'pink' },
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
        'Order 12 says [[pink|3]]. Follow it back: 12 came from 8 with a 4-box, 8 came from 4 with a 4-box, and 4 came from 0 with a 4-box.',
        'So the answer is **4 + 4 + 4**. The 9-box, the obvious favourite, isn’t used at all.',
      ],
      note: 'Answer: 3 squares (4 + 4 + 4).',
      scene: {
        ...chart,
        headline: 'Follow the 4-box hops back',
        frames: [
          {
            hint: '0 → 4 → 8 → 12, adding a 4-box each time.',
            values: [final],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill' },
              { from: 8, tone: 'orange', style: 'fill' },
              { from: 12, tone: 'pink', style: 'fill' },
              { from: 12, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 4, tone: 'orange', label: '+4' },
              { from: 4, to: 8, tone: 'orange', label: '+4' },
              { from: 8, to: 12, tone: 'orange', label: '+4' },
            ],
            board: [
              { label: 'answer', value: '3', tone: 'pink' },
              { label: 'boxes', value: '4 + 4 + 4', tone: 'orange' },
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
        'The chart is dp, with dp[0] = 0 for “nothing left over”. j × j runs through the square box sizes: 1, 4, 9…',
      ],
      note: 'Order i tries about √i box sizes, so 12 tries at most 3.',
      scene: {
        kind: 'code',
        code: 'func leastSquareNumbersSumToK(n int) int {\n\tdp := make([]int, n+1)\n\tfor i := 1; i <= n; i++ {\n\t\tdp[i] = i\n\t\tfor j := 1; j*j <= i; j++ {\n\t\t\tif dp[i-j*j]+1 < dp[i] {\n\t\t\t\tdp[i] = dp[i-j*j] + 1\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[n]\n}\n',
        notes: [
          {
            match: 'dp := make',
            note: 'the chart; dp[0] = 0: nothing left over',
            tone: 'green',
            role: 'setup',
            why: 'Box 0 is the empty order: when a last box uses up every piece, the hop lands here and adds 0.',
          },
          {
            match: 'for i := 1',
            note: 'every order from 1 up to n',
            tone: 'teal',
            role: 'loop',
            why: 'fewest(12) needs fewest(11), fewest(8) and fewest(3), so smaller orders are filled first.',
          },
          {
            match: 'dp[i] = i',
            note: 'worst case: all 1-boxes',
            tone: 'blue',
            role: 'store',
            why: 'i pieces always fit in i tiny 1-boxes, so that is a safe answer to beat.',
          },
          {
            match: 'j*j <= i',
            note: 'every square box that fits: 1, 4, 9…',
            tone: 'purple',
            role: 'loop',
            why: 'Only square boxes no bigger than the order can be the last box.',
          },
          {
            match: 'if dp[i-j*j]+1 < dp[i]',
            note: 'is this box as the last one better?',
            tone: 'orange',
            role: 'compare',
            why: 'Using a j × j box last means the best packing of what’s left, plus this one box.',
          },
          {
            match: 'dp[i] = dp[i-j*j] + 1',
            note: 'keep the fewer boxes',
            tone: 'orange',
            role: 'store',
            why: 'Order 12 becomes box 8 + one 4-box = [[pink|3]], beating the 9-box route of 4.',
          },
          {
            match: 'return dp[n]',
            note: 'the last order is the answer',
            tone: 'pink',
            role: 'result',
            why: 'For 12 pieces the box says [[pink|3]]: 4 + 4 + 4.',
          },
        ],
        cost: {
          time: 'n orders × about √n box sizes → O(n √n)',
          space: 'one box per order → O(n)',
        },
      },
    },
  ],
};

export default spec;
