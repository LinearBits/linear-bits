import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [3, 1, 4, 1, 5, 9, 2, 6] → 4.
 * Every roof starts as a run of 1, then looks back at every earlier roof:
 *   i=1 (1): nothing lower → 1        i=2 (4): from 3 → 2
 *   i=3 (1): nothing lower → 1        i=4 (5): from 4 (run 2) → 3
 *   i=5 (9): from 5 (run 3) → 4       i=6 (2): from 1 → 2
 *   i=7 (6): from 5 (run 3) → 4
 * run = [1, 1, 2, 1, 3, 4, 2, 4], res = 4. 28 look-backs in all.
 * Key idea zooms in on i=4: j=0 → 2, j=1 no better, j=2 → 3, j=3 no better.
 */

const roofs = [3, 1, 4, 1, 5, 9, 2, 6];
const ones = [1, 1, 1, 1, 1, 1, 1, 1];
const run = [1, 1, 2, 1, 3, 4, 2, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-66-longest-increasing-subsequence',
  solution: {
    approachId: 'quadratic-dynamic-programming',
    label: 'Quadratic dynamic programming',
    file: 'variants/quadratic-dp.go',
  },
  title: 'LIS by looking back at every roof',
  kicker: 'Every roof looks back at all the lower roofs and stretches the best run',
  steps: [
    {
      id: 'story',
      label: 'The rooftop run',
      title: 'Always land higher',
      tone: 'teal',
      body: [
        'A parkour runner crosses [[teal|8 rooftops]] from left to right. She may skip any roofs she likes, but every roof she lands on must be [[orange|strictly higher]] than the last one.',
        'The roof heights are 3, 1, 4, 1, 5, 9, 2, 6. What is the **most roofs** she can land on?',
      ],
      note: 'That picked-out run is an “increasing subsequence”: in order, not always next-door, always going up.',
      scene: {
        kind: 'story',
        headline: 'Most roofs, always going up?',
        props: [
          { icon: 'person', label: 'Runner', sub: 'left to right', tone: 'teal' },
          { icon: 'building', label: '8 rooftops', sub: '3 1 4 1 5 9 2 6', tone: 'orange' },
          { icon: 'trophy', label: 'Most landings', sub: 'each one higher', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'jump', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: every roof looks back at the roofs behind it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A notebook of tails, or look back?',
      tone: 'pink',
      body: [
        'The main way keeps a notebook of the **lowest finish** for every run length, and does a quick halving search in it for each roof.',
        'This way is plainer: every roof looks back at [[green|every earlier roof]], and asks which lower one ends the longest run. Easy to read — but it compares every pair of roofs, so it is slower on long rows.',
      ],
      note: 'Same roofs, same answer — a different way to get there.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the longest run',
        cards: [
          {
            title: 'Lowest finishes',
            lines: ['notebook of tails', 'halving search per roof', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Look back',
            lines: ['check every earlier roof', 'lower? its run + 1', 'keep the best'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the look-back table.',
      },
    },
    {
      id: 'ends-here',
      label: 'Runs ending here',
      title: 'Ask every roof behind you',
      tone: 'orange',
      body: [
        'Give every roof a number [[purple|run]]: the longest run that **ends** on that roof. Alone, a roof is a run of 1.',
        'To fill roof i, look at every earlier roof j. If j is [[green|lower]], the runner can jump from j to i, so i could get **run[j] + 1**. Keep the biggest.',
      ],
      note: 'Here roof 5 (index 4) asks the four roofs before it.',
      scene: {
        kind: 'array',
        headline: 'Roof 5 asks every roof before it',
        rows: [
          { label: 'roofs', values: roofs },
          { label: 'run', values: [1, 1, 2, 1, 1, 1, 1, 1] },
        ],
        frames: [
          {
            hint: 'The four roofs before it are already filled in. Roof 5 starts as a run of 1: just itself.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'run[4]', value: '1', tone: 'purple' }],
          },
          {
            hint: 'j = 0: roof 3 is lower than 5, and its run is 1. 1 + 1 = 2 beats 1.',
            values: [roofs, [1, 1, 2, 1, 2, 1, 1, 1]],
            pointers: [
              { at: 0, label: 'j', tone: 'green' },
              { at: 4, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 0, to: 4, tone: 'green', label: '+1' }],
            board: [
              { label: 'j = 0', value: '3 < 5, run 1', tone: 'green' },
              { label: 'run[4]', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'j = 1: roof 1 is lower, but its run is only 1. 1 + 1 = 2 is not better.',
            pointers: [
              { at: 1, label: 'j', tone: 'green' },
              { at: 4, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'j = 1', value: '1 < 5, run 1', tone: 'green' },
              { label: 'run[4]', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'j = 2: roof 4 is lower and has a run of 2. 2 + 1 = 3 — better!',
            values: [roofs, [1, 1, 2, 1, 3, 1, 1, 1]],
            pointers: [
              { at: 2, label: 'j', tone: 'green' },
              { at: 4, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 2, to: 4, tone: 'green', label: '+1' }],
            board: [
              { label: 'j = 2', value: '4 < 5, run 2', tone: 'green' },
              { label: 'run[4]', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'j = 3: roof 1 has a run of 1 → 2, not better. Roof 5 ends a run of 3.',
            pointers: [
              { at: 3, label: 'j', tone: 'green' },
              { at: 4, label: 'i', tone: 'orange' },
            ],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'j = 3', value: '1 < 5, run 1', tone: 'green' },
              { label: 'run[4]', value: '3', tone: 'purple' },
            ],
            say: { text: 'e.g. 3 → 4 → 5: three roofs', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the roofs',
      title: 'Fill the run row, roof by roof',
      tone: 'green',
      body: [
        'Go roof by roof. Each one checks every roof before it: [[green|lower]] roofs can lead here, [[red|equal or higher]] ones cannot. The best lower run + 1 goes in its box.',
      ],
      note: 'The hop shows the first lower roof with the best run — the one the code keeps.',
      scene: {
        kind: 'array',
        headline: 'run = longest run ending on this roof',
        rows: [
          { label: 'roofs', values: roofs },
          { label: 'run', values: ones },
        ],
        frames: [
          {
            hint: 'Start: every roof is a run of 1. The first roof, 3, has nobody behind it.',
            marks: [{ row: 1, from: 0, to: 7, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Roof 1 (index 1): the 3 behind it is higher. Nothing lower, so run stays 1.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'run[1]', value: '1', tone: 'purple' },
              { label: 'longest', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Roof 4: 3 and 1 are lower, both with run 1. 1 + 1 = 2.',
            values: [roofs, [1, 1, 2, 1, 1, 1, 1, 1]],
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 0, to: 2, tone: 'green', label: '+1' }],
            board: [
              { label: 'run[2]', value: '2', tone: 'purple' },
              { label: 'longest', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Roof 1 (index 3): 3 and 4 are higher, and the other 1 is the same. Stays 1.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 0, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'run[3]', value: '1', tone: 'purple' },
              { label: 'longest', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Roof 5: all four are lower. The best run behind is 4’s run of 2 → 3.',
            values: [roofs, [1, 1, 2, 1, 3, 1, 1, 1]],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 2, to: 4, tone: 'green', label: '+1' }],
            board: [
              { label: 'run[4]', value: '3', tone: 'purple' },
              { label: 'longest', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Roof 9: all five are lower. The best run behind is 5’s run of 3 → 4.',
            values: [roofs, [1, 1, 2, 1, 3, 4, 1, 1]],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 5, tone: 'orange', style: 'ring' },
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 5, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 4, to: 5, tone: 'green', label: '+1' }],
            board: [
              { label: 'run[5]', value: '4', tone: 'purple' },
              { label: 'longest', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Roof 2: only the two 1s are lower, each with run 1 → 2.',
            values: [roofs, [1, 1, 2, 1, 3, 4, 2, 1]],
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [
              { from: 6, tone: 'orange', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 0, tone: 'red', style: 'cross' },
              { from: 2, tone: 'red', style: 'cross' },
              { from: 4, to: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 6, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 1, to: 6, tone: 'green', label: '+1' }],
            board: [
              { label: 'run[6]', value: '2', tone: 'purple' },
              { label: 'longest', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Roof 6: every roof but the 9 is lower. Best is 5’s run of 3 → 4.',
            values: [roofs, run],
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [
              { from: 7, tone: 'orange', style: 'ring' },
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { from: 6, tone: 'green', style: 'fill' },
              { from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 7, tone: 'purple', style: 'fill' },
            ],
            hops: [{ from: 4, to: 7, tone: 'green', label: '+1' }],
            board: [
              { label: 'run[7]', value: '4', tone: 'purple' },
              { label: 'longest', value: '4', tone: 'pink' },
            ],
            say: { text: 'every box filled: the biggest is 4', tone: 'pink' },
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
        'The biggest number in the run row is [[pink|4]], and the code returns it. Follow the hops back from roof 6: 6 ← 5 ← 4 ← 3.',
        'So one longest run is **3 → 4 → 5 → 6**. Roof 9 also ends a run of 4: 3 → 4 → 5 → 9.',
      ],
      note: 'Answer: 4 roofs. The code keeps only the numbers, not the run itself.',
      scene: {
        kind: 'array',
        headline: 'One longest run: 3 → 4 → 5 → 6',
        rows: [
          { label: 'roofs', values: roofs },
          { label: 'run', values: run },
        ],
        frames: [
          {
            hint: 'Roofs 3, 4, 5, 6 — four landings, each one higher.',
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 7, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
              { row: 1, from: 7, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 2, tone: 'pink' },
              { from: 2, to: 4, tone: 'pink' },
              { from: 4, to: 7, tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many looks',
      title: 'Every pair of roofs gets a look',
      tone: 'purple',
      body: [
        'Roof i looks back at i roofs, so 8 roofs cost 1 + 2 + … + 7 = **28** looks. That is about n × n ÷ 2.',
        'Fine for a short street. On a long one the main way’s notebook wins: it needs only about [[purple|log n]] peeks per roof.',
      ],
      note: 'Main way on 100,000 roofs: at most about 17 peeks each — under 2 million in all.',
      scene: {
        kind: 'growth',
        headline: 'Looks back the table needs',
        rows: [
          { left: '8 roofs', right: '28 looks' },
          { left: '1,000 roofs', right: '499,500 looks' },
          { left: '100,000 roofs', right: '~5 billion looks' },
        ],
        mood: 'worried',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'dp is the run row. The outer loop picks roof i; the inner loop looks back at every roof j before it and keeps the best lower run + 1.',
      ],
      note: 'Two loops, one inside the other: that is where n × n comes from.',
      scene: {
        kind: 'code',
        code: 'func lengthOfLISQuadratic(nums []int) int {\n\tn := len(nums)\n\tif n == 0 {\n\t\treturn 0\n\t}\n\tdp := make([]int, n)\n\tres := 1\n\tfor i := range dp {\n\t\tdp[i] = 1\n\t}\n\tfor i := 1; i < n; i++ {\n\t\tfor j := 0; j < i; j++ {\n\t\t\tif nums[j] < nums[i] && dp[j]+1 > dp[i] {\n\t\t\t\tdp[i] = dp[j] + 1\n\t\t\t}\n\t\t}\n\t\tif dp[i] > res {\n\t\t\tres = dp[i]\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'how many roofs',
            tone: 'orange',
            role: 'setup',
            why: 'Both loops run up to n, so it is read once.',
          },
          {
            match: 'if n == 0',
            note: 'no roofs: no run at all',
            tone: 'red',
            role: 'guard',
            why: 'res starts at 1 below, which would be wrong for an empty street.',
          },
          {
            match: 'return 0',
            note: 'empty street: run of 0',
            tone: 'red',
            role: 'result',
            why: 'With no roofs the longest run is 0; answering here stops res := 1 from claiming a run that is not there.',
          },
          {
            match: 'dp := make([]int, n)',
            note: 'the run row: one box per roof',
            tone: 'purple',
            role: 'setup',
            why: 'Box i = longest climbing run that ENDS on roof i, the fact each later roof builds on.',
          },
          {
            match: 'res := 1',
            note: 'longest run seen so far',
            tone: 'pink',
            role: 'setup',
            why: 'The answer can end on any roof, so the best box is tracked as we go.',
          },
          {
            match: 'for i := range dp',
            note: 'every box…',
            tone: 'purple',
            role: 'loop',
            why: 'Each box needs a starting value before roofs look back at it.',
          },
          {
            match: 'dp[i] = 1',
            note: 'alone, every roof is a run of 1',
            tone: 'purple',
            role: 'store',
            why: 'A roof with nothing lower before it, like the first 1, still makes a run of length 1.',
          },
          {
            match: 'for i := 1; i < n; i++',
            note: 'each roof in turn',
            tone: 'orange',
            role: 'loop',
            why: 'Every earlier box is final before roof i reads it, so left to right is safe.',
          },
          {
            match: 'for j := 0; j < i; j++',
            note: 'look back at every earlier roof',
            tone: 'green',
            role: 'loop',
            why: 'This is the slow part: 28 look-backs for 8 roofs, O(n²), where the reference’s piles need only a binary search.',
          },
          {
            match: 'if nums[j] < nums[i] && dp[j]+1 > dp[i]',
            note: 'lower roof, and a longer run?',
            tone: 'green',
            role: 'compare',
            why: 'Only a lower roof can be the step before; for 5, the 4 (run 2) gives 3, which beats 2 from the 3.',
          },
          {
            match: 'dp[i] = dp[j] + 1',
            note: 'jump from j: its run + 1',
            tone: 'purple',
            role: 'store',
            why: 'Roof i extends the best run ending on j by one roof.',
          },
          {
            match: 'if dp[i] > res',
            note: 'longer than any run so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Once roof i’s box is final, check it against the best.',
          },
          {
            match: 'res = dp[i]',
            note: 'remember the longest',
            tone: 'pink',
            role: 'update',
            why: 'Roof 9 reaches 4; nothing later beats it, so the answer is [[pink|4]].',
          },
          {
            match: 'return res',
            note: 'the longest run anywhere',
            tone: 'pink',
            role: 'result',
            why: 'A run can end on any roof, so the answer is the best box seen — run row [1, 1, 2, 1, 3, 4, 2, 4] gives [[pink|4]].',
          },
        ],
        cost: {
          time: 'every pair of roofs gets a look → O(n²)',
          space: 'one run number per roof → O(n)',
        },
      },
    },
  ],
};

export default spec;
