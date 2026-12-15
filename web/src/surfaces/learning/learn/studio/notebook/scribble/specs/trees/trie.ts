import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: insert ["cat", "car", "cart"], search "car" → true.
 * Instrumented catalog solution:
 *   cat:  c NEW, a NEW, t NEW, end at t
 *   car:  c reuse, a reuse, r NEW, end at r
 *   cart: c reuse, a reuse, r reuse, t NEW (under r), end there
 *   search car: c → a → r, r.isEnd = true → true
 *   (extra runs, same three words) search ca: c → a, a.isEnd = false → false; search cab: c → a, no b → false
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

const spec: ScribbleSpec = {
  itemId: 'trie',
  title: 'How a Trie works',
  kicker: 'Three words share one path of letters, and a little flag marks where words end',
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
        footer: 'A start of a word (a prefix) does not count as a word.',
      },
    },
    {
      id: 'list-or-tree',
      label: 'Check every word?',
      title: 'Check every word on the list?',
      tone: 'pink',
      body: [
        'The obvious way: hold “car” next to **every** word on the list and compare letters. With 3 words that’s easy.',
        'With 100,000 words, every question reads the whole list. A letter tree only takes **one step per letter** of the question: 3 steps for car, however many words there are.',
      ],
      note: 'Words that start the same share their first letters in the tree, so nothing is stored twice.',
      scene: {
        kind: 'cards',
        headline: 'Work for one question',
        cards: [
          {
            title: 'Whole list',
            lines: ['compare with each word', '3 words: 3 compares', '100,000 words: ouch'],
            value: 'per word',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Letter tree',
            lines: ['walk one letter a step', 'car: 3 steps', 'list size: no matter'],
            value: 'per letter',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'So we build the letter tree, called a trie.',
      },
    },
    {
      id: 'idea',
      label: 'Shared paths + flags',
      title: 'Shared letters and end flags',
      tone: 'orange',
      body: [
        'In a trie every step down is one letter. cat, car and cart all start with c-a, so they [[purple|share]] that path and split after it.',
        'A walk can stop anywhere, so each node keeps an [[green|end flag]]: “a word I was given ends right here”.',
      ],
      note: 'car ends at r, and cart keeps going past it. The flag on r is what says car is a word too.',
      scene: {
        ...trie,
        headline: 'The finished trie for cat, car, cart',
        frames: [
          {
            hint: 'All three words walk root → c → a. That path is stored only once.',
            ...draw([], [], {
              nodes: { c: 'visited', a: 'visited' },
              tones: { c: 'purple', a: 'purple' },
            }),
            edges: [
              { from: 'root', to: 'c', tone: 'purple', style: 'bold' },
              { from: 'c', to: 'a', tone: 'purple', style: 'bold' },
            ],
          },
          {
            hint: 'The green nodes carry an end flag: cat ends at t, car at r, cart at the last t.',
            ...draw([], ['t', 'r', 'rt']),
            say: { text: 'no flag on c or a: “c” and “ca” are not words', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'insert',
      label: 'Insert the words',
      title: 'Grow the trie, one letter at a time',
      tone: 'green',
      body: [
        'To insert a word, start at the root and read its letters. If the child for the letter is there, step down it. If not, [[orange|make a new node]] first.',
        'Out of letters? Raise the end flag on the node you stopped at.',
      ],
      note: 'Orange = where the insert is standing now.',
      scene: {
        ...trie,
        headline: 'insert cat, car, cart',
        frames: [
          {
            hint: 'An empty trie: only the root, which stands for “no letters yet”.',
            ...draw(['c', 'a', 't', 'r', 'rt'], []),
            board: [{ label: 'word', value: '—' }],
          },
          {
            hint: 'Insert cat. The root has no c child: make one and step down to it.',
            ...draw(['a', 't', 'r', 'rt'], [], {
              nodes: { c: 'current' },
              tones: { c: 'orange' },
            }),
            edges: [{ from: 'root', to: 'c', tone: 'orange' }],
            board: [
              { label: 'word', value: 'cat' },
              { label: 'letter', value: 'c → new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter a: c has no a child, so make it and step down.',
            ...draw(['t', 'r', 'rt'], [], {
              nodes: { a: 'current' },
              tones: { a: 'orange' },
            }),
            edges: [{ from: 'c', to: 'a', tone: 'orange' }],
            board: [
              { label: 'word', value: 'cat' },
              { label: 'letter', value: 'a → new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter t: make it. No letters left, so t gets the end flag.',
            ...draw(['r', 'rt'], ['t'], { nodes: { t: 'current' } }),
            edges: [{ from: 'a', to: 't', tone: 'orange' }],
            board: [
              { label: 'word', value: 'cat' },
              { label: 'letter', value: 't → new, end', tone: 'green' },
            ],
          },
          {
            hint: 'Insert car. c and a are already there: just walk down them.',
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
              { label: 'letters', value: 'c, a → reuse', tone: 'green' },
            ],
          },
          {
            hint: 'Letter r: a has no r child, so make it. Out of letters: flag r.',
            ...draw(['rt'], ['t', 'r'], { nodes: { r: 'current' } }),
            edges: [{ from: 'a', to: 'r', tone: 'orange' }],
            board: [
              { label: 'word', value: 'car' },
              { label: 'letter', value: 'r → new, end', tone: 'green' },
            ],
          },
          {
            hint: 'Insert cart. c, a and r exist: walk down. r has no t: make it and flag it.',
            ...draw([], ['t', 'r', 'rt'], { nodes: { rt: 'current' } }),
            edges: [
              { from: 'root', to: 'c', tone: 'green', style: 'bold' },
              { from: 'c', to: 'a', tone: 'green', style: 'bold' },
              { from: 'a', to: 'r', tone: 'green', style: 'bold' },
              { from: 'r', to: 'rt', tone: 'orange' },
            ],
            board: [
              { label: 'word', value: 'cart' },
              { label: 'letter', value: 't → new, end', tone: 'green' },
            ],
            say: { text: '10 letters inserted, only 5 letter nodes', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Search for car',
      title: 'Walk down c, a, r',
      tone: 'blue',
      body: [
        'Search walks the same way, but never builds anything. For each letter of [[blue|car]], step down to that child.',
        'When the letters run out, the answer is the [[green|end flag]] of the node you are standing on.',
      ],
      note: 'Search reads 3 nodes for car, whether the trie holds 3 words or a million.',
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
            hint: 'Letter c: the root has a c child. Step down.',
            ...draw([], ['t', 'r', 'rt'], {
              nodes: { c: 'current' },
              tones: { c: 'blue' },
            }),
            edges: [{ from: 'root', to: 'c', tone: 'blue', style: 'bold' }],
            board: [
              { label: 'search', value: 'car' },
              { label: 'letter', value: 'c found', tone: 'blue' },
            ],
          },
          {
            hint: 'Letter a: c has an a child. Step down.',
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
              { label: 'letter', value: 'a found', tone: 'blue' },
            ],
          },
          {
            hint: 'Letter r: found. No letters left, and r has the end flag, so: true.',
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
        '**No child**: a letter has nowhere to go, like the b in “cab”. Search stops at once.',
      ],
      note: 'The first trap is why the end flag exists: without it, “ca” would look like a word.',
      scene: {
        ...trie,
        headline: 'Extra runs: search ca, then cab',
        frames: [
          {
            hint: 'Extra run, search ca: c and a are found. Out of letters, but a has no end flag: false.',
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
            hint: 'Extra run, search cab: c and a are found, but a has no b child (only t and r): false.',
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
              { label: 'letter', value: 'b missing', tone: 'red' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'no b below a: stop right here', tone: 'red' },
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
        'The two extra runs show the rule: “ca” is only a start, and “cab” runs off the trie. Both would return false.',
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
              { label: 'cab', value: 'no b child', tone: 'red' },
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
        'Each node is a map from letter to child plus the end flag. Insert makes missing children and raises the flag; Search only follows children and reads the flag.',
      ],
      note: 'Go’s range over a string gives one rune (letter) at a time.',
      scene: {
        kind: 'code',
        code: 'type node struct {\n\tchildren map[rune]*node\n\tisEnd    bool\n}\n\nfunc newNode() *node {\n\treturn &node{children: make(map[rune]*node)}\n}\n\ntype Trie struct{ root *node }\n\nfunc NewTrie() *Trie { return &Trie{root: newNode()} }\n\nfunc (t *Trie) Insert(word string) {\n\tcur := t.root\n\tfor _, ch := range word {\n\t\tnext, ok := cur.children[ch]\n\t\tif !ok {\n\t\t\tnext = newNode()\n\t\t\tcur.children[ch] = next\n\t\t}\n\t\tcur = next\n\t}\n\tcur.isEnd = true\n}\n\nfunc (t *Trie) Search(word string) bool {\n\tcur := t.root\n\tfor _, ch := range word {\n\t\tnext, ok := cur.children[ch]\n\t\tif !ok {\n\t\t\treturn false\n\t\t}\n\t\tcur = next\n\t}\n\treturn cur.isEnd\n}\n\nfunc trieSearch(insert []string, search string) bool {\n\tt := NewTrie()\n\tfor _, word := range insert {\n\t\tt.Insert(word)\n\t}\n\treturn t.Search(search)\n}\n',
        notes: [
          {
            match: 'children map[rune]*node',
            note: 'one child per next letter',
            tone: 'orange',
            role: 'setup',
            why: 'Each step down is one letter, so a node maps letters to the nodes below.',
          },
          {
            match: 'isEnd    bool',
            note: 'the end flag',
            tone: 'green',
            role: 'setup',
            why: '"ca" is a path but not a word, so each node must say whether a word ends there.',
          },
          {
            match: 'return &node{children: make(map[rune]*node)}',
            note: 'a fresh node, no children yet',
            tone: 'orange',
            role: 'result',
            why: 'The map must be made before letters can be added under it.',
          },
          {
            match: 'func NewTrie() *Trie { return &Trie{root: newNode()} }',
            note: 'an empty trie: just the root',
            tone: 'teal',
            role: 'setup',
            why: 'The root stands for "no letters yet"; every word starts there.',
          },
          {
            match: 'cur := t.root',
            note: 'start at the root',
            tone: 'blue',
            role: 'setup',
            why: 'Every word is read from its first letter down.',
          },
          {
            match: 'for _, ch := range word {',
            note: 'one letter at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Each letter is one step down the tree: c, a, t.',
          },
          {
            match: 'next, ok := cur.children[ch]',
            note: 'is there a child for this letter?',
            tone: 'orange',
            role: 'lookup',
            why: 'Shared starts reuse nodes: car finds c and a already there.',
          },
          {
            match: 'if !ok {',
            note: 'no child for this letter?',
            tone: 'orange',
            role: 'branch',
            why: 'Only missing letters need a new node.',
          },
          {
            match: 'next = newNode()',
            note: 'no child for this letter: make it',
            tone: 'orange',
            role: 'setup',
            why: 'cart makes only one new node: the t under r.',
          },
          {
            match: 'cur.children[ch] = next',
            note: 'hang it under the letter',
            tone: 'orange',
            role: 'store',
            why: 'Later words starting the same way will find it.',
          },
          {
            match: 'cur = next',
            note: 'step down one letter',
            tone: 'blue',
            role: 'move',
            why: 'Go on to the next letter from here.',
          },
          {
            match: 'cur.isEnd = true',
            note: 'out of letters: raise the flag',
            tone: 'green',
            role: 'update',
            why: 'The word ends here, so r gets a flag when car is inserted.',
          },
          {
            match: 'cur := t.root',
            note: 'search starts at the root',
            tone: 'blue',
            role: 'setup',
            why: 'Search walks the same path insert built.',
          },
          {
            match: 'for _, ch := range word {',
            note: 'follow each letter',
            tone: 'blue',
            role: 'loop',
            why: 'Only three steps for car, however many words are stored.',
          },
          {
            match: 'next, ok := cur.children[ch]',
            note: 'is the letter there?',
            tone: 'blue',
            role: 'lookup',
            why: 'Search never builds; it only looks.',
          },
          {
            match: 'if !ok {',
            note: 'no child for this letter?',
            tone: 'red',
            role: 'guard',
            why: 'A missing letter means no stored word has this start.',
          },
          {
            match: 'return false',
            note: 'no child: like the b in cab',
            tone: 'red',
            role: 'result',
            why: "Stop at once: the word can't be in the trie.",
          },
          {
            match: 'cur = next',
            note: 'step down',
            tone: 'blue',
            role: 'move',
            why: 'c, then a, then r.',
          },
          {
            match: 'return cur.isEnd',
            note: 'the flag decides: car yes, ca no',
            tone: 'green',
            role: 'result',
            why: "Reaching the node isn't enough; a word must have ended there.",
          },
          {
            match: 't := NewTrie()',
            note: 'an empty trie',
            tone: 'teal',
            role: 'setup',
            why: 'The trie is built fresh from the given words.',
          },
          {
            match: 'for _, word := range insert {',
            note: 'each word to insert',
            tone: 'green',
            role: 'loop',
            why: 'cat, car, cart go in one by one.',
          },
          {
            match: 't.Insert(word)',
            note: 'grow the trie word by word',
            tone: 'green',
            role: 'recurse',
            why: "Each insert adds only the letters that aren't there yet.",
          },
          {
            match: 'return t.Search(search)',
            note: 'is car a word? true',
            tone: 'pink',
            role: 'result',
            why: 'The question is answered by walking the finished trie.',
          },
        ],
        cost: {
          time: 'insert all: total letters · search: O(length of query)',
          space: 'one node per new letter → O(total letters)',
        },
      },
    },
  ],
};

export default spec;
