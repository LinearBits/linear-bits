import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [2, 3, 4, 5] → [60, 40, 30, 24].
 *   pass 1: product 2 → 6 → 24 → 120, zeroCount 0
 *   pass 2: 120 ÷ 2 = 60, 120 ÷ 3 = 40, 120 ÷ 4 = 30, 120 ÷ 5 = 24
 * Division breaks on a zero, which is the method's whole fuss, so two tiny extra rolls show the
 * zero rules:
 *   [2, 0, 4, 5]: product 2 × 4 × 5 = 40, zeroCount 1 → [0, 40, 0, 0]
 *   [0, 3, 0, 5]: product 3 × 5 = 15, zeroCount 2 → returns [0, 0, 0, 0] straight away
 */

const rolls = [2, 3, 4, 5];
const oneZero = [2, 0, 4, 5];
const twoZeros = [0, 3, 0, 5];
const blank = '';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-self-exclude-product',
  solution: {
    approachId: 'division-with-zero-count',
    label: 'Division with zero count (not allowed here)',
    file: 'variants/division.go',
  },
  title: 'Self exclude product by dividing',
  kicker: 'Fix the ÷ key for a moment: multiply everyone, then divide yourself out',
  steps: [
    {
      id: 'story',
      label: 'The dice',
      title: 'Everyone except me',
      tone: 'teal',
      body: [
        'Four friends roll dice: [[teal|2, 3, 4, 5]]. For each friend, multiply everyone **else’s** roll. Friend 0 gets 3 × 4 × 5 = 60.',
        'The catch: the calculator’s [[red|÷ key is broken]]. You can’t multiply everything and then divide each friend back out.',
      ],
      note: 'Plain dividing also trips on a 0, so this way has to count the zeros.',
      scene: {
        kind: 'story',
        headline: 'Multiply everyone except yourself',
        props: [
          {
            icon: 'person',
            label: 'Four friends',
            sub: 'rolled 2 3 4 5',
            tone: 'teal',
            badge: '4',
          },
          { icon: 'phone', label: 'Calculator', sub: '÷ key is broken', tone: 'red' },
          { icon: 'gift', label: 'For each friend', sub: 'the others, ×', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'no ÷', tone: 'faint', dashed: true },
        ],
        footer: 'This time: what if ÷ worked? The way the rules forbid.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Left × right, or total ÷ me?',
      tone: 'pink',
      body: [
        'The main way multiplies the friends on my [[blue|left]] by the friends on my [[orange|right]], and never divides.',
        'This way is the one most people think of first: multiply **everyone**, then divide out my own roll. It is just as quick — but it needs ÷, which [[red|this problem does not allow]], and it has to tiptoe around zeros.',
      ],
      note: 'We follow it to understand it, not because it is allowed. In a real interview, say so out loud.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to skip yourself',
        cards: [
          {
            title: 'Left × right',
            lines: ['my left part × my right', 'two walks, no ÷ at all', 'allowed here'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Total ÷ me',
            lines: ['multiply all, count zeros', 'then divide myself out', 'NOT allowed here'],
            value: 'O(n), ÷',
            tone: 'orange',
            icon: 'phone',
            wins: true,
          },
        ],
        footer: 'Here we follow total ÷ me — zero traps and all.',
      },
    },
    {
      id: 'idea',
      label: 'Total ÷ me',
      title: 'Everyone else = total ÷ me',
      tone: 'orange',
      body: [
        'Multiply all four rolls: 2 × 3 × 4 × 5 = [[orange|120]]. That total has every friend in it — including me.',
        'Divide out my own roll and only the others are left. Friend 0: 120 ÷ 2 = 60, the same as 3 × 4 × 5.',
      ],
      note: 'This only works when my roll is not 0 — you can’t divide by zero.',
      scene: {
        kind: 'array',
        headline: 'Friend 0: the total, without the 2',
        rows: [{ label: 'rolls', values: rolls }],
        frames: [
          {
            hint: 'The total 120 holds every roll. Dividing by friend 0’s 2 leaves 3 × 4 × 5 = 60.',
            pointers: [{ at: 0, label: 'me', tone: 'pink' }],
            marks: [
              { from: 0, to: 3, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'total', value: '2×3×4×5 = 120', tone: 'orange' },
              { label: 'out[0]', value: '120 ÷ 2 = 60', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'multiply',
      label: 'Walk 1: multiply',
      title: 'First walk: multiply, count zeros',
      tone: 'orange',
      body: [
        'Walk the rolls once. Multiply every roll that is not 0 into [[orange|product]], and count the zeros in [[red|zeroCount]].',
        'Here nobody rolled a 0, so zeroCount stays 0 and product ends at 120.',
      ],
      note: 'A 0 is never multiplied in — it would wipe the product out.',
      scene: {
        kind: 'array',
        headline: 'product of every nonzero roll',
        rows: [{ label: 'rolls', values: rolls }],
        frames: [
          {
            hint: 'Start: product = 1 (nothing multiplied yet) and zeroCount = 0.',
            board: [
              { label: 'product', value: '1', tone: 'orange' },
              { label: 'zeroCount', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Roll 2 is not 0: product = 1 × 2 = 2.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'product', value: '1 × 2 = 2', tone: 'orange' },
              { label: 'zeroCount', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Roll 3: product = 2 × 3 = 6.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'product', value: '2 × 3 = 6', tone: 'orange' },
              { label: 'zeroCount', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Roll 4: product = 6 × 4 = 24.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'product', value: '6 × 4 = 24', tone: 'orange' },
              { label: 'zeroCount', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Roll 5: product = 24 × 5 = 120. No zeros anywhere.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'product', value: '24 × 5 = 120', tone: 'orange' },
              { label: 'zeroCount', value: '0', tone: 'red' },
            ],
            say: { text: 'no zeros → divide for everyone', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'divide',
      label: 'Walk 2: divide',
      title: 'Second walk: divide yourself out',
      tone: 'green',
      body: [
        'With no zeros, every friend gets [[orange|product ÷ their own roll]].',
        'The answer row starts as four 0s — that is how a new Go slice begins — and each box is filled in turn.',
      ],
      note: 'The division is always exact: my roll is one of the factors of the product.',
      scene: {
        kind: 'array',
        headline: 'out[i] = 120 ÷ roll i',
        rows: [
          { label: 'rolls', values: rolls },
          { label: 'out', values: [0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'zeroCount is 0, so no early stop. Every box starts at 0.',
            board: [
              { label: 'product', value: '120', tone: 'orange' },
              { label: 'zeroCount', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Friend 0: 120 ÷ 2 = 60.',
            values: [rolls, [60, 0, 0, 0]],
            pointers: [{ row: 1, at: 0, label: 'i', tone: 'green' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: '120 ÷ 2' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Friend 1: 120 ÷ 3 = 40.',
            values: [rolls, [60, 40, 0, 0]],
            pointers: [{ row: 1, at: 1, label: 'i', tone: 'green' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: '120 ÷ 3' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Friend 2: 120 ÷ 4 = 30.',
            values: [rolls, [60, 40, 30, 0]],
            pointers: [{ row: 1, at: 2, label: 'i', tone: 'green' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: '120 ÷ 4' }],
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Friend 3: 120 ÷ 5 = 24. Every box is filled.',
            values: [rolls, [60, 40, 30, 24]],
            pointers: [{ row: 1, at: 3, label: 'i', tone: 'green' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange', label: '120 ÷ 5' }],
            marks: [{ row: 1, from: 0, to: 3, tone: 'green', style: 'done' }],
            say: { text: '60 40 30 24', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'one-zero',
      label: 'One zero',
      title: 'What if one friend rolls a 0?',
      tone: 'red',
      body: [
        'Now take [[teal|2, 0, 4, 5]]. Everyone except friend 1 has that 0 among their others, so their answer is **0**.',
        'Friend 1 is the only one whose others have no 0: they get the product of the nonzero rolls, 2 × 4 × 5 = [[orange|40]]. No dividing needed at all.',
      ],
      note: 'This is why the first walk leaves zeros out of product: friend 1 needs it without the 0.',
      scene: {
        kind: 'array',
        headline: 'One 0: only that friend gets the product',
        rows: [
          { label: 'rolls', values: oneZero },
          { label: 'out', values: [blank, blank, blank, blank] },
        ],
        frames: [
          {
            hint: 'Walk 1 skips the 0 and counts it: product = 2 × 4 × 5 = 40, zeroCount = 1.',
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'product', value: '2 × 4 × 5 = 40', tone: 'orange' },
              { label: 'zeroCount', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'result starts as 0 0 0 0. Friend 0 rolled 2: their others hold the 0, so out[0] stays 0.',
            values: [oneZero, [0, 0, 0, 0]],
            pointers: [{ row: 1, at: 0, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'product', value: '40', tone: 'orange' },
              { label: 'zeroCount', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'Friend 1 rolled the 0: out[1] = product = 40.',
            values: [oneZero, [0, 40, 0, 0]],
            pointers: [{ row: 1, at: 1, label: 'i', tone: 'green' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: 'product' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'product', value: '40', tone: 'orange' },
              { label: 'zeroCount', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'Friend 2 rolled 4, not the 0: out[2] stays 0.',
            pointers: [{ row: 1, at: 2, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'product', value: '40', tone: 'orange' },
              { label: 'zeroCount', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'Friend 3 rolled 5, not the 0: out[3] stays 0. Answer: 0, 40, 0, 0.',
            pointers: [{ row: 1, at: 3, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'product', value: '40', tone: 'orange' },
              { label: 'zeroCount', value: '1', tone: 'red' },
            ],
            say: { text: '0 × anything = 0, so only the 0’s friend wins', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-zeros',
      label: 'Two zeros',
      title: 'Two zeros: everyone gets 0',
      tone: 'purple',
      body: [
        'Take [[teal|0, 3, 0, 5]]. Each friend’s others still include at least one 0 — even a friend who rolled a 0 sees the other 0.',
        'So every answer is 0, and the code returns the all-zero row **straight away**, without a second walk.',
      ],
      note: 'zeroCount > 1 → return early. Nobody is divided by anything.',
      scene: {
        kind: 'array',
        headline: 'Two 0s: every answer is 0',
        rows: [
          { label: 'rolls', values: twoZeros },
          { label: 'out', values: [blank, blank, blank, blank] },
        ],
        frames: [
          {
            hint: 'Walk 1: two zeros are counted and left out. product = 3 × 5 = 15, zeroCount = 2.',
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 0, from: 1, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'product', value: '3 × 5 = 15', tone: 'orange' },
              { label: 'zeroCount', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'zeroCount > 1: every friend sees a 0. result is made as 0 0 0 0 and returned at once.',
            values: [twoZeros, [0, 0, 0, 0]],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'purple', style: 'done' },
            ],
            board: [
              { label: 'zeroCount', value: '2 > 1', tone: 'red' },
              { label: 'return', value: '0 0 0 0', tone: 'purple' },
            ],
            say: { text: 'product 15 is never used', tone: 'purple' },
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
        'For 2, 3, 4, 5 the answer is [[pink|60, 40, 30, 24]] — the same as the main way. Check one: friend 1 skips the 3, and 2 × 4 × 5 = 40. ✓',
        'But it got there with the ÷ key, which this problem forbids. The main way gives the same row without it.',
      ],
      note: 'Answer: [60, 40, 30, 24].',
      scene: {
        kind: 'array',
        headline: 'Each box skips its own roll',
        rows: [
          { label: 'rolls', values: rolls },
          { label: 'out', values: [60, 40, 30, 24] },
        ],
        frames: [
          {
            hint: '120÷2 = 60, 120÷3 = 40, 120÷4 = 30, 120÷5 = 24.',
            marks: [
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '60 40 30 24', tone: 'pink' }],
            say: { text: 'right answer — but ÷ was used', tone: 'red' },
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
        'Walk 1 multiplies and counts zeros. Then three cases: two or more zeros, exactly one zero, or none.',
      ],
      note: 'With no zeros, Go’s / on whole numbers is exact here: value divides product.',
      scene: {
        kind: 'code',
        code: 'func selfExcludeProduct(nums []int) []int {\n\tzeroCount := 0\n\tproduct := 1\n\tfor _, value := range nums {\n\t\tif value == 0 {\n\t\t\tzeroCount++\n\t\t\tcontinue\n\t\t}\n\t\tproduct *= value\n\t}\n\tresult := make([]int, len(nums))\n\tif zeroCount > 1 {\n\t\treturn result\n\t}\n\tfor index, value := range nums {\n\t\tif zeroCount == 1 {\n\t\t\tif value == 0 {\n\t\t\t\tresult[index] = product\n\t\t\t}\n\t\t\tcontinue\n\t\t}\n\t\tresult[index] = product / value\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'zeroCount := 0',
            note: 'how many friends rolled 0',
            tone: 'red',
            role: 'setup',
            why: 'Dividing by 0 breaks, so this way has to know how many zeros there are before it divides.',
          },
          {
            match: 'product := 1',
            note: 'the nonzero rolls, multiplied',
            tone: 'orange',
            role: 'setup',
            why: '1 changes nothing when multiplied, so it is the right start for a running product.',
          },
          {
            match: 'for _, value := range nums',
            note: 'walk 1: every roll once',
            tone: 'orange',
            role: 'loop',
            why: 'One walk builds the total that every friend will later divide themselves out of.',
          },
          {
            match: 'if value == 0',
            note: 'rolled a 0?',
            tone: 'red',
            role: 'compare',
            why: 'A 0 would wipe the product out, so zeros are counted instead of multiplied in.',
          },
          {
            match: 'zeroCount++',
            note: 'a 0: count it, leave it out',
            tone: 'red',
            role: 'update',
            why: 'The count decides later who gets 0 and who gets the nonzero product.',
          },
          {
            match: 'continue',
            note: 'skip the multiply',
            tone: 'red',
            role: 'guard',
            why: 'Leaving the 0 out keeps product useful for the one friend whose others have no zero.',
          },
          {
            match: 'product *= value',
            note: 'multiply every nonzero roll',
            tone: 'orange',
            role: 'update',
            why: 'For 2, 3, 4, 5 the product climbs 2 → 6 → 24 → 120.',
          },
          {
            match: 'result := make([]int, len(nums))',
            note: 'every answer starts at 0',
            tone: 'blue',
            role: 'setup',
            why: 'A new Go slice is all zeros, so the friends who must get 0 need no extra writing.',
          },
          {
            match: 'if zeroCount > 1',
            note: 'two zeros: everyone sees a 0',
            tone: 'purple',
            role: 'guard',
            why: 'With two zeros every friend’s others include a 0, so every answer is 0.',
          },
          {
            match: 'return result',
            note: '…so return the zeros at once',
            tone: 'purple',
            role: 'result',
            why: 'The all-zero row is already the answer, so the second walk is skipped.',
          },
          {
            match: 'for index, value := range nums',
            note: 'walk 2: one answer per friend',
            tone: 'green',
            role: 'loop',
            why: 'Each friend’s answer is worked out from the total in one step, so this walk is O(n) too.',
          },
          {
            match: 'if zeroCount == 1',
            note: 'one zero: only its friend…',
            tone: 'red',
            role: 'branch',
            why: 'With one zero, everyone except the zero’s owner has that 0 among their others.',
          },
          {
            match: 'if value == 0',
            note: 'is this the friend who rolled 0?',
            tone: 'red',
            role: 'compare',
            why: 'Only the friend who rolled the 0 has no zero among their others.',
          },
          {
            match: 'result[index] = product',
            note: '…gets the nonzero product',
            tone: 'orange',
            role: 'store',
            why: 'For 2, 0, 4, 5 friend 1 gets 2 × 4 × 5 = 40 — no dividing needed.',
          },
          {
            match: 'continue',
            note: 'everyone else keeps 0',
            tone: 'red',
            role: 'guard',
            why: 'Skipping the division avoids product / 0 and leaves the other friends at 0.',
          },
          {
            match: 'result[index] = product / value',
            note: 'no zeros: total ÷ my own roll',
            tone: 'green',
            role: 'store',
            why: 'This is the ÷ the problem forbids: 120 ÷ 2 = 60 takes friend 0 back out of the total.',
          },
          {
            match: 'return result',
            note: 'one answer per friend',
            tone: 'pink',
            role: 'result',
            why: 'The row reads 60, 40, 30, 24 — the same as left × right, but reached with division.',
          },
        ],
        cost: {
          time: 'one walk to multiply, one to divide → O(n)',
          space: 'just the answer row → O(n) including output',
        },
      },
    },
  ],
};

export default spec;
