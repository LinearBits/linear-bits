import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): update(1,10) update(2,5) update(3,8) current() maximum()
 *   update(1,3) maximum() minimum() update(1,9) minimum() current() → 8, 10, 8, 3, 5, 8.
 * The Go variant, run instrumented (ordered = the sorted ledger):
 *   update(1,10): insert 10 at index 0 into []            → [10]
 *   update(2,5):  insert 5 at index 0 into [10] (1 slides) → [5 10]
 *   update(3,8):  insert 8 at index 1 into [5 10] (1 slides) → [5 8 10]
 *   current() 8 · maximum() 10
 *   update(1,3):  remove old 10 at index 2 (0 slide) → [5 8]; insert 3 at index 0 (2 slide) → [3 5 8]
 *   maximum() 8 · minimum() 3
 *   update(1,9):  remove old 3 at index 0 (2 slide) → [5 8]; insert 9 at index 2 (0 slide) → [5 8 9]
 *   minimum() 5 · current() 8 (latest time stays 3)
 * Notebook boxes are time:price; ledger boxes are prices, with box numbers.
 */

const _ = '';

const call = (value: string) => ({ label: 'call', value, tone: 'purple' as const });
const gives = (value: string, tone: 'teal' | 'orange' | 'blue') => ({
  label: 'gives',
  value,
  tone,
});

const afterThree: SpecCell[][] = [
  ['1:10', '2:5', '3:8'],
  [5, 8, 10],
];

