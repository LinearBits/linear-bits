import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: insert ["cat", "car", "cart"], search "car" → true.
 * Instrumented variant (slot = letter − 'a'):
 *   cat:  c slot 2 NEW, a slot 0 NEW, t slot 19 NEW, end at t
 *   car:  c slot 2 reuse, a slot 0 reuse, r slot 17 NEW, end at r
 *   cart: c, a, r reuse, t slot 19 NEW (under r), end there
 *   5 nodes built (+ root = 6 nodes × 26 = 156 slots, 5 filled);
 *   the node after c-a fills slots 17 (r) and 19 (t)
 *   search car: slot 2, slot 0, slot 17 all filled, r.isEnd = true → true
 *   (extra runs, same three words) search ca: a.isEnd = false → false;
 *   search cab: b is slot 1, empty under a → false
 * Node "rt" is the t under r (drawn with the label t). `hide` keeps unbuilt nodes off the page.
 */

const trie: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'root', x: 50, y: 2 },
    { id: 'c', x: 50, y: 26 },
    { id: 'a', x: 50, y: 50 },
    { id: 't', x: 28, y: 74 },
    { id: 'r', x: 72, y: 74 },
    { id: 'rt', x: 72, y: 98 },
  ],
  edges: [
    { from: 'root', to: 'c' },
    { from: 'c', to: 'a' },
    { from: 'a', to: 't' },
    { from: 'a', to: 'r' },
    { from: 'r', to: 'rt' },
  ],
};

const ALL = ['root', 'c', 'a', 't', 'r', 'rt'];

/**
 * One trie picture: `hide` the nodes not built yet, tag word ends, colour the
 * current node and anything else asked for.
 */
function draw(
  hide: string[],
  ends: string[],
  extra: Pick<GraphFrame, 'nodes' | 'tones'> = {},
): Pick<GraphFrame, 'hide' | 'labels' | 'tags' | 'nodes' | 'tones'> {
  const shown = ALL.filter((id) => !hide.includes(id));
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of ends) if (shown.includes(id)) tones[id] = 'green';
  return {
    ...(hide.length ? { hide } : {}),
    ...(shown.includes('rt') ? { labels: { rt: 't' } } : {}),
    tags: Object.fromEntries(ends.filter((id) => shown.includes(id)).map((id) => [id, 'end'])),
    nodes: extra.nodes ?? {},
    tones: { ...tones, ...extra.tones },
  };
}

/** One node's 26 slots, a to z, nine to a row (the last box is not a slot). */
const SLOTS = [
  ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
  ['j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r'],
  ['s', 't', 'u', 'v', 'w', 'x', 'y', 'z', ''],
];

