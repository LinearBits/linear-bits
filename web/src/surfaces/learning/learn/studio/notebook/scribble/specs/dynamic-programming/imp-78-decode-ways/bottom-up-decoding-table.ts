import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: s = "122610" → 5 readings (ABBFJ, ABZJ, AVFJ, LBFJ, LZJ), as in the main explainer.
 * ways[k] = ways to read the first k digits. Go makes the table as seven 0s, then
 * ways[0], ways[1] = 1, 1, and each later box grows twice (digit alone, then the pair):
 *   index 2: "2" → +ways[1] = 1, "12" → +ways[0] = 1 → 2
 *   index 3: "2" → +ways[2] = 2, "22" → +ways[1] = 1 → 3
 *   index 4: "6" → +ways[3] = 3, "26" → +ways[2] = 2 → 5
 *   index 5: "1" → +ways[4] = 5, "61" is past 26  → 5
 *   index 6: "0" adds nothing,   "10" → +ways[4] = 5 → 5
 * Table [1, 1, 2, 3, 5, 5, 5] → return ways[6] = 5.
 */

const empty = '';
const digits: SpecCell[] = [empty, '1', '2', '2', '6', '1', '0'];
const final: SpecCell[] = [1, 1, 2, 3, 5, 5, 5];

const message = (ways: SpecCell[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 'digits', values: digits },
    { label: 'ways', values: ways },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-78-decode-ways',
  solution: {
    approachId: 'bottom-up-decoding-table',
    label: 'Bottom-up decoding table',
    file: 'variants/bottom-up-decoding-table.go',
  },
  title: 'Decode Ways with a whole table',
  kicker: 'One box for the first 0, 1, 2 … 6 digits of the message, filled left to right',
  steps: [
    {
      id: 'story',
      label: 'The secret text',
      title: 'A secret message with no spaces',
      tone: 'teal',
      body: [
        'You and a friend use a code: [[teal|A = 1, B = 2, … Z = 26]]. Your friend texts you [[orange|122610]] — but forgot the spaces!',
        'Is it 1 2 2 6 10? Or 12 26 10? How many **different messages** could it be?',
      ],
      note: 'If the digits can’t be read at all, the answer is 0.',
      scene: {
        kind: 'story',
        headline: 'How many ways to read 122610?',
        props: [
          { icon: 'phone', label: 'Secret text', sub: '1 2 2 6 1 0', tone: 'orange' },
          { icon: 'letters', label: 'The code', sub: 'A = 1 … Z = 26', tone: 'teal' },
          { icon: 'magnifier', label: 'How many?', sub: 'ways to read it', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'decode', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep a whole table, one box per prefix.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two boxes, or the whole table?',
      tone: 'pink',
      body: [
        'The main way slides just two numbers, **prev** and **cur**, along the digits and forgets every older count.',
        'This way keeps [[green|every count]] in a table: box k holds the ways to read the first k digits. Same speed, a bit more memory — and every count along the way stays on the page.',
      ],
      note: 'Both look at each digit once. The table simply never throws a box away.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the counts',
        cards: [
          {
            title: 'Two boxes',
            lines: ['prev and cur slide along', 'older counts are dropped', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Whole table',
            lines: ['one box per prefix', 'every count is kept', '6 digits → 7 boxes'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Both take O(n) time. Here we follow the whole table.',
      },
    },
    {
      id: 'the-table',
      label: 'A box per prefix',
      title: 'A box for every prefix',
      tone: 'orange',
      body: [
        'Make a table with 7 boxes, one more than the 6 digits. Box k will hold the ways to read the **first k digits**. Go fills every new box with 0.',
        'Box 0 (nothing read) gets [[green|1]]: there is one way to read nothing. Box 1 gets [[green|1]] too: the first digit, 1, can only be A.',
      ],
      note: 'A letter is one digit 1–9, or a pair 10–26. A 0 only works inside 10 or 20.',
      scene: {
        ...message([0, 0, 0, 0, 0, 0, 0]),
        headline: 'Box k = ways to read the first k digits',
        frames: [
          {
            hint: 'Seven boxes, all 0 to start. Box k sits under the k-th digit.',
            board: [{ label: 'boxes', value: '6 digits + 1 = 7', tone: 'orange' }],
          },
          {
            hint: 'Box 0 = 1 (read nothing). Box 1 = 1 (“1” can only be A).',
            values: [digits, [1, 1, 0, 0, 0, 0, 0]],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'box 0', value: '1 way', tone: 'green' },
              { label: 'box 1', value: '1 way', tone: 'green' },
            ],
          },
          {
            hint: 'Later, box 4 (1226) adds box 3 if “6” works alone, and box 2 if “26” is a pair.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 4, tone: 'blue', style: 'ring' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 3, to: 4, tone: 'blue', label: '6 alone' },
              { row: 1, from: 2, to: 4, tone: 'green', label: '26' },
            ],
            say: { text: 'box k = box k − 1 (alone) + box k − 2 (pair)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill-2-to-4',
      label: 'Fill boxes 2 to 4',
      title: 'Fill the table, one box at a time',
      tone: 'green',
      body: [
        'index walks from 2 up to 6. Each box starts at 0 and gets two chances to grow: [[blue|+ the box one back]] if its digit works alone, and [[green|+ the box two back]] if the last two digits make 10 to 26.',
      ],
      note: 'The code writes ways[index] += … twice, so a box really does grow in two steps.',
      scene: {
        ...message([1, 1, 0, 0, 0, 0, 0]),
        headline: 'Boxes 2, 3 and 4',
        frames: [
          {
            hint: 'index = 2: box 2 is still 0. Its digit is the 2; the pair is 12.',
            pointers: [{ row: 1, at: 2, label: 'index', tone: 'purple' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: '“2” alone is B: add box 1. Box 2 = 0 + 1 = 1.',
            values: [digits, [1, 1, 1, 0, 0, 0, 0]],
            pointers: [{ row: 1, at: 2, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'blue', label: 'B' }],
            board: [
              { label: 'alone', value: '2 = B ✓', tone: 'blue' },
              { label: 'box 2', value: '0 + 1 = 1', tone: 'orange' },
            ],
          },
          {
            hint: '“12” is L: add box 0. Box 2 = 1 + 1 = 2.',
            values: [digits, [1, 1, 2, 0, 0, 0, 0]],
            pointers: [{ row: 1, at: 2, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 2, tone: 'green', label: 'L' }],
            board: [
              { label: 'pair', value: '12 = L ✓', tone: 'green' },
              { label: 'box 2', value: '1 + 1 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'index = 3. “2” alone is B: add box 2. Box 3 = 0 + 2 = 2.',
            values: [digits, [1, 1, 2, 2, 0, 0, 0]],
            pointers: [{ row: 1, at: 3, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue', label: 'B' }],
            board: [
              { label: 'alone', value: '2 = B ✓', tone: 'blue' },
              { label: 'box 3', value: '0 + 2 = 2', tone: 'orange' },
            ],
          },
          {
            hint: '“22” is V: add box 1. Box 3 = 2 + 1 = 3.',
            values: [digits, [1, 1, 2, 3, 0, 0, 0]],
            pointers: [{ row: 1, at: 3, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 1, to: 3, tone: 'green', label: 'V' }],
            board: [
              { label: 'pair', value: '22 = V ✓', tone: 'green' },
              { label: 'box 3', value: '2 + 1 = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'index = 4. “6” alone is F: add box 3. Box 4 = 0 + 3 = 3.',
            values: [digits, [1, 1, 2, 3, 3, 0, 0]],
            pointers: [{ row: 1, at: 4, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 4, tone: 'blue', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 3, to: 4, tone: 'blue', label: 'F' }],
            board: [
              { label: 'alone', value: '6 = F ✓', tone: 'blue' },
              { label: 'box 4', value: '0 + 3 = 3', tone: 'orange' },
            ],
          },
          {
            hint: '“26” is Z: add box 2. Box 4 = 3 + 2 = 5.',
            values: [digits, [1, 1, 2, 3, 5, 0, 0]],
            pointers: [{ row: 1, at: 4, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 2, to: 4, tone: 'green', label: 'Z' }],
            board: [
              { label: 'pair', value: '26 = Z ✓', tone: 'green' },
              { label: 'box 4', value: '3 + 2 = 5', tone: 'orange' },
            ],
            say: { text: '1226 can be read 5 ways', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill-5-and-6',
      label: 'The tricky end',
      title: 'The last two digits: 1 and 0',
      tone: 'blue',
      body: [
        'The digit 1 works alone, but [[red|61]] is too big to be a letter.',
        'The digit 0 can’t stand alone, so box 6 gets nothing from box 5. But [[green|10]] is J, so it borrows from two boxes back.',
      ],
      note: 'A box that got nothing from either side would stay 0 — and so would the answer.',
      scene: {
        ...message([1, 1, 2, 3, 5, 0, 0]),
        headline: 'Boxes 5 and 6',
        frames: [
          {
            hint: 'index = 5: box 5 is still 0. Its digit is the 1; the pair is 61.',
            pointers: [{ row: 1, at: 5, label: 'index', tone: 'purple' }],
            marks: [
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 5, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: '“1” alone is A: add box 4. Box 5 = 0 + 5 = 5.',
            values: [digits, [1, 1, 2, 3, 5, 5, 0]],
            pointers: [{ row: 1, at: 5, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 5, tone: 'blue', style: 'ring' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 4, to: 5, tone: 'blue', label: 'A' }],
            board: [
              { label: 'alone', value: '1 = A ✓', tone: 'blue' },
              { label: 'box 5', value: '0 + 5 = 5', tone: 'orange' },
            ],
          },
          {
            hint: '“61” is past 26 — no letter, nothing to add. Box 5 stays 5.',
            pointers: [{ row: 1, at: 5, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 4, to: 5, tone: 'red', style: 'bracket' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'pair', value: '61 ✗', tone: 'red' },
              { label: 'box 5', value: '5 + 0 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'index = 6. “0” can’t stand alone, so nothing is added. Box 6 stays 0.',
            pointers: [{ row: 1, at: 6, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 6, tone: 'red', style: 'cross' },
              { row: 1, from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'alone', value: '0 ✗', tone: 'red' },
              { label: 'box 6', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: '“10” is J: add box 4. Box 6 = 0 + 5 = 5. The loop is done.',
            values: [digits, final],
            pointers: [{ row: 1, at: 6, label: 'index', tone: 'purple' }],
            marks: [
              { row: 0, from: 5, to: 6, tone: 'green', style: 'bracket' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
            ],
            hops: [{ row: 1, from: 4, to: 6, tone: 'green', label: 'J' }],
            board: [
              { label: 'pair', value: '10 = J ✓', tone: 'green' },
              { label: 'box 6', value: '0 + 5 = 5', tone: 'pink' },
            ],
            say: { text: 'return ways[6]', tone: 'pink' },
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
        'The last box says [[pink|5]]. The five messages are **ABBFJ**, **ABZJ**, **AVFJ**, **LBFJ** and **LZJ**.',
        'And because the table keeps every box, it also answers the smaller questions: “122” can be read 3 ways, “1226” 5 ways.',
      ],
      note: 'Answer: 5 ways to read 122610.',
      scene: {
        ...message(final),
        headline: 'The last box holds the answer',
        frames: [
          {
            hint: '1, 1, 2, 3, 5, 5, 5 — the last box counts readings of all six digits.',
            marks: [
              { row: 1, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '5', tone: 'pink' },
              { label: 'box 3', value: '122 → 3 ways', tone: 'green' },
              { label: 'box 4', value: '1226 → 5 ways', tone: 'green' },
            ],
            say: { text: 'ABBFJ · ABZJ · AVFJ · LBFJ · LZJ', tone: 'pink' },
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
        'ways is the table you just filled. The loop visits boxes 2 to n; each box adds the box one back if its digit stands alone, and the box two back if the pair is 10–26.',
      ],
      note: 'One look at each digit, one box per prefix.',
      scene: {
        kind: 'code',
        code: "func numberOfWaysDecodingBase26(s string) int {\n\tif len(s) == 0 || s[0] == '0' {\n\t\treturn 0\n\t}\n\tways := make([]int, len(s)+1)\n\tways[0], ways[1] = 1, 1\n\tfor index := 2; index <= len(s); index++ {\n\t\tif s[index-1] != '0' {\n\t\t\tways[index] += ways[index-1]\n\t\t}\n\t\ttwoDigits := int(s[index-2]-'0')*10 + int(s[index-1]-'0')\n\t\tif twoDigits >= 10 && twoDigits <= 26 {\n\t\t\tways[index] += ways[index-2]\n\t\t}\n\t}\n\treturn ways[len(s)]\n}",
        notes: [
          {
            match: "if len(s) == 0 || s[0] == '0'",
            note: 'empty, or starts with 0: no reading → 0',
            tone: 'red',
            role: 'guard',
            why: 'No letter is 0, so a leading 0 can never be read — and box 1 below assumes the first digit works.',
          },
          {
            match: 'return 0',
            note: 'no reading at all: 0',
            tone: 'red',
            role: 'result',
            why: 'An empty string or a leading 0 has no reading, so 0 — before box 1 is set to 1 for a first digit that works.',
          },
          {
            match: 'ways := make([]int, len(s)+1)',
            note: 'the table: n + 1 boxes, all 0',
            tone: 'orange',
            role: 'setup',
            why: 'The reference keeps just two numbers; the full table shows every box, at O(n) space.',
          },
          {
            match: 'ways[0], ways[1] = 1, 1',
            note: 'read nothing: 1 way; first digit: 1 way',
            tone: 'green',
            role: 'store',
            why: 'Empty has one reading (nothing), and a non-zero first digit is one letter.',
          },
          {
            match: 'for index := 2; index <= len(s); index++',
            note: 'fill boxes 2 to n, left to right',
            tone: 'purple',
            role: 'loop',
            why: 'Each box needs the one and two boxes before it, so they must be filled first.',
          },
          {
            match: "if s[index-1] != '0'",
            note: 'does this box’s digit work alone?',
            tone: 'blue',
            role: 'compare',
            why: 'A single 0 is no letter, so at index 6 the "0" alone adds nothing.',
          },
          {
            match: 'ways[index] += ways[index-1]',
            note: '…then add the box one back',
            tone: 'blue',
            role: 'update',
            why: 'Every reading of the shorter prefix gets this one letter added at the end.',
          },
          {
            match: "twoDigits := int(s[index-2]-'0')*10 + int(s[index-1]-'0')",
            note: 'the last two digits as one number',
            tone: 'green',
            role: 'setup',
            why: 'The two digits could also be one letter, like 12 = L or 26 = Z.',
          },
          {
            match: 'if twoDigits >= 10 && twoDigits <= 26',
            note: 'a real pair, 10 to 26?',
            tone: 'green',
            role: 'compare',
            why: 'Pairs below 10 start with 0 and pairs above 26 are no letter — 61 fails.',
          },
          {
            match: 'ways[index] += ways[index-2]',
            note: '…then add the box two back',
            tone: 'green',
            role: 'update',
            why: 'Each reading of the prefix two digits back gets the pair as its last letter.',
          },
          {
            match: 'return ways[len(s)]',
            note: 'the last box: ways to read it all',
            tone: 'pink',
            role: 'result',
            why: 'Table [1, 1, 2, 3, 5, 5, 5] ends on [[pink|5]] readings.',
          },
        ],
        cost: {
          time: 'one look at each digit → O(n)',
          space: 'a table of n + 1 boxes → O(n)',
        },
      },
    },
  ],
};

export default spec;
