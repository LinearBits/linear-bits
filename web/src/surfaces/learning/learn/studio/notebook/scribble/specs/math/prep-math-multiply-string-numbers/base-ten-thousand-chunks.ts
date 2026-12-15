import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: num1 = "10025", num2 = "10500" → "105262500".
 * Why not the main explainer's "25" × "34": both are a single chunk there, so the cutting,
 * the carry past 9999 and the zero padding would never show. Five digits is the smallest
 * size with two chunks.
 * Instrumented trace of the base-10,000 variant:
 *   cut: "10025" → "0025" = 25, "1" = 1 → left [25, 1];  "10500" → "0500" = 500, "1" → right [500, 1]
 *   pairs: 25×500 = 12500 → slot 0 [12500,0,0,0] · 25×1 = 25 → slot 1 [12500,25,0,0]
 *          1×500 = 500 → slot 1 [12500,525,0,0] · 1×1 = 1 → slot 2 [12500,525,1,0]
 *   carry: slot 0: 12500 → keep 2500, +1 to slot 1 → [2500,526,1,0]; slots 1, 2: no carry
 *   write: highest 3 → 2 (slot 3 is 0); "1", then "526" padded "0526", then "2500" → "105262500"
 */

const product = [2500, 526, 1, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-math-multiply-string-numbers',
  solution: {
    approachId: 'base-ten-thousand-chunks',
    label: 'Base-10,000 chunks',
    file: 'variants/base-ten-thousand-chunks.go',
  },
  title: 'Multiply strings in 4-digit chunks',
  kicker: 'Bundle the digits four at a time, then multiply bundles the school way',
  steps: [
    {
      id: 'story',
      label: 'The order sheet',
      title: 'Multiply numbers that are only text',
      tone: 'teal',
      body: [
        'A toy shop orders [[blue|"10500"]] crates with [[orange|"10025"]] marbles in each. The order sheet stores every number as **text**.',
        'How many marbles is that? Answer as text too, and never turn a whole strip of text into one built-in number.',
      ],
      note: 'The rule matters because real strips can be hundreds of digits long.',
      scene: {
        kind: 'story',
        headline: 'What is "10025" × "10500"?',
        props: [
          { icon: 'box', label: 'Per crate', sub: '"10025" marbles', tone: 'orange' },
          { icon: 'shelf', label: 'Crates', sub: '"10500"', tone: 'blue' },
          { icon: 'scroll', label: 'Total', sub: 'as text?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'times', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count the digits in bundles of four.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One digit at a time, or four?',
      tone: 'pink',
      body: [
        'The main way multiplies [[blue|one digit by one digit]], like at school: 5 × 5 = 25 pairs for these strips.',
        'This way bundles the digits into [[green|chunks of four]] and multiplies chunk by chunk: only 2 × 2 = 4 pairs. It is still school multiplication, just in base 10,000, so the cost grows the same way; each step simply does more.',
      ],
      note: 'A chunk pair is at most 9999 × 9999 = 99,980,001. That still fits easily in an int.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to multiply the strips',
        cards: [
          {
            title: 'Digit by digit',
            lines: ['one digit × one digit', 'carry past 9', 'the main way'],
            value: '25 pairs',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: '4-digit chunks',
            lines: ['cut into 4-digit chunks', 'one chunk × one chunk', 'carry past 9999'],
            value: '4 pairs',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the chunks.',
      },
    },
    {
      id: 'cut',
      label: 'Cut into chunks',
      title: 'Cut each strip into chunks of four',
      tone: 'orange',
      body: [
        'Start at the **right** end of each strip and cut off four digits at a time. Whatever is left at the front makes a shorter chunk.',
        'Each chunk is small enough to turn into a real number. The chunks are stored [[orange|smallest first]], so chunk 0 holds the ones, tens, hundreds and thousands.',
      ],
      note: 'The front zeros of "0025" vanish when it becomes 25. Padding brings them back at the end.',
      scene: {
        kind: 'array',
        headline: 'Chunks are cut from the right',
        rows: [
          { label: 'num1', values: [1, 0, 0, 2, 5] },
          { label: 'num2', values: [1, 0, 5, 0, 0] },
        ],
        frames: [
          {
            hint: 'Two 5-digit strips. Cutting starts at the right end.',
          },
          {
            hint: 'Last four digits: "0025" becomes 25, "0500" becomes 500. That is chunk 0.',
            marks: [
              { row: 0, from: 1, to: 4, tone: 'orange', style: 'bracket' },
              { row: 1, from: 1, to: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'left[0]', value: '"0025" → 25', tone: 'orange' },
              { label: 'right[0]', value: '"0500" → 500', tone: 'blue' },
            ],
          },
          {
            hint: 'What is left, "1" and "1", becomes chunk 1 of each.',
            marks: [
              { row: 0, from: 1, to: 4, tone: 'faint', style: 'bracket' },
              { row: 1, from: 1, to: 4, tone: 'faint', style: 'bracket' },
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'left', value: '[25, 1]', tone: 'orange' },
              { label: 'right', value: '[500, 1]', tone: 'blue' },
            ],
            say: { text: 'smallest chunk first, like reading backwards', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Chunk pairs',
      title: 'Every chunk pair lands in slot i + j',
      tone: 'purple',
      body: [
        'Multiply every left chunk by every right chunk. Left chunk i times right chunk j belongs in product slot [[purple|i + j]].',
        'Two pairs can share a slot. Then their products simply add up there.',
      ],
      note: 'Rows are the left chunks 25 and 1. Columns are the right chunks 500 and 1.',
      scene: {
        kind: 'grid',
        headline: 'Left chunks × right chunks',
        rowLabels: ['25', '1'],
        colLabels: ['500', '1'],
        cells: [
          [12500, 25],
          [500, 1],
        ],
        frames: [
          {
            hint: '2 × 2 = 4 chunk pairs: 25 × 500, 25 × 1, 1 × 500 and 1 × 1.',
            board: [{ label: 'pairs', value: '4' }],
          },
          {
            hint: 'Top left is i = 0, j = 0: slot 0. Bottom right is i = 1, j = 1: slot 2.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: '12500', value: 'slot 0', tone: 'orange' },
              { label: '1', value: 'slot 2', tone: 'purple' },
            ],
          },
          {
            hint: 'The other two both have i + j = 1, so 25 and 500 share slot 1.',
            marks: [
              { r: 0, c: 0, tone: 'faint', style: 'fill' },
              { r: 1, c: 1, tone: 'faint', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
            ],
            arrows: [{ from: [0, 1], to: [1, 0], tone: 'blue', label: 'add' }],
            board: [{ label: 'slot 1', value: '25 + 500 = 525', tone: 'blue' }],
            say: { text: 'same i + j, same slot', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the slots',
      title: 'Four chunk pairs into four slots',
      tone: 'green',
      body: [
        'The product needs 2 + 2 = **4 slots**, all starting at 0. Slot 0 is the lowest four digits, slot 3 the highest.',
        'Each pair adds its product into its slot. No carrying yet: that comes after all pairs are in.',
      ],
      note: 'A crossed-out number is what the slot held before this pair.',
      scene: {
        kind: 'array',
        headline: 'product slots, lowest first',
        rows: [{ label: 'product', values: [0, 0, 0, 0] }],
        frames: [
          {
            hint: 'Four empty slots: 2 chunks times 2 chunks never needs more than 4.',
            board: [{ label: 'slots', value: '2 + 2 = 4' }],
          },
          {
            hint: '25 × 500 = 12500 goes into slot 0 + 0 = 0.',
            values: [[12500, 0, 0, 0]],
            pointers: [{ at: 0, label: 'slot', tone: 'orange' }],
            board: [
              { label: 'pair', value: '25 × 500', tone: 'orange' },
              { label: 'adds', value: '12500' },
            ],
          },
          {
            hint: '25 × 1 = 25 goes into slot 0 + 1 = 1.',
            values: [[12500, 25, 0, 0]],
            pointers: [{ at: 1, label: 'slot', tone: 'blue' }],
            board: [
              { label: 'pair', value: '25 × 1', tone: 'blue' },
              { label: 'adds', value: '25' },
            ],
          },
          {
            hint: '1 × 500 = 500 goes into slot 1 + 0 = 1 as well: 25 + 500 = 525.',
            values: [[12500, 525, 0, 0]],
            pointers: [{ at: 1, label: 'slot', tone: 'blue' }],
            board: [
              { label: 'pair', value: '1 × 500', tone: 'blue' },
              { label: 'adds', value: '500 → 525' },
            ],
          },
          {
            hint: '1 × 1 = 1 goes into slot 1 + 1 = 2. All four pairs are in.',
            values: [[12500, 525, 1, 0]],
            pointers: [{ at: 2, label: 'slot', tone: 'purple' }],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'pair', value: '1 × 1', tone: 'purple' },
              { label: 'adds', value: '1' },
            ],
            say: { text: '12500 is too big for one slot: carry next', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'carry',
      label: 'Carry past 9999',
      title: 'Carry the ten-thousands up a slot',
      tone: 'orange',
      body: [
        'A slot may only hold 0 to 9999, just as a school column only holds 0 to 9.',
        'Walk from slot 0 upward. Every full [[orange|10,000]] in a slot moves up as a 1 into the next slot; the rest stays.',
      ],
      scene: {
        kind: 'array',
        headline: 'Carrying in base 10,000',
        rows: [{ label: 'product', values: [12500, 525, 1, 0] }],
        frames: [
          {
            hint: 'Start at slot 0. The loop stops before the last slot, which has nowhere to carry.',
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
          },
          {
            hint: 'Slot 0: 12500 = 1 × 10000 + 2500. Keep 2500 and add 1 to slot 1: 526.',
            values: [product],
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: '+1' }],
            board: [
              { label: 'keep', value: '12500 % 10000 = 2500', tone: 'green' },
              { label: 'carry', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Slot 1: 526 is below 10000. It carries 0, nothing changes.',
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [{ label: 'carry', value: '526 / 10000 = 0' }],
          },
          {
            hint: 'Slot 2: 1 carries 0 too. Every slot is now 0 to 9999.',
            pointers: [{ at: 2, label: 'index', tone: 'orange' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'carry', value: '1 / 10000 = 0' }],
            say: { text: 'slots read 2500, 526, 1, 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'write',
      label: 'Write the text',
      title: 'Read the slots from the top down',
      tone: 'purple',
      body: [
        'The answer is written from the [[purple|highest]] slot down. First, highest skips any top slot that is 0.',
        'The top chunk is written as it is. Every lower chunk is **padded** to four digits, or its place values would slide.',
      ],
      note: 'Without padding, 526 would be written as "526" and the answer would lose a zero.',
      scene: {
        kind: 'array',
        headline: 'Slots → answer text',
        rows: [
          { label: 'product', values: product },
          { label: 'text', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'highest starts at slot 3, the top slot.',
            pointers: [{ at: 3, label: 'high', tone: 'purple' }],
          },
          {
            hint: 'Slot 3 holds 0: nothing to write. highest steps down to slot 2.',
            pointers: [{ at: 2, label: 'high', tone: 'purple' }],
            marks: [{ from: 3, tone: 'faint', style: 'cross' }],
          },
          {
            hint: 'Slot 2 is the top chunk: write it as it is, "1".',
            values: [product, ['1', '', '']],
            pointers: [{ at: 2, label: 'high', tone: 'purple' }],
            marks: [
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'purple' }],
          },
          {
            hint: 'Slot 1 holds 526: pad it with one zero to "0526".',
            values: [product, ['1', '0526', '']],
            pointers: [{ at: 1, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange' }],
          },
          {
            hint: 'Slot 0 holds 2500, already four digits. The text is "105262500".',
            values: [product, ['1', '0526', '2500']],
            pointers: [{ at: 0, label: 'index', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 0], to: [1, 2], tone: 'purple' }],
            say: { text: '"1" + "0526" + "2500"', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'How many marbles?',
      tone: 'pink',
      body: [
        'Four chunk pairs, one carry, one empty top slot skipped: [[pink|"10025" × "10500" = "105262500"]] marbles.',
        'Check it: 10025 × 10000 = 100,250,000 and 10025 × 500 = 5,012,500, which make 105,262,500.',
      ],
      note: 'Answer: "105262500".',
      scene: {
        kind: 'array',
        headline: '"10025" × "10500"',
        showIndex: false,
        rows: [{ label: 'answer', values: ['1', '0526', '2500'] }],
        frames: [
          {
            hint: 'Three chunks of text glued together: nine digits in all.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'answer', value: '"105262500"', tone: 'pink' },
              { label: 'chunk pairs', value: '4' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Fewer, bigger steps',
      title: 'Chunks cut the pairs by sixteen',
      tone: 'blue',
      body: [
        'With n digits there are about n ÷ 4 chunks, so the pairs drop from n × n to about **(n ÷ 4) × (n ÷ 4)**: sixteen times fewer.',
        'The growth is the same [[blue|O(n × m)]], but each step does four digits’ worth of work at once.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Pairs to multiply, digits vs chunks',
        rows: [
          { left: '5 digits each', right: '25 vs 4 pairs' },
          { left: '20 digits', right: '400 vs 25 pairs' },
          { left: '200 digits', right: '40,000 vs 2,500' },
        ],
        mood: 'happy',
        footer: 'Left: digit pairs. Right: chunk pairs.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'decimalChunks cuts a strip into chunks from the right. The double loop fills the slots, the next loop carries past 9999, and the builder writes the top chunk plain and the rest padded.',
      ],
      scene: {
        kind: 'code',
        code: 'package main\n\nimport (\n\t"strconv"\n\t"strings"\n)\n\nconst decimalChunkBase = 10000\n\nfunc multiplyStringNumbers(num1 string, num2 string) string {\n\tleft := decimalChunks(num1)\n\tright := decimalChunks(num2)\n\tproduct := make([]int, len(left)+len(right))\n\tfor leftIndex, leftChunk := range left {\n\t\tfor rightIndex, rightChunk := range right {\n\t\t\tproduct[leftIndex+rightIndex] += leftChunk * rightChunk\n\t\t}\n\t}\n\tfor index := 0; index < len(product)-1; index++ {\n\t\tproduct[index+1] += product[index] / decimalChunkBase\n\t\tproduct[index] %= decimalChunkBase\n\t}\n\thighest := len(product) - 1\n\tfor highest > 0 && product[highest] == 0 {\n\t\thighest--\n\t}\n\tvar output strings.Builder\n\toutput.WriteString(strconv.Itoa(product[highest]))\n\tfor index := highest - 1; index >= 0; index-- {\n\t\tchunk := strconv.Itoa(product[index])\n\t\tfor padding := len(chunk); padding < 4; padding++ {\n\t\t\toutput.WriteByte(\'0\')\n\t\t}\n\t\toutput.WriteString(chunk)\n\t}\n\treturn output.String()\n}\n\nfunc decimalChunks(number string) []int {\n\tif number == "" {\n\t\treturn []int{0}\n\t}\n\tchunks := make([]int, 0, (len(number)+3)/4)\n\tfor end := len(number); end > 0; {\n\t\tstart := end - 4\n\t\tif start < 0 {\n\t\t\tstart = 0\n\t\t}\n\t\tchunk, _ := strconv.Atoi(number[start:end])\n\t\tchunks = append(chunks, chunk)\n\t\tend = start\n\t}\n\treturn chunks\n}',
        notes: [
          {
            match: 'const decimalChunkBase = 10000',
            note: 'one chunk holds 0 to 9999',
            tone: 'orange',
            role: 'setup',
            why: 'Four digits per chunk means 16 times fewer pairs, and 9999 × 9999 still fits easily in an int.',
          },
          {
            match: 'left := decimalChunks(num1)',
            note: 'cut both strips into chunks',
            tone: 'orange',
            role: 'recurse',
            why: '"10025" becomes [25, 1]: chunks are stored lowest first, like the slots.',
          },
          {
            match: 'right := decimalChunks(num2)',
            note: '"10500" → [500, 1]',
            tone: 'orange',
            role: 'recurse',
            why: 'The second strip is cut the same way, so chunk places line up.',
          },
          {
            match: 'product := make([]int, len(left)+len(right))',
            note: 'one slot per chunk place, all 0',
            tone: 'green',
            role: 'setup',
            why: '2 chunks × 2 chunks can need at most 4 chunk places in the answer.',
          },
          {
            match: 'for leftIndex, leftChunk := range left',
            note: 'each chunk of num1',
            tone: 'blue',
            role: 'loop',
            why: 'Every chunk of one strip meets every chunk of the other: 4 pairs here.',
          },
          {
            match: 'for rightIndex, rightChunk := range right',
            note: 'meets each chunk of num2',
            tone: 'blue',
            role: 'loop',
            why: 'The inner walk pairs the current left chunk with every right chunk.',
          },
          {
            match: 'product[leftIndex+rightIndex] += leftChunk * rightChunk',
            note: 'chunk × chunk into slot i + j',
            tone: 'purple',
            role: 'update',
            why: 'Chunk places add like digit places: 25 × 1 and 1 × 500 both land in slot 1, making 525.',
          },
          {
            match: 'for index := 0; index < len(product)-1; index++',
            note: 'carry from the bottom slot up',
            tone: 'orange',
            role: 'loop',
            why: 'Slots can hold more than 9999 after adding, so carries are settled once, lowest first.',
          },
          {
            match: 'product[index+1] += product[index] / decimalChunkBase',
            note: 'carry the 10,000s up a slot',
            tone: 'orange',
            role: 'update',
            why: '12500 sends 1 up, turning slot 1 from 525 into 526.',
          },
          {
            match: 'product[index] %= decimalChunkBase',
            note: 'keep 0 to 9999 here',
            tone: 'green',
            role: 'update',
            why: '12500 keeps 2500 in slot 0.',
          },
          {
            match: 'highest := len(product) - 1',
            note: 'start at the top slot',
            tone: 'purple',
            role: 'setup',
            why: 'The answer is written from its biggest chunk down.',
          },
          {
            match: 'for highest > 0 && product[highest] == 0',
            note: 'skip empty top slots',
            tone: 'purple',
            role: 'loop',
            why: 'Slot 3 is 0, and the answer must not start with zeros; slot 0 is kept even if 0.',
          },
          {
            match: 'highest--',
            note: 'one slot down',
            tone: 'purple',
            role: 'move',
            why: 'Slot 3 → slot 2, which holds the 1.',
          },
          {
            match: 'var output strings.Builder',
            note: 'build the text in one go',
            tone: 'blue',
            role: 'setup',
            why: 'A Builder adds pieces without copying the whole string each time.',
          },
          {
            match: 'output.WriteString(strconv.Itoa(product[highest]))',
            note: 'top chunk: written plain',
            tone: 'purple',
            role: 'push',
            why: 'The top chunk is the front of the number, so it needs no front zeros: just "1".',
          },
          {
            match: 'for index := highest - 1; index >= 0; index--',
            note: 'the rest, top to bottom',
            tone: 'blue',
            role: 'loop',
            why: 'Lower chunks follow in order: 526, then 2500.',
          },
          {
            match: 'chunk := strconv.Itoa(product[index])',
            note: 'the chunk as text: "526"',
            tone: 'blue',
            role: 'setup',
            why: 'Itoa drops front zeros, which would lose a digit in the middle of the number.',
          },
          {
            match: 'for padding := len(chunk); padding < 4; padding++',
            note: 'short of 4 digits?',
            tone: 'orange',
            role: 'loop',
            why: 'Every inner chunk stands for exactly four digits, so 526 must be written 0526.',
          },
          {
            match: "output.WriteByte('0')",
            note: 'pad lower chunks to 4 digits',
            tone: 'orange',
            role: 'push',
            why: 'Without the pad the answer would read 15262500 and lose a zero.',
          },
          {
            match: 'output.WriteString(chunk)',
            note: 'then the chunk’s own digits',
            tone: 'blue',
            role: 'push',
            why: 'After the zeros come its digits: "0526", then "2500".',
          },
          {
            match: 'return output.String()',
            note: '"105262500"',
            tone: 'green',
            role: 'result',
            why: 'The finished text: 1, 0526, 2500 glued together.',
          },
          {
            match: 'if number == ""',
            note: 'an empty strip?',
            tone: 'red',
            role: 'guard',
            why: 'An empty string still needs one chunk so the slot maths works.',
          },
          {
            match: 'return []int{0}',
            note: 'treat it as 0',
            tone: 'red',
            role: 'result',
            why: 'One zero chunk multiplies to zero, which is what an empty number means.',
          },
          {
            match: 'chunks := make([]int, 0, (len(number)+3)/4)',
            note: 'room for ⌈digits / 4⌉ chunks',
            tone: 'orange',
            role: 'setup',
            why: '5 digits round up to 2 chunks.',
          },
          {
            match: 'for end := len(number); end > 0;',
            note: 'cut from the right end',
            tone: 'orange',
            role: 'loop',
            why: 'Cutting from the right keeps every chunk on a true 4-digit place; only the front chunk is short.',
          },
          {
            match: 'start := end - 4',
            note: 'cut four digits from the right',
            tone: 'orange',
            role: 'setup',
            why: 'Each chunk is the next four characters to the left.',
          },
          {
            match: 'if start < 0',
            note: 'fewer than four left?',
            tone: 'orange',
            role: 'guard',
            why: '"1" is the short front of "10025".',
          },
          {
            match: 'start = 0',
            note: 'take what is left',
            tone: 'orange',
            role: 'update',
            why: 'The front chunk simply has fewer digits.',
          },
          {
            match: 'chunk, _ := strconv.Atoi(number[start:end])',
            note: 'four characters → one small number',
            tone: 'blue',
            role: 'lookup',
            why: '"0025" becomes 25; the lost zeros come back as padding when writing.',
          },
          {
            match: 'chunks = append(chunks, chunk)',
            note: 'lowest chunk first',
            tone: 'blue',
            role: 'push',
            why: 'Lowest first means chunk i sits at place i, which makes slot i + j work.',
          },
          {
            match: 'end = start',
            note: 'the next cut ends here',
            tone: 'orange',
            role: 'move',
            why: 'Moves left past the chunk just taken.',
          },
          {
            match: 'return chunks',
            note: '[25, 1]',
            tone: 'blue',
            role: 'result',
            why: 'The strip as small numbers, lowest first.',
          },
        ],
        cost: {
          time: 'every chunk pair once → O(n × m), 16× fewer pairs',
          space: 'chunks and product slots → O(n + m)',
        },
      },
    },
  ],
};

export default spec;
