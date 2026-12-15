import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (catalog Python, host "tiny/"): encode(cats) → tiny/1,
 * encode(dogs) → tiny/2, encode(cats) → tiny/1 (counter stays 2),
 * decode(tiny/2) → dogs, encode(fish) → tiny/3, decode(tiny/9) → nothing.
 * cats / dogs / fish stand for long pages like
 * https://pets.example/cats/sleeping-in-boxes/page-7 (50 characters).
 * Base 62: 9 → 9, 10 → a, 35 → z, 36 → A, 61 → Z, 62 → 10, 125 → 21.
 * The story's long URL has \u200b (zero-width spaces) after its slashes, so
 * it wraps on a phone instead of running off the page.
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

const spec: ScribbleSpec = {
  itemId: 'prep-design-tiny-url',
  title: 'How Tiny URL works',
  kicker: 'Long web addresses, a ticket counter, and two notebooks that point both ways',
  steps: [
    {
      id: 'story',
      label: 'The link desk',
      title: 'Make long links tiny',
      tone: 'teal',
      body: [
        'Web addresses can be super long, like [[orange|https://\u200bpets.example/\u200bcats/\u200bsleeping-in-boxes/\u200bpage-7]]. That’s 50 characters to read out or type!',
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
        footer: 'Same long link again? Hand back the same tiny link.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'Shorten it, look it up',
      tone: 'blue',
      body: [
        '[[blue|encode(longUrl)]] answers a tiny link for a long one. If that long link was shortened before, it answers the **same** tiny link again.',
        '[[green|decode(shortUrl)]] answers the long link behind a tiny link, or nothing if the desk never handed that tiny link out.',
      ],
      note: 'In Go, decode also answers ok = false when it finds nothing.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the desk answers',
        cards: [
          {
            title: 'encode(longUrl)',
            lines: ['long link in', 'tiny link out', 'seen it? the same one'],
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'decode(shortUrl)',
            lines: ['tiny link in', 'long link out', 'never made? nothing'],
            tone: 'green',
            icon: 'magnifier',
          },
        ],
        footer: 'Both must be instant, even after a billion links.',
      },
    },
    {
      id: 'easy-ideas',
      label: 'Easy ideas',
      title: 'Use the first few letters?',
      tone: 'pink',
      body: [
        'Idea 1: build the tiny link from the long link’s first letters. But almost every web address starts with [[red|https://]], so they’d all get the same tiny link!',
        'Idea 2: keep one notebook, tiny → long. decode is fast, but to check “did we shorten this before?” encode must read [[orange|every line]].',
      ],
      note: 'A counter never hands out the same number twice, so tiny links never clash.',
      scene: {
        kind: 'cards',
        headline: 'Which idea is safe and fast?',
        cards: [
          {
            title: 'First letters',
            lines: ['every link starts', 'with https://', 'all the same!'],
            value: 'clash',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'One notebook',
            lines: ['tiny → long only', 'seen this page?', 'read every line'],
            value: 'slow',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Two books',
            lines: ['counter: 1, 2, 3…', 'never repeats', 'a book each way'],
            value: 'instant',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'A counter plus a notebook for each direction.',
      },
    },
    {
      id: 'two-books',
      label: 'Counter + 2 books',
      title: 'A counter and two notebooks',
      tone: 'green',
      body: [
        'The [[purple|counter]] is like a ticket roll: 1, 2, 3… Each brand-new long link takes the next number, so no two links ever share one.',
        '[[blue|Book 1]] goes long → tiny: “did we shorten this before?” [[green|Book 2]] goes tiny → long: “where does this tiny link go?” Each question is one look-up.',
      ],
      note: 'Two books cost a little extra paper, and buy instant answers both ways.',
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
        'Watch the [[purple|counter]] on the board: it only moves when a brand-new long link arrives.',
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
            hint: 'encode(dogs): a new page. Counter 1 → 2. Write it in both books.',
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
            say: { text: 'unknown tiny link → nothing (ok = false)', tone: 'red' },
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
      id: 'base-62',
      label: 'Counting with 62',
      title: 'Why tiny links stay tiny',
      tone: 'purple',
      body: [
        'The counter number becomes the code. But we don’t write it with only 10 digits. We use [[purple|62 symbols]]: 0–9, then a–z, then A–Z.',
        'After 9 comes a, after z comes A, and after Z (that’s 61) comes 10, like a car’s mileage counter rolling over. Here 10 means 1 × 62 + 0 = 62.',
      ],
      note: 'This is called **base 62**, the way normal counting is base 10.',
      scene: {
        kind: 'array',
        headline: 'Link number → code',
        showIndex: false,
        rows: [
          { label: 'link no.', values: [9] },
          { label: 'code', values: [_, '9'] },
        ],
        frames: [
          {
            hint: 'Link number 9 → code 9. The digits 0–9 work as normal.',
            board: [
              { label: 'link no.', value: '9' },
              { label: 'tiny link', value: 'tiny/9', tone: 'purple' },
            ],
          },
          {
            hint: 'Link number 10 → code a. No second place needed yet: a is symbol number 10.',
            values: [[10], [_, 'a']],
            board: [
              { label: 'link no.', value: '10' },
              { label: 'tiny link', value: 'tiny/a', tone: 'purple' },
            ],
          },
          {
            hint: 'Link number 35 → code z, the last small letter.',
            values: [[35], [_, 'z']],
            board: [
              { label: 'link no.', value: '35' },
              { label: 'tiny link', value: 'tiny/z', tone: 'purple' },
            ],
          },
          {
            hint: 'Link number 36 → code A. After the small letters come the capitals.',
            values: [[36], [_, 'A']],
            board: [
              { label: 'link no.', value: '36' },
              { label: 'tiny link', value: 'tiny/A', tone: 'purple' },
            ],
          },
          {
            hint: 'Link number 61 → code Z, the last of the 62 symbols (0 counts as one).',
            values: [[61], [_, 'Z']],
            board: [
              { label: 'link no.', value: '61' },
              { label: 'tiny link', value: 'tiny/Z', tone: 'purple' },
            ],
          },
          {
            hint: 'Link number 62: out of symbols, so roll over. Code 10 means 1 × 62 + 0.',
            values: [[62], ['1', '0']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'link no.', value: '62' },
              { label: 'tiny link', value: 'tiny/10', tone: 'purple' },
            ],
          },
          {
            hint: 'Link number 125: 125 ÷ 62 = 2, left over 1. So the code is 21 (2 × 62 + 1).',
            values: [[125], ['2', '1']],
            marks: [{ row: 1, from: 0, to: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'link no.', value: '125' },
              { label: 'tiny link', value: 'tiny/21', tone: 'purple' },
            ],
            say: { text: 'three digits in base 10, two symbols in base 62', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'how-tiny',
      label: 'How tiny?',
      title: 'Six symbols, billions of links',
      tone: 'teal',
      body: [
        'Each extra place multiplies the room by 62. With digits 0–9 only, six places reach only a million.',
        'With 62 symbols, six places count past [[teal|56 billion]]. That’s about 7 tiny links for every person on Earth.',
      ],
      note: '62 × 62 = 3,844. Times 62 four more times: 56,800,235,584.',
      scene: {
        kind: 'growth',
        headline: 'How many links fit?',
        rows: [
          { left: '1 symbol', right: '62 links' },
          { left: '2 symbols', right: '3,844 links' },
          { left: '3 symbols', right: '238,328 links' },
          { left: '6 symbols', right: '56.8 billion links' },
        ],
        mood: 'happy',
        footer: 'Six places of 0–9 give only 1 million codes.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'tinyUrlEncodeID writes the counter in base 62. toShort is Book 1, toLong is Book 2, and nextID is the counter.',
      ],
      note: 'The loop finds the leftovers from the last place first, so it flips them at the end.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc tinyUrlEncodeID(id int) string {\n\tconst digits = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"\n\tif id == 0 {\n\t\treturn string(digits[0])\n\t}\n\tvar out []byte\n\tfor id > 0 {\n\t\tout = append(out, digits[id%62])\n\t\tid /= 62\n\t}\n\tfor l, r := 0, len(out)-1; l < r; l, r = l+1, r-1 {\n\t\tout[l], out[r] = out[r], out[l]\n\t}\n\treturn string(out)\n}\n\ntype tinyUrl struct {\n\tnextID  int\n\ttoShort map[string]string\n\ttoLong  map[string]string\n\tbase    string\n}\n\nfunc newTinyUrl(host string) *tinyUrl {\n\treturn &tinyUrl{\n\t\ttoShort: map[string]string{},\n\t\ttoLong:  map[string]string{},\n\t\tbase:    strings.TrimRight(host, "/"),\n\t}\n}\n\nfunc (t *tinyUrl) encode(longURL string) string {\n\tif short, ok := t.toShort[longURL]; ok {\n\t\treturn short\n\t}\n\tt.nextID++\n\tshort := t.base + "/" + tinyUrlEncodeID(t.nextID)\n\tt.toShort[longURL] = short\n\tt.toLong[short] = longURL\n\treturn short\n}\n\nfunc (t *tinyUrl) decode(shortURL string) (string, bool) {\n\tlongURL, ok := t.toLong[shortURL]\n\treturn longURL, ok\n}\n',
        notes: [
          {
            match: 'const digits =',
            note: '62 symbols: 0–9, a–z, then A–Z',
            tone: 'purple',
            role: 'setup',
            why: '62 symbols per place, not 10, is what keeps the codes so short.',
          },
          {
            match: 'if id == 0 {',
            note: 'link 0 would be “0” (the counter starts at 1)',
            tone: 'purple',
            role: 'guard',
            why: 'The loop below never runs for 0, so it needs its own answer.',
          },
          {
            match: 'return string(digits[0])',
            note: 'the code “0”',
            tone: 'purple',
            role: 'result',
            why: 'Never reached here because the first link is 1, but it keeps the helper safe.',
          },
          {
            match: 'var out []byte',
            note: 'symbols of the code, built up',
            tone: 'purple',
            role: 'setup',
            why: 'Symbols come out lowest place first, so we collect them before flipping.',
          },
          {
            match: 'for id > 0 {',
            note: 'until nothing is left',
            tone: 'purple',
            role: 'loop',
            why: 'Each round makes one place of the code, like ones then tens.',
          },
          {
            match: 'out = append(out, digits[id%62])',
            note: 'leftover after ÷ 62 → one symbol',
            tone: 'purple',
            role: 'push',
            why: '125 ÷ 62 leaves 1, so the last symbol is 1.',
          },
          {
            match: 'id /= 62',
            note: 'move on to the next place, like tens',
            tone: 'purple',
            role: 'update',
            why: '125 becomes 2, which makes the front symbol 2: code 21.',
          },
          {
            match: 'for l, r := 0, len(out)-1; l < r; l, r = l+1, r-1 {',
            note: 'two fingers from both ends',
            tone: 'purple',
            role: 'loop',
            why: 'Swapping from both ends to the middle flips the list in place.',
          },
          {
            match: 'out[l], out[r] = out[r], out[l]',
            note: 'leftovers came out backwards: flip',
            tone: 'purple',
            role: 'move',
            why: '1 then 2 must read 21, biggest place first.',
          },
          {
            match: 'return string(out)',
            note: 'the short code',
            tone: 'purple',
            role: 'result',
            why: 'Link 3 gives code 3, so fish becomes tiny/3.',
          },
          {
            match: 'nextID  int',
            note: 'the counter',
            tone: 'purple',
            role: 'setup',
            why: 'A counter that only goes up never hands out the same code twice.',
          },
          {
            match: 'toShort map[string]string',
            note: 'Book 1: long → tiny',
            tone: 'blue',
            role: 'setup',
            why: 'Asking for cats twice gives the same tiny/1 instead of wasting a number.',
          },
          {
            match: 'toLong  map[string]string',
            note: 'Book 2: tiny → long',
            tone: 'green',
            role: 'setup',
            why: 'decode is one look in this book.',
          },
          {
            match: 'return &tinyUrl{',
            note: 'counter 0, two empty books',
            tone: 'teal',
            role: 'result',
            why: 'The first encode clicks the counter to 1.',
          },
          {
            match: 'toShort: map[string]string{}',
            note: 'an empty Book 1',
            tone: 'blue',
            role: 'setup',
            why: 'Maps must be made before writing in them.',
          },
          {
            match: 'toLong:  map[string]string{}',
            note: 'an empty Book 2',
            tone: 'green',
            role: 'setup',
            why: 'Same for the decode book.',
          },
          {
            match: 'base:    strings.TrimRight(host, "/")',
            note: 'the host, with any end / trimmed off',
            tone: 'teal',
            role: 'setup',
            why: 'We add our own "/" later, so "tiny/" must not make "tiny//1".',
          },
          {
            match: 'if short, ok := t.toShort[longURL]; ok {',
            note: 'shortened before? the same tiny link',
            tone: 'blue',
            role: 'guard',
            why: 'cats asked twice gives tiny/1 both times; the counter stays 2.',
          },
          {
            match: 'return short',
            note: 'hand back the old tiny link',
            tone: 'blue',
            role: 'result',
            why: 'No new number is used.',
          },
          {
            match: 't.nextID++',
            note: 'counter clicks up: never repeats',
            tone: 'purple',
            role: 'update',
            why: 'dogs gets 2, fish gets 3 — each page its own number.',
          },
          {
            match: 'short := t.base + "/" + tinyUrlEncodeID(t.nextID)',
            note: 'host + / + code',
            tone: 'teal',
            role: 'setup',
            why: 'The number becomes a base-62 code, so even huge counts stay a few symbols.',
          },
          {
            match: 't.toShort[longURL] = short',
            note: 'write it in Book 1',
            tone: 'blue',
            role: 'store',
            why: 'So the same long page gets the same tiny link next time.',
          },
          {
            match: 't.toLong[short] = longURL',
            note: 'write it in Book 2',
            tone: 'green',
            role: 'store',
            why: 'So decode can find the long page.',
          },
          {
            match: 'return short',
            note: 'the new tiny link',
            tone: 'teal',
            role: 'result',
            why: 'encode(fish) gives tiny/3.',
          },
          {
            match: 'longURL, ok := t.toLong[shortURL]',
            note: 'decode: one look in Book 2',
            tone: 'green',
            role: 'lookup',
            why: 'tiny/2 → dogs; tiny/9 was never given out, so it is missing.',
          },
          {
            match: 'return longURL, ok',
            note: 'the long page, and if it was found',
            tone: 'green',
            role: 'result',
            why: 'ok is false for tiny/9: nothing to open.',
          },
        ],
        cost: {
          time: 'each call: a map look-up or two → O(1)',
          space: 'every long link sits in both books → O(urls)',
        },
      },
    },
  ],
};

export default spec;
