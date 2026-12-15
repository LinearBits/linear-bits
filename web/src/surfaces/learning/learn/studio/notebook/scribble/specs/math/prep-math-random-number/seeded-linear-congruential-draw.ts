import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: randomNumber(6, 1, 42) → 6.
 * Instrumented run of variants/seeded-linear-congruential-draw.go (the Python port agrees):
 *   ends 6, 1 → swapped to min 1, max 6 → span 6
 *   threshold = (0 − 6) % 6 in uint64 = 2^64 % 6 = 4
 *   state = 42 → one stir: 42 × 6364136223846793005 + 1442695040888963407 (mod 2^64)
 *         = 10481999410520546993 ≥ 4 → keep → state % 6 = 5 → 1 + 5 = 6
 * Seeds 1..8, same ends, run: this way 5 2 1 4 1 6 3 6; the main way (math/rand) 6 5 5 2 1 1 3 5.
 * Seeds 1..600, run: faces 1..6 came up 99, 99, 99, 102, 102, 99 times.
 * The 8-state picture is a shrunken model of the cut: the same formula with 2^3 in place of
 * 2^64 gives (8 − 6) % 6 = 2, so states 0 and 1 are dropped and 2..7 % 6 hit each box once.
 * a % 4 = 1 and c is odd (checked), so the 64-bit state visits every value before repeating.
 */

const faces = [1, 2, 3, 4, 5, 6];

