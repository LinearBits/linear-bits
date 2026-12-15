import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [3, 1, 4] → 5.
 * Trace from the catalog solution:
 *   x=3 sum 3 mn 3 · x=1 sum 4 mn 1 · x=4 sum 8 mn 1 → 8 − 3·1 = 5.
 * Slow simulation (raise every stack but the first tallest), run to check:
 *   [3,1,4] → [4,2,4] → [4,3,5] → [5,4,5] → [5,5,6] → [6,6,6]: 5 moves.
 * Growth rows from the formula: [1, 10] → 9, [1, 1000] → 999, [1, 10^6] → 999,999.
 */

const stacks = [3, 1, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-math-minimum-moves-to-equal-array-elements',
  title: 'How Minimum Moves to Equal works',
  kicker: 'Three coin stacks, a strange rule, and a trick that flips it upside down',
  steps: [
    {
      id: 'story',
      label: 'The coin stacks',
      title: 'Make every stack the same height',
      tone: 'teal',
      body: [
        'Three stacks of coins stand on a table: **3**, **1** and **4** coins tall.',
        'One move adds one coin to every stack **except one**. What is the smallest number of moves that makes all the stacks [[green|equal]]?',
      ],
      note: 'You choose which stack to skip, and you may skip a different one each move.',
      scene: {
        kind: 'story',
        headline: 'Fewest moves to level the stacks?',
        props: [
          { icon: 'coin', label: 'Stack 0', sub: '3 coins', tone: 'orange', badge: '3' },
          { icon: 'coin', label: 'Stack 1', sub: '1 coin', tone: 'blue', badge: '1' },
          { icon: 'coin', label: 'Stack 2', sub: '4 coins', tone: 'purple', badge: '4' },
          { icon: 'trophy', label: 'All equal', sub: 'fewest moves?', tone: 'pink' },
        ],
        footer: 'One move: +1 coin on every stack but one.',
      },
    },
    {
      id: 'simulate',
      label: 'Just play it',
      title: 'Play it out: always skip the tallest',
      tone: 'orange',
      body: [
        'First, a warm-up plan of our own (the real code never plays moves): each move, skip the **tallest** stack so the short ones catch up.',
        'It works! After 5 moves every stack holds 6 coins. But it plays every single move, one at a time.',
      ],
      note: 'Just an illustration to check the answer. When two stacks tie for tallest, this plan skips the first one.',
      scene: {
        kind: 'array',
        headline: 'Every stack but the tallest gets a coin',
        display: 'bars',
        rows: [{ values: stacks }],
        frames: [
          {
            hint: 'Start: 3, 1, 4. Stack 2 is the tallest.',
            marks: [{ from: 2, tone: 'red', style: 'ring' }],
            board: [{ label: 'moves', value: '0' }],
          },
          {
            hint: 'Move 1: skip stack 2. Now 4, 2, 4.',
            values: [[4, 2, 4]],
            marks: [{ from: 2, tone: 'faint', style: 'fill' }],
            board: [{ label: 'moves', value: '1' }],
          },
          {
            hint: 'Move 2: skip stack 0 (a tallest 4). Now 4, 3, 5.',
            values: [[4, 3, 5]],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            board: [{ label: 'moves', value: '2' }],
          },
          {
            hint: 'Move 3: skip stack 2. Now 5, 4, 5.',
            values: [[5, 4, 5]],
            marks: [{ from: 2, tone: 'faint', style: 'fill' }],
            board: [{ label: 'moves', value: '3' }],
          },
          {
            hint: 'Move 4: skip stack 0. Now 5, 5, 6.',
            values: [[5, 5, 6]],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            board: [{ label: 'moves', value: '4' }],
          },
          {
            hint: 'Move 5: skip stack 2. Now 6, 6, 6. All equal!',
            values: [[6, 6, 6]],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'moves', value: '5', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'slow',
      label: 'Too many moves',
      title: 'Big gaps mean endless playing',
      tone: 'red',
      body: [
        'Playing move by move is fine for small stacks. But if one stack has a million coins more, we would play almost a **million** moves.',
        'We need to count the moves without playing them.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Moves needed for two stacks',
        icon: 'coin',
        mood: 'dizzy',
        rows: [
          { left: '[1, 10]', right: '9 moves' },
          { left: '[1, 1000]', right: '999 moves' },
          { left: '[1, 1,000,000]', right: '999,999' },
        ],
        footer: 'One move at a time is far too slow.',
      },
    },
    {
      id: 'flip',
      label: 'Flip the rule',
      title: 'Raising the others = lowering one',
      tone: 'pink',
      body: [
        'Here is the trick. We only care whether the stacks are **equal**, not how tall they end up.',
        'Adding a coin to every stack except one keeps the same gaps as [[purple|taking one coin off]] that one stack. So a move is really: remove one coin from one stack.',
      ],
      note: 'Look at the gaps: 4, 2, 4 and 3, 1, 3 both have the middle stack 2 lower than the others.',
      scene: {
        kind: 'cards',
        headline: 'One move from 3, 1, 4, skipping stack 2',
        cards: [
          {
            title: 'Raise the others',
            lines: ['3, 1, 4 → 4, 2, 4', 'middle is 2 lower'],
            value: '4 2 4',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'Lower that one',
            lines: ['3, 1, 4 → 3, 1, 3', 'middle is 2 lower'],
            value: '3 1 3',
            tone: 'purple',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'Same gaps, so the same number of moves to level them.',
      },
    },
    {
      id: 'walk',
      label: 'Sum and smallest',
      title: 'Walk once: add up, find the shortest',
      tone: 'blue',
      body: [
        'If each move removes one coin, every stack must sink to the **shortest** stack. Stacks can only shrink, so the shortest one sets the level.',
        'One walk over the stacks finds the [[blue|sum]] of all coins and the [[green|shortest]] height, mn.',
      ],
      scene: {
        kind: 'array',
        headline: 'One pass: running sum and smallest',
        display: 'bars',
        rows: [{ values: stacks }],
        frames: [
          {
            hint: 'Start: mn = nums[0] = 3, sum = 0.',
            board: [
              { label: 'sum', value: '0', tone: 'blue' },
              { label: 'mn', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'x = 3: sum = 3. 3 is not smaller than mn = 3.',
            pointers: [{ at: 0, label: 'x', tone: 'blue' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'sum', value: '3', tone: 'blue' },
              { label: 'mn', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'x = 1: sum = 4. 1 is smaller than 3, so mn = 1.',
            pointers: [{ at: 1, label: 'x', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '4', tone: 'blue' },
              { label: 'mn', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'x = 4: sum = 8. 4 is not smaller than 1.',
            pointers: [{ at: 2, label: 'x', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '8', tone: 'blue' },
              { label: 'mn', value: '1', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Count the coins above the floor',
      tone: 'green',
      body: [
        'Draw a floor at height **mn = 1**. Every coin above the floor needs one move to remove.',
        'Coins above the floor = all coins − (3 stacks × 1) = 8 − 3 = **5**. That matches the 5 moves we played!',
      ],
      note: 'Answer: sum − n × min = 8 − 3 × 1 = 5.',
      scene: {
        kind: 'array',
        headline: 'Everything above the shortest stack',
        display: 'bars',
        rows: [{ values: stacks }],
        frames: [
          {
            hint: 'The shaded floor is 1 coin high on every stack: 3 coins stay.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill', level: 1 }],
            board: [
              { label: 'sum', value: '8' },
              { label: 'floor', value: '3 × 1 = 3', tone: 'green' },
            ],
          },
          {
            hint: 'Above the floor: 2 on stack 0, 0 on stack 1, 3 on stack 2. 2 + 0 + 3 = 5 moves.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill', level: 1 },
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '8' },
              { label: 'floor', value: '3 × 1 = 3', tone: 'green' },
              { label: 'moves', value: '8 − 3 = 5', tone: 'orange' },
            ],
            say: { text: 'no playing needed: just one subtraction', tone: 'green' },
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
        'One loop builds the sum and finds the shortest stack. The return line counts the coins above the floor.',
      ],
      scene: {
        kind: 'code',
        code: 'func minMoves(nums []int) int {\n\tmn, sum := nums[0], 0\n\tfor _, x := range nums {\n\t\tsum += x\n\t\tif x < mn {\n\t\t\tmn = x\n\t\t}\n\t}\n\treturn sum - len(nums)*mn\n}\n',
        notes: [
          {
            match: 'mn, sum := nums[0], 0',
            note: 'start: mn is the first stack',
            tone: 'green',
            role: 'setup',
            why: 'The shortest stack must be one of the stacks, so the first one is a safe starting guess.',
          },
          {
            match: 'for _, x := range nums',
            note: 'walk the stacks once',
            tone: 'blue',
            role: 'loop',
            why: 'One walk is enough to get both the total coins and the floor height, without playing any moves.',
          },
          {
            match: 'sum += x',
            note: 'count every coin',
            tone: 'blue',
            role: 'update',
            why: 'The total tells us how many coins there are to sink: 3 + 1 + 4 = 8.',
          },
          {
            match: 'if x < mn',
            note: 'a shorter stack sets a lower floor',
            tone: 'green',
            role: 'compare',
            why: 'Each move really removes one coin, so all stacks sink to the shortest one; that is the floor.',
          },
          {
            match: 'mn = x',
            note: 'new floor height',
            tone: 'green',
            role: 'update',
            why: 'The stack of 1 becomes the floor.',
          },
          {
            match: 'return sum - len(nums)*mn',
            note: 'coins above the floor = moves',
            tone: 'orange',
            role: 'result',
            why: 'Every coin above the floor costs one move: 8 − 3 × 1 = [[orange|5]].',
          },
        ],
        cost: {
          time: 'one pass over the stacks → O(n)',
          space: 'just sum and mn → O(1)',
        },
      },
    },
  ],
};

export default spec;
