import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: books a $10, b $20, c $10, d $30, e $20, f $10 → [a, c, f].
 * Trace from the catalog solution:
 *   tally: a {10: 1}  b {10: 1, 20: 1}  c {10: 2, 20: 1}  d {.., 30: 1}
 *          e {10: 2, 20: 2, 30: 1}  f {10: 3, 20: 2, 30: 1}
 *   best (Python's insertion order 10, 20, 30): 10 has 3 > 0 → best $10 (3);
 *          20 has 2, not > 3; 30 has 1, not > 3.
 *   gather: a → [a], c → [a, c], f → [a, c, f].
 * Go ranges over the map in random order; only $10 has 3 books, so every order
 * ends with best $10 and the Go reference returns [a c f] (checked by running it).
 */

const prices = [10, 20, 10, 30, 20, 10];
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-most-popular-cost-books',
  title: 'How Most Popular Cost Books works',
  kicker: 'A table of price-tagged books, a price tally, and a second sweep',
  steps: [
    {
      id: 'story',
      label: 'The book table',
      title: 'Which price do most books share?',
      tone: 'teal',
      body: [
        'Six books lie on a shop table: a costs $10, b $20, c $10, d $30, e $20, f $10.',
        'Find the price that the **most** books share, then hand over **every** book with that price.',
      ],
      note: 'The answer is a list of book ids, in any order.',
      scene: {
        kind: 'story',
        headline: 'The most popular price, and its books',
        props: [
          { icon: 'book', label: 'Six books', sub: 'a price tag each', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Price tally', sub: 'price → books', tone: 'blue' },
          { icon: 'gift', label: 'Popular price', sub: 'all of its books', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'gather', tone: 'faint', dashed: true },
        ],
        footer: 'Three jobs: count the prices, pick the winner, gather.',
      },
    },
    {
      id: 'two-ways',
      label: 'Ask every book?',
      title: 'Asking each book is slow',
      tone: 'red',
      body: [
        'The obvious way: for each book, walk the whole table counting books with the same price. Six walks of six: **36** looks.',
        'Better: walk once and keep a [[blue|price tally]]. Then one look at the short tally and one more walk to gather.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Six books, two plans',
        cards: [
          {
            title: 'Ask every book',
            lines: ['walk the table per book', 'same books, again', 'n × n looks'],
            value: '36 looks',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Price tally',
            lines: ['6 looks to tally', '3 looks at the tally', '6 looks to gather'],
            value: '15 looks',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'The tally has one line per price, not per book.',
      },
    },
    {
      id: 'tally',
      label: 'Tally the prices',
      title: 'Count the books at each price',
      tone: 'blue',
      body: [
        'Walk the table once. Each book adds one to the line for its price on the [[blue|tally]].',
      ],
      note: 'A Go map keeps no order. We write prices left to right as they first show up.',
      scene: {
        kind: 'array',
        headline: 'Book prices onto the tally',
        rows: [
          { label: 'price $', values: prices, showIndex: false },
          { label: 'tally $', values: ['', '', ''], showIndex: false },
          { label: 'books', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Books a to f with their prices. The tally is empty.',
          },
          {
            hint: 'Book a, $10: a new line, 1 book.',
            values: [prices, [10, '', ''], [1, '', '']],
            pointers: [{ at: 0, label: 'a', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue', label: '+1' }],
          },
          {
            hint: 'Book b, $20: a new line, 1 book.',
            values: [prices, [10, 20, ''], [1, 1, '']],
            pointers: [{ at: 1, label: 'b', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue', label: '+1' }],
          },
          {
            hint: 'Book c, $10 again: that line goes up to 2.',
            values: [prices, [10, 20, ''], [2, 1, '']],
            pointers: [{ at: 2, label: 'c', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 0], tone: 'blue', label: '+1' }],
          },
          {
            hint: 'Book d, $30: a new line, 1 book.',
            values: [prices, [10, 20, 30], [2, 1, 1]],
            pointers: [{ at: 3, label: 'd', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 2], tone: 'blue', label: '+1' }],
          },
          {
            hint: 'Book e, $20 again: that line goes up to 2.',
            values: [prices, [10, 20, 30], [2, 2, 1]],
            pointers: [{ at: 4, label: 'e', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 1], tone: 'blue', label: '+1' }],
          },
          {
            hint: 'Book f, $10 again: up to 3. Every book is tallied.',
            values: [prices, [10, 20, 30], [3, 2, 1]],
            pointers: [{ at: 5, label: 'f', tone: 'blue' }],
            links: [{ from: [0, 5], to: [1, 0], tone: 'blue', label: '+1' }],
            marks: [{ row: 2, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            say: { text: '3 + 2 + 1 = 6 books', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'best',
      label: 'Pick the winner',
      title: 'Find the price with the most books',
      tone: 'purple',
      body: [
        'Read the tally line by line, remembering the [[purple|best]] so far. A line takes over only if it has **more** books than the best.',
        'The best starts at price 0 with 0 books, so the first line always takes over.',
      ],
      note: 'Go reads a map in a random order. Only $10 has 3 books, so every order ends with $10.',
      scene: {
        kind: 'array',
        headline: 'The tally, read line by line',
        showIndex: false,
        rows: [
          { label: 'tally $', values: [10, 20, 30] },
          { label: 'books', values: [3, 2, 1] },
        ],
        frames: [
          {
            hint: 'Nothing read yet. Best: price 0 with 0 books.',
            board: [
              { label: 'bestCost', value: '0' },
              { label: 'bestCnt', value: '0' },
            ],
          },
          {
            hint: '$10 has 3 books. 3 > 0: $10 is the new best.',
            pointers: [{ at: 0, label: 'look', tone: 'purple' }],
            marks: [{ from: 0, to: 0, row: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'bestCost', value: '10', tone: 'purple' },
              { label: 'bestCnt', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: '$20 has 2 books. 2 is not more than 3: keep $10.',
            pointers: [{ at: 1, label: 'look', tone: 'purple' }],
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'bestCost', value: '10' },
              { label: 'bestCnt', value: '3' },
            ],
          },
          {
            hint: '$30 has 1 book. Not more than 3 either. The winner is $10.',
            pointers: [{ at: 2, label: 'look', tone: 'purple' }],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'bestCost', value: '10', tone: 'green' },
              { label: 'bestCnt', value: '3', tone: 'green' },
            ],
            say: { text: 'most popular price: $10', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'gather',
      label: 'Gather the books',
      title: 'Sweep the table for $10 books',
      tone: 'green',
      body: [
        'The tally knows **how many** books cost $10, not **which** ones. So walk the table a second time.',
        'Every book with price $10 goes into the [[green|picked]] pile.',
      ],
      scene: {
        kind: 'array',
        headline: 'Second walk: keep the $10 books',
        rows: [
          { label: 'book', values: ids, showIndex: false },
          { label: 'price $', values: prices, showIndex: false },
          { label: 'picked', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Back to the start of the table. The pile is empty.',
            board: [{ label: 'bestCost', value: '10' }],
          },
          {
            hint: 'Book a costs $10: pick it.',
            values: [ids, prices, ['a', '', '']],
            pointers: [{ row: 1, at: 0, label: 'here', tone: 'green' }],
            links: [{ from: [1, 0], to: [2, 0], tone: 'green' }],
            board: [{ label: 'bestCost', value: '10' }],
          },
          {
            hint: 'Book b costs $20: skip it.',
            pointers: [{ row: 1, at: 1, label: 'here', tone: 'green' }],
            marks: [{ row: 1, from: 1, tone: 'faint', style: 'cross' }],
            board: [{ label: 'bestCost', value: '10' }],
          },
          {
            hint: 'Book c costs $10: pick it.',
            values: [ids, prices, ['a', 'c', '']],
            pointers: [{ row: 1, at: 2, label: 'here', tone: 'green' }],
            links: [{ from: [1, 2], to: [2, 1], tone: 'green' }],
            marks: [{ row: 1, from: 1, tone: 'faint', style: 'cross' }],
            board: [{ label: 'bestCost', value: '10' }],
          },
          {
            hint: 'Books d ($30) and e ($20): skip them both.',
            pointers: [{ row: 1, at: 4, label: 'here', tone: 'green' }],
            marks: [
              { row: 1, from: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'bestCost', value: '10' }],
          },
          {
            hint: 'Book f costs $10: pick it. The sweep is done.',
            values: [ids, prices, ['a', 'c', 'f']],
            pointers: [{ row: 1, at: 5, label: 'here', tone: 'green' }],
            links: [{ from: [1, 5], to: [2, 2], tone: 'green' }],
            marks: [
              { row: 1, from: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'bestCost', value: '10' },
              { label: 'picked', value: '3 = bestCnt', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Books a, c and f',
      tone: 'pink',
      body: [
        'Three books share the price $10, more than any other price. They are **a, c and f**.',
      ],
      note: 'Answer: [a, c, f], in the order the table lists them.',
      scene: {
        kind: 'array',
        headline: 'Every book at the most popular price',
        showIndex: false,
        rows: [
          { label: 'book', values: ['a', 'c', 'f'] },
          { label: 'price $', values: [10, 10, 10] },
        ],
        frames: [
          {
            hint: '$10 has 3 books, $20 has 2, $30 has 1.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'price', value: '$10' },
              { label: 'answer', value: '[a, c, f]', tone: 'green' },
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
        'Three loops, three doodles: costCount is the price tally, bestCost and bestCnt are the winner board, and the last loop is the second sweep of the table.',
      ],
      note: 'With a tie, “more than” keeps whichever price Go happens to read first, and map order is random.',
      scene: {
        kind: 'code',
        code: 'type Book struct {\n\tID   string\n\tCost int\n}\n\nfunc findMostPopularCostBooks(bookList []Book) []string {\n\tcostCount := make(map[int]int)\n\tfor _, b := range bookList {\n\t\tcostCount[b.Cost]++\n\t}\n\tbestCost, bestCnt := 0, 0\n\tfor cost, cnt := range costCount {\n\t\tif cnt > bestCnt {\n\t\t\tbestCnt = cnt\n\t\t\tbestCost = cost\n\t\t}\n\t}\n\tvar ids []string\n\tfor _, b := range bookList {\n\t\tif b.Cost == bestCost {\n\t\t\tids = append(ids, b.ID)\n\t\t}\n\t}\n\treturn ids\n}\n',
        notes: [
          {
            match: 'costCount := make(map[int]int)',
            note: 'the price tally',
            tone: 'blue',
            role: 'setup',
            why: "One line per price, not per book, so finding a price's line is instant.",
          },
          {
            match: 'for _, b := range bookList',
            note: 'first walk: every book once',
            tone: 'blue',
            role: 'loop',
            why: 'Six looks fill the whole tally — no book is asked twice.',
          },
          {
            match: 'costCount[b.Cost]++',
            note: 'one more book at this price',
            tone: 'blue',
            role: 'update',
            why: 'A new price reads 0 first, so $30 needs no special case: 0 + 1 = 1.',
          },
          {
            match: 'bestCost, bestCnt := 0, 0',
            note: 'best so far: nothing',
            tone: 'purple',
            role: 'setup',
            why: 'Starting at 0 books means the first tally line always takes over.',
          },
          {
            match: 'for cost, cnt := range costCount',
            note: 'read the tally, line by line',
            tone: 'purple',
            role: 'loop',
            why: 'Only 3 lines to read — far fewer than the 6 books.',
          },
          {
            match: 'if cnt > bestCnt',
            note: 'more books than the best? take over',
            tone: 'purple',
            role: 'compare',
            why: 'Strictly more: $10 with 3 books beats $20 with 2 and $30 with 1.',
          },
          {
            match: 'bestCnt = cnt',
            note: 'remember the new top count',
            tone: 'purple',
            role: 'update',
            why: 'Later lines must beat 3 books to take over.',
          },
          {
            match: 'bestCost = cost',
            note: 'remember the winning price',
            tone: 'purple',
            role: 'update',
            why: 'The count only picks the winner; the price is what the second walk needs.',
          },
          {
            match: 'var ids []string',
            note: 'the picked pile, empty',
            tone: 'green',
            role: 'setup',
            why: 'The tally only knows how many books, not which ones, so the ids are gathered next.',
          },
          {
            match: 'for _, b := range bookList',
            note: 'second walk over the table',
            tone: 'green',
            role: 'loop',
            why: 'Walking the table in its own order keeps the books as a, c, f.',
          },
          {
            match: 'if b.Cost == bestCost',
            note: 'second sweep: the winning price?',
            tone: 'green',
            role: 'compare',
            why: 'Only books tagged $10 belong in the answer.',
          },
          {
            match: 'ids = append(ids, b.ID)',
            note: 'into the picked pile',
            tone: 'green',
            role: 'push',
            why: 'Each $10 book joins the pile as the sweep reaches it.',
          },
          {
            match: 'return ids',
            note: 'books a, c and f',
            tone: 'green',
            role: 'result',
            why: 'Every book at the most popular price, in table order.',
          },
        ],
        cost: {
          time: 'two walks of the table, one of the tally → O(n)',
          space: 'one tally line per price → O(n) at worst',
        },
      },
    },
  ],
};

export default spec;
