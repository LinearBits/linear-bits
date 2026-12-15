import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Examples (same as the main way): [2, 3, 0, 1, 4] → true; [3, 2, 1, 0, 4] → false.
 * reachable[4] = true, then index 3 → 0, the Go version (drawn here):
 *   2 3 0 1 4: i3 furthest 4 ≥ 4 → yes; i2 furthest 2, nothing to try → no;
 *              i1 furthest 4 ≥ 4 → yes; i0 furthest 2, try 1 (yes) → yes. → true (1 check)
 *   3 2 1 0 4: i3 furthest 3, nothing to try → no; i2 try 3 → no; i1 try 2, 3 → no;
 *              i0 try 1, 2, 3 → no. → false (6 checks)
 */

const yes = [2, 3, 0, 1, 4];
const no = [3, 2, 1, 0, 4];
const _ = '';

const yesRows: ArrayScene['rows'] = [
  { label: 'stones', values: yes },
  { label: 'good?', values: [_, _, _, _, 'yes'], showIndex: false },
];

const noRows: ArrayScene['rows'] = [
  { label: 'stones', values: no },
  { label: 'good?', values: [_, _, _, _, 'yes'], showIndex: false },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-jump-game',
  solution: {
    approachId: 'bottom-up-reachability',
    label: 'Bottom-up reachability DP',
    file: 'variants/bottom-up-dp.go',
  },
  title: 'Jump game, backward from the end',
  kicker: 'Stepping stones, worked out from the far bank back to where you stand',
  steps: [
    {
      id: 'story',
      label: 'The river',
      title: 'Can you cross the river?',
      tone: 'teal',
      body: [
        'You are crossing a river on a row of [[teal|stepping stones]]. Each stone has a number painted on it: the **longest** jump you can make from there. Shorter jumps are fine too.',
        'You start on stone 0. Can you reach the [[pink|last stone]]?',
      ],
      note: 'A stone with 0 on it is a dead end — you can’t jump off it at all.',
      scene: {
        kind: 'story',
        headline: 'Stones 2 3 0 1 4 — can you reach the end?',
        props: [
          { icon: 'person', label: 'You', sub: 'on stone 0', tone: 'teal' },
          { icon: 'water', label: 'Stepping stones', sub: '2 3 0 1 4', tone: 'blue' },
          { icon: 'flag', label: 'Last stone', sub: 'can you get there?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'jump', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the far bank and work back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk forward, or work backward?',
      tone: 'pink',
      body: [
        'The main way walks forward once and stretches the furthest stone you could reach. One look per stone, one number to remember.',
        'This way starts at the far bank and [[green|works backward]], writing yes or no on every stone in a table. The table shows the rule plainly, but a stone may try many jumps, so it can take about n × n checks.',
      ],
      note: 'Same river, same answer — this way fills a table to get there.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to cross',
        cards: [
          {
            title: 'Furthest reach',
            lines: ['walk forward once', 'stretch the furthest stone', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Work backward',
            lines: [
              'the last stone is good',
              'step back one stone at a time',
              'can it hop onto a good one?',
            ],
            value: 'O(n²)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the backward table.',
      },
    },
    {
      id: 'good-stone',
      label: 'Good stones',
      title: 'A good stone hops to a good stone',
      tone: 'orange',
      body: [
        'Call a stone [[green|good]] if you can get from it to the last stone. The last stone is good — you are already there.',
        'Any other stone is good when one of its jumps lands on a good stone. So work from the right: by the time you reach a stone, every stone after it is already decided.',
      ],
      note: 'Each stone’s answer is built from answers to its right. That is the DP table.',
      scene: {
        kind: 'array',
        headline: 'Good = one hop from a good stone',
        rows: yesRows,
        frames: [
          {
            hint: 'The last stone is good: standing on it, you have already crossed.',
            marks: [{ row: 1, from: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'stone 4', value: 'good', tone: 'green' }],
          },
          {
            hint: 'Stone 3 can hop onto stone 4, a good stone — so stone 3 will be good too.',
            marks: [
              { row: 1, from: 4, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
            ],
            hops: [{ row: 0, from: 3, to: 4, tone: 'green', label: '+1' }],
            say: { text: 'decide stones right to left', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-yes',
      label: 'Stones 2 3 0 1 4',
      title: 'Fill the table from the right',
      tone: 'green',
      body: [
        'Start at stone 3 and step back one stone at a time. If the longest jump [[orange|reaches the last stone]], write yes straight away. Otherwise try each stone in range, nearest first, until one says yes.',
      ],
      note: 'furthest = index + nums[index]: the longest jump from this stone.',
      scene: {
        kind: 'array',
        headline: 'Good? Worked out right to left',
        rows: yesRows,
        frames: [
          {
            hint: 'Before the loop: the last stone is marked yes.',
            marks: [{ row: 1, from: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'last stone', value: '4', tone: 'pink' }],
          },
          {
            hint: 'Stone 3: furthest = 3 + 1 = 4. That is the last stone, so yes.',
            values: [yes, [_, _, _, 'yes', 'yes']],
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            hops: [{ row: 0, from: 3, to: 4, tone: 'green', label: '+1' }],
            marks: [{ row: 1, from: 3, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'furthest', value: '3 + 1 = 4', tone: 'orange' }],
          },
          {
            hint: 'Stone 2 says 0: furthest = 2. No stone in range to try, so no.',
            values: [yes, [_, _, 'no', 'yes', 'yes']],
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'furthest', value: '2 + 0 = 2', tone: 'orange' }],
          },
          {
            hint: 'Stone 1: furthest = 1 + 3 = 4 reaches the last stone. Yes.',
            values: [yes, [_, 'yes', 'no', 'yes', 'yes']],
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            hops: [{ row: 0, from: 1, to: 4, tone: 'green', label: '+3' }],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'red', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'furthest', value: '1 + 3 = 4', tone: 'orange' }],
          },
          {
            hint: 'Stone 0: furthest = 2, short of the end. Try stone 1: yes! Stop looking.',
            values: [yes, ['yes', 'yes', 'no', 'yes', 'yes']],
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'green', label: 'try 1' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'red', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'furthest', value: '0 + 2 = 2', tone: 'orange' },
              { label: 'stone 1', value: 'yes → stop', tone: 'green' },
            ],
            say: { text: 'stone 0 is good → true', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-no',
      label: 'Stones 3 2 1 0 4',
      title: 'When every hop lands on a no',
      tone: 'red',
      body: [
        'Now stones 3, 2, 1, 0, 4. No stone before the last can jump past stone 3 — and stone 3 says [[red|0]].',
        'Every stone tries **every** stone in its range, and each one says no. The checks pile up: 1, then 2, then 3.',
      ],
      note: 'A no means trying everything; a yes can stop at the first good stone.',
      scene: {
        kind: 'array',
        headline: 'Good? Worked out right to left',
        rows: noRows,
        frames: [
          {
            hint: 'Before the loop: the last stone is marked yes.',
            marks: [{ row: 1, from: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'checks', value: '0', tone: 'purple' }],
          },
          {
            hint: 'Stone 3 says 0: furthest = 3. No stone in range to try, so no.',
            values: [no, [_, _, _, 'no', 'yes']],
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            marks: [
              { row: 0, from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'furthest', value: '3 + 0 = 3', tone: 'orange' },
              { label: 'checks', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Stone 2: furthest = 3. Try stone 3: no. So stone 2 is no.',
            values: [no, [_, _, 'no', 'no', 'yes']],
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            hops: [{ row: 0, from: 2, to: 3, tone: 'red' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'furthest', value: '2 + 1 = 3', tone: 'orange' },
              { label: 'checks', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Stone 1: furthest = 3. Try stone 2: no. Try stone 3: no. So no.',
            values: [no, [_, 'no', 'no', 'no', 'yes']],
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            hops: [
              { row: 0, from: 1, to: 2, tone: 'red' },
              { row: 0, from: 1, to: 3, tone: 'red' },
            ],
            marks: [
              { row: 1, from: 1, to: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'furthest', value: '1 + 2 = 3', tone: 'orange' },
              { label: 'checks', value: '1 + 2 = 3', tone: 'purple' },
            ],
          },
          {
            hint: 'Stone 0: furthest = 3. Stones 1, 2 and 3 all say no. Stone 0 is no.',
            values: [no, ['no', 'no', 'no', 'no', 'yes']],
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            hops: [
              { row: 0, from: 0, to: 1, tone: 'red' },
              { row: 0, from: 0, to: 2, tone: 'red' },
              { row: 0, from: 0, to: 3, tone: 'red' },
            ],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'furthest', value: '0 + 3 = 3', tone: 'orange' },
              { label: 'checks', value: '3 + 3 = 6', tone: 'purple' },
            ],
            say: { text: 'stone 0 is not good → false', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'The answer is whatever the table says for [[pink|stone 0]], where you start. For 2 3 0 1 4 it says yes, so **true**. For 3 2 1 0 4 it says no, so **false** — the same answers the furthest reach gives.',
      ],
      note: 'Answer: reachable[0].',
      scene: {
        kind: 'cards',
        headline: 'What does the table say for stone 0?',
        cards: [
          {
            title: '2 3 0 1 4',
            lines: ['table: yes yes no yes yes', 'stone 0 hops to stone 1', 'stone 0 is good'],
            value: 'true',
            tone: 'green',
            icon: 'flag',
          },
          {
            title: '3 2 1 0 4',
            lines: ['table: no no no no yes', 'every hop lands on a no', 'stone 0 is not good'],
            value: 'false',
            tone: 'red',
            icon: 'water',
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many checks',
      title: 'Checks pile up on a bad river',
      tone: 'purple',
      body: [
        'The worst river is the 3 2 1 0 4 kind: every stone tries every stone in its range, and all of them say no. For 5 stones that is 0 + 1 + 2 + 3 = 6 checks.',
        'For n stones it grows to about **n × n ÷ 2**.',
      ],
      note: 'The table also needs one yes/no box per stone.',
      scene: {
        kind: 'growth',
        headline: 'Most checks working backward can need',
        rows: [
          { left: '5 stones', right: 'up to 6 checks' },
          { left: '1,000 stones', right: '~500,000 checks' },
          { left: '1 million', right: '~500 billion checks' },
        ],
        mood: 'dizzy',
        footer: 'Furthest reach: one look per stone.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'reachable is the yes/no table. The outer loop steps back from the far bank; the inner loop tries each stone in jumping range.',
      ],
      note: 'A jump that reaches the last stone skips the inner loop entirely.',
      scene: {
        kind: 'code',
        code: 'func jumpGame(nums []int) bool {\n\tif len(nums) == 0 {\n\t\treturn true\n\t}\n\treachable := make([]bool, len(nums))\n\treachable[len(nums)-1] = true\n\tfor index := len(nums) - 2; index >= 0; index-- {\n\t\tfurthest := index + nums[index]\n\t\tif furthest >= len(nums)-1 {\n\t\t\treachable[index] = true\n\t\t\tcontinue\n\t\t}\n\t\tfor next := index + 1; next <= furthest; next++ {\n\t\t\tif reachable[next] {\n\t\t\t\treachable[index] = true\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\treturn reachable[0]\n}\n',
        notes: [
          {
            match: 'if len(nums) == 0',
            note: 'no stones: nothing to cross',
            tone: 'teal',
            role: 'guard',
            why: 'With no stones there is no last stone to index, so the table could not even be started.',
          },
          {
            match: 'return true',
            note: 'nothing to cross counts as done',
            tone: 'teal',
            role: 'result',
            why: 'An empty river needs no jumps, so the crossing counts as a success.',
          },
          {
            match: 'reachable := make([]bool, len(nums))',
            note: 'a yes/no box per stone, all no',
            tone: 'purple',
            role: 'setup',
            why: 'This method keeps an answer for **every** stone — n boxes of memory the main way does not need.',
          },
          {
            match: 'reachable[len(nums)-1] = true',
            note: 'the last stone: yes',
            tone: 'green',
            role: 'store',
            why: 'Standing on the last stone you are already there — that first yes is what every other yes builds on.',
          },
          {
            match: 'index := len(nums) - 2; index >= 0',
            note: 'work back from the far bank',
            tone: 'blue',
            role: 'loop',
            why: 'Going right to left means every stone after this one is already decided when we get here.',
          },
          {
            match: 'furthest := index + nums[index]',
            note: 'the longest jump from here',
            tone: 'orange',
            role: 'setup',
            why: 'Any stone up to furthest can be reached, because shorter jumps are allowed too.',
          },
          {
            match: 'if furthest >= len(nums)-1',
            note: 'reaches the last stone directly?',
            tone: 'green',
            role: 'compare',
            why: 'A shortcut: if one jump reaches the far bank, there is no need to check stones in between.',
          },
          {
            match: 'reachable[index] = true',
            note: 'yes, straight to the bank',
            tone: 'green',
            role: 'store',
            why: 'In 2 3 0 1 4, stones 3 and 1 get their yes here without trying a single stone.',
          },
          {
            match: 'continue',
            note: 'done with this stone',
            tone: 'green',
            role: 'guard',
            why: 'The answer is already yes, so the try-every-stone loop is skipped.',
          },
          {
            match: 'next := index + 1; next <= furthest',
            note: 'try each stone in range',
            tone: 'orange',
            role: 'loop',
            why: 'Every stone in range might be a way across, so each is tried nearest first — this is what can cost about n²/2.',
          },
          {
            match: 'if reachable[next]',
            note: 'lands on a yes stone?',
            tone: 'green',
            role: 'lookup',
            why: 'A good stone hops to a good stone, and the table already holds the answer for next.',
          },
          {
            match: 'reachable[index] = true',
            note: 'yes: one good hop is enough',
            tone: 'green',
            role: 'store',
            why: 'Stone 0 of 2 3 0 1 4 gets its yes here by hopping to stone 1.',
          },
          {
            match: 'break',
            note: 'one yes is enough',
            tone: 'green',
            role: 'guard',
            why: 'Once one hop works, trying farther stones cannot change the answer.',
          },
          {
            match: 'return reachable[0]',
            note: 'is stone 0 good?',
            tone: 'pink',
            role: 'result',
            why: 'You start on stone 0, so its box is the answer: yes for 2 3 0 1 4, no for 3 2 1 0 4.',
          },
        ],
        cost: {
          time: 'up to n checks from each stone → O(n²)',
          space: 'a yes/no table of n stones → O(n)',
        },
      },
    },
  ],
};

export default spec;
