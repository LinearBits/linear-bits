import type { ArrayScene, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: capacity 2, then put(1,10) put(2,20) get(1) put(3,30) get(2)
 * put(4,40) get(1) get(3) get(4) → gets answer 10, -1, -1, 30, 40.
 * Desk (newest → oldest) after each call, from the catalog solution:
 *   [1] [2 1] [1 2] [3 1] [3 1] [4 3] [4 3] [3 4] [4 3].
 * The map row has one hook per book number 1–4; the desk row is the list.
 */

const _ = '';

const deskRows: ArrayScene['rows'] = [
  { label: 'map', values: [_, _, _, _] },
  { label: 'desk', values: [_, _] },
];

const ends = (
  newest: boolean,
  oldest: boolean,
): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  ...(newest ? [{ row: 1, at: 0, label: 'newest', tone: 'green' as const }] : []),
  ...(oldest ? [{ row: 1, at: 1, label: 'oldest', tone: 'orange' as const }] : []),
];

const chain: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'new', x: 4, y: 64 },
    { id: '7', x: 27, y: 64 },
    { id: '8', x: 50, y: 18 },
    { id: '9', x: 73, y: 64 },
    { id: 'old', x: 96, y: 64 },
  ],
  edges: [
    { from: 'new', to: '7' },
    { from: '7', to: '8', hidden: true },
    { from: '8', to: '9', hidden: true },
    { from: '9', to: 'old' },
    { from: '7', to: '9', hidden: true },
    { from: 'new', to: '8', hidden: true },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'lru-cache-core',
  title: 'How the LRU cache works',
  kicker: 'A desk that fits two books, a far-away library, and a map of strings',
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
        footer: 'Full desk + new book → one book goes back.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The desk has two buttons',
      tone: 'blue',
      body: [
        '[[blue|get(key)]] asks: is book number key on the desk? Yes → tell me its pages. No → answer −1.',
        '[[green|put(key, value)]] brings a book to the desk (or fixes its pages if it is already there).',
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
        footer: 'Both buttons should be instant, even for a huge desk.',
      },
    },
    {
      id: 'who-goes',
      label: 'Who goes back?',
      title: 'Not the first one in',
      tone: 'orange',
      body: [
        'You bring book 1, then book 2, then you read book 1 again. Now book 3 arrives and the desk is full.',
        'Book 1 came first — but you **just** used it. Book 2 has sat untouched the longest, so [[orange|book 2 goes back]]. That is the rule: Least Recently Used, or **LRU**.',
      ],
      note: 'Recently used things tend to be used again soon. That is why LRU works so well.',
      scene: {
        kind: 'cards',
        headline: 'Book 3 arrives. Who leaves?',
        cards: [
          {
            title: 'First in',
            lines: ['book 1 came first', 'but you just read it!', 'wrong book'],
            value: 'book 1',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Least recent',
            lines: ['book 2: nobody has', 'touched it for ages', 'send it back'],
            value: 'book 2',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Using a book makes it the newest again.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Write the time on every book?',
      tone: 'pink',
      body: [
        'One idea: stamp each book with the time you last used it. To pick who goes back, look at **every** stamp and find the oldest.',
        'Fine for 2 books. Terrible for a big cache — every put would read the whole desk.',
      ],
      note: 'We want each button to take the same tiny effort, however big the desk is.',
      scene: {
        kind: 'growth',
        headline: 'Looks needed to find the oldest',
        rows: [
          { left: '2 books', right: '2 looks' },
          { left: '1,000 books', right: '1,000 looks' },
          { left: '1 million', right: '1 million looks' },
        ],
        mood: 'worried',
        footer: 'Every single put. We need a smarter desk.',
      },
    },
    {
      id: 'two-helpers',
      label: 'Two helpers',
      title: 'A map and a line',
      tone: 'green',
      body: [
        'Helper 1, the [[blue|map]]: one hook per book number, with a string to where that book sits. Finding any book is one tug on a string.',
        'Helper 2, the **line**: the desk keeps its books in order — [[green|newest]] at the front, [[orange|oldest]] at the back. The one to send back is always at the back.',
      ],
      note: 'The map answers “where is it?”. The line answers “who is oldest?”. Both instantly.',
      scene: {
        kind: 'array',
        headline: 'Map finds it, line keeps the order',
        showIndex: false,
        rows: [
          { label: 'map', values: ['1', '2', _, _] },
          { label: 'desk', values: ['2:20', '1:10'] },
        ],
        frames: [
          {
            hint: 'Hooks 1 and 2 have strings to their books. 2 is newest, 1 is oldest.',
            links: [
              { from: [0, 0], to: [1, 1], tone: 'blue' },
              { from: [0, 1], to: [1, 0], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'book', value: 'number:pages' },
              { label: 'desk', value: '2 of 2', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'holding-hands',
      label: 'Holding hands',
      title: 'Pull a book out in one move',
      tone: 'purple',
      body: [
        'In the line, every book holds hands with the book in front and the book behind. Two empty **bookends** guard the ends.',
        'To pull a book out, its two neighbours let go of it and [[purple|hold hands with each other]]. Nobody else moves — so it takes the same tiny effort for 3 books or 3 million.',
      ],
      note: 'Holding hands both ways is called a doubly linked list.',
      scene: {
        ...chain,
        headline: 'Pull out book 8, put it at the front',
        frames: [
          {
            hint: 'Books 7, 8 and 9 between the two bookends. Each holds hands with both neighbours.',
            edges: [
              { from: 'new', to: '7', tone: 'ink' },
              { from: '7', to: '8', tone: 'ink' },
              { from: '8', to: '9', tone: 'ink' },
              { from: '9', to: 'old', tone: 'ink' },
            ],
          },
          {
            hint: 'We want book 8 out. It lets go of 7 and of 9.',
            nodes: { '8': 'current' },
            edges: [
              { from: 'new', to: '7', tone: 'ink' },
              { from: '7', to: '8', tone: 'red', style: 'cross' },
              { from: '8', to: '9', tone: 'red', style: 'cross' },
              { from: '9', to: 'old', tone: 'ink' },
            ],
          },
          {
            hint: '7 and 9 hold hands with each other. Book 8 is out, and no other book moved.',
            hide: ['8'],
            edges: [
              { from: 'new', to: '7', tone: 'ink' },
              { from: '7', to: '9', tone: 'purple' },
              { from: '9', to: 'old', tone: 'ink' },
            ],
            board: [{ label: 'books moved', value: '0', tone: 'purple' }],
          },
          {
            hint: 'Front door: the new bookend lets go of 7 and takes 8; 8 takes 7. Book 8 is newest.',
            nodes: { '8': 'current' },
            edges: [
              { from: 'new', to: '7', tone: 'red', style: 'cross' },
              { from: 'new', to: '8', tone: 'green' },
              { from: '8', to: '7', tone: 'green' },
              { from: '7', to: '9', tone: 'ink' },
              { from: '9', to: 'old', tone: 'ink' },
            ],
            say: { text: 'move to front = pull out + hook in at the front', tone: 'green' },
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
        'The desk fits 2. Press play and watch the [[blue|map]] strings and the **line** change with every button.',
        'Each book is written number:pages, so 1:10 is book 1 with 10 pages.',
      ],
      note: 'Every get that finds a book moves it to the front. Every put lands at the front.',
      scene: {
        kind: 'array',
        headline: 'Capacity 2',
        showIndex: false,
        rows: deskRows,
        frames: [
          {
            hint: 'put(1, 10): book 1 goes on the desk. Hook 1 gets a string to it.',
            values: [
              ['1', _, _, _],
              ['1:10', _],
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            pointers: ends(true, false),
            board: [
              { label: 'call', value: 'put(1, 10)', tone: 'green' },
              { label: 'desk', value: '1 of 2' },
            ],
          },
          {
            hint: 'put(2, 20): book 2 goes in at the front. Book 1 slides back — now it is the oldest.',
            values: [
              ['1', '2', _, _],
              ['2:20', '1:10'],
            ],
            links: [
              { from: [0, 0], to: [1, 1], tone: 'blue' },
              { from: [0, 1], to: [1, 0], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'put(2, 20)', tone: 'green' },
              { label: 'desk', value: '2 of 2 — full' },
            ],
          },
          {
            hint: 'get(1): tug hook 1’s string → 10 pages. Using it moves book 1 to the front.',
            values: [
              ['1', '2', _, _],
              ['1:10', '2:20'],
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'pink' },
              { from: [0, 1], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'get(1)', tone: 'blue' },
              { label: 'gives', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'put(3, 30): desk full! The oldest, book 2, goes back. Book 3 goes in front.',
            values: [
              ['1', _, '3', _],
              ['3:30', '1:10'],
            ],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'blue' },
              { from: [0, 0], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'put(3, 30)', tone: 'green' },
              { label: 'sent back', value: 'book 2', tone: 'orange' },
            ],
            say: { text: 'bye, book 2 — off to the library', tone: 'orange' },
          },
          {
            hint: 'get(2): hook 2 has no string any more — book 2 is in the library. Answer −1.',
            marks: [{ row: 0, from: 1, tone: 'red', style: 'ring' }],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'blue' },
              { from: [0, 0], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'get(2)', tone: 'blue' },
              { label: 'gives', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: 'put(4, 40): full again. Now the oldest is book 1, so book 1 goes back.',
            values: [
              [_, _, '3', '4'],
              ['4:40', '3:30'],
            ],
            links: [
              { from: [0, 3], to: [1, 0], tone: 'blue' },
              { from: [0, 2], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'put(4, 40)', tone: 'green' },
              { label: 'sent back', value: 'book 1', tone: 'orange' },
            ],
          },
          {
            hint: 'get(1): no string on hook 1. Answer −1.',
            marks: [{ row: 0, from: 0, tone: 'red', style: 'ring' }],
            links: [
              { from: [0, 3], to: [1, 0], tone: 'blue' },
              { from: [0, 2], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'get(1)', tone: 'blue' },
              { label: 'gives', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: 'get(3): found → 30 pages. Book 3 hops to the front; book 4 is now the oldest.',
            values: [
              [_, _, '3', '4'],
              ['3:30', '4:40'],
            ],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'pink' },
              { from: [0, 3], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'get(3)', tone: 'blue' },
              { label: 'gives', value: '30', tone: 'pink' },
            ],
          },
          {
            hint: 'get(4): found → 40 pages. Book 4 hops back to the front.',
            values: [
              [_, _, '3', '4'],
              ['4:40', '3:30'],
            ],
            links: [
              { from: [0, 3], to: [1, 0], tone: 'pink' },
              { from: [0, 2], to: [1, 1], tone: 'blue' },
            ],
            pointers: ends(true, true),
            board: [
              { label: 'call', value: 'get(4)', tone: 'blue' },
              { label: 'gives', value: '40', tone: 'pink' },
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
        'Five gets, five answers. Books 1, 3 and 4 were on the desk when asked; books 2 and 1 had already gone back to the library.',
        'Notice book 1: found the first time, gone the second — because by then it had become the oldest.',
      ],
      note: 'Answers: 10, −1, −1, 30, 40.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The map is a Go map from key to node. The line is a doubly linked list of nodes between two empty bookend nodes, head (newest side) and tail (oldest side).',
      ],
      note: 'Bookends mean every real node always has two neighbours — no special cases.',
      scene: {
        kind: 'code',
        code: 'type node struct {\n\tkey, val   int\n\tprev, next *node\n}\n\ntype LRUCache struct {\n\tcap        int\n\tcache      map[int]*node\n\thead, tail *node\n}\n\nfunc Constructor(capacity int) LRUCache {\n\th, t := &node{}, &node{}\n\th.next, t.prev = t, h\n\treturn LRUCache{cap: capacity, cache: map[int]*node{}, head: h, tail: t}\n}\n\nfunc (c *LRUCache) remove(n *node) { n.prev.next, n.next.prev = n.next, n.prev }\nfunc (c *LRUCache) addHead(n *node) {\n\tn.next, n.prev = c.head.next, c.head\n\tc.head.next.prev, c.head.next = n, n\n}\nfunc (c *LRUCache) moveHead(n *node) { c.remove(n); c.addHead(n) }\n\nfunc (c *LRUCache) Get(key int) int {\n\tif n, ok := c.cache[key]; ok {\n\t\tc.moveHead(n)\n\t\treturn n.val\n\t}\n\treturn -1\n}\n\nfunc (c *LRUCache) Put(key, value int) {\n\tif n, ok := c.cache[key]; ok {\n\t\tn.val = value\n\t\tc.moveHead(n)\n\t\treturn\n\t}\n\tif len(c.cache) >= c.cap {\n\t\tlru := c.tail.prev\n\t\tc.remove(lru)\n\t\tdelete(c.cache, lru.key)\n\t}\n\tn := &node{key: key, val: value}\n\tc.cache[key] = n\n\tc.addHead(n)\n}\n',
        notes: [
          {
            match: 'prev, next *node',
            note: 'holding hands: behind and in front',
            tone: 'purple',
            role: 'setup',
            why: 'Two hands per book let any book step out of the line in one move — its neighbours just grab each other.',
          },
          {
            match: 'cache      map[int]*node',
            note: 'the map: a string from key to book',
            tone: 'blue',
            role: 'setup',
            why: 'The map finds a book by its number in one tug, so get never has to search along the desk.',
          },
          {
            match: 'head, tail *node',
            note: 'the two bookends',
            tone: 'purple',
            role: 'setup',
            why: 'Empty bookends at both ends mean every real book always has two neighbours — no special case for the first or last.',
          },
          {
            match: 'h, t := &node{}, &node{}',
            note: 'make the two empty bookends',
            tone: 'purple',
            role: 'setup',
            why: 'The bookends hold no book; they only mark the newest end (front) and the oldest end (back).',
          },
          {
            match: 'h.next, t.prev = t, h',
            note: 'empty desk: bookends hold hands',
            tone: 'purple',
            role: 'move',
            why: 'With no books yet, the front bookend holds hands straight with the back one.',
          },
          {
            match: 'return LRUCache{',
            note: 'a desk for capacity books, map empty',
            tone: 'blue',
            role: 'result',
            why: 'The machine remembers its size (2 in our story) so Put knows when the desk is full.',
          },
          {
            match: 'func (c *LRUCache) remove',
            note: 'neighbours let go and hold hands',
            tone: 'purple',
            role: 'move',
            why: 'Pulling book 8 out of 7-8-9 only rewires 7 and 9 — no other book moves, so it is one step.',
          },
          {
            match: 'n.next, n.prev = c.head.next, c.head',
            note: 'hook in right behind the front bookend',
            tone: 'green',
            role: 'move',
            why: 'The new front book grabs the old front book with one hand and the front bookend with the other.',
          },
          {
            match: 'c.head.next.prev, c.head.next = n, n',
            note: 'old front book and bookend grab it',
            tone: 'green',
            role: 'move',
            why: 'Now the neighbours hold back, so the line is whole again with this book newest.',
          },
          {
            match: 'func (c *LRUCache) moveHead',
            note: 'move to front = pull out + hook in',
            tone: 'green',
            role: 'move',
            why: 'Using a book makes it the newest, and that is just the two moves we already have.',
          },
          {
            match: 'if n, ok := c.cache[key]; ok {',
            note: 'tug the hook: is the book here?',
            tone: 'blue',
            role: 'lookup',
            why: 'One map look tells us at once if the book is on the desk, like get(1) finding 10.',
          },
          {
            match: 'c.moveHead(n)',
            note: 'used, so it hops to the front',
            tone: 'green',
            role: 'move',
            why: 'Reading a book counts as using it — get(3) makes book 3 newest, so book 4 becomes the oldest.',
          },
          {
            match: 'return n.val',
            note: 'found: hand back its pages',
            tone: 'pink',
            role: 'result',
            why: 'The answer to get is the value stored in the book, like 10 for get(1).',
          },
          {
            match: 'return -1',
            note: 'no string on that hook',
            tone: 'red',
            role: 'result',
            why: 'A book sent back to the library has no hook string left — get(2) answers -1.',
          },
          {
            match: 'if n, ok := c.cache[key]; ok {',
            note: 'this book is already on the desk?',
            tone: 'blue',
            role: 'branch',
            why: 'Putting a number we already hold must update that book, not add a second copy.',
          },
          {
            match: 'n.val = value',
            note: 'already here: fix the pages',
            tone: 'green',
            role: 'update',
            why: 'The same book gets the new value in place, so the map still points at it.',
          },
          {
            match: 'c.moveHead(n)',
            note: 'and it becomes the newest',
            tone: 'green',
            role: 'move',
            why: 'Writing to a book is using it too, so it goes to the front like a get would.',
          },
          {
            match: 'return',
            note: 'done — nothing was added',
            tone: 'green',
            role: 'guard',
            why: 'No new book joined, so the desk cannot be over full; skip the eviction below.',
          },
          {
            match: 'if len(c.cache) >= c.cap {',
            note: 'desk full?',
            tone: 'orange',
            role: 'guard',
            why: 'A new book needs a free spot; with 2 books on a 2-book desk, one must go first.',
          },
          {
            match: 'lru := c.tail.prev',
            note: 'the oldest sits by the back bookend',
            tone: 'orange',
            role: 'lookup',
            why: 'Every use pushes books to the front, so the one by the back bookend is the least recently used.',
          },
          {
            match: 'c.remove(lru)',
            note: 'pull it off the desk',
            tone: 'orange',
            role: 'move',
            why: 'Its neighbours hold hands, so the line closes up — book 2 leaves when book 3 arrives.',
          },
          {
            match: 'delete(c.cache, lru.key)',
            note: 'send it back; the map forgets it',
            tone: 'orange',
            role: 'store',
            why: 'The book remembers its own key so we can cut its hook string; later gets for it say -1.',
          },
          {
            match: 'n := &node{key: key, val: value}',
            note: 'a fresh book for this key',
            tone: 'green',
            role: 'setup',
            why: 'The book carries its key as well as its value so eviction can find its hook later.',
          },
          {
            match: 'c.cache[key] = n',
            note: 'hang a string on its hook',
            tone: 'blue',
            role: 'store',
            why: 'Now get can find this book by its number in one tug.',
          },
          {
            match: 'c.addHead(n)',
            note: 'a new book always starts at the front',
            tone: 'green',
            role: 'push',
            why: 'The book just put is the most recently used one, so it sits next to the front bookend.',
          },
        ],
        cost: {
          time: 'get and put each do a few steps → O(1)',
          space: 'one node + one map entry per book → O(capacity)',
        },
      },
    },
  ],
};

export default spec;
