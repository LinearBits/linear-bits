import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): cards 5, 2, 8, 3, 9, 4 → medians 5, 3.5, 5, 4, 5, 4.5.
 * Ordered stream insertion, from the Go run (spot found by sort.SearchInts, cards slid):
 *   add 5 → spot 0, 0 slid → [5]            median 5
 *   add 2 → spot 0, 1 slid → [2 5]          median 3.5
 *   add 8 → spot 2, 0 slid → [2 5 8]        median 5
 *   add 3 → spot 1, 2 slid → [2 3 5 8]      median 4
 *   add 9 → spot 4, 0 slid → [2 3 5 8 9]    median 5
 *   add 4 → spot 2, 3 slid → [2 3 4 5 8 9]  median 4.5      6 slides in all
 * Up close (add 4): SearchInts peeks spot 2 (5 ≥ 4 → j = 2), spot 1 (3 < 4 → i = 2) → spot 2.
 * Then append(0) → [2 3 5 8 9 0], copy → [2 3 5 5 8 9], values[2] = 4 → [2 3 4 5 8 9].
 */

const _ = '';

type Pointers = NonNullable<ArrayFrame['pointers']>;

/** The middle pointer(s) findMedian reads for a line of `count` cards. */
const middle = (count: number): Pointers =>
  count % 2 === 1
    ? [{ at: Math.floor(count / 2), label: 'mid', tone: 'pink' }]
    : [
        { at: count / 2 - 1, label: 'mid−1', tone: 'pink' },
        { at: count / 2, label: 'mid', tone: 'pink' },
      ];

