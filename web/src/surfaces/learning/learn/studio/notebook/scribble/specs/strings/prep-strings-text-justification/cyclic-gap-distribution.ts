import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: words = ["a", "cat", "sat", "on", "the", "wonderful", "mat"], maxWidth = 10
 *   → ["a  cat sat", "on     the", "wonderful ", "mat       "]  (same as the main explainer;
 *   a dot · in the drawing = one space)
 *
 * Instrumented trace of the Go alternate (fit test: letters + next word + (end − start)):
 *   line 1: a 0+1+0=1, cat 1+3+1=5, sat 4+3+2=9; on 7+2+3=12 > 10 → stop.
 *           letters 7, gaps 2, spaces 3: space 0 → gap 0 [1,0], space 1 → gap 1 [1,1],
 *           space 2 → gap 0 [2,1] → "a··cat·sat"
 *   line 2: on 0+2+0=2, the 2+3+1=6; wonderful 5+9+2=16 > 10 → stop.
 *           letters 5, gaps 1, spaces 5: every space % 1 = 0 → [5] → "on·····the"
 *   line 3: wonderful 0+9+0=9; mat 9+3+1=13 > 10 → gaps 0 → join + pad 1 → "wonderful·"
 *   line 4: mat 0+3+0=3; end of words → last line → join + pad 7 → "mat·······"
 */

const W = 10;
const dot = (ch: string): SpecCell => (ch === ' ' ? '·' : ch);
const line = (s: string): SpecCell[] => [...s.padEnd(W, ' ')].map(dot);
const draft = (s: string): SpecCell[] => [
  ...[...s].map(dot),
  ...Array<SpecCell>(W - s.length).fill(''),
];
const blank = (): SpecCell[] => Array<SpecCell>(W).fill('');

const L1 = line('a  cat sat');
const L2 = line('on     the');
const L3 = line('wonderful');
const L4 = line('mat');

const column: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['L1', 'L2', 'L3', 'L4'],
  colLabels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
};

