import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: colors "abbbcaa", neededTime [1, 4, 2, 3, 5, 2, 6] → 7 (the reference example).
 * Trace of the pairwise-cheaper-removal variant (instrumented Go):
 *   start keep = 1, cost = 0.
 *   i=1 b ≠ a: new run, keep = 4.
 *   i=2 b: 2 < keep 4 → pay 2, cost 2, keep 4.
 *   i=3 b: 3 < keep 4 → pay 3, cost 5, keep 4.
 *   i=4 c ≠ b: keep = 5.   i=5 a ≠ c: keep = 2.
 *   i=6 a: 6 ≥ keep 2 → pay the keeper 2, cost 7, keep = 6.
 *   return 7 (popped: index 2, 3, 5 — the same balloons as the main way).
 */

const colors = ['a', 'b', 'b', 'b', 'c', 'a', 'a'];
const times = [1, 4, 2, 3, 5, 2, 6];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-time-to-make-rope-colorful',
  solution: {
    approachId: 'pairwise-cheaper-removal',
    label: 'Pairwise cheaper removal',
    file: 'variants/pairwise-cheaper-removal.go',
  },
  title: 'Colorful Rope by twin duels',
  kicker: 'Each twin duels the balloon that is staying: the quicker pop gets popped',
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
        footer: 'This time: settle each twin pair the moment you meet it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Add up a run, or duel pair by pair?',
      tone: 'pink',
      body: [
        'The main way looks at a whole same-colour run: add up its times, remember the biggest, and pay [[orange|sum − max]] when the run ends.',
        'This way never adds up a run. Each new twin [[green|duels]] the balloon that is staying so far: the cheaper of the two is popped and paid for right away, and the slower one stays.',
      ],
      note: 'Both are one walk with a couple of numbers. The duels pay as they go, so no run is left to close after the loop.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pay for the twins',
        cards: [
          {
            title: 'Sum minus max',
            lines: ['add up each run', 'remember its slowest', 'pay sum − max at the end'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Twin duels',
            lines: ['new twin vs the keeper', 'pop the cheaper one', 'pay as you go'],
            value: 'O(n)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Same speed, same bill. Here we follow the duels.',
      },
    },
    {
      id: 'the-duel',
      label: 'The duel',
      title: 'Two twins, only one can stay',
      tone: 'orange',
      body: [
        '**keep** is the time of the balloon that is staying in the current run: the [[green|keeper]]. When the next balloon has the same colour, the two can’t both stay.',
        'Pop the [[red|cheaper]] one and add its time to the cost. If the newcomer is the slower one, it becomes the new keeper.',
      ],
      note: 'A tie goes to the newcomer: the old keeper is popped, and the bill is the same either way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways a duel can end',
        cards: [
          {
            title: 'New is cheaper',
            lines: ['b run: keeper 4, new 2', 'pop the new one', 'the keeper stays 4'],
            value: 'pay 2',
            tone: 'red',
            icon: 'scale',
          },
          {
            title: 'New is slower',
            lines: ['a run: keeper 2, new 6', 'pop the old keeper', 'the 6 is the new keeper'],
            value: 'pay 2',
            tone: 'orange',
            icon: 'crown',
          },
        ],
        footer: 'The keeper is always the slowest balloon of its run so far.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the rope',
      title: 'One pass, one keeper at a time',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] walks the rope from balloon 1. A new colour starts a new run: that balloon is the keeper, nothing is paid.',
        'The same colour as the balloon before means a [[red|duel]] with the keeper.',
      ],
      note: 'Popped balloons are crossed out; the keeper is circled in green.',
      scene: {
        kind: 'array',
        headline: 'keep and cost along the rope',
        rows: [
          { label: 'colour', values: colors },
          { label: 'seconds', values: times, showIndex: false },
        ],
        frames: [
          {
            hint: 'Balloon 0 is the first keeper: keep = 1, cost = 0. The walk starts at balloon 1.',
            pointers: [{ at: 0, label: 'start', tone: 'green' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'keep', value: '1', tone: 'green' },
              { label: 'cost', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'i = 1 is b, not a: a new run, no duel. Balloon 1 is the keeper: keep = 4.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'keep', value: '4', tone: 'green' },
              { label: 'cost', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'i = 2 is b again: duel 2 vs keeper 4. The 2 is cheaper: pop it. cost = 2.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            hops: [{ row: 1, from: 2, to: 1, tone: 'orange', label: 'vs' }],
            board: [
              { label: 'duel', value: '2 vs 4' },
              { label: 'keep', value: '4', tone: 'green' },
              { label: 'cost', value: '0 + 2 = 2', tone: 'red' },
            ],
          },
          {
            hint: 'i = 3 is b again: duel 3 vs keeper 4. Pop the 3. cost = 2 + 3 = 5.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
            ],
            hops: [{ row: 1, from: 3, to: 1, tone: 'orange', label: 'vs' }],
            board: [
              { label: 'duel', value: '3 vs 4' },
              { label: 'keep', value: '4', tone: 'green' },
              { label: 'cost', value: '2 + 3 = 5', tone: 'red' },
            ],
          },
          {
            hint: 'i = 4 is c: a new run, no duel. keep = 5.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'keep', value: '5', tone: 'green' },
              { label: 'cost', value: '5', tone: 'red' },
            ],
          },
          {
            hint: 'i = 5 is a: a new run again, no duel. keep = 2.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 1, from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'keep', value: '2', tone: 'green' },
              { label: 'cost', value: '5', tone: 'red' },
            ],
          },
          {
            hint: 'i = 6 is a: duel 6 vs keeper 2. The keeper is cheaper: pop it. cost = 7, keep = 6.',
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 1, from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 1, from: 6, to: 5, tone: 'orange', label: 'vs' }],
            board: [
              { label: 'duel', value: '6 vs 2' },
              { label: 'keep', value: '6', tone: 'green' },
              { label: 'cost', value: '5 + 2 = 7', tone: 'red' },
            ],
          },
          {
            hint: 'The rope ends. Every twin was paid for in its duel, so nothing is left to close.',
            pointers: [{ at: 7, label: 'end', tone: 'purple' }],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
              { row: 1, from: 5, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'cost', value: '7', tone: 'red' }],
            say: { text: 'no extra line after the loop', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'same-bill',
      label: 'Same bill',
      title: 'Duels pay exactly sum − max',
      tone: 'purple',
      body: [
        'The b run paid **2 + 3 = 5** in its duels, the same as its 9 − 4. The a a run paid **2**, the same as 8 − 6.',
        'Every duel pops a balloon that is not the slowest seen so far, so in the end every balloon but its run’s [[green|slowest]] gets paid for. That is exactly [[orange|sum − max]].',
      ],
      note: 'Runs of one balloon never duel, and sum − max is 0 for them too.',
      scene: {
        kind: 'array',
        headline: 'Each run, paid two ways',
        showIndex: false,
        rows: [
          { label: 'run', values: ['a', 'bbb', 'c', 'aa'] },
          { label: 'duels', values: ['–', '2+3', '–', '2'] },
          { label: 'sum − max', values: ['1−1', '9−4', '5−5', '8−6'] },
        ],
        frames: [
          {
            hint: 'Four runs. The runs a and c have one balloon each: no duel, nothing to pay.',
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'ring' },
              { row: 1, from: 2, tone: 'faint', style: 'ring' },
            ],
          },
          {
            hint: 'Run b b b: the duels paid 2 + 3 = 5, and 9 − 4 = 5 too.',
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'b run', value: '5 = 5', tone: 'orange' }],
          },
          {
            hint: 'Run a a: the duel paid 2, and 8 − 6 = 2. Total 5 + 2 = 7 both ways.',
            marks: [
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 2, from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'a a run', value: '2 = 2', tone: 'purple' },
              { label: 'total', value: '7', tone: 'pink' },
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
        'Three duels, three pops: the b that takes 2 s, the b that takes 3 s and the a that takes 2 s. Total [[pink|7 seconds]].',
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
            say: { text: 'every duel popped the cheaper twin ✓', tone: 'green' },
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
        'keep is the keeper’s time. A new colour makes the new balloon the keeper and skips the rest of the loop. Otherwise the if / else is the duel.',
      ],
      note: 'No popping really happens: we only add up what the pops would cost.',
      scene: {
        kind: 'code',
        code: 'func minCost(colors string, neededTime []int) int {\n\tif len(colors) == 0 {\n\t\treturn 0\n\t}\n\tcost := 0\n\tkeep := neededTime[0]\n\tfor index := 1; index < len(colors); index++ {\n\t\tif colors[index] != colors[index-1] {\n\t\t\tkeep = neededTime[index]\n\t\t\tcontinue\n\t\t}\n\t\tif neededTime[index] < keep {\n\t\t\tcost += neededTime[index]\n\t\t} else {\n\t\t\tcost += keep\n\t\t\tkeep = neededTime[index]\n\t\t}\n\t}\n\treturn cost\n}\n',
        notes: [
          {
            match: 'if len(colors) == 0',
            note: 'no balloons: nothing to pay',
            tone: 'purple',
            role: 'guard',
            why: 'neededTime[0] below would crash on an empty rope.',
          },
          {
            match: 'return 0',
            note: 'zero cost',
            tone: 'purple',
            role: 'result',
            why: 'Nothing to pop.',
          },
          {
            match: 'cost := 0',
            note: 'time paid so far',
            tone: 'red',
            role: 'setup',
            why: 'Adds up the time of every popped balloon.',
          },
          {
            match: 'keep := neededTime[0]',
            note: 'balloon 0 is the first keeper',
            tone: 'green',
            role: 'setup',
            why: 'Instead of a run’s total and its max, only the current keeper’s time is remembered.',
          },
          {
            match: 'for index := 1; index < len(colors); index++',
            note: 'finger i walks the rope',
            tone: 'blue',
            role: 'loop',
            why: 'Each balloon is compared once with the keeper just before it, so one pass is enough.',
          },
          {
            match: 'if colors[index] != colors[index-1]',
            note: 'new colour: a new run, no duel',
            tone: 'blue',
            role: 'compare',
            why: 'Different neighbours are already fine; nothing needs popping.',
          },
          {
            match: 'keep = neededTime[index]',
            note: 'this balloon is the keeper',
            tone: 'green',
            role: 'update',
            why: 'The first balloon of a new run is its keeper until a slower one shows up.',
          },
          {
            match: 'continue',
            note: 'skip the duel',
            tone: 'blue',
            role: 'guard',
            why: 'No same-colour neighbour, so there is nothing to compare.',
          },
          {
            match: 'if neededTime[index] < keep',
            note: 'duel: is the newcomer cheaper?',
            tone: 'orange',
            role: 'compare',
            why: 'Two same-colour balloons in a row: one must go, and the cheaper one is popped.',
          },
          {
            match: 'cost += neededTime[index]',
            note: 'yes: pop the newcomer',
            tone: 'red',
            role: 'update',
            why: 'b(2) and b(3) are cheaper than keeper b(4), so both get popped: cost 2, then 5.',
          },
          {
            match: 'cost += keep',
            note: 'no: pop the old keeper',
            tone: 'red',
            role: 'update',
            why: 'a(6) beats keeper a(2), so the keeper is popped: cost 7.',
          },
          {
            match: 'keep = neededTime[index]',
            note: 'the slower newcomer stays',
            tone: 'green',
            role: 'update',
            why: 'The winner of each duel stays to face the next same-colour balloon.',
          },
          {
            match: 'return cost',
            note: 'total popping time: 7',
            tone: 'pink',
            role: 'result',
            why: '7: balloons 2, 3 and 5 popped, the same ones as the main way.',
          },
        ],
        cost: {
          time: 'one walk along the rope → O(n)',
          space: 'just cost and keep → O(1)',
        },
      },
    },
  ],
};

export default spec;
