import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: digits "23" (2 → abc, 3 → def) → ad, ae, af, bd, be, bf, cd, ce, cf (9).
 * Trace from the catalog solution (13 calls):
 *   idx 0 path "" → a → ad save, ae save, af save
 *                 → b → bd, be, bf   → c → cd, ce, cf   (letters in keypad order)
 */

const firsts = ['a', 'b', 'c'];
const leaves = ['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf'];

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'a', x: 12, y: 0 },
    { id: 'b', x: 50, y: 0 },
    { id: 'c', x: 88, y: 0 },
    ...leaves.map((id, i) => ({ id, x: [0, 12, 25, 37, 50, 63, 75, 88, 100][i]!, y: 100 })),
  ],
  edges: leaves.map((id) => ({ from: id[0]!, to: id, weight: `+${id[1]}` })),
};

type Frame = GraphFrame;
const saved = (k: number): NonNullable<Frame['board']> => [
  { label: 'saved', value: `${k} of 9`, tone: k === 9 ? 'green' : 'pink' },
];

/** Frame for "path = first letter only" after k leaves have been saved. */
function onFirst(letter: string, k: number, hint: string): Frame {
  const nodes: NonNullable<Frame['nodes']> = {};
  firsts.forEach(
    (f) => (nodes[f] = f === letter ? 'current' : f < letter ? 'visited' : 'frontier'),
  );
  leaves.slice(0, k).forEach((l) => (nodes[l] = 'done'));
  return {
    hint,
    nodes,
    hide: leaves.slice(k),
    strip: { label: 'path', items: [letter] },
    board: [{ label: 'key', value: '3 → d e f' }, ...saved(k)],
  };
}

/** Frame for "leaf k (0-based) just saved". */
function onLeaf(k: number, hint: string): Frame {
  const leaf = leaves[k]!;
  const letter = leaf[0]!;
  const nodes: NonNullable<Frame['nodes']> = {};
  firsts.forEach(
    (f) => (nodes[f] = f === letter ? 'visited' : f < letter ? 'visited' : 'frontier'),
  );
  leaves.slice(0, k).forEach((l) => (nodes[l] = 'done'));
  nodes[leaf] = 'current';
  return {
    hint,
    nodes,
    hide: leaves.slice(k + 1),
    edges: [{ from: letter, to: leaf, tone: 'orange', style: 'bold' }],
    strip: { label: 'path', items: [letter, leaf[1]!] },
    board: [{ label: 'save', value: leaf, tone: 'green' }, ...saved(k + 1)],
  };
}