const spec: ScribbleSpec = {
  itemId: 'prep-strings-text-justification',
  solution: {
    approachId: 'cyclic-gap-distribution',
    label: 'Cyclic gap distribution',
    file: 'variants/cyclic-gap-distribution.go',
  },
  title: 'Text Justification by dealing spaces',
  kicker: 'Hand the spare spaces round the gaps one at a time, like dealing cards',
  steps: [
    {
      id: 'story',
      label: 'The newspaper column',
      title: 'Straight edges on both sides',
      tone: 'teal',
      body: [
        'The school newspaper prints the story “a cat sat on the wonderful mat” in a thin column: every line must be exactly [[blue|10 spots]] wide.',
        'Put as many words on a line as fit. Then share the leftover spaces between the words, so both edges of the column are **straight**.',
      ],
      note: 'In the drawings, a dot · is one space.',
      scene: {
        kind: 'story',
        headline: 'Every line exactly 10 spots wide',
        props: [
          { icon: 'letters', label: 'Seven words', sub: 'a cat sat on …', tone: 'orange' },
          { icon: 'scroll', label: 'Thin column', sub: '10 spots per line', tone: 'blue' },
          { icon: 'scale', label: 'Fair spaces', sub: 'straight edges', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: deal the spare spaces out one at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Divide the spaces, or deal them?',
      tone: 'pink',
      body: [
        'The main way does a sum: spaces ÷ gaps gives every gap its share, and the remainder gives the [[orange|leftmost]] gaps one extra each.',
        'This way does no dividing. It [[green|deals]] the spaces like cards round a table: gap 0, gap 1, gap 0, gap 1… Dealing from the left makes the left gaps get the extras by themselves.',
      ],
      note: 'Same lines either way. Dealing takes one step per space; dividing needs one ÷ and one % per line.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill line 1',
        cards: [
          {
            title: 'Divide them',
            lines: ['3 ÷ 2 = 1 per gap', 'remainder 1 → left gap', 'the main way'],
            value: 'a··cat·sat',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Deal them',
            lines: ['one space at a time', 'gap 0, gap 1, gap 0 …', 'wrap round to the left'],
            value: 'a··cat·sat',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Both take time in step with the output: O(T + n).',
      },
    },
    {
      id: 'deal-idea',
      label: 'Deal like cards',
      title: 'Space number k goes to gap k % gaps',
      tone: 'orange',
      body: [
        'Number the spare spaces 0, 1, 2… and the gaps 0, 1… Space k goes to gap **k % gaps** — the remainder after dividing by the number of gaps.',
        'With 2 gaps that is 0, 1, 0, 1… round and round. The dealing starts on the left each time, so any spaces that don’t share out evenly land on the [[orange|left]].',
      ],
      note: '% is “remainder”: 2 % 2 = 0, so space 2 wraps back to gap 0.',
      scene: {
        kind: 'story',
        headline: 'Line 1: deal 3 spaces into 2 gaps',
        props: [
          { icon: 'box', label: 'Gap 0', sub: 'after “a”', tone: 'orange', badge: '2' },
          { icon: 'cards', label: 'Spare spaces', sub: '0, 1, 2', tone: 'blue', badge: '3' },
          { icon: 'box', label: 'Gap 1', sub: 'after “cat”', tone: 'green', badge: '1' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'spaces 0, 2', tone: 'orange' },
          { from: 1, to: 2, label: 'space 1', tone: 'green' },
        ],
        footer: 'The badges are how many spaces each gap ends up with.',
      },
    },
    {
      id: 'pack',
      label: 'Pack a line',
      title: 'Take words while they fit',
      tone: 'blue',
      body: [
        'First, pack the line. A word fits if [[teal|letters so far]] + the word + one space for each word already on the line is ≤ 10.',
        'The first word that would [[red|overflow]] starts the next line. The code only **counts** here; we pencil the words in to show it.',
      ],
      note: 'end − start is the number of words already on the line: one space each.',
      scene: {
        ...column,
        headline: 'Line 1: how many words fit?',
        cells: [blank(), blank(), blank(), blank()],
        frames: [
          {
            hint: 'An empty line, 10 spots wide. No letters counted yet.',
            board: [{ label: 'letters', value: '0', tone: 'teal' }],
          },
          {
            hint: '“a”: 0 + 1 + 0 spaces = 1 ≤ 10, so it fits. letters = 1.',
            values: [draft('a'), blank(), blank(), blank()],
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'letters', value: '1', tone: 'teal' },
              { label: 'check', value: '0 + 1 + 0 = 1 ✓', tone: 'blue' },
            ],
          },
          {
            hint: '“cat”: 1 + 3 + 1 space = 5 ≤ 10, so it fits. letters = 4.',
            values: [draft('a cat'), blank(), blank(), blank()],
            marks: [{ r: 0, c: 1, c2: 4, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'letters', value: '4', tone: 'teal' },
              { label: 'check', value: '1 + 3 + 1 = 5 ✓', tone: 'blue' },
            ],
          },
          {
            hint: '“sat”: 4 + 3 + 2 spaces = 9 ≤ 10, so it fits. letters = 7.',
            values: [draft('a cat sat'), blank(), blank(), blank()],
            marks: [{ r: 0, c: 5, c2: 8, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'letters', value: '7', tone: 'teal' },
              { label: 'check', value: '4 + 3 + 2 = 9 ✓', tone: 'blue' },
            ],
          },
          {
            hint: '“on”: 7 + 2 + 3 spaces = 12 > 10. Too wide: line 1 is a, cat, sat.',
            marks: [
              { r: 0, c: 0, c2: 8, tone: 'green', style: 'ring' },
              { r: 0, c: 9, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'letters', value: '7', tone: 'teal' },
              { label: 'on?', value: '7 + 2 + 3 = 12 ✗', tone: 'red' },
            ],
            say: { text: '“on” waits for line 2', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'deal',
      label: 'Deal line 1',
      title: 'Deal 3 spaces round 2 gaps',
      tone: 'green',
      body: [
        'Line 1 has 3 words, so [[blue|2 gaps]], and 10 − 7 = 3 spare spaces. Each gap’s counter starts at 0.',
        'Deal space 0, space 1, space 2, each to gap **space % 2**. Then write the words with that many spaces after each one.',
      ],
      note: 'gapSizes holds one counter per gap. The last word gets no gap after it.',
      scene: {
        kind: 'array',
        headline: 'gapSizes on top, line 1 below',
        rows: [
          { label: 'gapSizes', values: [0, 0] },
          { label: 'line 1', values: blank() },
        ],
        frames: [
          {
            hint: 'Two gap counters, both 0. Three spare spaces to deal.',
            board: [
              { label: 'spaces', value: '10 − 7 = 3', tone: 'blue' },
              { label: 'gaps', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Space 0 goes to gap 0 % 2 = 0. Gap 0 now has 1.',
            values: [[1, 0], blank()],
            pointers: [{ row: 0, at: 0, label: 'deal', tone: 'orange' }],
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'space', value: '0', tone: 'orange' },
              { label: 'gap', value: '0 % 2 = 0', tone: 'orange' },
            ],
          },
          {
            hint: 'Space 1 goes to gap 1 % 2 = 1. Gap 1 now has 1.',
            values: [[1, 1], blank()],
            pointers: [{ row: 0, at: 1, label: 'deal', tone: 'orange' }],
            marks: [{ row: 0, from: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'space', value: '1', tone: 'orange' },
              { label: 'gap', value: '1 % 2 = 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Space 2 wraps round: 2 % 2 = 0, so gap 0 gets a second space. Gaps: 2, 1.',
            values: [[2, 1], blank()],
            pointers: [{ row: 0, at: 0, label: 'deal', tone: 'orange' }],
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'space', value: '2', tone: 'orange' },
              { label: 'gap', value: '2 % 2 = 0', tone: 'orange' },
            ],
            say: { text: 'the extra space lands on the left gap', tone: 'orange' },
          },
          {
            hint: 'Write a, 2 spaces, cat, 1 space, sat: “a··cat·sat”, exactly 10 spots.',
            values: [[2, 1], line('a  cat sat')],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 6, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 1], tone: 'orange' },
              { from: [0, 1], to: [1, 6], tone: 'green' },
            ],
            board: [{ label: 'line 1', value: 'a··cat·sat', tone: 'green' }],
            say: { text: 'both edges straight ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'rest',
      label: 'The other lines',
      title: 'The other three lines',
      tone: 'purple',
      body: [
        'Line 2 has one gap, so every space k % 1 = 0 goes to gap 0: it gets **all** of them. A line with just [[purple|one word]] has no gap to deal into — it sits on the left, padded on the right.',
        'The [[teal|last line]] is left-aligned too: one space between words, padding at the end.',
      ],
      note: 'Rule: last line or no gaps → join and pad. Otherwise → deal the spaces.',
      scene: {
        ...column,
        headline: 'Lines 2, 3 and 4',
        cells: [L1, draft('on the'), blank(), blank()],
        frames: [
          {
            hint: 'Line 2 packs “on the” (5 letters). “wonderful”: 5 + 9 + 2 = 16 > 10, so stop.',
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 5, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'letters', value: '5', tone: 'teal' },
              { label: 'wonderful?', value: '5 + 9 + 2 = 16 ✗', tone: 'red' },
            ],
          },
          {
            hint: '1 gap, 10 − 5 = 5 spaces. Each one goes to gap k % 1 = 0: gap 0 gets all 5.',
            fresh: true,
            values: [L1, L2, blank(), blank()],
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 2, c2: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'spaces', value: '5', tone: 'blue' },
              { label: 'gaps', value: '1', tone: 'blue' },
              { label: 'gapSizes', value: '[5]', tone: 'orange' },
            ],
          },
          {
            hint: 'Line 3: “wonderful” alone; “mat” would need 9 + 3 + 1 = 13. No gaps → pad 1 space.',
            values: [L1, L2, L3, blank()],
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 8, tone: 'purple', style: 'ring' },
              { r: 2, c: 9, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'mat?', value: '9 + 3 + 1 = 13 ✗', tone: 'red' },
              { label: 'gaps', value: '0 → left', tone: 'purple' },
            ],
          },
          {
            hint: 'Line 4: “mat”, and no words are left — the last line. Left-align, pad 7 spaces.',
            values: [L1, L2, L3, L4],
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 3, c: 0, c2: 2, tone: 'teal', style: 'ring' },
              { r: 3, c: 3, c2: 9, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'letters', value: '3', tone: 'teal' },
              { label: 'last line', value: 'yes → left', tone: 'teal' },
            ],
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
        'Four lines, each exactly 10 spots. Lines 1 and 2 touch [[pink|both edges]]; lines 3 and 4 sit on the left.',
        'Return them as four strings, spaces and all.',
      ],
      note: 'Answer: "a  cat sat", "on     the", "wonderful ", "mat       ".',
      scene: {
        ...column,
        headline: 'The finished column',
        cells: [L1, L2, L3, L4],
        frames: [
          {
            hint: 'Every row fills spots 1 to 10. Dealt spaces in orange, padding in teal.',
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 6, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, c2: 6, tone: 'orange', style: 'fill' },
              { r: 2, c: 9, tone: 'teal', style: 'fill' },
              { r: 3, c: 3, c2: 9, tone: 'teal', style: 'fill' },
              { r: 0, c: 9, r2: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'lines', value: '4', tone: 'blue' },
              { label: 'width', value: '10 each', tone: 'pink' },
            ],
            say: { text: 'a··cat·sat / on·····the / wonderful· / mat·······', tone: 'pink' },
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
        'Each pass of the outer loop makes one line: the inner loop packs words start … end − 1, then either the line is joined and padded, or gapSizes is dealt and the words are written with those gaps.',
      ],
      note: 'Every word is packed once and every spare space is dealt once.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc fullJustify(words []string, maxWidth int) []string {\n\tresult := make([]string, 0)\n\tfor start := 0; start < len(words); {\n\t\tend := start\n\t\tletters := 0\n\t\tfor end < len(words) && letters+len(words[end])+(end-start) <= maxWidth {\n\t\t\tletters += len(words[end])\n\t\t\tend++\n\t\t}\n\t\tgaps := end - start - 1\n\t\tif end == len(words) || gaps == 0 {\n\t\t\tline := strings.Join(words[start:end], " ")\n\t\t\tresult = append(result, line+strings.Repeat(" ", maxWidth-len(line)))\n\t\t} else {\n\t\t\tgapSizes := make([]int, gaps)\n\t\t\tfor space := 0; space < maxWidth-letters; space++ {\n\t\t\t\tgapSizes[space%gaps]++\n\t\t\t}\n\t\t\tvar line strings.Builder\n\t\t\tline.Grow(maxWidth)\n\t\t\tfor index := start; index < end; index++ {\n\t\t\t\tline.WriteString(words[index])\n\t\t\t\tif index < end-1 {\n\t\t\t\t\tline.WriteString(strings.Repeat(" ", gapSizes[index-start]))\n\t\t\t\t}\n\t\t\t}\n\t\t\tresult = append(result, line.String())\n\t\t}\n\t\tstart = end\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'result := make([]string, 0)',
            note: 'the finished lines',
            tone: 'pink',
            role: 'setup',
            why: 'Each line is built whole and added here.',
          },
          {
            match: 'for start := 0; start < len(words);',
            note: 'one pass per line',
            tone: 'purple',
            role: 'loop',
            why: 'start is the first word of the next line; the inner loop decides where the line ends.',
          },
          {
            match: 'end := start',
            note: 'no words on this line yet',
            tone: 'blue',
            role: 'setup',
            why: 'end will stop at the first word that does not fit.',
          },
          {
            match: 'letters := 0',
            note: 'letters on this line',
            tone: 'blue',
            role: 'setup',
            why: 'Spaces are counted separately, so the spare space is easy to work out.',
          },
          {
            match: 'for end < len(words) && letters+len(words[end])+(end-start) <= maxWidth',
            note: 'letters + next word + a space per word',
            tone: 'blue',
            role: 'loop',
            why: 'Every word already on the line needs at least one space after it: on gives 7 + 2 + 3 = 12 > 10.',
          },
          {
            match: 'letters += len(words[end])',
            note: 'the word fits: count its letters',
            tone: 'blue',
            role: 'update',
            why: 'a, cat, sat: 7 letters.',
          },
          {
            match: 'end++',
            note: 'take the word onto the line',
            tone: 'blue',
            role: 'move',
            why: 'end ends on the first word that did not fit.',
          },
          {
            match: 'gaps := end - start - 1',
            note: 'gaps sit between the words',
            tone: 'blue',
            role: 'setup',
            why: 'Three words, two gaps.',
          },
          {
            match: 'if end == len(words) || gaps == 0',
            note: 'last line or one word: left-align',
            tone: 'teal',
            role: 'branch',
            why: 'The last line and a one-word line get single spaces and padding on the right.',
          },
          {
            match: 'line := strings.Join(words[start:end], " ")',
            note: 'words with single spaces',
            tone: 'teal',
            role: 'setup',
            why: 'mat, or wonderful, alone.',
          },
          {
            match: 'result = append(result, line+strings.Repeat(" ", maxWidth-len(line)))',
            note: 'pad the right end with spaces',
            tone: 'teal',
            role: 'push',
            why: 'Fills the line to exactly 10: mat plus 7 spaces.',
          },
          {
            match: 'gapSizes := make([]int, gaps)',
            note: 'one counter per gap, all 0',
            tone: 'orange',
            role: 'setup',
            why: 'Instead of working out base size and extras, spaces are dealt out one at a time like cards.',
          },
          {
            match: 'for space := 0; space < maxWidth-letters; space++',
            note: 'deal every spare space',
            tone: 'orange',
            role: 'loop',
            why: 'One step per space, slower than dividing, but the left-gaps-first rule comes out by itself.',
          },
          {
            match: 'gapSizes[space%gaps]++',
            note: 'space k goes to gap k % gaps',
            tone: 'orange',
            role: 'update',
            why: 'Dealing round and round gives left gaps the extra: [2, 1] on line 1.',
          },
          {
            match: 'var line strings.Builder',
            note: 'build the line piece by piece',
            tone: 'green',
            role: 'setup',
            why: 'A Builder adds words and spaces without copying the line each time.',
          },
          {
            match: 'line.Grow(maxWidth)',
            note: 'room for exactly one line',
            tone: 'green',
            role: 'setup',
            why: 'Every line is exactly maxWidth long, so the room is known up front.',
          },
          {
            match: 'for index := start; index < end; index++',
            note: 'each word of the line',
            tone: 'green',
            role: 'loop',
            why: 'Words go down in order, each followed by its gap.',
          },
          {
            match: 'line.WriteString(words[index])',
            note: 'write the word',
            tone: 'green',
            role: 'push',
            why: 'a, then cat, then sat.',
          },
          {
            match: 'if index < end-1',
            note: 'not the last word?',
            tone: 'green',
            role: 'branch',
            why: 'The last word has no gap after it, so the line ends flush right.',
          },
          {
            match: 'line.WriteString(strings.Repeat(" ", gapSizes[index-start]))',
            note: 'write that gap’s spaces',
            tone: 'green',
            role: 'push',
            why: 'Two spaces after a, one after cat.',
          },
          {
            match: 'result = append(result, line.String())',
            note: 'the line is done',
            tone: 'green',
            role: 'push',
            why: 'a··cat·sat.',
          },
          {
            match: 'start = end',
            note: 'next line starts at the word that overflowed',
            tone: 'purple',
            role: 'move',
            why: 'on did not fit line 1, so it starts line 2.',
          },
          {
            match: 'return result',
            note: 'four lines of 10',
            tone: 'pink',
            role: 'result',
            why: 'Every line exactly maxWidth wide.',
          },
        ],
        cost: {
          time: 'each word packed once, each space dealt once → O(T + n)',
          space: 'the output, plus gap counters → O(T + maxWidth)',
        },
      },
    },
  ],
};

export default spec;
