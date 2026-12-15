import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference, host "tiny/"), run on the Go variant:
 *   encode(cats) → tiny/1 (counter 1), encode(dogs) → tiny/2 (counter 2),
 *   encode(cats) → tiny/1 (counter stays 2), decode(tiny/2) → dogs, true,
 *   encode(fish) → tiny/3 (counter 3), decode(tiny/9) → "", false.
 * Plain codes vs base 62 (from the same harness):
 *   9 → 9 / 9 · 62 → 62 / 10 · 1000 → 1000 / g8 · 1000000 → 1000000 / 4c92
 *   1000000000 → 10 digits / 15FTGg (6 symbols).
 * cats / dogs / fish stand for long pages like
 * https://pets.example/cats/sleeping-in-boxes/page-7 (50 characters); the story's
 * long URL has zero-width spaces after its slashes so it wraps on a phone.
 */

const _ = '';
const empty = [_, _, _, _];

const books: Omit<GridScene, 'frames'> = {
  kind: 'grid',
  headline: 'Book 1 (long → tiny) · Book 2 (tiny → long)',
  colLabels: ['long', 'tiny', 'tiny', 'long'],
  gaps: { cols: [1] },
  cells: [empty, empty, empty],
};

const cats = ['cats', '/1', '/1', 'cats'];
const dogs = ['dogs', '/2', '/2', 'dogs'];
const fish = ['fish', '/3', '/3', 'fish'];

/** A code written one symbol per box, left to right, in 7 boxes. */
const boxes = (code: string): SpecCell[] =>
  [...code.padEnd(7, ' ')].map((c) => (c === ' ' ? _ : c));

