import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abcdefg" → "badcfeg".
 * Trace from the catalog solution:
 *   i=0 swap → bacdefg; i=2 swap → badcefg; i=4 swap → badcfeg;
 *   i=6: i+1 = 7 is not < 7 → stop; g has no partner and stays.
 * Trap, also run: swapping every neighbour with step 1 (i = 0..5) gives "bcdefga".
 * Edge cases run: "" → "", "a" → "a", "ab" → "ba", "abcdef" → "badcfe".
 */

const s0 = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const s1 = ['b', 'a', 'c', 'd', 'e', 'f', 'g'];
const s2 = ['b', 'a', 'd', 'c', 'e', 'f', 'g'];
const s3 = ['b', 'a', 'd', 'c', 'f', 'e', 'g'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-swap-even-odd',
  title: 'How Swap Even Odd works',
  kicker: 'Seven dancers in a line, partners swap places, and one dances alone',
  steps: [
    {
      id: 'story',
      label: 'The dance line',
      title: 'Partners, swap places!',
      tone: 'teal',
      body: [
        'Seven dancers stand in a line, wearing letters **a b c d e f g**. They dance in pairs: the first two, the next two, and so on.',
        'When the music says “swap!”, each pair trades places. The last dancer, [[orange|g]], has no partner and stays still. What does the line read now?',
      ],
      note: 'Pairs are spots 0 and 1, 2 and 3, 4 and 5: an even spot and the odd spot after it.',
      scene: {
        kind: 'story',
        headline: 'abcdefg after every pair swaps?',
        props: [
          {
            icon: 'person',
            label: 'Seven dancers',
            sub: 'a b c d e f g',
            tone: 'blue',
            badge: '7',
          },
          { icon: 'puzzle', label: 'Pairs swap', sub: 'ab cd ef', tone: 'purple' },
          { icon: 'person', label: 'g stays', sub: 'no partner', tone: 'orange' },
        ],
        arrows: [{ from: 0, to: 1, label: 'pair up', tone: 'faint', dashed: true }],
        footer: 'Only partners swap. Nobody else moves.',
      },
    },
    {
      id: 'trap',
      label: 'Step 1 or step 2?',
      title: 'Swapping every neighbour goes wrong',
      tone: 'red',
      body: [
        'A tempting loop: for every spot i, swap i with i + 1. But then dancer a gets swapped again and again, and slides all the way to the end: **bcdefga**.',
        'Each dancer must swap **once**, with its own partner. So jump i by [[green|2]], from pair to pair.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two loops over abcdefg',
        cards: [
          {
            title: 'i goes up by 1',
            lines: ['swap 0-1, 1-2, 2-3 …', 'a keeps sliding right', 'pairs get mixed up'],
            value: 'bcdefga ✗',
            tone: 'red',
          },
          {
            title: 'i goes up by 2',
            lines: ['swap 0-1, 2-3, 4-5', 'each dancer swaps once', 'g is left alone'],
            value: 'badcfeg ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Both loops were run on abcdefg.',
      },
    },
    {
      id: 'pairs',
      label: 'Find the pairs',
      title: 'Pairs start at even spots',
      tone: 'purple',
      body: [
        'Bracket the pairs: spots 0–1, 2–3 and 4–5. Spot 6 is left over, because there is no spot 7.',
        'A pair starting at i is real only if [[blue|i + 1]] is still inside the line. That is the loop’s stop rule.',
      ],
      scene: {
        kind: 'array',
        headline: 'Three pairs and one left over',
        rows: [{ label: 'line', values: s0 }],
        frames: [
          {
            hint: 'Pairs at 0–1, 2–3, 4–5. At i = 6, i + 1 = 7 is past the end.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, to: 3, tone: 'purple', style: 'bracket' },
              { from: 4, to: 5, tone: 'pink', style: 'bracket' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            pointers: [{ at: 7, label: 'i+1', tone: 'red' }],
            board: [
              { label: 'pairs', value: '3' },
              { label: 'alone', value: 'g', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Swap pair by pair',
      title: 'Hop i two spots at a time',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] starts at 0. Swap the dancers at i and i + 1, then hop i forward by 2. Stop when i + 1 falls off the end.',
      ],
      note: 'The swap happens right inside the line, so no second line is needed.',
      scene: {
        kind: 'array',
        headline: 'The dance line, swapping in place',
        rows: [{ label: 'line', values: s0 }],
        frames: [
          {
            hint: 'Start: abcdefg. i = 0.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            board: [{ label: 'line', value: 'abcdefg' }],
          },
          {
            hint: 'i = 0: swap a and b. The line reads bacdefg.',
            values: [s1],
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            hops: [{ from: 0, to: 1, tone: 'blue', both: true }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [{ label: 'line', value: 'bacdefg' }],
          },
          {
            hint: 'i = 2: swap c and d. The line reads badcefg.',
            values: [s2],
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            hops: [{ from: 2, to: 3, tone: 'purple', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, to: 3, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'line', value: 'badcefg' }],
          },
          {
            hint: 'i = 4: swap e and f. The line reads badcfeg.',
            values: [s3],
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            hops: [{ from: 4, to: 5, tone: 'pink', both: true }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'line', value: 'badcfeg' }],
          },
          {
            hint: 'i = 6: i + 1 = 7 is past the end. Stop. g stays where it is.',
            pointers: [
              { at: 6, label: 'i', tone: 'blue' },
              { at: 7, label: 'i+1', tone: 'red' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'line', value: 'badcfeg', tone: 'green' },
              { label: 'swaps', value: '3' },
            ],
            say: { text: 'no partner for g, so no swap', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The line reads badcfeg',
      tone: 'pink',
      body: [
        'ab became **ba**, cd became **dc**, ef became **fe**, and g stayed put. Read left to right: badcfeg.',
      ],
      note: 'Answer: "badcfeg".',
      scene: {
        kind: 'array',
        headline: 'Before and after',
        rows: [
          { label: 'before', values: s0 },
          { label: 'after', values: s3 },
        ],
        frames: [
          {
            hint: 'Each dancer crossed to its partner’s spot. g did not move.',
            links: [
              { from: [0, 0], to: [1, 1], tone: 'blue' },
              { from: [0, 1], to: [1, 0], tone: 'blue' },
              { from: [0, 2], to: [1, 3], tone: 'purple' },
              { from: [0, 3], to: [1, 2], tone: 'purple' },
              { from: [0, 4], to: [1, 5], tone: 'pink' },
              { from: [0, 5], to: [1, 4], tone: 'pink' },
              { from: [0, 6], to: [1, 6], tone: 'orange' },
            ],
            board: [{ label: 'answer', value: 'badcfeg', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Short lines',
      title: 'Tiny lines, same rule',
      tone: 'orange',
      body: [
        'An **empty** line has no pairs, and a line of one dancer has nobody to swap with: both come back unchanged.',
        'An **even** length, like abcdef, has no one left over: every dancer swaps, giving badcfe.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Each one run through the solution',
        cards: [
          {
            title: '"a"',
            lines: ['i + 1 = 1 is past', 'the end: no swap'],
            value: 'a',
            tone: 'purple',
          },
          {
            title: '"ab"',
            lines: ['one pair', 'one swap'],
            value: 'ba',
            tone: 'blue',
          },
          {
            title: '"abcdef"',
            lines: ['three pairs', 'nobody alone'],
            value: 'badcfe',
            tone: 'green',
          },
        ],
        footer: 'An empty string comes back empty.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'b is the dance line as bytes we can change. The loop hops i by 2 and stops when i + 1 falls off the end. One line swaps the two partners.',
      ],
      scene: {
        kind: 'code',
        code: 'func swapEvenOdd(s string) string {\n\tb := []byte(s)\n\tfor i := 0; i+1 < len(b); i += 2 {\n\t\tb[i], b[i+1] = b[i+1], b[i]\n\t}\n\treturn string(b)\n}\n',
        notes: [
          {
            match: 'b := []byte(s)',
            note: 'a line of dancers we can move',
            tone: 'purple',
            role: 'setup',
            why: 'Go strings cannot change, so the dancers swap inside a byte copy instead.',
          },
          {
            match: 'for i := 0; i+1 < len(b); i += 2 {',
            note: 'stop when the partner is missing',
            tone: 'red',
            role: 'loop',
            why: 'Hopping by [[green|2]] swaps each pair once; step 1 would slide a to the end (bcdefga).',
          },
          {
            match: 'b[i], b[i+1] = b[i+1], b[i]',
            note: 'partners trade places',
            tone: 'blue',
            role: 'move',
            why: 'ab → ba, cd → dc, ef → fe; g at spot 6 has no partner and stays.',
          },
          {
            match: 'return string(b)',
            note: 'read the line back as text',
            tone: 'green',
            role: 'result',
            why: 'The line now reads **badcfeg**.',
          },
        ],
        cost: {
          time: 'one swap per pair → O(n)',
          space: 'one byte copy of the line → O(n)',
        },
      },
    },
  ],
};

export default spec;