const afterFirstFix: SpecCell[][] = [
  ['1:3', '2:5', '3:8'],
  [3, 5, 8],
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-stock-price-fluctuation',
  solution: {
    approachId: 'sorted-price-ledger',
    label: 'Sorted price ledger',
    file: 'variants/sorted-price-ledger.go',
  },
  title: 'Stock prices on a sorted ledger',
  kicker: 'Keep only the prices that count, in order — min and max sit at the two ends',
  steps: [
    {
      id: 'story',
      label: 'The price reporter',
      title: 'Prices that sometimes get fixed',
      tone: 'teal',
      body: [
        'A reporter calls out the price of a **share** (a tiny piece of a company), each with a time: “time 1: [[teal|10 coins]]”. Reports can come out of order.',
        'Sometimes a price was wrong. Then she calls the **same time** again with the right price. That is a fix, not a new price — the old one no longer counts.',
      ],
      note: 'Questions you must answer: the price at the latest time, and the highest and lowest prices that still count.',
      scene: {
        kind: 'story',
        headline: 'Same time again = a fix',
        props: [
          { icon: 'person', label: 'Reporter', sub: 'time + price', tone: 'pink' },
          { icon: 'scroll', label: 'Notebook', sub: 'one price per time', tone: 'teal' },
          { icon: 'chart', label: 'Questions', sub: 'latest? max? min?', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'write or fix', tone: 'faint' },
          { from: 1, to: 2, label: 'answer', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the prices that count in sorted order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or one sorted ledger?',
      tone: 'pink',
      body: [
        'The main way drops a ticket for every update on two heaps (piles with the biggest or smallest on top), and bins stale tickets when they reach the top.',
        'This way keeps a [[green|sorted ledger]]: only the prices that still count, smallest to biggest. A fix [[red|takes the old price out]] before the new one goes in, so nothing in it is ever stale.',
      ],
      note: 'Same machine, same answers. Here the questions are instant and the updates do the hard work.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer max and min',
        cards: [
          {
            title: 'Two piles',
            lines: ['a ticket on two heaps', 'bin stale tops later', 'update: a few swaps'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Sorted ledger',
            lines: ['only prices that count', 'fix: old one out first', 'update: slide up to n'],
            value: 'O(n) update',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the ledger: min and max sit at its ends.',
      },
    },
    {
      id: 'the-ends',
      label: 'Read the ends',
      title: 'Smallest left, biggest right',
      tone: 'orange',
      body: [
        'Write the prices that count in a row, [[blue|smallest]] on the left and [[orange|biggest]] on the right. Then minimum() is the left end and maximum() is the right end — just read them.',
        'The notebook still keeps time → price. It answers current(), and it tells us when an update is a fix.',
      ],
      note: 'The ledger must only hold prices that count. A fixed-away price left inside would still be read.',
      scene: {
        kind: 'array',
        headline: 'The ledger after three updates',
        rows: [
          { label: 'notebook', values: afterThree[0]!, showIndex: false },
          { label: 'ledger', values: afterThree[1]! },
        ],
        frames: [
          {
            hint: 'Times 1, 2, 3 have prices 10, 5, 8. The ledger holds them in order: 5, 8, 10.',
            pointers: [
              { row: 1, at: 0, label: 'min', tone: 'blue' },
              { row: 1, at: 2, label: 'max', tone: 'orange' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'minimum()', value: '5, the left end', tone: 'blue' },
              { label: 'maximum()', value: '10, the right end', tone: 'orange' },
            ],
          },
          {
            hint: 'If time 1 is fixed, its old 10 must leave the ledger — or max would still say 10.',
            pointers: [{ row: 1, at: 2, label: 'max', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            say: { text: 'a fix: take the old price out first', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'Normal day',
      title: 'Three prices, then questions',
      tone: 'green',
      body: [
        'Two rows: the [[teal|notebook]] (one box per time) and the [[green|ledger]] (prices in order, with box numbers). A new price goes in the first box whose price is at least as big — found by halving, like a dictionary.',
        'Each frame is one button press.',
      ],
      note: 'Bigger prices slide one box right to make room. That sliding is the slow part.',
      scene: {
        kind: 'array',
        headline: 'Notebook is time:price; ledger is sorted',
        rows: [
          { label: 'notebook', values: [_, _, _], showIndex: false },
          { label: 'ledger', values: [_, _, _] },
        ],
        frames: [
          {
            hint: 'update(1, 10): the ledger is empty, so 10 goes in box 0. The notebook writes 1:10.',
            values: [
              ['1:10', _, _],
              [10, _, _],
            ],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [call('update(1, 10)'), { label: 'goes in', value: 'box 0', tone: 'green' }],
          },
          {
            hint: 'update(2, 5): 5 is smaller than 10, so 5 takes box 0 and the 10 slides right to box 1.',
            values: [
              ['1:10', '2:5', _],
              [5, 10, _],
            ],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            hops: [{ row: 1, from: 0, to: 1, tone: 'orange', label: 'slide' }],
            board: [
              call('update(2, 5)'),
              { label: 'goes in', value: 'box 0', tone: 'green' },
              { label: 'slid', value: '1 price', tone: 'orange' },
            ],
          },
          {
            hint: 'update(3, 8): the first price at least 8 is the 10 in box 1. 8 goes there; 10 slides on.',
            values: afterThree,
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'orange', label: 'slide' }],
            board: [
              call('update(3, 8)'),
              { label: 'goes in', value: 'box 1', tone: 'green' },
              { label: 'slid', value: '1 price', tone: 'orange' },
            ],
          },
          {
            hint: 'current(): the latest time is 3, and the notebook says 8.',
            pointers: [{ row: 0, at: 2, label: 'latest', tone: 'teal' }],
            marks: [{ row: 0, from: 2, tone: 'teal', style: 'fill' }],
            board: [call('current()'), gives('8', 'teal')],
          },
          {
            hint: 'maximum(): read the right end of the ledger: 10. No checking, no bin.',
            pointers: [{ row: 1, at: 2, label: 'max', tone: 'orange' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'ring' }],
            board: [call('maximum()'), gives('10', 'orange')],
          },
        ],
      },
    },
    {
      id: 'fix-1',
      label: 'Fix: 10 → 3',
      title: 'Fix time 1: 10 becomes 3',
      tone: 'purple',
      body: [
        'update(1, 3) is a fix: the notebook already has a price for time 1. So first the old price, [[red|10]], is found in the ledger by halving, and taken out.',
        'Then 3 goes in at its spot like any new price. The ledger again holds only prices that count.',
      ],
      note: 'One button press, two jobs: take the old price out, then put the new one in.',
      scene: {
        kind: 'array',
        headline: 'Fixing time 1',
        rows: [
          { label: 'notebook', values: afterThree[0]!, showIndex: false },
          { label: 'ledger', values: afterThree[1]! },
        ],
        frames: [
          {
            hint: 'Where we left off: the notebook says 1:10, 2:5, 3:8 and the ledger is 5, 8, 10.',
            board: [{ label: 'so far', value: '3 updates' }],
          },
          {
            hint: 'update(1, 3): the notebook says time 1 had 10. Find 10 (box 2) and take it out.',
            values: [
              ['1:10', '2:5', '3:8'],
              [5, 8, _],
            ],
            marks: [{ row: 0, from: 0, tone: 'red', style: 'ring' }],
            board: [
              call('update(1, 3)'),
              { label: 'old price', value: '10', tone: 'red' },
              { label: 'found in', value: 'box 2', tone: 'red' },
            ],
            say: { text: 'it was the last box, so nothing slides', tone: 'faint' },
          },
          {
            hint: 'Now 3 goes in box 0, so 5 and 8 slide one box right. The notebook fixes time 1 to 3.',
            values: afterFirstFix,
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 1, tone: 'orange' },
              { row: 1, from: 1, to: 2, tone: 'orange' },
            ],
            board: [
              call('update(1, 3)'),
              { label: 'goes in', value: 'box 0', tone: 'green' },
              { label: 'slid', value: '2 prices', tone: 'orange' },
            ],
          },
          {
            hint: 'maximum(): the right end says 8. The old 10 is gone, so it can’t sneak back.',
            pointers: [{ row: 1, at: 2, label: 'max', tone: 'orange' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'ring' }],
            board: [call('maximum()'), gives('8', 'orange')],
          },
          {
            hint: 'minimum(): the left end says 3.',
            pointers: [{ row: 1, at: 0, label: 'min', tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'ring' }],
            board: [call('minimum()'), gives('3', 'blue')],
          },
        ],
      },
    },
    {
      id: 'fix-2',
      label: 'Fix: 3 → 9',
      title: 'Fix again: 3 becomes 9',
      tone: 'blue',
      body: [
        'update(1, 9) fixes time 1 a second time. The old price, [[red|3]], sits in box 0 — so taking it out makes 5 and 8 both slide left to close the gap.',
        'Then 9 goes on the right end: nothing is bigger, so nothing slides.',
      ],
      note: 'Out at the front, in at the back: how much slides depends on where the prices sit.',
      scene: {
        kind: 'array',
        headline: 'Fixing time 1 again',
        rows: [
          { label: 'notebook', values: afterFirstFix[0]!, showIndex: false },
          { label: 'ledger', values: afterFirstFix[1]! },
        ],
        frames: [
          {
            hint: 'Where we left off: the notebook says 1:3, 2:5, 3:8 and the ledger is 3, 5, 8.',
            board: [{ label: 'so far', value: '4 updates' }],
          },
          {
            hint: 'update(1, 9): time 1 had 3. Take 3 out of box 0; 5 and 8 slide one box left.',
            values: [
              ['1:3', '2:5', '3:8'],
              [5, 8, _],
            ],
            marks: [{ row: 0, from: 0, tone: 'red', style: 'ring' }],
            hops: [
              { row: 1, from: 1, to: 0, tone: 'orange' },
              { row: 1, from: 2, to: 1, tone: 'orange' },
            ],
            board: [
              call('update(1, 9)'),
              { label: 'old price', value: '3', tone: 'red' },
              { label: 'slid', value: '2 prices', tone: 'orange' },
            ],
          },
          {
            hint: '9 is bigger than every price left, so it goes in box 2. Nothing slides.',
            values: [
              ['1:9', '2:5', '3:8'],
              [5, 8, 9],
            ],
            marks: [{ row: 1, from: 2, tone: 'green', style: 'fill' }],
            board: [
              call('update(1, 9)'),
              { label: 'goes in', value: 'box 2', tone: 'green' },
              { label: 'slid', value: '0 prices', tone: 'orange' },
            ],
          },
          {
            hint: 'minimum(): the left end says 5. The old 3 was taken out, so it can’t answer.',
            pointers: [{ row: 1, at: 0, label: 'min', tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'ring' }],
            board: [call('minimum()'), gives('5', 'blue')],
          },
          {
            hint: 'current(): the latest time is still 3 — fixing time 1 didn’t change it. Answer 8.',
            pointers: [{ row: 0, at: 2, label: 'latest', tone: 'teal' }],
            marks: [{ row: 0, from: 2, tone: 'teal', style: 'fill' }],
            board: [call('current()'), gives('8', 'teal')],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the questions said',
      tone: 'pink',
      body: [
        'Six questions, six answers: [[pink|8, 10, 8, 3, 5, 8]] — the same as the two piles give.',
        'maximum() said 10, then 8, because the 10 was taken out by the fix. minimum() said 3, then 5. Every one was a single look.',
      ],
      note: 'Answers: 8, 10, 8, 3, 5, 8. No stale prices, so nothing ever went in a bin.',
      scene: {
        kind: 'array',
        headline: 'Each question and its answer',
        showIndex: false,
        rows: [
          { label: 'asked', values: ['cur', 'max', 'max', 'min', 'min', 'cur'] },
          { label: 'answer', values: [8, 10, 8, 3, 5, 8] },
        ],
        frames: [
          {
            hint: 'Teal: read from the notebook. Orange: the ledger’s right end. Blue: its left end.',
            marks: [
              { row: 1, from: 0, tone: 'teal', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 5, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'answers', value: '6', tone: 'pink' },
              { label: 'binned', value: 'none', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price of order',
      title: 'Questions are instant, updates slide',
      tone: 'orange',
      body: [
        'Halving finds a price’s spot fast. Making room is the slow part: at worst, every price slides one box. A fix can slide prices twice — once to take the old one out, once to let the new one in.',
        'In exchange, current(), minimum() and maximum() are one look, every time.',
      ],
      note: 'Lots of questions, few updates? The ledger shines. Lots of updates? The two piles win.',
      scene: {
        kind: 'growth',
        headline: 'Slides to make room for a price, at worst',
        rows: [
          { left: '3 prices', right: '3 slides' },
          { left: '1,000 prices', right: '1,000 slides' },
          { left: '1 million', right: '1 million slides' },
        ],
        mood: 'worried',
        footer: 'Two piles: about 20 swaps per update for a million.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'prices is the notebook and ordered is the ledger. sort.SearchInts is the halving search for a spot; the two copy lines are the slides, left and right.',
      ],
      note: 'append adds one empty box at the end; copy then slides the bigger prices along into it.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype StockPrice struct {\n\tprices     map[int]int\n\tordered    []int\n\tlatestTime int\n}\n\nfunc Constructor() StockPrice {\n\treturn StockPrice{prices: map[int]int{}}\n}\n\nfunc (sp *StockPrice) Update(timestamp, price int) {\n\tif previous, exists := sp.prices[timestamp]; exists {\n\t\tindex := sort.SearchInts(sp.ordered, previous)\n\t\tcopy(sp.ordered[index:], sp.ordered[index+1:])\n\t\tsp.ordered = sp.ordered[:len(sp.ordered)-1]\n\t}\n\tindex := sort.SearchInts(sp.ordered, price)\n\tsp.ordered = append(sp.ordered, 0)\n\tcopy(sp.ordered[index+1:], sp.ordered[index:])\n\tsp.ordered[index] = price\n\tsp.prices[timestamp] = price\n\tif timestamp > sp.latestTime {\n\t\tsp.latestTime = timestamp\n\t}\n}\n\nfunc (sp *StockPrice) Current() int {\n\treturn sp.prices[sp.latestTime]\n}\n\nfunc (sp *StockPrice) Maximum() int {\n\treturn sp.ordered[len(sp.ordered)-1]\n}\n\nfunc (sp *StockPrice) Minimum() int {\n\treturn sp.ordered[0]\n}',
        notes: [
          {
            match: 'prices     map[int]int',
            note: 'the notebook: time → price',
            tone: 'teal',
            role: 'setup',
            why: 'The notebook answers current() and spots fixes: a time already written means the old price must go.',
          },
          {
            match: 'ordered    []int',
            note: 'the ledger: prices that count, sorted',
            tone: 'green',
            role: 'setup',
            why: 'Only live prices, in order, so min and max are the two ends — no stale tickets like the heaps.',
          },
          {
            match: 'latestTime int',
            note: 'the latest time seen',
            tone: 'teal',
            role: 'setup',
            why: 'Reports come out of order, so the newest time is tracked separately.',
          },
          {
            match: 'return StockPrice{prices: map[int]int{}}',
            note: 'an empty notebook and ledger',
            tone: 'teal',
            role: 'result',
            why: 'No prices yet; the ledger starts as an empty slice.',
          },
          {
            match: 'if previous, exists := sp.prices[timestamp]; exists {',
            note: 'a fix? the old price must go',
            tone: 'red',
            role: 'lookup',
            why: 'A fixed price no longer counts, so it must leave the ledger or max could still say 10.',
          },
          {
            match: 'index := sort.SearchInts(sp.ordered, previous)',
            note: 'halve the ledger to find the old price',
            tone: 'red',
            role: 'lookup',
            why: "The ledger is sorted, so halving finds the old price's box in a few peeks.",
          },
          {
            match: 'copy(sp.ordered[index:], sp.ordered[index+1:])',
            note: 'slide the rest left over it',
            tone: 'orange',
            role: 'move',
            why: 'Closing the gap keeps the ledger in order, but may slide every price — the slow part.',
          },
          {
            match: 'sp.ordered = sp.ordered[:len(sp.ordered)-1]',
            note: 'the ledger is one box shorter',
            tone: 'red',
            role: 'update',
            why: 'The last box is a leftover copy after the slide.',
          },
          {
            match: 'index := sort.SearchInts(sp.ordered, price)',
            note: 'first box with a price at least this big',
            tone: 'green',
            role: 'lookup',
            why: 'The new price belongs just before the first price that is at least as big.',
          },
          {
            match: 'sp.ordered = append(sp.ordered, 0)',
            note: 'one box longer…',
            tone: 'green',
            role: 'push',
            why: 'Room for the new price at the end.',
          },
          {
            match: 'copy(sp.ordered[index+1:], sp.ordered[index:])',
            note: '…slide the bigger prices right',
            tone: 'orange',
            role: 'move',
            why: 'A fix can slide prices twice: once to take out, once to put in.',
          },
          {
            match: 'sp.ordered[index] = price',
            note: 'drop the new price in the gap',
            tone: 'green',
            role: 'store',
            why: 'The ledger stays sorted, so the ends stay correct.',
          },
          {
            match: 'sp.prices[timestamp] = price',
            note: 'write it, or fix it, in the notebook',
            tone: 'teal',
            role: 'store',
            why: 'The notebook always holds the right price for each time.',
          },
          {
            match: 'if timestamp > sp.latestTime {',
            note: 'a later time? new latest',
            tone: 'teal',
            role: 'compare',
            why: 'An old time being fixed must not change which time is the latest.',
          },
          {
            match: 'sp.latestTime = timestamp',
            note: 'remember the newest time',
            tone: 'teal',
            role: 'update',
            why: 'current() reads the price at this time.',
          },
          {
            match: 'return sp.prices[sp.latestTime]',
            note: "the notebook's price at the latest time",
            tone: 'teal',
            role: 'result',
            why: 'If the latest time was fixed, the notebook already holds the fixed price.',
          },
          {
            match: 'return sp.ordered[len(sp.ordered)-1]',
            note: 'maximum: the right end',
            tone: 'orange',
            role: 'result',
            why: 'The biggest live price sits at the right end: one look, never stale.',
          },
          {
            match: 'return sp.ordered[0]',
            note: 'minimum: the left end',
            tone: 'blue',
            role: 'result',
            why: 'The smallest live price sits at the left end: one look.',
          },
        ],
        cost: {
          time: 'update slides up to n prices → O(n); questions O(1)',
          space: 'the notebook + the ledger, one price per time → O(n)',
        },
      },
    },
  ],
};

export default spec;
