import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): capacity 2, then put(1,10) put(2,20) get(1) put(3,30)
 * get(2) put(4,40) get(1) get(3) get(4) → gets answer 10, -1, -1, 30, 40.
 * Trace of variants/timestamp-eviction-scan.go (instrumented), book:pages@stamp:
 *   put(1,10) clock 1: 1:10@1 · put(2,20) clock 2: 1:10@1 2:20@2
 *   get(1)=10 clock 3: 1:10@3 2:20@2
 *   put(3,30) clock 4, full → scan stamps {3, 2} → evict 2: 1:10@3 3:30@4
 *   get(2)=-1 (clock stays 4)
 *   put(4,40) clock 5, full → scan stamps {3, 4} → evict 1: 3:30@4 4:40@5
 *   get(1)=-1 · get(3)=30 clock 6: 3:30@6 · get(4)=40 clock 7: 4:40@7
 * The map has no order, so the drawing gives each book number its own column (1–4).
 */

const _ = '';
const books = [1, 2, 3, 4];

const deskRows: ArrayScene['rows'] = [
  { label: 'book', values: books },
  { label: 'pages', values: [_, _, _, _] },
  { label: 'stamp', values: [_, _, _, _] },
];

const spec: ScribbleSpec = {
  itemId: 'lru-cache-core',
  solution: {
    approachId: 'timestamp-eviction-scan',
    label: 'Timestamp eviction scan',
    file: 'variants/timestamp-eviction-scan.go',
  },
  title: 'LRU cache with time stamps',
  kicker: 'Stamp each book with the time it was used; send back the oldest stamp',
  steps: [
    {
      id: 'story',
      label: 'The tiny desk',
      title: 'A desk that fits two books',
      tone: 'teal',
      body: [
        'Your desk only fits [[teal|2 books]]. Every other book lives in the library, which is far away and slow to visit.',
        'Each book has a number (its **key**) and a page count (its **value**). When the desk is full and a new book comes, one book must go back. Which one?',
      ],
      note: 'A cache is exactly this: a small, fast place for the things you use most.',
      scene: {
        kind: 'story',
        headline: 'Room for only 2 books',
        props: [
          { icon: 'person', label: 'You', sub: 'read and bring', tone: 'pink' },
          { icon: 'shelf', label: 'Desk', sub: 'fits 2 books', tone: 'teal', badge: '2' },
          { icon: 'building', label: 'Library', sub: 'far and slow', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'grab, fast', tone: 'faint' },
          { from: 1, to: 2, label: 'send back', tone: 'faint', dashed: true },
        ],
        footer: 'This time: stamp each book with the time you used it.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The desk has two buttons',
      tone: 'blue',
      body: [
        '[[blue|get(key)]] asks: is book number key on the desk? Yes → tell me its pages. No → answer −1.',
        '[[green|put(key, value)]] brings a book to the desk (or fixes its pages if it is already there). If the desk is full, the book used **longest ago** goes back first.',
      ],
      note: 'Both buttons **use** the book they touch. Remember that — it decides who goes back.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the desk answers',
        cards: [
          {
            title: 'get(key)',
            lines: ['is book key here?', 'yes: say its pages', 'no: say −1'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'put(key, val)',
            lines: ['bring the book in', 'or fix its pages', 'full? one goes back'],
            tone: 'green',
            icon: 'box',
          },
        ],
        footer: 'Here get is instant; a put on a full desk checks every book.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A line of books, or time stamps?',
      tone: 'pink',
      body: [
        'The main way keeps a map plus a **line** of books holding hands, newest at the front — so the oldest always waits at the back, found in one step.',
        'This way is much simpler: a [[purple|clock]] ticks each time a book is used, and that book gets the new time as its **stamp**. When a full desk needs room, read [[orange|every stamp]] and send back the smallest.',
      ],
      note: 'No line to keep in order — but making room means looking at every book on the desk.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know who is oldest',
        cards: [
          {
            title: 'Map + line',
            lines: ['map finds the book', 'line keeps the order', 'oldest at the back'],
            value: 'O(1) put',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Time stamps',
            lines: ['clock ticks per use', 'stamp the used book', 'full? find oldest stamp'],
            value: 'O(C) put',
            tone: 'purple',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the stamps. C = how many books fit.',
      },
    },
    {
      id: 'stamps',
      label: 'The stamps',
      title: 'Smallest stamp = used longest ago',
      tone: 'purple',
      body: [
        'Every press that **uses** a book ticks the clock one step, and the clock’s new time is written on that book: its [[purple|stamp]].',
        'A bigger stamp means used more recently. So the least recently used book is simply the one with the [[orange|smallest stamp]].',
      ],
      note: 'Each book number gets its own column here; a blank column means that book is in the library.',
      scene: {
        kind: 'array',
        headline: 'Bigger stamp = used more recently',
        showIndex: false,
        rows: [
          { label: 'book', values: books },
          { label: 'pages', values: [10, 20, _, _] },
          { label: 'stamp', values: [3, 2, _, _] },
        ],
        frames: [
          {
            hint: 'After put(1, 10), put(2, 20), get(1): the clock reads 3. Book 1 has stamp 3, book 2 has 2.',
            marks: [{ row: 2, from: 0, to: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'clock', value: '3', tone: 'purple' },
              { label: 'desk', value: '2 of 2 — full', tone: 'teal' },
            ],
          },
          {
            hint: 'Book 2’s stamp, 2, is the smallest — so book 2 is the one to send back next.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'clock', value: '3', tone: 'purple' },
              { label: 'oldest', value: 'book 2 (stamp 2)', tone: 'orange' },
            ],
            say: { text: 'to find it, read every stamp on the desk', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Nine button presses',
      tone: 'green',
      body: [
        'The desk fits 2. Each column is one book number: its **pages** and its [[purple|stamp]]. Watch the clock tick with every use.',
        'When a put meets a full desk, it reads [[orange|every stamp]] and sends back the smallest.',
      ],
      note: 'A get that misses uses no book, so the clock does not tick.',
      scene: {
        kind: 'array',
        headline: 'Capacity 2',
        showIndex: false,
        rows: deskRows,
        frames: [
          {
            hint: 'An empty desk. The clock starts at 0.',
            board: [
              { label: 'clock', value: '0', tone: 'purple' },
              { label: 'desk', value: '0 of 2', tone: 'teal' },
            ],
          },
          {
            hint: 'put(1, 10): the clock ticks to 1. Book 1 comes in with 10 pages and stamp 1.',
            values: [books, [10, _, _, _], [1, _, _, _]],
            marks: [{ row: 2, from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'put(1, 10)', tone: 'green' },
              { label: 'clock', value: '1', tone: 'purple' },
              { label: 'desk', value: '1 of 2', tone: 'teal' },
            ],
          },
          {
            hint: 'put(2, 20): clock 2. Book 2 comes in with stamp 2. The desk is full.',
            values: [books, [10, 20, _, _], [1, 2, _, _]],
            marks: [{ row: 2, from: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'put(2, 20)', tone: 'green' },
              { label: 'clock', value: '2', tone: 'purple' },
              { label: 'desk', value: '2 of 2 — full', tone: 'teal' },
            ],
          },
          {
            hint: 'get(1): book 1 is here → 10 pages. Using it ticks the clock to 3: its new stamp.',
            values: [books, [10, 20, _, _], [3, 2, _, _]],
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get(1)', tone: 'blue' },
              { label: 'gives', value: '10', tone: 'pink' },
              { label: 'clock', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'put(3, 30): clock 4, but the desk is full. Read every stamp: 3 and 2. Smallest: book 2.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'put(3, 30)', tone: 'green' },
              { label: 'clock', value: '4', tone: 'purple' },
              { label: 'looks', value: '2', tone: 'orange' },
              { label: 'oldest', value: 'book 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Book 2 goes back to the library. Book 3 comes in with 30 pages and stamp 4.',
            values: [books, [10, _, 30, _], [3, _, 4, _]],
            marks: [{ row: 2, from: 2, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'put(3, 30)', tone: 'green' },
              { label: 'clock', value: '4', tone: 'purple' },
              { label: 'sent back', value: 'book 2', tone: 'orange' },
            ],
            say: { text: 'bye, book 2 — it had the smallest stamp', tone: 'orange' },
          },
          {
            hint: 'get(2): book 2 is not on the desk → −1. No book was used, so the clock stays at 4.',
            marks: [{ row: 0, from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(2)', tone: 'blue' },
              { label: 'gives', value: '−1', tone: 'red' },
              { label: 'clock', value: '4', tone: 'purple' },
            ],
          },
          {
            hint: 'put(4, 40): clock 5, desk full again. Stamps 3 and 4: the smallest is book 1’s.',
            marks: [
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'put(4, 40)', tone: 'green' },
              { label: 'clock', value: '5', tone: 'purple' },
              { label: 'looks', value: '2', tone: 'orange' },
              { label: 'oldest', value: 'book 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Book 1 goes back. Book 4 comes in with 40 pages and stamp 5.',
            values: [books, [_, _, 30, 40], [_, _, 4, 5]],
            marks: [{ row: 2, from: 3, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'put(4, 40)', tone: 'green' },
              { label: 'clock', value: '5', tone: 'purple' },
              { label: 'sent back', value: 'book 1', tone: 'orange' },
            ],
          },
          {
            hint: 'get(1): book 1 is in the library now → −1. The clock stays at 5.',
            marks: [{ row: 0, from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(1)', tone: 'blue' },
              { label: 'gives', value: '−1', tone: 'red' },
              { label: 'clock', value: '5', tone: 'purple' },
            ],
          },
          {
            hint: 'get(3): found → 30 pages. Clock 6: book 3’s stamp goes from 4 to 6.',
            values: [books, [_, _, 30, 40], [_, _, 6, 5]],
            marks: [
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get(3)', tone: 'blue' },
              { label: 'gives', value: '30', tone: 'pink' },
              { label: 'clock', value: '6', tone: 'purple' },
            ],
          },
          {
            hint: 'get(4): found → 40 pages. Clock 7: book 4’s stamp goes from 5 to 7.',
            values: [books, [_, _, 30, 40], [_, _, 6, 7]],
            marks: [
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get(4)', tone: 'blue' },
              { label: 'gives', value: '40', tone: 'pink' },
              { label: 'clock', value: '7', tone: 'purple' },
            ],
            say: { text: 'the gets said: 10, −1, −1, 30, 40', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the get button said',
      tone: 'pink',
      body: [
        'Five gets, five answers — exactly what the map-and-line desk says. Books 1, 3 and 4 were on the desk when asked; books 2 and 1 had already gone back.',
        'Book 1 was found the first time and gone the second: by then its stamp, 3, was the smallest.',
      ],
      note: 'Answers: 10, −1, −1, 30, 40. Two full-desk puts each read 2 stamps.',
      scene: {
        kind: 'array',
        headline: 'Each get and its answer',
        showIndex: false,
        rows: [
          { label: 'get', values: [1, 2, 1, 3, 4] },
          { label: 'answer', values: [10, -1, -1, 30, 40] },
        ],
        frames: [
          {
            hint: 'Green: the book was on the desk. Red: it had been sent back.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'found', value: '3 times', tone: 'green' },
              { label: 'missed', value: '2 times', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'Making room reads every stamp',
      tone: 'orange',
      body: [
        'On our 2-book desk, finding the smallest stamp is 2 looks — nothing. But a cache can hold millions of things, and then **every** put into a full cache reads every stamp.',
        'get stays one look either way. The main way’s line makes put one step too, which is why it is the usual choice.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Stamps read when a full desk takes a book',
        rows: [
          { left: '2 books', right: '2 looks' },
          { left: '1,000 books', right: '1,000 looks' },
          { left: '1 million', right: '1 million looks' },
        ],
        mood: 'worried',
        footer: 'Map + line: the oldest is at the back, one look.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'entries is the desk: book number → pages and stamp. clock ticks on every use. Put’s loop over entries is the “read every stamp” scan.',
      ],
      note: 'The clock only grows, so no two books ever share a stamp.',
      scene: {
        kind: 'code',
        code: 'type cacheEntry struct {\n\tvalue int\n\tused  int\n}\n\ntype LRUCache struct {\n\tcapacity int\n\tclock    int\n\tentries  map[int]cacheEntry\n}\n\nfunc Constructor(capacity int) LRUCache {\n\treturn LRUCache{capacity: capacity, entries: map[int]cacheEntry{}}\n}\n\nfunc (c *LRUCache) Get(key int) int {\n\tentry, found := c.entries[key]\n\tif !found {\n\t\treturn -1\n\t}\n\tc.clock++\n\tentry.used = c.clock\n\tc.entries[key] = entry\n\treturn entry.value\n}\n\nfunc (c *LRUCache) Put(key int, value int) {\n\tif c.capacity == 0 {\n\t\treturn\n\t}\n\tc.clock++\n\tif entry, found := c.entries[key]; found {\n\t\tentry.value = value\n\t\tentry.used = c.clock\n\t\tc.entries[key] = entry\n\t\treturn\n\t}\n\tif len(c.entries) == c.capacity {\n\t\toldestKey := 0\n\t\toldestUse := c.clock\n\t\tfor candidate, entry := range c.entries {\n\t\t\tif entry.used < oldestUse {\n\t\t\t\toldestKey = candidate\n\t\t\t\toldestUse = entry.used\n\t\t\t}\n\t\t}\n\t\tdelete(c.entries, oldestKey)\n\t}\n\tc.entries[key] = cacheEntry{value: value, used: c.clock}\n}\n',
        notes: [
          {
            match: 'used  int',
            note: 'the stamp: when it was last used',
            tone: 'purple',
            role: 'setup',
            why: "One number per book replaces the main way's whole line of holding hands: a bigger stamp simply means used more recently.",
          },
          {
            match: 'clock    int',
            note: 'ticks once per use',
            tone: 'purple',
            role: 'setup',
            why: 'A single counter that only grows hands out stamps that never tie, so the smallest stamp is always exactly one book.',
          },
          {
            match: 'entries  map[int]cacheEntry',
            note: 'book number → pages + stamp',
            tone: 'teal',
            role: 'setup',
            why: 'The map finds any book in one look, so get stays fast — only making room has to read all stamps.',
          },
          {
            match: 'return LRUCache{',
            note: 'an empty desk, the clock at 0',
            tone: 'teal',
            role: 'result',
            why: 'A new desk holds no books and no line; the clock starts at zero and the first use stamps 1.',
          },
          {
            match: 'entry, found := c.entries[key]',
            note: 'look for the book on the desk',
            tone: 'teal',
            role: 'lookup',
            why: 'One map look answers get, just like the main way — no stamp reading is needed to find a book.',
          },
          {
            match: 'if !found {',
            note: 'not on the desk: −1',
            tone: 'red',
            role: 'guard',
            why: 'A book that already went back (like book 2) cannot be read, and the rules say to answer −1.',
          },
          {
            match: 'return -1',
            note: 'gives: −1',
            tone: 'red',
            role: 'result',
            why: 'Missing books are answered before the clock ticks, so a miss never counts as a use.',
          },
          {
            match: 'c.clock++',
            note: 'tick: this get is a use',
            tone: 'purple',
            role: 'update',
            why: 'Reading a book counts as using it, so time moves one step before the book is restamped.',
          },
          {
            match: 'entry.used = c.clock',
            note: 'a found book gets a fresh stamp',
            tone: 'pink',
            role: 'update',
            why: 'The newest stamp marks this book as just used, which saves it from being the next one sent back.',
          },
          {
            match: 'c.entries[key] = entry',
            note: 'write the fresh stamp back',
            tone: 'pink',
            role: 'store',
            why: 'Go maps hand out copies, so the restamped entry must be saved again or the new stamp is lost.',
          },
          {
            match: 'return entry.value',
            note: "gives: the book's pages",
            tone: 'green',
            role: 'result',
            why: 'A hit answers with the page count, same as the main way — the only extra work was one new stamp.',
          },
          {
            match: 'if c.capacity == 0 {',
            note: 'a desk with no room keeps nothing',
            tone: 'red',
            role: 'guard',
            why: 'With zero room there is no oldest book to send back, so the put is simply ignored.',
          },
          {
            match: 'return',
            note: 'nothing to store',
            tone: 'red',
            role: 'guard',
            why: "Stopping here also keeps the full-desk scan below from looking for an oldest book that doesn't exist.",
          },
          {
            match: 'c.clock++',
            note: 'tick: this put is a use',
            tone: 'purple',
            role: 'update',
            why: 'Every put uses a book, so it ticks the clock once — the same clock reading serves either branch below.',
          },
          {
            match: 'if entry, found := c.entries[key]; found {',
            note: 'book already on the desk?',
            tone: 'green',
            role: 'branch',
            why: 'A book already on the desk needs no room made: only its pages and stamp change.',
          },
          {
            match: 'entry.value = value',
            note: 'already here: fix pages, restamp',
            tone: 'green',
            role: 'update',
            why: 'put on a known key overwrites its pages, as the rules ask.',
          },
          {
            match: 'entry.used = c.clock',
            note: 'it was just used: newest stamp',
            tone: 'pink',
            role: 'update',
            why: 'Fixing a book is a use too, so it gets the newest stamp and becomes the last in line to go back.',
          },
          {
            match: 'c.entries[key] = entry',
            note: 'save the fixed book',
            tone: 'green',
            role: 'store',
            why: 'The changed copy goes back into the map; the number of books on the desk did not change.',
          },
          {
            match: 'return',
            note: 'done: no eviction needed',
            tone: 'green',
            role: 'guard',
            why: 'The desk did not grow, so skipping the full-desk check below is always safe here.',
          },
          {
            match: 'if len(c.entries) == c.capacity {',
            note: 'desk full?',
            tone: 'orange',
            role: 'compare',
            why: 'Only a brand-new book can overfill the desk, so only then must one book go back.',
          },
          {
            match: 'oldestKey := 0',
            note: 'who has the smallest stamp so far',
            tone: 'orange',
            role: 'setup',
            why: 'The scan remembers the best candidate seen; any key works as a start since the first real stamp beats it.',
          },
          {
            match: 'oldestUse := c.clock',
            note: 'start the search at "now"',
            tone: 'orange',
            role: 'setup',
            why: 'Every stored stamp is smaller than the current clock, so the first book read always becomes the candidate.',
          },
          {
            match: 'for candidate, entry := range c.entries {',
            note: 'read every stamp…',
            tone: 'orange',
            role: 'loop',
            why: 'No line keeps the books in order, so every stamp must be read — the O(C) cost the main way avoids.',
          },
          {
            match: 'if entry.used < oldestUse {',
            note: '…keep the smallest',
            tone: 'orange',
            role: 'compare',
            why: 'Smallest stamp means used longest ago, which is exactly the book the LRU rule sends back.',
          },
          {
            match: 'oldestKey = candidate',
            note: 'new oldest book found',
            tone: 'orange',
            role: 'update',
            why: 'Remember which book holds the smallest stamp so far, so it can be removed after the scan.',
          },
          {
            match: 'oldestUse = entry.used',
            note: '…and its stamp',
            tone: 'orange',
            role: 'update',
            why: 'Lowering the bar means a later book must be even older to replace this candidate.',
          },
          {
            match: 'delete(c.entries, oldestKey)',
            note: 'send the oldest back',
            tone: 'red',
            role: 'store',
            why: 'Removing the least recently used book frees exactly one spot for the new book.',
          },
          {
            match: 'c.entries[key] = cacheEntry{',
            note: 'new book, stamped now',
            tone: 'green',
            role: 'store',
            why: 'The new book carries the current clock as its stamp, so it is the freshest book on the desk.',
          },
        ],
        cost: {
          time: 'get O(1); a put on a full desk reads all C stamps → O(C)',
          space: 'one entry (pages + stamp) per book → O(C)',
        },
      },
    },
  ],
};

export default spec;