const spec: ScribbleSpec = {
  itemId: 'imp-36-letter-combinations-of-a-phone-number',
  title: 'How Phone Letters works',
  kicker: 'An old phone keypad, two key presses, and every word they could spell',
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
        footer: 'Order does not matter, but none may be missing.',
      },
    },
    {
      id: 'keys',
      label: 'Pick one per key',
      title: 'One letter from each key',
      tone: 'blue',
      body: [
        'Each string picks **one** letter from key 2’s row and then **one** from key 3’s row.',
        'Pick a, then d: that spells **ad**. Pick c, then e: **ce**.',
      ],
      note: 'The code looks up each key’s letters in a small table: phonePad[2] = "abc".',
      scene: {
        kind: 'array',
        headline: 'The two keys’ letters',
        rows: [
          { label: 'key 2', values: ['a', 'b', 'c'] },
          { label: 'key 3', values: ['d', 'e', 'f'] },
        ],
        frames: [
          {
            hint: 'Key 2 gives a, b or c. Key 3 gives d, e or f.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'bracket' },
            ],
          },
          {
            hint: 'Pick a from key 2, then d from key 3: ad.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green', label: 'ad' }],
          },
          {
            hint: 'Pick c, then e: ce. Every pairing is one answer.',
            marks: [
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 1], tone: 'green', label: 'ce' }],
          },
        ],
      },
    },
    {
      id: 'growth',
      label: 'How many?',
      title: 'Every key multiplies the list',
      tone: 'pink',
      body: [
        '3 letters for the first key, and each can pair with 3 letters of the second key: **3 × 3 = 9** strings.',
        'Each extra key multiplies again. Keys 7 and 9 have **4** letters, so they grow it even faster.',
      ],
      note: 'We have to write every string, so the work grows just as fast as the list.',
      scene: {
        kind: 'growth',
        headline: 'Multiply the letter counts',
        rows: [
          { left: '"2"', right: '3 strings' },
          { left: '"23"', right: '3 × 3 = 9' },
          { left: '"234"', right: '3 × 3 × 3 = 27' },
          { left: '"7979"', right: '4 × 4 × 4 × 4 = 256' },
        ],
        mood: 'worried',
        footer: 'Our "23" gives 9.',
      },
    },
    {
      id: 'tree',
      label: 'The choice tree',
      title: 'A tree of choices, one level per key',
      tone: 'orange',
      body: [
        'Level 1 is the choice for key 2: [[blue|a, b or c]]. Under each, level 2 is the choice for key 3: [[orange|d, e or f]].',
        'Every leaf at the bottom is one finished string. Count the leaves: 9.',
      ],
      note: 'Before the first key the string is empty, so the tree starts with the three letters of key 2.',
      scene: {
        ...tree,
        headline: 'Key 2 on top, key 3 below',
        frames: [
          {
            hint: 'Key 2 first: the string can start with a, b or c.',
            nodes: { a: 'frontier', b: 'frontier', c: 'frontier' },
            hide: leaves,
          },
          {
            hint: 'Key 3 next: each start grows d, e and f. 9 leaves, 9 strings.',
            nodes: Object.fromEntries([
              ...firsts.map((f) => [f, 'visited'] as const),
              ...leaves.map((l) => [l, 'done'] as const),
            ]),
            board: [{ label: 'leaves', value: '3 × 3 = 9', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the tree',
      title: 'Go deep, save, come back',
      tone: 'green',
      body: [
        'Start with an empty string at the first key. Take its first letter, go to the next key and try **each** of its letters in order.',
        'When every key has a letter, **save** the string, step back and try the next letter.',
      ],
      note: 'The path strip is the string so far: one letter per key pressed.',
      scene: {
        ...tree,
        headline: 'The path is the string so far',
        frames: [
          {
            hint: 'Start: empty string, at key 2. Its letters: a, b, c.',
            nodes: { a: 'frontier', b: 'frontier', c: 'frontier' },
            hide: leaves,
            strip: { label: 'path', items: [] },
            board: [{ label: 'key', value: '2 → a b c' }, ...saved(0)],
          },
          onFirst('a', 0, 'Take a. Now key 3: try d, e, f in order.'),
          onLeaf(0, 'a + d = ad. Both keys used: save ad.'),
          onLeaf(1, 'Step back, try e: save ae.'),
          onLeaf(2, 'Step back, try f: save af. Key 3 has no more letters.'),
          onFirst('b', 3, 'Back to key 2: take b instead.'),
          onLeaf(3, 'b + d: save bd.'),
          onLeaf(4, 'b + e: save be.'),
          onLeaf(5, 'b + f: save bf.'),
          onFirst('c', 6, 'Back to key 2: its last letter, c.'),
          onLeaf(6, 'c + d: save cd.'),
          onLeaf(7, 'c + e: save ce.'),
          onLeaf(8, 'c + f: save cf. That was the last leaf.'),
          {
            hint: 'Every letter of key 2 has met every letter of key 3. 9 strings, 13 calls.',
            nodes: Object.fromEntries([
              ...firsts.map((f) => [f, 'visited'] as const),
              ...leaves.map((l) => [l, 'done'] as const),
            ]),
            strip: { label: 'path', items: [] },
            board: [...saved(9), { label: 'calls', value: '13' }],
            say: { text: '3 × 3 = 9 strings', tone: 'green' },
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
        'In the order they were saved: [[pink|ad, ae, af, bd, be, bf, cd, ce, cf]].',
        'They come in three groups, one per letter of key 2.',
      ],
      note: 'Answer for "23": those 9 strings, in any order.',
      scene: {
        kind: 'array',
        headline: '"23" spells 9 strings',
        rows: [{ label: 'answer', values: leaves }],
        frames: [
          {
            hint: 'Nine two-letter strings, none missing, none twice.',
            marks: [{ from: 0, to: 8, tone: 'green', style: 'done' }],
            board: [{ label: 'count', value: '9', tone: 'pink' }],
          },
          {
            hint: 'Groups of three: a…, b…, c… Each group runs d, e, f.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btLetters is one level of the tree: idx says which key we are on, and path is the string so far. It loops over that key’s letters and goes one level deeper for each.',
      ],
      note: 'path+string(letters[i]) builds a new string, so stepping back needs no undo.',
      scene: {
        kind: 'code',
        code: 'var phonePad = []string{"0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"}\n\nfunc letterCombinations(digits string) []string {\n\tif len(digits) == 0 {\n\t\treturn []string{}\n\t}\n\tres := make([]string, 0)\n\tbtLetters(digits, 0, "", &res)\n\treturn res\n}\n\nfunc btLetters(digits string, idx int, path string, res *[]string) {\n\tif idx == len(digits) {\n\t\t*res = append(*res, path)\n\t\treturn\n\t}\n\tletters := phonePad[digits[idx]-\'0\']\n\tfor i := 0; i < len(letters); i++ {\n\t\tbtLetters(digits, idx+1, path+string(letters[i]), res)\n\t}\n}\n',
        notes: [
          {
            match: 'var phonePad',
            note: 'the keypad: key number → letters',
            tone: 'teal',
            role: 'setup',
            why: 'The slice index is the key number, so key 2 finds "abc" in one step. Keys 0 and 1 hold no letters.',
          },
          {
            match: 'if len(digits) == 0 {',
            note: 'no keys pressed: empty list',
            tone: 'red',
            role: 'guard',
            why: 'Without this, the walk would save one empty string "", but no keys pressed means no strings at all.',
          },
          {
            match: 'return []string{}',
            note: 'hand back nothing',
            tone: 'red',
            role: 'result',
            why: 'An empty list, not a list holding "", is the right answer for no key presses.',
          },
          {
            match: 'res := make([]string, 0)',
            note: 'an empty list of strings',
            tone: 'pink',
            role: 'setup',
            why: 'Each finished string from the leaves of the tree gets added here.',
          },
          {
            match: 'btLetters(digits, 0, "", &res)',
            note: 'idx 0 (the first key), empty string',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the tree: no letter chosen yet, starting with key 2.',
          },
          {
            match: 'return res',
            note: 'ad, ae, af … cf',
            tone: 'pink',
            role: 'result',
            why: 'Letters are tried in keypad order, so the nine strings come out in three groups: a…, b…, c….',
          },
          {
            match: 'if idx == len(digits) {',
            note: 'every key has a letter?',
            tone: 'green',
            role: 'guard',
            why: 'Once idx passes the last key, the string has one letter per key: a leaf of the tree.',
          },
          {
            match: '*res = append(*res, path)',
            note: 'save the string',
            tone: 'green',
            role: 'push',
            why: 'path is an unchangeable Go string, so it is saved safely without a copy.',
          },
          {
            match: 'return',
            note: 'step back to the last key',
            tone: 'green',
            role: 'guard',
            why: 'No keys remain below a leaf, so the parent tries its next letter.',
          },
          {
            match: "letters := phonePad[digits[idx]-'0']",
            note: 'this key’s letters',
            tone: 'blue',
            role: 'lookup',
            why: "digits[idx] is a character like '3'; subtracting '0' turns it into the number 3 to index the keypad.",
          },
          {
            match: 'for i := 0; i < len(letters); i++ {',
            note: 'try each letter in order',
            tone: 'orange',
            role: 'loop',
            why: 'Every letter on this key starts its own branch: d, e and f under each of a, b, c.',
          },
          {
            match: 'btLetters(digits, idx+1, path+string(letters[i]), res)',
            note: 'add it, go to the next key',
            tone: 'orange',
            role: 'recurse',
            why: 'path+letter makes a new string, so the next letter in the loop starts from the same path again.',
          },
        ],
        cost: {
          time: 'up to 4ⁿ strings for n keys, each n long → O(n · 4ⁿ)',
          space: 'O(n) call depth, plus the saved strings',
        },
      },
    },
  ],
};

export default spec;
