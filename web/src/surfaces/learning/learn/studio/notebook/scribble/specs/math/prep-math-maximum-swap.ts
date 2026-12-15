import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: num = 98368 → 98863.
 * Trace from the catalog solution:
 *   last after each digit: i=0 '9' → last[9]=0 · i=1 '8' → last[8]=1 · i=2 '3' → last[3]=2
 *   · i=3 '6' → last[6]=3 · i=4 '8' → last[8]=4.  final last = [0,0,0,2,0,0,3,0,4,0].
 *   scan: i=0 '9' nothing bigger · i=1 '8' d=9 last 0 not > 1
 *   · i=2 '3' d=9 last 0 no, d=8 last 4 > 2 → swap positions 2 and 4 → 98863.
 *   Other runs: 2736 → 7236, 1993 → 9913, 9973 → 9973 (no swap).
 */

const digits = [9, 8, 3, 6, 8];
const swapped = [9, 8, 8, 6, 3];
const zero = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const lastFinal = [0, 0, 0, 2, 0, 0, 3, 0, 4, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-math-maximum-swap',
  title: 'How Maximum Swap works',
  kicker: 'Five number tiles, one swap allowed, and the biggest number to make',
  steps: [
    {
      id: 'story',
      label: 'The number tiles',
      title: 'One swap to make it bigger',
      tone: 'teal',
      body: [
        'Five wooden tiles spell the number **98368**. You may swap two tiles, **once** (or not at all).',
        'What is the [[green|biggest]] number you can make?',
      ],
      note: 'Swapping two tiles that show the same digit changes nothing.',
      scene: {
        kind: 'story',
        headline: 'Swap two tiles at most once',
        props: [
          { icon: 'puzzle', label: 'Tiles', sub: '9 8 3 6 8', tone: 'orange', badge: '5' },
          { icon: 'key', label: 'One swap', sub: 'any two tiles', tone: 'blue' },
          { icon: 'trophy', label: 'Biggest number', sub: 'as big as possible', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A left digit is worth more than all digits to its right.',
      },
    },
    {
      id: 'rules',
      label: 'Where to swap',
      title: 'Three rules for the best swap',
      tone: 'pink',
      body: [
        'Fix the **leftmost** tile that can get bigger, because the left tiles count the most.',
        'Give it the **biggest** digit from its right. If that digit shows up more than once, take its [[orange|last]] copy, so the smaller digit is pushed as far right as possible.',
      ],
      note: '1993: swapping the 1 with the last 9 gives 9913. With the first 9 it would be only 9193.',
      scene: {
        kind: 'cards',
        headline: 'Small numbers that show each rule',
        cards: [
          {
            title: 'Leftmost',
            lines: ['2736', 'the 2 can grow', 'and it is first'],
            value: '7236',
            tone: 'blue',
          },
          {
            title: 'Biggest',
            lines: ['98368', 'the 3 can grow', 'gets the 8'],
            value: '98863',
            tone: 'green',
          },
          {
            title: 'Last copy',
            lines: ['1993', 'two 9s after 1', 'take the last 9'],
            value: '9913',
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'last',
      label: 'Last-seen notebook',
      title: 'Note where each digit is seen last',
      tone: 'purple',
      body: [
        'Walk the tiles once. For each digit, write its position in a notebook with ten slots, one per digit 0 to 9. A later copy [[purple|overwrites]] an earlier one.',
        'Digits that never appear keep 0.',
      ],
      note: 'A 0 slot can never pass the test “last[d] > i” below, so unseen digits are never picked.',
      scene: {
        kind: 'array',
        headline: 'last[d] = where digit d is seen last',
        rows: [
          { label: 'tiles', values: digits },
          { label: 'last', values: zero },
        ],
        frames: [
          {
            hint: 'The notebook starts all zeros. The tiny numbers under it are the digits 0 to 9.',
          },
          {
            hint: 'Position 0 holds 9: last[9] = 0. (Already 0, so no change shows.)',
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 9, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Position 1 holds 8: last[8] = 1.',
            values: [digits, [0, 0, 0, 0, 0, 0, 0, 0, 1, 0]],
            links: [{ from: [0, 1], to: [1, 8], tone: 'purple' }],
          },
          {
            hint: 'Position 2 holds 3: last[3] = 2. Position 3 holds 6: last[6] = 3.',
            values: [digits, [0, 0, 0, 2, 0, 0, 3, 0, 1, 0]],
            links: [
              { from: [0, 2], to: [1, 3], tone: 'purple' },
              { from: [0, 3], to: [1, 6], tone: 'purple' },
            ],
          },
          {
            hint: 'Position 4 holds another 8: last[8] becomes 4.',
            values: [digits, lastFinal],
            links: [{ from: [0, 4], to: [1, 8], tone: 'orange' }],
            say: { text: 'the later 8 wins the slot', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Find the swap',
      title: 'Scan left to right for a bigger digit',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] walks the tiles from the left. At each tile it asks, from 9 down: is there a bigger digit **d** whose last copy sits to the right of i?',
        'The first yes is the swap. Then we stop.',
      ],
      scene: {
        kind: 'array',
        headline: 'Is a bigger digit waiting to the right?',
        rows: [
          { label: 'tiles', values: digits },
          { label: 'last', values: lastFinal },
        ],
        frames: [
          {
            hint: 'i = 0, digit 9. No digit is bigger than 9. Move on.',
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 1, digit 8. Try d = 9: last[9] = 0, which is left of i. Move on.',
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 9, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'last[9]', value: '0, not > 1', tone: 'red' }],
          },
          {
            hint: 'i = 2, digit 3. d = 9: last[9] = 0, no. d = 8: last[8] = 4, right of i. Yes!',
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 0, at: 4, label: 'last 8', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 9, tone: 'red', style: 'ring' },
              { row: 1, from: 8, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [1, 8], to: [0, 4], tone: 'orange' }],
            board: [{ label: 'last[8]', value: '4 > 2 ✓', tone: 'orange' }],
          },
          {
            hint: 'Swap positions 2 and 4: the 3 and the last 8 trade places. Stop.',
            values: [swapped, lastFinal],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            hops: [{ row: 0, from: 2, to: 4, tone: 'orange', both: true, label: 'swap' }],
            board: [{ label: 'number', value: '98863', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '98368 becomes 98863',
      tone: 'pink',
      body: [
        'One swap moved an 8 into the third place, the leftmost place that could grow. The 3 went to the end, where it costs the least.',
      ],
      note: 'Answer: 98863.',
      scene: {
        kind: 'array',
        headline: 'Before and after the one swap',
        rows: [
          { label: 'before', values: digits },
          { label: 'after', values: swapped },
        ],
        frames: [
          {
            hint: 'Only positions 2 and 4 changed. 98863 is the biggest one swap can make.',
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 0, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '98863', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'no-swap',
      label: 'When not to swap',
      title: 'Sometimes no swap helps',
      tone: 'orange',
      body: [
        'Take **9973**. No tile has a bigger digit to its right. The scan finds no yes at all.',
        'Then the function simply hands back the number as it was.',
      ],
      note: 'Digits that never go up from left to right, like 9973 or 5, are already the biggest.',
      scene: {
        kind: 'cards',
        headline: 'Does any tile have a bigger one to its right?',
        cards: [
          {
            title: '98368',
            lines: ['the 3 has an 8', 'to its right'],
            value: 'swap',
            tone: 'green',
          },
          {
            title: '9973',
            lines: ['9, 9, 7, 3', 'no tile has a bigger', 'digit to its right'],
            value: 'keep',
            tone: 'orange',
          },
        ],
        footer: 'No swap found → return num unchanged.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'last is the ten-slot notebook. The double loop is finger i asking, from 9 down, whether a bigger digit waits to its right. The first yes swaps and returns.',
      ],
      scene: {
        kind: 'code',
        code: "import \"strconv\"\n\nfunc maximumSwap(num int) int {\n\ts := []byte(strconv.Itoa(num))\n\tlast := [10]int{}\n\tfor i, c := range s {\n\t\tlast[c-'0'] = i\n\t}\n\tfor i, c := range s {\n\t\tfor d := 9; d > int(c-'0'); d-- {\n\t\t\tif last[d] > i {\n\t\t\t\ts[i], s[last[d]] = s[last[d]], s[i]\n\t\t\t\tval, _ := strconv.Atoi(string(s))\n\t\t\t\treturn val\n\t\t\t}\n\t\t}\n\t}\n\treturn num\n}\n",
        notes: [
          {
            match: 's := []byte(strconv.Itoa(num))',
            note: 'the number as a row of tiles',
            tone: 'orange',
            role: 'setup',
            why: 'Digits are easy to swap as letters in a byte slice: 98368 becomes the tiles 9 8 3 6 8.',
          },
          {
            match: 'last := [10]int{}',
            note: 'the notebook: one slot per digit',
            tone: 'purple',
            role: 'setup',
            why: 'We need to know where each digit appears for the last time, and there are only ten digits.',
          },
          {
            match: 'for i, c := range s',
            note: 'read every tile once',
            tone: 'purple',
            role: 'loop',
            why: 'One pass fills the notebook before any swap is chosen.',
          },
          {
            match: "last[c-'0'] = i",
            note: 'a later copy overwrites',
            tone: 'purple',
            role: 'store',
            why: 'The second 8 at position 4 overwrites the 8 at 1, so the swap picks the farthest-right copy.',
          },
          {
            match: 'for i, c := range s',
            note: 'finger i: the leftmost tile first',
            tone: 'blue',
            role: 'loop',
            why: 'Left tiles count most, so the first tile that can grow is the one to fix.',
          },
          {
            match: "for d := 9; d > int(c-'0'); d--",
            note: 'try bigger digits, 9 first',
            tone: 'blue',
            role: 'loop',
            why: 'Trying from 9 down means the first hit is the biggest digit that could come here.',
          },
          {
            match: 'if last[d] > i',
            note: 'is its last copy to the right?',
            tone: 'blue',
            role: 'compare',
            why: 'Only a digit to the right can move left; at i = 2 the tile 3 finds an 8 at position 4.',
          },
          {
            match: 's[i], s[last[d]] = s[last[d]], s[i]',
            note: 'the one swap',
            tone: 'orange',
            role: 'move',
            why: 'Trading tile 2 with tile 4 turns 98368 into 98863.',
          },
          {
            match: 'val, _ := strconv.Atoi(string(s))',
            note: 'tiles back into a number',
            tone: 'green',
            role: 'setup',
            why: 'The answer is a number, so the swapped tiles are read back as one.',
          },
          {
            match: 'return val',
            note: '98863',
            tone: 'green',
            role: 'result',
            why: 'The first swap found is the best one, so we stop right away.',
          },
          {
            match: 'return num',
            note: 'no swap helps: keep the number',
            tone: 'green',
            role: 'result',
            why: 'Like 9973: no tile has a bigger digit anywhere to its right, so no swap can help.',
          },
        ],
        cost: {
          time: 'k digits, ≤ 9 tries each → O(k), k = digits in num',
          space: 'the tiles and a 10-slot notebook → O(k)',
        },
      },
    },
  ],
};

export default spec;