const press = (card: number, median: string, slid: number) => [
  { label: 'call', value: `addNum(${card})`, tone: 'green' as const },
  { label: 'then', value: 'findMedian()' },
  { label: 'gives', value: median, tone: 'pink' as const },
  { label: 'slid', value: String(slid), tone: 'orange' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-find-median-from-data-stream',
  solution: {
    approachId: 'ordered-stream-insertion',
    label: 'Ordered stream insertion',
    file: 'variants/ordered-stream-insertion.go',
  },
  title: 'Find Median with one sorted line',
  kicker: 'Keep every card in order; the middle is just a spot number away',
  steps: [
    {
      id: 'story',
      label: 'The middle card',
      title: 'Shout the middle card',
      tone: 'teal',
      body: [
        'A friend deals you number cards, one at a time: [[teal|5, 2, 8, 3, 9, 4]]. After every card you must shout the **middle** value of all your cards so far.',
        'Odd number of cards: line them up in order and take the one in the middle. Even number: there are two middle cards, so shout the value halfway between them.',
      ],
      note: 'The middle value has a name: the **median**. For 2, 3, 5, 8 it is halfway between 3 and 5, which is 4.',
      scene: {
        kind: 'story',
        headline: 'A new card, then: what’s the middle?',
        props: [
          { icon: 'person', label: 'Dealer', sub: 'one card at a time', tone: 'pink' },
          { icon: 'cards', label: 'Your cards', sub: '5 2 8 3 9 4', tone: 'teal', badge: '6' },
          { icon: 'bulb', label: 'Middle value', sub: 'after every card', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'deal', tone: 'faint' },
          { from: 1, to: 2, label: 'shout', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep all the cards in one line, in order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or one long line?',
      tone: 'pink',
      body: [
        'The main way splits the cards into a low pile and a high pile, whose two tops meet in the middle. Adding a card takes only a few climbs.',
        'This way is simpler: keep **every** card in [[green|one line, smallest first]]. The middle is easy to read. The price: each new card makes the bigger cards [[orange|slide over]] to make room.',
      ],
      note: 'Both buttons still work the same: addNum(num) takes a card, findMedian() says the middle.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the middle handy',
        cards: [
          {
            title: 'Two piles',
            lines: ['low pile + high pile', 'their tops meet in the middle', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'One sorted line',
            lines: [
              'all cards, smallest first',
              'new card: bigger ones slide',
              'middle = a spot number',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Cost to add one card. Reading the middle is O(1) in both.',
      },
    },
    {
      id: 'key-idea',
      label: 'The middle spot',
      title: 'In a sorted line, the middle is a spot',
      tone: 'orange',
      body: [
        'If the line is always in order, nobody has to search for the middle. Count the cards and halve it: [[pink|middle = count ÷ 2]], rounded down. Spots count from 0.',
        'Odd count: the card at spot middle is the median. Even count: the median is halfway between spots [[pink|middle − 1 and middle]].',
      ],
      note: 'This is why findMedian() is instant: it never looks at more than two cards.',
      scene: {
        kind: 'array',
        headline: 'Read the middle without searching',
        rows: [{ label: 'line', values: [2, 3, 5, 8, 9, _] }],
        frames: [
          {
            hint: '5 cards: middle = 5 ÷ 2 = 2 (rounded down). Spot 2 holds 5, so the median is 5.',
            pointers: middle(5),
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'count', value: '5 (odd)' },
              { label: 'middle', value: '5 ÷ 2 = 2', tone: 'pink' },
              { label: 'median', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '6 cards: middle = 6 ÷ 2 = 3. Spots 2 and 3 hold 4 and 5: halfway is 4.5.',
            values: [[2, 3, 4, 5, 8, 9]],
            fresh: true,
            pointers: middle(6),
            marks: [{ from: 2, to: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'count', value: '6 (even)' },
              { label: 'middle', value: '6 ÷ 2 = 3', tone: 'pink' },
              { label: 'median', value: '(4 + 5) ÷ 2 = 4.5', tone: 'pink' },
            ],
            say: { text: 'the hard part is keeping the line in order', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'up-close',
      label: 'One card up close',
      title: 'Card 4 arrives: find, slide, drop',
      tone: 'purple',
      body: [
        'First find the new card’s spot: the [[purple|first card that is at least 4]]. A halving search finds it in a couple of peeks, like looking up a word in a dictionary.',
        'Then make room: add a box at the end, [[orange|slide]] every card from that spot one box right, and drop 4 in.',
      ],
      note: '**low** is the first spot still in play; **high** is one past the last. They meet at the answer.',
      scene: {
        kind: 'array',
        headline: 'Line 2 3 5 8 9, then addNum(4)',
        rows: [{ label: 'line', values: [2, 3, 5, 8, 9, _] }],
        frames: [
          {
            hint: 'Card 4 arrives. Search the 5 cards: low = 0, high = 5 (one past the last card).',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'call', value: 'addNum(4)', tone: 'green' }],
          },
          {
            hint: 'Peek at spot 2: 5. That is at least 4, so the spot is here or before it. high = 2.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'peek', tone: 'purple' },
              { at: 2, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '5 ≥ 4', tone: 'purple' },
              { label: 'high', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Peek at spot 1: 3. Smaller than 4, so the spot is after it. low = 2 and low meets high.',
            pointers: [
              { at: 1, label: 'peek', tone: 'purple' },
              { at: 2, label: 'low', tone: 'blue' },
              { at: 2, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 3, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '3 < 4', tone: 'purple' },
              { label: 'low', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 4 belongs in spot 2. First the line grows by one box at the end, holding 0.',
            values: [[2, 3, 5, 8, 9, 0]],
            pointers: [{ at: 2, label: 'spot', tone: 'green' }],
            marks: [{ from: 5, tone: 'orange', style: 'fill' }],
            board: [{ label: 'spot', value: '2', tone: 'green' }],
          },
          {
            hint: 'Slide: 9, 8 and 5 each move one box right. For a moment, 5 sits in spots 2 and 3.',
            values: [[2, 3, 5, 5, 8, 9]],
            pointers: [{ at: 2, label: 'spot', tone: 'green' }],
            hops: [
              { from: 2, to: 3, tone: 'orange' },
              { from: 3, to: 4, tone: 'orange' },
              { from: 4, to: 5, tone: 'orange' },
            ],
            board: [{ label: 'slid', value: '3 cards', tone: 'orange' }],
          },
          {
            hint: '4 drops into spot 2. The line is in order again: 2 3 4 5 8 9.',
            values: [[2, 3, 4, 5, 8, 9]],
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, to: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'slid', value: '3 cards', tone: 'orange' },
              { label: 'line', value: '6 cards' },
            ],
            say: { text: 'every card bigger than 4 had to move', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Deal all six',
      title: 'Six cards, six middles',
      tone: 'green',
      body: [
        'Start with an empty line. Each frame is one card: it [[green|drops into its spot]], the bigger cards [[orange|slide right]], then findMedian() reads the [[pink|middle]].',
        'A crossed-out number is a card that slid away from that box.',
      ],
      note: 'Cards 8 and 9 were the biggest so far, so they went on the end and nobody slid.',
      scene: {
        kind: 'array',
        headline: 'Cards 5, 2, 8, 3, 9, 4',
        rows: [{ label: 'line', values: [5, _, _, _, _, _] }],
        frames: [
          {
            hint: '5 drops into the empty line at spot 0. One card: the middle is 5.',
            pointers: middle(1),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: press(5, '5', 0),
          },
          {
            hint: '2 belongs in spot 0, so 5 slides right. Two cards: halfway between 2 and 5 is 3.5.',
            values: [[2, 5, _, _, _, _]],
            pointers: middle(2),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [{ from: 0, to: 1, tone: 'orange' }],
            board: press(2, '3.5', 1),
          },
          {
            hint: '8 is the biggest, so it goes on the end at spot 2. Three cards: the middle is 5.',
            values: [[2, 5, 8, _, _, _]],
            pointers: middle(3),
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: press(8, '5', 0),
          },
          {
            hint: '3 belongs in spot 1, so 8 and 5 slide right. Halfway between 3 and 5 is 4.',
            values: [[2, 3, 5, 8, _, _]],
            pointers: middle(4),
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            hops: [
              { from: 1, to: 2, tone: 'orange' },
              { from: 2, to: 3, tone: 'orange' },
            ],
            board: press(3, '4', 2),
          },
          {
            hint: '9 is the biggest, so it goes on the end at spot 4. Five cards: the middle is 5.',
            values: [[2, 3, 5, 8, 9, _]],
            pointers: middle(5),
            marks: [{ from: 4, tone: 'green', style: 'fill' }],
            board: press(9, '5', 0),
          },
          {
            hint: '4 belongs in spot 2, so 9, 8 and 5 slide right. Halfway between 4 and 5 is 4.5.',
            values: [[2, 3, 4, 5, 8, 9]],
            pointers: middle(6),
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            hops: [
              { from: 2, to: 3, tone: 'orange' },
              { from: 3, to: 4, tone: 'orange' },
              { from: 4, to: 5, tone: 'orange' },
            ],
            board: press(4, '4.5', 3),
            say: { text: 'middles: 5, 3.5, 5, 4, 5, 4.5', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What findMedian() said',
      tone: 'pink',
      body: [
        'Six cards, six middles — the same answers as the two piles give. After an odd number of cards the answer is a real card; after an even number it can be a half, like [[pink|3.5]].',
        'The slid row shows the work: [[orange|6 slides]] in all, for only 6 cards.',
      ],
      note: 'Answers: 5, 3.5, 5, 4, 5, 4.5.',
      scene: {
        kind: 'array',
        headline: 'Each card, its slides, and the middle after it',
        showIndex: false,
        rows: [
          { label: 'card', values: [5, 2, 8, 3, 9, 4] },
          { label: 'slid', values: [0, 1, 0, 2, 0, 3] },
          { label: 'middle', values: [5, 3.5, 5, 4, 5, 4.5] },
        ],
        frames: [
          {
            hint: 'Green: one middle card (odd count). Pink: halfway between two (even count).',
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 5, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'fill' },
              { row: 2, from: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'odd count', value: 'one card', tone: 'green' },
              { label: 'even count', value: 'two cards', tone: 'pink' },
              { label: 'slides', value: '6 in all', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many slides',
      title: 'Slides grow with the line',
      tone: 'red',
      body: [
        'A small new card lands near the front, so almost every card has to slide. With n cards in the line, one addNum can mean up to **n slides**.',
        'Finding the spot is fast (a halving search). The sliding is what makes this way slower than the two piles, which need only about 20 climbs for a million cards.',
      ],
      note: 'findMedian() stays instant either way: count ÷ 2, then read one or two spots.',
      scene: {
        kind: 'growth',
        headline: 'Cards that may slide for one new card',
        rows: [
          { left: '6 cards', right: 'up to 6 slides' },
          { left: '1,000 cards', right: 'up to 1,000 slides' },
          { left: '1 million', right: 'up to 1 million' },
        ],
        mood: 'worried',
        footer: 'Fine for a small stream; the two piles win on a huge one.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the one line of cards. AddNum finds the spot with sort.SearchInts, makes room with append and copy, then drops the card in. FindMedian reads the middle spot or two.',
      ],
      note: 'copy moves the cards from the spot onwards one box right in one go — that is the slide.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype MedianFinder struct {\n\tvalues []int\n}\n\nfunc Constructor() MedianFinder {\n\treturn MedianFinder{}\n}\n\nfunc (m *MedianFinder) AddNum(num int) {\n\tindex := sort.SearchInts(m.values, num)\n\tm.values = append(m.values, 0)\n\tcopy(m.values[index+1:], m.values[index:])\n\tm.values[index] = num\n}\n\nfunc (m *MedianFinder) FindMedian() float64 {\n\tmiddle := len(m.values) / 2\n\tif len(m.values)%2 == 1 {\n\t\treturn float64(m.values[middle])\n\t}\n\treturn float64(m.values[middle-1]+m.values[middle]) / 2\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: "Go's ready-made halving search",
            tone: 'purple',
            role: 'setup',
            why: "sort.SearchInts finds a card's spot in a few peeks, so only the sliding costs real time.",
          },
          {
            match: 'values []int',
            note: 'the one line of cards, smallest first',
            tone: 'teal',
            role: 'setup',
            why: "One sorted line replaces the main way's two piles; the middle is always at a known spot.",
          },
          {
            match: 'return MedianFinder{}',
            note: 'an empty line of cards',
            tone: 'teal',
            role: 'result',
            why: 'A nil slice works as an empty line; append grows it as cards arrive.',
          },
          {
            match: 'index := sort.SearchInts(m.values, num)',
            note: 'find the spot: first card ≥ num',
            tone: 'purple',
            role: 'lookup',
            why: 'The halving search is quick — for card 4 in 2 3 5 8 9 it lands on spot 2, where 5 sits.',
          },
          {
            match: 'm.values = append(m.values, 0)',
            note: 'grow the line by one box',
            tone: 'orange',
            role: 'push',
            why: 'The line needs one more box so the bigger cards have room to slide right.',
          },
          {
            match: 'copy(m.values[index+1:], m.values[index:])',
            note: 'slide the bigger cards one box right',
            tone: 'orange',
            role: 'move',
            why: 'This slide keeps the line sorted, but can move up to n cards — the cost the two piles avoid.',
          },
          {
            match: 'm.values[index] = num',
            note: 'drop the new card into its spot',
            tone: 'green',
            role: 'store',
            why: 'The freed box sits between smaller and bigger cards, so the line stays in order.',
          },
          {
            match: 'middle := len(m.values) / 2',
            note: 'the middle spot: count ÷ 2',
            tone: 'pink',
            role: 'setup',
            why: 'In a sorted line, nobody searches for the middle — counting and halving gives its spot.',
          },
          {
            match: 'if len(m.values)%2 == 1 {',
            note: 'odd count: one middle card',
            tone: 'pink',
            role: 'branch',
            why: 'An odd count has one true middle card; an even count has two.',
          },
          {
            match: 'return float64(m.values[middle])',
            note: 'read the middle card',
            tone: 'pink',
            role: 'result',
            why: 'With 5 cards, spot 2 has two cards on each side, so it is the median.',
          },
          {
            match: 'return float64(m.values[middle-1]+m.values[middle]) / 2',
            note: 'even: halfway between the two',
            tone: 'pink',
            role: 'result',
            why: 'Dividing as a float keeps halves like 3.5 instead of rounding them away.',
          },
        ],
        cost: {
          time: 'addNum: search + slide → O(n). findMedian: O(1)',
          space: 'every card sits in the one line → O(n)',
        },
      },
    },
  ],
};

export default spec;
