import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: [1, 1, 2, 3, 3, 3, 5, 5] → returns 4, row starts 1 2 3 5. */

const cards = [1, 1, 2, 3, 3, 3, 5, 5];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-remove-duplicates-in-place',
  title: 'How Remove Duplicates works',
  kicker: 'A sorted row of trading cards, too many doubles, and one look back',
  steps: [
    {
      id: 'story',
      label: 'The card binder',
      title: 'One of each, please',
      tone: 'teal',
      body: [
        'You collect numbered trading cards. They are sorted in your binder, but you have doubles: [[teal|1 1 2 3 3 3 5 5]].',
        'Move **one of each** number to the front of the same row, and say how many different numbers there are. Here: [[pink|4]] (1, 2, 3 and 5).',
      ],
      note: 'Return k = 4. The first k slots must read 1 2 3 5; the rest can be anything.',
      scene: {
        kind: 'story',
        headline: 'Keep one of each, then count them',
        props: [
          { icon: 'cards', label: 'Sorted cards', sub: '1 1 2 3 3 3 5 5', tone: 'teal' },
          { icon: 'book', label: 'Front of binder', sub: 'one of each', tone: 'orange' },
          { icon: 'magnifier', label: 'How many?', sub: 'k = 4 kinds', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Whatever is left after the first k slots doesn’t matter.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to check',
      title: 'Search everything, or look back once?',
      tone: 'pink',
      body: [
        'The obvious way: for each card, search through **all the cards you kept so far** to see if it is already there.',
        'But the cards are [[green|sorted]], so doubles always sit side by side. One look at the card **just before** is enough.',
      ],
      note: 'Sorted means equal cards are neighbours — that is the whole trick.',
      scene: {
        kind: 'cards',
        headline: 'Is this card a double?',
        cards: [
          {
            title: 'Check every kept',
            lines: ['each card: look through', 'all the cards kept so far', 'is it there already?'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Look one back',
            lines: ['sorted → doubles touch', 'compare with the card', 'right before it'],
            value: '1 look',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'checks-pile-up',
      label: 'Checks pile up',
      title: 'Searching gets slow',
      tone: 'pink',
      body: [
        'If every card is different, card number n has to be checked against all n − 1 cards kept before it. That adds up to about **n × n ÷ 2** checks.',
      ],
      note: 'A million different cards: about 500 billion checks the slow way — fewer than a million looks back the fast way.',
      scene: {
        kind: 'growth',
        headline: 'Checks if you search all the kept cards',
        rows: [
          { left: '8 cards', right: 'up to 28 checks' },
          { left: '1,000 cards', right: '~500,000 checks' },
          { left: '1 million', right: '~500 billion checks' },
        ],
        mood: 'worried',
        footer: 'One look back per card: 8 cards → just 7 looks.',
      },
    },
    {
      id: 'idea',
      label: 'Doubles touch',
      title: 'Doubles sit side by side',
      tone: 'orange',
      body: [
        'Because the row is sorted, equal cards form **blocks**. A new block starts exactly where a card is [[orange|different from the card before it]].',
        'So we keep only the first card of every block: 4 blocks, 4 keepers.',
      ],
      note: 'Keep a card when nums[i] ≠ nums[i − 1].',
      scene: {
        kind: 'array',
        headline: 'Four blocks, four keepers',
        rows: [{ values: cards }],
        frames: [
          {
            hint: 'Two 1s, one 2, three 3s, two 5s. The first card of each block is the keeper.',
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 2, tone: 'orange', style: 'bracket' },
              { from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { from: 6, to: 7, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 6, tone: 'green', style: 'fill' },
            ],
            say: { text: 'a block starts where a card ≠ the one before', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read and keep',
      title: 'i reads, w writes the next keeper',
      tone: 'green',
      body: [
        'Finger [[orange|i]] reads every card from slot 1. Finger [[blue|w]] marks where the next keeper goes.',
        'If the card differs from the one just before it, copy it to w and move w on. If it is the same, it is a double: skip.',
      ],
      note: 'w never gets ahead of i, so copying never spoils a card that i still needs to compare.',
      scene: {
        kind: 'array',
        headline: 'Compare with the card just before',
        rows: [{ values: cards }],
        frames: [
          {
            hint: 'Slot 0 is always a keeper. w = 1 marks the spot for the next keeper.',
            pointers: [{ at: 1, label: 'w', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 1: 1 vs the card before, 1. Same — a double, skip it.',
            pointers: [
              { at: 1, label: 'i', tone: 'orange' },
              { at: 1, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 1, to: 0, tone: 'orange', label: 'same' }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 2: 2 vs 1 — different! Copy 2 to w = 1, then w → 2.',
            values: [[1, 2, 2, 3, 3, 3, 5, 5]],
            pointers: [
              { at: 2, label: 'i', tone: 'orange' },
              { at: 1, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 2, to: 1, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 3: 3 vs 2 — different! Copy 3 to w = 2, then w → 3.',
            values: [[1, 2, 3, 3, 3, 3, 5, 5]],
            pointers: [
              { at: 3, label: 'i', tone: 'orange' },
              { at: 2, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 3, to: 2, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 4: 3 vs 3. Same — skip.',
            pointers: [
              { at: 4, label: 'i', tone: 'orange' },
              { at: 3, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 4, to: 3, tone: 'orange', label: 'same' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 5: 3 vs 3. Same — skip.',
            pointers: [
              { at: 5, label: 'i', tone: 'orange' },
              { at: 3, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 5, to: 4, tone: 'orange', label: 'same' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 6: 5 vs 3 — different! Copy 5 to w = 3, then w → 4.',
            values: [[1, 2, 3, 5, 3, 3, 5, 5]],
            pointers: [
              { at: 6, label: 'i', tone: 'orange' },
              { at: 3, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 6, to: 3, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 7: 5 vs 5. Same — skip. i has read every card, and w = 4.',
            pointers: [
              { at: 7, label: 'i', tone: 'orange' },
              { at: 4, label: 'w', tone: 'blue' },
            ],
            hops: [{ from: 7, to: 6, tone: 'orange', label: 'same' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            say: { text: 'return w = 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The function returns [[pink|w = 4]]: four different cards, sitting in slots 0–3 as 1 2 3 5.',
        'Slots 4–7 still hold 3 3 5 5 — leftovers. The problem says anything after slot k doesn’t matter, so we don’t waste time cleaning them.',
      ],
      note: 'Answer: k = 4, and the row starts 1 2 3 5.',
      scene: {
        kind: 'array',
        headline: 'The first k slots are the answer',
        rows: [{ values: [1, 2, 3, 5, 3, 3, 5, 5] }],
        frames: [
          {
            hint: 'k = 4: slots 0–3 read 1 2 3 5. Slots 4–7 are leftovers nobody checks.',
            marks: [
              { from: 0, to: 3, tone: 'pink', style: 'fill' },
              { from: 0, to: 3, tone: 'pink', style: 'ring' },
              { from: 4, to: 7, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'k', value: '4', tone: 'pink' },
              { label: 'first k', value: '1 2 3 5', tone: 'pink' },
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
        'One loop, one look back, one write finger. Each coloured line is something you just played.',
      ],
      note: 'w ends up equal to the number of keepers — so it is also the answer.',
      scene: {
        kind: 'code',
        code: 'func removeDuplicatesInPlace(nums []int) int {\n\tif len(nums) == 0 {\n\t\treturn 0\n\t}\n\tw := 1\n\tfor i := 1; i < len(nums); i++ {\n\t\tif nums[i] != nums[i-1] {\n\t\t\tnums[w] = nums[i]\n\t\t\tw++\n\t\t}\n\t}\n\treturn w\n}\n',
        notes: [
          {
            match: 'if len(nums) == 0',
            note: 'no cards: zero kinds',
            tone: 'red',
            role: 'guard',
            why: 'An empty binder has no slot 0 to keep, so answer 0 before reading anything.',
          },
          {
            match: 'return 0',
            note: 'zero kinds to keep',
            tone: 'red',
            role: 'guard',
            why: 'Starting w at 1 assumes slot 0 holds a card, so an empty binder answers 0 here; the 8-card example skips it.',
          },
          {
            match: 'w := 1',
            note: 'slot 0 is always a keeper',
            tone: 'green',
            role: 'setup',
            why: 'The first card always starts a new block, so the next keeper goes in slot 1.',
          },
          {
            match: 'for i := 1',
            note: 'i reads every card after the first',
            tone: 'orange',
            role: 'loop',
            why: 'Each card is compared once with the card just before it.',
          },
          {
            match: 'if nums[i] != nums[i-1]',
            note: 'different from the card before?',
            tone: 'orange',
            role: 'compare',
            why: 'The binder is sorted, so doubles sit side by side — a change means a new block starts.',
          },
          {
            match: 'nums[w] = nums[i]',
            note: 'copy the keeper to w',
            tone: 'teal',
            role: 'store',
            why: 'w never passes i, so this never overwrites a card still to be read.',
          },
          {
            match: 'w++',
            note: 'the next keeper spot',
            tone: 'blue',
            role: 'update',
            why: 'w also counts the keepers found so far.',
          },
          {
            match: 'return w',
            note: 'w = how many kinds',
            tone: 'pink',
            role: 'result',
            why: 'w = 4: slots 0–3 hold 1 2 3 5; the leftovers after it don’t matter.',
          },
        ],
        cost: {
          time: 'one look back per card → O(n)',
          space: 'just i and w, inside the same row → O(1)',
        },
      },
    },
  ],
};

export default spec;
