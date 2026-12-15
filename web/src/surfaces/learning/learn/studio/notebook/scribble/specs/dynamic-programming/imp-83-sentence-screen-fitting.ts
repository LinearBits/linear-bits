import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: sentence = ["i", "like", "pie"], rows = 4, cols = 6 → 2. Tape "i like pie " has n = 11. */

const e = '';
const sp = '␣';

const tape: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'tape', values: ['i', sp, 'l', 'i', 'k', 'e', sp, 'p', 'i', 'e', sp] }],
};

const row0: SpecCell[] = ['i', e, 'l', 'i', 'k', 'e'];
const row1: SpecCell[] = ['p', 'i', 'e', e, 'i', e];
const row2: SpecCell[] = ['l', 'i', 'k', 'e', e, e];
const row3: SpecCell[] = ['p', 'i', 'e', e, 'i', e];
const none: SpecCell[] = [e, e, e, e, e, e];

const spec: ScribbleSpec = {
  itemId: 'imp-83-sentence-screen-fitting',
  title: 'How Sentence Screen Fitting works',
  kicker: 'A tiny bakery sign, a slogan on repeat, and a tape that loops forever',
  steps: [
    {
      id: 'story',
      label: 'The bakery sign',
      title: 'How many slogans fit?',
      tone: 'teal',
      body: [
        'A bakery has a tiny sign: [[blue|4 rows]] of [[blue|6 letters]]. It shows the slogan [[orange|i like pie]] over and over.',
        'Words are never split across rows, and words on a row need one space between them. How many **complete** slogans fit on the sign?',
      ],
      note: 'A new copy of the slogan starts right after the last one, even mid-row.',
      scene: {
        kind: 'story',
        headline: 'Slogan on repeat, 4 × 6 sign',
        props: [
          { icon: 'letters', label: 'Slogan', sub: 'i like pie', tone: 'orange' },
          { icon: 'phone', label: 'Tiny sign', sub: '4 rows × 6 cols', tone: 'blue' },
          { icon: 'magnifier', label: 'How many?', sub: 'full slogans', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'repeat', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Never split a word. One space between words.',
      },
    },
    {
      id: 'by-hand',
      label: 'Fill it by hand',
      title: 'Fill the sign by hand',
      tone: 'blue',
      body: [
        'Write word after word. If the next word doesn’t fit on this row, it moves down to the next one.',
        'Row 3 is the interesting one: after “like ” only 1 box is left, and “pie” needs 3.',
      ],
      note: 'Blank boxes are spaces or unused room.',
      scene: {
        kind: 'grid',
        headline: 'The sign, row by row',
        rowLabels: ['1', '2', '3', '4'],
        cells: [none, none, none, none],
        frames: [
          {
            hint: 'Row 1: “i like” fills all 6 boxes exactly.',
            values: [row0, none, none, none],
            marks: [{ r: 0, c: 0, c2: 5, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Row 2: “pie” ends slogan #1, then “i”. “like” won’t fit in what is left.',
            values: [row0, row1, none, none],
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 4, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'slogans', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Row 3: “like”, a space, and 1 box left — too small for “pie”.',
            values: [row0, row1, row2, none],
            marks: [
              { r: 2, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 2, c: 5, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'slogans', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Row 4: “pie” ends slogan #2, then “i” starts a third that never finishes.',
            values: [row0, row1, row2, row3],
            marks: [
              { r: 3, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 4, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'slogans', value: '2', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'too-slow',
      label: 'Letter by letter?',
      title: 'Letter by letter is slow',
      tone: 'pink',
      body: [
        'Filling a sign by hand means touching every box. A real sign can be 20,000 rows by 20,000 columns — that is 400 million boxes.',
        'Better: **jump a whole row at once**, then fix up only the edge of the row.',
      ],
      note: 'The fix-up never moves back more than one word.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the sign',
        cards: [
          {
            title: 'Box by box',
            lines: ['place every letter', '20,000 × 20,000 boxes', '= 400 million steps'],
            value: 'slow',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Jump a row',
            lines: ['jump 6 letters at once', 'then fix the row’s edge', 'a few steps per row'],
            value: 'fast',
            tone: 'green',
            icon: 'rocket',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tape',
      label: 'The looping tape',
      title: 'One tape that loops forever',
      tone: 'orange',
      body: [
        'Glue the slogan and one space into a tape: [[orange|i␣like␣pie␣]] — 11 boxes. Its end joins its start, so it loops forever.',
        'The sign just reads the tape. A number [[purple|start]] says where the next row begins. One full lap of the tape = one whole slogan.',
      ],
      note: '␣ is a space. The space at the end separates one slogan from the next.',
      scene: {
        ...tape,
        headline: 'i␣like␣pie␣ — then back to the start',
        frames: [
          {
            hint: '11 boxes: “i”, space, “like”, space, “pie”, space. Spot 10 loops back to spot 0.',
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { from: 2, to: 5, tone: 'orange', style: 'bracket' },
              { from: 7, to: 9, tone: 'orange', style: 'bracket' },
            ],
            hops: [{ from: 10, to: 0, tone: 'purple', label: 'loop' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Jump and fix',
      title: 'Jump a row, then fix the edge',
      tone: 'green',
      body: [
        'For each row: add 6 to [[purple|start]]. The spot on the loop is start mod 11 — the remainder after dividing by 11.',
        'If that spot is a space, the row ended right after a word — skip the space. If it is in the **middle** of a word, back up to that word’s first letter; it moves to the next row.',
      ],
      note: 'start keeps growing past 11; we never reset it. That is how it counts laps.',
      scene: {
        ...tape,
        headline: 'start jumps by 6 each row',
        frames: [
          {
            hint: 'Before row 1: start = 0, the tape’s first letter.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            board: [
              { label: 'start', value: '0', tone: 'purple' },
              { label: 'laps', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 1 shows spots 0–5, “i like”. Jump: start = 0 + 6 = 6.',
            pointers: [{ at: 6, label: 'start', tone: 'purple' }],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'start', value: '6', tone: 'purple' },
              { label: 'spot', value: '6', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 6 is a space: the row ended at a word’s end. Skip it → start = 7.',
            pointers: [{ at: 7, label: 'start', tone: 'purple' }],
            marks: [{ from: 6, tone: 'green', style: 'cross' }],
            hops: [{ from: 6, to: 7, tone: 'green', label: '+1' }],
            board: [
              { label: 'start', value: '7', tone: 'purple' },
              { label: 'spot', value: '7', tone: 'purple' },
            ],
          },
          {
            hint: 'Row 2: jump to start = 13. That is spot 13 mod 11 = 2 — around the loop.',
            pointers: [{ at: 2, label: 'start', tone: 'purple' }],
            marks: [
              { from: 7, to: 10, tone: 'blue', style: 'bracket' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'start', value: '13', tone: 'purple' },
              { label: 'spot', value: '2', tone: 'purple' },
              { label: 'laps', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Spot 2 is “l”, and the box before it is a space: a word starts here. No fix.',
            pointers: [{ at: 2, label: 'start', tone: 'purple' }],
            marks: [
              { from: 1, tone: 'green', style: 'ring' },
              { from: 2, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '13', tone: 'purple' },
              { label: 'laps', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3: jump to start = 19 → spot 8. That is inside “pie”!',
            pointers: [{ at: 8, label: 'start', tone: 'red' }],
            marks: [
              { from: 2, to: 7, tone: 'blue', style: 'bracket' },
              { from: 7, to: 9, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '19', tone: 'purple' },
              { label: 'spot', value: '8', tone: 'red' },
            ],
          },
          {
            hint: 'Back up to the start of “pie”: start = 18 (spot 7). “pie” waits for row 4.',
            pointers: [{ at: 7, label: 'start', tone: 'purple' }],
            marks: [{ from: 2, to: 6, tone: 'blue', style: 'bracket' }],
            hops: [{ from: 8, to: 7, tone: 'red', label: '−1' }],
            board: [
              { label: 'start', value: '18', tone: 'purple' },
              { label: 'spot', value: '7', tone: 'purple' },
            ],
          },
          {
            hint: 'Row 4: jump to start = 24 → spot 2, the “l” of “like”. A word starts here. No fix.',
            pointers: [{ at: 2, label: 'start', tone: 'purple' }],
            marks: [
              { from: 7, to: 10, tone: 'blue', style: 'bracket' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'start', value: '24', tone: 'purple' },
              { label: 'spot', value: '2', tone: 'purple' },
              { label: 'laps', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'All 4 rows done. start = 24 boxes of tape read: 24 ÷ 11 = 2 full laps.',
            pointers: [{ at: 2, label: 'start', tone: 'purple' }],
            marks: [{ from: 0, to: 10, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'start', value: '24', tone: 'purple' },
              { label: 'laps', value: '24 ÷ 11 = 2', tone: 'pink' },
            ],
            say: { text: 'return 24 / 11 = 2', tone: 'pink' },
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
        'The tape was read for 24 boxes: two full laps of 11, plus “i␣” of a third. So [[pink|2]] complete slogans fit — the same as filling the sign by hand.',
      ],
      note: 'Answer: 2. The jump-and-fix walk never wrote a single letter on the sign.',
      scene: {
        kind: 'grid',
        headline: 'Two full slogans, and a lonely “i”',
        rowLabels: ['1', '2', '3', '4'],
        cells: [row0, row1, row2, row3],
        frames: [
          {
            hint: 'Slogan #1 ends on row 2, slogan #2 ends on row 4.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, c2: 3, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, c2: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '2', tone: 'pink' }],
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
        'The tape is a string, start is one number, and the loop is “mod n”. Each row is one jump and a tiny fix.',
      ],
      note: 'w = the longest word: backing up never goes further than one word.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc wordsTyping(sentence []string, rows int, cols int) int {\n\ts := strings.Join(sentence, " ") + " "\n\tn := len(s)\n\tstart := 0\n\tfor i := 0; i < rows; i++ {\n\t\tstart += cols\n\t\tif s[start%n] == \' \' {\n\t\t\tstart++\n\t\t} else {\n\t\t\tfor start > 0 && s[(start-1)%n] != \' \' {\n\t\t\t\tstart--\n\t\t\t}\n\t\t}\n\t}\n\treturn start / n\n}\n',
        notes: [
          {
            match: 's := strings.Join',
            note: 'the looping tape: words + spaces',
            tone: 'orange',
            role: 'setup',
            why: 'Gluing the slogan and one space into a tape turns the sign into reading one loop over and over.',
          },
          {
            match: 'n := len(s)',
            note: 'one lap = one whole slogan',
            tone: 'orange',
            role: 'setup',
            why: '“i like pie ” is 11 boxes, so every 11 boxes read is one complete slogan.',
          },
          {
            match: 'start := 0',
            note: 'where the next row begins',
            tone: 'purple',
            role: 'setup',
            why: 'One number tracks how much of the endless tape the sign has used so far.',
          },
          {
            match: 'for i := 0; i < rows',
            note: 'one row of the sign at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Jumping a whole row at once beats touching every box of a huge sign.',
          },
          {
            match: 'start += cols',
            note: 'jump a whole row ahead',
            tone: 'purple',
            role: 'update',
            why: 'Pretend the row takes 6 more boxes of tape, then fix the edge.',
          },
          {
            match: "if s[start%n] == ' '",
            note: 'landed on a space? skip it',
            tone: 'green',
            role: 'branch',
            why: 'The row ended right after a word, and the space isn’t needed at the start of the next row.',
          },
          {
            match: 'start++',
            note: 'the next row starts on a word',
            tone: 'green',
            role: 'move',
            why: 'Skipping the space means the next row begins with a fresh word.',
          },
          {
            match: 'for start > 0',
            note: 'inside a word: back up to its start',
            tone: 'red',
            role: 'loop',
            why: 'Words are never split, so the cut-off word moves down to the next row.',
          },
          {
            match: 'start--',
            note: 'one box back',
            tone: 'red',
            role: 'move',
            why: 'Back up until the box before is a space — then start is a word’s first letter.',
          },
          {
            match: 'return start / n',
            note: 'full laps of the tape = full slogans',
            tone: 'pink',
            role: 'result',
            why: '24 boxes read is two full laps of 11, so [[pink|2]] slogans fit.',
          },
        ],
        cost: {
          time: 'each row: one jump + at most one word back → O(rows · w)',
          space: 'just the tape → O(length of the sentence)',
        },
      },
    },
  ],
};

export default spec;
