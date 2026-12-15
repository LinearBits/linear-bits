import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: finalSum = 28 → [2, 4, 6, 16].
 * Trace from the catalog solution:
 *   28 is even. take 2 (sum 2), 4 (sum 6), 6 (sum 12), 8 (sum 20); next cur = 10.
 *   20 + 10 = 30 > 28 → stop. leftover 28 − 20 = 8 → last becomes 8 + 8 = 16.
 *   result [2, 4, 6, 16]. Odd case run too: finalSum = 7 → [].
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-maximum-split-of-positive-even-integers',
  title: 'How Maximum Even Split works',
  kicker: '28 marbles, a pile of bags, and a rule: every bag even, no two the same',
  steps: [
    {
      id: 'story',
      label: 'The marble bags',
      title: 'Fill as many bags as you can',
      tone: 'teal',
      body: [
        'You have **28** marbles to pack into bags. Every bag must hold an [[blue|even]] number of marbles, and no two bags may hold the same number.',
        'Use every marble. How do you pack them into the **most** bags?',
      ],
      note: 'Any order of bags is fine. If it cannot be done at all, the answer is an empty list.',
      scene: {
        kind: 'story',
        headline: 'Most bags, all even, all different',
        props: [
          { icon: 'gem', label: '28 marbles', sub: 'use them all', tone: 'blue', badge: '28' },
          { icon: 'gift', label: 'Bags', sub: 'even, no repeats', tone: 'orange' },
          { icon: 'trophy', label: 'Most bags', sub: 'how many?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pack', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Bags like 2, 4, 6 are fine. Bags like 4, 4 or 3 are not.',
      },
    },
    {
      id: 'odd',
      label: 'Odd totals fail',
      title: 'An odd pile can never work',
      tone: 'red',
      body: [
        'Even numbers always add up to an even number. So if the pile is **odd**, like 7, no packing works: the answer is an empty list.',
        '28 is even, so we can go on.',
      ],
      note: 'The code checks finalSum % 2 first and gives up right away on an odd pile.',
      scene: {
        kind: 'cards',
        headline: 'Check the pile first',
        cards: [
          {
            title: '7 marbles',
            lines: ['even + even = even', 'so 7 is out of reach', 'answer: empty list'],
            value: '[ ] ✗',
            tone: 'red',
          },
          {
            title: '28 marbles',
            lines: ['28 is even', 'a packing exists', 'keep going'],
            value: 'go ✓',
            tone: 'green',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'small-first',
      label: 'Small bags first',
      title: 'Small bags leave room for more bags',
      tone: 'pink',
      body: [
        'Big bags eat marbles fast: 12 + 16 uses all 28 in just two bags.',
        'To get the most bags, start with the [[green|smallest]] even numbers: 2, then 4, then 6 … Each bag takes as little as it is allowed.',
      ],
      note: 'This is a greedy idea: always grab the cheapest bag that is still free.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack 28',
        cards: [
          {
            title: 'Big bags',
            lines: ['12 + 16 = 28', 'all marbles gone', 'after two bags'],
            value: '2 bags',
            tone: 'orange',
            icon: 'gift',
          },
          {
            title: 'Smallest first',
            lines: ['2, 4, 6, 8 …', 'each bag is cheap', 'room for more'],
            value: '4 bags',
            tone: 'green',
            icon: 'gift',
            wins: true,
          },
        ],
        footer: 'Next: run the small-first idea on 28.',
      },
    },
    {
      id: 'walk',
      label: 'Pack the bags',
      title: 'Take 2, 4, 6 … while they fit',
      tone: 'blue',
      body: [
        '[[purple|cur]] is the next even bag size, starting at 2. [[blue|sum]] counts the marbles packed so far.',
        'Pack a bag of cur if sum + cur still fits in 28. When it does not fit, the marbles left over go on top of the **last** bag.',
      ],
      note: 'The last bag is the biggest. Making it even bigger can never clash with another bag.',
      scene: {
        kind: 'array',
        headline: 'Bag sizes as bars',
        display: 'bars',
        rows: [{ label: 'bags', values: [0, 0, 0, 0] }],
        frames: [
          {
            hint: 'No bags yet. sum = 0, cur = 2.',
            board: [
              { label: 'sum', value: '0', tone: 'blue' },
              { label: 'cur', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: '0 + 2 = 2 fits in 28. Pack a bag of 2.',
            values: [[2, 0, 0, 0]],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'sum', value: '2', tone: 'blue' },
              { label: 'cur', value: '4', tone: 'purple' },
            ],
          },
          {
            hint: '2 + 4 = 6 fits. Pack a bag of 4.',
            values: [[2, 4, 0, 0]],
            marks: [{ from: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'sum', value: '6', tone: 'blue' },
              { label: 'cur', value: '6', tone: 'purple' },
            ],
          },
          {
            hint: '6 + 6 = 12 fits. Pack a bag of 6.',
            values: [[2, 4, 6, 0]],
            marks: [{ from: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'sum', value: '12', tone: 'blue' },
              { label: 'cur', value: '8', tone: 'purple' },
            ],
          },
          {
            hint: '12 + 8 = 20 fits. Pack a bag of 8.',
            values: [[2, 4, 6, 8]],
            marks: [{ from: 3, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'sum', value: '20', tone: 'blue' },
              { label: 'cur', value: '10', tone: 'purple' },
            ],
          },
          {
            hint: '20 + 10 = 30 is more than 28: no bag of 10. 28 − 20 = 8 marbles are left over.',
            marks: [{ from: 3, tone: 'orange', style: 'water', level: 16 }],
            board: [
              { label: 'sum', value: '20', tone: 'blue' },
              { label: 'cur', value: '10', tone: 'purple' },
              { label: 'leftover', value: '8', tone: 'orange' },
            ],
            say: { text: 'stop: the 8 leftover goes on the last bag', tone: 'orange' },
          },
          {
            hint: 'The last bag grows from 8 to 8 + 8 = 16. All 28 marbles packed.',
            values: [[2, 4, 6, 16]],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'sum', value: '28', tone: 'green' },
              { label: 'bags', value: '4', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'why-four',
      label: 'Why not five?',
      title: 'Five bags would need 30 marbles',
      tone: 'orange',
      body: [
        'Could some clever packing use five bags? The five **smallest** different even numbers are 2, 4, 6, 8, 10.',
        'They already add up to [[red|30]], more than 28. Any other five even sizes are bigger still. So four bags is the most possible.',
      ],
      scene: {
        kind: 'array',
        headline: 'The cheapest five bags',
        display: 'bars',
        rows: [{ label: 'bags', values: [2, 4, 6, 8, 10] }],
        frames: [
          {
            hint: '2 + 4 + 6 + 8 + 10 = 30. That is 2 more marbles than we have.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'five bags', value: '30 marbles', tone: 'red' },
              { label: 'we have', value: '28' },
            ],
            say: { text: 'five bags never fit, so four is best', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four bags: 2, 4, 6 and 16',
      tone: 'pink',
      body: [
        'The packing is **2, 4, 6, 16**: all even, all different, and 2 + 4 + 6 + 16 = 28.',
        'Other four-bag packings exist, like 2, 4, 8, 14. Any one of them is a right answer.',
      ],
      note: 'Answer: [2, 4, 6, 16].',
      scene: {
        kind: 'array',
        headline: 'The bags, packed',
        rows: [{ label: 'bags', values: [2, 4, 6, 16] }],
        frames: [
          {
            hint: 'Four bags, all even, all different, 28 marbles in total.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'total', value: '28' },
              { label: 'bags', value: '4', tone: 'green' },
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
        'First the odd-pile check. Then the loop packs bags of 2, 4, 6 … while they fit, and the last line piles the leftover onto the biggest bag.',
      ],
      scene: {
        kind: 'code',
        code: 'func maximumEvenSplit(finalSum int64) []int64 {\n\tif finalSum%2 != 0 {\n\t\treturn []int64{}\n\t}\n\tvar res []int64\n\tcur, sum := int64(2), int64(0)\n\tfor sum+cur <= finalSum {\n\t\tres = append(res, cur)\n\t\tsum += cur\n\t\tcur += 2\n\t}\n\tres[len(res)-1] += finalSum - sum\n\treturn res\n}\n',
        notes: [
          {
            match: 'if finalSum%2 != 0',
            note: 'odd pile: no packing works',
            tone: 'red',
            role: 'guard',
            why: 'Even numbers always add up to an even number, so an odd pile like 7 can never be packed.',
          },
          {
            match: 'return []int64{}',
            note: 'no bags at all',
            tone: 'red',
            role: 'result',
            why: 'An empty list says "impossible" without any packing.',
          },
          {
            match: 'var res []int64',
            note: 'the bags packed so far',
            tone: 'blue',
            role: 'setup',
            why: 'Bag sizes are added in order, smallest first.',
          },
          {
            match: 'cur, sum := int64(2), int64(0)',
            note: 'cur = next bag size, sum = packed',
            tone: 'purple',
            role: 'setup',
            why: 'The smallest even bag is 2, and nothing is packed yet; int64 because the pile can be huge.',
          },
          {
            match: 'for sum+cur <= finalSum',
            note: 'does the next bag still fit?',
            tone: 'blue',
            role: 'loop',
            why: 'Smallest bags first leaves the most room for more bags; 2 + 4 + 6 + 8 + 10 = 30 would not fit in 28.',
          },
          {
            match: 'res = append(res, cur)',
            note: 'pack a bag of cur',
            tone: 'blue',
            role: 'push',
            why: 'Each new bag is the smallest even size not used yet: 2, 4, 6, 8.',
          },
          {
            match: 'sum += cur',
            note: 'count those marbles as packed',
            tone: 'blue',
            role: 'update',
            why: 'sum tracks how many marbles are used: 2 → 6 → 12 → 20.',
          },
          {
            match: 'cur += 2',
            note: 'next even size',
            tone: 'purple',
            role: 'update',
            why: 'Bags must all differ, so the next bag is the next even number.',
          },
          {
            match: 'res[len(res)-1] += finalSum - sum',
            note: 'leftover goes on the last bag',
            tone: 'orange',
            role: 'store',
            why: 'The 8 spare marbles join the biggest bag: 8 → 16. It stays even and bigger than all the others.',
          },
          {
            match: 'return res',
            note: '2, 4, 6, 16',
            tone: 'green',
            role: 'result',
            why: 'Four different even bags that use all 28 marbles.',
          },
        ],
        cost: {
          time: 'k bags with k² ≈ finalSum → O(√finalSum)',
          space: 'the list of bags → O(√finalSum)',
        },
      },
    },
  ],
};

export default spec;
