import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: digits "23" (2 → abc, 3 → def) → ad, ae, af, bd, be, bf, cd, ce, cf (9).
 * Instrumented trace of the iterative product:
 *   start  [""]
 *   key 2: "" + a, b, c            → [a, b, c]                 (room for 1 × 3)
 *   key 3: a + d, e, f · b + d, e, f · c + d, e, f → [ad … cf] (room for 3 × 3)
 * Words made in all: "23" → 3 + 9 = 12, "234" → 39, "7979" → 340.
 */

const answer = ['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf'];
const blank9 = ['', '', '', '', '', '', '', '', ''];
const upTo = (k: number) => answer.map((word, i) => (i < k ? word : ''));

type Board = NonNullable<ArrayFrame['board']>;
const made = (k: number, of: number): Board[number] => ({
  label: 'new list',
  value: `${k} of ${of}`,
  tone: k === of ? 'green' : 'pink',
});

/** Round 1: the empty word meets letter k of key 2. */
function round1(k: number, hint: string): ArrayFrame {
  const letters = ['a', 'b', 'c'];
  return {
    hint,
    values: [letters, ['""'], letters.map((l, i) => (i <= k ? l : ''))],
    marks: [
      { row: 0, from: k, tone: 'blue', style: 'ring' },
      { row: 1, from: 0, tone: 'purple', style: 'ring' },
      { row: 2, from: k, tone: 'green', style: 'fill' },
    ],
    links: [{ from: [1, 0], to: [2, k], tone: 'green', label: `+${letters[k]}` }],
    board: [{ label: 'word', value: '"" (empty)', tone: 'purple' }, made(k + 1, 3)],
  };
}

/** Round 2: word p of [a, b, c] meets every letter of key 3. */
function round2(p: number, hint: string): ArrayFrame {
  const word = ['a', 'b', 'c'][p]!;
  return {
    hint,
    values: [['d', 'e', 'f'], ['a', 'b', 'c'], upTo(3 * p + 3)],
    marks: [
      { row: 0, from: 0, to: 2, tone: 'orange', style: 'bracket' },
      { row: 1, from: p, tone: 'purple', style: 'ring' },
      { row: 2, from: 3 * p, to: 3 * p + 2, tone: 'green', style: 'fill' },
    ],
    links: [0, 1, 2].map((i) => ({
      from: [1, p] as [number, number],
      to: [2, 3 * p + i] as [number, number],
      tone: 'green' as const,
    })),
    board: [{ label: 'word', value: word, tone: 'purple' }, made(3 * p + 3, 9)],
  };
}

