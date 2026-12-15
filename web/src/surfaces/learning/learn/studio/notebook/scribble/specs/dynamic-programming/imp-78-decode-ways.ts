import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: s = "122610" → 5 readings (ABBFJ, ABZJ, AVFJ, LBFJ, LZJ).
 * Box k of the drawing = the first k digits read; box 0 is "nothing read yet".
 */

const empty = '';
const digits: SpecCell[] = [empty, '1', '2', '2', '6', '1', '0'];
const final: SpecCell[] = [1, 1, 2, 3, 5, 5, 5];
const upTo = (k: number): SpecCell[] => final.map((v, i) => (i <= k ? v : empty));

const message: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'digits', values: digits },
    { label: 'ways', values: upTo(1) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-78-decode-ways',
  title: 'How Decode Ways works',
  kicker: 'A secret text, a code where A = 1 and Z = 26, and no spaces',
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
        footer: 'Count the readings, don’t write them all out.',
      },
    },
    {
      id: 'rules',
      label: 'What is a letter?',
      title: 'Which digits make a letter?',
      tone: 'blue',
      body: [
        'A letter is either [[blue|one digit]] from 1 to 9, or [[green|two digits]] from 10 to 26.',
        'A **0** can never stand alone, and it can’t start a pair: “06” is not F. The only pairs with a 0 are 10 (J) and 20 (T).',
      ],
      note: 'So in 122610, the final 0 must team up with the 1 before it: 10 = J.',
      scene: {
        kind: 'cards',
        headline: 'What counts as one letter',
        cards: [
          {
            title: 'One digit',
            lines: ['1 to 9 → A to I', '0 alone → nothing'],
            value: '1–9',
            tone: 'blue',
          },
          {
            title: 'Two digits',
            lines: ['10 to 26 → J to Z', '27 or more → no'],
            value: '10–26',
            tone: 'green',
          },
          {
            title: 'Never',
            lines: ['no pair starts', 'with 0: “06” ✗'],
            value: '0? ✗',
            tone: 'red',
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Try every split?',
      title: 'Trying every split explodes',
      tone: 'pink',
      body: [
        'You could try every way to cut the digits into letters. But each extra digit can multiply the options by about 1.6.',
        'A text of sixty 1s can be read about [[pink|2.5 trillion]] ways.',
      ],
      note: 'Count, don’t list.',
      scene: {
        kind: 'growth',
        headline: 'Readings of a text full of 1s',
        rows: [
          { left: '6 digits', right: '13 readings' },
          { left: '20 digits', right: '10,946 readings' },
          { left: '40 digits', right: '165,580,141' },
          { left: '60 digits', right: '2.5 trillion' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'last-letter',
      label: 'The last letter',
      title: 'Think about the last letter',
      tone: 'orange',
      body: [
        'Take the first four digits, 1226. Its last letter is either the [[blue|6 alone]] (F) or the [[green|pair 26]] (Z).',
        'So ways(1226) = ways(122) **+** ways(12). One digit back, plus two digits back — when those are real letters.',
      ],
      note: 'ways(k) = ways(k − 1) if the digit is 1–9, + ways(k − 2) if the pair is 10–26.',
      scene: {
        ...message,
        headline: 'After 1226: the last letter is 6 or 26',
        frames: [
          {
            hint: '6 alone builds on box 3 (122). The pair 26 builds on box 2 (12).',
            values: [digits, [empty, empty, empty, empty, '?', empty, empty]],
            marks: [
              { row: 0, from: 4, tone: 'blue', style: 'ring' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 3, to: 4, tone: 'blue', label: '6 = F' },
              { row: 1, from: 2, to: 4, tone: 'green', label: '26 = Z' },
            ],
            say: { text: 'ways(1226) = ways(122) + ways(12)', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'read',
      label: 'Read digit by digit',
      title: 'Count the readings digit by digit',
      tone: 'green',
      body: [
        'Box 0 is 1: there is one way to read nothing. Box 1 is 1: the first digit, 1, can only be A.',
        'For each next digit, add [[blue|cur]] if it works alone, and [[green|prev]] if it makes a pair with the digit before it.',
      ],
      note: 'A digit that can’t go alone or in a pair would make the count 0.',
      scene: {
        ...message,
        headline: 'Box k = ways to read the first k digits',
        frames: [
          {
            hint: 'Start: nothing read = 1 way. The first digit 1 = A, so 1 way.',
            pointers: [
              { row: 1, at: 0, label: 'prev', tone: 'green' },
              { row: 1, at: 1, label: 'cur', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'Digit 2: “2” alone is B (+1), and “12” is L (+1). 2 ways.',
            values: [digits, upTo(2)],
            pointers: [
              { row: 1, at: 0, label: 'prev', tone: 'green' },
              { row: 1, at: 1, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
              { row: 0, from: 1, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 1, to: 2, tone: 'blue', label: 'B' },
              { row: 1, from: 0, to: 2, tone: 'green', label: 'L' },
            ],
            board: [
              { label: 'alone', value: '2 = B ✓', tone: 'blue' },
              { label: 'pair', value: '12 = L ✓', tone: 'green' },
              { label: 'ways', value: '1 + 1 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Digit 2 again: “2” is B (+2), and “22” is V (+1). 3 ways.',
            values: [digits, upTo(3)],
            pointers: [
              { row: 1, at: 1, label: 'prev', tone: 'green' },
              { row: 1, at: 2, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'blue', style: 'ring' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 2, to: 3, tone: 'blue', label: 'B' },
              { row: 1, from: 1, to: 3, tone: 'green', label: 'V' },
            ],
            board: [
              { label: 'alone', value: '2 = B ✓', tone: 'blue' },
              { label: 'pair', value: '22 = V ✓', tone: 'green' },
              { label: 'ways', value: '2 + 1 = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'Digit 6: “6” is F (+3), and “26” is Z (+2). 5 ways.',
            values: [digits, upTo(4)],
            pointers: [
              { row: 1, at: 2, label: 'prev', tone: 'green' },
              { row: 1, at: 3, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 4, tone: 'blue', style: 'ring' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 3, to: 4, tone: 'blue', label: 'F' },
              { row: 1, from: 2, to: 4, tone: 'green', label: 'Z' },
            ],
            board: [
              { label: 'alone', value: '6 = F ✓', tone: 'blue' },
              { label: 'pair', value: '26 = Z ✓', tone: 'green' },
              { label: 'ways', value: '3 + 2 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Digit 1: “1” is A (+5), but “61” is past 26 — no letter. Still 5 ways.',
            values: [digits, upTo(5)],
            pointers: [
              { row: 1, at: 3, label: 'prev', tone: 'green' },
              { row: 1, at: 4, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 5, tone: 'blue', style: 'ring' },
              { row: 0, from: 4, to: 5, tone: 'red', style: 'bracket' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 4, to: 5, tone: 'blue', label: 'A' }],
            board: [
              { label: 'alone', value: '1 = A ✓', tone: 'blue' },
              { label: 'pair', value: '61 ✗', tone: 'red' },
              { label: 'ways', value: '5 + 0 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Digit 0: alone it’s nothing (+0), but “10” is J (+5). 5 ways!',
            values: [digits, upTo(6)],
            pointers: [
              { row: 1, at: 4, label: 'prev', tone: 'green' },
              { row: 1, at: 5, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 6, tone: 'red', style: 'cross' },
              { row: 0, from: 5, to: 6, tone: 'green', style: 'bracket' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [{ row: 1, from: 4, to: 6, tone: 'green', label: 'J' }],
            board: [
              { label: 'alone', value: '0 ✗', tone: 'red' },
              { label: 'pair', value: '10 = J ✓', tone: 'green' },
              { label: 'ways', value: '0 + 5 = 5', tone: 'pink' },
            ],
            say: { text: '122610 can be read 5 different ways', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'two-numbers',
      label: 'Two numbers is enough',
      title: 'Keep just two numbers',
      tone: 'purple',
      body: [
        'Each new box only looked [[blue|one back]] and [[green|two back]]. So the code keeps just two numbers, **prev** and **cur**, and slides them along the message.',
      ],
      note: 'prev, cur = cur, next — both move one digit to the right.',
      scene: {
        kind: 'array',
        headline: 'prev and cur slide along the digits',
        showIndex: false,
        rows: [{ values: [1, 1] }],
        frames: [
          {
            hint: 'Start: prev = 1 (nothing read), cur = 1 (just “1”).',
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
          },
          {
            hint: 'Digit 2: next = 1 + 1 = 2. Slide: prev = 1, cur = 2.',
            values: [[1, 2]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'Digit 2: next = 2 + 1 = 3. Slide: prev = 2, cur = 3.',
            values: [[2, 3]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'Digit 6: next = 3 + 2 = 5. Slide: prev = 3, cur = 5.',
            values: [[3, 5]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'Digit 1: next = 5 (61 is no letter). Slide: prev = 5, cur = 5.',
            values: [[5, 5]],
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
          },
          {
            hint: 'Digit 0: next = 0 + prev = 5. Slide: prev = 5, cur = 5. Return cur.',
            pointers: [
              { at: 0, label: 'prev', tone: 'green' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'purple', label: 'slides' }],
            marks: [{ from: 1, tone: 'pink', style: 'ring' }],
            say: { text: 'return cur → 5', tone: 'pink' },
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
        'Every one of them ends in J, because the final 0 only works as part of 10.',
      ],
      note: 'Answer: 5 ways to read 122610.',
      scene: {
        ...message,
        headline: 'The last box holds the answer',
        frames: [
          {
            hint: '1, 1, 2, 3, 5, 5, 5 — the last box counts readings of all six digits.',
            values: [digits, final],
            marks: [
              { row: 1, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '5', tone: 'pink' }],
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
        'The code is the digit-by-digit walk with only two boxes. The box next starts at 0 and gets cur if the digit stands alone. It also gets prev if the pair is 10–26.',
      ],
      note: 'One look at each digit, two numbers of memory.',
      scene: {
        kind: 'code',
        code: "func numberOfWaysDecodingBase26(s string) int {\n\tif len(s) == 0 || s[0] == '0' {\n\t\treturn 0\n\t}\n\tprev, cur := 1, 1\n\tfor i := 1; i < len(s); i++ {\n\t\tnext := 0\n\t\tif s[i] != '0' {\n\t\t\tnext = cur\n\t\t}\n\t\ttwo := int(s[i-1]-'0')*10 + int(s[i]-'0')\n\t\tif two >= 10 && two <= 26 {\n\t\t\tnext += prev\n\t\t}\n\t\tprev, cur = cur, next\n\t}\n\treturn cur\n}\n",
        notes: [
          {
            match: 'if len(s) == 0',
            note: 'empty, or starts with 0: no reading → 0',
            tone: 'red',
            role: 'guard',
            why: 'A message can’t start with 0 — no letter is written as 0 or as “06”.',
          },
          {
            match: 'return 0',
            note: 'no message fits',
            tone: 'red',
            role: 'result',
            why: 'With nothing to read, or a bad first digit, there are zero readings.',
          },
          {
            match: 'prev, cur := 1, 1',
            note: 'boxes 0 and 1: 1 way each',
            tone: 'green',
            role: 'setup',
            why: 'One way to read nothing, and the first digit 1 can only be A.',
          },
          {
            match: 'for i := 1',
            note: 'read the next digit',
            tone: 'teal',
            role: 'loop',
            why: 'Each new box only needs the one and two before it, so we go digit by digit.',
          },
          {
            match: 'next := 0',
            note: 'the new box starts at 0',
            tone: 'orange',
            role: 'setup',
            why: 'It grows only from the endings that are real letters.',
          },
          {
            match: "if s[i] != '0'",
            note: 'can this digit stand alone?',
            tone: 'blue',
            role: 'compare',
            why: 'A letter can be one digit from 1 to 9, but never a lone 0.',
          },
          {
            match: 'next = cur',
            note: 'digit alone is a letter: add cur',
            tone: 'blue',
            role: 'update',
            why: 'Every reading of the digits before it gets this one letter on the end.',
          },
          {
            match: 'two := ',
            note: 'the last two digits as one number',
            tone: 'green',
            role: 'setup',
            why: 'The last letter could also be a pair, like 26 = Z.',
          },
          {
            match: 'two >= 10 && two <= 26',
            note: 'a real pair, 10 to 26?',
            tone: 'green',
            role: 'compare',
            why: 'Pairs must be 10 to 26 — “06” is not F, and 27 is no letter.',
          },
          {
            match: 'next += prev',
            note: '…then add prev',
            tone: 'green',
            role: 'update',
            why: 'Every reading two digits back gets the pair as its last letter.',
          },
          {
            match: 'prev, cur = cur, next',
            note: 'slide both boxes one digit along',
            tone: 'purple',
            role: 'move',
            why: 'Only the last two boxes are ever needed, so both slide one digit along.',
          },
          {
            match: 'return cur',
            note: 'ways to read the whole message',
            tone: 'pink',
            role: 'result',
            why: 'For 122610 that is [[pink|5]] messages, every one ending in J.',
          },
        ],
        cost: { time: 'one look at each digit → O(n)', space: 'just prev and cur → O(1)' },
      },
    },
  ],
};

export default spec;
