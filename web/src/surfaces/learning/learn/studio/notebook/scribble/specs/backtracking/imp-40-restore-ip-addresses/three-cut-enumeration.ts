import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-40-restore-ip-addresses/three-cut-enumerationPart2';

/*
 * Example: digits "101023" → 5 addresses (in the order the loops find them):
 *   1.0.10.23, 1.0.102.3, 10.1.0.23, 10.10.2.3, 101.0.2.3.
 * Instrumented trace of the three loops (end1/end2/end3 = firstEnd/secondEnd/thirdEnd):
 *   end1 1 "1"  → end2 2 "0"  → end3 3 "1"|"023" ✗ · 4 "10"|"23" ✓ · 5 "102"|"3" ✓
 *               → end2 3 "01" ✗ · end2 4 "010" ✗
 *   end1 2 "10" → end2 3 "1"  → end3 4 "0"|"23" ✓ · 5 "02" ✗ · 6 "023" ✗
 *               → end2 4 "10" → end3 5 "2"|"3" ✓ · 6 "23"|"" ✗
 *               → end2 5 "102" → end3 6 "3"|"" ✗
 *   end1 3 "101" → end2 4 "0" → end3 5 "2"|"3" ✓ · 6 "23"|"" ✗
 *                → end2 5 "02" ✗ · end2 6 "023" ✗
 * 11 tries of the third loop. "111111111111" makes 27, the most any input can.
 */

const digits = [1, 0, 1, 0, 2, 3];

type Marks = NonNullable<ArrayFrame['marks']>;
type Pointers = NonNullable<ArrayFrame['pointers']>;
const p1 = (to: number): Marks[number] => ({ from: 0, to, tone: 'pink', style: 'bracket' });
const p2 = (from: number, to: number): Marks[number] => ({
  from,
  to,
  tone: 'blue',
  style: 'bracket',
});
const p3 = (from: number, to: number): Marks[number] => ({
  from,
  to,
  tone: 'orange',
  style: 'bracket',
});
const p4 = (from: number): Marks[number] => ({ from, to: 5, tone: 'green', style: 'bracket' });
const bad = (from: number, to: number): Marks[number] => ({
  from,
  to,
  tone: 'red',
  style: 'cross',
});
const ends = (e1: number, e2?: number, e3?: number): Pointers => [
  { at: e1, label: 'end1', tone: 'pink' },
  ...(e2 === undefined ? [] : [{ at: e2, label: 'end2', tone: 'blue' as const }]),
  ...(e3 === undefined ? [] : [{ at: e3, label: 'end3', tone: 'orange' as const }]),
];
const found = (n: number) => ({ label: 'found', value: String(n), tone: 'green' as const });
const fresh = (n: number, address: string) => [
  found(n),
  { label: 'new', value: address, tone: 'green' as const },
];

