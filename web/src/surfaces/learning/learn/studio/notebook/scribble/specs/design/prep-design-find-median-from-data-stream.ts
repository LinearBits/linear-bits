import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: cards 5, 2, 8, 3, 9, 4 → medians 5, 3.5, 5, 4, 5, 4.5.
 * Piles after each addNum, from the catalog solution (low pile, top first | high pile, top first):
 *   5 |  ·  2 | 5  ·  5 2 | 8  ·  3 2 | 5 8  ·  5 3 2 | 8 9  ·  4 3 2 | 5 8 9
 * Moves: 5 over + back · 5 over · 8 over, 5 back · 5 over · 9 over, 5 back · 5 over.
 * Pile tree (step 4): max pile from pushes 5, 3, 4, 1 = [5 3 4 1]; push 8 → [8 5 4 1 3], 2 swaps.
 *
 * The two piles are drawn as one line of slots, each pile in order with its top
 * next to the middle (L0 and R0). The real piles only keep their tops in place;
 * the note in step 5 says so.
 */

const pileTree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 10 },
    { id: '1', x: 28, y: 50 },
    { id: '2', x: 72, y: 50 },
    { id: '3', x: 14, y: 90 },
    { id: '4', x: 42, y: 90 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
  ],
};

const SMALL = ['L0', 'L1', 'L2'];
const BIG = ['R0', 'R1', 'R2'];

const line: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'new', x: 50, y: 10 },
    { id: 'L2', x: 8, y: 78 },
    { id: 'L1', x: 23, y: 78 },
    { id: 'L0', x: 38, y: 78 },
    { id: 'R0', x: 62, y: 78 },
    { id: 'R1', x: 77, y: 78 },
    { id: 'R2', x: 92, y: 78 },
  ],
  edges: [],
};

const piles: Omit<GraphScene, 'frames' | 'headline'> = {
  ...line,
  edges: [
    { from: 'new', to: 'L0', hidden: true, directed: true },
    { from: 'L0', to: 'R0', hidden: true, directed: true },
    { from: 'R0', to: 'L0', hidden: true, directed: true },
  ],
};

/**
 * Low pile (top first) and high pile (top first) → labels, tones, "top" tags
 * and hidden empty slots. `card` shows the arriving card in the `new` slot.
 */
function show(
  small: number[],
  big: number[],
  card?: number,
): Pick<GraphFrame, 'labels' | 'tones' | 'tags' | 'hide'> {
  const labels: Record<string, string> = {};
  const tones: Record<string, 'blue' | 'orange' | 'green'> = {};
  const tags: Record<string, string> = {};
  const hide: string[] = [];
  SMALL.forEach((id, i) => {
    const value = small[i];
    if (value === undefined) hide.push(id);
    else {
      labels[id] = String(value);
      tones[id] = 'blue';
    }
  });
  BIG.forEach((id, i) => {
    const value = big[i];
    if (value === undefined) hide.push(id);
    else {
      labels[id] = String(value);
      tones[id] = 'orange';
    }
  });
  if (card === undefined) hide.push('new');
  else {
    labels.new = String(card);
    tones.new = 'green';
  }
  if (small.length) tags.L0 = 'top';
  if (big.length) tags.R0 = 'top';
  return { labels, tones, tags, hide };
}

const sizes = (small: number, big: number) => [
  { label: 'low pile', value: `${small} card${small === 1 ? '' : 's'}`, tone: 'blue' as const },
  { label: 'high pile', value: `${big} card${big === 1 ? '' : 's'}`, tone: 'orange' as const },
];

const press = (card: number, median: string) => [
  { label: 'call', value: `addNum(${card})`, tone: 'green' as const },
  { label: 'then', value: 'findMedian()' },
  { label: 'gives', value: median, tone: 'pink' as const },
];

const dropIn = { from: 'new', to: 'L0', tone: 'green' as const };
const over = { from: 'L0', to: 'R0', tone: 'orange' as const };
const back = { from: 'R0', to: 'L0', tone: 'blue' as const };

