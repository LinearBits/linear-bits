import type { GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: digits = "226" → [bbf bz vf] (Go output, the same order on every run).
 * Instrumented trace (ways[i] = every reading of the digits from spot i to the end):
 *   ways[3] = [""]
 *   spot 2: key "6" → f + ways[3]                  → ways[2] = [f]   (2 digits run off the end)
 *   spot 1: key "2" → b + ways[2]; key "26" → z + ways[3]        → ways[1] = [bf z]
 *   spot 0: key "2" → b + ways[1]; key "22" → v + ways[2]       → ways[0] = [bbf bz vf]
 * ways[2] = [f] is built once and used twice (by spot 1 and by spot 0).
 * "106" → [jf]: "0" and "06" are skipped, so ways[1] stays empty.
 */

const _ = '';
const note = ['2', '2', '6'];

type Cells = NonNullable<GridFrame['values']>;
const table = (row0: string[], row1: string[], row2: string[]): Cells => [
  row0,
  row1,
  row2,
  ['""', _, _],
];

const spec: ScribbleSpec = {
  itemId: 'imp-30-decode-numbers',
  solution: {
    approachId: 'bottom-up-decoding-table',
    label: 'Bottom-up decoding table',
    file: 'variants/bottom-up-decoding-table.go',
  },
  title: 'Decode Numbers from the back',
  kicker: 'Read the end of the note first, then put letters in front of what you know',
  steps: [
    {
      id: 'story',
      label: 'The secret note',
      title: 'Read a note written in numbers',
      tone: 'teal',
      body: [
        'Your friend writes in a secret code: **1** means a, **2** means b, and so on up to **26** for z.',
        'Today’s note says **226**. But nobody wrote spaces! It could be 2·2·6, or 2·26, or 22·6. List **every** way to read it.',
      ],
      note: 'No key starts with 0, so a 0 can only be read as part of 10 or 20. No reading at all? Then the answer is an empty list.',
      scene: {
        kind: 'story',
        headline: 'Every way to read 226',
        props: [
          { icon: 'envelope', label: 'Secret note', sub: '226', tone: 'teal' },
          { icon: 'book', label: 'Code book', sub: '1 → a … 26 → z', tone: 'orange', badge: '26' },
          { icon: 'letters', label: 'Every reading', sub: 'all of them', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'look up', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the end of the note and work back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'From the front, or from the back?',
      tone: 'pink',
      body: [
        'The main way starts at the front: it tries every key that fits, goes one key deeper, and saves a reading at each leaf of the tree.',
        'This way starts at the **back**. For every spot it writes down [[green|all readings of the rest of the note]], built from the lists it already wrote below it. No recursion: the last list it makes is the answer.',
      ],
      note: 'It only tries two keys per spot (one digit, two digits) instead of looking through all 26.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find every reading',
        cards: [
          {
            title: 'Branch and save',
            lines: ['start at the front', 'try a key, go deeper', 'the main way'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Table from back',
            lines: ['start at the end', 'list each tail’s readings', 'reuse the lists below'],
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the table.',
      },
    },
    {
      id: 'key-idea',
      label: 'Key + tail',
      title: 'A reading = one key + the rest',
      tone: 'orange',
      body: [
        'Every reading of 226 starts with one key. After it comes the [[blue|tail]]: the digits still to read.',
        'So if we already knew every reading of each tail, we would only have to put one letter in front. Short tails are easy, so start with the shortest: the back of the note.',
      ],
      note: 'Every reading of 226 = b + a reading of 26, or v + a reading of 6.',
      scene: {
        kind: 'array',
        headline: 'Cut 226 into a key and a tail',
        rows: [{ label: 'note', values: note }],
        frames: [
          {
            hint: 'Stand at spot 0. A reading of 226 has to start with key 2 or key 22.',
            pointers: [{ at: 0, label: 'spot', tone: 'blue' }],
          },
          {
            hint: 'Key 2 → b. The tail is 26, and every reading of 26 can follow the b.',
            pointers: [{ at: 0, label: 'spot', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'key', value: '2 → b', tone: 'orange' },
              { label: 'tail', value: '26', tone: 'blue' },
            ],
          },
          {
            hint: 'Key 22 → v. The tail is 6, and every reading of 6 can follow the v.',
            pointers: [{ at: 0, label: 'spot', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'key', value: '22 → v', tone: 'orange' },
              { label: 'tail', value: '6', tone: 'blue' },
            ],
          },
          {
            hint: 'So learn the tails first. The shortest tail of all sits past the last digit.',
            pointers: [{ at: 3, label: 'end', tone: 'green' }],
            say: { text: 'start at the back', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the table',
      title: 'Fill the table, bottom row first',
      tone: 'green',
      body: [
        'Each row is one spot in the note, labelled with its tail. The row holds **every reading of that tail**.',
        'Fill from the bottom up. At each spot try a [[orange|1-digit]] key and a [[orange|2-digit]] key, and put its letter in front of every reading in the row it jumps to.',
      ],
      note: 'The arrows show which finished row each new reading was copied from.',
      scene: {
        kind: 'grid',
        headline: 'Every reading of each tail',
        rowLabels: ['226', '26', '6', 'end'],
        cells: table([_, _, _], [_, _, _], [_, _, _]),
        frames: [
          {
            hint: 'Past the last digit the tail is empty. It has one reading: the empty one, "".',
            marks: [{ r: 3, c: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'spot', value: '3 (the end)', tone: 'green' }],
          },
          {
            hint: 'Spot 2, tail 6: key 6 → f, in front of "" makes f. Two digits would run off the end.',
            values: table([_, _, _], [_, _, _], ['f', _, _]),
            arrows: [{ from: [3, 0], to: [2, 0], tone: 'orange', label: 'f +' }],
            board: [
              { label: 'spot', value: '2', tone: 'blue' },
              { label: 'key', value: '6 → f', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 1, tail 26: key 2 → b, in front of every reading of 6: bf.',
            values: table([_, _, _], ['bf', _, _], ['f', _, _]),
            arrows: [{ from: [2, 0], to: [1, 0], tone: 'orange', label: 'b +' }],
            board: [
              { label: 'spot', value: '1', tone: 'blue' },
              { label: 'key', value: '2 → b', tone: 'orange' },
            ],
          },
          {
            hint: 'Key 26 → z jumps to the end, so z goes in front of "": z.',
            values: table([_, _, _], ['bf', 'z', _], ['f', _, _]),
            arrows: [{ from: [3, 0], to: [1, 1], tone: 'orange', label: 'z +' }],
            board: [
              { label: 'spot', value: '1', tone: 'blue' },
              { label: 'key', value: '26 → z', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 0, tail 226: key 2 → b, in front of both readings of 26: bbf and bz.',
            values: table(['bbf', 'bz', _], ['bf', 'z', _], ['f', _, _]),
            arrows: [
              { from: [1, 0], to: [0, 0], tone: 'orange', label: 'b +' },
              { from: [1, 1], to: [0, 1], tone: 'orange' },
            ],
            board: [
              { label: 'spot', value: '0', tone: 'blue' },
              { label: 'key', value: '2 → b', tone: 'orange' },
            ],
          },
          {
            hint: 'Key 22 → v jumps to spot 2, so v goes in front of f: vf. The 6 row is used again!',
            values: table(['bbf', 'bz', 'vf'], ['bf', 'z', _], ['f', _, _]),
            marks: [{ r: 2, c: 0, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [0, 2], tone: 'orange', label: 'v +' }],
            board: [
              { label: 'spot', value: '0', tone: 'blue' },
              { label: 'key', value: '22 → v', tone: 'orange' },
            ],
          },
          {
            hint: 'The top row holds every reading of the whole note. That row is the answer.',
            marks: [{ r: 0, c: 0, c2: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'ways[0]', value: 'bbf, bz, vf', tone: 'pink' }],
            say: { text: 'top row = the answer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three ways to cut 226',
      tone: 'pink',
      body: [
        'Each reading is one way to cut the note into keys. Brackets show the cuts.',
        'The answer is [[pink|bbf, bz, vf]], in any order.',
      ],
      note: 'This Go code tries the 1-digit key first at every spot, so it lists them in this same order on every run.',
      scene: {
        kind: 'array',
        headline: 'Same note, three cuts',
        rows: [
          { label: 'bbf', values: note },
          { label: 'bz', values: note },
          { label: 'vf', values: note },
        ],
        frames: [
          {
            hint: 'bbf = 2 | 2 | 6.   bz = 2 | 26.   vf = 22 | 6.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'bracket' },
              { row: 0, from: 1, tone: 'orange', style: 'bracket' },
              { row: 0, from: 2, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 2, from: 2, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'bbf', value: '2 · 2 · 6', tone: 'orange' },
              { label: 'bz', value: '2 · 26', tone: 'blue' },
              { label: 'vf', value: '22 · 6', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'trade',
      label: 'Tree or table?',
      title: 'Read each tail once, keep them all',
      tone: 'purple',
      body: [
        'The tree reads the tail “6” twice: once under bb and once under v. The table reads it [[green|once]] and copies its list wherever it is needed.',
        'The price: the table keeps the readings of **every** tail at the same time, while the tree only holds the reading it is on. Either way, every full reading must be written out.',
      ],
      note: 'A note of thirty 1s still has 1,346,269 readings, whichever way you list them.',
      scene: {
        kind: 'cards',
        headline: 'What each way does with the tail 6',
        cards: [
          {
            title: 'The tree',
            lines: ['reads tail “6” twice', 'under bb and under v', 'holds one reading'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'The table',
            lines: ['reads tail “6” once', 'puts v in front of f', 'holds every tail’s list'],
            tone: 'green',
            icon: 'shelf',
            wins: true,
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
        'ways is the table: ways[index] holds every reading of the tail from spot index. The outer loop walks from the back; width is the 1- or 2-digit key.',
      ],
      note: 'A tail with no reading stays nil. If ways[0] is nil, the code returns an empty list.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc decodeNumbers(digits string) []string {\n\tways := make([][]string, len(digits)+1)\n\tways[len(digits)] = []string{""}\n\tfor index := len(digits) - 1; index >= 0; index-- {\n\t\tfor width := 1; width <= 2 && index+width <= len(digits); width++ {\n\t\t\tkey := digits[index : index+width]\n\t\t\tif key[0] == \'0\' {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tvalue, _ := strconv.Atoi(key)\n\t\t\tif value < 1 || value > 26 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tcharacter := byte(\'a\' + value - 1)\n\t\t\tfor _, suffix := range ways[index+len(key)] {\n\t\t\t\tways[index] = append(ways[index], string(character)+suffix)\n\t\t\t}\n\t\t}\n\t}\n\tif ways[0] == nil {\n\t\treturn []string{}\n\t}\n\treturn ways[0]\n}\n',
        notes: [
          {
            match: 'ways := make([][]string, len(digits)+1)',
            note: 'one row per spot, plus the end',
            tone: 'teal',
            role: 'setup',
            why: 'ways[i] will hold every reading of the digits from spot i on. Spot 3 is the empty end.',
          },
          {
            match: 'ways[len(digits)] = []string{""}',
            note: 'the end: one empty reading',
            tone: 'green',
            role: 'store',
            why: 'Past the last digit there is exactly one way to read nothing, and every reading builds on it.',
          },
          {
            match: 'for index := len(digits) - 1',
            note: 'from the last spot back to 0',
            tone: 'blue',
            role: 'loop',
            why: 'Each row needs the rows after it, so fill from spot 2 back to spot 0: no recursion needed.',
          },
          {
            match: 'for width := 1; width <= 2',
            note: 'a 1-digit key, then a 2-digit key',
            tone: 'orange',
            role: 'loop',
            why: 'A letter’s key is 1 or 2 digits long, as long as it doesn’t run off the end.',
          },
          {
            match: 'key := digits[index : index+width]',
            note: 'the key: "2", or "22"',
            tone: 'orange',
            role: 'lookup',
            why: 'Cuts out the digits this letter would use, starting at this spot.',
          },
          {
            match: "if key[0] == '0'",
            note: 'no key starts with 0',
            tone: 'red',
            role: 'guard',
            why: 'Keys go 1 to 26 with no leading 0, so "0" and "06" are never letters.',
          },
          {
            match: 'continue',
            note: 'skip this key',
            tone: 'red',
            role: 'guard',
            why: 'This key can’t be a letter, so try the next width.',
          },
          {
            match: 'value, _ := strconv.Atoi(key)',
            note: 'the key as a number',
            tone: 'orange',
            role: 'setup',
            why: '"26" as text becomes 26, so it can be checked against the book.',
          },
          {
            match: 'if value < 1 || value > 26',
            note: 'past 26: not in the book',
            tone: 'red',
            role: 'guard',
            why: 'Only 1 to 26 have letters, so "27" is not a key.',
          },
          {
            match: 'continue',
            note: 'not in the book: skip',
            tone: 'red',
            role: 'guard',
            why: 'Not a letter, so this width adds nothing to the row.',
          },
          {
            match: "character := byte('a' + value - 1)",
            note: 'the key’s letter',
            tone: 'orange',
            role: 'lookup',
            why: '1 → a, 2 → b, 26 → z: count up from a.',
          },
          {
            match: 'for _, suffix := range ways[index+len(key)]',
            note: 'every reading of the tail after the key',
            tone: 'purple',
            role: 'loop',
            why: 'The rest after the key is already solved, so its row is reused: ways[2] = [f] serves twice.',
          },
          {
            match: 'ways[index] = append(ways[index], string(character)+suffix)',
            note: 'letter in front, add it to this row',
            tone: 'pink',
            role: 'push',
            why: 'Spot 1: b + f and z + "" give ways[1] = [bf z].',
          },
          {
            match: 'if ways[0] == nil',
            note: 'no reading at all: an empty list',
            tone: 'red',
            role: 'guard',
            why: 'A note like "0…" has no reading at all, and should give an empty list, not nil.',
          },
          {
            match: 'return []string{}',
            note: 'an empty list, never nil',
            tone: 'red',
            role: 'result',
            why: '"226" has readings, so this is skipped; for "0" row 0 stays nil, and an empty list is the clean answer.',
          },
          {
            match: 'return ways[0]',
            note: 'the top row is the answer',
            tone: 'green',
            role: 'result',
            why: 'Row 0 holds every reading of the whole note: [bbf bz vf].',
          },
        ],
        cost: {
          time: '2 keys per spot, plus every stored letter → O(D·K·L + R)',
          space: 'a list per spot, R letters in all → O(D + R)',
        },
      },
    },
  ],
};

export default spec;