const spec: ScribbleSpec = {
  itemId: 'imp-36-letter-combinations-of-a-phone-number',
  solution: {
    approachId: 'iterative-cartesian-product',
    label: 'Iterative cartesian product',
    file: 'variants/iterative-cartesian-product.go',
  },
  title: 'Phone Letters by growing a list',
  kicker: 'One list of words, and every key press makes it longer',
  steps: [
    {
      id: 'story',
      label: 'The keypad',
      title: 'What could “23” spell?',
      tone: 'teal',
      body: [
        'On an old phone, each number key holds a few letters. Key [[blue|2]] has a, b, c. Key [[orange|3]] has d, e, f.',
        'Someone pressed **2** then **3**. List **every** two-letter string they might have meant: one letter from key 2, then one from key 3.',
      ],
      note: 'The full keypad: 2 abc, 3 def, 4 ghi, 5 jkl, 6 mno, 7 pqrs, 8 tuv, 9 wxyz. No keys pressed means an empty list.',
      scene: {
        kind: 'story',
        headline: 'Two presses: 2, then 3',
        props: [
          { icon: 'phone', label: 'Key 2', sub: 'a  b  c', tone: 'blue', badge: '3' },
          { icon: 'phone', label: 'Key 3', sub: 'd  e  f', tone: 'orange', badge: '3' },
          { icon: 'letters', label: 'Every string', sub: 'ad, ae, …', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'then', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: grow one whole list, a key at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk a tree, or grow a list?',
      tone: 'pink',
      body: [
        'The main way walks a tree of choices: go deep, save a string, step back, try the next letter.',
        'This way never steps back. It keeps a [[green|list of words so far]], and each key turns it into a longer list: every word gets every letter of that key glued on its end.',
      ],
      note: 'No recursion here, but for a moment the old list and the new one sit in memory together.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list every string',
        cards: [
          {
            title: 'Walk the tree',
            lines: ['go deep, save, come back', 'one letter per call', 'the main way'],
            value: '13 calls',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Grow the list',
            lines: ['start with one empty word', 'every word + every letter', 'one round per key'],
            value: '2 rounds',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Same 9 strings. Here we follow the growing list.',
      },
    },
    {
      id: 'rounds',
      label: 'One round per key',
      title: 'Each key multiplies the list',
      tone: 'orange',
      body: [
        'Start with a list holding one word: the **empty** word "". It is the string before any key is pressed.',
        'Each key is one round. Every word in the list meets every letter on the key, and all those new words make the [[orange|next list]].',
      ],
      note: 'Key 2 has 3 letters, so 1 word becomes 3. Key 3 has 3 letters, so 3 words become 9.',
      scene: {
        kind: 'growth',
        headline: 'The list after each round',
        rows: [
          { left: 'start', right: '1 word: ""' },
          { left: '+ key 2 (abc)', right: '1 × 3 = 3 words' },
          { left: '+ key 3 (def)', right: '3 × 3 = 9 words' },
        ],
        mood: 'happy',
        footer: 'After the last key, the list is the answer.',
      },
    },
    {
      id: 'round-1',
      label: 'Round 1: key 2',
      title: 'The empty word meets a, b, c',
      tone: 'blue',
      body: [
        'Round 1 has just one word to grow: the empty word. Glue each letter of key 2 on its end, in keypad order.',
        'The new list gets room for 1 × 3 = 3 words before the round starts.',
      ],
      note: '"" + a is just a: gluing a letter onto nothing gives the letter.',
      scene: {
        kind: 'array',
        headline: 'Key 2: a, b, c',
        showIndex: false,
        rows: [
          { label: 'key 2', values: ['a', 'b', 'c'] },
          { label: 'list', values: ['""'] },
          { label: 'new list', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: the list holds one word, the empty word "". Key 2 has a, b, c.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'list', value: '1 word', tone: 'purple' }, made(0, 3)],
          },
          round1(0, '"" + a = a. It goes into the new list.'),
          round1(1, '"" + b = b.'),
          round1(2, '"" + c = c. The new list a, b, c now becomes the list.'),
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2: key 3',
      title: 'Every word meets d, e, f',
      tone: 'green',
      body: [
        'Round 2 grows each word of [[purple|a, b, c]] in turn. Each one meets all three letters of key 3: d, e, f.',
        'That gives 3 words × 3 letters = **9** new words, in this order.',
      ],
      note: 'The words are taken in list order, and the letters in keypad order.',
      scene: {
        kind: 'array',
        headline: 'Key 3: d, e, f',
        showIndex: false,
        rows: [
          { label: 'key 3', values: ['d', 'e', 'f'] },
          { label: 'list', values: ['a', 'b', 'c'] },
          { label: 'new list', values: blank9 },
        ],
        frames: [
          {
            hint: 'Round 2: the list is a, b, c. The new list has room for 3 × 3 = 9.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'list', value: '3 words', tone: 'purple' }, made(0, 9)],
          },
          round2(0, 'a meets every letter of key 3: ad, ae, af.'),
          round2(1, 'b meets every letter: bd, be, bf.'),
          round2(2, 'c meets every letter: cd, ce, cf. 3 words × 3 letters = 9.'),
          {
            hint: 'No keys left. The new list becomes the list, and it is the answer.',
            values: [['d', 'e', 'f'], ['a', 'b', 'c'], answer],
            marks: [{ row: 2, from: 0, to: 8, tone: 'green', style: 'done' }],
            board: [made(9, 9)],
            say: { text: '1 → 3 → 9 words', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Nine strings from “23”',
      tone: 'pink',
      body: [
        'The last list is the answer: [[pink|ad, ae, af, bd, be, bf, cd, ce, cf]].',
        'Each word of the round-1 list grew into a group of three.',
      ],
      note: 'Answer for "23": those 9 strings, in any order.',
      scene: {
        kind: 'array',
        headline: '"23" spells 9 strings',
        rows: [{ label: 'answer', values: answer }],
        frames: [
          {
            hint: 'Nine two-letter strings, none missing, none twice.',
            marks: [{ from: 0, to: 8, tone: 'green', style: 'done' }],
            board: [{ label: 'count', value: '9', tone: 'pink' }],
          },
          {
            hint: 'Groups of three: from a, from b, from c. Each group runs d, e, f.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 8, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '3 × 3 = 9', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Words made',
      title: 'The last round is most of the work',
      tone: 'purple',
      body: [
        'Every round builds a whole new list, so the in-between lists get made too. But each one is much smaller than the next, so the answer list is most of the work.',
        'With **D** keys and **P** answers, each answer is D letters long: about D × P work and memory.',
      ],
      note: 'Counted by running the Go code on each input.',
      scene: {
        kind: 'growth',
        headline: 'Words made, round by round',
        rows: [
          { left: '"23"', right: '3 + 9 = 12 words' },
          { left: '"234"', right: '3 + 9 + 27 = 39' },
          { left: '"7979"', right: '4+16+64+256 = 340' },
        ],
        mood: 'happy',
        footer: 'The biggest round builds the answer itself.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'combinations is the list of words so far, starting with the empty word. Each pass of the outer loop is one key: next gets every word with every letter, then replaces the list.',
      ],
      note: 'next is made with room for len(combinations) × len(letters) words, so it never has to grow.',
      scene: {
        kind: 'code',
        code: 'func letterCombinations(digits string) []string {\n\tif len(digits) == 0 {\n\t\treturn []string{}\n\t}\n\tphonePad := []string{"0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"}\n\tcombinations := []string{""}\n\tfor index := 0; index < len(digits); index++ {\n\t\tletters := phonePad[digits[index]-\'0\']\n\t\tnext := make([]string, 0, len(combinations)*len(letters))\n\t\tfor _, prefix := range combinations {\n\t\t\tfor letterIndex := 0; letterIndex < len(letters); letterIndex++ {\n\t\t\t\tnext = append(next, prefix+string(letters[letterIndex]))\n\t\t\t}\n\t\t}\n\t\tcombinations = next\n\t}\n\treturn combinations\n}',
        notes: [
          {
            match: 'if len(digits) == 0',
            note: 'no keys pressed: empty list',
            tone: 'red',
            role: 'guard',
            why: 'No keys means no words; without this the loop would return one empty word.',
          },
          {
            match: 'return []string{}',
            note: 'no words: an empty list',
            tone: 'red',
            role: 'result',
            why: '"23" has keys, so this is skipped; with none, the seed [""] would wrongly come back as one empty word.',
          },
          {
            match: 'phonePad := []string',
            note: 'the keypad: key number → letters',
            tone: 'teal',
            role: 'setup',
            why: 'Key 2 is at index 2, so phonePad[2] is "abc"; 0 and 1 are just placeholders.',
          },
          {
            match: 'combinations := []string{""}',
            note: 'start: one empty word',
            tone: 'purple',
            role: 'setup',
            why: 'One empty word is the seed that every word grows from.',
          },
          {
            match: 'for index := 0; index < len(digits)',
            note: 'one round per key',
            tone: 'blue',
            role: 'loop',
            why: 'Each round handles one key press, left to right: 2, then 3.',
          },
          {
            match: "letters := phonePad[digits[index]-'0']",
            note: 'this key’s letters',
            tone: 'blue',
            role: 'lookup',
            why: 'Turns the character "2" into the number 2, then reads that key’s letters.',
          },
          {
            match: 'next := make([]string, 0',
            note: 'new list, room for old × letters',
            tone: 'green',
            role: 'setup',
            why: 'Each old word meets each letter, so 1 × 3, then 3 × 3 = 9 is the exact size.',
          },
          {
            match: 'for _, prefix := range combinations',
            note: 'every word so far …',
            tone: 'purple',
            role: 'loop',
            why: 'The whole list lives in memory, not on a call stack: a, b, c in round 2.',
          },
          {
            match: 'for letterIndex := 0',
            note: '… meets every letter of the key',
            tone: 'orange',
            role: 'loop',
            why: 'Each word gets a copy for every letter of this key: d, e and f.',
          },
          {
            match: 'next = append(next, prefix+',
            note: 'glue the letter on the end',
            tone: 'green',
            role: 'push',
            why: 'a + d → ad. Words grow at the end, so they come out in keypad order.',
          },
          {
            match: 'combinations = next',
            note: 'the new list replaces the old one',
            tone: 'pink',
            role: 'update',
            why: 'The shorter words are done with once they have all been copied longer.',
          },
          {
            match: 'return combinations',
            note: 'after the last key: the answer',
            tone: 'green',
            role: 'result',
            why: 'ad ae af bd be bf cd ce cf: 9 words, and 3 + 9 = 12 were made in all.',
          },
        ],
        cost: {
          time: 'P answers of D letters, plus smaller lists → O(D·P)',
          space: 'the lists of words, answer included → O(D·P)',
        },
      },
    },
  ],
};

export default spec;
