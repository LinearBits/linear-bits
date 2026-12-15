import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: finalSum = 28 → [2, 4, 6, 16].
 * Instrumented trace of the triangular-count variant:
 *   28 is even and not 0. √(1 + 4·28) = √113 ≈ 10.63 → count = ⌊(10.63 − 1) / 2⌋ = ⌊4.815⌋ = 4.
 *   up check: (4 + 1)(4 + 2) = 30 ≤ 28? no.  down check: 4 · 5 = 20 > 28? no.  count = 4.
 *   index 1, 2, 3 → append 2, 4, 6.  last = 28 − (4 − 1)·4 = 28 − 12 = 16.
 *   result [2, 4, 6, 16]. Odd case run too: finalSum = 7 → [].
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-maximum-split-of-positive-even-integers',
  solution: {
    approachId: 'triangular-count-construction',
    label: 'Triangular-count construction',
    file: 'variants/triangular-count-construction.go',
  },
  title: 'Even Split by counting the bags first',
  kicker: 'Work out how many bags fit with one square root, then write them all down',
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
        footer: 'This time: count the bags first, then fill them.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pack and check, or count first?',
      tone: 'pink',
      body: [
        'The main way packs bags of 2, 4, 6 … one at a time, asking before each one: does the next bag still fit?',
        'This way first works out [[purple|how many bags]] fit, with one square root. Then it writes the bags straight down. Both write the same list, so both take about √28 steps.',
      ],
      note: 'Same bags, same answer. The count-first way swaps the “does it fit?” checks for a bit of maths.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pack 28 marbles',
        cards: [
          {
            title: 'Pack and check',
            lines: ['take 2, 4, 6 … one by one', 'stop when one won’t fit', 'the main way'],
            value: 'O(√S)',
            tone: 'blue',
            icon: 'gift',
          },
          {
            title: 'Count first',
            lines: ['k bags need k × (k + 1)', 'a square root finds k', 'then write k bags'],
            value: 'O(k)',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'Here we follow count first. k is the number of bags.',
      },
    },
    {
      id: 'odd',
      label: 'Odd or empty',
      title: 'Some piles have no packing at all',
      tone: 'red',
      body: [
        'Even numbers always add up to an even number, so an **odd** pile like 7 can never be packed. A pile of **0** fills no bags either.',
        'The code checks both first and hands back an empty list. 28 is even, so we go on.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Check the pile before counting',
        cards: [
          {
            title: '7 or 0',
            lines: ['7 is odd: out of reach', '0 fills no bags', 'answer: empty list'],
            value: '[ ] ✗',
            tone: 'red',
          },
          {
            title: '28 marbles',
            lines: ['28 is even', 'and more than 0', 'count the bags'],
            value: 'go ✓',
            tone: 'green',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'The bag staircase',
      title: 'k small bags cost k × (k + 1)',
      tone: 'orange',
      body: [
        'The most bags come from the [[green|smallest]] sizes: 2, 4, 6, 8 … So how many marbles do the k smallest bags need?',
        'Pair them from the outside in. 2 + 8 = 10 and 4 + 6 = 10: two pairs of 10 make **20**, which is **4 × 5**.',
      ],
      note: 'It works for every k: 2 + 4 + … + 2k = k × (k + 1). One bag needs 2, two need 6, three need 12.',
      scene: {
        kind: 'array',
        headline: 'The four smallest even bags',
        display: 'bars',
        rows: [{ label: 'bags', values: [2, 4, 6, 8] }],
        frames: [
          {
            hint: 'The four smallest bags: 2, 4, 6 and 8 marbles.',
            board: [{ label: 'bags', value: '4' }],
          },
          {
            hint: 'Outside pair: 2 + 8 = 10. Inside pair: 4 + 6 = 10.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: '2 + 8', value: '10', tone: 'orange' },
              { label: '4 + 6', value: '10', tone: 'blue' },
            ],
          },
          {
            hint: 'Two pairs of 10 = 20 marbles = 4 × 5. Four bags cost 4 × (4 + 1).',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'bags', value: '4' },
              { label: 'marbles', value: '4 × 5 = 20', tone: 'green' },
            ],
            say: { text: 'k bags cost k × (k + 1) marbles', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'count',
      label: 'How many bags?',
      title: 'Find the biggest k that fits in 28',
      tone: 'purple',
      body: [
        'We want the biggest k with k × (k + 1) ≤ 28. A square root jumps right to it: [[purple|(√(1 + 4 × 28) − 1) ÷ 2]], rounded down.',
        'Then two quick checks make sure the rounding did not go wrong: could one **more** bag fit? Does this many really fit?',
      ],
      note: 'The square root solves k × (k + 1) = 28. It lands between 4 and 5, so we round down.',
      scene: {
        kind: 'array',
        headline: 'k bags need k × (k + 1) marbles',
        rows: [
          { label: 'k bags', values: [1, 2, 3, 4, 5, 6] },
          { label: 'need', values: [2, 6, 12, 20, 30, 42] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'One bag needs 2 marbles, two need 6, three need 12 … We have 28.',
            board: [{ label: 'have', value: '28', tone: 'blue' }],
          },
          {
            hint: '(√113 − 1) ÷ 2 ≈ (10.63 − 1) ÷ 2 ≈ 4.8. Round down: count = 4.',
            pointers: [{ row: 1, at: 3, label: 'count', tone: 'purple' }],
            marks: [{ row: 0, from: 3, tone: 'purple', style: 'ring' }],
            board: [
              { label: '√(1 + 4·28)', value: '√113 ≈ 10.63', tone: 'purple' },
              { label: 'count', value: '4.8 → 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Check up: one more bag would need 5 × 6 = 30. That is more than 28: no.',
            pointers: [{ row: 1, at: 3, label: 'count', tone: 'purple' }],
            marks: [
              { row: 0, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: '5 bags', value: '30 > 28', tone: 'red' },
              { label: 'count', value: '4', tone: 'purple' },
            ],
          },
          {
            hint: 'Check down: 4 bags need 4 × 5 = 20. That fits in 28, so count stays 4.',
            pointers: [{ row: 1, at: 3, label: 'count', tone: 'purple' }],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: '4 bags', value: '20 ≤ 28', tone: 'green' },
              { label: 'count', value: '4', tone: 'green' },
            ],
            say: { text: 'the checks change nothing here: 4 bags', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'write',
      label: 'Write the bags',
      title: 'Write 2, 4, 6, then the leftover bag',
      tone: 'blue',
      body: [
        'Now no checking is needed. [[blue|index]] runs 1, 2, 3 and writes a bag of 2 × index each time: the first **count − 1** bags.',
        'The last bag gets everything else: 28 minus the 3 × 4 = 12 marbles already packed.',
      ],
      note: 'The first three bags hold (count − 1) × count marbles: the same staircase rule with k = 3.',
      scene: {
        kind: 'array',
        headline: 'Bag sizes as bars',
        display: 'bars',
        rows: [{ label: 'bags', values: [0, 0, 0, 0] }],
        frames: [
          {
            hint: 'count = 4, so four bags. None written yet.',
            board: [{ label: 'count', value: '4', tone: 'purple' }],
          },
          {
            hint: 'index 1: a bag of 2 × 1 = 2.',
            values: [[2, 0, 0, 0]],
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'index', value: '1 → bag 2', tone: 'blue' }],
          },
          {
            hint: 'index 2: a bag of 2 × 2 = 4.',
            values: [[2, 4, 0, 0]],
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [{ label: 'index', value: '2 → bag 4', tone: 'blue' }],
          },
          {
            hint: 'index 3: a bag of 2 × 3 = 6. index 4 is not below count, so the loop stops.',
            values: [[2, 4, 6, 0]],
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'index', value: '3 → bag 6', tone: 'blue' },
              { label: 'packed', value: '2 + 4 + 6 = 12' },
            ],
          },
          {
            hint: 'Last bag: 28 − (3 × 4) = 28 − 12 = 16. All 28 marbles are packed.',
            values: [[2, 4, 6, 16]],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'last', value: '28 − 12 = 16', tone: 'orange' },
              { label: 'total', value: '28', tone: 'green' },
            ],
            say: { text: 'the leftover makes one big last bag', tone: 'orange' },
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
        'The last bag can never clash. Four bags fit (20 ≤ 28), so it holds at least 20 − 12 = [[green|8]] marbles: always more than the 6 before it. Here it holds 16.',
      ],
      note: 'Answer: [2, 4, 6, 16], the same bags the main way packs.',
      scene: {
        kind: 'array',
        headline: 'The bags, packed',
        rows: [{ label: 'bags', values: [2, 4, 6, 16] }],
        frames: [
          {
            hint: 'Four bags, all even, all different, 28 marbles in total.',
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'total', value: '28' },
              { label: 'bags', value: '4', tone: 'green' },
              { label: 'last bag', value: '16 ≥ 8', tone: 'orange' },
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
        'First the odd-or-empty check. count is the square-root guess, and the two small loops fix it if rounding went wrong. The last loop writes the bags, and the final line adds the leftover bag.',
      ],
      note: '(count − 1) × count is how many marbles the first count − 1 bags hold.',
      scene: {
        kind: 'code',
        code: 'import "math"\n\nfunc maximumEvenSplit(finalSum int64) []int64 {\n\tif finalSum%2 != 0 || finalSum == 0 {\n\t\treturn []int64{}\n\t}\n\tcount := int64((math.Sqrt(float64(1+4*finalSum)) - 1) / 2)\n\tfor (count+1)*(count+2) <= finalSum {\n\t\tcount++\n\t}\n\tfor count*(count+1) > finalSum {\n\t\tcount--\n\t}\n\tresult := make([]int64, 0, count)\n\tfor index := int64(1); index < count; index++ {\n\t\tresult = append(result, 2*index)\n\t}\n\tresult = append(result, finalSum-(count-1)*count)\n\treturn result\n}\n',
        notes: [
          {
            match: 'if finalSum%2 != 0 || finalSum == 0',
            note: 'odd or empty pile: no packing',
            tone: 'red',
            role: 'guard',
            why: 'Even bags always add to an even number, so 7 can never be packed, and 0 needs no bags.',
          },
          {
            match: 'return []int64{}',
            note: 'the empty list',
            tone: 'red',
            role: 'result',
            why: 'The problem’s answer when no packing exists.',
          },
          {
            match: 'count := int64((math.Sqrt(float64(1+4*finalSum)) - 1) / 2)',
            note: 'square-root guess for k',
            tone: 'purple',
            role: 'setup',
            why: 'k bags 2, 4, …, 2k hold k × (k + 1); solving k² + k = 28 gives about 4.8, rounded down to 4.',
          },
          {
            match: 'for (count+1)*(count+2) <= finalSum',
            note: 'one more bag fits? count up',
            tone: 'purple',
            role: 'loop',
            why: 'A float square root can land a hair low; 5 × 6 = 30 > 28, so 4 stays.',
          },
          {
            match: 'count++',
            note: 'fix a low guess',
            tone: 'purple',
            role: 'update',
            why: 'Only runs if rounding made the guess one too small.',
          },
          {
            match: 'for count*(count+1) > finalSum',
            note: 'too many bags? count down',
            tone: 'purple',
            role: 'loop',
            why: 'And it can land a hair high; 4 × 5 = 20 ≤ 28, so 4 is right.',
          },
          {
            match: 'count--',
            note: 'fix a high guess',
            tone: 'purple',
            role: 'update',
            why: 'Only runs if rounding made the guess one too big.',
          },
          {
            match: 'result := make([]int64, 0, count)',
            note: 'room for exactly count bags',
            tone: 'blue',
            role: 'setup',
            why: 'The count is known before packing, so the list never needs to grow.',
          },
          {
            match: 'for index := int64(1); index < count; index++',
            note: 'all bags but the last',
            tone: 'blue',
            role: 'loop',
            why: 'No “does it fit?” checks: the count already says 3 small bags plus one leftover bag.',
          },
          {
            match: 'result = append(result, 2*index)',
            note: 'bags 2, 4, 6 …',
            tone: 'blue',
            role: 'push',
            why: 'The smallest even sizes leave the most marbles for more bags.',
          },
          {
            match: 'result = append(result, finalSum-(count-1)*count)',
            note: 'the leftover makes the last bag',
            tone: 'orange',
            role: 'push',
            why: 'The first 3 bags hold 3 × 4 = 12, so the last bag gets 28 − 12 = 16, bigger than 6 and still even.',
          },
          {
            match: 'return result',
            note: '[2, 4, 6, 16]',
            tone: 'pink',
            role: 'result',
            why: 'Four bags, the most possible for 28.',
          },
        ],
        cost: {
          time: 'one root, then write k bags → O(k), k ≈ √finalSum',
          space: 'the list of k bags → O(k)',
        },
      },
    },
  ],
};

export default spec;
