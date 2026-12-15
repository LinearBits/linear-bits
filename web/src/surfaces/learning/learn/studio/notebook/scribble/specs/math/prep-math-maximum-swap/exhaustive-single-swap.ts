import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: num = 98368 → 98863.
 * Instrumented trace of the exhaustive variant (each swap is undone before the next):
 *   best = 98368
 *   left 0: (0,1) 89368 · (0,2) 38968 · (0,3) 68398 · (0,4) 88369 — none bigger
 *   left 1: (1,2) 93868 · (1,3) 96388 · (1,4) 98368 (8 ↔ 8, equal) — none bigger
 *   left 2: (2,3) 98638 → best · (2,4) 98863 → best
 *   left 3: (3,4) 98386 — not bigger.   10 swaps tried, answer 98863.
 */

const digits = [9, 8, 3, 6, 8];

const spec: ScribbleSpec = {
  itemId: 'prep-math-maximum-swap',
  solution: {
    approachId: 'exhaustive-single-swap',
    label: 'Exhaustive single swap',
    file: 'variants/exhaustive-single-swap.go',
  },
  title: 'Maximum Swap by trying every swap',
  kicker: 'Swap each pair of tiles, read the number, swap back, and keep the biggest',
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
        footer: 'This time: try every swap and keep the biggest.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Think it through, or try them all?',
      tone: 'pink',
      body: [
        'The main way thinks first: it notes where each digit is seen last, then makes the one swap that must be best.',
        'This way [[green|tries every swap]]. Five tiles make only 10 pairs. It is slower for long numbers, because every try rebuilds the whole number, but it can never pick the wrong swap.',
      ],
      note: 'Same tiles, same answer. Trying them all is the easy way to be sure.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best swap',
        cards: [
          {
            title: 'Last-seen notes',
            lines: ['note each digit’s last spot', 'grow the first tile that can', 'the main way'],
            value: 'O(d)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Try every swap',
            lines: [
              'swap each pair of tiles',
              'read the number it makes',
              'swap back, keep the best',
            ],
            value: 'O(d³)',
            tone: 'green',
            icon: 'dice',
            wins: true,
          },
        ],
        footer: 'Here we try them all. d is the number of tiles.',
      },
    },
    {
      id: 'key-idea',
      label: 'Swap and swap back',
      title: 'Swap, read, then put it back',
      tone: 'orange',
      body: [
        '[[green|best]] starts as the number itself, because making no swap is allowed too.',
        'One try: swap two tiles, read the number they spell, and keep it if it beats best. Then swap them **back**, so the next try starts from the real 98368.',
      ],
      scene: {
        kind: 'array',
        headline: 'One try: tiles 0 and 1',
        rows: [{ label: 'tiles', values: digits }],
        frames: [
          {
            hint: 'Before any swap, best = 98368, the number itself.',
            board: [{ label: 'best', value: '98368', tone: 'green' }],
          },
          {
            hint: 'Swap tiles 0 and 1: the row now reads 89368.',
            values: [[8, 9, 3, 6, 8]],
            hops: [{ from: 0, to: 1, tone: 'orange', both: true, label: 'swap' }],
            board: [
              { label: 'try', value: '89368', tone: 'orange' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: '89368 is smaller than best, so best stays 98368.',
            marks: [{ from: 0, to: 4, tone: 'red', style: 'bracket' }],
            board: [
              { label: 'try', value: '89368 < best', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: 'Swap the two tiles back: 98368 again, ready for the next pair.',
            values: [digits],
            hops: [{ from: 0, to: 1, tone: 'blue', both: true, label: 'swap back' }],
            board: [{ label: 'best', value: '98368', tone: 'green' }],
            say: { text: 'every try starts from the real number', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'left-0',
      label: 'Move the 9',
      title: 'left = 0: the 9 trades with each tile',
      tone: 'blue',
      body: [
        'Finger [[blue|left]] stays on tile 0. Finger [[orange|right]] visits every tile after it, one swap each.',
        'Pushing the 9 away from the front can only hurt, and the numbers show it.',
      ],
      note: 'Each picture shows the tiles right after the swap. They are swapped back before the next one.',
      scene: {
        kind: 'array',
        headline: 'Trying tile 0 with each tile to its right',
        rows: [{ label: 'tiles', values: digits }],
        frames: [
          {
            hint: 'left = 0, the 9. right will visit tiles 1, 2, 3 and 4.',
            pointers: [{ at: 0, label: 'left', tone: 'blue' }],
            board: [{ label: 'best', value: '98368', tone: 'green' }],
          },
          {
            hint: 'Swap 9 and 8: 89368. Smaller than best.',
            values: [[8, 9, 3, 6, 8]],
            fresh: true,
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 1, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '89368', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: 'Swap 9 and 3: 38968. Smaller.',
            values: [[3, 8, 9, 6, 8]],
            fresh: true,
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 2, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '38968', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: 'Swap 9 and 6: 68398. Smaller.',
            values: [[6, 8, 3, 9, 8]],
            fresh: true,
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '68398', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: 'Swap 9 and the last 8: 88369. Smaller. Four tries, best is still 98368.',
            values: [[8, 8, 3, 6, 9]],
            fresh: true,
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 4, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '88369', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
            say: { text: 'moving the 9 off the front always loses', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'left-1',
      label: 'Move the 8',
      title: 'left = 1: the first 8 takes its turn',
      tone: 'purple',
      body: [
        'Now [[blue|left]] moves to tile 1, the 8. right visits tiles 2, 3 and 4.',
        'The last try swaps an 8 with an 8. The number does not change, and equal is **not** bigger, so best stays.',
      ],
      scene: {
        kind: 'array',
        headline: 'Trying tile 1 with each tile to its right',
        rows: [{ label: 'tiles', values: digits }],
        frames: [
          {
            hint: 'left = 1, the 8. Tile 0 already had all its tries.',
            pointers: [{ at: 1, label: 'left', tone: 'blue' }],
            marks: [{ from: 0, tone: 'faint', style: 'done' }],
            board: [{ label: 'best', value: '98368', tone: 'green' }],
          },
          {
            hint: 'Swap 8 and 3: 93868. Smaller than best.',
            values: [[9, 3, 8, 6, 8]],
            fresh: true,
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 2, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '93868', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: 'Swap 8 and 6: 96388. Smaller.',
            values: [[9, 6, 3, 8, 8]],
            fresh: true,
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 3, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '96388', tone: 'red' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
          },
          {
            hint: 'Swap 8 and 8: still 98368. Equal to best, not bigger, so best stays.',
            values: [digits],
            fresh: true,
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 4, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '98368 (same)' },
              { label: 'best', value: '98368', tone: 'green' },
            ],
            say: { text: 'same digits, same number', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'left-2',
      label: 'Move the 3',
      title: 'left = 2: the 3 finally wins',
      tone: 'green',
      body: [
        'With [[blue|left]] on the 3, swaps start to **help**. Trading the 3 for the 6 beats best, and trading it for the last 8 beats that.',
        'Last, left = 3 tries its one swap with tile 4. It is smaller, and the loops are done.',
      ],
      scene: {
        kind: 'array',
        headline: 'Trying tiles 2 and 3',
        rows: [{ label: 'tiles', values: digits }],
        frames: [
          {
            hint: 'left = 2, the 3. right visits tiles 3 and 4.',
            pointers: [{ at: 2, label: 'left', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'faint', style: 'done' }],
            board: [{ label: 'best', value: '98368', tone: 'green' }],
          },
          {
            hint: 'Swap 3 and 6: 98638. Bigger than 98368! best = 98638.',
            values: [[9, 8, 6, 3, 8]],
            fresh: true,
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 3, tone: 'green', both: true }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'try', value: '98638', tone: 'green' },
              { label: 'best', value: '98638', tone: 'green' },
            ],
            say: { text: 'new best!', tone: 'green' },
          },
          {
            hint: 'Swap 3 and the last 8: 98863. Bigger than 98638! best = 98863.',
            values: [[9, 8, 8, 6, 3]],
            fresh: true,
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 4, tone: 'green', both: true }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'try', value: '98863', tone: 'green' },
              { label: 'best', value: '98863', tone: 'green' },
            ],
            say: { text: 'new best again!', tone: 'green' },
          },
          {
            hint: 'left = 3: swap 6 and 8 gives 98386. Smaller than 98863. All 10 tries done.',
            values: [[9, 8, 3, 8, 6]],
            fresh: true,
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 3, to: 4, tone: 'orange', both: true }],
            board: [
              { label: 'try', value: '98386', tone: 'red' },
              { label: 'best', value: '98863', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'All ten tries, one winner',
      tone: 'pink',
      body: [
        'Here is every number the 10 swaps made. Rows are the **left** tile, columns the **right** tile.',
        'The biggest is [[green|98863]]: the 3 traded with the last 8. That is what the function returns.',
      ],
      note: 'Answer: 98863, the same swap the main way finds.',
      scene: {
        kind: 'grid',
        headline: 'Every swap of 98368',
        rowLabels: ['L 0', 'L 1', 'L 2', 'L 3'],
        colLabels: ['R 1', 'R 2', 'R 3', 'R 4'],
        cells: [
          [89368, 38968, 68398, 88369],
          ['', 93868, 96388, 98368],
          ['', '', 98638, 98863],
          ['', '', '', 98386],
        ],
        frames: [
          {
            hint: 'Ten tries. Only the two in row L 2 beat 98368. The ringed one just equals it.',
            marks: [
              { r: 2, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'start', value: '98368' }],
          },
          {
            hint: 'The biggest of all: 98863, left tile 2 with right tile 4.',
            marks: [
              { r: 2, c: 3, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'start', value: '98368' },
              { label: 'answer', value: '98863', tone: 'pink' },
            ],
            say: { text: 'the 3 and the last 8 trade places', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many tries',
      title: 'Every pair, and every tile read',
      tone: 'purple',
      body: [
        'd tiles make about d × d ÷ 2 pairs, and reading each new number looks at all d tiles. That is the [[purple|d³]] in the cost.',
        'A Go int has at most 19 digits, so even the worst case is small. The main way needs just two passes, with at most 9 checks per tile.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Swaps to try for d tiles',
        rows: [
          { left: '5 tiles', right: '10 swaps' },
          { left: '9 tiles', right: '36 swaps' },
          { left: '19 tiles', right: '171 swaps' },
        ],
        mood: 'happy',
        footer: 'Each swap re-reads all d tiles to make its number.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'digits is the row of tiles and best starts as num. The two loops are fingers left and right. Each pair is swapped, read with Atoi, and swapped back.',
      ],
      note: 'The same swap line appears twice: the second one puts the tiles back.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc maximumSwap(num int) int {\n\tdigits := []byte(strconv.Itoa(num))\n\tbest := num\n\tfor left := 0; left < len(digits); left++ {\n\t\tfor right := left + 1; right < len(digits); right++ {\n\t\t\tdigits[left], digits[right] = digits[right], digits[left]\n\t\t\tcandidate, _ := strconv.Atoi(string(digits))\n\t\t\tif candidate > best {\n\t\t\t\tbest = candidate\n\t\t\t}\n\t\t\tdigits[left], digits[right] = digits[right], digits[left]\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'digits := []byte(strconv.Itoa(num))',
            note: 'the number as a row of tiles',
            tone: 'orange',
            role: 'setup',
            why: 'Tiles in a byte slice can be swapped in place, which a plain int cannot do.',
          },
          {
            match: 'best := num',
            note: 'no swap at all is allowed too',
            tone: 'green',
            role: 'setup',
            why: 'If no swap helps, like for 9973, the number itself is the answer.',
          },
          {
            match: 'for left := 0; left < len(digits); left++',
            note: 'finger left: each tile',
            tone: 'blue',
            role: 'loop',
            why: 'Every tile gets a turn as the left side of a swap.',
          },
          {
            match: 'for right := left + 1; right < len(digits); right++',
            note: 'finger right: every tile after it',
            tone: 'orange',
            role: 'loop',
            why: 'Starting after left tries each pair once: 10 pairs for 5 tiles, about n² in all.',
          },
          {
            match: 'digits[left], digits[right] = digits[right], digits[left]',
            note: 'swap the two tiles',
            tone: 'orange',
            role: 'move',
            why: 'Trying the swap for real is simpler than reasoning about which swap is best.',
          },
          {
            match: 'candidate, _ := strconv.Atoi(string(digits))',
            note: 'read the number they spell',
            tone: 'purple',
            role: 'lookup',
            why: 'Reading every try back as a number costs n per try, so the whole sweep is about n³.',
          },
          {
            match: 'if candidate > best',
            note: 'bigger? it is the new best',
            tone: 'green',
            role: 'compare',
            why: '98638 beats 98368, then 98863 beats that.',
          },
          {
            match: 'best = candidate',
            note: 'remember the winner',
            tone: 'green',
            role: 'update',
            why: 'Keeping only the biggest try means nothing else has to be stored.',
          },
          {
            match: 'digits[left], digits[right] = digits[right], digits[left]',
            note: 'swap back for the next try',
            tone: 'blue',
            role: 'move',
            why: 'Only one swap is allowed, so the tiles must return to 98368 before the next pair.',
          },
          {
            match: 'return best',
            note: '98863',
            tone: 'green',
            role: 'result',
            why: 'The best of all ten tries: the same swap the main way finds by thinking.',
          },
        ],
        cost: {
          time: 'about d²/2 swaps, each read is d digits → O(d³)',
          space: 'the row of d tiles → O(d)',
        },
      },
    },
  ],
};

export default spec;
