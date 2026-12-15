import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [3, 1, 4] → 5.
 * Instrumented trace of the sorted variant:
 *   values = copy of nums = [3, 1, 4] → sorted [1, 3, 4]; floor values[0] = 1.
 *   value 1: 1 − 1 = 0, moves 0 · value 3: 3 − 1 = 2, moves 2 · value 4: 4 − 1 = 3, moves 5.
 *   answer 5 (= sum − n·min = 8 − 3·1, the main way's formula).
 */

const stacks = [3, 1, 4];
const sorted = [1, 3, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-math-minimum-moves-to-equal-array-elements',
  solution: {
    approachId: 'sorted-minimum',
    label: 'Sorted minimum',
    file: 'variants/sorted-minimum.go',
  },
  title: 'Minimum Moves by sorting the stacks',
  kicker: 'Line the stacks up shortest first, then count the coins above the shortest',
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
        footer: 'This time: sort the stacks, then measure each one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One walk, or sort first?',
      tone: 'pink',
      body: [
        'The main way walks the stacks once, adding up all the coins and noting the shortest stack, then does one sum: sum − n × min.',
        'This way [[green|sorts a copy]] of the stacks first. The shortest one lands at the front, and we add up how far each stack sticks out above it. Sorting costs more time and a second list, but every step is easy to see.',
      ],
      note: 'Same stacks, same answer. Sorting is extra work the main way skips.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the moves',
        cards: [
          {
            title: 'Sum and min',
            lines: ['one walk: sum and min', 'answer: sum − n × min', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Sort first',
            lines: [
              'copy and sort the stacks',
              'shortest lands in front',
              'add each height above it',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow sort first.',
      },
    },
    {
      id: 'flip',
      label: 'Flip the rule',
      title: 'Raising the others = lowering one',
      tone: 'orange',
      body: [
        'Both ways need this trick. We only care whether the stacks are **equal**, not how tall they end up.',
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
        footer: 'So every stack must sink down to the shortest one.',
      },
    },
    {
      id: 'sort',
      label: 'Sort a copy',
      title: 'Sort a copy, shortest first',
      tone: 'purple',
      body: [
        'Stacks can only shrink, so the [[green|shortest]] stack sets the level everyone sinks to.',
        'To find it, the code copies the stacks into **values** and sorts them. After sorting, the shortest stack is always values[0], right at the front.',
      ],
      note: 'The copy keeps the caller’s nums untouched.',
      scene: {
        kind: 'array',
        headline: 'nums stays put; values gets sorted',
        rows: [
          { label: 'nums', values: stacks },
          { label: 'values', values: stacks },
        ],
        frames: [
          {
            hint: 'values starts as a copy of nums: 3, 1, 4.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'values', value: 'copy of nums', tone: 'purple' }],
          },
          {
            hint: 'Sort the copy: 1, 3, 4. The shortest stack now sits at values[0] = 1.',
            values: [stacks, sorted],
            fresh: true,
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 0], tone: 'green', label: 'shortest' }],
            board: [{ label: 'values[0]', value: '1 = the floor', tone: 'green' }],
            say: { text: 'nums is unchanged: 3, 1, 4', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Coins above the floor',
      title: 'How far does each stack stick out?',
      tone: 'blue',
      body: [
        'Draw a [[green|floor]] at the height of values[0], which is 1. Walk the sorted stacks and add how many coins each has **above** the floor.',
        'Each of those coins costs exactly one move to remove.',
      ],
      scene: {
        kind: 'array',
        headline: 'Sorted stacks over the floor',
        display: 'bars',
        rows: [{ label: 'values', values: sorted }],
        frames: [
          {
            hint: 'The floor is values[0] = 1 coin high. moves starts at 0.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill', level: 1 }],
            board: [
              { label: 'floor', value: '1', tone: 'green' },
              { label: 'moves', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'value 1: 1 − 1 = 0 coins above the floor. moves stays 0.',
            pointers: [{ at: 0, label: 'value', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill', level: 1 },
              { from: 0, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'above', value: '1 − 1 = 0', tone: 'blue' },
              { label: 'moves', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'value 3: 3 − 1 = 2 coins above. moves = 0 + 2 = 2.',
            pointers: [{ at: 1, label: 'value', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill', level: 1 },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'above', value: '3 − 1 = 2', tone: 'blue' },
              { label: 'moves', value: '0 + 2 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'value 4: 4 − 1 = 3 coins above. moves = 2 + 3 = 5.',
            pointers: [{ at: 2, label: 'value', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill', level: 1 },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'above', value: '4 − 1 = 3', tone: 'blue' },
              { label: 'moves', value: '2 + 3 = 5', tone: 'orange' },
            ],
            say: { text: 'every stack measured once', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five coins stick out: five moves',
      tone: 'green',
      body: [
        'The coins above the floor are 0 + 2 + 3 = **5**, so the answer is [[green|5 moves]].',
        'The main way gets the same 5 with one subtraction: 8 coins − 3 stacks × 1 = 5.',
      ],
      note: 'Answer: 5.',
      scene: {
        kind: 'array',
        headline: 'Everything above the shortest stack',
        display: 'bars',
        rows: [{ label: 'values', values: sorted }],
        frames: [
          {
            hint: '0 above on the first stack, 2 on the second, 3 on the third: 5 moves.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill', level: 1 },
              { from: 1, to: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'moves', value: '0 + 2 + 3 = 5', tone: 'orange' },
              { label: 'check', value: '8 − 3 × 1 = 5', tone: 'green' },
            ],
            say: { text: 'sorted or not, the answer is 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price of sorting',
      title: 'Sorting is the slow part',
      tone: 'red',
      body: [
        'Adding up the distances is one quick walk. The sort before it is what costs: about **n × log n** steps for n stacks, plus a second list of n numbers.',
        'For small piles nobody notices. For a million stacks it is about 20 times the main way’s work.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Rough steps to sort n stacks',
        rows: [
          { left: '3 stacks', right: 'a few steps' },
          { left: '1,000 stacks', right: '~10,000 steps' },
          { left: '1 million', right: '~20 million steps' },
        ],
        mood: 'worried',
        footer: 'The main way: just 1,000 or 1 million steps, no copy.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the sorted copy, so values[0] is the floor. The loop adds each stack’s height above the floor into moves.',
      ],
      scene: {
        kind: 'code',
        code: 'package main\n\nimport "sort"\n\nfunc minMoves(nums []int) int {\n\tvalues := append([]int(nil), nums...)\n\tsort.Ints(values)\n\tmoves := 0\n\tfor _, value := range values {\n\t\tmoves += value - values[0]\n\t}\n\treturn moves\n}',
        notes: [
          {
            match: 'values := append([]int(nil), nums...)',
            note: 'a copy, so nums is left alone',
            tone: 'purple',
            role: 'setup',
            why: 'Sorting in place would reorder the caller’s list; the copy costs O(n) extra room.',
          },
          {
            match: 'sort.Ints(values)',
            note: 'sort: the shortest stack goes first',
            tone: 'purple',
            role: 'sort',
            why: 'After sorting, the floor is just values[0]; the sort is the O(n log n) part the main way skips.',
          },
          {
            match: 'moves := 0',
            note: 'no moves counted yet',
            tone: 'orange',
            role: 'setup',
            why: 'Each stack will add how far it sticks out above the shortest one.',
          },
          {
            match: 'for _, value := range values',
            note: 'visit every stack',
            tone: 'blue',
            role: 'loop',
            why: 'Every coin above the floor needs one move, so every stack is looked at.',
          },
          {
            match: 'moves += value - values[0]',
            note: 'coins above the floor',
            tone: 'orange',
            role: 'update',
            why: 'Raising all others by 1 is like lowering one by 1, so each stack lowers to 1: 0 + 2 + 3.',
          },
          {
            match: 'return moves',
            note: 'all coins above = fewest moves',
            tone: 'green',
            role: 'result',
            why: 'Five coins stick out, so five moves: the same as sum − n × min.',
          },
        ],
        cost: {
          time: 'the sort costs O(n log n); the walk is O(n)',
          space: 'a sorted copy of the stacks → O(n)',
        },
      },
    },
  ],
};

export default spec;