const spec: ScribbleSpec = {
  itemId: 'trie',
  solution: {
    approachId: 'fixed-alphabet-child-array',
    label: 'Fixed alphabet child array',
    file: 'variants/fixed-alphabet-child-array.go',
  },
  title: 'A Trie with 26 numbered slots',
  kicker: 'Every node gets one numbered slot per letter, so each step is a jump',
  steps: [
    {
      id: 'story',
      label: 'The word tree',
      title: 'Is “car” one of our words?',
      tone: 'teal',
      body: [
        'Zoe keeps a word list: [[teal|cat]], [[teal|car]] and [[teal|cart]]. Then a friend asks: is **car** one of them?',
        'Careful: a word only counts if it was put in **whole**. “ca” is the start of all three words, but nobody ever put in “ca”.',
      ],
      note: 'The answer is true or false.',
      scene: {
        kind: 'story',
        headline: 'Insert three words, then ask about one',
        props: [
          { icon: 'letters', label: 'Words in', sub: 'cat, car, cart', tone: 'teal', badge: '3' },
          { icon: 'tree', label: 'Letter tree', sub: 'one letter a step', tone: 'green' },
          { icon: 'magnifier', label: 'Question', sub: 'is car a word?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'insert', tone: 'faint' },
          { from: 2, to: 1, label: 'search', tone: 'faint', dashed: true },
        ],
        footer: 'This time every node has 26 numbered slots, a to z.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A letter map, or 26 slots?',
      tone: 'pink',
      body: [
        'The main way gives each node a small **map** from letter to child. It only stores the letters really used, and finds a child by looking its letter up.',
        'This way gives every node a row of [[orange|26 slots]], one for each letter a to z. The letter itself says which slot to open, so finding a child is a straight jump.',
      ],
      note: 'Same speed: O(S + L) to insert everything and search once. The catch: every node keeps all 26 slots, even empty ones, and only a–z fit.',
      scene: {
        kind: 'cards',
        headline: 'Where a node keeps its children',
        cards: [
          {
            title: 'Letter map',
            lines: ['only letters really used', 'look the letter up', 'the main way'],
            value: '5 links',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: '26 slots',
            lines: ['one slot per letter a–z', 'letter − a = slot number', 'mostly empty slots'],
            value: '156 slots',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Our three words: 5 links, or 6 nodes × 26 = 156 slots.',
      },
    },
    {
      id: 'slots',
      label: 'Numbered slots',
      title: 'Every letter has its own slot number',
      tone: 'orange',
      body: [
        'Picture one node as a shelf of 26 boxes in alphabet order. Box 0 is for a child after **a**, box 1 for **b**, all the way to box 25 for **z**.',
        'The slot number is the letter’s distance from a: [[orange|letter − a]]. c is 2 steps after a, so a child for c always sits in slot 2.',
      ],
      note: 'Each row holds nine slots; the row label is the number of its first slot. The last box is not a slot: 26 doesn’t fill three rows.',
      scene: {
        kind: 'grid',
        headline: 'One node’s 26 slots',
        rowLabels: ['0', '9', '18'],
        cells: SLOTS,
        frames: [
          {
            hint: 'A node has 26 slots in a fixed order: a is slot 0, z is slot 25.',
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 7, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'a', value: 'slot 0', tone: 'orange' },
              { label: 'z', value: 'slot 25', tone: 'orange' },
            ],
          },
          {
            hint: 'c − a = 2, so the child for c always lives in slot 2. No searching needed.',
            marks: [
              { r: 0, c: 0, tone: 'faint', style: 'ring' },
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'c − a', value: 'slot 2', tone: 'orange' }],
          },
          {
            hint: 'The node under c-a uses just two slots: 17 for r and 19 for t. 24 stay empty.',
            marks: [
              { r: 1, c: 8, tone: 'green', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'r', value: 'slot 17', tone: 'green' },
              { label: 't', value: 'slot 19', tone: 'green' },
              { label: 'empty', value: '24 of 26' },
            ],
            say: { text: 'fast to jump to, but most slots sit empty', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'insert',
      label: 'Insert the words',
      title: 'Grow the trie, one slot at a time',
      tone: 'green',
      body: [
        'To insert a word, start at the root. For each letter, work out its slot. If that slot is empty, [[orange|build a new node]] in it first; then step down into it.',
        'Out of letters? Raise the end flag on the node you stopped at.',
      ],
      note: 'Orange = where the insert is standing now. Green with an “end” tag = a node whose end flag is up.',
      scene: {
        ...trie,
        headline: 'insert cat, car, cart',
        frames: [
          {
            hint: 'An empty trie: only the root, with all 26 of its slots empty.',
            ...draw(['c', 'a', 't', 'r', 'rt'], []),
            board: [{ label: 'word', value: '—' }],
          },
          {
            hint: 'Insert cat. c is slot 2, and the root’s slot 2 is empty: build a node there.',
            ...draw(['a', 't', 'r', 'rt'], [], {
              nodes: { c: 'current' },
              tones: { c: 'orange' },
            }),
            edges: [{ from: 'root', to: 'c', tone: 'orange' }],
            board: [
              { label: 'word', value: 'cat' },
              { label: 'letter', value: 'c → slot 2, new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter a is slot 0. c’s slot 0 is empty, so build it and step down.',
            ...draw(['t', 'r', 'rt'], [], {
              nodes: { a: 'current' },
              tones: { a: 'orange' },
            }),
            edges: [{ from: 'c', to: 'a', tone: 'orange' }],
            board: [
              { label: 'word', value: 'cat' },
              { label: 'letter', value: 'a → slot 0, new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter t is slot 19: build it. No letters left, so t gets the end flag.',
            ...draw(['r', 'rt'], ['t'], { nodes: { t: 'current' } }),
            edges: [{ from: 'a', to: 't', tone: 'orange' }],
            board: [
              { label: 'word', value: 'cat' },
              { label: 'letter', value: 't → slot 19, new', tone: 'green' },
            ],
          },
          {
            hint: 'Insert car. Slot 2 and then slot 0 are already filled: just step down.',
            ...draw(['r', 'rt'], ['t'], {
              nodes: { a: 'current' },
              tones: { a: 'orange' },
            }),
            edges: [
              { from: 'root', to: 'c', tone: 'green', style: 'bold' },
              { from: 'c', to: 'a', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'word', value: 'car' },
              { label: 'letters', value: 'slots 2, 0: reuse', tone: 'green' },
            ],
          },
          {
            hint: 'Letter r is slot 17, empty under a: build it. Out of letters: flag r.',
            ...draw(['rt'], ['t', 'r'], { nodes: { r: 'current' } }),
            edges: [{ from: 'a', to: 'r', tone: 'orange' }],
            board: [
              { label: 'word', value: 'car' },
              { label: 'letter', value: 'r → slot 17, new', tone: 'green' },
            ],
          },
          {
            hint: 'Insert cart. Slots 2, 0, 17 are filled. r’s slot 19 is empty: build t, flag it.',
            ...draw([], ['t', 'r', 'rt'], { nodes: { rt: 'current' } }),
            edges: [
              { from: 'root', to: 'c', tone: 'green', style: 'bold' },
              { from: 'c', to: 'a', tone: 'green', style: 'bold' },
              { from: 'a', to: 'r', tone: 'green', style: 'bold' },
              { from: 'r', to: 'rt', tone: 'orange' },
            ],
            board: [
              { label: 'word', value: 'cart' },
              { label: 'letter', value: 't → slot 19, new', tone: 'green' },
            ],
            say: { text: '6 nodes × 26 = 156 slots, only 5 of them filled', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Search for car',
      title: 'Jump through slots 2, 0, 17',
      tone: 'blue',
      body: [
        'Search turns each letter of [[blue|car]] into a slot number and jumps into that slot. It never builds anything.',
        'When the letters run out, the answer is the [[green|end flag]] of the node you are standing on.',
      ],
      note: 'Search reads 3 slots for car, whether the trie holds 3 words or a million.',
      scene: {
        ...trie,
        headline: 'search car',
        frames: [
          {
            hint: 'Start at the root, before any letters.',
            ...draw([], ['t', 'r', 'rt'], {
              nodes: { root: 'current' },
              tones: { root: 'blue' },
            }),
            board: [{ label: 'search', value: 'car' }],
          },
          {
            hint: 'Letter c is slot 2. The root’s slot 2 is filled: step down.',
            ...draw([], ['t', 'r', 'rt'], {
              nodes: { c: 'current' },
              tones: { c: 'blue' },
            }),
            edges: [{ from: 'root', to: 'c', tone: 'blue', style: 'bold' }],
            board: [
              { label: 'search', value: 'car' },
              { label: 'letter', value: 'c → slot 2 filled', tone: 'blue' },
            ],
          },
          {
            hint: 'Letter a is slot 0. c’s slot 0 is filled: step down.',
            ...draw([], ['t', 'r', 'rt'], {
              nodes: { a: 'current' },
              tones: { a: 'blue' },
            }),
            edges: [
              { from: 'root', to: 'c', tone: 'blue', style: 'bold' },
              { from: 'c', to: 'a', tone: 'blue', style: 'bold' },
            ],
            board: [
              { label: 'search', value: 'car' },
              { label: 'letter', value: 'a → slot 0 filled', tone: 'blue' },
            ],
          },
          {
            hint: 'Letter r is slot 17: filled. No letters left, and r has the end flag: true.',
            ...draw([], ['t', 'r', 'rt'], { nodes: { r: 'current' } }),
            edges: [
              { from: 'root', to: 'c', tone: 'blue', style: 'bold' },
              { from: 'c', to: 'a', tone: 'blue', style: 'bold' },
              { from: 'a', to: 'r', tone: 'blue', style: 'bold' },
            ],
            board: [
              { label: 'search', value: 'car' },
              { label: 'r end flag', value: 'yes', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
            say: { text: 'car → true', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'traps',
      label: 'Two ways to say no',
      title: 'Two ways to answer false',
      tone: 'red',
      body: [
        'Two **extra runs** with the same three words but other questions show how search says false. **No flag**: the letters run out on a node that isn’t a word end, like “ca”.',
        '**Empty slot**: the b in “cab” is slot 1, and the node under c-a has nothing in slot 1. Search stops at once.',
      ],
      note: 'The first trap is why the end flag exists: without it, “ca” would look like a word.',
      scene: {
        ...trie,
        headline: 'Extra runs: search ca, then cab',
        frames: [
          {
            hint: 'Extra run, search ca: slots 2 and 0 are filled. Out of letters, but a has no end flag.',
            ...draw([], ['t', 'r', 'rt'], {
              nodes: { a: 'current' },
              tones: { a: 'red' },
            }),
            edges: [
              { from: 'root', to: 'c', tone: 'blue', style: 'bold' },
              { from: 'c', to: 'a', tone: 'blue', style: 'bold' },
            ],
            board: [
              { label: 'search', value: 'ca' },
              { label: 'a end flag', value: 'no', tone: 'red' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'Extra run, search cab: after c and a, b is slot 1. That slot is empty: false.',
            ...draw([], ['t', 'r', 'rt'], {
              nodes: { a: 'current' },
              tones: { a: 'red' },
            }),
            edges: [
              { from: 'root', to: 'c', tone: 'blue', style: 'bold' },
              { from: 'c', to: 'a', tone: 'blue', style: 'bold' },
            ],
            board: [
              { label: 'search', value: 'cab' },
              { label: 'letter', value: 'b → slot 1 empty', tone: 'red' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'only slots 17 and 19 are filled below a', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Is car a word? Yes',
      tone: 'pink',
      body: [
        'After inserting cat, car and cart, searching [[green|car]] returns **true**: its last letter r carries an end flag.',
        'The two extra runs show the rule: “ca” is only a start, and “cab” hits an empty slot. Both would return false.',
      ],
      note: 'trieSearch(["cat", "car", "cart"], "car") → true.',
      scene: {
        kind: 'array',
        headline: 'Our question, plus two extra runs',
        showIndex: false,
        rows: [
          { label: 'search', values: ['car', 'ca', 'cab'] },
          { label: 'found?', values: ['yes', 'no', 'no'] },
        ],
        frames: [
          {
            hint: 'Our question is car: yes, so trieSearch returns true. ca and cab were extra runs.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'ca', value: 'no end flag', tone: 'red' },
              { label: 'cab', value: 'slot 1 empty', tone: 'red' },
            ],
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
        'Each node is an array of 26 child slots plus the end flag. Insert and Search share the same step: turn the letter into a slot number, then jump into that slot.',
      ],
      note: 'Only lowercase a–z fit: any other character would point outside the 26 slots.',
      scene: {
        kind: 'code',
        code: "type trieNode struct {\n\tchildren [26]*trieNode\n\tisEnd    bool\n}\n\ntype Trie struct {\n\troot *trieNode\n}\n\nfunc NewTrie() *Trie {\n\treturn &Trie{root: &trieNode{}}\n}\n\nfunc (t *Trie) Insert(word string) {\n\tcurrent := t.root\n\tfor index := 0; index < len(word); index++ {\n\t\tchild := word[index] - 'a'\n\t\tif current.children[child] == nil {\n\t\t\tcurrent.children[child] = &trieNode{}\n\t\t}\n\t\tcurrent = current.children[child]\n\t}\n\tcurrent.isEnd = true\n}\n\nfunc (t *Trie) Search(word string) bool {\n\tcurrent := t.root\n\tfor index := 0; index < len(word); index++ {\n\t\tchild := word[index] - 'a'\n\t\tif current.children[child] == nil {\n\t\t\treturn false\n\t\t}\n\t\tcurrent = current.children[child]\n\t}\n\treturn current.isEnd\n}\n\nfunc trieSearch(insert []string, search string) bool {\n\ttrie := NewTrie()\n\tfor _, word := range insert {\n\t\ttrie.Insert(word)\n\t}\n\treturn trie.Search(search)\n}\n",
        notes: [
          {
            match: 'children [26]*trieNode',
            note: '26 slots, one per letter a–z',
            tone: 'orange',
            role: 'setup',
            why: 'A fixed row of slots replaces the main way’s map: a straight jump, but 26 slots per node.',
          },
          {
            match: 'isEnd    bool',
            note: 'the end flag',
            tone: 'green',
            role: 'setup',
            why: 'Without it, “ca” would look like a word just because cat passes through it.',
          },
          {
            match: 'return &Trie{root: &trieNode{}}',
            note: 'an empty root, all slots empty',
            tone: 'teal',
            role: 'result',
            why: 'Every word starts its walk from this root.',
          },
          {
            match: 'current := t.root',
            note: 'insert: start at the root',
            tone: 'orange',
            role: 'setup',
            why: 'Each word is walked letter by letter from the top.',
          },
          {
            match: 'for index := 0; index < len(word); index++ {',
            note: 'one letter at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Each letter moves one node deeper.',
          },
          {
            match: "child := word[index] - 'a'",
            note: 'letter → slot number: c is 2',
            tone: 'orange',
            role: 'setup',
            why: 'The letter itself is the slot number, so no lookup is needed.',
          },
          {
            match: 'if current.children[child] == nil {',
            note: 'is the slot empty?',
            tone: 'orange',
            role: 'lookup',
            why: 'car reuses c and a from cat; only r needs a new node.',
          },
          {
            match: 'current.children[child] = &trieNode{}',
            note: 'empty slot: build a node there',
            tone: 'orange',
            role: 'store',
            why: 'Each new node brings its own 26 slots, filled or not: 156 slots for 6 nodes.',
          },
          {
            match: 'current = current.children[child]',
            note: 'jump down one letter',
            tone: 'blue',
            role: 'move',
            why: 'Straight into the slot, whether it was just built or already there.',
          },
          {
            match: 'current.isEnd = true',
            note: 'out of letters: raise the flag',
            tone: 'green',
            role: 'store',
            why: 'Marks that a whole word ends here: t of cat, r of car, t of cart.',
          },
          {
            match: 'current := t.root',
            note: 'search: start at the root',
            tone: 'blue',
            role: 'setup',
            why: 'Search walks the same path insert built, but builds nothing.',
          },
          {
            match: 'for index := 0; index < len(word); index++ {',
            note: 'one letter at a time',
            tone: 'blue',
            role: 'loop',
            why: 'car takes 3 jumps, however many words the trie holds.',
          },
          {
            match: "child := word[index] - 'a'",
            note: 'letter → slot: 2, 0, 17',
            tone: 'blue',
            role: 'setup',
            why: 'Same slot rule as insert, so search lands on the same nodes.',
          },
          {
            match: 'if current.children[child] == nil {',
            note: 'is the slot empty?',
            tone: 'red',
            role: 'lookup',
            why: 'An empty slot means no word ever passed this way.',
          },
          {
            match: 'return false',
            note: 'empty slot: like b (slot 1) in cab',
            tone: 'red',
            role: 'result',
            why: 'Search stops at once; nothing under c-a sits in slot 1.',
          },
          {
            match: 'current = current.children[child]',
            note: 'jump down one letter',
            tone: 'blue',
            role: 'move',
            why: 'The slot was filled, so keep going.',
          },
          {
            match: 'return current.isEnd',
            note: 'the flag decides: car yes, ca no',
            tone: 'green',
            role: 'result',
            why: 'Reaching a node is not enough; it must be where a whole word ended.',
          },
          {
            match: 'trie := NewTrie()',
            note: 'a fresh trie',
            tone: 'teal',
            role: 'setup',
            why: 'Built from scratch for each question.',
          },
          {
            match: 'for _, word := range insert {',
            note: 'every word on the list',
            tone: 'green',
            role: 'loop',
            why: 'All words go in before the question is asked.',
          },
          {
            match: 'trie.Insert(word)',
            note: 'grow the trie word by word',
            tone: 'green',
            role: 'recurse',
            why: 'cat, car, cart share the start c-a.',
          },
          {
            match: 'return trie.Search(search)',
            note: 'is car a word? true',
            tone: 'pink',
            role: 'result',
            why: 'Its r carries the end flag.',
          },
        ],
        cost: {
          time: 'insert all S letters, then search L → O(S + L)',
          space: 'one 26-slot node per new letter → O(S) nodes',
        },
      },
    },
  ],
};

export default spec;
