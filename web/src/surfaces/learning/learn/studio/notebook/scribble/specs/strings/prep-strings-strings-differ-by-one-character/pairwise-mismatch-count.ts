import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: dict = ["abcd", "acbd", "aacd"] → true (abcd and aacd differ only at index 1).
 * Trace of the pairwise mismatch count (Go, instrumented):
 *   pair 0,1 (abcd vs acbd): index 0 a=a; index 1 b≠c → 1; index 2 c≠b → 2 > 1 → break.
 *            differences = 2, not 1.
 *   pair 0,2 (abcd vs aacd): index 0 a=a; index 1 b≠a → 1; index 2 c=c; index 3 d=d.
 *            differences = 1 → return true. Pair 1,2 is never compared.
 * Pair counts are n(n − 1)/2: 3 tags → 3, 100 → 4,950, 10,000 → 49,995,000.
 */

const w0 = ['a', 'b', 'c', 'd'];
const w1 = ['a', 'c', 'b', 'd'];
const w2 = ['a', 'a', 'c', 'd'];
const tags = ['abcd', 'acbd', 'aacd'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-strings-differ-by-one-character',
  solution: {
    approachId: 'pairwise-mismatch-count',
    label: 'Pairwise mismatch count',
    file: 'variants/pairwise-mismatch-count.go',
  },
  title: 'Differ by One by comparing every pair',
  kicker: 'Line up two name tags, count the spots that differ, and stop at the second',
  steps: [
    {
      id: 'story',
      label: 'The name tags',
      title: 'Are two tags almost the same?',
      tone: 'teal',
      body: [
        'Three name tags lie on a table: **abcd**, **acbd** and **aacd**. Every tag has the same number of letters.',
        'Is there a pair that differs in [[pink|exactly one spot]], with every other letter in the same place? Answer true or false.',
      ],
      note: '“Spot” means the same position in both tags: letter 1 against letter 1, letter 2 against letter 2…',
      scene: {
        kind: 'story',
        headline: 'Two tags, only one letter apart?',
        props: [
          { icon: 'ticket', label: 'abcd', sub: 'tag 0', tone: 'blue' },
          { icon: 'ticket', label: 'acbd', sub: 'tag 1', tone: 'orange' },
          { icon: 'ticket', label: 'aacd', sub: 'tag 2', tone: 'purple' },
          { icon: 'magnifier', label: 'true or false', sub: 'one spot apart?', tone: 'pink' },
        ],
        footer: 'This time: line up every pair and count the differences.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A sticker trick, or every pair?',
      tone: 'pink',
      body: [
        'The main way covers one spot on every tag with a * sticker and looks for a repeat in a seen set.',
        'This way is the plain one: take [[green|every pair]] of tags and count the spots where they differ. It stores nothing extra, but with many tags the number of pairs explodes.',
      ],
      note: 'For a few short tags it is quick and simple. For thousands of tags the sticker trick wins.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to hunt for near-twins',
        cards: [
          {
            title: 'Cover a spot',
            lines: ['hide one spot with a *', 'look for a repeat', 'a seen set: O(n·L) space'],
            value: 'O(n·L²)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Every pair',
            lines: ['line up two tags', 'count spots that differ', 'nothing extra to store'],
            value: 'O(n²·L)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'n = number of tags, L = letters per tag.',
      },
    },
    {
      id: 'pairs',
      label: 'Every pair once',
      title: 'Each tag meets every tag after it',
      tone: 'purple',
      body: [
        'Pick a [[blue|first]] tag, then pair it with every tag **after** it. Tag 0 meets tags 1 and 2; tag 1 meets tag 2.',
        'Pairs with an earlier tag were already checked, so no pair is ever compared twice.',
      ],
      note: 'For each pair, count the spots that differ: exactly 1 means near-twins.',
      scene: {
        kind: 'grid',
        headline: 'The pairs to compare',
        rowLabels: tags,
        colLabels: tags,
        cells: [
          ['—', '?', '?'],
          ['', '—', '?'],
          ['', '', '—'],
        ],
        frames: [
          {
            hint: 'Each ? is one pair. Three tags make three pairs.',
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
            ],
          },
          {
            hint: 'The order: first = 0 with second = 1, then 2. Then first = 1 with second = 2.',
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
            ],
            path: {
              cells: [
                [0, 1],
                [0, 2],
                [1, 2],
              ],
              tone: 'purple',
            },
            say: { text: 'a tag never meets itself or an earlier tag', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count the spots',
      title: 'Line up two tags, spot by spot',
      tone: 'blue',
      body: [
        'For each pair, start [[purple|differences]] at 0 and compare the tags spot by spot. A spot that differs adds 1.',
        'A **second** difference ends the pair early: it can never be a near-twin now. Exactly 1 at the end? Answer **true**.',
      ],
      note: 'The tag not in the pair is greyed out.',
      scene: {
        kind: 'array',
        headline: 'Three tags, one pair at a time',
        rows: [
          { label: 'tag 0', values: w0 },
          { label: 'tag 1', values: w1 },
          { label: 'tag 2', values: w2 },
        ],
        frames: [
          {
            hint: 'Start: first = 0, second = 1. abcd against acbd, differences = 0.',
            marks: [{ row: 2, from: 0, to: 3, tone: 'faint', style: 'fill' }],
            board: [
              { label: 'pair', value: '0 vs 1', tone: 'blue' },
              { label: 'differences', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 0: a against a. Same.',
            pointers: [{ row: 2, at: 0, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 2, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pair', value: '0 vs 1', tone: 'blue' },
              { label: 'differences', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1: b against c. Different! differences = 1.',
            pointers: [{ row: 2, at: 1, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 2, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 vs 1', tone: 'blue' },
              { label: 'differences', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2: c against b. Different again: differences = 2, more than 1. Stop this pair.',
            pointers: [{ row: 2, at: 2, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 2, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 1, to: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 vs 1', tone: 'blue' },
              { label: 'differences', value: '2', tone: 'red' },
            ],
            say: { text: 'spot 3 is never checked: this pair is out', tone: 'red' },
          },
          {
            hint: 'Next pair: first = 0, second = 2. abcd against aacd, differences back to 0.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' }],
            board: [
              { label: 'pair', value: '0 vs 2', tone: 'blue' },
              { label: 'differences', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 0: a against a. Same.',
            pointers: [{ row: 2, at: 0, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 0, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pair', value: '0 vs 2', tone: 'blue' },
              { label: 'differences', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1: b against a. Different: differences = 1.',
            pointers: [{ row: 2, at: 1, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 2, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'pair', value: '0 vs 2', tone: 'blue' },
              { label: 'differences', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2: c against c. Same.',
            pointers: [{ row: 2, at: 2, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 2, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
              { row: 2, from: 2, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pair', value: '0 vs 2', tone: 'blue' },
              { label: 'differences', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 3: d against d. Same. The pair ends with exactly 1 difference: return true.',
            pointers: [{ row: 2, at: 3, label: 'spot', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 2, from: 1, tone: 'pink', style: 'ring' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'done' },
              { row: 2, from: 2, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pair', value: '0 vs 2', tone: 'blue' },
              { label: 'differences', value: '1', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'stop right away: pair 1 vs 2 is never needed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'abcd and aacd are near-twins',
      tone: 'pink',
      body: [
        'Read the pair table: abcd vs acbd differed in **2** spots, abcd vs aacd in exactly [[pink|1]]. That second pair is the near-twin, so the answer is true.',
        'acbd vs aacd was never compared: the loops returned as soon as the answer was known.',
      ],
      note: 'Answer: true.',
      scene: {
        kind: 'grid',
        headline: 'Spots that differ, per pair',
        rowLabels: tags,
        colLabels: tags,
        cells: [
          ['—', 2, 1],
          ['', '—', 'skip'],
          ['', '', '—'],
        ],
        frames: [
          {
            hint: 'Pair 0 vs 1: 2 spots. Pair 0 vs 2: 1 spot, near-twins! Pair 1 vs 2: skipped.',
            marks: [
              { r: 0, c: 1, tone: 'red', style: 'cross' },
              { r: 0, c: 2, tone: 'green', style: 'ring' },
              { r: 1, c: 2, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'near-twins', value: 'abcd, aacd', tone: 'pink' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many pairs',
      title: 'Pairs pile up fast',
      tone: 'orange',
      body: [
        'n tags make n × (n − 1) / 2 pairs. Three tags are 3 pairs, but **10,000** tags are almost 50 million, and each pair can cost up to L letter checks.',
        'The sticker trick looks at each tag once per spot, L times, never once per other tag. So it wins when there are many tags.',
      ],
      note: 'Stopping at the second difference helps, but a near-miss pair still costs nearly L checks.',
      scene: {
        kind: 'growth',
        headline: 'Pairs to compare as the tags pile up',
        rows: [
          { left: '3 tags', right: '3 pairs' },
          { left: '100 tags', right: '4,950 pairs' },
          { left: '10,000 tags', right: '49,995,000 pairs' },
        ],
        mood: 'worried',
        footer: 'In exchange, this way needs no extra memory at all.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'first and second pick the pair, index walks the spots, and differences is the count. The break is the early stop at a second difference.',
      ],
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc differByOne(dict []string) bool {\n\tfor first := 0; first < len(dict); first++ {\n\t\tfor second := first + 1; second < len(dict); second++ {\n\t\t\tif len(dict[first]) != len(dict[second]) {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tdifferences := 0\n\t\t\tfor index := 0; index < len(dict[first]); index++ {\n\t\t\t\tif dict[first][index] != dict[second][index] {\n\t\t\t\t\tdifferences++\n\t\t\t\t\tif differences > 1 {\n\t\t\t\t\t\tbreak\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t\tif differences == 1 {\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t}\n\treturn false\n}',
        notes: [
          {
            match: 'for first := 0; first < len(dict); first++',
            note: 'pick the first tag of the pair',
            tone: 'blue',
            role: 'loop',
            why: 'No hashing: every pair of tags is compared directly, n(n − 1)/2 pairs in all.',
          },
          {
            match: 'for second := first + 1; second < len(dict); second++',
            note: 'pair it with every later tag',
            tone: 'blue',
            role: 'loop',
            why: 'Starting at first + 1 checks each pair once, never a tag with itself.',
          },
          {
            match: 'if len(dict[first]) != len(dict[second])',
            note: 'different lengths: skip this pair',
            tone: 'teal',
            role: 'guard',
            why: 'Changing one letter never changes the length.',
          },
          {
            match: 'continue',
            note: 'next pair',
            tone: 'teal',
            role: 'guard',
            why: 'This pair can never differ by exactly one letter.',
          },
          {
            match: 'differences := 0',
            note: 'a fresh count for this pair',
            tone: 'purple',
            role: 'setup',
            why: 'Counts the spots where the two tags disagree.',
          },
          {
            match: 'for index := 0; index < len(dict[first]); index++',
            note: 'compare spot by spot',
            tone: 'purple',
            role: 'loop',
            why: 'Same spots are compared: abcd and aacd only differ at index 1.',
          },
          {
            match: 'if dict[first][index] != dict[second][index]',
            note: 'this spot differs: count it',
            tone: 'red',
            role: 'compare',
            why: 'b ≠ c at index 1 of the first pair.',
          },
          {
            match: 'differences++',
            note: 'one more difference',
            tone: 'red',
            role: 'update',
            why: 'The pair is still a candidate while this is at most 1.',
          },
          {
            match: 'if differences > 1',
            note: 'a second difference: stop early',
            tone: 'red',
            role: 'compare',
            why: 'abcd vs acbd hits 2 at index 2, so index 3 is never read.',
          },
          {
            match: 'break',
            note: 'give up on this pair',
            tone: 'red',
            role: 'guard',
            why: 'Saves time on pairs that are clearly too different.',
          },
          {
            match: 'if differences == 1',
            note: 'exactly one: near-twins!',
            tone: 'green',
            role: 'compare',
            why: 'Exactly one, not zero: identical tags do not count.',
          },
          {
            match: 'return true',
            note: 'found: stop everything',
            tone: 'green',
            role: 'result',
            why: 'One pair is enough; pair 1,2 is never compared.',
          },
          {
            match: 'return false',
            note: 'no pair is one letter apart',
            tone: 'purple',
            role: 'result',
            why: 'Every pair was checked and none differed by exactly one letter.',
          },
        ],
        cost: {
          time: 'n(n − 1)/2 pairs × up to L spots → O(n²·L)',
          space: 'just a few counters → O(1) beyond the input',
        },
      },
    },
  ],
};

export default spec;
