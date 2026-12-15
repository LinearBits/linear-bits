import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: books a $10, b $20, c $10, d $30, e $20, f $10 → [a, c, f] (the reference example).
 * Trace from the Go variant, instrumented:
 *   sort.Slice copy: a 10, c 10, f 10, b 20, e 20, d 30 (for six books Go's plain
 *   sort happens to keep equal prices in table order; the answer never depends on it)
 *   best starts at ordered[0].Cost = 10 with count 0
 *   run 0..3 ($10) is 3 long > 0 → best $10, 3
 *   run 3..5 ($20) is 2 long, not > 3 · run 5..6 ($30) is 1 long, not > 3
 *   sweep the original list: a pick, b skip, c pick, d skip, e skip, f pick → [a c f]
 */

const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const prices = [10, 20, 10, 30, 20, 10];
const sortedIds = ['a', 'c', 'f', 'b', 'e', 'd'];
const sortedPrices = [10, 10, 10, 20, 20, 30];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-most-popular-cost-books',
  solution: {
    approachId: 'sorted-cost-run-scan',
    label: 'Sorted cost-run scan',
    file: 'variants/sorted-cost-runs.go',
  },
  title: 'Most popular cost by sorted runs',
  kicker: 'Sort a copy to find the winning price, then sweep the table for its books',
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
          { icon: 'scroll', label: 'Sorted copy', sub: 'count each run', tone: 'blue' },
          { icon: 'gift', label: 'Popular price', sub: 'all of its books', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'sort', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'gather', tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort to count, then sweep the table to gather.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A price tally, or sorted runs?',
      tone: 'pink',
      body: [
        'The main way tallies the prices in a [[blue|map]], picks the price with the most books, then sweeps the table a second time to gather them.',
        'This way changes only the **counting**: sort a [[green|copy]] by price and measure each run of equal prices. The winning price then goes back to the table for the same second sweep.',
      ],
      note: 'The sort costs n log n, more than the tally’s n. In return there is no map, and a tie always goes to the cheapest price.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the popular price',
        cards: [
          {
            title: 'Price tally',
            lines: ['tally prices in a map', 'pick the biggest count', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Sorted runs',
            lines: ['sort a copy by price', 'longest run = best price', 'then sweep the table'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted runs.',
      },
    },
    {
      id: 'sort-copy',
      label: 'Sort a copy',
      title: 'Sort a copy by price',
      tone: 'purple',
      body: [
        'Copy the books, then sort the copy by price, cheapest first. Books with the same price now lie together in one [[purple|run]].',
        'This plain sort does not promise to keep equal books in table order. Here that does not matter: the runs are only **counted**.',
      ],
      note: 'For six books, Go’s plain sort happens to keep a, c, f in order anyway (checked by running it).',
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
            hint: 'Equal prices now touch: a run of $10, a run of $20, a run of $30.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'orange', style: 'bracket' },
              { row: 1, from: 5, to: 5, tone: 'green', style: 'bracket' },
            ],
            say: { text: 'run length = books at that price', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'runs',
      label: 'Count the runs',
      title: 'Measure each price run',
      tone: 'blue',
      body: [
        'Finger [[blue|start]] marks the first book of a run, and finger [[orange|end]] walks on while the price stays the same. The run holds **end − start** books.',
        'A run longer than [[purple|bestCount]] takes over, and its price becomes [[purple|bestCost]].',
      ],
      note: 'bestCost starts as the cheapest price and bestCount at 0, so the first run always takes over.',
      scene: {
        kind: 'array',
        headline: 'The sorted copy, run by run',
        rows: [
          { label: 'book', values: sortedIds, showIndex: false },
          { label: 'price $', values: sortedPrices },
        ],
        frames: [
          {
            hint: 'start = 0. bestCost starts at the first price, $10, with bestCount = 0.',
            pointers: [{ row: 1, at: 0, label: 'start', tone: 'blue' }],
            board: [
              { label: 'bestCost', value: '10' },
              { label: 'bestCount', value: '0' },
            ],
          },
          {
            hint: 'end walks past two more $10 books. It stops at index 3: b costs $20.',
            pointers: [
              { row: 1, at: 0, label: 'start', tone: 'blue' },
              { row: 1, at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'bestCost', value: '10' },
              { label: 'bestCount', value: '0' },
            ],
          },
          {
            hint: 'The $10 run is 3 − 0 = 3 long. 3 > 0: bestCost = 10 and bestCount = 3.',
            pointers: [
              { row: 1, at: 0, label: 'start', tone: 'blue' },
              { row: 1, at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'purple', style: 'bracket' }],
            board: [
              { label: 'run', value: '3 − 0 = 3', tone: 'purple' },
              { label: 'bestCost', value: '10', tone: 'purple' },
              { label: 'bestCount', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'start jumps to 3. end stops at index 5, a $30: the $20 run is 2 long, not more than 3.',
            pointers: [
              { row: 1, at: 3, label: 'start', tone: 'blue' },
              { row: 1, at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'run', value: '5 − 3 = 2' },
              { label: 'bestCost', value: '10' },
              { label: 'bestCount', value: '3' },
            ],
          },
          {
            hint: 'start jumps to 5, so end = 6: past the last box. The $30 run is 1 long. Keep $10.',
            pointers: [
              { row: 1, at: 5, label: 'start', tone: 'blue' },
              { row: 1, at: 6, label: 'end', tone: 'orange' },
            ],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'run', value: '6 − 5 = 1' },
              { label: 'bestCost', value: '10' },
              { label: 'bestCount', value: '3' },
            ],
          },
          {
            hint: 'Every run measured. The most popular price is $10, with 3 books.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 3, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'bestCost', value: '10', tone: 'green' },
              { label: 'bestCount', value: '3', tone: 'green' },
            ],
            say: { text: 'we keep the price, not the books', tone: 'green' },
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
        'The runs told us the winning **price**, $10. To hand the books over in table order, walk the [[green|original table]] once more.',
        'Every book with price $10 goes into the picked pile.',
      ],
      note: 'This sweep reads the table, not the sorted copy, so the answer keeps table order however the sort placed equal books.',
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
              { label: 'picked', value: '3 = bestCount', tone: 'green' },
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
        'If two prices tied, “more than” would keep the first run met, which is the [[pink|cheapest]] tied price.',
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
        'ordered is the sorted copy. The first loop measures each run and keeps bestCost and bestCount. The last loop is the second sweep, over the original bookList.',
      ],
      note: 'Only the price survives the runs loop, which is why a plain sort.Slice is enough here.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype Book struct {\n\tID   string\n\tCost int\n}\n\nfunc findMostPopularCostBooks(bookList []Book) []string {\n\tif len(bookList) == 0 {\n\t\treturn nil\n\t}\n\tordered := append([]Book(nil), bookList...)\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\treturn ordered[left].Cost < ordered[right].Cost\n\t})\n\tbestCost, bestCount := ordered[0].Cost, 0\n\tfor start := 0; start < len(ordered); {\n\t\tend := start + 1\n\t\tfor end < len(ordered) && ordered[end].Cost == ordered[start].Cost {\n\t\t\tend++\n\t\t}\n\t\tif end-start > bestCount {\n\t\t\tbestCost, bestCount = ordered[start].Cost, end-start\n\t\t}\n\t\tstart = end\n\t}\n\tids := make([]string, 0, bestCount)\n\tfor _, book := range bookList {\n\t\tif book.Cost == bestCost {\n\t\t\tids = append(ids, book.ID)\n\t\t}\n\t}\n\treturn ids\n}\n',
        notes: [
          {
            match: 'if len(bookList) == 0',
            note: 'no books: nothing to hand over',
            tone: 'red',
            role: 'guard',
            why: 'The next lines read ordered[0], which would not exist for an empty list.',
          },
          {
            match: 'ordered := append',
            note: 'a copy: the table stays put',
            tone: 'blue',
            role: 'setup',
            why: 'The second sweep needs the original table order, so only a copy is sorted.',
          },
          {
            match: 'sort.Slice(ordered',
            note: 'sort the copy by price',
            tone: 'purple',
            role: 'sort',
            why: 'Sorting puts equal prices side by side, so each price’s count is a run length — no map needed.',
          },
          {
            match: 'return ordered[left].Cost < ordered[right].Cost',
            note: 'cheapest first',
            tone: 'purple',
            role: 'compare',
            why: 'With the cheapest first, a tie between price runs goes to the cheaper price.',
          },
          {
            match: 'bestCost, bestCount := ordered[0].Cost, 0',
            note: 'best so far: cheapest price, 0 books',
            tone: 'green',
            role: 'setup',
            why: 'Only the winning price is remembered, not its books — they are picked from the table later.',
          },
          {
            match: 'for start := 0',
            note: 'finger start: first book of a run',
            tone: 'blue',
            role: 'loop',
            why: 'Each pass measures one whole price run, so the loop runs once per price.',
          },
          {
            match: 'end := start + 1',
            note: 'finger end peeks at the next book',
            tone: 'orange',
            role: 'setup',
            why: 'A run has at least one book, so its end is searched for from the next one.',
          },
          {
            match: 'ordered[end].Cost == ordered[start].Cost',
            note: 'same price? the run goes on',
            tone: 'orange',
            role: 'compare',
            why: 'Sorted means same prices are neighbours, so the run ends at the first new price.',
          },
          {
            match: 'end++',
            note: 'stretch the run by one',
            tone: 'orange',
            role: 'move',
            why: 'For $10, end slides from 1 to 3.',
          },
          {
            match: 'if end-start > bestCount',
            note: 'longer run? a new best price',
            tone: 'green',
            role: 'compare',
            why: 'Strictly longer, so $20 with 2 books never beats $10 with 3.',
          },
          {
            match: 'bestCost, bestCount = ordered[start].Cost, end-start',
            note: 'remember price and size',
            tone: 'green',
            role: 'update',
            why: 'Best becomes $10 with 3 books; the size also sizes the answer list.',
          },
          {
            match: 'start = end',
            note: 'the next run starts here',
            tone: 'blue',
            role: 'move',
            why: 'Jumping the whole run means each book is looked at once after the sort.',
          },
          {
            match: 'ids := make([]string, 0, bestCount)',
            note: 'room for exactly the winners',
            tone: 'green',
            role: 'setup',
            why: 'bestCount books will be picked, so the list is made that big.',
          },
          {
            match: 'for _, book := range bookList',
            note: 'second sweep: the original table',
            tone: 'blue',
            role: 'loop',
            why: 'Sweeping the original table returns ids in table order, even though sort.Slice is not stable.',
          },
          {
            match: 'if book.Cost == bestCost',
            note: 'the winning price?',
            tone: 'green',
            role: 'compare',
            why: 'a, c and f cost $10; b, d and e are skipped.',
          },
          {
            match: 'ids = append(ids, book.ID)',
            note: 'into the picked pile',
            tone: 'green',
            role: 'push',
            why: 'The pile ends as [a, c, f], the answer.',
          },
          {
            match: 'return nil',
            note: 'no books, no ids',
            tone: 'red',
            role: 'result',
            why: 'A nil slice is a valid empty list in Go, so the caller can still range over it.',
          },
          {
            match: 'return ids',
            note: '[a, c, f], in table order',
            tone: 'green',
            role: 'result',
            why: 'The second sweep picked every $10 book in the order the table lists them.',
          },
        ],
        cost: {
          time: 'the sort, then two walks → O(n log n)',
          space: 'the sorted copy plus the ids → O(n)',
        },
      },
    },
  ],
};

export default spec;
