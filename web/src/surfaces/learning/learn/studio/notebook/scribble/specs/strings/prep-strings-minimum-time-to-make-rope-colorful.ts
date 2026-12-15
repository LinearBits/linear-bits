import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: colors "abbbcaa", neededTime [1, 4, 2, 3, 5, 2, 6] → 7.
 * Trace from the catalog solution:
 *   start sum = 1, mx = 1, cost = 0.
 *   i=1 b new run: cost += 1 − 1 → 0; sum = 4, mx = 4.
 *   i=2 b same: sum = 6, mx = 4.   i=3 b same: sum = 9, mx = 4.
 *   i=4 c new run: cost += 9 − 4 → 5; sum = 5, mx = 5.
 *   i=5 a new run: cost += 5 − 5 → 5; sum = 2, mx = 2.
 *   i=6 a same: sum = 8, mx = 6.
 *   after the loop: cost += 8 − 6 → 7.
 *   Popped: index 2 (2 s), 3 (3 s), 5 (2 s); rope left reads a b c a.
 *   Naive "keep the first of each run" pays 2 + 3 + 6 = 11.
 */

const colors = ['a', 'b', 'b', 'b', 'c', 'a', 'a'];
const times = [1, 4, 2, 3, 5, 2, 6];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-time-to-make-rope-colorful',
  title: 'How Colorful Rope works',
  kicker: 'Balloons on a rope, a stopwatch, and a rule: no twins side by side',
  steps: [
    {
      id: 'story',
      label: 'The balloon rope',
      title: 'No two neighbours the same colour',
      tone: 'teal',
      body: [
        'Seven balloons hang on a rope in colours [[teal|a b b b c a a]]. Some neighbours share a colour, and that looks dull.',
        'Popping a balloon takes time: balloon i needs [[orange|neededTime[i]]] seconds. Pop balloons so **no two neighbours match**, in the least total time.',
      ],
      note: 'The rope never moves. Popping a balloon just leaves its neighbours next to each other.',
      scene: {
        kind: 'story',
        headline: 'Fewest seconds to break up every twin?',
        props: [
          { icon: 'chain', label: 'Rope', sub: 'a b b b c a a', tone: 'teal', badge: '7' },
          { icon: 'clock', label: 'Pop times', sub: '1 4 2 3 5 2 6', tone: 'orange' },
          { icon: 'trophy', label: 'Least time', sub: 'no twins left', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pop some', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'add up', tone: 'faint', dashed: true },
        ],
        footer: 'Only balloons next to a twin ever need popping.',
      },
    },
    {
      id: 'which-to-keep',
      label: 'Which one stays?',
      title: 'Keep the first, or keep the slowest?',
      tone: 'red',
      body: [
        'A run of same-colour balloons must shrink to **one** balloon. The easy plan keeps the first one and pops the rest.',
        'But popping costs time. The smart plan keeps the balloon that is [[green|slowest to pop]], so we never pay for it.',
      ],
      note: 'Every run keeps exactly one balloon either way. Only the choice of which one changes the bill.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to break up a run',
        cards: [
          {
            title: 'Keep the first',
            lines: ['b b b: pop 2 and 3', 'a a: pop the 6', 'pays 2 + 3 + 6'],
            value: '11 s ✗',
            tone: 'red',
            icon: 'flag',
          },
          {
            title: 'Keep the slowest',
            lines: ['b b b: keep the 4', 'a a: keep the 6', 'pays 2 + 3 + 2'],
            value: '7 s ✓',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Pay for everything in the run except its biggest time.',
      },
    },
    {
      id: 'one-run',
      label: 'One run up close',
      title: 'A run pays its total minus its max',
      tone: 'orange',
      body: [
        'Look only at the three **b** balloons: times 4, 2 and 3. Together they cost [[orange|9]] seconds.',
        'Keep the slowest, the 4. Pop the other two: 9 − 4 = [[green|5]] seconds. Any run works the same: **sum − max**.',
      ],
      note: 'A run of one balloon pays sum − max = 0. Nothing to pop.',
      scene: {
        kind: 'array',
        headline: 'The b run: 4 + 2 + 3',
        rows: [
          { label: 'colour', values: colors },
          { label: 'seconds', values: times, showIndex: false },
        ],
        frames: [
          {
            hint: 'Balloons 1, 2 and 3 are all b: one run of three twins.',
            marks: [{ row: 0, from: 1, to: 3, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'run', value: 'b b b' }],
          },
          {
            hint: 'The run costs 4 + 2 + 3 = 9 if we popped all three.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { row: 1, from: 1, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'run', value: 'b b b' },
              { label: 'sum', value: '9', tone: 'orange' },
            ],
          },
          {
            hint: 'Keep the 4, the slowest. Pop the 2 and the 3: 9 − 4 = 5.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'sum', value: '9', tone: 'orange' },
              { label: 'max', value: '4', tone: 'green' },
              { label: 'pay', value: '9 − 4 = 5', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the rope',
      title: 'One pass with a running sum and max',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] walks the rope once. While the colour matches the balloon before, it adds the time to **sum** and keeps the biggest in **mx**.',
        'When the colour changes, the old run is over: add [[red|sum − mx]] to the cost and start fresh with this balloon.',
      ],
      note: 'sum and mx always describe the run the finger is standing in.',
      scene: {
        kind: 'array',
        headline: 'sum and mx of the current run',
        rows: [
          { label: 'colour', values: colors },
          { label: 'seconds', values: times, showIndex: false },
        ],
        frames: [
          {
            hint: 'Start on balloon 0: its run is just a, so sum = 1 and mx = 1.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '1' },
              { label: 'mx', value: '1' },
              { label: 'cost', value: '0' },
            ],
          },
          {
            hint: 'i = 1 is b, not a. Run a ends: cost += 1 − 1 = 0. New run: sum = mx = 4.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '4' },
              { label: 'mx', value: '4' },
              { label: 'cost', value: '0' },
            ],
          },
          {
            hint: 'i = 2 is b again: sum = 4 + 2 = 6. The 2 is smaller, so mx stays 4.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '6' },
              { label: 'mx', value: '4' },
              { label: 'cost', value: '0' },
            ],
          },
          {
            hint: 'i = 3 is b again: sum = 6 + 3 = 9. mx stays 4.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 1, to: 3, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '9' },
              { label: 'mx', value: '4' },
              { label: 'cost', value: '0' },
            ],
          },
          {
            hint: 'i = 4 is c. Run b ends: cost += 9 − 4 = 5. New run: sum = mx = 5.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 0, from: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '5' },
              { label: 'mx', value: '5' },
              { label: 'cost', value: '5', tone: 'red' },
            ],
          },
          {
            hint: 'i = 5 is a. Run c ends: cost += 5 − 5 = 0, still 5. New run: sum = mx = 2.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 0, from: 5, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '2' },
              { label: 'mx', value: '2' },
              { label: 'cost', value: '5', tone: 'red' },
            ],
          },
          {
            hint: 'i = 6 is a again: sum = 2 + 6 = 8. The 6 is bigger, so mx = 6.',
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 0, from: 5, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '8' },
              { label: 'mx', value: '6', tone: 'green' },
              { label: 'cost', value: '5', tone: 'red' },
            ],
            say: { text: 'the rope ends here, but run a a is still open', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'last-run',
      label: 'The last run',
      title: 'Close the run the rope ends in',
      tone: 'purple',
      body: [
        'The loop only pays for a run when it sees the **next** colour. The last run, a a, never meets a new colour.',
        'So after the loop, pay it once more by hand: [[purple|8 − 6 = 2]]. The cost becomes 5 + 2 = **7**.',
      ],
      note: 'Forget this line and the answer comes out 5: the final twins would stay.',
      scene: {
        kind: 'array',
        headline: 'After the loop: pay the open run',
        rows: [
          { label: 'colour', values: colors },
          { label: 'seconds', values: times, showIndex: false },
        ],
        frames: [
          {
            hint: 'Open run a a: sum = 8, mx = 6. Keep the 6, pop the 2: cost += 8 − 6.',
            pointers: [{ at: 7, label: 'end', tone: 'purple' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 0, from: 5, to: 6, tone: 'purple', style: 'bracket' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
              { row: 1, from: 5, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'sum', value: '8' },
              { label: 'mx', value: '6' },
              { label: 'cost', value: '5 + 2 = 7', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Seven seconds of popping',
      tone: 'pink',
      body: [
        'Three balloons get popped: the b that takes 2 s, the b that takes 3 s and the a that takes 2 s. Total [[pink|7 seconds]].',
        'The rope now reads **a b c a**. No two neighbours match.',
      ],
      note: 'Answer: 7.',
      scene: {
        kind: 'array',
        headline: 'Popped balloons crossed out',
        rows: [
          { label: 'colour', values: colors },
          { label: 'seconds', values: times, showIndex: false },
        ],
        frames: [
          {
            hint: 'Pop balloons 2, 3 and 5: 2 + 3 + 2 = 7 seconds. Left: a b c a.',
            marks: [
              { row: 0, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
              { row: 0, from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'popped', value: '2 + 3 + 2' },
              { label: 'answer', value: '7', tone: 'pink' },
            ],
            say: { text: 'each run kept its slowest balloon ✓', tone: 'green' },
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
        'One loop is finger i. The if branch grows the current run; the else branch closes it and pays sum − mx. The line after the loop closes the last run.',
      ],
      note: 'No popping really happens: we only add up what the pops would cost.',
      scene: {
        kind: 'code',
        code: 'func minCost(colors string, neededTime []int) int {\n\tcost := 0\n\tmx, sum := neededTime[0], neededTime[0]\n\tfor i := 1; i < len(colors); i++ {\n\t\tif colors[i] == colors[i-1] {\n\t\t\tsum += neededTime[i]\n\t\t\tif neededTime[i] > mx {\n\t\t\t\tmx = neededTime[i]\n\t\t\t}\n\t\t} else {\n\t\t\tcost += sum - mx\n\t\t\tsum = neededTime[i]\n\t\t\tmx = neededTime[i]\n\t\t}\n\t}\n\tcost += sum - mx\n\treturn cost\n}\n',
        notes: [
          {
            match: 'cost := 0',
            note: 'no popping time yet',
            tone: 'red',
            role: 'setup',
            why: 'cost adds up sum − max for every run of twins; it ends at 7.',
          },
          {
            match: 'mx, sum := neededTime[0], neededTime[0]',
            note: 'the first run starts with balloon 0',
            tone: 'blue',
            role: 'setup',
            why: 'Balloon 0 (a, 1 s) is a run on its own until a neighbour matches it.',
          },
          {
            match: 'for i := 1; i < len(colors); i++ {',
            note: 'finger i walks the rope',
            tone: 'blue',
            role: 'loop',
            why: 'Each balloon is compared with the one before it, so we start at 1.',
          },
          {
            match: 'if colors[i] == colors[i-1] {',
            note: 'same colour: still in the run',
            tone: 'blue',
            role: 'compare',
            why: 'b b b at spots 1–3 and a a at 5–6 are runs that must shrink to one balloon.',
          },
          {
            match: 'sum += neededTime[i]',
            note: 'add this balloon to the run total',
            tone: 'orange',
            role: 'update',
            why: "The b run's total grows 4 → 6 → 9.",
          },
          {
            match: 'if neededTime[i] > mx {',
            note: 'remember the slowest balloon',
            tone: 'green',
            role: 'compare',
            why: 'The slowest balloon is the one we keep, so we never pay for it.',
          },
          {
            match: 'mx = neededTime[i]',
            note: 'a new slowest balloon',
            tone: 'green',
            role: 'update',
            why: 'In the last run, 6 beats 2, so the a that takes 6 s is kept.',
          },
          {
            match: 'cost += sum - mx',
            note: 'run over: pop all but the slowest',
            tone: 'red',
            role: 'update',
            why: 'The b run pays 9 − 4 = 5; single balloons pay 0.',
          },
          {
            match: 'sum = neededTime[i]',
            note: 'a new run starts here',
            tone: 'blue',
            role: 'setup',
            why: "The new colour's balloon begins a fresh run total.",
          },
          {
            match: 'mx = neededTime[i]',
            note: 'its slowest so far is itself',
            tone: 'blue',
            role: 'setup',
            why: 'With one balloon in the run, it is the slowest.',
          },
          {
            match: 'cost += sum - mx',
            note: 'close the last run (a a)',
            tone: 'purple',
            role: 'update',
            why: 'The last run never meets a new colour, so it pays here: 8 − 6 = 2, making 7.',
          },
          {
            match: 'return cost',
            note: 'total popping time: 7',
            tone: 'pink',
            role: 'result',
            why: 'Popping the 2 s b, the 3 s b and the 2 s a costs **7** seconds.',
          },
        ],
        cost: {
          time: 'one walk along the rope → O(n)',
          space: 'just cost, sum and mx → O(1)',
        },
      },
    },
  ],
};

export default spec;
