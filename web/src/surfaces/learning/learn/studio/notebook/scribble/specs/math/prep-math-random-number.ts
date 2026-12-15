import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: randomNumber(6, 1, 42) → 6.
 * Run of the Go reference (math/rand, NewSource(42)); the catalog Python port agrees:
 *   ends 6, 1 → swapped to min 1, max 6 → size 6 − 1 + 1 = 6
 *   rng.Intn(6) = 5 → 1 + 5 = 6
 * Other seeds with the same ends (6, 1): seeds 1..8 → 6 5 5 2 1 1 3 5.
 * Seeds 1..600 → faces 1..6 came up 96, 113, 119, 95, 86, 91 times.
 * Real runs vary: this one seeded run is only an example; a different seed may give
 * a different pick, and only the same seed repeats it.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-math-random-number',
  title: 'How Random number works',
  kicker: 'A fair die for a board game, with a seed that lets you replay every roll',
  steps: [
    {
      id: 'story',
      label: 'Roll the die',
      title: 'Roll a fair die from two numbers',
      tone: 'teal',
      body: [
        'A board game needs a roll from **1 to 6**. You are handed the two ends, but maybe backwards: [[orange|6]] and [[orange|1]]. Plus a [[blue|seed]], 42.',
        'Pick a whole number from 1 to 6, every one equally likely. The same three inputs must always give the same pick.',
      ],
      note: 'The ends are included: both 1 and 6 can come up.',
      scene: {
        kind: 'story',
        headline: 'randomNumber(6, 1, 42) = ?',
        props: [
          { icon: 'scale', label: 'Two ends', sub: '6 and 1', tone: 'orange' },
          { icon: 'key', label: 'Seed', sub: '42', tone: 'blue' },
          { icon: 'dice', label: 'One roll', sub: '1 to 6, fair', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'replayable', tone: 'faint', dashed: true },
        ],
        footer: 'Same ends + same seed → same roll, every time.',
      },
    },
    {
      id: 'why-seed',
      label: 'Why a seed?',
      title: 'A seed makes randomness repeatable',
      tone: 'pink',
      body: [
        'A computer’s random numbers come from a recipe that starts at a **seed**. Start from the same seed and you get the same numbers, in the same order.',
        'Without a fixed seed, every run rolls differently and nobody can replay or test a game. With one, a roll can be [[green|replayed exactly]].',
      ],
      note: 'Different seeds still give different-looking rolls. That is the random part.',
      scene: {
        kind: 'cards',
        headline: 'Two kinds of dice',
        cards: [
          {
            title: 'No seed',
            lines: ['new roll every run', 'cannot replay it', 'hard to test'],
            value: '?',
            tone: 'orange',
            icon: 'dice',
          },
          {
            title: 'Seeded',
            lines: ['seed 42 → same roll', 'replay any game', 'easy to test'],
            value: 'repeat',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Fix the order',
      title: 'Put the ends the right way round',
      tone: 'orange',
      body: [
        'The ends can arrive in either order. If the first is bigger, **swap** them, so min is the small end and max the big end.',
        'Here 6 > 1, so they swap: [[orange|min = 1, max = 6]].',
      ],
      note: '(1, 6) and (6, 1) mean the same range, so they give the same roll for a seed.',
      scene: {
        kind: 'array',
        headline: 'minVal, maxVal',
        rows: [{ label: 'ends', values: [6, 1] }],
        showIndex: false,
        frames: [
          {
            hint: 'minVal = 6, maxVal = 1: the wrong way round.',
            pointers: [
              { at: 0, label: 'min', tone: 'orange' },
              { at: 1, label: 'max', tone: 'blue' },
            ],
          },
          {
            hint: '6 > 1, so swap them. Now min = 1 and max = 6.',
            values: [[1, 6]],
            hops: [{ from: 0, to: 1, tone: 'orange', label: 'swap', both: true }],
            pointers: [
              { at: 0, label: 'min', tone: 'orange' },
              { at: 1, label: 'max', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'size',
      label: 'Count the faces',
      title: 'Count the faces, both ends included',
      tone: 'purple',
      body: [
        'From 1 to 6 there are 6 − 1 + **1** = 6 faces. The generator’s Intn(6) picks a box number from 0 to 5, each equally likely.',
        'Add min to the box number to get the face. Forget the [[red|+ 1]] and Intn(5) only reaches box 4: you could never roll a 6.',
      ],
      note: 'Intn(n) never returns n itself: it gives 0, 1, …, n − 1.',
      scene: {
        kind: 'array',
        headline: 'Box number + min = face',
        rows: [{ label: 'faces', values: [1, 2, 3, 4, 5, 6] }],
        frames: [
          {
            hint: 'Six faces sit in boxes 0 to 5. Box b holds face 1 + b.',
            marks: [{ from: 0, to: 5, tone: 'purple', style: 'bracket' }],
            board: [
              { label: 'size', value: '6 − 1 + 1 = 6' },
              { label: 'Intn(6)', value: '0 to 5' },
            ],
          },
          {
            hint: 'Without the + 1, size is 5: boxes 0 to 4 only. Face 6 is lost.',
            marks: [
              { from: 0, to: 4, tone: 'faint', style: 'bracket' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'size', value: '6 − 1 = 5', tone: 'red' },
              { label: 'Intn(5)', value: '0 to 4' },
            ],
            say: { text: 'unfair: 6 can never come up', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'roll',
      label: 'Roll with seed 42',
      title: 'One seeded roll',
      tone: 'green',
      body: [
        'Seed 42 starts the generator. Asked for Intn(6), it answers **5**. Then 1 + 5 = [[green|6]].',
        'This is one real run with seed 42. Another seed may land on a different box.',
      ],
      note: 'From a real run of the Go code with seed 42. Other seeds may give other rolls; only the same seed repeats this one.',
      scene: {
        kind: 'array',
        headline: 'randomNumber(6, 1, 42)',
        rows: [{ label: 'faces', values: [1, 2, 3, 4, 5, 6] }],
        frames: [
          {
            hint: 'min = 1, size = 6. Seed 42 starts the generator.',
            marks: [{ from: 0, to: 5, tone: 'purple', style: 'bracket' }],
            board: [
              { label: 'seed', value: '42', tone: 'blue' },
              { label: 'size', value: '6' },
            ],
          },
          {
            hint: 'Intn(6) gives box 5. 1 + 5 = 6.',
            pointers: [{ at: 5, label: 'pick', tone: 'green' }],
            marks: [{ from: 5, tone: 'green', style: 'ring' }],
            board: [
              { label: 'seed', value: '42', tone: 'blue' },
              { label: 'Intn(6)', value: '5' },
              { label: 'roll', value: '1 + 5 = 6', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'seeds',
      label: 'Other seeds',
      title: 'Real runs vary with the seed',
      tone: 'orange',
      body: [
        'Change the seed and the roll can change. Seeds 1 to 8, with the same ends 6 and 1, roll 6, 5, 5, 2, 1, 1, 3, 5.',
        'Rerun any of them and you get the **same** roll again. Random-looking across seeds, repeatable for one seed.',
      ],
      note: 'Real runs of the Go code. Rolls vary from seed to seed (seeds 1 and 42 both happen to give 6).',
      scene: {
        kind: 'array',
        headline: 'Same ends, eight seeds',
        showIndex: false,
        rows: [
          { label: 'seed', values: [1, 2, 3, 4, 5, 6, 7, 8] },
          { label: 'roll', values: [6, 5, 5, 2, 1, 1, 3, 5] },
        ],
        frames: [
          {
            hint: 'Each seed gives its own roll. Seed 4 always rolls a 2.',
            marks: [
              { row: 1, from: 0, to: 7, tone: 'orange', style: 'fill' },
              { row: 0, from: 3, tone: 'blue', style: 'ring' },
              { row: 1, from: 3, tone: 'blue', style: 'ring' },
            ],
            say: { text: 'no pattern across seeds, no change for one seed', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fair',
      label: 'Is it fair?',
      title: 'Six hundred seeds, six fair faces',
      tone: 'teal',
      body: [
        'Roll once with every seed from 1 to 600. A fair die should show each face about 600 / 6 = **100** times.',
        'The counts are 96, 113, 119, 95, 86 and 91: all close to 100, wobbling the way real dice do.',
      ],
      note: 'Counts from real Go runs, seeds 1 to 600, ends 6 and 1. Other seed ranges give other counts that also wobble near 100.',
      scene: {
        kind: 'array',
        headline: 'How often each face came up',
        showIndex: false,
        rows: [
          { label: 'face', values: [1, 2, 3, 4, 5, 6] },
          { label: 'times', values: [96, 113, 119, 95, 86, 91] },
        ],
        frames: [
          {
            hint: 'Every face shows up near 100 times out of 600.',
            marks: [{ row: 1, from: 0, to: 5, tone: 'teal', style: 'fill' }],
            board: [
              { label: 'seeds', value: '1 to 600' },
              { label: 'fair share', value: '100 each' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The roll for seed 42',
      tone: 'pink',
      body: [
        'With ends 6 and 1 and seed 42, the die shows [[pink|6]]. Run it again with the same inputs and you get 6 again.',
        'Change the seed and you may get any face from 1 to 6, each equally likely.',
      ],
      note: 'Answer for (6, 1, 42): 6. Other seeds give other faces.',
      scene: {
        kind: 'array',
        headline: 'randomNumber(6, 1, 42) = 6',
        rows: [{ label: 'faces', values: [1, 2, 3, 4, 5, 6] }],
        frames: [
          {
            hint: 'Seed 42 lands on box 5: face 6.',
            marks: [{ from: 5, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'answer', value: '6', tone: 'pink' },
              { label: 'other seeds', value: 'vary' },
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
        'Make a generator from the seed, swap the ends if needed, then pick a box from 0 to size − 1 and shift it up by min.',
      ],
      note: 'rand.NewSource(seed) always replays the same numbers for the same seed.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"math/rand"\n)\n\nfunc randomNumber(minVal int, maxVal int, seed int64) int {\n\trng := rand.New(rand.NewSource(seed))\n\tif minVal > maxVal {\n\t\tminVal, maxVal = maxVal, minVal\n\t}\n\treturn minVal + rng.Intn(maxVal-minVal+1)\n}\n',
        notes: [
          {
            match: 'rng := rand.New(rand.NewSource(seed))',
            note: 'a generator that replays from the seed',
            tone: 'blue',
            role: 'setup',
            why: 'A fixed seed makes the roll repeatable: seed 42 gives the same face every run.',
          },
          {
            match: 'if minVal > maxVal',
            note: 'ends backwards? swap them',
            tone: 'orange',
            role: 'guard',
            why: 'The ends can arrive as 6 and 1; the size sum below needs the small end first.',
          },
          {
            match: 'minVal, maxVal = maxVal, minVal',
            note: 'now min = 1, max = 6',
            tone: 'orange',
            role: 'move',
            why: 'Swapping both at once puts the ends the right way round.',
          },
          {
            match: 'return minVal + rng.Intn(maxVal-minVal+1)',
            note: 'box 0 to size − 1, plus min',
            tone: 'green',
            role: 'result',
            why: 'The + 1 counts both ends, so all 6 faces can come up; seed 42 picks box 5, and 1 + 5 = [[green|6]].',
          },
        ],
        cost: {
          time: 'seeding plus one pick → O(1)',
          space: 'the generator’s fixed table → O(1)',
        },
      },
    },
  ],
};

export default spec;