const spec: ScribbleSpec = {
  itemId: 'prep-design-find-median-from-data-stream',
  title: 'How Find Median from Data Stream works',
  kicker: 'A dealer’s cards, two piles on a balance, and the two tops that meet',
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
        footer: 'Even count → halfway between the two middle cards.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The card machine has two buttons',
      tone: 'blue',
      body: [
        '[[green|addNum(num)]] takes the next card. [[pink|findMedian()]] says the middle value of every card taken so far.',
        'In this problem the two buttons take turns: add a card, ask for the middle, add a card, ask again…',
      ],
      note: 'Both buttons must stay fast, even after a million cards.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'addNum(num)',
            lines: ['take the next card', 'keep it somewhere smart', 'says nothing back'],
            tone: 'green',
            icon: 'cards',
          },
          {
            title: 'findMedian()',
            lines: ['odd count: the middle card', 'even: halfway between', 'the two middle cards'],
            tone: 'pink',
            icon: 'bulb',
          },
        ],
        footer: 'Six cards → six adds and six middles.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Keep all the cards in a line?',
      tone: 'red',
      body: [
        'Tempting idea: keep every card in one line, smallest to biggest. Then the middle is easy to read.',
        'But each new card must squeeze into its place, and every bigger card slides over to make room. With a huge line, that is a huge slide — on **every** card.',
      ],
      note: 'Reading the middle is fast. Keeping the whole line in order is the slow part.',
      scene: {
        kind: 'growth',
        headline: 'Cards that may slide for one new card',
        rows: [
          { left: '6 cards', right: 'up to 6 slides' },
          { left: '1,000 cards', right: 'up to 1,000 slides' },
          { left: '1 million', right: '1 million slides' },
        ],
        mood: 'worried',
        footer: 'We only need the two middle cards. Keep only those handy?',
      },
    },
    {
      id: 'pile',
      label: 'What a heap is',
      title: 'A pile with the biggest on top',
      tone: 'purple',
      body: [
        'A **heap** is a pile where the biggest card is always on top. Each card sits on at most two cards, and it is never smaller than them. That is the only rule.',
        'A new card goes in at the bottom and climbs: while it is bigger than the card above it, they [[purple|swap]]. Taking the top card off works the same way, downwards.',
      ],
      note: 'A pile of a million cards is only about 20 levels tall, so a card never climbs more than about 20 times.',
      scene: {
        ...pileTree,
        headline: 'Add 8 to the pile 5, 3, 4, 1',
        frames: [
          {
            hint: 'Every card is at least as big as the cards under it, so 5 is on top.',
            labels: { '0': '5', '1': '3', '2': '4', '3': '1' },
            nodes: { '0': 'current' },
            tones: { '0': 'purple' },
            hide: ['4'],
          },
          {
            hint: 'Card 8 arrives. It lands in the next free spot at the bottom, under the 3.',
            labels: { '0': '5', '1': '3', '2': '4', '3': '1', '4': '8' },
            nodes: { '4': 'current' },
            tones: { '4': 'green' },
          },
          {
            hint: '8 is bigger than the 3 above it → swap. 8 climbs one level.',
            labels: { '0': '5', '1': '8', '2': '4', '3': '1', '4': '3' },
            nodes: { '1': 'current' },
            tones: { '1': 'green' },
            edges: [{ from: '1', to: '4', tone: 'purple' }],
          },
          {
            hint: '8 is bigger than the 5 above it → swap. 8 is on top now.',
            labels: { '0': '8', '1': '5', '2': '4', '3': '1', '4': '3' },
            nodes: { '0': 'current' },
            tones: { '0': 'green' },
            edges: [{ from: '0', to: '1', tone: 'purple' }],
            board: [
              { label: 'top', value: '8', tone: 'green' },
              { label: 'swaps', value: '2', tone: 'purple' },
            ],
            say: { text: 'flip the rule → a pile with the smallest on top', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'two-piles',
      label: 'Two piles',
      title: 'Split the cards into two piles',
      tone: 'green',
      body: [
        'Put the smaller half of your cards in a [[blue|low pile]], with its **biggest** card on top. Put the bigger half in a [[orange|high pile]], with its **smallest** card on top.',
        'Now the two tops are exactly the two middle cards. They sit side by side, like two friends shaking hands across the middle.',
      ],
      note: 'We draw each pile in order so you can check it. A real pile is a tree like the one in the last step: only its top is sure to be in place.',
      scene: {
        ...line,
        headline: 'Cards 5, 2, 8, 3 in two piles',
        frames: [
          {
            hint: 'The low pile holds the smaller half, 2 and 3. Its top is its biggest: 3.',
            ...show([3, 2], [5, 8]),
            nodes: { L0: 'current', R0: 'dim', R1: 'dim' },
            board: sizes(2, 2).slice(0, 1),
          },
          {
            hint: 'The high pile holds the bigger half, 5 and 8. Its top is its smallest: 5.',
            ...show([3, 2], [5, 8]),
            nodes: { R0: 'current', L0: 'dim', L1: 'dim' },
            board: sizes(2, 2).slice(1),
          },
          {
            hint: 'The two tops are the two middle cards: halfway between 3 and 5 is 4.',
            ...show([3, 2], [5, 8]),
            nodes: { L0: 'current', R0: 'current' },
            board: sizes(2, 2),
            say: { text: 'middle = (3 + 5) ÷ 2 = 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'balance',
      label: 'Keep it balanced',
      title: 'The piles stay balanced',
      tone: 'orange',
      body: [
        'One rule keeps the tops in the middle: the [[blue|low pile]] has the same number of cards as the [[orange|high pile]], or exactly **one more**.',
        'Then [[pink|findMedian()]] only looks at the tops. Same size: halfway between the two tops. The low pile has one extra card: its top is the middle card.',
      ],
      note: 'Like a balance scale: the low side may be heavier by one card, never more, and never lighter.',
      scene: {
        kind: 'cards',
        headline: 'findMedian() reads only the two tops',
        cards: [
          {
            title: 'Same size',
            lines: ['piles 2 3 | 5 8', 'halfway between tops', '(3 + 5) ÷ 2'],
            value: '4',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Low pile +1',
            lines: ['piles 2 3 5 | 8 9', 'the low pile’s top', 'is the middle card'],
            value: '5',
            tone: 'orange',
            icon: 'scale',
          },
        ],
        footer: 'No looking through the piles. Only the tops.',
      },
    },
    {
      id: 'up-close',
      label: 'One card up close',
      title: 'Card 9 arrives: the three moves',
      tone: 'purple',
      body: [
        'Every card does the same dance. It [[green|drops on the low pile]]. The low pile’s top [[orange|crosses over]] to the high pile. If the high pile now has more cards, its top [[blue|comes back]].',
        'No thinking about where the card belongs — the dance always puts it on the right side.',
      ],
      note: 'Crossing over makes sure no card in the low pile is bigger than a card in the high pile.',
      scene: {
        ...piles,
        headline: 'Piles 2 3 | 5 8, then addNum(9)',
        frames: [
          {
            hint: 'Card 9 arrives. Every new card goes on the low pile first.',
            ...show([3, 2], [5, 8], 9),
            edges: [{ ...dropIn, style: 'dashed' }],
            board: [{ label: 'call', value: 'addNum(9)', tone: 'green' }, ...sizes(2, 2)],
          },
          {
            hint: '9 is the biggest card in the low pile, so it sits on top.',
            ...show([9, 3, 2], [5, 8]),
            nodes: { L0: 'current' },
            board: [{ label: 'call', value: 'addNum(9)', tone: 'green' }, ...sizes(3, 2)],
          },
          {
            hint: 'The low pile’s top always crosses over. 9 lands in the high pile.',
            ...show([3, 2], [5, 8, 9]),
            edges: [over],
            board: [{ label: 'call', value: 'addNum(9)', tone: 'green' }, ...sizes(2, 3)],
          },
          {
            hint: 'High pile 3, low pile 2: too heavy! Its top, 5, comes back.',
            ...show([5, 3, 2], [8, 9]),
            edges: [back],
            board: [{ label: 'call', value: 'addNum(9)', tone: 'green' }, ...sizes(3, 2)],
          },
          {
            hint: 'Balanced again. Odd count, so the middle is the low pile’s top: 5.',
            ...show([5, 3, 2], [8, 9]),
            nodes: { L0: 'current' },
            board: [{ label: 'findMedian()', value: '5', tone: 'pink' }, ...sizes(3, 2)],
            say: { text: '9 ended up in the high pile — right where it belongs', tone: 'purple' },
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
        'Start with two empty piles. Each frame is one card: [[green|drop in]], [[orange|cross over]], and maybe [[blue|come back]]. Then ask for the middle.',
        'Watch the low pile always end with the same number of cards as the high pile, or one more.',
      ],
      note: 'Card 5 crosses over and comes straight back: the low pile may never have fewer cards than the high one.',
      scene: {
        ...piles,
        headline: 'Cards 5, 2, 8, 3, 9, 4',
        frames: [
          {
            hint: '5 drops in, crosses over, and comes straight back. One card: the middle is 5.',
            ...show([5], [], 5),
            labels: { new: '5', L0: '5', R0: '' },
            hide: ['L1', 'L2', 'R1', 'R2'],
            nodes: { R0: 'dim' },
            edges: [dropIn, over, back],
            board: press(5, '5'),
          },
          {
            hint: '2 drops in; the top, 5, crosses over. Halfway between 2 and 5 is 3.5.',
            ...show([2], [5], 2),
            edges: [dropIn, over],
            board: press(2, '3.5'),
          },
          {
            hint: '8 drops in on top and crosses over. High pile too heavy, so 5 comes back.',
            ...show([5, 2], [8], 8),
            edges: [dropIn, over, back],
            board: press(8, '5'),
          },
          {
            hint: '3 drops in under the 5; the top, 5, crosses over. Halfway between 3 and 5: 4.',
            ...show([3, 2], [5, 8], 3),
            edges: [dropIn, over],
            board: press(3, '4'),
          },
          {
            hint: '9 drops in on top and crosses over; 5 comes back. The low pile’s top: 5.',
            ...show([5, 3, 2], [8, 9], 9),
            edges: [dropIn, over, back],
            board: press(9, '5'),
          },
          {
            hint: '4 drops in under the 5; 5 crosses over. Halfway between 4 and 5 is 4.5.',
            ...show([4, 3, 2], [5, 8, 9], 4),
            edges: [dropIn, over],
            board: press(4, '4.5'),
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
        'Six cards, six middles. After an odd number of cards the answer is a real card. After an even number it can be a half, like [[pink|3.5]].',
        'Check the last one: 2 3 4 5 8 9 in order. The two middle cards are 4 and 5, and halfway between them is 4.5.',
      ],
      note: 'Answers: 5, 3.5, 5, 4, 5, 4.5.',
      scene: {
        kind: 'array',
        headline: 'Each card and the middle after it',
        showIndex: false,
        rows: [
          { label: 'card', values: [5, 2, 8, 3, 9, 4] },
          { label: 'middle', values: [5, 3.5, 5, 4, 5, 4.5] },
        ],
        frames: [
          {
            hint: 'Pink: halfway between two tops (even count). Green: the low pile’s top.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'odd count', value: 'one top', tone: 'green' },
              { label: 'even count', value: 'two tops', tone: 'pink' },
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
        'lo is the low pile and hi is the high pile. Go’s container/heap does the climbing and sinking; each pile type only says which card wins the top spot.',
      ],
      note: 'AddNum always does the same dance, so it never has to decide which pile a card belongs to.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype maxH []int\n\nfunc (h maxH) Len() int            { return len(h) }\nfunc (h maxH) Less(i, j int) bool  { return h[i] > h[j] }\nfunc (h maxH) Swap(i, j int)       { h[i], h[j] = h[j], h[i] }\nfunc (h *maxH) Push(x interface{}) { *h = append(*h, x.(int)) }\nfunc (h *maxH) Pop() interface{}   { old := *h; x := old[len(old)-1]; *h = old[:len(old)-1]; return x }\n\ntype minH []int\n\nfunc (h minH) Len() int            { return len(h) }\nfunc (h minH) Less(i, j int) bool  { return h[i] < h[j] }\nfunc (h minH) Swap(i, j int)       { h[i], h[j] = h[j], h[i] }\nfunc (h *minH) Push(x interface{}) { *h = append(*h, x.(int)) }\nfunc (h *minH) Pop() interface{}   { old := *h; x := old[len(old)-1]; *h = old[:len(old)-1]; return x }\n\ntype MedianFinder struct {\n\tlo maxH\n\thi minH\n}\n\nfunc Constructor() MedianFinder { return MedianFinder{} }\n\nfunc (m *MedianFinder) AddNum(num int) {\n\theap.Push(&m.lo, num)\n\theap.Push(&m.hi, heap.Pop(&m.lo))\n\tif m.hi.Len() > m.lo.Len() {\n\t\theap.Push(&m.lo, heap.Pop(&m.hi))\n\t}\n}\n\nfunc (m *MedianFinder) FindMedian() float64 {\n\tif m.lo.Len() > m.hi.Len() {\n\t\treturn float64(m.lo[0])\n\t}\n\treturn float64(m.lo[0]+m.hi[0]) / 2.0\n}\n',
        notes: [
          {
            match: 'import "container/heap"',
            note: 'Go’s ready-made pile helpers',
            tone: 'purple',
            role: 'setup',
            why: 'heap does the climbing and sinking swaps for us; we only say which card wins.',
          },
          {
            match: 'func (h maxH) Less(i, j int) bool',
            note: 'bigger wins: biggest card on top',
            tone: 'blue',
            role: 'compare',
            why: 'The low pile must show its biggest card, the one closest to the middle.',
          },
          {
            match: 'func (h *maxH) Push',
            note: 'add a card at the bottom',
            tone: 'blue',
            role: 'push',
            why: 'heap.Push puts the card in the next free spot, then lets it climb, like 8 did.',
          },
          {
            match: 'func (h *maxH) Pop',
            note: 'take the last spot off',
            tone: 'blue',
            role: 'pop',
            why: 'heap.Pop first swaps the top to the end, so this hands back the top card.',
          },
          {
            match: 'func (h minH) Less(i, j int) bool',
            note: 'smaller wins: smallest card on top',
            tone: 'orange',
            role: 'compare',
            why: 'The high pile must show its smallest card, the other one closest to the middle.',
          },
          {
            match: 'func (h *minH) Push',
            note: 'add a card at the bottom',
            tone: 'orange',
            role: 'push',
            why: 'Same helper as the low pile; only the Less rule differs.',
          },
          {
            match: 'func (h *minH) Pop',
            note: 'take the last spot off',
            tone: 'orange',
            role: 'pop',
            why: 'heap.Pop moves the smallest card to the end first, so this returns it.',
          },
          {
            match: 'lo maxH',
            note: 'the low pile: the smaller half',
            tone: 'blue',
            role: 'setup',
            why: 'Its top is the biggest of the small cards — one middle candidate.',
          },
          {
            match: 'hi minH',
            note: 'the high pile: the bigger half',
            tone: 'orange',
            role: 'setup',
            why: 'Its top is the smallest of the big cards — the other middle candidate.',
          },
          {
            match: 'func Constructor()',
            note: 'two empty piles',
            tone: 'purple',
            role: 'setup',
            why: 'No cards yet, so both piles start empty.',
          },
          {
            match: 'heap.Push(&m.lo, num)',
            note: 'every card drops on the low pile',
            tone: 'green',
            role: 'push',
            why: 'Always starting low means we never need to compare the card with the tops ourselves.',
          },
          {
            match: 'heap.Push(&m.hi, heap.Pop(&m.lo))',
            note: 'its top crosses over to the high pile',
            tone: 'orange',
            role: 'move',
            why: 'The biggest low card goes high, so every low card stays ≤ every high card — 9 crosses at once.',
          },
          {
            match: 'if m.hi.Len() > m.lo.Len() {',
            note: 'high pile too heavy?',
            tone: 'blue',
            role: 'guard',
            why: 'We keep the low pile equal or one bigger, so the middle is always on a top.',
          },
          {
            match: 'heap.Push(&m.lo, heap.Pop(&m.hi))',
            note: 'then its top comes back',
            tone: 'blue',
            role: 'move',
            why: 'Its smallest card moves back low — after 9 crosses, 5 comes back.',
          },
          {
            match: 'if m.lo.Len() > m.hi.Len() {',
            note: 'odd count: the low pile has one extra',
            tone: 'pink',
            role: 'branch',
            why: 'With an odd count, the extra card on the low pile is exactly the middle one.',
          },
          {
            match: 'return float64(m.lo[0])',
            note: 'the middle is the low pile’s top',
            tone: 'pink',
            role: 'result',
            why: 'After 5, 2, 8 the low top is 5, and 5 is the middle card.',
          },
          {
            match: 'return float64(m.lo[0]+m.hi[0]) / 2.0',
            note: 'even: halfway between the two tops',
            tone: 'pink',
            role: 'result',
            why: 'Two middle cards, so the answer is their average — 3 and 5 give 4.',
          },
        ],
        cost: {
          time: 'addNum: a few climbs, O(log n). findMedian: O(1)',
          space: 'every card sits in one of the two piles → O(n)',
        },
      },
    },
  ],
};

export default spec;
