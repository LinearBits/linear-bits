import type { ArrayFrame, GraphFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: digits "101023" → 5 addresses (in the order the code finds them):
 *   1.0.10.23, 1.0.102.3, 10.1.0.23, 10.10.2.3, 101.0.2.3.
 * Instrumented trace of the catalog solution (18 calls):
 *   part1 "1" → part2 "0" → part3 "1": last "023" leading zero ✗
 *                          part3 "10": last "23" ✓   part3 "102": last "3" ✓
 *                          part3 "1023": too long, skipped
 *              part2 "01": starts with 0 → break
 *   part1 "10" → part2 "1" → part3 "0": last "23" ✓   part3 "02": break
 *               part2 "10" → part3 "2": last "3" ✓    part3 "23": last "" ✗
 *               part2 "102" → part3 "3": last "" ✗    part2 "1023": skipped
 *   part1 "101" → part2 "0" → part3 "2": last "3" ✓   part3 "23": last "" ✗
 *               part2 "02": break
 *   part1 "1010", "10102", "101023": too long, skipped (the loop continues, no break).
 */

const digits = [1, 0, 1, 0, 2, 3];

type Marks = NonNullable<ArrayFrame['marks']>;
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
const found = (n: number) => ({ label: 'found', value: String(n), tone: 'green' as const });

const labels: Record<string, string> = {
  R: 'IP',
  A1: '1',
  A2: '10',
  A3: '101',
  A4: '1010',
  B1: '0',
  B2: '01',
  C1: '1',
  C2: '10',
  C3: '102',
  D1: '0',
  D2: '02',
};

const cuts: NonNullable<GraphFrame['edges']> = [
  { from: 'R', to: 'A4', tone: 'red', style: 'cross' },
  { from: 'A1', to: 'B2', tone: 'red', style: 'cross' },
  { from: 'A3', to: 'D2', tone: 'red', style: 'cross' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-40-restore-ip-addresses',
  title: 'How Restore IP Addresses works',
  kicker: 'A smudged note of six digits, three dots to put back, and four tiny rules',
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
        footer: 'Example: 10.1.0.23 is one way to place the dots.',
      },
    },
    {
      id: 'rules',
      label: 'Part rules',
      title: 'Not every piece is a real part',
      tone: 'pink',
      body: [
        'Cutting the digits into four pieces is not enough. Each part of an address must be a number from **0 to 255**, so it has 1 to 3 digits.',
        'And a part may not start with a [[red|0]] unless it is just “0”. So “0” is fine, but “02” and “023” are not.',
      ],
      note: 'These rules let us throw a piece away the moment it breaks one.',
      scene: {
        kind: 'cards',
        headline: 'Three ways a part can fail',
        cards: [
          {
            title: 'Too long',
            lines: ['4 digits or more', 'like 1010'],
            value: '1010 ✗',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Starts with 0',
            lines: ['0 is fine alone', 'like 02 or 023'],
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
      id: 'tree',
      label: 'A tree of choices',
      title: 'Choose one part at a time',
      tone: 'purple',
      body: [
        'Pick part 1 first. It can be 1, 10 or 101. Each choice leaves different digits for part 2, so the choices grow like a [[purple|tree]].',
        'A branch that breaks a rule is cut off at once. Nothing below it is ever tried.',
      ],
      note: 'Going down a branch, then coming back up to try the next one, is called **backtracking**.',
      scene: {
        kind: 'graph',
        headline: 'Every path down is a way to place dots',
        nodes: [
          { id: 'R', x: 50, y: 0 },
          { id: 'A1', x: 11, y: 36 },
          { id: 'A2', x: 48, y: 36 },
          { id: 'A3', x: 78, y: 36 },
          { id: 'A4', x: 98, y: 36 },
          { id: 'B1', x: 3, y: 74 },
          { id: 'B2', x: 17, y: 74 },
          { id: 'C1', x: 34, y: 74 },
          { id: 'C2', x: 48, y: 74 },
          { id: 'C3', x: 62, y: 74 },
          { id: 'D1', x: 78, y: 74 },
          { id: 'D2', x: 92, y: 74 },
        ],
        edges: [
          { from: 'R', to: 'A1' },
          { from: 'R', to: 'A2' },
          { from: 'R', to: 'A3' },
          { from: 'R', to: 'A4' },
          { from: 'A1', to: 'B1' },
          { from: 'A1', to: 'B2' },
          { from: 'A2', to: 'C1' },
          { from: 'A2', to: 'C2' },
          { from: 'A2', to: 'C3' },
          { from: 'A3', to: 'D1' },
          { from: 'A3', to: 'D2' },
        ],
        frames: [
          {
            hint: 'Part 1 can be 1, 10 or 101. 1010 has four digits: too long, cut.',
            hide: ['B1', 'B2', 'C1', 'C2', 'C3', 'D1', 'D2'],
            labels: { R: 'IP', A1: '1', A2: '10', A3: '101', A4: '1010' },
            nodes: { R: 'current', A1: 'frontier', A2: 'frontier', A3: 'frontier', A4: 'dim' },
            tags: { A4: 'long' },
            edges: [{ from: 'R', to: 'A4', tone: 'red', style: 'cross' }],
            board: [{ label: 'part 1', value: '1 · 10 · 101', tone: 'pink' }],
          },
          {
            hint: 'Each part 1 opens its own part 2 choices. 01 and 02 start with 0: cut.',
            labels,
            nodes: {
              R: 'visited',
              A1: 'visited',
              A2: 'visited',
              A3: 'visited',
              A4: 'dim',
              B1: 'frontier',
              B2: 'dim',
              C1: 'frontier',
              C2: 'frontier',
              C3: 'frontier',
              D1: 'frontier',
              D2: 'dim',
            },
            tags: { A4: 'long', B2: '0..', D2: '0..' },
            edges: cuts,
            board: [{ label: 'part 2', value: 'what is left', tone: 'blue' }],
            say: { text: 'a cut branch is never explored', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'start-with-1',
      label: 'Part 1 = 1',
      title: 'Try part 1 = “1”',
      tone: 'blue',
      body: [
        'Coloured brackets are the parts: [[pink|part 1]], [[blue|part 2]], [[orange|part 3]]. Once three dots are placed, every digit left over must be [[green|part 4]].',
        'The code always tries the shortest part first, then one digit longer.',
      ],
      note: 'The path list under the digits holds the parts chosen so far.',
      scene: {
        kind: 'array',
        headline: 'Part 1 is “1”',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'Part 1: try the shortest piece, “1”. It is a good part.',
            marks: [p1(0)],
            strip: { label: 'path', items: ['1'] },
            board: [found(0)],
          },
          {
            hint: 'Part 2 starts at the 0. A lone “0” is allowed.',
            marks: [p1(0), p2(1, 1)],
            strip: { label: 'path', items: ['1', '0'] },
            board: [found(0)],
          },
          {
            hint: 'Part 3 = “1”. Three dots placed, so part 4 = “023”. It starts with 0 ✗',
            marks: [p1(0), p2(1, 1), p3(2, 2), bad(3, 5)],
            strip: { label: 'path', items: ['1', '0', '1'] },
            board: [found(0)],
          },
          {
            hint: 'Part 3 = “10”, so part 4 = “23”. Good! Found 1.0.10.23',
            marks: [p1(0), p2(1, 1), p3(2, 3), p4(4)],
            strip: { label: 'path', items: ['1', '0', '10'] },
            board: [found(1), { label: 'new', value: '1.0.10.23', tone: 'green' }],
          },
          {
            hint: 'Part 3 = “102”, so part 4 = “3”. Good! Found 1.0.102.3',
            marks: [p1(0), p2(1, 1), p3(2, 4), p4(5)],
            strip: { label: 'path', items: ['1', '0', '102'] },
            board: [found(2), { label: 'new', value: '1.0.102.3', tone: 'green' }],
          },
          {
            hint: 'Part 3 = “1023” has four digits: too long, skipped.',
            marks: [p1(0), p2(1, 1), bad(2, 5)],
            strip: { label: 'path', items: ['1', '0'] },
            board: [found(2)],
          },
          {
            hint: 'Back up to part 2. Next try “01”: it starts with 0, so stop trying longer.',
            marks: [p1(0), bad(1, 2)],
            strip: { label: 'path', items: ['1'] },
            board: [found(2)],
            say: { text: 'a part starting with 0 can only be “0”', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'longer-firsts',
      label: 'Part 1 = 10, 101',
      title: 'Now part 1 = “10”, then “101”',
      tone: 'orange',
      body: [
        'Back at the very top, part 1 grows by one digit: “10”. The same search runs on the digits that are left.',
        'Watch for a new way to fail: if parts 1–3 swallow every digit, part 4 is [[red|empty]], and an empty part is not a number.',
      ],
      note: 'The dashed box past the end means “no digits left here”.',
      scene: {
        kind: 'array',
        headline: 'Part 1 grows: “10”, then “101”',
        rows: [{ label: 'digits', values: digits }],
        frames: [
          {
            hint: 'Part 1 = “10”, part 2 = “1”, part 3 = “0”, part 4 = “23”. Found 10.1.0.23',
            marks: [p1(1), p2(2, 2), p3(3, 3), p4(4)],
            strip: { label: 'path', items: ['10', '1', '0'] },
            board: [found(3), { label: 'new', value: '10.1.0.23', tone: 'green' }],
          },
          {
            hint: 'Part 3 = “02” starts with 0: stop. Back up to part 2.',
            marks: [p1(1), p2(2, 2), bad(3, 4)],
            strip: { label: 'path', items: ['10', '1'] },
            board: [found(3)],
          },
          {
            hint: 'Part 2 = “10”, part 3 = “2”, part 4 = “3”. Found 10.10.2.3',
            marks: [p1(1), p2(2, 3), p3(4, 4), p4(5)],
            strip: { label: 'path', items: ['10', '10', '2'] },
            board: [found(4), { label: 'new', value: '10.10.2.3', tone: 'green' }],
          },
          {
            hint: 'Part 3 = “23” uses up every digit. Part 4 would be empty ✗',
            marks: [p1(1), p2(2, 3), p3(4, 5)],
            pointers: [{ at: 6, label: 'empty', tone: 'red' }],
            strip: { label: 'path', items: ['10', '10', '23'] },
            board: [found(4)],
          },
          {
            hint: 'Part 2 = “102”, part 3 = “3”: nothing left for part 4 ✗',
            marks: [p1(1), p2(2, 4), p3(5, 5)],
            pointers: [{ at: 6, label: 'empty', tone: 'red' }],
            strip: { label: 'path', items: ['10', '102', '3'] },
            board: [found(4)],
          },
          {
            hint: 'Part 2 = “1023” is too long: skipped. Part 1 = “10” is used up.',
            marks: [p1(1), bad(2, 5)],
            strip: { label: 'path', items: ['10'] },
            board: [found(4)],
          },
          {
            hint: 'Part 1 = “101”, part 2 = “0”, part 3 = “2”, part 4 = “3”. Found 101.0.2.3',
            marks: [p1(2), p2(3, 3), p3(4, 4), p4(5)],
            strip: { label: 'path', items: ['101', '0', '2'] },
            board: [found(5), { label: 'new', value: '101.0.2.3', tone: 'green' }],
          },
          {
            hint: 'Part 3 = “23” uses up every digit. Part 4 would be empty ✗',
            marks: [p1(2), p2(3, 3), p3(4, 5)],
            pointers: [{ at: 6, label: 'empty', tone: 'red' }],
            strip: { label: 'path', items: ['101', '0', '23'] },
            board: [found(5)],
          },
          {
            hint: 'Back up to part 2. Next try “02”: it starts with 0, so stop.',
            marks: [p1(2), bad(3, 4)],
            strip: { label: 'path', items: ['101'] },
            board: [found(5)],
          },
          {
            hint: 'Part 1 = “1010”, “10102”, “101023”: all too long, all skipped. Done!',
            marks: [bad(0, 5)],
            board: [found(5)],
            say: { text: '18 calls in all, 5 real addresses', tone: 'green' },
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
        'Each row is one address, in the order the search found it. Read a row left to right and put dots between the parts.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btIP places one part per call. The loop makes the part one digit longer each time; the check throws away bad parts, and the 0 rule stops the loop early.',
      ],
      note: 'An address has at most 12 digits (4 parts × 3), so longer notes give an empty answer straight away.',
      scene: {
        kind: 'code',
        code: 'func partitionCombinations(digits string) []string {\n\tif len(digits) > 12 {\n\t\treturn []string{}\n\t}\n\tres := make([]string, 0)\n\tbtIP(digits, 0, 0, "", &res)\n\treturn res\n}\n\nfunc btIP(s string, idx, dots int, path string, res *[]string) {\n\tif dots == 3 {\n\t\tif btValidIPPart(s[idx:]) {\n\t\t\t*res = append(*res, path+"."+s[idx:])\n\t\t}\n\t\treturn\n\t}\n\tfor i := idx; i < len(s); i++ {\n\t\tif i > idx && s[idx] == \'0\' {\n\t\t\tbreak\n\t\t}\n\t\tpart := s[idx : i+1]\n\t\tif !btValidIPPart(part) {\n\t\t\tcontinue\n\t\t}\n\t\tsep := "."\n\t\tif path == "" {\n\t\t\tsep = ""\n\t\t}\n\t\tbtIP(s, i+1, dots+1, path+sep+part, res)\n\t}\n}\n\nfunc btValidIPPart(part string) bool {\n\tif len(part) == 0 || len(part) > 3 {\n\t\treturn false\n\t}\n\tif len(part) > 1 && part[0] == \'0\' {\n\t\treturn false\n\t}\n\tval := 0\n\tfor i := 0; i < len(part); i++ {\n\t\tval = val*10 + int(part[i]-\'0\')\n\t}\n\treturn val <= 255\n}\n',
        notes: [
          {
            match: 'if len(digits) > 12 {',
            note: 'more than 4 × 3 digits: no address',
            tone: 'red',
            role: 'guard',
            why: "Four parts of at most 3 digits hold at most 12 digits, so a longer note can't be an address.",
          },
          {
            match: 'return []string{}',
            note: 'hand back an empty list',
            tone: 'red',
            role: 'result',
            why: 'Too many digits means no dots can fix the note, so we skip the whole search.',
          },
          {
            match: 'res := make([]string, 0)',
            note: 'an empty list of addresses',
            tone: 'green',
            role: 'setup',
            why: 'Every address that passes all the rules is added here.',
          },
          {
            match: 'btIP(digits, 0, 0, "", &res)',
            note: 'start: no dots, no parts yet',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the tree: part 1 starts at digit 0 and no dot has been placed.',
          },
          {
            match: 'return res',
            note: 'the 5 addresses, in search order',
            tone: 'green',
            role: 'result',
            why: 'Shortest parts are tried first, so 1.0.10.23 comes first and 101.0.2.3 last.',
          },
          {
            match: 'if dots == 3 {',
            note: 'three dots placed: the rest is part 4',
            tone: 'green',
            role: 'guard',
            why: 'An address has exactly four parts, so after three dots every leftover digit must be part 4.',
          },
          {
            match: 'if btValidIPPart(s[idx:]) {',
            note: 'part 4 must pass the rules too',
            tone: 'green',
            role: 'compare',
            why: 'Leftovers like "023" (leading 0) or "" (empty) are not real parts.',
          },
          {
            match: '*res = append(*res, path+"."+s[idx:])',
            note: 'save the full address',
            tone: 'green',
            role: 'push',
            why: 'Puts the last dot and part 4 on the path, like 1.0.10 + .23.',
          },
          {
            match: 'return',
            note: 'done with this branch',
            tone: 'green',
            role: 'guard',
            why: 'No more dots may be placed, so the search goes back up either way.',
          },
          {
            match: 'for i := idx; i < len(s); i++ {',
            note: 'grow the part one digit at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Each end spot gives a longer part: 1, then 10, then 101.',
          },
          {
            match: "if i > idx && s[idx] == '0' {",
            note: 'starts with 0? only “0” is allowed',
            tone: 'red',
            role: 'guard',
            why: 'Any part longer than one digit starting with 0, like 01, breaks the rule, and longer ones would too.',
          },
          {
            match: 'break',
            note: 'stop growing this part',
            tone: 'red',
            role: 'guard',
            why: 'Every longer part would also start with 0, so the loop ends early.',
          },
          {
            match: 'part := s[idx : i+1]',
            note: 'the part being tried',
            tone: 'orange',
            role: 'lookup',
            why: 'The digits from idx to i are the coloured bracket on the note.',
          },
          {
            match: 'if !btValidIPPart(part) {',
            note: 'too long or too big: skip it',
            tone: 'red',
            role: 'guard',
            why: 'A part over 3 digits or over 255 is cut off, so nothing below it is tried.',
          },
          {
            match: 'continue',
            note: 'try the next length',
            tone: 'red',
            role: 'guard',
            why: 'The loop keeps going instead of stopping; with this example the longer parts all fail too.',
          },
          {
            match: 'sep := "."',
            note: 'a dot goes before this part…',
            tone: 'purple',
            role: 'setup',
            why: 'Parts 2 and 3 need a dot in front of them.',
          },
          {
            match: 'if path == "" {',
            note: '…unless it is part 1',
            tone: 'purple',
            role: 'branch',
            why: 'An address never starts with a dot.',
          },
          {
            match: 'sep = ""',
            note: 'no dot in front',
            tone: 'purple',
            role: 'update',
            why: 'Part 1 is written as is.',
          },
          {
            match: 'btIP(s, i+1, dots+1, path+sep+part, res)',
            note: 'add the part to the path, go deeper',
            tone: 'purple',
            role: 'recurse',
            why: 'The next call picks the next part from the digit right after this one, with one more dot placed.',
          },
          {
            match: 'if len(part) == 0 || len(part) > 3 {',
            note: 'empty or 4+ digits: not a part',
            tone: 'pink',
            role: 'guard',
            why: 'A part holds 1 to 3 digits. This catches an empty part 4 when the first three parts used every digit.',
          },
          {
            match: 'return false',
            note: 'empty or too long: refuse it',
            tone: 'pink',
            role: 'result',
            why: 'Part 3 "1023" is too long and a leftover part 4 "" is empty, so both are refused right here.',
          },
          {
            match: "if len(part) > 1 && part[0] == '0' {",
            note: 'leading 0: not a part',
            tone: 'red',
            role: 'guard',
            why: '"0" is fine but "023" is not; this is how part 4 gets the 0 rule.',
          },
          {
            match: 'return false',
            note: 'leading 0: refuse it',
            tone: 'red',
            role: 'result',
            why: 'Part 4 "023" after 1.0.1 is refused here, so that branch adds no address.',
          },
          {
            match: 'val := 0',
            note: 'read the part as a number',
            tone: 'pink',
            role: 'setup',
            why: 'We need its value to compare with 255.',
          },
          {
            match: 'for i := 0; i < len(part); i++ {',
            note: 'digit by digit',
            tone: 'pink',
            role: 'loop',
            why: 'Builds the number from its at most 3 digits.',
          },
          {
            match: "val = val*10 + int(part[i]-'0')",
            note: 'shift left, add the digit',
            tone: 'pink',
            role: 'update',
            why: '"102" becomes 1, then 10, then 102.',
          },
          {
            match: 'return val <= 255',
            note: 'no bigger than 255',
            tone: 'pink',
            role: 'result',
            why: 'Each part of an address is a number from 0 to 255.',
          },
        ],
        cost: {
          time: '≤ 3 good lengths for parts 1–3 → ≤ 27 paths, O(1)',
          space: 'the path is 4 parts deep → O(1)',
        },
      },
    },
  ],
};

export default spec;
