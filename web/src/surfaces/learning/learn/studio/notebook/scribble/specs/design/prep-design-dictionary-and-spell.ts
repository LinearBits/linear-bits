import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example, from the catalog solution: start with [car, cat, cart], then
 * search(car) → true, search(ca) → false, search(cab) → false, addWord(cab),
 * search(cab) → true, suggest(ca, 2) → [cab, car], suggest(c, 5) → [cab, car, cart, cat],
 * suggest(d, 3) → [].
 * Node ids are the letters typed so far; each frame's `labels` write only the last letter.
 * A green circle (tagged with its word) means "a word ends here".
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'top', x: 16, y: 2 },
    { id: 'c', x: 30, y: 26 },
    { id: 'ca', x: 44, y: 50 },
    { id: 'cab', x: 18, y: 74 },
    { id: 'car', x: 60, y: 74 },
    { id: 'cat', x: 90, y: 74 },
    { id: 'cart', x: 76, y: 98 },
  ],
  edges: [
    { from: 'top', to: 'c' },
    { from: 'c', to: 'ca' },
    { from: 'ca', to: 'cab' },
    { from: 'ca', to: 'car' },
    { from: 'ca', to: 'cat' },
    { from: 'car', to: 'cart' },
  ],
};

const LETTER: Record<string, string> = { ca: 'a', cab: 'b', car: 'r', cat: 't', cart: 't' };

/** Letters in the circles, green word-ends tagged with their word; hidden circles left out. */
function look(
  hide: string[],
  words: string[],
): Pick<GraphFrame, 'hide' | 'labels' | 'tones' | 'tags'> {
  const shown = (id: string) => !hide.includes(id);
  const ends = words.filter(shown);
  return {
    ...(hide.length ? { hide } : {}),
    labels: Object.fromEntries(Object.entries(LETTER).filter(([id]) => shown(id))),
    tones: Object.fromEntries(ends.map((id) => [id, 'green' as const])),
    tags: Object.fromEntries(ends.map((id) => [id, id])),
  };
}

const BOOK = ['car', 'cat', 'cart'];
const ALL = ['cab', 'car', 'cat', 'cart'];

const path = (
  tone: 'blue' | 'purple' | 'orange',
  ...ids: string[]
): NonNullable<GraphFrame['edges']> =>
  ids.slice(1).map((id, i) => ({ from: ids[i]!, to: id, tone }));

