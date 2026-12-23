import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-dictionary-and-spell/stepsPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
