import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same script as the main way): insert(apple), search(apple), search(app),
 * startsWith(app), insert(app), search(app), startsWith(apt)
 * → answers [true, false, true, true, false].
 * Instrumented variant (each node's map keys shown after the inserts):
 *   insert apple: a, p, p, l, e NEW → maps root{a} a{p} ap{p} app{l} appl{e} apple{}, flag at apple
 *   search apple: walk a, p, p, l, e → node apple, isEnd true → true
 *   search app: walk a, p, p → node app, isEnd false → false
 *   startsWith app: walk a, p, p → node app (not nil) → true
 *   insert app: a, p, p reuse, flag at app (maps unchanged)
 *   search app: walk a, p, p → isEnd true → true
 *   startsWith apt: walk a, p, then t is not in that p's map {p} → nil → false
 * 6 nodes hold 5 map entries; 26-slot nodes would hold 6 × 26 = 156 slots.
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

/** Each node's map keys after insert(apple), as a tag. */
const MAPS: Record<string, string> = {
  root: '{a}',
  n1: '{p}',
  n2: '{p}',
  n3: '{l}',
  n4: '{e}',
  n5: '{ }',
};

const spec: ScribbleSpec = {
  itemId: 'trie-methods-core',
  solution: {
    approachId: 'sparse-child-map-trie',
    label: 'Sparse child-map trie',
    file: 'variants/sparse-child-map-trie.go',
  },
  title: 'The trie methods with letter maps',
  kicker: 'A word tree whose nodes keep only the letters they really have',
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
      note: 'Buttons: insert, search, startsWith. Script: insert apple, search apple, search app, startsWith app, insert app, search app, startsWith apt.',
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
        footer: 'This time each node keeps a small map of its letters.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: '26 slots, or a letter map?',
      tone: 'pink',
      body: [
        'The main way gives every node 26 slots, one per letter a to z, and most of them stay empty.',
        'This way gives each node a small [[orange|map]] from letter to child. It holds only the edges that were really built. And both question buttons share one helper, [[blue|walk]].',
      ],
      note: 'Same speed: O(L) per call. The map stores only what exists, O(N), and takes any byte, not just a–z. A map lookup is a little slower than a slot jump.',
      scene: {
        kind: 'cards',
        headline: 'Where a node keeps its children',
        cards: [
          {
            title: '26 slots',
            lines: ['one slot per letter a–z', 'jump straight to a slot', 'the main way'],
            value: '156 slots',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Letter map',
            lines: ['only the edges built', 'look the letter up', 'one walk for both asks'],
            value: '5 entries',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'After apple: 6 nodes. 6 × 26 = 156 slots, or 5 map entries.',
      },
    },
    {
      id: 'idea',
      label: 'Letter maps',
      title: 'Each node keeps only its real edges',
      tone: 'orange',
      body: [
        'Every step down is still one letter: root → a → p → p → l → e spells apple. But each node’s map lists just the letters that lead on, here [[orange|one letter each]].',
        'The last node, e, has an empty map: nothing leads on. Its [[green|end flag]] says “a stored word ends right here”.',
      ],
      note: 'Asking a Go map for a letter it doesn’t have gives nil: that is how “no child” shows up.',
      scene: {
        ...chain,
        headline: 'The trie after insert(apple)',
        frames: [
          {
            hint: 'Each tag is that node’s map: the root knows only a, the a knows only p, and so on.',
            ...draw(5, []),
            tags: MAPS,
            edges: walk(5, 'orange'),
            board: [
              { label: 'map entries', value: '5', tone: 'orange' },
              { label: '26-slot way', value: '156 slots' },
            ],
          },
          {
            hint: 'e’s map is empty, but its end flag (green) is up: apple ends here.',
            ...draw(5, [], { nodes: { n5: 'current' }, tones: { n5: 'green' } }),
            tags: MAPS,
            board: [
              { label: 'e map', value: 'empty' },
              { label: 'e end flag', value: 'yes', tone: 'green' },
            ],
            say: { text: 'no flag on a, ap, app or appl yet', tone: 'green' },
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
        'Start at the root and read the word one letter at a time. If the letter is not in the node’s map yet, [[orange|add it]], pointing at a brand-new node with an empty map. Then step down.',
        'Out of letters? Raise the [[green|end flag]] on the node you are standing on.',
      ],
      note: 'Orange = where insert is standing now. Green with an “end” tag = a node whose end flag is up.',
      scene: {
        ...chain,
        headline: 'insert(apple) on an empty trie',
        frames: [
          {
            hint: 'An empty trie: only the root, with an empty map.',
            ...draw(0, [], { nodes: { root: 'current' }, tones: { root: 'orange' } }),
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'gives', value: 'nothing' },
            ],
          },
          {
            hint: 'Letter a: the root’s map has no a. Add a → new node, and step down.',
            ...draw(1, [], { nodes: { n1: 'current' }, tones: { n1: 'orange' } }),
            edges: [{ from: 'root', to: 'n1', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'a missing → add', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter p: a’s map is empty. Add p → new node, and step down.',
            ...draw(2, [], { nodes: { n2: 'current' }, tones: { n2: 'orange' } }),
            edges: [{ from: 'n1', to: 'n2', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'p missing → add', tone: 'orange' },
            ],
          },
          {
            hint: 'The second p: this p’s map is empty too. Add one more node.',
            ...draw(3, [], { nodes: { n3: 'current' }, tones: { n3: 'orange' } }),
            edges: [{ from: 'n2', to: 'n3', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'p missing → add', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter l: not in the map. Add it and step down.',
            ...draw(4, [], { nodes: { n4: 'current' }, tones: { n4: 'orange' } }),
            edges: [{ from: 'n3', to: 'n4', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'l missing → add', tone: 'orange' },
            ],
          },
          {
            hint: 'Letter e: add it. No letters left, so e gets the end flag.',
            ...draw(5, ['n5'], { nodes: { n5: 'current' } }),
            edges: [{ from: 'n4', to: 'n5', tone: 'orange' }],
            board: [
              { label: 'call', value: 'insert(apple)', tone: 'green' },
              { label: 'letter', value: 'e added, end', tone: 'green' },
            ],
            say: { text: '5 letters, 5 map entries, 1 end flag', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Three questions',
      title: 'One walk, two different endings',
      tone: 'blue',
      body: [
        'Both question buttons call the same helper, [[blue|walk]]. It looks each letter up in the map and steps down; if a letter is missing it gives back nil, meaning “no such path”.',
        '[[blue|search]] needs the node walk returns AND its end flag. [[purple|startsWith]] only needs walk to return a node.',
      ],
      note: 'search(app) and startsWith(app) take the very same walk, and still give different answers.',
      scene: {
        ...chain,
        headline: 'Trie holds only apple',
        frames: [
          {
            hint: 'search(apple): walk finds all five letters and returns e. Its end flag is up: true.',
            ...draw(5, ['n5'], { nodes: { n5: 'current' } }),
            edges: walk(5, 'blue'),
            board: [
              { label: 'call', value: 'search(apple)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'walk gives', value: 'node e, flag up', tone: 'green' },
            ],
          },
          {
            hint: 'search(app): walk returns the second p. That p has no end flag yet: false.',
            ...draw(5, ['n5'], { nodes: { n3: 'current' }, tones: { n3: 'red' } }),
            edges: walk(3, 'blue'),
            board: [
              { label: 'call', value: 'search(app)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'walk gives', value: 'node p, no flag', tone: 'red' },
            ],
            say: { text: 'app is only the start of apple', tone: 'red' },
          },
          {
            hint: 'startsWith(app): the same walk to the second p. walk gave a node, so: true.',
            ...draw(5, ['n5'], { nodes: { n3: 'current' }, tones: { n3: 'purple' } }),
            edges: walk(3, 'purple'),
            board: [
              { label: 'call', value: 'startsWith(app)', tone: 'purple' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'walk gives', value: 'node p', tone: 'purple' },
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
        'insert(app) finds a, p and p already in the maps, so [[green|nothing new is added]]. Out of letters: raise the flag on the second p.',
        'Now search(app) says true. Last, startsWith(apt): walk finds a and p, but that p’s map holds only p, no t. walk gives nil: [[red|false]].',
      ],
      note: 'Inserting a word that is the start of another one only flips a flag.',
      scene: {
        ...chain,
        headline: 'insert(app), search(app), startsWith(apt)',
        frames: [
          {
            hint: 'insert(app): a, p, p are already in the maps. No letters left: the second p gets a flag.',
            ...draw(5, ['n3', 'n5'], { nodes: { n3: 'current' } }),
            edges: walk(3, 'green'),
            board: [
              { label: 'call', value: 'insert(app)', tone: 'green' },
              { label: 'gives', value: 'nothing' },
              { label: 'new entries', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'search(app): the same walk, and now the flag is up: true.',
            ...draw(5, ['n3', 'n5'], { nodes: { n3: 'current' } }),
            edges: walk(3, 'blue'),
            board: [
              { label: 'call', value: 'search(app)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'p end flag', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'startsWith(apt): a, then p. That p’s map is {p}: no t in it. walk gives nil.',
            ...draw(5, ['n3', 'n5'], { nodes: { n2: 'current' }, tones: { n2: 'red' } }),
            edges: walk(2, 'purple'),
            board: [
              { label: 'call', value: 'startsWith(apt)', tone: 'purple' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'letter t', value: 'not in map', tone: 'red' },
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
        'The same answers as the main way. The only thing that changed between the two search(app) calls was one [[green|end flag]].',
      ],
      note: 'Answers: [true, false, true, true, false].',
      scene: {
        ...chain,
        headline: 'The final trie and its answers',
        frames: [
          {
            hint: 'Two end flags, five map entries, five answers collected in order.',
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
        'Each node is a map from letter to child plus the end flag. insert adds missing letters. search and startsWith both call walk and differ only in their last line.',
      ],
      note: 'node.children[character] == nil works because a Go map gives nil for a missing letter.',
      scene: {
        kind: 'code',
        code: 'type TrieNode struct {\n\tchildren map[byte]*TrieNode\n\tisEnd    bool\n}\n\ntype Trie struct {\n\troot *TrieNode\n}\n\nfunc newTrie() *Trie {\n\treturn &Trie{root: &TrieNode{children: make(map[byte]*TrieNode)}}\n}\n\nfunc (t *Trie) insert(word string) {\n\tnode := t.root\n\tfor index := 0; index < len(word); index++ {\n\t\tcharacter := word[index]\n\t\tif node.children[character] == nil {\n\t\t\tnode.children[character] = &TrieNode{children: make(map[byte]*TrieNode)}\n\t\t}\n\t\tnode = node.children[character]\n\t}\n\tnode.isEnd = true\n}\n\nfunc (t *Trie) search(word string) bool {\n\tnode := t.walk(word)\n\treturn node != nil && node.isEnd\n}\n\nfunc (t *Trie) startsWith(prefix string) bool {\n\treturn t.walk(prefix) != nil\n}\n\nfunc (t *Trie) walk(text string) *TrieNode {\n\tnode := t.root\n\tfor index := 0; index < len(text); index++ {\n\t\tnode = node.children[text[index]]\n\t\tif node == nil {\n\t\t\treturn nil\n\t\t}\n\t}\n\treturn node\n}\n',
        notes: [
          {
            match: 'children map[byte]*TrieNode',
            note: 'only the edges that exist',
            tone: 'orange',
            role: 'setup',
            why: 'A map instead of 26 slots: 6 nodes hold 5 entries, not 156 mostly empty slots.',
          },
          {
            match: 'isEnd    bool',
            note: 'the end flag',
            tone: 'green',
            role: 'setup',
            why: 'Tells a stored word (apple) from a mere prefix (app).',
          },
          {
            match: 'return &Trie{root: &TrieNode{children: make(map[byte]*TrieNode)}}',
            note: 'an empty root with an empty map',
            tone: 'orange',
            role: 'result',
            why: 'Every node’s map must be made before letters can be added to it.',
          },
          {
            match: 'node := t.root',
            note: 'start at the root',
            tone: 'green',
            role: 'setup',
            why: 'Every word starts from the same root.',
          },
          {
            match: 'for index := 0; index < len(word); index++ {',
            note: 'one letter at a time',
            tone: 'green',
            role: 'loop',
            why: 'Each letter is one step down: a, p, p, l, e.',
          },
          {
            match: 'character := word[index]',
            note: 'the next letter',
            tone: 'green',
            role: 'lookup',
            why: 'Used as the map key.',
          },
          {
            match: 'if node.children[character] == nil {',
            note: 'letter not in the map yet?',
            tone: 'orange',
            role: 'lookup',
            why: 'insert(app) finds a, p, p already there, so nothing is added.',
          },
          {
            match: 'node.children[character] = &TrieNode{children: make(map[byte]*TrieNode)}',
            note: 'add an edge to a new node',
            tone: 'orange',
            role: 'store',
            why: 'Only the letter that is really used gets an entry.',
          },
          {
            match: 'node = node.children[character]',
            note: 'step down one letter',
            tone: 'green',
            role: 'move',
            why: 'Follow the edge, new or old.',
          },
          {
            match: 'node.isEnd = true',
            note: 'out of letters: raise the flag',
            tone: 'green',
            role: 'store',
            why: 'insert(app) changes only this flag on the second p.',
          },
          {
            match: 'node := t.walk(word)',
            note: 'search uses the shared walk',
            tone: 'blue',
            role: 'recurse',
            why: 'One helper does the walking for both question buttons.',
          },
          {
            match: 'return node != nil && node.isEnd',
            note: 'search: a node AND its flag (app)',
            tone: 'blue',
            role: 'result',
            why: 'Before insert(app), the node exists but its flag is down: false.',
          },
          {
            match: 'return t.walk(prefix) != nil',
            note: 'startsWith: getting there is enough',
            tone: 'purple',
            role: 'result',
            why: 'app is the start of apple, so it is true even before app is stored.',
          },
          {
            match: 'node := t.root',
            note: 'start the walk at the root',
            tone: 'blue',
            role: 'setup',
            why: 'Same starting point as insert.',
          },
          {
            match: 'for index := 0; index < len(text); index++ {',
            note: 'follow each letter',
            tone: 'blue',
            role: 'loop',
            why: 'Never adds anything, only looks.',
          },
          {
            match: 'node = node.children[text[index]]',
            note: 'look the letter up; missing → nil',
            tone: 'blue',
            role: 'lookup',
            why: 'A missing key in a Go map gives nil, which means “no such path”.',
          },
          {
            match: 'if node == nil {',
            note: 'fell off the trie?',
            tone: 'red',
            role: 'guard',
            why: 'Looking up the next letter on nil would crash.',
          },
          {
            match: 'return nil',
            note: 'no edge: apt stops at the first p',
            tone: 'red',
            role: 'result',
            why: 'That p’s map holds only p, so t is missing: startsWith(apt) is false.',
          },
          {
            match: 'return node',
            note: 'the node the text ends on',
            tone: 'blue',
            role: 'result',
            why: 'search checks its flag; startsWith only needs it to exist.',
          },
        ],
        cost: {
          time: 'each call walks its word once → O(L)',
          space: 'one map entry per stored prefix letter → O(N)',
        },
      },
    },
  ],
};

export default spec;
