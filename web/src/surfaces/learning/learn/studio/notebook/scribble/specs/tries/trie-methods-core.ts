import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (the classic trie walk plus one extra miss): insert(apple), search(apple),
 * search(app), startsWith(app), insert(app), search(app), startsWith(apt)
 * → answers [true, false, true, true, false].
 * Instrumented catalog solution:
 *   insert apple: a NEW, p NEW, p NEW, l NEW, e NEW, flag at "apple"
 *   search apple: a → ap → app → appl → apple, isEnd true → true
 *   search app: a → ap → app, isEnd false → false
 *   startsWith app: a → ap → app → true
 *   insert app: a, p, p reuse, flag at "app"
 *   search app: a → ap → app, isEnd true → true
 *   startsWith apt: a → ap, no t child under "ap" → false
 * Node ids n1..n5 are the letters a, p, p, l, e (drawn with `labels`).
 */

const chain: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'root', x: 8, y: 6 },
    { id: 'n1', x: 25, y: 24 },
    { id: 'n2', x: 42, y: 42 },
    { id: 'n3', x: 59, y: 60 },
    { id: 'n4', x: 76, y: 78 },
    { id: 'n5', x: 93, y: 96 },
  ],
  edges: [
    { from: 'root', to: 'n1' },
    { from: 'n1', to: 'n2' },
    { from: 'n2', to: 'n3' },
    { from: 'n3', to: 'n4' },
    { from: 'n4', to: 'n5' },
  ],
};

const LETTERS: Record<string, string> = { n1: 'a', n2: 'p', n3: 'p', n4: 'l', n5: 'e' };
const ORDER = ['n1', 'n2', 'n3', 'n4', 'n5'];

/**
 * The trie with only the first `built` letter nodes on the page, end flags
 * tagged and shaded green, plus any extra node states / tones.
 */
function draw(
  built: number,
  ends: string[],
  extra: Pick<GraphFrame, 'nodes' | 'tones'> = {},
): Pick<GraphFrame, 'hide' | 'labels' | 'tags' | 'nodes' | 'tones'> {
  const shown = ORDER.slice(0, built);
  const hide = ORDER.slice(built);
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of ends) if (shown.includes(id)) tones[id] = 'green';
  return {
    ...(hide.length ? { hide } : {}),
    labels: Object.fromEntries(shown.map((id) => [id, LETTERS[id] ?? ''])),
    tags: Object.fromEntries(ends.filter((id) => shown.includes(id)).map((id) => [id, 'end'])),
    nodes: extra.nodes ?? {},
    tones: { ...tones, ...extra.tones },
  };
}

/** Bold edges from the root down to the n-th letter node. */
const walk = (n: number, tone: 'blue' | 'green' | 'orange' | 'red' | 'purple') =>
  ['root', ...ORDER].slice(0, n + 1).flatMap((id, i, path) => {
    const next = path[i + 1];
    return next ? [{ from: id, to: next, tone, style: 'bold' as const }] : [];
  });