const spec: ScribbleSpec = {
  itemId: 'imp-40-restore-ip-addresses',
  solution: {
    approachId: 'three-cut-enumeration',
    label: 'Three-cut enumeration',
    file: 'variants/three-cut-enumeration.go',
  },
  title: 'Restore IP Addresses with three cuts',
  kicker: 'Three nested loops, one per missing dot, and four parts to check',
  steps: [
    {
      id: 'story',
      label: 'The lost dots',
      title: 'Put the three dots back',
      tone: 'teal',
      body: [
        'Every computer on the internet has an address like **10.1.0.23**: four numbers with dots between them.',
        'Sam copied an address onto a note, but the dots got smudged away. Only [[orange|101023]] is left. Where could the three dots go? Find **every** address that could be real.',
      ],
      note: 'The digits stay in order. We only choose where the three dots go.',
      scene: {
        kind: 'story',
        headline: 'Six digits, three missing dots',
        props: [
          { icon: 'scroll', label: 'Smudged note', sub: '101023', tone: 'orange' },
          { icon: 'server', label: 'Real address', sub: '4 parts, 3 dots', tone: 'blue' },
          { icon: 'magnifier', label: 'Every way', sub: 'find them all', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'add 3 dots', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: try every place for the three dots.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Grow parts, or try every cut?',
      tone: 'pink',
      body: [
        'The main way places one part at a time, goes deeper, and backs up when a part breaks the rules.',
        'This way simply tries every place for the [[green|three dots]]: one loop per dot, each inside the one before. A part has 1 to 3 digits, so each loop has at most 3 turns. No recursion, nothing to undo.',
      ],
      note: 'Not a race: 11 counts only the innermost loop. Add the outer loops’ 3 + 9 turns and it is 23, about the same as the 18 calls.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to place the dots',
        cards: [
          {
            title: 'Grow parts',
            lines: ['pick a part, go deeper', 'back up, try longer', 'the main way'],
            value: '18 calls',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Three cuts',
            lines: ['one loop for each dot', 'check the four parts', 'at most 3 × 3 × 3 tries'],
            value: '11 tries',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Same 5 addresses. Here we follow the three loops.',
      },
    },
    {
      id: 'rules',
      label: 'Part rules',
      title: 'Not every piece is a real part',
      tone: 'orange',
      body: [
        'Each part of an address must be a number from **0 to 255**, so it has 1 to 3 digits.',
        'And a part may not start with a [[red|0]] unless it is just “0”. So “0” is fine, but “02” and “023” are not.',
      ],
      note: 'One small check, isIPPart, tests every part against these rules.',
      scene: {
        kind: 'cards',
        headline: 'When is a piece a real part?',
        cards: [
          {
            title: 'Wrong length',
            lines: ['4 digits or more', 'or no digits'],
            value: '1010 ✗',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Starts with 0',
            lines: ['like 02 or 023', '0 alone is fine'],
            value: '023 ✗',
            tone: 'orange',
            icon: 'bomb',
          },
          {
            title: 'Good part',
            lines: ['1 to 3 digits', 'no extra 0, ≤ 255'],
            value: '102 ✓',
            tone: 'green',
            icon: 'gem',
            wins: true,
          },
        ],
        footer: 'Too big counts too: 256 has 3 digits but is over 255.',
      },
    },
    {
      id: 'cuts',
      label: 'Three cuts',
      title: 'Three cuts make four parts',
      tone: 'purple',
      body: [
        '**end1** is where part 1 ends: the first dot goes just before that box. **end2** and **end3** place the other two dots. Whatever is left after end3 is part 4.',
        'Each end sits 1 to 3 boxes after the one before it, because a part has 1 to 3 digits.',
      ],
      note: 'In the code these are firstEnd, secondEnd and thirdEnd.',
      scene: {
        kind: 'array',
        headline: 'end1 = 2, end2 = 3, end3 = 4',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'Dots before boxes 2, 3 and 4 give 10 . 1 . 0 . 23.',
            pointers: ends(2, 3, 4),
            marks: [p1(1), p2(2, 2), p3(3, 3), p4(4)],
            board: [{ label: 'address', value: '10.1.0.23', tone: 'green' }],
          },
          {
            hint: 'end1 can be 1, 2 or 3. end2 is 1 to 3 after end1, end3 1 to 3 after end2.',
            pointers: ends(2, 3, 4),
            marks: [p1(1), p2(2, 2), p3(3, 3), p4(4)],
            board: [
              { label: 'end1', value: '1 to 3', tone: 'pink' },
              { label: 'end2', value: 'end1 + 1 to 3', tone: 'blue' },
              { label: 'end3', value: 'end2 + 1 to 3', tone: 'orange' },
            ],
            say: { text: 'part 4 = the digits after end3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'end1-is-1',
      label: 'end1 = 1',
      title: 'Part 1 = “1”',
      tone: 'blue',
      body: [
        'The outer loop starts with the shortest part 1. Each loop checks its own part before the next loop starts, and the innermost loop checks [[orange|part 3]] and [[green|part 4]] together.',
      ],
      note: 'A bad part just skips that one turn (continue). The loop goes on with one digit more.',
      scene: {
        kind: 'array',
        headline: 'end1 = 1: part 1 is “1”',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'end1 = 1: part 1 = “1”. A good part, so the second loop starts.',
            pointers: ends(1),
            marks: [p1(0)],
            board: [found(0)],
          },
          {
            hint: 'end2 = 2: part 2 = “0”. A lone 0 is fine.',
            pointers: ends(1, 2),
            marks: [p1(0), p2(1, 1)],
            board: [found(0)],
          },
          {
            hint: 'end3 = 3: part 3 = “1”, part 4 = “023”. Part 4 starts with 0 ✗',
            pointers: ends(1, 2, 3),
            marks: [p1(0), p2(1, 1), p3(2, 2), bad(3, 5)],
            board: [found(0)],
          },
          {
            hint: 'end3 = 4: part 3 = “10”, part 4 = “23”. All four good! Found 1.0.10.23',
            pointers: ends(1, 2, 4),
            marks: [p1(0), p2(1, 1), p3(2, 3), p4(4)],
            board: fresh(1, '1.0.10.23'),
          },
          {
            hint: 'end3 = 5: part 3 = “102”, part 4 = “3”. Found 1.0.102.3',
            pointers: ends(1, 2, 5),
            marks: [p1(0), p2(1, 1), p3(2, 4), p4(5)],
            board: fresh(2, '1.0.102.3'),
          },
          {
            hint: 'end3 stops at end2 + 3 = 5. Next, end2 = 3: part 2 = “01” starts with 0 ✗',
            pointers: ends(1, 3),
            marks: [p1(0), bad(1, 2)],
            board: [found(2)],
          },
          {
            hint: 'end2 = 4: part 2 = “010” ✗ too. end2 stops at end1 + 3 = 4.',
            pointers: ends(1, 4),
            marks: [p1(0), bad(1, 3)],
            board: [found(2)],
            say: { text: 'a bad part skips its turn; the loop goes on', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'end1-is-2',
      label: 'end1 = 2',
      title: 'Part 1 = “10”',
      tone: 'orange',
      body: [
        'The outer loop moves on: part 1 = “10”. Now the parts after it shift one box right.',
        'Watch for a new way to fail: if end3 reaches the very end, part 4 is [[red|empty]], and an empty part is not a number.',
      ],
      note: 'The dashed box past the end means end3 = 6: no digits are left for part 4.',
      scene: {
        kind: 'array',
        headline: 'end1 = 2: part 1 is “10”',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'end1 = 2: part 1 = “10”. end2 = 3: part 2 = “1”. Both good.',
            pointers: ends(2, 3),
            marks: [p1(1), p2(2, 2)],
            board: [found(2)],
          },
          {
            hint: 'end3 = 4: part 3 = “0”, part 4 = “23”. Found 10.1.0.23',
            pointers: ends(2, 3, 4),
            marks: [p1(1), p2(2, 2), p3(3, 3), p4(4)],
            board: fresh(3, '10.1.0.23'),
          },
          {
            hint: 'end3 = 5: part 3 = “02” starts with 0 ✗',
            pointers: ends(2, 3, 5),
            marks: [p1(1), p2(2, 2), bad(3, 4)],
            board: [found(3)],
          },
          {
            hint: 'end3 = 6: part 3 = “023” ✗, and part 4 would be empty anyway.',
            pointers: ends(2, 3, 6),
            marks: [p1(1), p2(2, 2), bad(3, 5)],
            board: [found(3)],
          },
          {
            hint: 'end2 = 4: part 2 = “10”. end3 = 5: “2” and “3”. Found 10.10.2.3',
            pointers: ends(2, 4, 5),
            marks: [p1(1), p2(2, 3), p3(4, 4), p4(5)],
            board: fresh(4, '10.10.2.3'),
          },
          {
            hint: 'end3 = 6: part 3 = “23” is fine, but part 4 is empty ✗',
            pointers: ends(2, 4, 6),
            marks: [p1(1), p2(2, 3), p3(4, 5)],
            board: [found(4)],
            say: { text: 'an empty part is not a number', tone: 'red' },
          },
          {
            hint: 'end2 = 5: part 2 = “102”. end3 = 6: part 3 = “3”, part 4 empty ✗',
            pointers: ends(2, 5, 6),
            marks: [p1(1), p2(2, 4), p3(5, 5)],
            board: [found(4)],
          },
        ],
      },
    },
    {
      id: 'end1-is-3',
      label: 'end1 = 3',
      title: 'Part 1 = “101”',
      tone: 'green',
      body: [
        'Last turn of the outer loop: part 1 = “101”, its longest. Only three digits are left for parts 2, 3 and 4.',
      ],
      note: 'end1 never tries 4: a part 1 of 4 digits could never be 255 or less.',
      scene: {
        kind: 'array',
        headline: 'end1 = 3: part 1 is “101”',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'end1 = 3: part 1 = “101”. end2 = 4: part 2 = “0”. Both good.',
            pointers: ends(3, 4),
            marks: [p1(2), p2(3, 3)],
            board: [found(4)],
          },
          {
            hint: 'end3 = 5: part 3 = “2”, part 4 = “3”. Found 101.0.2.3',
            pointers: ends(3, 4, 5),
            marks: [p1(2), p2(3, 3), p3(4, 4), p4(5)],
            board: fresh(5, '101.0.2.3'),
          },
          {
            hint: 'end3 = 6: part 3 = “23”, part 4 empty ✗',
            pointers: ends(3, 4, 6),
            marks: [p1(2), p2(3, 3), p3(4, 5)],
            board: [found(5)],
          },
          {
            hint: 'end2 = 5: part 2 = “02” starts with 0 ✗',
            pointers: ends(3, 5),
            marks: [p1(2), bad(3, 4)],
            board: [found(5)],
          },
          {
            hint: 'end2 = 6: part 2 = “023” ✗ too.',
            pointers: ends(3, 6),
            marks: [p1(2), bad(3, 5)],
            board: [found(5)],
          },
          {
            hint: 'end1 stops at 3. Done: the third loop ran 11 times and found 5 addresses.',
            board: [found(5), { label: 'tries', value: '11', tone: 'purple' }],
            say: { text: '11 tries, 5 real addresses', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five addresses fit the note',
      tone: 'green',
      body: [
        'Each row is one address, in the order the loops found it. Read a row left to right and put dots between the parts.',
        'So the smudged note [[orange|101023]] could have been [[green|5]] different real addresses.',
      ],
      note: 'The answer may come back in any order; this is simply the order the code finds them.',
      scene: {
        kind: 'grid',
        headline: 'All five ways to place the dots',
        colLabels: ['p1', 'p2', 'p3', 'p4'],
        rowLabels: ['1st', '2nd', '3rd', '4th', '5th'],
        cells: [
          [1, 0, 10, 23],
          [1, 0, 102, 3],
          [10, 1, 0, 23],
          [10, 10, 2, 3],
          [101, 0, 2, 3],
        ],
        frames: [
          {
            hint: '1.0.10.23 · 1.0.102.3 · 10.1.0.23 · 10.10.2.3 · 101.0.2.3',
            marks: [
              { r: 0, c: 0, r2: 4, tone: 'pink', style: 'fill' },
              { r: 0, c: 1, r2: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, r2: 4, tone: 'orange', style: 'fill' },
              { r: 0, c: 3, r2: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '5 addresses', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many tries?',
      title: 'Never more than 27 tries',
      tone: 'purple',
      body: [
        'Each loop has at most 3 turns, so the innermost check runs at most 3 × 3 × 3 = **27** times, whatever the digits are. That is why the time counts as O(1).',
        'Notes longer than 12 digits are thrown out at once: 4 parts × 3 digits is the most an address can hold.',
      ],
      note: 'Counted by running the Go code on each note.',
      scene: {
        kind: 'growth',
        headline: 'Tries of the third loop',
        rows: [
          { left: '"101023"', right: '11 tries' },
          { left: '"111111111111"', right: '27 tries, the most' },
          { left: '13+ digits', right: '0 tries: too long' },
        ],
        mood: 'happy',
        footer: 'At most 3 × 3 × 3 = 27, however the digits look.',
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
