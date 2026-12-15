import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the file is "abcdefg"; read is pressed with n = 2, 3, 4, 1.
 * From the catalog solution (jar = the read4 buffer, i4 = index, n4 = its size):
 *   read(2): jar empty → read4 = 4 "abcd"; hand a, b → 2 "ab"   (leftovers c d)
 *   read(3): hand c, d; jar empty → read4 = 3 "efg"; hand e → 3 "cde" (leftovers f g)
 *   read(4): hand f, g; jar empty → read4 = 0 → stop → 2 "fg"
 *   read(1): jar empty → read4 = 0 → 0.
 * Throwing the extras away instead gives "ab", "efg", 0, 0.
 * Rows: the file (letters still inside), the jar (one scoop), and buf (this call's output).
 * The jar is Go's buf4 [4]byte: read4 writes only the letters it brings, so after
 * the short scoop "efg" box 3 still holds the used d (buf4 = e f g d, n4 = 3),
 * and a 0 scoop leaves e f g d in place with n4 = 0. Used letters are drawn crossed.
 */

const _ = '';
const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const emptyFile = [_, _, _, _, _, _, _];
const blank = [_, _, _, _];

type Pointer = NonNullable<ArrayFrame['pointers']>[number];
type Mark = NonNullable<ArrayFrame['marks']>[number];

const i4 = (at: number, row = 1): Pointer => ({ row, at, label: 'i4', tone: 'green' });

/**
 * The jar's boxes: letters already handed out (crossed), the leftovers still
 * waiting (purple, boxes i4 up to n4), and old letters past n4 that an earlier
 * scoop left behind (crossed: they don't count). `filled` = boxes holding a letter.
 */
function jar(row: number, i4: number, n4: number, filled = n4): Mark[] {
  const marks: Mark[] = [];
  if (i4 > 0) marks.push({ row, from: 0, to: i4 - 1, tone: 'faint', style: 'cross' });
  if (n4 > i4) marks.push({ row, from: i4, to: n4 - 1, tone: 'purple', style: 'fill' });
  if (filled > n4) marks.push({ row, from: n4, to: filled - 1, tone: 'faint', style: 'cross' });
  return marks;
}

/** Go's buf4 after the short scoop: e f g written over a b c, the used d still in box 3. */
const efgd = ['e', 'f', 'g', 'd'];

const rows: ArrayScene['rows'] = [
  { label: 'file', values: letters },
  { label: 'jar', values: blank },
  { label: 'buf', values: blank },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
  title: 'How Read N Characters II works',
  kicker: 'A secret file of letters, a bucket that scoops 4, and a leftovers jar',
  steps: [
    {
      id: 'story',
      label: 'Letters in a file',
      title: 'A bucket that scoops 4 letters',
      tone: 'teal',
      body: [
        'A secret file holds the letters [[teal|a b c d e f g]]. You can’t look inside. You only have a bucket, [[orange|read4]], that scoops out the next 4 letters (fewer near the end).',
        'Friends keep asking for n letters at a time: 2, then 3, then 4… Each friend must get exactly the next letters. None lost, none twice.',
      ],
      note: 'The bucket can’t scoop 2 or 3. It always tries for 4, so you often scoop more letters than a friend asked for.',
      scene: {
        kind: 'story',
        headline: 'Scoop 4, hand out n',
        props: [
          { icon: 'letters', label: 'File', sub: 'a b c d e f g', tone: 'teal' },
          {
            icon: 'box',
            label: 'read4 bucket',
            sub: 'up to 4 a scoop',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'bottle', label: 'Leftovers jar', sub: 'keeps the extras', tone: 'purple' },
          { icon: 'person', label: 'Friend', sub: 'read(buf, n)', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'scoop', tone: 'orange' },
          { from: 1, to: 2, label: 'pour', tone: 'purple' },
          { from: 2, to: 3, label: 'n letters', tone: 'blue' },
        ],
        footer: 'Extras must wait for the next friend.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'A tool you get, a button you build',
      tone: 'blue',
      body: [
        '[[orange|read4(buf4)]] is given to you. It copies the next letters (up to 4) into buf4 and says how many it got. 0 means the file is used up.',
        '[[blue|read(buf, n)]] is the button you build. It copies the next n letters into buf and says how many it really copied: fewer if the file runs out.',
      ],
      note: 'read is pressed many times on the same file. That is what makes this one hard.',
      scene: {
        kind: 'cards',
        headline: 'read4 scoops, read hands out',
        cards: [
          {
            title: 'read4(buf4)',
            lines: ['given to you', 'scoops up to 4 letters', 'says how many: 0 = end'],
            tone: 'orange',
            icon: 'box',
          },
          {
            title: 'read(buf, n)',
            lines: ['you build this one', 'hands out n letters', 'says how many it gave'],
            tone: 'blue',
            icon: 'letters',
          },
        ],
        footer: 'read can be pressed again and again.',
      },
    },
    {
      id: 'mistake',
      label: 'The classic mistake',
      title: 'Throw the extras away?',
      tone: 'red',
      body: [
        'Tempting idea: each read scoops with read4 and hands out what was asked. Extra letters? Throw them away.',
        'read(2) scoops a b c d and hands out a b. Then read(3) scoops e f g. [[red|c and d are gone forever]]. The friend should have got c d e.',
      ],
      note: 'Throwing extras away works if read is pressed only once. Pressed again, it loses letters.',
      scene: {
        kind: 'cards',
        headline: 'Same file, two read calls',
        cards: [
          {
            title: 'Throw extras',
            lines: ['read(2) → ab', 'c, d thrown away', 'read(3) → efg'],
            value: 'efg ✗',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Keep a jar',
            lines: ['read(2) → ab', 'c, d kept in a jar', 'read(3) → cde'],
            value: 'cde ✓',
            tone: 'green',
            icon: 'bottle',
            wins: true,
          },
        ],
        footer: 'Never throw a scooped letter away.',
      },
    },
    {
      id: 'jar',
      label: 'The leftovers jar',
      title: 'Two numbers watch the jar',
      tone: 'purple',
      body: [
        'Smart idea: keep the last scoop in a [[purple|jar]] that stays between calls. Two numbers watch it.',
        '**n4** = how many letters the last scoop brought. [[green|i4]] = the next letter to hand out. The [[purple|leftovers]] are the boxes from i4 up to n4.',
      ],
      note: 'i4 = n4 means the jar is empty: every scooped letter is handed out. Used letters stay in their boxes, crossed out, until a new scoop writes over them.',
      scene: {
        kind: 'array',
        headline: 'One scoop in the jar',
        rows: [{ label: 'jar', values: ['a', 'b', 'c', 'd'] }],
        frames: [
          {
            hint: 'A scoop of 4 lands in the jar: n4 = 4. i4 points at the first letter.',
            pointers: [i4(0, 0)],
            marks: jar(0, 0, 4),
            board: [{ label: 'i4 / n4', value: '0 / 4', tone: 'green' }],
          },
          {
            hint: 'a and b are handed out, so i4 moves to 2. Leftovers: c and d (purple).',
            pointers: [i4(2, 0)],
            marks: jar(0, 2, 4),
            board: [
              { label: 'i4 / n4', value: '2 / 4', tone: 'green' },
              { label: 'leftovers', value: 'c d', tone: 'purple' },
            ],
          },
          {
            hint: 'c and d go too: i4 = 4 = n4. The jar is empty. Only now is it time to scoop.',
            pointers: [i4(4, 0)],
            marks: jar(0, 4, 4),
            board: [
              { label: 'i4 / n4', value: '4 / 4', tone: 'green' },
              { label: 'jar', value: 'empty → scoop', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'Three rules',
      title: 'Three rules inside read',
      tone: 'orange',
      body: [
        'read hands out letters one at a time until it has n. Before each letter it checks the jar.',
        'Leftovers first. Scoop only when the jar is empty. And if a scoop comes back with 0 letters, the file is used up: stop early.',
      ],
      note: 'Scooping too early would pour new letters over the leftovers, and they would be lost.',
      scene: {
        kind: 'cards',
        headline: 'Before each letter, check the jar',
        cards: [
          {
            title: 'Jar first',
            lines: ['leftovers go out', 'before any scoop'],
            tone: 'purple',
            icon: 'bottle',
          },
          {
            title: 'Empty? Scoop',
            lines: ['only if i4 = n4', 'call read4'],
            tone: 'orange',
            icon: 'box',
          },
          {
            title: 'Got 0? Stop',
            lines: ['file is used up', 'give back total'],
            tone: 'red',
            icon: 'flag',
          },
        ],
        footer: 'And stop as soon as n letters are handed out.',
      },
    },
    {
      id: 'walk-leftovers',
      label: 'Leftovers first',
      title: 'read(buf, 2), then read(buf, 3)',
      tone: 'green',
      body: [
        'Top row: letters still in the file. Middle: the jar, with [[purple|leftovers]] shaded, used letters crossed out, and [[green|i4]] under the next letter. Bottom: buf, what this friend gets.',
        '[[orange|Orange]] arrows are a scoop. [[blue|Blue]] arrows hand a letter to the friend.',
      ],
      note: 'After a short scoop, only the first n4 boxes of the jar count.',
      scene: {
        kind: 'array',
        headline: 'The file is a b c d e f g',
        rows,
        frames: [
          {
            hint: 'read(buf, 2): the jar is empty (i4 = n4 = 0), so scoop. read4 brings a b c d.',
            values: [[_, _, _, _, 'e', 'f', 'g'], ['a', 'b', 'c', 'd'], blank],
            links: [0, 1, 2, 3].map((k) => ({
              from: [0, k] as [number, number],
              to: [1, k] as [number, number],
              tone: 'orange' as const,
            })),
            pointers: [i4(0)],
            marks: jar(1, 0, 4),
            board: [
              { label: 'call', value: 'read(buf, 2)', tone: 'blue' },
              { label: 'i4 / n4', value: '0 / 4', tone: 'green' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'Hand out a, then b. total = 2 = n, so stop. read gives 2: a b.',
            values: [
              [_, _, _, _, 'e', 'f', 'g'],
              ['a', 'b', 'c', 'd'],
              ['a', 'b', _, _],
            ],
            links: [
              { from: [1, 0], to: [2, 0], tone: 'blue' },
              { from: [1, 1], to: [2, 1], tone: 'blue' },
            ],
            pointers: [i4(2)],
            marks: jar(1, 2, 4),
            board: [
              { label: 'call', value: 'read(buf, 2)', tone: 'blue' },
              { label: 'i4 / n4', value: '2 / 4', tone: 'green' },
              { label: 'gives', value: '2 (ab)', tone: 'green' },
            ],
            say: { text: 'c and d wait in the jar for the next friend', tone: 'purple' },
          },
          {
            hint: 'read(buf, 3): leftovers first! Hand out c and d from the jar.',
            values: [
              [_, _, _, _, 'e', 'f', 'g'],
              ['a', 'b', 'c', 'd'],
              ['c', 'd', _, _],
            ],
            fresh: true,
            links: [
              { from: [1, 2], to: [2, 0], tone: 'blue' },
              { from: [1, 3], to: [2, 1], tone: 'blue' },
            ],
            pointers: [i4(4)],
            marks: jar(1, 4, 4),
            board: [
              { label: 'call', value: 'read(buf, 3)', tone: 'blue' },
              { label: 'i4 / n4', value: '4 / 4', tone: 'green' },
              { label: 'total', value: '2' },
            ],
          },
          {
            hint: 'i4 = n4 = 4: the jar is empty, so scoop. Only e f g are left. They fill boxes 0 to 2.',
            values: [emptyFile, efgd, ['c', 'd', _, _]],
            links: [4, 5, 6].map((k) => ({
              from: [0, k] as [number, number],
              to: [1, k - 4] as [number, number],
              tone: 'orange' as const,
            })),
            pointers: [i4(0)],
            marks: jar(1, 0, 3, 4),
            board: [
              { label: 'call', value: 'read(buf, 3)', tone: 'blue' },
              { label: 'i4 / n4', value: '0 / 3', tone: 'green' },
              { label: 'total', value: '2' },
            ],
            say: {
              text: 'the used d stays in box 3, but n4 = 3: it doesn’t count',
              tone: 'purple',
            },
          },
          {
            hint: 'Hand out e. total = 3 = n, so stop. read gives 3: c d e.',
            values: [emptyFile, efgd, ['c', 'd', 'e', _]],
            links: [{ from: [1, 0], to: [2, 2], tone: 'blue' }],
            pointers: [i4(1)],
            marks: jar(1, 1, 3, 4),
            board: [
              { label: 'call', value: 'read(buf, 3)', tone: 'blue' },
              { label: 'i4 / n4', value: '1 / 3', tone: 'green' },
              { label: 'gives', value: '3 (cde)', tone: 'green' },
            ],
            say: { text: 'f and g wait in the jar', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-end',
      label: 'The file runs out',
      title: 'read(buf, 4), then read(buf, 1)',
      tone: 'pink',
      body: [
        'The file is now empty, but the jar still holds [[purple|f and g]]. The next friend asks for 4.',
        'Watch read hand out what it has, try one more scoop, and stop early when read4 says 0.',
      ],
      note: 'Asking for 4 and getting 2 is not a mistake. read says how many it really copied.',
      scene: {
        kind: 'array',
        headline: 'Nothing left in the file',
        rows: [
          { label: 'file', values: emptyFile },
          { label: 'jar', values: efgd },
          { label: 'buf', values: ['c', 'd', 'e', _] },
        ],
        frames: [
          {
            hint: 'read(buf, 4): leftovers first. Hand out f and g. total = 2, but n = 4: keep going.',
            values: [emptyFile, efgd, ['f', 'g', _, _]],
            fresh: true,
            links: [
              { from: [1, 1], to: [2, 0], tone: 'blue' },
              { from: [1, 2], to: [2, 1], tone: 'blue' },
            ],
            pointers: [i4(3)],
            marks: jar(1, 3, 3, 4),
            board: [
              { label: 'call', value: 'read(buf, 4)', tone: 'blue' },
              { label: 'i4 / n4', value: '3 / 3', tone: 'green' },
              { label: 'total', value: '2' },
            ],
          },
          {
            hint: 'i4 = n4 = 3: the jar is empty, so scoop. read4 gives 0: the file is used up. Stop.',
            pointers: [{ row: 0, at: 7, label: 'scoop', tone: 'orange' }, i4(0)],
            marks: jar(1, 0, 0, 4),
            board: [
              { label: 'call', value: 'read(buf, 4)', tone: 'blue' },
              { label: 'i4 / n4', value: '0 / 0', tone: 'red' },
              { label: 'gives', value: '2 (fg)', tone: 'green' },
            ],
            say: { text: 'asked for 4, got 2: the file ran out', tone: 'orange' },
          },
          {
            hint: 'read(buf, 1): i4 = n4 = 0, the jar is empty, so scoop. read4 gives 0 again. read gives 0.',
            values: [emptyFile, efgd, blank],
            fresh: true,
            pointers: [{ row: 0, at: 7, label: 'scoop', tone: 'orange' }, i4(0)],
            marks: jar(1, 0, 0, 4),
            board: [
              { label: 'call', value: 'read(buf, 1)', tone: 'blue' },
              { label: 'i4 / n4', value: '0 / 0', tone: 'red' },
              { label: 'gives', value: '0', tone: 'red' },
            ],
            say: { text: 'an empty file and an empty jar: 0 every time', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What read said each time',
      tone: 'teal',
      body: [
        'Four presses: read(2) gave 2 (a b), read(3) gave 3 (c d e), read(4) gave only 2 (f g), and read(1) gave 0.',
        'Every letter came out exactly once, in order. None lost, none twice.',
      ],
      note: 'Answers: 2, 3, 2, 0.',
      scene: {
        kind: 'array',
        headline: 'Each read and its answer',
        showIndex: false,
        rows: [
          { label: 'asked n', values: [2, 3, 4, 1] },
          { label: 'gives', values: [2, 3, 2, 0] },
          { label: 'letters', values: ['ab', 'cde', 'fg', _] },
        ],
        frames: [
          {
            hint: 'read(4) gave only 2: the file ran out. After that, every read gives 0.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'all out', value: 'abcdefg ✓', tone: 'green' }],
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
        'The jar is buf4, kept inside the Solution struct so it survives between calls. i4 is the next letter to hand out; n4 is how many the last scoop brought.',
        'buf4 always has 4 boxes, and a short scoop leaves old letters behind (the used d). That is why n4 is kept: only boxes before n4 count.',
      ],
      note: 'The whole trick is one line: scoop only when i4 == n4.',
      scene: {
        kind: 'code',
        code: 'var read4 func(buf4 []byte) int\n\ntype Solution struct {\n\tbuf4   [4]byte\n\ti4, n4 int\n}\n\nfunc Constructor() Solution { return Solution{} }\n\nfunc (s *Solution) Read(buf []byte, n int) int {\n\ttotal := 0\n\tfor total < n {\n\t\tif s.i4 == s.n4 {\n\t\t\ts.n4 = read4(s.buf4[:])\n\t\t\ts.i4 = 0\n\t\t\tif s.n4 == 0 {\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tbuf[total] = s.buf4[s.i4]\n\t\ts.i4++\n\t\ttotal++\n\t}\n\treturn total\n}\n\nfunc solution(read4In func([]byte) int) func([]byte, int) int {\n\tread4 = read4In\n\ts := Constructor()\n\treturn s.Read\n}\n',
        notes: [
          {
            match: 'var read4 func(buf4 []byte) int',
            note: 'the bucket you are given',
            tone: 'orange',
            role: 'setup',
            why: 'The only way to get letters from the file is 4 at a time.',
          },
          {
            match: 'type Solution struct {',
            note: 'the jar lives here, so it survives calls',
            tone: 'purple',
            role: 'setup',
            why: 'Leftovers from read(2) must still be there for read(3), so they live in the machine.',
          },
          {
            match: 'buf4   [4]byte',
            note: 'the jar: room for one scoop of 4',
            tone: 'purple',
            role: 'setup',
            why: 'read4 writes up to 4 letters, so the jar needs exactly 4 boxes.',
          },
          {
            match: 'i4, n4 int',
            note: 'i4: next letter · n4: letters scooped',
            tone: 'green',
            role: 'setup',
            why: 'When i4 catches up to n4, every scooped letter has been handed out.',
          },
          {
            match: 'func Constructor()',
            note: 'start with an empty jar: i4 = n4 = 0',
            tone: 'teal',
            role: 'setup',
            why: 'Equal numbers mean empty, so the first read scoops straight away.',
          },
          {
            match: 'total := 0',
            note: 'nothing handed out yet',
            tone: 'blue',
            role: 'setup',
            why: 'Counts letters for this call only.',
          },
          {
            match: 'for total < n {',
            note: 'until n letters are handed out',
            tone: 'blue',
            role: 'loop',
            why: 'read(2) stops after a and b, even with c and d still in the jar.',
          },
          {
            match: 'if s.i4 == s.n4 {',
            note: 'jar empty? only then scoop',
            tone: 'orange',
            role: 'guard',
            why: 'Leftovers come first: read(3) hands out c and d before scooping again.',
          },
          {
            match: 's.n4 = read4(s.buf4[:])',
            note: 'scoop; n4 = how many came',
            tone: 'orange',
            role: 'update',
            why: 'The second scoop brings only e f g, so n4 = 3.',
          },
          {
            match: 's.i4 = 0',
            note: 'start at the jar’s first letter',
            tone: 'green',
            role: 'move',
            why: 'A fresh scoop starts in box 0.',
          },
          {
            match: 'if s.n4 == 0 {',
            note: 'read4 gave 0: the file is used up',
            tone: 'red',
            role: 'guard',
            why: 'read(4) gets only f and g, then the bucket comes up empty.',
          },
          {
            match: 'break',
            note: 'stop early',
            tone: 'red',
            role: 'guard',
            why: 'No more letters can come, so we return what we have.',
          },
          {
            match: 'buf[total] = s.buf4[s.i4]',
            note: 'hand one letter from the jar to buf',
            tone: 'blue',
            role: 'store',
            why: 'Letters go one by one so we can stop at exactly n.',
          },
          {
            match: 's.i4++',
            note: 'i4 moves to the next leftover',
            tone: 'green',
            role: 'move',
            why: 'Letters before i4 are used; the rest wait for later calls.',
          },
          {
            match: 'total++',
            note: 'one more handed out',
            tone: 'blue',
            role: 'update',
            why: 'When it reaches n, this call is done.',
          },
          {
            match: 'return total',
            note: 'how many letters the friend got',
            tone: 'green',
            role: 'result',
            why: 'Calls give 2, 3, 2, then 0.',
          },
          {
            match: 'func solution(read4In func([]byte) int)',
            note: 'test glue: plugs the bucket in',
            tone: 'teal',
            role: 'setup',
            why: 'The tests hand in a pretend file’s read4 here.',
          },
          {
            match: 'read4 = read4In',
            note: 'use the test’s bucket',
            tone: 'teal',
            role: 'store',
            why: 'Read calls this global read4.',
          },
          {
            match: 's := Constructor()',
            note: 'one machine with one jar',
            tone: 'teal',
            role: 'setup',
            why: 'All read calls share this one jar, so leftovers carry over.',
          },
          {
            match: 'return s.Read',
            note: 'hand back its read button',
            tone: 'teal',
            role: 'result',
            why: 'Each press is a Read on the same machine.',
          },
        ],
        cost: {
          time: 'each letter moves once, one read4 per 4 → O(n) per read',
          space: 'one 4-letter jar kept between calls → O(1)',
        },
      },
    },
  ],
};

export default spec;
