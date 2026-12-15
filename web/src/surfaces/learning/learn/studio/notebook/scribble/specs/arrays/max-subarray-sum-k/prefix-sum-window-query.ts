import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: values = [2, -1, 4, 3, -2, 1, -3], k = 3 → 6 (the streak -1, 4, 3).
 * prefix[i] = total of the rounds before round i:
 *   prefix = [0, 2, 1, 5, 8, 6, 7, 4]
 * best = prefix[3] = 5, then window sums prefix[end] − prefix[end − 3]:
 *   end 4: 8 − 2 = 6 (best 6) · end 5: 6 − 1 = 5 · end 6: 7 − 5 = 2 · end 7: 4 − 8 = −4 → 6
 * Bonus queries on the same row: rounds 1..2 = prefix[3] − prefix[1] = 5 − 2 = 3;
 * the whole season = prefix[7] − prefix[0] = 4.
 */

const rounds = [2, -1, 4, 3, -2, 1, -3];
const prefix = [0, 2, 1, 5, 8, 6, 7, 4];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'max-subarray-sum-k',
  solution: {
    approachId: 'prefix-sum-window-query',
    label: 'Prefix-sum window query',
    file: 'variants/prefix-sum-window-query.go',
  },
  title: 'Hot streaks from running totals',
  kicker: 'Seven game rounds, a row of running totals, and one subtraction per streak',
  steps: [
    {
      id: 'story',
      label: 'The hot streak',
      title: 'Find your best hot streak',
      tone: 'teal',
      body: [
        'Your game season had seven rounds. Your scores: 2, −1, 4, 3, −2, 1, −3 — penalties can push a round below zero.',
        'The [[orange|hot streak]] trophy goes to your best **3 rounds in a row**. What total does it show?',
      ],
      note: '“In a row” means no skipping: rounds next to each other, like 4, 3, −2.',
      scene: {
        kind: 'story',
        headline: 'Best total of 3 rounds in a row?',
        props: [
          { icon: 'chart', label: 'Seven rounds', sub: '2 −1 4 3 −2 1 −3', tone: 'blue' },
          { icon: 'clock', label: '3 in a row', sub: 'no skipping', tone: 'orange', badge: 'k=3' },
          { icon: 'trophy', label: 'Hot streak', sub: 'best total wins', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write down running totals first, then subtract.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Slide a frame, or keep running totals?',
      tone: 'pink',
      body: [
        'The main way slides a frame over 3 rounds: each slide adds the round that [[green|enters]] and drops the round that [[red|leaves]].',
        'This way first writes a [[purple|running total]] after every round. Then any streak’s total is just **one subtraction**: the total at its end minus the total before it starts.',
      ],
      note: 'Both are O(n) time. The totals row costs n + 1 extra boxes, but it can answer other streak questions later, too.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to total every streak',
        cards: [
          {
            title: 'Slide the frame',
            lines: ['add the round that enters', 'drop the round that leaves', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Running totals',
            lines: ['a total after every round', 'streak = total − total', 'one subtraction each'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the running totals.',
      },
    },
    {
      id: 'idea',
      label: 'Total minus total',
      title: 'A streak is a difference of totals',
      tone: 'orange',
      body: [
        'Box i of the [[purple|prefix]] row holds the total of every round **before** round i. So the last box holds the whole season.',
        'Take the streak −1, 4, 3 (rounds 1 to 3). The total before round 4 is 8; the total before round 1 is 2. Everything before the streak cancels out: [[orange|8 − 2 = 6]].',
      ],
      note: 'streak total = prefix[end] − prefix[start], where end is one past the streak’s last round',
      scene: {
        kind: 'array',
        headline: 'Rounds 1 to 3 = prefix[4] − prefix[1]',
        rows: [
          { label: 'rounds', values: rounds },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'prefix[4] = 2 − 1 + 4 + 3 = 8: everything up to the streak’s end.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'prefix[4]', value: '8', tone: 'green' }],
          },
          {
            hint: 'prefix[1] = 2: everything before the streak. Take it away: 8 − 2 = 6.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { row: 0, from: 0, tone: 'red', style: 'cross' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'prefix[4]', value: '8', tone: 'green' },
              { label: 'prefix[1]', value: '2', tone: 'red' },
              { label: 'streak', value: '8 − 2 = 6', tone: 'orange' },
            ],
            say: { text: 'the 2 before the streak cancels out', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Running totals',
      title: 'Write the running totals',
      tone: 'purple',
      body: [
        'Start the prefix row with [[purple|0]]: before round 0 you have scored nothing. Then walk the rounds once: each new box is the box before it **plus** this round’s score.',
        'The row gets one more box than there are rounds.',
      ],
      note: 'Blank boxes are not written yet (Go starts a new row as zeros).',
      scene: {
        kind: 'array',
        headline: 'prefix[i + 1] = prefix[i] + round i',
        rows: [
          { label: 'rounds', values: rounds },
          { label: 'prefix', values: [0, _, _, _, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'prefix[0] = 0: no rounds played yet.',
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Round 0 scored 2: prefix[1] = 0 + 2 = 2.',
            values: [rounds, [0, 2, _, _, _, _, _, _]],
            links: [{ from: [0, 0], to: [1, 1], tone: 'purple', label: '+ 2' }],
            board: [{ label: 'prefix[1]', value: '0 + 2 = 2', tone: 'purple' }],
          },
          {
            hint: 'Round 1 scored −1: prefix[2] = 2 + (−1) = 1.',
            values: [rounds, [0, 2, 1, _, _, _, _, _]],
            links: [{ from: [0, 1], to: [1, 2], tone: 'purple', label: '+ (−1)' }],
            board: [{ label: 'prefix[2]', value: '2 + (−1) = 1', tone: 'purple' }],
          },
          {
            hint: 'Round 2 scored 4: prefix[3] = 1 + 4 = 5.',
            values: [rounds, [0, 2, 1, 5, _, _, _, _]],
            links: [{ from: [0, 2], to: [1, 3], tone: 'purple', label: '+ 4' }],
            board: [{ label: 'prefix[3]', value: '1 + 4 = 5', tone: 'purple' }],
          },
          {
            hint: 'Round 3 scored 3: prefix[4] = 5 + 3 = 8.',
            values: [rounds, [0, 2, 1, 5, 8, _, _, _]],
            links: [{ from: [0, 3], to: [1, 4], tone: 'purple', label: '+ 3' }],
            board: [{ label: 'prefix[4]', value: '5 + 3 = 8', tone: 'purple' }],
          },
          {
            hint: 'Round 4 scored −2: prefix[5] = 8 + (−2) = 6.',
            values: [rounds, [0, 2, 1, 5, 8, 6, _, _]],
            links: [{ from: [0, 4], to: [1, 5], tone: 'purple', label: '+ (−2)' }],
            board: [{ label: 'prefix[5]', value: '8 + (−2) = 6', tone: 'purple' }],
          },
          {
            hint: 'Round 5 scored 1: prefix[6] = 6 + 1 = 7.',
            values: [rounds, [0, 2, 1, 5, 8, 6, 7, _]],
            links: [{ from: [0, 5], to: [1, 6], tone: 'purple', label: '+ 1' }],
            board: [{ label: 'prefix[6]', value: '6 + 1 = 7', tone: 'purple' }],
          },
          {
            hint: 'Round 6 scored −3: prefix[7] = 7 + (−3) = 4, the whole season’s total.',
            values: [rounds, prefix],
            links: [{ from: [0, 6], to: [1, 7], tone: 'purple', label: '+ (−3)' }],
            board: [{ label: 'prefix[7]', value: '7 + (−3) = 4', tone: 'purple' }],
            say: { text: '7 rounds → 8 running totals', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'query',
      label: 'Subtract per streak',
      title: 'One subtraction per streak',
      tone: 'green',
      body: [
        'The first streak is rounds 0 to 2, and prefix[0] is 0, so its total is simply prefix[3] = [[pink|5]]. That starts the record.',
        'Then for each later streak end, [[green|end]], the total is prefix[end] − prefix[end − 3]. Keep the [[pink|best]].',
      ],
      note: 'end is one past the streak’s last round, so it runs from 4 up to 7.',
      scene: {
        kind: 'array',
        headline: 'k = 3',
        rows: [
          { label: 'rounds', values: rounds },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'First streak, rounds 0 to 2: prefix[3] = 5. Best so far: 5.',
            pointers: [{ row: 1, at: 3, label: 'k', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'streak', value: '5', tone: 'blue' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'end = 4, rounds 1 to 3: 8 − 2 = 6. That beats 5 — new best!',
            pointers: [
              { row: 1, at: 1, label: 'end-k', tone: 'red' },
              { row: 1, at: 4, label: 'end', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'streak', value: '8 − 2 = 6', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'end = 5, rounds 2 to 4: 6 − 1 = 5. Not better; best stays 6.',
            pointers: [
              { row: 1, at: 2, label: 'end-k', tone: 'red' },
              { row: 1, at: 5, label: 'end', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 2, to: 4, tone: 'blue', style: 'bracket' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'streak', value: '6 − 1 = 5', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'end = 6, rounds 3 to 5: 7 − 5 = 2. Best stays 6.',
            pointers: [
              { row: 1, at: 3, label: 'end-k', tone: 'red' },
              { row: 1, at: 6, label: 'end', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'streak', value: '7 − 5 = 2', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'end = 7, rounds 4 to 6: 4 − 8 = −4. Last streak — best is still 6.',
            pointers: [
              { row: 1, at: 4, label: 'end-k', tone: 'red' },
              { row: 1, at: 7, label: 'end', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 4, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 7, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'streak', value: '4 − 8 = −4', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'end reached the last box: return 6', tone: 'pink' },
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
        'The hot streak is [[pink|−1, 4, 3]], worth **6**: prefix[4] − prefix[1] = 8 − 2.',
        'Seven additions built the totals row. The first streak was read straight off it (prefix[3]), and each of the other four streaks cost one subtraction.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        headline: 'The trophy streak',
        rows: [
          { label: 'rounds', values: rounds },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'Rounds 1 to 3: −1 + 4 + 3 = 6, the best of all five streaks.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'pink', style: 'fill' },
              { row: 0, from: 1, to: 3, tone: 'pink', style: 'ring' },
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: '8 − 2 = 6 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'bonus',
      label: 'Any streak later',
      title: 'The totals row keeps on giving',
      tone: 'teal',
      body: [
        'The sliding frame forgets everything once it reaches the end. The totals row stays: ask about **any** run of rounds, of any length, and it answers with one subtraction.',
      ],
      note: 'That is what the extra n + 1 boxes buy you.',
      scene: {
        kind: 'array',
        headline: 'Other questions, same row',
        rows: [
          { label: 'rounds', values: rounds },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'Rounds 1 to 2 only? prefix[3] − prefix[1] = 5 − 2 = 3. (−1 + 4 = 3 ✓)',
            marks: [
              { row: 0, from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'rounds 1–2', value: '5 − 2 = 3', tone: 'teal' }],
          },
          {
            hint: 'The whole season? prefix[7] − prefix[0] = 4 − 0 = 4.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'teal', style: 'bracket' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 7, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'rounds 0–6', value: '4 − 0 = 4', tone: 'teal' }],
            say: { text: 'any run of rounds: one subtraction', tone: 'teal' },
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
        'One loop writes the running totals; the second loop asks the totals row for every streak. best is the trophy.',
      ],
      note: 'end is one past the streak’s last round; end − k is where the streak starts.',
      scene: {
        kind: 'code',
        code: 'func maxSubarraySumK(values []int, k int) int {\n\tif k <= 0 || k > len(values) {\n\t\treturn 0\n\t}\n\tprefix := make([]int, len(values)+1)\n\tfor index, value := range values {\n\t\tprefix[index+1] = prefix[index] + value\n\t}\n\tbest := prefix[k]\n\tfor end := k + 1; end <= len(values); end++ {\n\t\twindowSum := prefix[end] - prefix[end-k]\n\t\tif windowSum > best {\n\t\t\tbest = windowSum\n\t\t}\n\t}\n\treturn best\n}',
        notes: [
          {
            match: 'if k <= 0 || k > len(values)',
            note: 'no streak that size fits: give 0',
            tone: 'red',
            role: 'guard',
            why: 'A streak of k rounds needs at least k rounds to exist; otherwise there is no window to read.',
          },
          {
            match: 'return 0',
            note: 'no streak to report',
            tone: 'red',
            role: 'result',
            why: 'Without a fitting streak there is nothing to sum, so the trophy shows 0.',
          },
          {
            match: 'prefix := make([]int, len(values)+1)',
            note: 'running totals: one more box than rounds',
            tone: 'purple',
            role: 'setup',
            why: 'Box 0 holds the total before any round, so every streak — even one starting at round 0 — is one subtraction.',
          },
          {
            match: 'for index, value := range values',
            note: 'walk the rounds once',
            tone: 'purple',
            role: 'loop',
            why: 'One pass writes every running total; after that, no round ever has to be added again.',
          },
          {
            match: 'prefix[index+1] = prefix[index] + value',
            note: 'total so far + this round',
            tone: 'purple',
            role: 'store',
            why: 'Each box builds on the one before it, so the whole row costs just n additions.',
          },
          {
            match: 'best := prefix[k]',
            note: 'first streak: the first k rounds',
            tone: 'pink',
            role: 'setup',
            why: 'prefix[0] is 0, so the first streak’s total is simply prefix[k] — on our season, 5.',
          },
          {
            match: 'end := k + 1; end <= len(values)',
            note: 'every later streak end',
            tone: 'green',
            role: 'loop',
            why: 'Each later streak ends one round further on, so every window of k rounds gets checked once.',
          },
          {
            match: 'windowSum := prefix[end] - prefix[end-k]',
            note: 'total at the end − total before the start',
            tone: 'orange',
            role: 'lookup',
            why: 'Everything before the streak cancels out, so one subtraction replaces adding k scores.',
          },
          {
            match: 'if windowSum > best',
            note: 'beats the record? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'Only a strictly bigger total replaces the trophy, so the first best streak is the one kept.',
          },
          {
            match: 'best = windowSum',
            note: 'new hot-streak record',
            tone: 'pink',
            role: 'update',
            why: 'At end 4 the streak −1, 4, 3 gives 8 − 2 = 6, which beats the old record of 5.',
          },
          {
            match: 'return best',
            note: 'the hot-streak total',
            tone: 'pink',
            role: 'result',
            why: 'After every streak end is checked, best holds the biggest 3-round total: 6.',
          },
        ],
        cost: {
          time: 'one pass to build, one subtraction per streak → O(n)',
          space: 'the totals row holds n + 1 numbers → O(n)',
        },
      },
    },
  ],
};

export default spec;