const spec: ScribbleSpec = {
  itemId: 'prep-math-random-number',
  solution: {
    approachId: 'seeded-linear-congruential-draw',
    label: 'Seeded linear-congruential draw',
    file: 'variants/seeded-linear-congruential-draw.go',
  },
  title: 'Random number from a home-made recipe',
  kicker: 'Stir one big number from the seed, throw away the unfair stirs, read the die',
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
        footer: 'This time: our own number recipe, stirred from the seed.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Library dice, or a home-made recipe?',
      tone: 'pink',
      body: [
        'The main way hands the seed to Go’s **math/rand** and asks Intn for a box.',
        'This way writes its own tiny generator: a [[green|linear-congruential]] recipe that stirs one 64-bit number. It is just as repeatable, but it is a different recipe, so a seed can land on a different face than the main way gives.',
      ],
      note: 'O(1) expected: a stir is thrown away only 4 times in about 18 billion billion, so a second stir almost never happens.',
      scene: {
        kind: 'cards',
        headline: 'Two seeded dice',
        cards: [
          {
            title: 'Library dice',
            lines: ['rand.NewSource(seed)', 'rng.Intn(size)', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'dice',
          },
          {
            title: 'Own recipe',
            lines: ['state × a + c', 'skip the unfair states', 'state % size'],
            value: 'O(1)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the home-made recipe.',
      },
    },
    {
      id: 'order',
      label: 'Fix the order',
      title: 'Put the ends the right way round',
      tone: 'orange',
      body: [
        'The ends can arrive in either order. If the first is bigger, **swap** them, so min is the small end and max the big end.',
        'Here 6 > 1, so they swap: [[orange|min = 1, max = 6]]. Counting both ends, that is 6 − 1 + 1 = **6** faces.',
      ],
      note: 'span is the number of faces. The roll will be a box from 0 to span − 1, shifted up by min.',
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
            hint: '6 > 1, so swap them. Now min = 1 and max = 6: span = 6 faces.',
            values: [[1, 6]],
            hops: [{ from: 0, to: 1, tone: 'orange', label: 'swap', both: true }],
            pointers: [
              { at: 0, label: 'min', tone: 'orange' },
              { at: 1, label: 'max', tone: 'blue' },
            ],
            board: [{ label: 'span', value: '6 − 1 + 1 = 6', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'recipe',
      label: 'The recipe',
      title: 'One stir of the number recipe',
      tone: 'blue',
      body: [
        'The generator keeps one big number, the **state**, which starts as the seed. Each stir multiplies it by a fixed number a, adds a fixed number c, and keeps only the last 64 bits, like a car’s mileage counter rolling over.',
        'Same seed, same stirs, same numbers: that is what makes it [[green|repeatable]].',
      ],
      note: 'a and c are chosen so the state visits every 64-bit value before it ever repeats.',
      scene: {
        kind: 'growth',
        headline: 'One stir from seed 42',
        rows: [
          { left: 'state', right: '42 (the seed)' },
          { left: '× a', right: '× 6364136223846793005' },
          { left: '+ c', right: '+ 1442695040888963407' },
          { left: 'new state', right: '10481999410520546993' },
        ],
        mood: 'happy',
        footer: 'Only the last 64 bits are kept. Same seed, same new state.',
      },
    },
    {
      id: 'cut',
      label: 'The fair cut',
      title: 'Why some states get thrown away',
      tone: 'red',
      body: [
        'state % 6 turns the state into a box from 0 to 5. But if the number of possible states does not split evenly into 6, a few boxes get one extra state, and those faces win slightly more often.',
        'So the code throws away the lowest few states, below the [[red|threshold]], and stirs again if it ever lands on one.',
      ],
      note: 'This is a shrunken model with 8 states. The real state has 2^64 values, and 2^64 % 6 = 4, so only states 0 to 3 are thrown away.',
      scene: {
        kind: 'array',
        headline: 'A tiny 8-state model of the cut',
        showIndex: false,
        rows: [
          { label: 'state', values: [0, 1, 2, 3, 4, 5, 6, 7] },
          { label: 'state % 6', values: [0, 1, 2, 3, 4, 5, 0, 1] },
        ],
        frames: [
          {
            hint: 'Pretend the state had only 8 values. Boxes 0 and 1 each come up twice: unfair.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 6, to: 7, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'threshold = (8 − 6) % 6 = 2. Throw away states 0 and 1: every box is left once.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, to: 7, tone: 'green', style: 'done' },
            ],
            say: { text: 'six states left, one per box: fair', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'roll',
      label: 'Roll with seed 42',
      title: 'One seeded roll, step by step',
      tone: 'green',
      body: [
        'threshold is (0 − span) % span. In 64-bit maths 0 − 6 wraps round to 2^64 − 6, whose remainder by 6 is the same as 2^64’s: [[red|4]].',
        'Seed 42 stirs once to 10481999410520546993. That is not below 4, so it is kept: its remainder by 6 is **5**, and 1 + 5 = [[green|6]].',
      ],
      note: 'From a real run of this code. Seed 42 happens to roll 6 with the main way too.',
      scene: {
        kind: 'array',
        headline: 'randomNumber(6, 1, 42)',
        rows: [{ label: 'faces', values: faces }],
        frames: [
          {
            hint: 'min = 1, span = 6: boxes 0 to 5 hold faces 1 to 6. The threshold is 4.',
            marks: [{ from: 0, to: 5, tone: 'purple', style: 'bracket' }],
            board: [
              { label: 'span', value: '6' },
              { label: 'threshold', value: '2^64 % 6 = 4', tone: 'red' },
            ],
          },
          {
            hint: 'One stir from seed 42 gives a new state.',
            marks: [{ from: 0, to: 5, tone: 'purple', style: 'bracket' }],
            board: [
              { label: 'seed', value: '42', tone: 'blue' },
              { label: 'state', value: '10481999410520546993' },
            ],
          },
          {
            hint: 'state ≥ 4, so keep it. state % 6 = 5: box 5.',
            pointers: [{ at: 5, label: 'box', tone: 'green' }],
            marks: [{ from: 5, tone: 'green', style: 'ring' }],
            board: [
              { label: 'kept?', value: 'yes, ≥ 4', tone: 'green' },
              { label: 'state % 6', value: '5' },
            ],
          },
          {
            hint: 'Shift the box up by min: 1 + 5 = 6. The die shows 6.',
            pointers: [{ at: 5, label: 'roll', tone: 'pink' }],
            marks: [{ from: 5, tone: 'pink', style: 'ring' }],
            board: [{ label: 'roll', value: '1 + 5 = 6', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'seeds',
      label: 'Other seeds',
      title: 'Different recipe, different rolls',
      tone: 'orange',
      body: [
        'Seeds 1 to 8, with the same ends 6 and 1, roll 5, 2, 1, 4, 1, 6, 3, 6 here. Rerun any of them and you get the **same** roll again.',
        'The main way’s library dice give other rolls for most of these seeds. Both are [[green|repeatable]]; they just follow different recipes.',
      ],
      note: 'Real runs. Seeds 1 to 600 rolled faces 1 to 6 this many times: 99, 99, 99, 102, 102, 99.',
      scene: {
        kind: 'array',
        headline: 'Same ends, eight seeds, two recipes',
        showIndex: false,
        rows: [
          { label: 'seed', values: [1, 2, 3, 4, 5, 6, 7, 8] },
          { label: 'this way', values: [5, 2, 1, 4, 1, 6, 3, 6] },
          { label: 'main way', values: [6, 5, 5, 2, 1, 1, 3, 5] },
        ],
        frames: [
          {
            hint: 'Each seed gives its own roll from the recipe, and the same one every time.',
            marks: [{ row: 1, from: 0, to: 7, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Only seeds 5 and 7 roll the same face both ways.',
            marks: [
              { row: 1, from: 0, to: 7, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'ring' },
              { row: 2, from: 4, tone: 'blue', style: 'ring' },
              { row: 1, from: 6, tone: 'blue', style: 'ring' },
              { row: 2, from: 6, tone: 'blue', style: 'ring' },
            ],
            say: { text: 'a seed means "replay", not "same face as math/rand"', tone: 'orange' },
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
        'With ends 6 and 1 and seed 42, the home-made die shows [[pink|6]]. Run it again with the same inputs and you get 6 again.',
        'Change the seed and you may get any face from 1 to 6, each equally likely.',
      ],
      note: 'Answer for (6, 1, 42): 6. Other seeds give other faces.',
      scene: {
        kind: 'array',
        headline: 'randomNumber(6, 1, 42) = 6',
        rows: [{ label: 'faces', values: faces }],
        frames: [
          {
            hint: 'Seed 42 stirs to a state whose remainder by 6 is 5: face 6.',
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
        'randomNumber fixes the ends and counts the faces. unbiasedRandomOffset is the recipe: work out the threshold, stir until the state is fair, then take its remainder.',
      ],
      note: 'uint64 maths wraps round by itself, so “keep the last 64 bits” needs no extra code.',
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc randomNumber(minVal int, maxVal int, seed int64) int {\n\tif minVal > maxVal {\n\t\tminVal, maxVal = maxVal, minVal\n\t}\n\tspan := uint64(maxVal-minVal) + 1\n\toffset := int(unbiasedRandomOffset(seed, span))\n\treturn minVal + offset\n}\n\nfunc unbiasedRandomOffset(seed int64, span uint64) uint64 {\n\tstate := uint64(seed)\n\tthreshold := (uint64(0) - span) % span\n\tfor {\n\t\tstate = state*6364136223846793005 + 1442695040888963407\n\t\tif state >= threshold {\n\t\t\treturn state % span\n\t\t}\n\t}\n}',
        notes: [
          {
            match: 'if minVal > maxVal',
            note: 'ends backwards? swap them',
            tone: 'orange',
            role: 'guard',
            why: '(6, 1) and (1, 6) name the same die, so the ends are put in order first.',
          },
          {
            match: 'minVal, maxVal = maxVal, minVal',
            note: 'now min 1, max 6',
            tone: 'orange',
            role: 'move',
            why: 'With min below max, the face count below is never negative.',
          },
          {
            match: 'span := uint64(maxVal-minVal) + 1',
            note: 'count the faces, both ends in: 6',
            tone: 'purple',
            role: 'setup',
            why: 'Both 1 and 6 can come up, so the die has 6 − 1 + 1 = 6 faces.',
          },
          {
            match: 'offset := int(unbiasedRandomOffset(seed, span))',
            note: 'a fair box from 0 to 5',
            tone: 'blue',
            role: 'recurse',
            why: 'The home-made recipe replaces math/rand, so the same seed gives the same roll in any language.',
          },
          {
            match: 'return minVal + offset',
            note: 'shift the box up by min',
            tone: 'pink',
            role: 'result',
            why: 'Box 5 shifted up by 1 is face 6.',
          },
          {
            match: 'state := uint64(seed)',
            note: 'the state starts as the seed',
            tone: 'blue',
            role: 'setup',
            why: 'Seed 42 always starts the recipe in the same place.',
          },
          {
            match: 'threshold := (uint64(0) - span) % span',
            note: '2^64 % span: the unfair low states',
            tone: 'red',
            role: 'setup',
            why: '2^64 % 6 = 4, so states 0 to 3 would favour some faces; they are thrown away.',
          },
          {
            match: 'for {',
            note: 'stir until the state is fair',
            tone: 'blue',
            role: 'loop',
            why: 'A second stir happens about 4 times in 18 billion billion, so this is O(1) expected.',
          },
          {
            match: 'state = state*6364136223846793005 + 1442695040888963407',
            note: 'one stir: × a + c, keep 64 bits',
            tone: 'blue',
            role: 'update',
            why: 'uint64 wraps round by itself; this a and c visit every 64-bit value before repeating.',
          },
          {
            match: 'if state >= threshold',
            note: 'a fair state? keep it',
            tone: 'green',
            role: 'compare',
            why: '10481999410520546993 is far above 4, so seed 42 keeps its first stir.',
          },
          {
            match: 'return state % span',
            note: 'its remainder is the box',
            tone: 'green',
            role: 'result',
            why: 'Fair states split evenly over 6 boxes; this one gives 5.',
          },
        ],
        cost: {
          time: 'one stir, almost never a second → O(1) expected',
          space: 'one 64-bit state → O(1)',
        },
      },
    },
  ],
};

export default spec;
