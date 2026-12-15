import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: books a $10, b $20, c $10, d $30, e $20, f $10 → [a, c, f] (the reference example).
 * Trace from the Go variant, instrumented:
 *   SliceStable copy: a 10, c 10, f 10, b 20, e 20, d 30
 *   group 0..3 ($10) is 3 long > 0 → best 0..3
 *   group 3..5 ($20) is 2 long, not > 3
 *   group 5..6 ($30) is 1 long, not > 3
 *   ids = ordered[0:3] → [a c f]
 */

const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const prices = [10, 20, 10, 30, 20, 10];
const sortedIds = ['a', 'c', 'f', 'b', 'e', 'd'];
const sortedPrices = [10, 10, 10, 20, 20, 30];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-most-popular-cost-books',
  solution: {
    approachId: 'sorted-cost-groups',
    label: 'Sorted cost groups',
    file: 'variants/sorted-cost-groups.go',
  },
  title: 'Most popular cost by sorted groups',
  kicker: 'Sort the books by price, and the biggest same-price group is the answer',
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
          { icon: 'scroll', label: 'Sorted copy', sub: 'same prices meet', tone: 'blue' },
          { icon: 'gift', label: 'Popular price', sub: 'all of its books', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'sort', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'gather', tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort by price, then find the longest group.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A price tally, or sorted groups?',
      tone: 'pink',
      body: [
        'The main way tallies the prices in a [[blue|map]], picks the price with the most books, then sweeps the table a second time to gather them.',
        'This way sorts a [[green|copy]] of the books by price. Books with the same price then lie together in one **group**, and the longest group is the answer, ready to hand over.',
      ],
      note: 'Sorting costs n log n, more than the tally’s n. In return there is no map and no second sweep.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the popular price',
        cards: [
          {
            title: 'Price tally',
            lines: ['tally prices in a map', 'pick the biggest count', 'sweep again to gather'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Sorted groups',
            lines: [
              'sort a copy by price',
              'same prices lie together',
              'hand over the longest group',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted groups.',
      },
    },
    {
      id: 'sort-copy',
      label: 'Sort a copy',
      title: 'Sort a copy of the table by price',
      tone: 'purple',
      body: [
        'Copy the books, then sort the copy by price, cheapest first. The table itself stays as it was.',
        'The sort is [[purple|stable]]: books with the same price keep their table order. So the $10 books come out a, c, f, just as they lay on the table.',
      ],
      note: 'sort.SliceStable promises that order. A plain sort is allowed to shuffle books with equal prices.',
      scene: {
        kind: 'array',
        headline: 'The copy, sorted by price',
        showIndex: false,
        rows: [
          { label: 'book', values: ids },
          { label: 'price $', values: prices },
        ],
        frames: [
          {
            hint: 'The copy starts in table order: a, b, c, d, e, f.',
          },
          {
            hint: 'Sorted by price, cheapest first: $10, $10, $10, $20, $20, $30.',
            fresh: true,
            values: [sortedIds, sortedPrices],
            marks: [{ row: 1, from: 0, to: 5, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'The three $10 books kept their table order: a, then c, then f.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
            say: { text: 'stable: equal prices keep their order', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'groups',
      label: 'Measure the groups',
      title: 'Find the longest price group',
      tone: 'blue',
      body: [
        'Finger [[blue|start]] marks the first book of a group. Finger [[orange|end]] walks right while the price stays the same, and stops one past the group.',
        'The group holds **end − start** books. If that beats the best so far, remember where it starts and ends: [[green|bestStart]] and [[green|bestEnd]].',
      ],
      note: 'The best starts as an empty group, 0 to 0, so the first group always takes over.',
      scene: {
        kind: 'array',
        headline: 'The sorted copy, group by group',
        rows: [
          { label: 'book', values: sortedIds, showIndex: false },
          { label: 'price $', values: sortedPrices },
        ],
        frames: [
          {
            hint: 'start = 0. The best so far is the empty group from 0 to 0.',
            pointers: [{ row: 1, at: 0, label: 'start', tone: 'blue' }],
            board: [
              { label: 'bestStart', value: '0' },
              { label: 'bestEnd', value: '0' },
            ],
          },
          {
            hint: 'end walks past c and f, both $10. It stops at index 3: b costs $20.',
            pointers: [
              { row: 1, at: 0, label: 'start', tone: 'blue' },
              { row: 1, at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'bestStart', value: '0' },
              { label: 'bestEnd', value: '0' },
            ],
          },
          {
            hint: 'The $10 group holds 3 − 0 = 3 books. 3 > 0: it is the new best, 0 to 3.',
            pointers: [
              { row: 1, at: 0, label: 'start', tone: 'blue' },
              { row: 1, at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'group', value: '3 − 0 = 3', tone: 'green' },
              { label: 'bestStart', value: '0', tone: 'green' },
              { label: 'bestEnd', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'start jumps to 3. end walks past e ($20) and stops at index 5: d costs $30.',
            pointers: [
              { row: 1, at: 3, label: 'start', tone: 'blue' },
              { row: 1, at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'bestStart', value: '0' },
              { label: 'bestEnd', value: '3' },
            ],
          },
          {
            hint: 'The $20 group holds 5 − 3 = 2 books. 2 is not more than 3: the best stays 0 to 3.',
            pointers: [
              { row: 1, at: 3, label: 'start', tone: 'blue' },
              { row: 1, at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'group', value: '5 − 3 = 2' },
              { label: 'bestStart', value: '0' },
              { label: 'bestEnd', value: '3' },
            ],
          },
          {
            hint: 'start jumps to 5, so end = 6: already past the last box. The $30 group holds 1 book.',
            pointers: [
              { row: 1, at: 5, label: 'start', tone: 'blue' },
              { row: 1, at: 6, label: 'end', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'cross' },
              { row: 1, from: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'group', value: '6 − 5 = 1' },
              { label: 'bestStart', value: '0' },
              { label: 'bestEnd', value: '3' },
            ],
          },
          {
            hint: 'Every group measured. The longest runs from 0 to 3: the $10 books.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 3, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'bestStart', value: '0', tone: 'green' },
              { label: 'bestEnd', value: '3', tone: 'green' },
            ],
            say: { text: 'the longest group = the most popular price', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'read-off',
      label: 'Hand it over',
      title: 'Read the ids straight off the copy',
      tone: 'green',
      body: [
        'The winning group already lies in one stretch of the sorted copy, from bestStart up to bestEnd. Copy its ids into the [[green|picked]] pile.',
        'No second sweep of the table is needed.',
      ],
      note: 'bestEnd is one past the group, so ordered[0:3] means boxes 0, 1 and 2.',
      scene: {
        kind: 'array',
        headline: 'ordered[bestStart:bestEnd]',
        rows: [
          { label: 'book', values: sortedIds },
          { label: 'price $', values: sortedPrices, showIndex: false },
          { label: 'picked', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'The best group: boxes 0 to 3, with box 3 not included.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' }],
            board: [{ label: 'slice', value: 'ordered[0:3]', tone: 'green' }],
          },
          {
            hint: 'Copy their ids, in order: a, c, f.',
            values: [sortedIds, sortedPrices, ['a', 'c', 'f']],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [2, 0], tone: 'green' },
              { from: [0, 1], to: [2, 1], tone: 'green' },
              { from: [0, 2], to: [2, 2], tone: 'green' },
            ],
            board: [{ label: 'picked', value: '3 books', tone: 'green' }],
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
        'If two prices tied, “more than” would keep the first group met, which is the [[pink|cheapest]] tied price.',
      ],
      note: 'Answer: [a, c, f], in table order, because the sort was stable.',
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
        'ordered is the stable-sorted copy. The loop is fingers start and end measuring each group, bestStart and bestEnd remember the longest, and the last loop reads that group off.',
      ],
      note: 'start = end skips a whole group at once, so the walk after the sort looks at each book once.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype Book struct {\n\tID   string\n\tCost int\n}\n\nfunc findMostPopularCostBooks(bookList []Book) []string {\n\tordered := append([]Book(nil), bookList...)\n\tsort.SliceStable(ordered, func(left, right int) bool {\n\t\treturn ordered[left].Cost < ordered[right].Cost\n\t})\n\tbestStart, bestEnd := 0, 0\n\tfor start := 0; start < len(ordered); {\n\t\tend := start + 1\n\t\tfor end < len(ordered) && ordered[end].Cost == ordered[start].Cost {\n\t\t\tend++\n\t\t}\n\t\tif end-start > bestEnd-bestStart {\n\t\t\tbestStart, bestEnd = start, end\n\t\t}\n\t\tstart = end\n\t}\n\tids := make([]string, 0, bestEnd-bestStart)\n\tfor _, book := range ordered[bestStart:bestEnd] {\n\t\tids = append(ids, book.ID)\n\t}\n\treturn ids\n}\n',
        notes: [
          {
            match: 'ordered := append',
            note: 'a copy: the table stays put',
            tone: 'blue',
            role: 'setup',
            why: 'Sorting in place would reorder the caller’s list, so this method sorts a copy.',
          },
          {
            match: 'sort.SliceStable(ordered',
            note: 'by price; equal prices keep order',
            tone: 'purple',
            role: 'sort',
            why: 'Sorting puts equal prices side by side instead of counting them in a map; stable keeps a, c, f in table order.',
          },
          {
            match: 'return ordered[left].Cost < ordered[right].Cost',
            note: 'cheapest first',
            tone: 'purple',
            role: 'compare',
            why: 'Cheapest first means a tie between groups goes to the cheaper price, the first one met.',
          },
          {
            match: 'bestStart, bestEnd := 0, 0',
            note: 'best so far: an empty group',
            tone: 'green',
            role: 'setup',
            why: 'Two fingers mark the best group as a range of the copy, so no list is built until the end.',
          },
          {
            match: 'for start := 0',
            note: 'finger start: first book of a group',
            tone: 'blue',
            role: 'loop',
            why: 'Each pass measures one whole price group, so the loop runs once per price.',
          },
          {
            match: 'end := start + 1',
            note: 'finger end peeks at the next book',
            tone: 'orange',
            role: 'setup',
            why: 'A group holds at least one book, so its end is searched for from the next one.',
          },
          {
            match: 'ordered[end].Cost == ordered[start].Cost',
            note: 'same price? the group goes on',
            tone: 'orange',
            role: 'compare',
            why: 'Sorted means same prices are neighbours, so the group ends at the first new price.',
          },
          {
            match: 'end++',
            note: 'stretch the group by one',
            tone: 'orange',
            role: 'move',
            why: 'For $10, end slides from 1 to 3.',
          },
          {
            match: 'if end-start > bestEnd-bestStart',
            note: 'longer than the best? take over',
            tone: 'green',
            role: 'compare',
            why: 'Strictly longer only, so $20 (2 books) never beats $10 (3), and an equal-size later group never wins.',
          },
          {
            match: 'bestStart, bestEnd = start, end',
            note: 'remember this group',
            tone: 'green',
            role: 'update',
            why: '$10 at 0..3 becomes the best group.',
          },
          {
            match: 'start = end',
            note: 'the next group starts here',
            tone: 'blue',
            role: 'move',
            why: 'Jumping the whole group means each book is looked at once after the sort.',
          },
          {
            match: 'ids := make([]string, 0, bestEnd-bestStart)',
            note: 'room for the best group’s ids',
            tone: 'green',
            role: 'setup',
            why: 'The size is known now, so the answer list is made just big enough.',
          },
          {
            match: 'range ordered[bestStart:bestEnd]',
            note: 'read the best group off the copy',
            tone: 'green',
            role: 'loop',
            why: 'The winning group is one slice of the sorted copy: books 0..3.',
          },
          {
            match: 'ids = append(ids, book.ID)',
            note: 'pick up each book’s id',
            tone: 'green',
            role: 'push',
            why: 'Only ids are asked for, in table order thanks to the stable sort: a, c, f.',
          },
          {
            match: 'return ids',
            note: 'the picked pile',
            tone: 'green',
            role: 'result',
            why: 'The books at the most popular price: [a, c, f].',
          },
        ],
        cost: {
          time: 'the sort, then one walk of the groups → O(n log n)',
          space: 'the sorted copy plus the ids → O(n)',
        },
      },
    },
  ],
};

export default spec;
