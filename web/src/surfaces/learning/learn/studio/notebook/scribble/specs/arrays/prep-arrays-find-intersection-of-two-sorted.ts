import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: a = [1, 2, 2, 3, 5], b = [2, 3, 3, 5, 6] → [2, 3, 5]. */

const piles: ArrayScene['rows'] = [
  { label: 'you', values: [1, 2, 2, 3, 5] },
  { label: 'Maya', values: [2, 3, 3, 5, 6] },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-intersection-of-two-sorted',
  title: 'How Sorted Intersection works',
  kicker: 'Two sorted sticker piles, two fingers, and a page of matching twins',
  steps: [
    {
      id: 'story',
      label: 'The sticker piles',
      title: 'Make every twin you can',
      tone: 'teal',
      body: [
        'You and Maya both collect numbered stickers, and you each keep your pile **sorted**. Yours: 1, 2, 2, 3, 5. Maya’s: 2, 3, 3, 5, 6.',
        'A [[pink|twin]] is one of your stickers plus one of Maya’s with the same number. Which twins can you make?',
      ],
      note: 'Each sticker can be in only one twin.',
      scene: {
        kind: 'story',
        headline: 'Which numbers can make a twin?',
        props: [
          { icon: 'cards', label: 'Your pile', sub: '1 2 2 3 5', tone: 'blue' },
          { icon: 'cards', label: 'Maya’s pile', sub: '2 3 3 5 6', tone: 'orange' },
          { icon: 'book', label: 'Twin page', sub: 'matching pairs', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'List the twins in order, smallest first.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to match',
      title: 'Search, or use the sorting?',
      tone: 'pink',
      body: [
        'The obvious way: for each of your stickers, search all of Maya’s pile for a match — and remember which of hers are already used.',
        'The smart way: put [[blue|one finger]] on your smallest sticker and [[orange|one finger]] on Maya’s. Compare, then move a finger forward. Never go back.',
      ],
      note: 'Every move pushes at least one finger forward, so it ends fast.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the twins',
        cards: [
          {
            title: 'Search each',
            lines: ['for each of your stickers', 'scan all of Maya’s pile', '5 × 5 = 25 looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Two fingers',
            lines: ['a finger on each pile', 'compare the two numbers', 'move the smaller finger'],
            value: '≤ 10 moves',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Smaller = no twin',
      title: 'The smaller sticker has no twin',
      tone: 'orange',
      body: [
        'Your finger shows 1. Maya’s shows 2 — and since her pile is sorted, everything after it is 2 or more.',
        'So your 1 can **never** find a twin. Move [[blue|your finger]] on. Whenever the numbers differ, the smaller one is out of luck.',
      ],
      note: 'Equal → twin, move both. Different → move the smaller one.',
      scene: {
        kind: 'array',
        headline: '1 vs 2: the 1 can never match',
        rows: piles,
        frames: [
          {
            hint: 'Maya’s smallest is 2, so nothing in her pile can match your 1.',
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 4, tone: 'orange', style: 'bracket' },
            ],
            say: { text: 'all of Maya’s are ≥ 2 → your 1 is out', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Two fingers walk',
      title: 'Walk both piles with two fingers',
      tone: 'green',
      body: [
        'Compare the two stickers under the fingers. [[pink|Same number]]: stick a twin on the page and move both fingers. Different: move the finger on the **smaller** one.',
        'Stop as soon as either pile runs out.',
      ],
      note: 'Pink = in a twin. Crossed out = no twin left for it.',
      scene: {
        kind: 'array',
        headline: 'Two sorted piles',
        rows: piles,
        frames: [
          {
            hint: '1 vs 2: yours is smaller, so the 1 has no twin. Your finger moves on.',
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, tone: 'red', style: 'cross' }],
            strip: { label: 'twins', items: [] },
            board: [{ label: 'compare', value: '1 < 2', tone: 'blue' }],
          },
          {
            hint: '2 vs 2: a twin! Stick 2 on the page and move both fingers.',
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2'] },
            board: [{ label: 'compare', value: '2 = 2', tone: 'pink' }],
          },
          {
            hint: '2 vs 3: your second 2 is smaller — Maya had only one 2. Your finger moves.',
            pointers: [
              { row: 0, at: 2, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'twins', items: ['2'] },
            board: [{ label: 'compare', value: '2 < 3', tone: 'blue' }],
          },
          {
            hint: '3 vs 3: another twin! Stick 3 on the page and move both fingers.',
            pointers: [
              { row: 0, at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2', '3'] },
            board: [{ label: 'compare', value: '3 = 3', tone: 'pink' }],
          },
          {
            hint: '5 vs 3: this time Maya’s is smaller — her second 3 has no twin. Her finger moves.',
            pointers: [
              { row: 0, at: 4, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'twins', items: ['2', '3'] },
            board: [{ label: 'compare', value: '5 > 3', tone: 'orange' }],
          },
          {
            hint: '5 vs 5: a twin! Stick 5 on the page and move both fingers.',
            pointers: [
              { row: 0, at: 4, label: 'i', tone: 'blue' },
              { row: 1, at: 3, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2', '3', '5'] },
            board: [{ label: 'compare', value: '5 = 5', tone: 'pink' }],
          },
          {
            hint: 'Your finger slid off the end of your pile (i = 5), so the loop stops right here.',
            pointers: [
              { row: 0, at: 5, label: 'i', tone: 'blue' },
              { row: 1, at: 4, label: 'j', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2', '3', '5'] },
            say: { text: 'your pile ran out — Maya’s 6 is never checked', tone: 'teal' },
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
        'Three twins: [[pink|2, 3 and 5]]. They come out already sorted, because both fingers only ever move forward through sorted piles.',
      ],
      note: 'Answer: [2, 3, 5]. Six comparisons for two piles of five.',
      scene: {
        kind: 'array',
        headline: 'Three twins',
        rows: piles,
        frames: [
          {
            hint: 'The pink stickers pair up: 2 with 2, 3 with 3, 5 with 5.',
            marks: [
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '[2, 3, 5]', tone: 'pink' }],
            say: { text: 'three twins ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'counts',
      label: 'Why only one 2?',
      title: 'Twins use the smaller count',
      tone: 'purple',
      body: [
        'You have two 2s but Maya has just one, so only **one** twin of 2 is possible. With the 3s it is the other way round.',
        'The two-finger walk gets this right by itself: after a twin, both fingers move on, so no sticker is ever used twice.',
      ],
      note: 'Twins of a number = the smaller of its two counts.',
      scene: {
        kind: 'cards',
        headline: 'Twins = the smaller count',
        cards: [
          {
            title: 'Number 2',
            lines: ['you have two', 'Maya has one'],
            value: '1 twin',
            tone: 'blue',
          },
          {
            title: 'Number 3',
            lines: ['you have one', 'Maya has two'],
            value: '1 twin',
            tone: 'orange',
          },
          {
            title: 'Number 5',
            lines: ['one each'],
            value: '1 twin',
            tone: 'pink',
          },
        ],
        footer: 'Numbers only one of you has (1, 6) make no twin.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'i and j are the two fingers; out is the twin page. Every branch moves at least one finger forward.',
      ],
      note: 'The loop ends the moment either pile runs out.',
      scene: {
        kind: 'code',
        code: 'func findIntersectionOfTwoSorted(a, b []int) []int {\n\ti, j := 0, 0\n\tout := []int{}\n\tfor i < len(a) && j < len(b) {\n\t\tif a[i] == b[j] {\n\t\t\tout = append(out, a[i])\n\t\t\ti++\n\t\t\tj++\n\t\t} else if a[i] < b[j] {\n\t\t\ti++\n\t\t} else {\n\t\t\tj++\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'i, j := 0, 0',
            note: 'a finger on the top of each pile',
            tone: 'blue',
            role: 'setup',
            why: 'Both piles are sorted, so starting at the smallest sticker of each is enough.',
          },
          {
            match: 'out := []int{}',
            note: 'the twin page, empty for now',
            tone: 'pink',
            role: 'setup',
            why: 'An empty (not nil) page means “no twins” still comes back as [].',
          },
          {
            match: 'for i < len(a)',
            note: 'stop when either pile runs out',
            tone: 'teal',
            role: 'loop',
            why: 'Once one pile is empty, nothing left in the other can find a twin.',
          },
          {
            match: 'a[i] == b[j]',
            note: 'same number: a twin!',
            tone: 'pink',
            role: 'compare',
            why: 'Equal stickers under both fingers make one twin.',
          },
          {
            match: 'out = append',
            note: 'stick it on the page, move both',
            tone: 'pink',
            role: 'push',
            why: 'Twins come out sorted because both fingers only move forward: 2, 3, 5.',
          },
          {
            match: 'i++',
            note: 'your next sticker',
            tone: 'blue',
            role: 'move',
            why: 'Moving both fingers means no sticker is used in two twins — that is why only one 2-twin is made.',
          },
          {
            match: 'j++',
            note: 'Maya’s next sticker',
            tone: 'orange',
            role: 'move',
            why: 'Maya’s sticker is used up too.',
          },
          {
            match: 'a[i] < b[j]',
            note: 'yours is smaller: it has no twin',
            tone: 'blue',
            role: 'compare',
            why: 'Everything left in Maya’s pile is at least b[j], so your smaller sticker can never match — like your 1.',
          },
          {
            match: 'i++',
            note: 'move your finger on',
            tone: 'blue',
            role: 'move',
            why: 'Skip the sticker that can never be a twin.',
          },
          {
            match: '} else {',
            note: 'Maya’s is smaller: hers has no twin',
            tone: 'orange',
            role: 'branch',
            why: 'The same reason the other way round: her smaller sticker can never match yours.',
          },
          {
            match: 'j++',
            note: 'move Maya’s finger on',
            tone: 'orange',
            role: 'move',
            why: 'Skip her sticker that can never be a twin, like her second 3.',
          },
          {
            match: 'return out',
            note: 'the twins, already sorted',
            tone: 'pink',
            role: 'result',
            why: 'Three twins: 2, 3 and 5.',
          },
        ],
        cost: {
          time: 'fingers only move forward: ≤ n + m steps → O(n + m)',
          space: 'two fingers (the twin page doesn’t count) → O(1)',
        },
      },
    },
  ],
};

export default spec;