const spec: ScribbleSpec = {
  itemId: 'trie-methods-core',
  title: 'How the trie methods work',
  kicker: 'A word tree with three buttons: put a word in, ask for a word, ask for a start',
  steps: [
    {
      id: 'story',
      label: 'The word machine',
      title: 'A machine that remembers words',
      tone: 'teal',
      body: [
        'Mia builds a little word machine. She feeds it [[teal|apple]], then asks it questions: is “app” a word you know? Does any word you know **start** with “app”?',
        'Those are two different questions. “app” is the start of apple, but nobody fed in the word app itself, at least not yet.',
      ],
      note: 'Every question is answered true or false, and the machine collects the answers in order.',
      scene: {
        kind: 'story',
        headline: 'Feed it words, then ask it questions',
        props: [
          { icon: 'person', label: 'Mia', sub: 'feeds and asks', tone: 'pink' },
          { icon: 'tree', label: 'Word tree', sub: 'one letter a step', tone: 'green' },
          { icon: 'magnifier', label: 'Answers', sub: 'true or false', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'insert', tone: 'faint' },
          { from: 1, to: 2, label: 'answer', tone: 'faint', dashed: true },
        ],
        footer: 'A whole word, or just a start? The machine must know.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The machine has three buttons',
      tone: 'blue',
      body: [
        '[[green|insert(word)]] stores a word. [[blue|search(word)]] asks: was this **exact** word stored? [[purple|startsWith(p)]] asks: does **some** stored word begin with p?',
        'Our script: insert(apple), search(apple), search(app), startsWith(app), insert(app), search(app), startsWith(apt).',
      ],
      note: 'insert says nothing back. The other two each add one true or false to the answers.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'insert(word)',
            lines: ['store the word', 'answers nothing'],
            tone: 'green',
            icon: 'box',
          },
          {
            title: 'search(word)',
            lines: ['this exact word', 'stored before?', 'true / false'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'startsWith(p)',
            lines: ['any stored word', 'that begins so?', 'true / false'],
            tone: 'purple',
            icon: 'key',
          },
        ],
        footer: 'Seven presses, five answers.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Check every stored word?',
      tone: 'red',
      body: [
        'The obvious machine keeps a plain list. Each question holds the asked word next to **every** stored word and compares letters.',
        'Fine for one word. With a whole dictionary, every single question reads the whole list.',
      ],
      note: 'A letter tree answers in one step per letter of the question, however many words it holds.',
      scene: {
        kind: 'growth',
        headline: 'Compares for one question with a list',
        rows: [
          { left: '2 words', right: '2 compares' },
          { left: '10,000 words', right: '10,000 compares' },
          { left: '1 million', right: '1 million compares' },
        ],
        mood: 'worried',
        footer: 'So the machine keeps a letter tree, called a trie.',
      },
    },
    {
      id: 'idea',
      label: 'Letters + end flags',
      title: 'One letter per step, plus an end flag',
      tone: 'orange',
      body: [
        'In a trie every step down is one letter: root → a → p → p → l → e spells apple. Each node has 26 slots, one per letter, mostly empty.',
        'A walk can stop anywhere, so each node also keeps an [[green|end flag]]: “a stored word ends right here”.',
      ],
      note: 'search needs the flag at the end of the walk. startsWith only needs the walk to succeed.',
      scene: {
        ...chain,
        headline: 'The finished trie after insert apple, app',
        frames: [
          {
            hint: 'Each step down is one letter. Reading the path from the root spells apple.',
            ...draw(5, []),
            edges: walk(5, 'orange'),
          },
          {
            hint: 'Green nodes carry an end flag: app ends at the second p, apple at the e.',
            ...draw(5, ['n3', 'n5']),
            say: { text: 'no flag on a, ap or appl: they are not stored words', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'insert',
      label: 'insert(apple)',
      title: 'Grow the trie for apple',
      tone: 'green',
      body: [
        'Start at the root and read the word one letter at a time. If the slot for the letter is empty, [[orange|make a new node]] there. Then step down to it.',
        'Out of letters? Raise the [[green|end flag]] on the node you are standing on.',
      ],
      note: 'Orange = where insert is standing now.',
      scene: {
        ...chain,
        headline: 'insert(apple) on an empty trie',
        frames: [
          {
            hint: 'An empty trie: only the root, which stands for “no letters yet”.',
            ...draw(0, [], { nodes: { root: 'current' } }),
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'gives', value: 'nothing' },
            ],
          },
          {
            hint: 'Letter a: the root’s a slot is empty. Make a node and step down.',
            ...draw(1, [], { nodes: { n1: 'current' }, tones: { n1: 'orange' } }),
            edges: [{ from: 'root', to: 'n1', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'a → new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter p: a has no p child yet. Make it and step down.',
            ...draw(2, [], { nodes: { n2: 'current' }, tones: { n2: 'orange' } }),
            edges: [{ from: 'n1', to: 'n2', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'p → new', tone: 'orange' },
            ],
          },
          {
            hint: 'The second p: this p has no p child either. Make one more node.',
            ...draw(3, [], { nodes: { n3: 'current' }, tones: { n3: 'orange' } }),
            edges: [{ from: 'n2', to: 'n3', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'p → new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter l: new node, step down.',
            ...draw(4, [], { nodes: { n4: 'current' }, tones: { n4: 'orange' } }),
            edges: [{ from: 'n3', to: 'n4', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'l → new', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter e: new node. No letters left, so e gets the end flag.',
            ...draw(5, ['n5'], { nodes: { n5: 'current' } }),
            edges: [{ from: 'n4', to: 'n5', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'e → new, end', tone: 'green' },
            ],
            say: { text: '5 letters, 5 new nodes, 1 end flag', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Three questions',
      title: 'search vs startsWith',
      tone: 'blue',
      body: [
        'Both question buttons walk down the letters exactly like insert, but they never build anything. A missing child means “false” at once.',
        'At the end, [[blue|search]] checks the end flag. [[purple|startsWith]] does not care: reaching the last letter is enough.',
      ],
      note: 'search(app) and startsWith(app) walk the very same three steps, and still give different answers.',
      scene: {
        ...chain,
        headline: 'Trie holds only apple',
        frames: [
          {
            hint: 'search(apple): all five letters found, and e has the end flag: true.',
            ...draw(5, ['n5'], { nodes: { n5: 'current' } }),
            edges: walk(5, 'blue'),
            board: [
              { label: 'call', value: 'search(apple)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'e end flag', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'search(app): a, p, p found. But that second p has no end flag yet: false.',
            ...draw(5, ['n5'], { nodes: { n3: 'current' }, tones: { n3: 'red' } }),
            edges: walk(3, 'blue'),
            board: [
              { label: 'call', value: 'search(app)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'p end flag', value: 'no', tone: 'red' },
            ],
            say: { text: 'app is only the start of apple', tone: 'red' },
          },
          {
            hint: 'startsWith(app): the same walk to the second p. It got there, so: true.',
            ...draw(5, ['n5'], { nodes: { n3: 'current' }, tones: { n3: 'purple' } }),
            edges: walk(3, 'purple'),
            board: [
              { label: 'call', value: 'startsWith(app)', tone: 'purple' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
            say: { text: 'startsWith never looks at the flag', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'more',
      label: 'insert(app) and more',
      title: 'Store app, then ask again',
      tone: 'purple',
      body: [
        'insert(app) walks a, p, p: every node is [[green|already there]], so nothing new is built. Out of letters: raise the flag on the second p.',
        'Now search(app) says true. Last, startsWith(apt) finds a and p, but that p has no t child: [[red|false]].',
      ],
      note: 'Inserting a word that is the start of another one only flips a flag.',
      scene: {
        ...chain,
        headline: 'insert(app), search(app), startsWith(apt)',
        frames: [
          {
            hint: 'insert(app): a, p, p are reused. No letters left: the second p gets a flag.',
            ...draw(5, ['n3', 'n5'], { nodes: { n3: 'current' } }),
            edges: walk(3, 'green'),
            board: [
              { label: 'call', value: 'insert(app)', tone: 'green' },
              { label: 'gives', value: 'nothing' },
              { label: 'new nodes', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'search(app): the same three steps, and now the flag is up: true.',
            ...draw(5, ['n3', 'n5'], { nodes: { n3: 'current' } }),
            edges: walk(3, 'blue'),
            board: [
              { label: 'call', value: 'search(app)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'p end flag', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'startsWith(apt): a, then p. That p’s t slot is empty: stop, false.',
            ...draw(5, ['n3', 'n5'], { nodes: { n2: 'current' }, tones: { n2: 'red' } }),
            edges: walk(2, 'purple'),
            board: [
              { label: 'call', value: 'startsWith(apt)', tone: 'purple' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'letter t', value: 'no child', tone: 'red' },
            ],
            say: { text: 'no t below the first p: stop right here', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Five answers, in order',
      tone: 'pink',
      body: [
        'The question buttons said: search(apple) **true**, search(app) **false**, startsWith(app) **true**, then search(app) **true** and startsWith(apt) **false**.',
        'The only thing that changed between the two search(app) calls was one [[green|end flag]].',
      ],
      note: 'Answers: [true, false, true, true, false].',
      scene: {
        ...chain,
        headline: 'The final trie and its answers',
        frames: [
          {
            hint: 'Two end flags, five letter nodes, five answers collected in order.',
            ...draw(5, ['n3', 'n5']),
            board: [
              { label: 'first three', value: 'true, false, true', tone: 'blue' },
              { label: 'last two', value: 'true, false', tone: 'purple' },
            ],
            say: { text: '[true, false, true, true, false]', tone: 'pink' },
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
        'Each node is 26 child slots plus the end flag. All three methods share the same loop: turn the letter into a slot number, then step down.',
        'insert fills empty slots; search and startsWith give up on an empty slot. Only the last line of each is different.',
      ],
      note: "word[i] - 'a' turns a letter into its slot number: a is 0, p is 15, z is 25.",
      scene: {
        kind: 'code',
        code: "type TrieNode struct {\n\tchildren [26]*TrieNode\n\tisEnd    bool\n}\n\ntype Trie struct {\n\troot *TrieNode\n}\n\nfunc newTrie() *Trie {\n\treturn &Trie{root: &TrieNode{}}\n}\n\nfunc (t *Trie) insert(word string) {\n\tnode := t.root\n\tfor i := 0; i < len(word); i++ {\n\t\tidx := word[i] - 'a'\n\t\tif node.children[idx] == nil {\n\t\t\tnode.children[idx] = &TrieNode{}\n\t\t}\n\t\tnode = node.children[idx]\n\t}\n\tnode.isEnd = true\n}\n\nfunc (t *Trie) search(word string) bool {\n\tnode := t.root\n\tfor i := 0; i < len(word); i++ {\n\t\tidx := word[i] - 'a'\n\t\tif node.children[idx] == nil {\n\t\t\treturn false\n\t\t}\n\t\tnode = node.children[idx]\n\t}\n\treturn node != nil && node.isEnd\n}\n\nfunc (t *Trie) startsWith(prefix string) bool {\n\tnode := t.root\n\tfor i := 0; i < len(prefix); i++ {\n\t\tidx := prefix[i] - 'a'\n\t\tif node.children[idx] == nil {\n\t\t\treturn false\n\t\t}\n\t\tnode = node.children[idx]\n\t}\n\treturn node != nil\n}\n",
        notes: [
          {
            match: 'children [26]*TrieNode',
            note: 'one slot per letter a–z',
            tone: 'orange',
            role: 'setup',
            why: 'A fixed slot per letter means finding the next letter is one direct look.',
          },
          {
            match: 'isEnd    bool',
            note: 'the end flag',
            tone: 'green',
            role: 'setup',
            why: 'app is inside apple, so we need a flag to say a stored word ends here.',
          },
          {
            match: 'return &Trie{root: &TrieNode{}}',
            note: 'an empty trie: just the root',
            tone: 'orange',
            role: 'result',
            why: 'The root stands for no letters yet.',
          },
          {
            match: 'node := t.root',
            note: 'start at the root',
            tone: 'orange',
            role: 'setup',
            why: 'Every word is grown from the top down.',
          },
          {
            match: 'for i := 0; i < len(word); i++ {',
            note: 'one letter at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Each letter is one step down.',
          },
          {
            match: "idx := word[i] - 'a'",
            note: 'letter → slot number',
            tone: 'purple',
            role: 'setup',
            why: 'a is slot 0, p is slot 15: letters become array positions.',
          },
          {
            match: 'if node.children[idx] == nil {',
            note: 'is that slot empty?',
            tone: 'orange',
            role: 'lookup',
            why: 'insert(app) finds a, p, p already there and reuses them.',
          },
          {
            match: 'node.children[idx] = &TrieNode{}',
            note: 'empty slot: make a new node',
            tone: 'orange',
            role: 'store',
            why: 'apple builds five new nodes, one per letter.',
          },
          {
            match: 'node = node.children[idx]',
            note: 'step down one letter',
            tone: 'orange',
            role: 'move',
            why: 'The node for this letter, new or reused, is where the next letter hangs, so insert stands on it next.',
          },
          {
            match: 'node.isEnd = true',
            note: 'out of letters: raise the flag',
            tone: 'green',
            role: 'store',
            why: 'Marks that a whole word ends here: e for apple, the second p for app.',
          },
          {
            match: 'node := t.root',
            note: 'start at the root',
            tone: 'blue',
            role: 'setup',
            why: 'search follows the same path insert built.',
          },
          {
            match: 'for i := 0; i < len(word); i++ {',
            note: 'follow each letter',
            tone: 'blue',
            role: 'loop',
            why: 'search(apple) walks a, p, p, l, e.',
          },
          {
            match: "idx := word[i] - 'a'",
            note: 'letter → slot number',
            tone: 'purple',
            role: 'setup',
            why: 'Same mapping as insert.',
          },
          {
            match: 'if node.children[idx] == nil {',
            note: 'is that slot empty?',
            tone: 'red',
            role: 'lookup',
            why: 'An empty slot means no stored word spells this.',
          },
          {
            match: 'return false',
            note: 'no child for this letter: false',
            tone: 'red',
            role: 'result',
            why: 'The word was never inserted.',
          },
          {
            match: 'node = node.children[idx]',
            note: 'step down one letter',
            tone: 'blue',
            role: 'move',
            why: 'Go one letter deeper.',
          },
          {
            match: 'return node != nil && node.isEnd',
            note: 'search: the flag decides (app)',
            tone: 'blue',
            role: 'result',
            why: 'search(app) reaches the second p, but false until app is inserted.',
          },
          {
            match: 'node := t.root',
            note: 'start at the root',
            tone: 'purple',
            role: 'setup',
            why: 'Walk the prefix from the top.',
          },
          {
            match: 'for i := 0; i < len(prefix); i++ {',
            note: 'follow each prefix letter',
            tone: 'purple',
            role: 'loop',
            why: 'startsWith(app) walks a, p, p.',
          },
          {
            match: "idx := prefix[i] - 'a'",
            note: 'letter → slot number',
            tone: 'purple',
            role: 'setup',
            why: 'Same mapping again.',
          },
          {
            match: 'if node.children[idx] == nil {',
            note: 'is that slot empty?',
            tone: 'red',
            role: 'lookup',
            why: 'Under ap there is no t slot filled.',
          },
          {
            match: 'return false',
            note: 'no t child under ap: apt is false',
            tone: 'red',
            role: 'result',
            why: 'No stored word starts with apt.',
          },
          {
            match: 'node = node.children[idx]',
            note: 'step down one letter',
            tone: 'purple',
            role: 'move',
            why: 'Keep walking the prefix.',
          },
          {
            match: 'return node != nil',
            note: 'startsWith: getting here is enough',
            tone: 'purple',
            role: 'result',
            why: 'No flag needed — the prefix only has to exist as a path.',
          },
        ],
        cost: {
          time: 'each call: O(length of its word), however many words',
          space: 'at most one node per inserted letter → O(total letters)',
        },
      },
    },
  ],
};

export default spec;
