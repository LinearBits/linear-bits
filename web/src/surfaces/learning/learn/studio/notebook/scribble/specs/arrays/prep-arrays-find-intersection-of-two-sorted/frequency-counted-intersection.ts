import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [1, 2, 2, 3, 5], b = [2, 3, 3, 5, 6] → [2, 3, 5], same as the main way.
 * Count b: {2: 1, 3: 2, 5: 1, 6: 1}.
 * Walk a: 1 → count 0, skip; 2 → take (2: 0); 2 → count 0, skip;
 *         3 → take (3: 1); 5 → take (5: 0). Left over: 3: 1, 6: 1.
 * The tally is a Go map; it is drawn as boxes 0..6 by sticker number, blank where
 * the map has no key (looking one up gives 0).
 */

const you = [1, 2, 2, 3, 5];
const maya = [2, 3, 3, 5, 6];
const _ = '';
const counted = [_, _, 1, 2, _, 1, 1];

const countRows: ArrayScene['rows'] = [
  { label: 'Maya', values: maya, showIndex: false },
  { label: 'tally', values: [_, _, _, _, _, _, _], showIndex: true },
];

const walkRows: ArrayScene['rows'] = [
  { label: 'you', values: you, showIndex: false },
  { label: 'tally', values: counted, showIndex: true },
];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-intersection-of-two-sorted',
  solution: {
    approachId: 'frequency-counted-intersection',
    label: 'Frequency-counted intersection',
    file: 'variants/frequency-counter.go',
  },
  title: 'Sorted intersection by counting',
  kicker: 'Two sticker piles, a tally of Maya’s numbers, and twins used up one by one',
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
        footer: 'This time: count Maya’s stickers first, then walk yours.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two fingers, or a tally?',
      tone: 'pink',
      body: [
        'The main way puts a finger on each sorted pile and moves the smaller one forward. It needs nothing but the two fingers.',
        'This way [[green|counts Maya’s stickers]] by number first, then walks your pile and uses up one count per twin. Both are one walk over each pile, O(m + n). The tally costs memory, but it never needs the piles to be sorted.',
      ],
      note: 'Same piles, same twins — the sorting just goes unused here.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the twins',
        cards: [
          {
            title: 'Two fingers',
            lines: ['a finger on each pile', 'move the smaller finger', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Count first',
            lines: ['tally Maya’s numbers', 'walk your pile', 'use up one per twin'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally.',
      },
    },
    {
      id: 'count',
      label: 'Count Maya’s pile',
      title: 'How many of each does Maya have?',
      tone: 'orange',
      body: [
        'Give every sticker number its own [[orange|tally box]]. Each of Maya’s stickers adds 1 to the box with its number.',
        'A box now says how many of Maya’s stickers with that number are still **free** to make a twin.',
      ],
      note: 'Blank box = Maya has none of that number. The code’s map says 0 for it.',
      scene: {
        kind: 'array',
        headline: 'Box k = Maya’s free stickers numbered k',
        rows: countRows,
        frames: [
          {
            hint: 'An empty tally, one box per sticker number from 0 to 6.',
            board: [{ label: 'counted', value: '0 of 5', tone: 'orange' }],
          },
          {
            hint: 'Maya’s 2: box 2 becomes 1.',
            values: [maya, [_, _, 1, _, _, _, _]],
            pointers: [{ row: 0, at: 0, label: 'value', tone: 'orange' }],
            links: [{ from: [0, 0], to: [1, 2], tone: 'orange' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
            board: [{ label: 'box 2', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Maya’s first 3: box 3 becomes 1.',
            values: [maya, [_, _, 1, 1, _, _, _]],
            pointers: [{ row: 0, at: 1, label: 'value', tone: 'orange' }],
            links: [{ from: [0, 1], to: [1, 3], tone: 'orange' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'box 3', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Maya’s second 3: box 3 goes 1 → 2.',
            values: [maya, [_, _, 1, 2, _, _, _]],
            pointers: [{ row: 0, at: 2, label: 'value', tone: 'orange' }],
            links: [{ from: [0, 2], to: [1, 3], tone: 'orange' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'box 3', value: '1 → 2', tone: 'orange' }],
          },
          {
            hint: 'Maya’s 5: box 5 becomes 1.',
            values: [maya, [_, _, 1, 2, _, 1, _]],
            pointers: [{ row: 0, at: 3, label: 'value', tone: 'orange' }],
            links: [{ from: [0, 3], to: [1, 5], tone: 'orange' }],
            marks: [{ row: 1, from: 5, tone: 'orange', style: 'fill' }],
            board: [{ label: 'box 5', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Maya’s 6: box 6 becomes 1. The tally is done: one 2, two 3s, one 5, one 6.',
            values: [maya, counted],
            pointers: [{ row: 0, at: 4, label: 'value', tone: 'orange' }],
            links: [{ from: [0, 4], to: [1, 6], tone: 'orange' }],
            marks: [{ row: 1, from: 6, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'box 6', value: '1', tone: 'orange' },
              { label: 'counted', value: '5 of 5', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk your pile',
      title: 'Use up one count per twin',
      tone: 'green',
      body: [
        'Now walk your pile in order. For each sticker, look at its box. [[pink|A free one?]] Stick a twin on the page and take 1 off the box. Box empty? No twin for this sticker — skip it.',
      ],
      note: 'Pink = in a twin. Crossed out = no free sticker left for it.',
      scene: {
        kind: 'array',
        headline: 'Does Maya have a free one?',
        rows: walkRows,
        frames: [
          {
            hint: 'The tally of Maya’s pile is ready. Your pile goes next.',
            strip: { label: 'twins', items: [] },
            board: [{ label: 'twins', value: 'none yet', tone: 'pink' }],
          },
          {
            hint: 'Your 1: box 1 is empty (0). No twin — skip it.',
            pointers: [{ row: 0, at: 0, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 1], tone: 'red' }],
            marks: [{ row: 0, from: 0, tone: 'red', style: 'cross' }],
            strip: { label: 'twins', items: [] },
            board: [{ label: 'box 1', value: '0 → skip', tone: 'red' }],
          },
          {
            hint: 'Your 2: box 2 has 1 free. A twin! Box 2 goes 1 → 0.',
            values: [you, [_, _, 0, 2, _, 1, 1]],
            pointers: [{ row: 0, at: 1, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 2], tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2'] },
            board: [{ label: 'box 2', value: '1 → 0', tone: 'pink' }],
          },
          {
            hint: 'Your second 2: box 2 is now 0 — Maya’s only 2 is used up. Skip it.',
            pointers: [{ row: 0, at: 2, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'red' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'twins', items: ['2'] },
            board: [{ label: 'box 2', value: '0 → skip', tone: 'red' }],
          },
          {
            hint: 'Your 3: box 3 has 2 free. A twin! Box 3 goes 2 → 1.',
            values: [you, [_, _, 0, 1, _, 1, 1]],
            pointers: [{ row: 0, at: 3, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2', '3'] },
            board: [{ label: 'box 3', value: '2 → 1', tone: 'pink' }],
          },
          {
            hint: 'Your 5: box 5 has 1 free. A twin! Box 5 goes 1 → 0.',
            values: [you, [_, _, 0, 1, _, 0, 1]],
            pointers: [{ row: 0, at: 4, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 5], tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'twins', items: ['2', '3', '5'] },
            board: [{ label: 'box 5', value: '1 → 0', tone: 'pink' }],
          },
          {
            hint: 'Your pile is done. Maya’s second 3 and her 6 are still free, but unused.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'fill' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'pink', style: 'fill' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 6, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'twins', items: ['2', '3', '5'] },
            say: { text: 'leftover counts never make twins', tone: 'teal' },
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
        'Three twins: [[pink|2, 3 and 5]] — the same as the two fingers found. They come out in **your** pile’s order, and your pile is sorted, so the answer is sorted too.',
      ],
      note: 'Answer: [2, 3, 5].',
      scene: {
        kind: 'array',
        headline: 'Three twins, in your pile’s order',
        rows: [{ label: 'you', values: you }],
        showIndex: false,
        frames: [
          {
            hint: 'Your 2, 3 and 5 each used up one of Maya’s. Your 1 and second 2 found none.',
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 3, to: 4, tone: 'pink', style: 'fill' },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'faint', style: 'cross' },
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
      title: 'The tally keeps the smaller count',
      tone: 'purple',
      body: [
        'You have two 2s but Maya has one, so only **one** twin of 2 is possible. The tally gets this right by itself: the first 2 uses up Maya’s only one, and the box hits 0.',
        'With the 3s it is the other way round: Maya’s box starts at 2, but you only bring one 3.',
      ],
      note: 'Twins of a number = the smaller of its two counts.',
      scene: {
        kind: 'cards',
        headline: 'Twins = the smaller count',
        cards: [
          {
            title: 'Number 2',
            lines: ['you bring two', 'box 2 starts at 1'],
            value: '1 twin',
            tone: 'blue',
          },
          {
            title: 'Number 3',
            lines: ['you bring one', 'box 3 starts at 2'],
            value: '1 twin',
            tone: 'orange',
          },
          {
            title: 'Number 5',
            lines: ['you bring one', 'box 5 starts at 1'],
            value: '1 twin',
            tone: 'pink',
          },
        ],
        footer: 'Your 1 finds an empty box; Maya’s 6 is never asked for.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'counts is the tally of Maya’s pile (b), and intersection is the twin page. The second loop walks your pile (a) and spends one count per twin.',
      ],
      note: 'Nothing here uses the sorting — shuffled piles would work too.',
      scene: {
        kind: 'code',
        code: 'func findIntersectionOfTwoSorted(a, b []int) []int {\n\tcounts := make(map[int]int, len(b))\n\tfor _, value := range b {\n\t\tcounts[value]++\n\t}\n\tintersection := make([]int, 0)\n\tfor _, value := range a {\n\t\tif counts[value] == 0 {\n\t\t\tcontinue\n\t\t}\n\t\tintersection = append(intersection, value)\n\t\tcounts[value]--\n\t}\n\treturn intersection\n}\n',
        notes: [
          {
            match: 'counts := make(map[int]int, len(b))',
            note: 'the tally of Maya’s pile',
            tone: 'orange',
            role: 'setup',
            why: 'The tally replaces the second finger: it costs extra memory but does not need b to be sorted.',
          },
          {
            match: 'for _, value := range b',
            note: 'count each of Maya’s stickers',
            tone: 'orange',
            role: 'loop',
            why: 'All of Maya’s pile must be counted before your walk, so every free sticker is known.',
          },
          {
            match: 'counts[value]++',
            note: 'one more free sticker of this number',
            tone: 'orange',
            role: 'store',
            why: 'After this loop the 3 box holds 2, because Maya has two 3s.',
          },
          {
            match: 'intersection := make([]int, 0)',
            note: 'the twin page, empty for now',
            tone: 'pink',
            role: 'setup',
            why: 'Starting with an empty, non-nil slice means "no twins" comes back as [] instead of nil.',
          },
          {
            match: 'for _, value := range a',
            note: 'walk your pile in order',
            tone: 'blue',
            role: 'loop',
            why: 'Walking your sorted pile makes the twins come out sorted too.',
          },
          {
            match: 'if counts[value] == 0',
            note: 'none of hers left: no twin',
            tone: 'red',
            role: 'lookup',
            why: 'A missing key reads as 0, so numbers Maya never had and numbers already used up are both skipped.',
          },
          {
            match: 'continue',
            note: 'skip this sticker',
            tone: 'red',
            role: 'guard',
            why: 'Your second 2 lands here: Maya’s only 2 is already used.',
          },
          {
            match: 'intersection = append(intersection, value)',
            note: 'a twin! stick it on the page',
            tone: 'pink',
            role: 'push',
            why: 'A free sticker of Maya’s matches yours, so the pair makes one twin.',
          },
          {
            match: 'counts[value]--',
            note: 'use up one of Maya’s',
            tone: 'pink',
            role: 'update',
            why: 'Spending one count per twin keeps the smaller of the two counts — never more twins than either of you has.',
          },
          {
            match: 'return intersection',
            note: 'the twins, in your pile’s order',
            tone: 'pink',
            role: 'result',
            why: 'The page holds 2, 3 and 5 — the same twins the two fingers find.',
          },
        ],
        cost: {
          time: 'count Maya’s pile, walk yours → O(m + n)',
          space: 'a tally of Maya’s pile, plus the twins → O(n)',
        },
      },
    },
  ],
};

export default spec;
