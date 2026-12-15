import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): start with [car, cat, cart], then
 * search(car) → true, search(ca) → false, search(cab) → false, addWord(cab),
 * search(cab) → true, suggest(ca, 2) → [cab, car], suggest(c, 5) → [cab, car, cart, cat],
 * suggest(d, 3) → [].
 * From the instrumented Go (sort.SearchStrings peeks; "≥" = not before in ABC order):
 *   add car: empty → spot 0. add cat: peek 0 car < cat → spot 1.
 *   add cart: peek 1 cat ≥ cart, peek 0 car < cart → spot 1; cat slides to 2.
 *   row [car cart cat]. search car / ca / cab: peek 1 cart ≥, peek 0 car ≥ → spot 0
 *   (car = car ✓; car ≠ ca ✗; car ≠ cab ✗).
 *   add cab: same peeks → spot 0; append "" → copy → [car car cart cat] → [cab car cart cat].
 *   search cab: peek 2 cart, 1 car, 0 cab (all ≥) → spot 0, cab ✓.
 *   suggest ca 2 / c 5: same 3 peeks → spot 0, read forward. suggest d 3: peek 2 cart <,
 *   peek 3 cat < → spot 4 = end → [].
 */

const _ = '';
type Pointer = NonNullable<ArrayFrame['pointers']>[number];
const ptr = (at: number, label: string, tone: Pointer['tone']): Pointer => ({ at, label, tone });

const BOOK = ['car', 'cart', 'cat'];
const ALL = ['cab', 'car', 'cart', 'cat'];

