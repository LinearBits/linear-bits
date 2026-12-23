import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-sorting-sort-integers-by-the-power-value/stepsPart2';

/*
 * Example: lo = 2, hi = 6, k = 3 → 5. Traced on the Go reference (sort.Slice
 * on 5 items is an insertion sort; `pi, pj := power(nums[i]), power(nums[j])`
 * runs left to right). The asks, in order:
 *   less(1,0): power(3) walks 3 → 10 → 5 → 16 → 8 → 4 → 2 → 1 (7 hops), and
 *              writes 2:1, 4:2, 8:3, 16:4, 5:5, 10:6, 3:7 on the way back;
 *              power(2) is a notebook hit.
 *   less(2,1), less(1,0), less(3,2), less(2,1): 4, 3, 2, 5 all notebook hits.
 *   less(4,3): power(6) hops 6 → 3 (memo 7), writes 6:8. Then power(3) hit.
 *   Player 3 is asked 4 times; only the first ask hops.
 *   sorted by (hops, number): 2(1), 4(2), 5(5), 3(7), 6(8) → 3rd is 5.
 * Hops walked: one trail each from scratch 1 + 7 + 2 + 5 + 8 = 23; with the
 * notebook 7 + 1 = 8. (Python's sort asks 2, 3, 4, 5, 6 instead: also 8.)
 * Tie example: lo = 12, hi = 15, k = 2 → hops 9, 9, 17, 17 → 12, 13, 14, 15 → 13.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-sort-integers-by-the-power-value',
  title: 'How Sort by Power Value works',
  kicker: 'A hopping game on numbered stones, two hop rules, and a notebook of answers',
  steps: [
    {
      id: 'story',
      label: 'The hopping game',
      title: 'Hop until you reach stone 1',
      tone: 'teal',
      body: [
        'A path of numbered stones leads home to stone **1**. On an [[blue|even]] stone you hop to half its number. On an [[orange|odd]] stone you hop to three times it, plus one.',
        'Five players start on stones 2, 3, 4, 5 and 6. Line them up by how many hops they need, fewest first. Who is **3rd** in line?',
      ],
      note: 'The number of hops home is called the stone’s **power**. If two players tie, the smaller number stands first.',
      scene: {
        kind: 'story',
        headline: 'Fewest hops home stands first',
        props: [
          {
            icon: 'person',
            label: 'Five players',
            sub: 'stones 2 to 6',
            tone: 'purple',
            badge: '5',
          },
          { icon: 'map', label: 'Two hop rules', sub: 'even ÷ 2, odd ×3+1', tone: 'blue' },
          { icon: 'house', label: 'Stone 1', sub: 'home: 0 hops', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'hop, hop…', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Then line them up and pick the 3rd one (k = 3).',
      },
    },
    {
      id: 'trail',
      label: 'Hop from 3',
      title: 'Player 3 hops home in 7',
      tone: 'blue',
      body: [
        'Follow player 3. Each arrow is one hop: [[orange|×3+1]] on an odd stone, [[blue|÷2]] on an even one.',
        'The trail climbs up to 16 before it falls back home. Counting the arrows gives the power of 3.',
      ],
      note: 'Nobody knows a shortcut for these trails. You have to hop them.',
      scene: {
        kind: 'array',
        headline: 'The trail of player 3',
        showIndex: false,
        rows: [{ label: 'stones', values: [3, 10, 5, 16, 8, 4, 2, 1] }],
        frames: [
          {
            hint: 'Start on stone 3. It is odd: 3 × 3 + 1 = 10.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: '×3+1' }],
            board: [{ label: 'hops', value: '1' }],
          },
          {
            hint: '10 is even: half is 5. Then 5 is odd: 5 × 3 + 1 = 16.',
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '×3+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '×3+1' },
            ],
            board: [{ label: 'hops', value: '3' }],
          },
          {
            hint: '16, 8, 4 and 2 are all even. Halve, halve, halve, halve. Home on stone 1!',
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '×3+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '×3+1' },
              { from: 3, to: 4, tone: 'blue', label: '÷2' },
              { from: 4, to: 5, tone: 'blue', label: '÷2' },
              { from: 5, to: 6, tone: 'blue', label: '÷2' },
              { from: 6, to: 7, tone: 'blue', label: '÷2' },
            ],
            marks: [{ from: 7, tone: 'pink', style: 'ring' }],
            board: [{ label: 'hops', value: '7', tone: 'green' }],
            say: { text: 'seven arrows: the power of 3 is 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'repeat',
      label: 'The same trail again',
      title: 'Player 6 walks player 3’s trail',
      tone: 'orange',
      body: [
        'Now player 6. Stone 6 is even, so it hops to 3. From there it is the **exact** trail player 3 already walked!',
        'Hopping it all again is wasted work. With long trails and many players, the same stones come up over and over.',
      ],
      note: 'Player 6 needs one hop to reach 3, plus 3’s seven hops: 8 in all.',
      scene: {
        kind: 'array',
        headline: 'The trail of player 6',
        showIndex: false,
        rows: [{ label: 'stones', values: [6, 3, 10, 5, 16, 8, 4, 2, 1] }],
        frames: [
          {
            hint: 'Stone 6 is even: half is 3.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷2' }],
            board: [{ label: 'hops', value: '1' }],
          },
          {
            hint: 'From 3 on, every stone is one player 3 already stood on.',
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷2' }],
            marks: [{ from: 1, to: 8, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'hops', value: '1 + 7 = 8' }],
            say: { text: 'seven hops we already counted once', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Keep a notebook',
      title: 'Hop it all, or write it down?',
      tone: 'purple',
      body: [
        'From scratch, the five players hop 1 + 7 + 2 + 5 + 8 = **23** times.',
        'Smarter: keep a [[purple|notebook]]. Every time you work out a stone’s hops, write it down. Before hopping from a stone, look it up first. This trick is called a **memo**.',
      ],
      note: 'Hops from a stone = 1 + hops from the stone it lands on. So the notebook fills up on the way back home.',
      scene: {
        kind: 'cards',
        headline: 'Hops needed for players 2 to 6',
        cards: [
          {
            title: 'From scratch',
            lines: ['every player hops', 'their whole trail', 'same stones, again'],
            value: '23 hops',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'With a notebook',
            lines: [
              'write down each stone',
              'look it up before hopping',
              'each stone worked out once',
            ],
            value: '8 hops',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Next: watch the notebook fill up.',
      },
    },
    {
      id: 'fill',
      label: 'Fill the notebook',
      title: 'Count back from home',
      tone: 'green',
      body: [
        'The sort’s very first question is: should player 3 stand before player 2? So it works out player **3** first, with an empty notebook.',
        'Player 3 hops all the way home to stone 1. Then it walks back, writing **1 more** hop on each stone.',
      ],
      note: '“16:4” in the notebook means: from stone 16, it takes 4 hops to get home.',
      scene: {
        kind: 'array',
        headline: 'Player 3 hops home, then counts back',
        showIndex: false,
        rows: [
          { label: 'stones', values: [3, 10, 5, 16, 8, 4, 2, 1] },
          { label: 'hops', values: ['?', '?', '?', '?', '?', '?', '?', 0] },
        ],
        frames: [
          {
            hint: 'Player 3 hops 3, 10, 5, 16, 8, 4, 2 and reaches stone 1. Home is 0 hops.',
            pointers: [{ at: 7, label: 'home', tone: 'pink' }],
            marks: [{ row: 1, from: 7, tone: 'pink', style: 'ring' }],
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Stone 2 is one hop before home. So 2 needs 1 + 0 = 1. Write 2:1.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              ['?', '?', '?', '?', '?', '?', 1, 0],
            ],
            marks: [{ row: 1, from: 6, tone: 'green', style: 'fill' }],
            hops: [{ row: 1, from: 7, to: 6, tone: 'green', label: '+1' }],
            strip: { label: 'notebook', items: ['2:1'] },
          },
          {
            hint: 'Stone 4 needs 1 + 1 = 2. Stone 8 needs 1 + 2 = 3. Write them both.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              ['?', '?', '?', '?', 3, 2, 1, 0],
            ],
            marks: [{ row: 1, from: 4, to: 5, tone: 'green', style: 'fill' }],
            hops: [
              { row: 1, from: 6, to: 5, tone: 'green', label: '+1' },
              { row: 1, from: 5, to: 4, tone: 'green', label: '+1' },
            ],
            strip: { label: 'notebook', items: ['2:1', '4:2', '8:3'] },
          },
          {
            hint: 'Stone 16 needs 1 + 3 = 4. Stone 5 needs 1 + 4 = 5. Write them both.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              ['?', '?', 5, 4, 3, 2, 1, 0],
            ],
            marks: [{ row: 1, from: 2, to: 3, tone: 'green', style: 'fill' }],
            hops: [
              { row: 1, from: 4, to: 3, tone: 'green', label: '+1' },
              { row: 1, from: 3, to: 2, tone: 'green', label: '+1' },
            ],
            strip: { label: 'notebook', items: ['2:1', '4:2', '8:3', '16:4', '5:5'] },
          },
          {
            hint: 'Stone 10 needs 1 + 5 = 6. Stone 3 needs 1 + 6 = 7. Player 3’s power is 7.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              [7, 6, 5, 4, 3, 2, 1, 0],
            ],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 6, tone: 'green', style: 'done' },
            ],
            hops: [
              { row: 1, from: 2, to: 1, tone: 'green', label: '+1' },
              { row: 1, from: 1, to: 0, tone: 'green', label: '+1' },
            ],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'],
            },
            say: { text: 'seven new lines in the notebook', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
