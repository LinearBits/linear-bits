import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: words = ["a", "cat", "sat", "on", "the", "wonderful", "mat"], maxWidth = 10
 *   → ["a  cat sat", "on     the", "wonderful ", "mat       "]  (a dot · in the drawing = one space)
 *
 * Instrumented trace (pythonSolution):
 *   line 1: "a" lineLen 1, +cat → 5, +sat → 9; "on" would make 12 > 10 → stop.
 *           3 words, 7 letters, totalSpaces 3, perGap 1, extra 1 → gaps 2, 1 → "a··cat·sat"
 *   line 2: "on" 2, +the → 6; "wonderful" would make 16 > 10 → stop.
 *           2 words, 5 letters, totalSpaces 5, perGap 5, extra 0 → "on·····the"
 *   line 3: "wonderful" 9; "mat" would make 13 > 10 → one word → left-justify, pad → "wonderful·"
 *   line 4: "mat" 3; no words left → last line → left-justify, pad → "mat·······"
 */

const W = 10;
const dot = (ch: string): SpecCell => (ch === ' ' ? '·' : ch);
/** A finished line: exactly W spots, spaces drawn as dots. */
const line = (s: string): SpecCell[] => [...s.padEnd(W, ' ')].map(dot);
/** A line still being measured: unused spots stay empty. */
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
  title: 'How Text Justification works',
  kicker: 'A newspaper column 10 spots wide, and spaces shared out fairly',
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
        footer: 'The last line and one-word lines just sit on the left.',
      },
    },
    {
      id: 'where-spaces',
      label: 'Where do spaces go?',
      title: 'Where do the spare spaces go?',
      tone: 'pink',
      body: [
        'Line 1 holds a, cat, sat: 7 letters, so 3 spaces must fit in 2 gaps. They can’t split evenly — one gap gets an extra.',
        'Padding the end makes a ragged edge. The rule says: spread spaces evenly, and give any [[orange|extra]] to the **leftmost** gaps.',
      ],
      note: 'Fair means the gaps differ by at most one space.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to fill line 1',
        cards: [
          {
            title: 'Pad the end',
            lines: ['a·cat·sat·', 'right edge ragged'],
            value: '✗',
            tone: 'red',
          },
          {
            title: 'Extras right',
            lines: ['a·cat··sat', 'extra goes right', 'breaks the rule'],
            value: '✗',
            tone: 'orange',
          },
          {
            title: 'Extras left',
            lines: ['a··cat·sat', 'extra goes left', 'edges straight'],
            value: '✓',
            tone: 'green',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'pack',
      label: 'Pack a line',
      title: 'Take words while they fit',
      tone: 'orange',
      body: [
        'Measure greedily: start with the first word, then add “one space + the next word” while the line stays ≤ 10.',
        'The first word that would [[red|overflow]] starts the next line. Nothing is written yet: the code only **measures** lineLen; we pencil the words in to show it.',
      ],
      note: 'lineLen counts the letters plus one space between each pair of words.',
      scene: {
        ...column,
        headline: 'Line 1: how many words fit?',
        cells: [blank(), blank(), blank(), blank()],
        frames: [
          {
            hint: 'An empty line, 10 spots wide. Start measuring: the first word, “a”, always goes on.',
            board: [{ label: 'lineLen', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Measuring, not writing yet: “a” takes 1 spot, so lineLen = 1.',
            values: [draft('a'), blank(), blank(), blank()],
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'lineLen', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Measure “cat”: 1 space + 3 letters. lineLen 1 + 4 = 5 ≤ 10, so it fits.',
            values: [draft('a cat'), blank(), blank(), blank()],
            marks: [{ r: 0, c: 1, c2: 4, tone: 'blue', style: 'fill' }],
            board: [{ label: 'lineLen', value: '1 + 4 = 5', tone: 'blue' }],
          },
          {
            hint: 'Measure “sat”: 1 space + 3 letters. lineLen 5 + 4 = 9 ≤ 10, so it fits.',
            values: [draft('a cat sat'), blank(), blank(), blank()],
            marks: [{ r: 0, c: 5, c2: 8, tone: 'blue', style: 'fill' }],
            board: [{ label: 'lineLen', value: '5 + 4 = 9', tone: 'blue' }],
          },
          {
            hint: 'Measure “on”: 9 + 3 = 12 > 10. Too wide, so stop measuring: line 1 is a, cat, sat.',
            marks: [
              { r: 0, c: 0, c2: 8, tone: 'green', style: 'ring' },
              { r: 0, c: 9, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'lineLen', value: '9', tone: 'green' },
              { label: 'on?', value: '9 + 3 = 12 ✗', tone: 'red' },
            ],
            say: { text: 'only 1 spot left — “on” waits for line 2', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'spread',
      label: 'Share the spaces',
      title: 'Share the spaces, extras to the left',
      tone: 'green',
      body: [
        'Line 1 has 3 words, so [[blue|2 gaps]]. Its letters take 7 spots, so 10 − 7 = 3 spaces to share.',
        '3 ÷ 2 = 1 space per gap, with 1 left over. The leftover goes to the [[orange|first gap]].',
      ],
      note: 'perGap = 3 / 2 = 1, extra = 3 % 2 = 1: gaps number 0 … extra − 1 get one more.',
      scene: {
        ...column,
        headline: 'Line 1: 3 spaces into 2 gaps',
        cells: [draft('a cat sat'), blank(), blank(), blank()],
        frames: [
          {
            hint: 'Letters: a + cat + sat = 7. Spaces to share: 10 − 7 = 3, over 2 gaps.',
            marks: [
              { r: 0, c: 1, tone: 'blue', style: 'ring' },
              { r: 0, c: 5, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'letters', value: '7', tone: 'teal' },
              { label: 'spaces', value: '3', tone: 'blue' },
              { label: 'gaps', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Each gap gets 1; the 1 extra goes to the left gap. Gaps: 2, 1 → “a··cat·sat”.',
            fresh: true,
            values: [L1, blank(), blank(), blank()],
            marks: [
              { r: 0, c: 1, c2: 2, tone: 'orange', style: 'fill' },
              { r: 0, c: 6, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'perGap', value: '3 ÷ 2 = 1', tone: 'blue' },
              { label: 'extra', value: '3 % 2 = 1', tone: 'orange' },
              { label: 'gaps', value: '2, 1', tone: 'green' },
            ],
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
        'Line 2 has one gap, so it gets **all** the spaces. A line with just [[purple|one word]] has no gap at all — it sits on the left and is padded on the right.',
        'The [[teal|last line]] is also left-aligned: one space between words, padding at the end.',
      ],
      note: 'Rule: last line or one word → left-align. Otherwise → share the spaces.',
      scene: {
        ...column,
        headline: 'Lines 2, 3 and 4',
        cells: [L1, draft('on the'), blank(), blank()],
        frames: [
          {
            hint: 'Line 2 measures “on the” = 6. “wonderful” would make 6 + 10 = 16 > 10, so stop.',
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 5, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'lineLen', value: '6', tone: 'blue' },
              { label: 'wonderful?', value: '6 + 10 = 16 ✗', tone: 'red' },
            ],
          },
          {
            hint: '2 words → 1 gap. Letters 5, so all 10 − 5 = 5 spaces go in that one gap.',
            fresh: true,
            values: [L1, L2, blank(), blank()],
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 2, c2: 6, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'spaces', value: '5', tone: 'blue' },
              { label: 'gaps', value: '1', tone: 'blue' },
              { label: 'perGap', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Line 3: “wonderful” = 9; “mat” would make 13. One word → left, pad 1 space.',
            values: [L1, L2, L3, blank()],
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 8, tone: 'purple', style: 'ring' },
              { r: 2, c: 9, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'lineLen', value: '9', tone: 'purple' },
              { label: 'mat?', value: '9 + 4 = 13 ✗', tone: 'red' },
              { label: 'words', value: '1 → left', tone: 'purple' },
            ],
          },
          {
            hint: 'Line 4: “mat” and no words left — the last line. Left-align, pad 7 spaces.',
            values: [L1, L2, L3, L4],
            marks: [
              { r: 0, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 1, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 9, tone: 'green', style: 'done' },
              { r: 3, c: 0, c2: 2, tone: 'teal', style: 'ring' },
              { r: 3, c: 3, c2: 9, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'lineLen', value: '3', tone: 'teal' },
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
            hint: 'Every row fills spots 1 to 10. Shared spaces in orange, padding in teal.',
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
        'Each pass of the outer loop builds one line: the inner loop packs words i … j − 1, then one of two branches writes the line — left-aligned, or with shared spaces.',
      ],
      note: 'Every word is packed once and every spot of the output is written once.',
      scene: {
        kind: 'code',
        code: "import \"strings\"\n\nfunc fullJustify(words []string, maxWidth int) []string {\n\tvar res []string\n\ti := 0\n\tfor i < len(words) {\n\t\tlineLen := len(words[i])\n\t\tj := i + 1\n\t\tfor j < len(words) && lineLen+1+len(words[j]) <= maxWidth {\n\t\t\tlineLen += 1 + len(words[j])\n\t\t\tj++\n\t\t}\n\t\tnumWords := j - i\n\t\tvar sb strings.Builder\n\t\tif j == len(words) || numWords == 1 {\n\t\t\tsb.WriteString(words[i])\n\t\t\tfor k := i + 1; k < j; k++ {\n\t\t\t\tsb.WriteByte(' ')\n\t\t\t\tsb.WriteString(words[k])\n\t\t\t}\n\t\t\tfor sb.Len() < maxWidth {\n\t\t\t\tsb.WriteByte(' ')\n\t\t\t}\n\t\t} else {\n\t\t\ttotalSpaces := maxWidth - (lineLen - (numWords - 1))\n\t\t\tperGap := totalSpaces / (numWords - 1)\n\t\t\textra := totalSpaces % (numWords - 1)\n\t\t\tfor k := i; k < j; k++ {\n\t\t\t\tsb.WriteString(words[k])\n\t\t\t\tif k < j-1 {\n\t\t\t\t\tgaps := perGap\n\t\t\t\t\tif k-i < extra {\n\t\t\t\t\t\tgaps++\n\t\t\t\t\t}\n\t\t\t\t\tfor g := 0; g < gaps; g++ {\n\t\t\t\t\t\tsb.WriteByte(' ')\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tres = append(res, sb.String())\n\t\ti = j\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'var res []string',
            note: 'the finished column, line by line',
            tone: 'pink',
            role: 'setup',
            why: 'Each built line is appended here; the answer has 4 lines.',
          },
          {
            match: 'i := 0',
            note: 'i: first word of the next line',
            tone: 'blue',
            role: 'setup',
            why: 'i marks where the line being built starts: a, then on, wonderful, mat.',
          },
          {
            match: 'for i < len(words) {',
            note: 'build lines until words run out',
            tone: 'blue',
            role: 'loop',
            why: 'Each pass packs and writes one 10-spot line.',
          },
          {
            match: 'lineLen := len(words[i])',
            note: 'the first word always goes on',
            tone: 'blue',
            role: 'setup',
            why: 'Every word fits in 10 spots, so a line always takes at least its first word.',
          },
          {
            match: 'j := i + 1',
            note: 'j: the next word to try',
            tone: 'blue',
            role: 'setup',
            why: 'j runs right; the line will hold words i … j − 1.',
          },
          {
            match: 'lineLen+1+len(words[j]) <= maxWidth',
            note: 'space + next word still fits?',
            tone: 'blue',
            role: 'loop',
            why: 'Line 1: a(1) + cat → 5, + sat → 9; on would make 12 > 10, so it waits.',
          },
          {
            match: 'lineLen += 1 + len(words[j])',
            note: 'pencil the word in',
            tone: 'blue',
            role: 'update',
            why: "Only measuring so far: one space plus the word's letters.",
          },
          {
            match: 'j++',
            note: 'try the word after',
            tone: 'blue',
            role: 'move',
            why: 'j stops on the first word that would [[red|overflow]].',
          },
          {
            match: 'numWords := j - i',
            note: 'how many words on this line',
            tone: 'green',
            role: 'setup',
            why: 'Line 1 has 3 words, so 2 gaps to share spaces between.',
          },
          {
            match: 'var sb strings.Builder',
            note: 'a blank 10-spot line',
            tone: 'green',
            role: 'setup',
            why: 'The line is written left to right into a builder.',
          },
          {
            match: 'if j == len(words) || numWords == 1',
            note: 'last line or one word: left-align',
            tone: 'teal',
            role: 'branch',
            why: 'wonderful (one word) and mat (last line) have no gaps to stretch, so they sit on the left.',
          },
          {
            match: 'sb.WriteString(words[i])',
            note: 'write the first word',
            tone: 'teal',
            role: 'push',
            why: 'A left-aligned line starts with its first word at the edge.',
          },
          {
            match: 'for k := i + 1; k < j; k++ {',
            note: 'the rest of the line’s words',
            tone: 'teal',
            role: 'loop',
            why: 'Each later word gets exactly one space before it.',
          },
          {
            match: "sb.WriteByte(' ')",
            note: 'one plain space',
            tone: 'teal',
            role: 'push',
            why: 'Left-aligned lines use single spaces between words.',
          },
          {
            match: 'sb.WriteString(words[k])',
            note: 'then the word',
            tone: 'teal',
            role: 'push',
            why: 'Words keep their order along the line.',
          },
          {
            match: 'for sb.Len() < maxWidth',
            note: 'pad the right end with spaces',
            tone: 'teal',
            role: 'loop',
            why: 'wonderful is 9 spots, so one space pads it to 10; mat gets 7.',
          },
          {
            match: "sb.WriteByte(' ')",
            note: 'one more padding space',
            tone: 'teal',
            role: 'push',
            why: 'Padding goes only on the right, so the left edge stays straight.',
          },
          {
            match: 'totalSpaces := maxWidth',
            note: 'spots left after the letters',
            tone: 'orange',
            role: 'setup',
            why: 'lineLen minus its single spaces is the letters: line 1 has 7, so 10 − 7 = 3 spaces.',
          },
          {
            match: 'perGap := ',
            note: 'every gap gets this many',
            tone: 'green',
            role: 'setup',
            why: "3 spaces ÷ 2 gaps = 1 each; line 2's one gap gets all 5.",
          },
          {
            match: 'extra := ',
            note: 'the leftover spaces',
            tone: 'orange',
            role: 'setup',
            why: '3 % 2 = 1 space is left over to hand out.',
          },
          {
            match: 'for k := i; k < j; k++ {',
            note: 'write each word of the line',
            tone: 'green',
            role: 'loop',
            why: 'Words go down in order, each followed by its gap.',
          },
          {
            match: 'sb.WriteString(words[k])',
            note: 'write the word',
            tone: 'green',
            role: 'push',
            why: 'a, then cat, then sat on line 1.',
          },
          {
            match: 'if k < j-1 {',
            note: 'a gap after this word?',
            tone: 'green',
            role: 'branch',
            why: 'The last word ends the line, so no gap follows it.',
          },
          {
            match: 'gaps := perGap',
            note: 'this gap’s even share',
            tone: 'green',
            role: 'setup',
            why: 'Every gap starts with the even share: 1 space on line 1.',
          },
          {
            match: 'if k-i < extra',
            note: 'the leftmost gaps get one more',
            tone: 'orange',
            role: 'compare',
            why: 'Extras go to the [[orange|first]] gaps, so line 1 gets gaps of 2 then 1.',
          },
          {
            match: 'gaps++',
            note: 'one extra space here',
            tone: 'orange',
            role: 'update',
            why: 'The first gap of line 1 grows to 2: a··cat.',
          },
          {
            match: 'for g := 0; g < gaps; g++ {',
            note: 'write this gap',
            tone: 'green',
            role: 'loop',
            why: 'The gap is written one space at a time.',
          },
          {
            match: "sb.WriteByte(' ')",
            note: 'one space of the gap',
            tone: 'green',
            role: 'push',
            why: 'Shared spaces make both edges straight: a··cat·sat is exactly 10.',
          },
          {
            match: 'res = append(res, sb.String())',
            note: 'the line is done: keep it',
            tone: 'pink',
            role: 'push',
            why: 'Every line added is exactly 10 spots wide.',
          },
          {
            match: 'i = j',
            note: 'the next line starts at the word that overflowed',
            tone: 'purple',
            role: 'move',
            why: 'on starts line 2 because it did not fit on line 1.',
          },
          {
            match: 'return res',
            note: 'the four justified lines',
            tone: 'pink',
            role: 'result',
            why: '"a  cat sat", "on     the", "wonderful ", "mat       ".',
          },
        ],
        cost: {
          time: 'one pass; each output spot is written once → O(lines × W)',
          space: 'the output lines → O(lines × W)',
        },
      },
    },
  ],
};

export default spec;