const spec: ScribbleSpec = {
  itemId: 'prep-design-dictionary-and-spell',
  solution: {
    approachId: 'sorted-word-index',
    label: 'Sorted word index',
    file: 'variants/sorted-word-index.go',
  },
  title: 'Dictionary and Spell, one sorted row',
  kicker: 'Keep the words in ABC order, halve the row to find a spot, then read on',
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
        footer: 'This time: keep the words in one row, in ABC order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A letter tree, or a sorted row?',
      tone: 'pink',
      body: [
        'The main way grows a **trie**: a tree of letters where words share their starts, and suggest digs below the prefix.',
        'This way keeps one plain [[green|row of words in ABC order]], like a dictionary page. Halving the row finds where a word belongs; suggestions are the words just after that spot.',
        'Looking up stays quick: about log N peeks of up to L letters each. But adding a word must slide every later word one box right: O(N + L).',
      ],
      note: 'N = how many words, L = how long a word is. Same book, same answers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the words',
        cards: [
          {
            title: 'Letter tree',
            lines: ['words share their starts', 'dig below the prefix', 'the main way'],
            value: 'O(L)',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Sorted row',
            lines: ['words in ABC order', 'halve to find a spot', 'then read on'],
            value: 'O(L log N)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted row.',
      },
    },
    {
      id: 'build',
      label: 'Fill the row',
      title: 'Every word goes in its ABC spot',
      tone: 'orange',
      body: [
        'The helper starts with an empty row and adds car, cat, cart one by one. Each word first finds its **spot**: the first box whose word is not before it in ABC order.',
        'If a word is already in that spot, nothing happens. Otherwise the later words slide right to make room, and the new word drops in.',
      ],
      note: 'car comes before cart: a word comes before any longer word it starts.',
      scene: {
        kind: 'array',
        headline: 'new([car, cat, cart])',
        rows: [{ label: 'words', values: [_, _, _] }],
        frames: [
          {
            hint: 'The helper starts with an empty row. The three words are added one by one.',
            board: [{ label: 'call', value: 'new(car, cat, cart)', tone: 'green' }],
          },
          {
            hint: 'addWord(car): the row is empty, so car’s spot is box 0.',
            values: [['car', _, _]],
            pointers: [ptr(0, 'spot', 'green')],
            board: [
              { label: 'call', value: 'addWord(car)', tone: 'green' },
              { label: 'spot', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'addWord(cat): peek box 0, car. car comes before cat, so cat’s spot is box 1.',
            values: [['car', 'cat', _]],
            pointers: [ptr(0, 'peek', 'purple'), ptr(1, 'spot', 'green')],
            board: [
              { label: 'call', value: 'addWord(cat)', tone: 'green' },
              { label: 'peek', value: 'car < cat', tone: 'purple' },
              { label: 'spot', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'addWord(cart): peek box 1, cat. c-a-t is after c-a-r-t (t comes after r): look left.',
            pointers: [ptr(1, 'peek', 'purple')],
            marks: [{ from: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'addWord(cart)', tone: 'green' },
              { label: 'peek', value: 'cat ≥ cart → left', tone: 'purple' },
            ],
          },
          {
            hint: 'Peek box 0, car: car comes before cart, look right. cart’s spot is box 1.',
            pointers: [ptr(0, 'peek', 'purple'), ptr(1, 'spot', 'green')],
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'addWord(cart)', tone: 'green' },
              { label: 'peek', value: 'car < cart → right', tone: 'purple' },
              { label: 'spot', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Make room: cat slides one box right, and cart drops into box 1.',
            values: [BOOK],
            pointers: [ptr(1, 'spot', 'green')],
            hops: [{ from: 1, to: 2, tone: 'orange', label: 'slide' }],
            board: [{ label: 'row', value: 'car, cart, cat', tone: 'orange' }],
            say: { text: 'the row is in ABC order after every add', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Halve the row',
      title: 'Halve the row, then look once',
      tone: 'blue',
      body: [
        'search halves the row to find the word’s spot, like opening a dictionary in the middle. **lo** is the first box still in play; **hi** is one past the last.',
        'Then it looks at the spot just once: does it hold exactly this word?',
      ],
      note: 'A peek at a word that is not before the target moves hi left; a word before it moves lo right.',
      scene: {
        kind: 'array',
        headline: 'Row: car, cart, cat',
        rows: [{ label: 'words', values: BOOK }],
        frames: [
          {
            hint: 'search(car): the spot is somewhere in boxes 0 to 2, or just past the end. lo = 0, hi = 3.',
            pointers: [ptr(0, 'lo', 'blue'), ptr(3, 'hi', 'orange')],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'call', value: 'search(car)', tone: 'blue' }],
          },
          {
            hint: 'Peek the middle, box 1: cart. cart is not before car, so the spot is box 1 or left.',
            pointers: [ptr(0, 'lo', 'blue'), ptr(1, 'mid', 'purple'), ptr(3, 'hi', 'orange')],
            marks: [{ from: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'call', value: 'search(car)', tone: 'blue' },
              { label: 'peek', value: 'cart ≥ car', tone: 'purple' },
            ],
            say: { text: 'not before → hi = 1', tone: 'orange' },
          },
          {
            hint: 'Peek box 0: car. Not before car either, so hi = 0. lo meets hi: the spot is box 0.',
            pointers: [ptr(0, 'lo', 'blue'), ptr(0, 'mid', 'purple'), ptr(1, 'hi', 'orange')],
            marks: [
              { from: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'call', value: 'search(car)', tone: 'blue' },
              { label: 'peek', value: 'car ≥ car', tone: 'purple' },
            ],
            say: { text: 'not before → hi = 0', tone: 'orange' },
          },
          {
            hint: 'Look at the spot, box 0: it says car, the very word. search(car) is true.',
            pointers: [ptr(0, 'spot', 'green')],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'search(car)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'search(ca): the same two peeks land on box 0. But box 0 says car, not ca: false.',
            pointers: [ptr(0, 'spot', 'red')],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'search(ca)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'ca only starts words — it is not one', tone: 'red' },
          },
          {
            hint: 'search(cab): cab is before car, so it lands on box 0 too. car is not cab: false.',
            pointers: [ptr(0, 'spot', 'red')],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'search(cab)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'make-room',
      label: 'Make room for cab',
      title: 'cab goes first, so everyone slides',
      tone: 'purple',
      body: [
        'addWord(cab) lands on box 0, which says car. So cab is new, and it belongs **in front of** every word.',
        'The row grows by one empty box (drawn faint until then), every word slides one box right to make room, and cab drops into box 0.',
      ],
      note: 'This sliding is the slow part of a sorted row: a word that goes first moves all the others.',
      scene: {
        kind: 'array',
        headline: 'addWord(cab)',
        rows: [{ label: 'words', values: [...BOOK, _] }],
        frames: [
          {
            hint: 'addWord(cab): peek cart, then car; neither is before cab. The spot is box 0.',
            pointers: [ptr(0, 'spot', 'green')],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'addWord(cab)', tone: 'green' },
              { label: 'spot', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Box 0 says car, not cab, so cab is new. append adds one empty box at the end.',
            pointers: [ptr(0, 'spot', 'green')],
            marks: [{ from: 3, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'addWord(cab)', tone: 'green' },
              { label: 'row', value: '4 boxes now', tone: 'orange' },
            ],
          },
          {
            hint: 'copy slides car, cart and cat one box right. Box 0 still says car for a moment.',
            values: [['car', 'car', 'cart', 'cat']],
            pointers: [ptr(0, 'spot', 'green')],
            hops: [
              { from: 0, to: 1, tone: 'orange' },
              { from: 1, to: 2, tone: 'orange' },
              { from: 2, to: 3, tone: 'orange' },
            ],
            board: [
              { label: 'call', value: 'addWord(cab)', tone: 'green' },
              { label: 'slid', value: '3 words', tone: 'orange' },
            ],
          },
          {
            hint: 'Write cab into box 0. The row is in ABC order again: cab, car, cart, cat.',
            values: [ALL],
            pointers: [ptr(0, 'spot', 'green')],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'row', value: 'cab car cart cat', tone: 'green' }],
          },
          {
            hint: 'search(cab): peeks cart, car, cab, and lands on box 0. It says cab: true!',
            pointers: [ptr(0, 'spot', 'green')],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'search(cab)', tone: 'blue' },
              { label: 'peeks', value: 'cart, car, cab' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'suggest',
      label: 'Read on',
      title: 'Land on the prefix, then read on',
      tone: 'pink',
      body: [
        'suggest lands on the prefix’s spot the same way. In ABC order, every word that starts with the prefix sits in one unbroken run from there.',
        'So it just **reads forward**, taking words while they start with the prefix, and stops at the limit, at a word that doesn’t fit, or at the end of the row.',
      ],
      note: 'No digging and no sorting: the row is already in ABC order.',
      scene: {
        kind: 'array',
        headline: 'Row: cab, car, cart, cat',
        rows: [{ label: 'words', values: ALL }],
        frames: [
          {
            hint: 'suggest(ca, 2): halve the row. Every word is at least ca, so the spot is box 0.',
            pointers: [ptr(0, 'spot', 'purple')],
            strip: { label: 'found', items: [] },
            board: [{ label: 'call', value: 'suggest(ca, 2)', tone: 'purple' }],
          },
          {
            hint: 'Box 0, cab, starts with ca: take it. 1 of 2.',
            pointers: [ptr(0, 'read', 'purple')],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            strip: { label: 'found', items: ['cab'] },
            board: [
              { label: 'call', value: 'suggest(ca, 2)', tone: 'purple' },
              { label: 'found', value: '1 of 2' },
            ],
          },
          {
            hint: 'Box 1, car, starts with ca: take it. That makes 2, the limit, so stop.',
            pointers: [ptr(1, 'read', 'purple')],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            strip: { label: 'found', items: ['cab', 'car'] },
            board: [
              { label: 'call', value: 'suggest(ca, 2)', tone: 'purple' },
              { label: 'found', value: '2 of 2' },
            ],
          },
          {
            hint: 'cart and cat are never even read. suggest(ca, 2) gives cab, car.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, to: 3, tone: 'faint', style: 'fill' },
            ],
            strip: { label: 'found', items: ['cab', 'car'] },
            board: [
              { label: 'call', value: 'suggest(ca, 2)', tone: 'purple' },
              { label: 'gives', value: 'cab, car', tone: 'pink' },
            ],
            say: { text: 'ABC order + a limit = stop early', tone: 'purple' },
          },
          {
            hint: 'suggest(c, 5): land on box 0, read all four words. The row ends before 5.',
            pointers: [ptr(4, 'end', 'orange')],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            strip: { label: 'found', items: ALL },
            board: [
              { label: 'call', value: 'suggest(c, 5)', tone: 'purple' },
              { label: 'gives', value: '4 words', tone: 'pink' },
            ],
            say: { text: 'only 4 words start with c — fewer than 5', tone: 'pink' },
          },
          {
            hint: 'suggest(d, 3): every word comes before d, so the spot is one past the end.',
            pointers: [ptr(4, 'spot', 'red')],
            marks: [{ from: 0, to: 3, tone: 'faint', style: 'cross' }],
            strip: { label: 'found', items: [] },
            board: [
              { label: 'call', value: 'suggest(d, 3)', tone: 'purple' },
              { label: 'gives', value: '[ ] empty', tone: 'red' },
            ],
            say: { text: 'nothing left to read → an empty list', tone: 'red' },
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
        'Four searches and three suggests, in the order they were pressed — the same answers as the letter tree.',
        'cab was false the first time and true the second, because addWord slid it into the row in between.',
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
      id: 'cost',
      label: 'Fast and slow',
      title: 'Quick to look up, slow to add',
      tone: 'orange',
      body: [
        'Halving is quick: a row of 100,000 words needs at most about 17 peeks, and each peek compares up to L letters.',
        'Adding is the catch. A new word that goes first slides **every** word one box right: cab moved 3 words, and in a 100,000-word row it could move all 100,000.',
      ],
      note: 'A sorted row suits a book that is read often and changed rarely.',
      scene: {
        kind: 'cards',
        headline: 'One row, two speeds',
        cards: [
          {
            title: 'Look a word up',
            lines: ['halve the row', '100,000 words: ~17 peeks', 'search and suggest'],
            value: 'fast',
            tone: 'green',
            icon: 'magnifier',
          },
          {
            title: 'Add a word',
            lines: ['slide later words right', 'a word that goes first', 'moves every other word'],
            value: 'slow',
            tone: 'red',
            icon: 'letters',
          },
        ],
        footer: 'The letter tree adds a word in O(L), with no sliding.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'words is the row, always in ABC order. sort.SearchStrings is the halving: it gives the spot, the first box whose word is not before the one asked for.',
        'addWord slides with append and copy. In the costs, N = words, L = word length, K = words suggested.',
      ],
      note: 'The same halving powers all three buttons; only what happens at the spot differs.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport (\n\t"sort"\n\t"strings"\n)\n\ntype dictionaryAndSpell struct {\n\twords []string\n}\n\nfunc newDictionaryAndSpell(words []string) *dictionaryAndSpell {\n\tdictionary := &dictionaryAndSpell{}\n\tfor _, word := range words {\n\t\tdictionary.addWord(word)\n\t}\n\treturn dictionary\n}\n\nfunc (d *dictionaryAndSpell) addWord(word string) {\n\tindex := sort.SearchStrings(d.words, word)\n\tif index < len(d.words) && d.words[index] == word {\n\t\treturn\n\t}\n\td.words = append(d.words, "")\n\tcopy(d.words[index+1:], d.words[index:])\n\td.words[index] = word\n}\n\nfunc (d *dictionaryAndSpell) search(word string) bool {\n\tindex := sort.SearchStrings(d.words, word)\n\treturn index < len(d.words) && d.words[index] == word\n}\n\nfunc (d *dictionaryAndSpell) suggest(prefix string, limit int) []string {\n\tif limit <= 0 {\n\t\treturn []string{}\n\t}\n\tindex := sort.SearchStrings(d.words, prefix)\n\tresult := make([]string, 0, limit)\n\tfor ; index < len(d.words) && strings.HasPrefix(d.words[index], prefix); index++ {\n\t\tresult = append(result, d.words[index])\n\t\tif len(result) == limit {\n\t\t\tbreak\n\t\t}\n\t}\n\treturn result\n}',
        notes: [
          {
            match: 'words []string',
            note: 'one row of words, in ABC order',
            tone: 'orange',
            role: 'setup',
            why: "A sorted row replaces the main way's letter tree: halving finds any spot, and prefixes sit together.",
          },
          {
            match: 'dictionary := &dictionaryAndSpell{}',
            note: 'an empty row to start',
            tone: 'orange',
            role: 'setup',
            why: 'Starting empty means every book word goes through addWord and lands in ABC order.',
          },
          {
            match: 'for _, word := range words {',
            note: 'start: add every word in the book',
            tone: 'teal',
            role: 'loop',
            why: 'car, cat, cart are added one by one, each sliding into its own ABC spot.',
          },
          {
            match: 'dictionary.addWord(word)',
            note: 'file this word',
            tone: 'teal',
            role: 'recurse',
            why: 'Reusing addWord means duplicates and ordering are handled in one place.',
          },
          {
            match: 'return dictionary',
            note: 'the helper, ready',
            tone: 'teal',
            role: 'result',
            why: 'The row is now car, cart, cat — sorted, no repeats.',
          },
          {
            match: 'index := sort.SearchStrings(d.words, word)',
            note: "halve the row: find the word's spot",
            tone: 'purple',
            role: 'lookup',
            why: 'Binary search gives the first box not before the word, in about log N peeks.',
          },
          {
            match: 'if index < len(d.words) && d.words[index] == word {',
            note: 'already there? keep just one',
            tone: 'red',
            role: 'guard',
            why: 'A word already in its spot must not be added twice.',
          },
          {
            match: 'return',
            note: 'nothing to add',
            tone: 'red',
            role: 'guard',
            why: 'Returning early skips the slide, so a repeat add is cheap.',
          },
          {
            match: 'd.words = append(d.words, "")',
            note: 'one more empty box at the end',
            tone: 'orange',
            role: 'push',
            why: 'The row grows by one box so later words have room to slide into.',
          },
          {
            match: 'copy(d.words[index+1:], d.words[index:])',
            note: 'slide the later words one box right',
            tone: 'orange',
            role: 'move',
            why: 'This slide is the cost of a sorted row: cab going first moved all 3 words, O(N).',
          },
          {
            match: 'd.words[index] = word',
            note: 'drop the new word into its spot',
            tone: 'green',
            role: 'store',
            why: 'The freed box sits exactly where ABC order needs the word, so the row stays sorted.',
          },
          {
            match: 'index := sort.SearchStrings(d.words, word)',
            note: 'search: halve to the spot',
            tone: 'blue',
            role: 'lookup',
            why: 'If the word is anywhere, ABC order says it must be in this one spot.',
          },
          {
            match: 'return index < len(d.words) && d.words[index] == word',
            note: 'true only if the spot holds the word',
            tone: 'blue',
            role: 'result',
            why: 'One look at the spot settles it: the word is there, or it is in no box at all.',
          },
          {
            match: 'if limit <= 0 {',
            note: 'asked for no words? give none',
            tone: 'red',
            role: 'guard',
            why: 'A limit of 0 would make the stop check below never fire, so it is answered up front.',
          },
          {
            match: 'return []string{}',
            note: 'gives: an empty list',
            tone: 'red',
            role: 'result',
            why: 'An empty list, not nil, is the expected answer for no suggestions.',
          },
          {
            match: 'index := sort.SearchStrings(d.words, prefix)',
            note: "land on the prefix's spot",
            tone: 'purple',
            role: 'lookup',
            why: 'Every word starting with the prefix comes at or after the prefix itself in ABC order.',
          },
          {
            match: 'result := make([]string, 0, limit)',
            note: 'room for up to limit words',
            tone: 'green',
            role: 'setup',
            why: 'The answer never holds more than limit words.',
          },
          {
            match:
              'for ; index < len(d.words) && strings.HasPrefix(d.words[index], prefix); index++ {',
            note: 'read on while words start with it',
            tone: 'pink',
            role: 'loop',
            why: "Prefix words form one unbroken run, so the first word that doesn't fit ends the search.",
          },
          {
            match: 'result = append(result, d.words[index])',
            note: 'take the word',
            tone: 'green',
            role: 'push',
            why: 'Words are read in row order, so suggestions come out already in ABC order.',
          },
          {
            match: 'if len(result) == limit {',
            note: 'got limit words? stop',
            tone: 'purple',
            role: 'compare',
            why: 'No need to read further once enough suggestions are collected.',
          },
          {
            match: 'break',
            note: 'stop reading',
            tone: 'purple',
            role: 'move',
            why: 'Leaves the loop early, so suggest costs only the words it returns.',
          },
          {
            match: 'return result',
            note: 'in ABC order, at most limit words',
            tone: 'pink',
            role: 'result',
            why: 'Same suggestions as the letter tree, found by reading forward from one spot.',
          },
        ],
        cost: {
          time: 'add: slide, O(N + L) · search: O(L log N) · suggest: + K·L',
          space: 'just the words themselves → O(total letters)',
        },
      },
    },
  ],
};

export default spec;