const spec: ScribbleSpec = {
  itemId: 'prep-design-tiny-url',
  solution: {
    approachId: 'decimal-counter-short-codes',
    label: 'Decimal counter short codes',
    file: 'variants/decimal-counter-short-codes.go',
  },
  title: 'Tiny URL with plain number codes',
  kicker: 'A ticket counter, two notebooks, and codes that are just 1, 2, 3…',
  steps: [
    {
      id: 'story',
      label: 'The link desk',
      title: 'Make long links tiny',
      tone: 'teal',
      body: [
        'Web addresses can be super long, like [[orange|https://​pets.example/​cats/​sleeping-in-boxes/​page-7]]. That’s 50 characters to read out or type!',
        'A link desk swaps it for a [[teal|tiny link]] like tiny/1. Anyone who opens the tiny link gets sent on to the long page.',
      ],
      note: 'tiny is the desk’s host: its own short web name. Every tiny link starts with it.',
      scene: {
        kind: 'story',
        headline: 'Long link in, tiny link out',
        props: [
          { icon: 'chain', label: 'Long link', sub: '50 characters', tone: 'orange' },
          { icon: 'robot', label: 'Link desk', sub: 'counter + 2 books', tone: 'purple' },
          { icon: 'ticket', label: 'Tiny link', sub: 'tiny/1', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'shorten', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint' },
        ],
        footer: 'This time the code is just the counter: tiny/1, tiny/2…',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Base 62, or plain numbers?',
      tone: 'pink',
      body: [
        'The main way also counts links 1, 2, 3… but writes each number with [[purple|62 symbols]] (0–9, a–z, A–Z), so the codes stay short.',
        'This way skips that step: the code is the counter number [[green|written the normal way]]. Simpler to build and to read out — but the codes grow longer as the counter climbs.',
      ],
      note: 'Both keep the same two notebooks. Only the spelling of the number changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spell link number 62',
        cards: [
          {
            title: 'Base-62 code',
            lines: ['counter → 62 symbols', 'link 62 → tiny/10', 'the main way'],
            value: 'shorter',
            tone: 'purple',
            icon: 'letters',
          },
          {
            title: 'Plain numbers',
            lines: ['the counter as it is', 'link 62 → tiny/62', 'no extra step'],
            value: 'simpler',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow plain numbers.',
      },
    },
    {
      id: 'two-books',
      label: 'Counter + 2 books',
      title: 'A counter and two notebooks',
      tone: 'green',
      body: [
        'The [[purple|counter]] is like a ticket roll: 1, 2, 3… Each brand-new long link takes the next number, and that number **is** its code: link 3 gets tiny/3.',
        '[[blue|Book 1]] goes long → tiny: “did we shorten this before?” [[green|Book 2]] goes tiny → long: “where does this tiny link go?” Each question is one look-up.',
      ],
      note: 'A counter never hands out the same number twice, so two links can never share a code.',
      scene: {
        kind: 'story',
        headline: 'Count up, write it both ways',
        props: [
          { icon: 'book', label: 'Book 1', sub: 'long → tiny', tone: 'blue' },
          { icon: 'ticket', label: 'Counter', sub: 'next number', tone: 'purple', badge: '1' },
          { icon: 'book', label: 'Book 2', sub: 'tiny → long', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'write', tone: 'blue' },
          { from: 1, to: 2, label: 'write', tone: 'green' },
        ],
        footer: 'encode reads Book 1 and writes both. decode reads Book 2.',
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Six button presses',
      tone: 'green',
      body: [
        'Left panel: [[blue|Book 1]] (long → tiny). Right panel: [[green|Book 2]] (tiny → long). We write cats for the long cats page, and /1 for tiny/1.',
        'Watch the [[purple|counter]] on the board: it only moves when a brand-new long link arrives — and its number becomes the code.',
      ],
      note: 'encode(cats) twice gives tiny/1 twice. Book 1 remembers, so the counter doesn’t move.',
      scene: {
        ...books,
        frames: [
          {
            hint: 'encode(cats): Book 1 has no cats. Counter 0 → 1. Write cats → /1 and /1 → cats.',
            values: [cats, empty, empty],
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, c2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'encode(cats)', tone: 'blue' },
              { label: 'gives', value: 'tiny/1', tone: 'blue' },
              { label: 'counter', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'encode(dogs): a new page. Counter 1 → 2, so its code is 2. Write it in both books.',
            values: [cats, dogs, empty],
            marks: [
              { r: 1, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, c2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'encode(dogs)', tone: 'blue' },
              { label: 'gives', value: 'tiny/2', tone: 'blue' },
              { label: 'counter', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'encode(cats) again: Book 1 already says cats → /1. Same tiny link; counter stays 2.',
            marks: [{ r: 0, c: 0, c2: 1, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'encode(cats)', tone: 'blue' },
              { label: 'gives', value: 'tiny/1', tone: 'blue' },
              { label: 'counter', value: '2', tone: 'purple' },
            ],
            say: { text: 'seen it before: same tiny link', tone: 'blue' },
          },
          {
            hint: 'decode(tiny/2): Book 2 says /2 → dogs. Off you go to the dogs page!',
            marks: [{ r: 1, c: 2, c2: 3, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'decode(tiny/2)', tone: 'green' },
              { label: 'gives', value: 'dogs page', tone: 'green' },
              { label: 'counter', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'encode(fish): a new page. Counter 2 → 3. Write fish → /3 and /3 → fish.',
            values: [cats, dogs, fish],
            marks: [
              { r: 2, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, c2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'encode(fish)', tone: 'blue' },
              { label: 'gives', value: 'tiny/3', tone: 'blue' },
              { label: 'counter', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'decode(tiny/9): Book 2 has no /9. The desk never gave it out, so: nothing.',
            marks: [{ r: 0, c: 2, r2: 2, c2: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'decode(tiny/9)', tone: 'green' },
              { label: 'gives', value: 'nothing', tone: 'red' },
              { label: 'counter', value: '3', tone: 'purple' },
            ],
            say: { text: 'unknown tiny link → nothing (found = false)', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answers',
      label: 'The answers',
      title: 'What the buttons said',
      tone: 'pink',
      body: [
        'Three new pages got tiny/1, tiny/2 and tiny/3. The second cats got its old link back. And tiny/9, never handed out, decoded to nothing.',
        'With only three links, plain numbers and base 62 spell every code the same way.',
      ],
      note: 'Answers: tiny/1, tiny/2, tiny/1, dogs page, tiny/3, nothing.',
      scene: {
        kind: 'array',
        headline: 'Each press and its answer',
        showIndex: false,
        rows: [
          { label: 'asked', values: ['cats', 'dogs', 'cats', '/2', 'fish', '/9'] },
          { label: 'answer', values: ['/1', '/2', '/1', 'dogs', '/3', '—'] },
        ],
        frames: [
          {
            hint: 'Blue: encode. Green: decode. Red: tiny/9 gave nothing. Ringed: cats, asked twice.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 5, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'encodes', value: '4', tone: 'blue' },
              { label: 'decodes', value: '2', tone: 'green' },
              { label: 'counter', value: '3', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'plain-codes',
      label: 'Bigger numbers',
      title: 'When the counter gets big',
      tone: 'purple',
      body: [
        'Plain numbers are easy to read: link 62 is tiny/62. Base 62 would spell it tiny/10, because after its 62nd symbol it rolls over, like a car’s mileage counter.',
        'Each extra plain digit buys 10 times more room; each base-62 symbol buys 62 times more. So as the counter climbs, plain codes slowly get longer.',
      ],
      note: 'Both rows name the same link number. One just uses more symbols to spell it.',
      scene: {
        kind: 'array',
        headline: 'One symbol per box',
        showIndex: false,
        rows: [
          { label: 'plain', values: boxes('9') },
          { label: 'base 62', values: boxes('9') },
        ],
        frames: [
          {
            hint: 'Link 9: both spell it 9 — one symbol each.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'link no.', value: '9' },
              { label: 'plain', value: 'tiny/9', tone: 'green' },
              { label: 'base 62', value: 'tiny/9', tone: 'purple' },
            ],
          },
          {
            hint: 'Link 62: plain says 62. Base 62 rolls over to 10 (1 × 62 + 0). Two symbols each.',
            values: [boxes('62'), boxes('10')],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'link no.', value: '62' },
              { label: 'plain', value: 'tiny/62', tone: 'green' },
              { label: 'base 62', value: 'tiny/10', tone: 'purple' },
            ],
          },
          {
            hint: 'Link 1,000: four plain digits, but only two base-62 symbols: g8.',
            values: [boxes('1000'), boxes('g8')],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'link no.', value: '1,000' },
              { label: 'plain', value: 'tiny/1000', tone: 'green' },
              { label: 'base 62', value: 'tiny/g8', tone: 'purple' },
            ],
          },
          {
            hint: 'Link 1,000,000: seven plain digits, four base-62 symbols.',
            values: [boxes('1000000'), boxes('4c92')],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 6, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'link no.', value: '1,000,000' },
              { label: 'plain', value: 'tiny/1000000', tone: 'green' },
              { label: 'base 62', value: 'tiny/4c92', tone: 'purple' },
            ],
            say: { text: 'same link, three more symbols', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'how-long',
      label: 'How long?',
      title: 'Still tiny next to 50 characters',
      tone: 'teal',
      body: [
        'A plain code gains one digit each time the counter gets 10 times bigger. A billion links still fit in [[teal|10 digits]] — tiny next to a 50-character web address.',
        'Base 62 squeezes that billion into 6 symbols. That is the whole trade: a simpler code, a few more characters.',
      ],
      note: 'Either way, each look-up in a book reads the link’s letters once.',
      scene: {
        kind: 'growth',
        headline: 'Longest plain code after this many links',
        rows: [
          { left: '9 links', right: '1 digit' },
          { left: '99 links', right: '2 digits' },
          { left: '1 million', right: '7 digits' },
          { left: '1 billion', right: '10 digits' },
        ],
        mood: 'happy',
        footer: 'Base 62 needs only 4 and 6 symbols for the last two.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'strconv.Itoa writes the counter as plain digits. toShort is Book 1, toLong is Book 2, and nextID is the counter.',
      ],
      note: 'No base-62 helper at all: the counter’s number is the code.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\ntype tinyUrl struct {\n\tnextID  int\n\ttoShort map[string]string\n\ttoLong  map[string]string\n\tbase    string\n}\n\nfunc newTinyUrl(host string) *tinyUrl {\n\treturn &tinyUrl{\n\t\ttoShort: map[string]string{},\n\t\ttoLong:  map[string]string{},\n\t\tbase:    strings.TrimRight(host, "/"),\n\t}\n}\n\nfunc (t *tinyUrl) encode(longURL string) string {\n\tif short, found := t.toShort[longURL]; found {\n\t\treturn short\n\t}\n\tt.nextID++\n\tshort := t.base + "/" + strconv.Itoa(t.nextID)\n\tt.toShort[longURL] = short\n\tt.toLong[short] = longURL\n\treturn short\n}\n\nfunc (t *tinyUrl) decode(shortURL string) (string, bool) {\n\tlongURL, found := t.toLong[shortURL]\n\treturn longURL, found\n}\n',
        notes: [
          {
            match: '"strconv"',
            note: 'turns a number into its digits',
            tone: 'green',
            role: 'setup',
            why: 'strconv.Itoa writes the counter the normal way, which is the whole code in this method.',
          },
          {
            match: 'nextID  int',
            note: 'the counter',
            tone: 'purple',
            role: 'setup',
            why: 'Counting up means no two links ever get the same code, so no clash checks are needed.',
          },
          {
            match: 'toShort map[string]string',
            note: 'Book 1: long → tiny',
            tone: 'blue',
            role: 'setup',
            why: 'Book 1 lets a link shortened before get its old tiny link back.',
          },
          {
            match: 'toLong  map[string]string',
            note: 'Book 2: tiny → long',
            tone: 'green',
            role: 'setup',
            why: 'Book 2 makes decode one look-up.',
          },
          {
            match: 'return &tinyUrl{',
            note: 'a new link desk',
            tone: 'purple',
            role: 'result',
            why: 'The counter starts at 0, so the first link gets 1.',
          },
          {
            match: 'toShort: map[string]string{},',
            note: 'Book 1 starts empty',
            tone: 'blue',
            role: 'setup',
            why: 'Nothing shortened yet.',
          },
          {
            match: 'toLong:  map[string]string{},',
            note: 'Book 2 starts empty',
            tone: 'green',
            role: 'setup',
            why: 'No tiny link points anywhere yet.',
          },
          {
            match: 'base:    strings.TrimRight(host, "/"),',
            note: 'the host, with any end / trimmed off',
            tone: 'teal',
            role: 'setup',
            why: 'Trimming stops a double slash when "/" and the number are added.',
          },
          {
            match: 'if short, found := t.toShort[longURL]; found {',
            note: 'shortened before? the same tiny link',
            tone: 'blue',
            role: 'lookup',
            why: 'The second cats link gets tiny/1 back instead of using up a new number.',
          },
          {
            match: 'return short',
            note: 'gives: the old tiny link',
            tone: 'blue',
            role: 'result',
            why: 'The counter does not move for a repeat.',
          },
          {
            match: 't.nextID++',
            note: 'counter clicks up: never repeats',
            tone: 'purple',
            role: 'update',
            why: 'Only brand-new long links take a number.',
          },
          {
            match: 'short := t.base + "/" + strconv.Itoa(t.nextID)',
            note: 'host + / + the counter in digits',
            tone: 'teal',
            role: 'setup',
            why: 'Plain digits skip the base-62 step: simpler, but a billion links need 10 digits, not 6.',
          },
          {
            match: 't.toShort[longURL] = short',
            note: 'write it in Book 1',
            tone: 'blue',
            role: 'store',
            why: 'Next time this long link comes, Book 1 answers.',
          },
          {
            match: 't.toLong[short] = longURL',
            note: 'write it in Book 2',
            tone: 'green',
            role: 'store',
            why: 'Opening the tiny link can now find the long page.',
          },
          {
            match: 'return short',
            note: 'gives: tiny/1, tiny/2…',
            tone: 'teal',
            role: 'result',
            why: 'The new tiny link for this page.',
          },
          {
            match: 'longURL, found := t.toLong[shortURL]',
            note: 'decode: one look in Book 2',
            tone: 'green',
            role: 'lookup',
            why: 'No maths to undo — the code is just a key in Book 2.',
          },
          {
            match: 'return longURL, found',
            note: 'the long page, or nothing',
            tone: 'green',
            role: 'result',
            why: 'tiny/9 was never handed out, so found is false.',
          },
        ],
        cost: {
          time: 'a book look-up or two, reading the link once → O(L)',
          space: 'every long link sits in both books → O(total letters)',
        },
      },
    },
  ],
};

export default spec;