const spec: ScribbleSpec = {
  itemId: 'prep-design-dictionary-and-spell',
  title: 'How Dictionary and Spell works',
  kicker: 'A spelling helper, a tree of letters, and green circles where words end',
  steps: [
    {
      id: 'story',
      label: 'The spelling helper',
      title: 'Is it a word? What comes next?',
      tone: 'teal',
      body: [
        'A spelling helper starts with a little word book: [[teal|car, cat, cart]]. It can learn new words and tell you if a word is real.',
        'Like a phone keyboard, it can also **suggest**: type the first letters, like “ca”, and it offers words that start that way, in ABC order.',
      ],
      note: 'The first letters of a word are called a **prefix**. “ca” is a prefix of cat, car and cart.',
      scene: {
        kind: 'story',
        headline: 'A helper that knows its words',
        props: [
          { icon: 'book', label: 'Word book', sub: 'car, cat, cart', tone: 'teal' },
          { icon: 'magnifier', label: 'Spell check', sub: 'is “ca” a word?', tone: 'blue' },
          { icon: 'bulb', label: 'Suggestions', sub: 'ca… → car, cart', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, label: 'first letters', tone: 'faint', dashed: true },
        ],
        footer: 'It must stay fast with 100,000 words in the book.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The helper has three buttons',
      tone: 'blue',
      body: [
        '[[green|addWord(word)]] teaches the helper a word. [[blue|search(word)]] answers true only if that **exact** word was added.',
        '[[purple|suggest(prefix, limit)]] gives back up to limit words that start with prefix — the first ones in ABC order. The card says p and n for short.',
      ],
      note: 'If fewer words fit than the limit, suggest gives all of them.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the helper answers',
        cards: [
          {
            title: 'addWord(word)',
            lines: ['teach it', 'a new word', 'no answer back'],
            tone: 'green',
            icon: 'letters',
          },
          {
            title: 'search(word)',
            lines: ['was this', 'exact word', 'added? true/false'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'suggest(p, n)',
            lines: ['words with', 'p in front', 'ABC order, max n'],
            tone: 'purple',
            icon: 'bulb',
          },
        ],
        footer: 'All three should be quick, however big the book.',
      },
    },
    {
      id: 'word-list',
      label: 'Check every word?',
      title: 'Check every word in the book?',
      tone: 'pink',
      body: [
        'Tempting idea: keep the words in one long list. To suggest for “ca”, check **every** word — does it start with ca? — then sort the ones that do.',
        'A real dictionary has 100,000 words. That is 100,000 checks every time you type a letter.',
      ],
      note: 'Notice car, cat and cart all start with c-a. What if they shared those letters?',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the words',
        cards: [
          {
            title: 'Word list',
            lines: ['check every word', 'does it start with ca?', 'then sort them'],
            value: 'slow',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Letter tree',
            lines: ['words share their starts', 'walk c → a only once', 'look only below the a'],
            value: 'fast',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Shared beginnings are written down only once.',
      },
    },
    {
      id: 'build',
      label: 'Grow the letter tree',
      title: 'Grow a tree of letters',
      tone: 'orange',
      body: [
        'A **trie** is a tree of letters where each path down from the top spells a word. Each circle has a door for every letter that can come next.',
        'To add a word, walk down letter by letter, making any missing door. Then paint the last circle [[green|green]]: a word ends here.',
      ],
      note: 'The tag on a green circle says which word ends there.',
      scene: {
        ...tree,
        headline: 'Adding the book: car, cat, cart',
        frames: [
          {
            hint: 'addWord("car"): the top has no c door. Make c, then a, then r. Paint r green.',
            ...look(['cab', 'cat', 'cart'], ['car']),
            nodes: { car: 'current' },
            edges: path('orange', 'top', 'c', 'ca', 'car'),
            board: [
              { label: 'call', value: 'addWord(car)', tone: 'green' },
              { label: 'new', value: '3 letters', tone: 'orange' },
            ],
          },
          {
            hint: 'addWord("cat"): c and a are already there — share them! Only t is new.',
            ...look(['cab', 'cart'], ['car', 'cat']),
            nodes: { cat: 'current' },
            edges: path('orange', 'top', 'c', 'ca', 'cat'),
            board: [
              { label: 'call', value: 'addWord(cat)', tone: 'green' },
              { label: 'new', value: '1 letter', tone: 'orange' },
            ],
          },
          {
            hint: 'addWord("cart"): walk c → a → r, then make one new t under r.',
            ...look(['cab'], BOOK),
            nodes: { cart: 'current' },
            edges: path('orange', 'top', 'c', 'ca', 'car', 'cart'),
            board: [
              { label: 'call', value: 'addWord(cart)', tone: 'green' },
              { label: 'new', value: '1 letter', tone: 'orange' },
            ],
            say: { text: '3 words, only 5 letter circles', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Spell check',
      title: 'Walk the letters, look for green',
      tone: 'blue',
      body: [
        'search walks down one letter at a time. If a door is missing, the word is not in the book. If the walk ends on a [[green|green circle]], it is a real word.',
        'Ending on a plain circle is a trap: those letters only **start** other words.',
      ],
      note: 'search(ca) walks fine but ends on a plain a — so the answer is false.',
      scene: {
        ...tree,
        headline: 'Book: car, cat, cart — then cab joins',
        frames: [
          {
            hint: 'search("car"): walk c → a → r. The r circle is green, so car is a word.',
            ...look(['cab'], BOOK),
            nodes: { car: 'current' },
            edges: path('blue', 'top', 'c', 'ca', 'car'),
            board: [
              { label: 'call', value: 'search(car)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'search("ca"): walk c → a. The a circle is plain, not green. False!',
            ...look(['cab'], BOOK),
            nodes: { ca: 'current' },
            edges: path('blue', 'top', 'c', 'ca'),
            board: [
              { label: 'call', value: 'search(ca)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'ca only starts words — it is not one', tone: 'red' },
          },
          {
            hint: 'search("cab"): walk c → a. Is there a b door under a? No. False.',
            ...look(['cab'], BOOK),
            nodes: { ca: 'current' },
            tones: { ca: 'red', car: 'green', cat: 'green', cart: 'green' },
            edges: path('blue', 'top', 'c', 'ca'),
            board: [
              { label: 'call', value: 'search(cab)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'addWord("cab"): walk c → a, make a new b door, and paint b green.',
            ...look([], ALL),
            nodes: { cab: 'current' },
            edges: path('orange', 'top', 'c', 'ca', 'cab'),
            board: [
              { label: 'call', value: 'addWord(cab)', tone: 'green' },
              { label: 'new', value: '1 letter', tone: 'orange' },
            ],
          },
          {
            hint: 'search("cab") again: walk c → a → b. Green now, so true.',
            ...look([], ALL),
            nodes: { cab: 'current' },
            edges: path('blue', 'top', 'c', 'ca', 'cab'),
            board: [
              { label: 'call', value: 'search(cab)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'dig',
      label: 'Dig for suggestions',
      title: 'Dig below the prefix in ABC order',
      tone: 'purple',
      body: [
        'suggest first walks the prefix. Every word below that circle starts with the prefix — nothing else does.',
        'Then it **digs**: go down one door at a time, always the ABC-first door, collect every green word, and back up when a branch ends. Stop the moment it has limit words. A tick marks a word already collected.',
      ],
      note: 'Digging deep before trying the next door is called **depth-first search** (DFS).',
      scene: {
        ...tree,
        headline: 'suggest("ca", 2)',
        frames: [
          {
            hint: 'Walk the prefix c → a. Every word below this a starts with ca.',
            ...look([], ALL),
            nodes: { ca: 'current' },
            edges: path('purple', 'top', 'c', 'ca'),
            strip: { label: 'found', items: [] },
            board: [{ label: 'call', value: 'suggest(ca, 2)', tone: 'purple' }],
          },
          {
            hint: 'a is not green. Its doors in ABC order: b, r, t. Dig into b: green! Collect cab.',
            ...look([], ALL),
            nodes: { cab: 'current' },
            edges: path('purple', 'top', 'c', 'ca', 'cab'),
            strip: { label: 'found', items: ['cab'] },
            board: [
              { label: 'call', value: 'suggest(ca, 2)', tone: 'purple' },
              { label: 'found', value: '1 of 2' },
            ],
          },
          {
            hint: 'b has no doors. Back up to a; the next door is r: green! Collect car.',
            ...look([], ALL),
            nodes: { cab: 'done', car: 'current' },
            edges: [
              ...path('purple', 'top', 'c', 'ca', 'car'),
              { from: 'ca', to: 'cab', tone: 'purple', style: 'dashed' },
            ],
            strip: { label: 'found', items: ['cab', 'car'] },
            board: [
              { label: 'call', value: 'suggest(ca, 2)', tone: 'purple' },
              { label: 'found', value: '2 of 2' },
            ],
          },
          {
            hint: 'That is 2 words, the limit. The dig stops: cart and cat are skipped.',
            ...look([], ALL),
            nodes: { cab: 'done', car: 'done', cart: 'dim', cat: 'dim' },
            edges: path('purple', 'top', 'c', 'ca'),
            strip: { label: 'found', items: ['cab', 'car'] },
            board: [
              { label: 'call', value: 'suggest(ca, 2)', tone: 'purple' },
              { label: 'gives', value: 'cab, car', tone: 'pink' },
            ],
            say: { text: 'ABC order + a limit = stop early', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'suggest',
      label: 'More suggestions',
      title: 'Fewer than the limit, or none at all',
      tone: 'pink',
      body: [
        'Two more presses. With a big limit, the dig collects **every** word below the prefix — still in ABC order.',
        'If the prefix walk hits a missing door, there is nothing to dig: the answer is an empty list.',
      ],
      note: 'car comes before cart: a word comes before any longer word it starts.',
      scene: {
        ...tree,
        headline: 'Book: cab, car, cart, cat',
        frames: [
          {
            hint: 'suggest("c", 5): dig below c. Green circles in ABC order: cab, car, cart, cat.',
            ...look([], ALL),
            nodes: { c: 'current', cab: 'done', car: 'done', cart: 'done', cat: 'done' },
            edges: [
              ...path('purple', 'top', 'c', 'ca', 'cab'),
              ...path('purple', 'ca', 'car', 'cart'),
              ...path('purple', 'ca', 'cat'),
            ],
            strip: { label: 'found', items: ['cab', 'car', 'cart', 'cat'] },
            board: [
              { label: 'call', value: 'suggest(c, 5)', tone: 'purple' },
              { label: 'gives', value: '4 words', tone: 'pink' },
            ],
            say: { text: 'only 4 words start with c — fewer than 5', tone: 'pink' },
          },
          {
            hint: 'suggest("d", 3): the top has no d door. Nothing to dig, so an empty list.',
            ...look([], ALL),
            nodes: { top: 'current' },
            tones: { top: 'red', cab: 'green', car: 'green', cat: 'green', cart: 'green' },
            strip: { label: 'found', items: [] },
            board: [
              { label: 'call', value: 'suggest(d, 3)', tone: 'purple' },
              { label: 'gives', value: '[ ] empty', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'answers',
      label: 'The answers',
      title: 'What the helper said',
      tone: 'green',
      body: [
        'Four searches and three suggests, in the order they were pressed.',
        'cab was false the first time and true the second — because addWord taught it in between.',
      ],
      note: 'search: true, false, false, true. suggest: [cab, car], [cab, car, cart, cat], [ ].',
      scene: {
        kind: 'cards',
        headline: 'Every answer, in order',
        cards: [
          {
            title: 'search said',
            lines: ['car → true', 'ca → false', 'cab → false, then true'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'suggest said',
            lines: ['ca, 2 → cab, car', 'c, 5 → cab, car, cart, cat', 'd, 3 → nothing'],
            tone: 'purple',
            icon: 'bulb',
          },
        ],
        footer: 'addWord answers nothing — it only teaches.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Each circle is a dictNode: a map of doors (letter → circle below) and a word flag, which is the green paint.',
        'suggest walks the prefix, then dfs digs: collect a green word, visit the doors in ABC order, and stop once out has limit words.',
      ],
      note: 'Go maps keep no order, so the doors are sorted before digging.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype dictNode struct {\n\tchildren map[rune]*dictNode\n\tword     bool\n}\n\ntype dictionaryAndSpell struct {\n\troot *dictNode\n}\n\nfunc newDictionaryAndSpell(words []string) *dictionaryAndSpell {\n\td := &dictionaryAndSpell{root: &dictNode{children: map[rune]*dictNode{}}}\n\tfor _, w := range words {\n\t\td.addWord(w)\n\t}\n\treturn d\n}\n\nfunc (d *dictionaryAndSpell) addWord(word string) {\n\tnode := d.root\n\tfor _, ch := range word {\n\t\tif node.children[ch] == nil {\n\t\t\tnode.children[ch] = &dictNode{children: map[rune]*dictNode{}}\n\t\t}\n\t\tnode = node.children[ch]\n\t}\n\tnode.word = true\n}\n\nfunc (d *dictionaryAndSpell) search(word string) bool {\n\tnode := d.root\n\tfor _, ch := range word {\n\t\tif node.children[ch] == nil {\n\t\t\treturn false\n\t\t}\n\t\tnode = node.children[ch]\n\t}\n\treturn node.word\n}\n\nfunc (d *dictionaryAndSpell) suggest(prefix string, limit int) []string {\n\tout := []string{}\n\tnode := d.root\n\tfor _, ch := range prefix {\n\t\tif node.children[ch] == nil {\n\t\t\treturn out\n\t\t}\n\t\tnode = node.children[ch]\n\t}\n\tvar dfs func(n *dictNode, path string)\n\tdfs = func(n *dictNode, path string) {\n\t\tif len(out) >= limit {\n\t\t\treturn\n\t\t}\n\t\tif n.word {\n\t\t\tout = append(out, path)\n\t\t}\n\t\tletters := make([]rune, 0, len(n.children))\n\t\tfor ch := range n.children {\n\t\t\tletters = append(letters, ch)\n\t\t}\n\t\tsort.Slice(letters, func(i, j int) bool { return letters[i] < letters[j] })\n\t\tfor _, ch := range letters {\n\t\t\tdfs(n.children[ch], path+string(ch))\n\t\t}\n\t}\n\tdfs(node, prefix)\n\treturn out\n}\n',
        notes: [
          {
            match: 'children map[rune]*dictNode',
            note: 'doors: letter → the circle below',
            tone: 'orange',
            role: 'setup',
            why: 'Words that start the same share circles, so car, cat and cart all walk through c → a.',
          },
          {
            match: 'word     bool',
            note: 'green paint: a word ends here',
            tone: 'green',
            role: 'setup',
            why: 'The a circle exists for car, but ca is not a word — only green circles end words.',
          },
          {
            match: 'd := &dictionaryAndSpell{root:',
            note: 'an empty top circle',
            tone: 'teal',
            role: 'setup',
            why: 'Every word starts at the top circle, which holds no letter itself.',
          },
          {
            match: 'for _, w := range words {',
            note: 'start: add every word in the book',
            tone: 'teal',
            role: 'loop',
            why: 'The helper starts knowing car, cat and cart, so each is grown into the tree.',
          },
          {
            match: 'd.addWord(w)',
            note: 'grow each word into the tree',
            tone: 'teal',
            role: 'recurse',
            why: 'Reusing addWord means starting words and later words are stored the same way.',
          },
          {
            match: 'return d',
            note: 'the ready helper',
            tone: 'teal',
            role: 'result',
            why: 'The tree now holds the whole starting book.',
          },
          {
            match: 'node := d.root',
            note: 'start at the top',
            tone: 'orange',
            role: 'setup',
            why: 'Every word is grown from the top circle down, one letter per step.',
          },
          {
            match: 'for _, ch := range word {',
            note: 'one letter at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Each letter is one step down the tree.',
          },
          {
            match: 'if node.children[ch] == nil {',
            note: 'no door for this letter?',
            tone: 'orange',
            role: 'lookup',
            why: 'Shared starts are reused: adding cat finds c and a already there.',
          },
          {
            match: 'node.children[ch] = &dictNode{',
            note: 'no door for this letter? make one',
            tone: 'orange',
            role: 'store',
            why: 'Only the new part grows — cart adds just one t under r.',
          },
          {
            match: 'node = node.children[ch]',
            note: 'step through the door',
            tone: 'orange',
            role: 'move',
            why: 'The next letter hangs below this one.',
          },
          {
            match: 'node.word = true',
            note: 'paint the last circle green',
            tone: 'green',
            role: 'store',
            why: 'Marks that a whole word ends here, so search(car) can say true.',
          },
          {
            match: 'node := d.root',
            note: 'start at the top',
            tone: 'blue',
            role: 'setup',
            why: 'Search walks the same path addWord would have made.',
          },
          {
            match: 'for _, ch := range word {',
            note: 'follow the letters',
            tone: 'blue',
            role: 'loop',
            why: 'One door per letter: c, then a, then r.',
          },
          {
            match: 'if node.children[ch] == nil {',
            note: 'is this door missing?',
            tone: 'red',
            role: 'lookup',
            why: 'search(cab) before adding it finds no b door under a.',
          },
          {
            match: 'return false',
            note: 'a door is missing: not a word',
            tone: 'red',
            role: 'result',
            why: 'No word in the book spells this, so it cannot be a word.',
          },
          {
            match: 'node = node.children[ch]',
            note: 'step through the door',
            tone: 'blue',
            role: 'move',
            why: 'Go one letter deeper.',
          },
          {
            match: 'return node.word',
            note: 'true only if it ends on green',
            tone: 'blue',
            role: 'result',
            why: 'search(ca) walks fine but lands on a plain circle, so it says false.',
          },
          {
            match: 'out := []string{}',
            note: 'the suggestion list, empty',
            tone: 'pink',
            role: 'setup',
            why: 'An empty list, not nil, is what suggest("d", 3) must hand back.',
          },
          {
            match: 'node := d.root',
            note: 'start at the top',
            tone: 'purple',
            role: 'setup',
            why: 'First we walk down the prefix, like typing c then a.',
          },
          {
            match: 'for _, ch := range prefix {',
            note: 'walk the prefix letters',
            tone: 'purple',
            role: 'loop',
            why: 'Every word below the prefix circle starts with that prefix.',
          },
          {
            match: 'if node.children[ch] == nil {',
            note: 'prefix door missing?',
            tone: 'red',
            role: 'lookup',
            why: 'The top has no d door, so no word starts with d.',
          },
          {
            match: 'return out',
            note: 'no door for the prefix: empty list',
            tone: 'red',
            role: 'result',
            why: 'Nothing to dig under, so suggest gives [].',
          },
          {
            match: 'node = node.children[ch]',
            note: 'step down the prefix',
            tone: 'purple',
            role: 'move',
            why: 'After ca we stand on the a circle, ready to dig.',
          },
          {
            match: 'var dfs func(n *dictNode, path string)',
            note: 'a digger that calls itself',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring it first lets the digger call itself for each door below.',
          },
          {
            match: 'dfs = func(n *dictNode, path string) {',
            note: 'dig: circle + letters so far',
            tone: 'purple',
            role: 'recurse',
            why: 'path carries the spelled word down, so a green circle knows its own word.',
          },
          {
            match: 'if len(out) >= limit {',
            note: 'got enough words? stop digging',
            tone: 'purple',
            role: 'guard',
            why: 'suggest(ca, 2) stops after cab and car, skipping cart and cat.',
          },
          {
            match: 'return',
            note: 'stop this branch',
            tone: 'purple',
            role: 'guard',
            why: 'No point digging deeper once the list is full.',
          },
          {
            match: 'if n.word {',
            note: 'green circle: collect its word',
            tone: 'green',
            role: 'branch',
            why: 'Checking before digging deeper puts car ahead of cart — shorter first on the same path.',
          },
          {
            match: 'out = append(out, path)',
            note: 'add the word to the list',
            tone: 'green',
            role: 'push',
            why: 'Words are added in the order the dig meets them, which is ABC order.',
          },
          {
            match: 'letters := make([]rune, 0, len(n.children))',
            note: 'gather this circle’s doors',
            tone: 'purple',
            role: 'setup',
            why: 'Map doors come out in random order, so we copy them out to sort.',
          },
          {
            match: 'for ch := range n.children {',
            note: 'every door below',
            tone: 'purple',
            role: 'loop',
            why: 'Under a there are doors b, r and t.',
          },
          {
            match: 'letters = append(letters, ch)',
            note: 'note the letter',
            tone: 'purple',
            role: 'push',
            why: 'Collected in random order for now.',
          },
          {
            match: 'sort.Slice(letters',
            note: 'visit the doors in ABC order',
            tone: 'purple',
            role: 'sort',
            why: 'Go maps hand back keys in random order; sorting makes cab always come before car.',
          },
          {
            match: 'for _, ch := range letters {',
            note: 'door by door, A to Z',
            tone: 'purple',
            role: 'loop',
            why: 'Digging doors in order gives the words in ABC order.',
          },
          {
            match: 'dfs(n.children[ch], path+string(ch))',
            note: 'dig down, adding the letter',
            tone: 'purple',
            role: 'recurse',
            why: 'Each door adds its letter: ca + b = cab.',
          },
          {
            match: 'dfs(node, prefix)',
            note: 'start digging below the prefix',
            tone: 'purple',
            role: 'recurse',
            why: 'The prefix itself counts too, if it is a word.',
          },
          {
            match: 'return out',
            note: 'up to limit words, in ABC order',
            tone: 'pink',
            role: 'result',
            why: 'suggest(c, 5) only finds 4 words, so it gives all 4.',
          },
        ],
        cost: {
          time: 'add, search: O(L); suggest: O(p + circles dug × L)',
          space: 'one circle per letter, shared starts kept once: O(letters)',
        },
      },
    },
  ],
};

export default spec;
