import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-math-next-greater-element-iii/digit-count-rebuildPart2';

/*
 * Example: n = 534976 → 536479. Overflow case: n = 2147483486 → −1.
 * Instrumented run of variants/digit-count-rebuild.go:
 *   534976: pivot=4 (7>=6) left, pivot=3 (9>=7) left, pivot=2 (4<9) stop.
 *           tally of the tail 9 7 6 → box 6: 1, box 7: 1, box 9: 1.
 *           original 4: try 5 (empty), try 6 (1) → replacement 6.
 *           box 6 → 0, box 4 → 1; digits → 536976.
 *           write 4 at 3 → 536476, 7 at 4 → 536476, 9 at 5 → 536479.
 *           value 5, 53, 536, 5364, 53647, 536479, never above 2147483647 → 536479.
 *   2147483486: pivot=8 (8>=6) left, pivot=7 (4<8) stop. tally of 8 6 → box 6: 1, box 8: 1.
 *           try 5 (empty), 6 (1) → replacement 6; tally → box 4: 1, box 8: 1.
 *           write 4, 8 → 2147483648. value 2, 21, … 214748364, then 2147483648 > 2147483647 → −1.
 *   4321: pivot 2, 1, 0 all falling → pivot = −1 → −1.
 */

const tiles = [5, 3, 4, 9, 7, 6];

const empty = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const tally = [0, 0, 0, 0, 0, 0, 1, 1, 0, 1];

const afterSwap = [0, 0, 0, 0, 1, 0, 0, 1, 0, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-math-next-greater-element-iii',
  solution: {
    approachId: 'digit-count-rebuild',
    label: 'Digit-count rebuild',
    file: 'variants/digit-count-rebuild.go',
  },
  title: 'Next Greater III by tally and rebuild',
  kicker: 'Find the dip, tally the tail’s digits, then write them back smallest first',
  steps: [
    {
      id: 'story',
      label: 'The number tiles',
      title: 'The next number with the same tiles',
      tone: 'teal',
      body: [
        'Six number tiles read [[teal|534976]]. Shuffle the **same** tiles into the smallest number that is still bigger than 534976.',
        'If no shuffle is bigger, or the answer is too big for a 32-bit number, answer [[red|−1]].',
      ],
      note: 'A 32-bit signed number stops at 2147483647.',
      scene: {
        kind: 'story',
        headline: 'Smallest shuffle bigger than 534976?',
        props: [
          {
            icon: 'letters',
            label: 'Six tiles',
            sub: '5 3 4 9 7 6',
            tone: 'teal',
            badge: '534976',
          },
          { icon: 'stairs', label: 'One step up', sub: 'smallest bigger', tone: 'orange' },
          { icon: 'lock', label: '32-bit limit', sub: '2147483647', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'shuffle', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'fits?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: tally the tail’s digits, then rebuild it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap and flip, or tally and rebuild?',
      tone: 'pink',
      body: [
        'The main way finds the dip, swaps it with a tail tile that beats it, then flips the tail so it rises.',
        'This way finds the same dip, then [[green|tallies]] the tail’s digits like a score sheet. It gives the dip the next bigger digit from the tally and writes the rest back in counting order, 0 to 9.',
      ],
      note: 'Both take O(d) time and O(d) space for d digits. The tally is just ten small boxes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to the next shuffle',
        cards: [
          {
            title: 'Dip, swap, flip',
            lines: ['find the dip', 'swap it with the tail', 'flip the tail'],
            value: 'O(d)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Tally, rebuild',
            lines: ['find the dip', 'tally the tail digits', 'write them back sorted'],
            value: 'O(d)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally.',
      },
    },
    {
      id: 'idea',
      label: 'A bag of digits',
      title: 'The tail is just a bag of digits',
      tone: 'orange',
      body: [
        'After the dip, the tail’s order does not matter: we will rewrite it anyway. All we need is **how many** of each digit it holds.',
        'Ten tally boxes, one for each digit 0 to 9, keep that count. Reading them from 0 upwards writes the [[purple|smallest]] order those digits can make.',
      ],
      note: 'The tally row’s box numbers are the digits 0 to 9.',
      scene: {
        kind: 'array',
        headline: 'Tiles on top, a tally below',
        rows: [
          { label: 'tiles', values: tiles },
          { label: 'tally', values: empty },
        ],
        frames: [
          {
            hint: 'The dip is the 4. Its tail is 9 7 6.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Tally it: one 6, one 7, one 9. Read from 0 up, that is 6 7 9, the smallest order.',
            values: [tiles, tally],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { row: 1, from: 6, to: 7, tone: 'purple', style: 'fill' },
              { row: 1, from: 9, tone: 'purple', style: 'fill' },
            ],
            say: { text: 'order forgotten, counts kept', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'dip',
      label: 'Find the dip',
      title: 'Find the dip from the right',
      tone: 'green',
      body: [
        'Same first move as the main way. **pivot** starts one tile in from the right and moves left while each tile is at least as big as its right neighbour.',
        'It stops at the first tile that is [[orange|smaller]] than the one after it: the dip.',
      ],
      note: 'No dip at all, like 4321? Then pivot falls off to −1 and the answer is −1 straight away.',
      scene: {
        kind: 'array',
        headline: '534976: where does the tail stop falling?',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: 'Start: pivot begins one tile in from the right.',
            pointers: [{ at: 4, label: 'pivot', tone: 'orange' }],
          },
          {
            hint: 'pivot = 4: is 7 ≥ 6? Yes, still falling. Move left.',
            pointers: [{ at: 4, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 4, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '4', tone: 'orange' }],
          },
          {
            hint: 'pivot = 3: is 9 ≥ 7? Yes, still falling. Move left.',
            pointers: [{ at: 3, label: 'pivot', tone: 'orange' }],
            marks: [{ from: 3, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'pivot', value: '3', tone: 'orange' }],
          },
          {
            hint: 'pivot = 2: is 4 ≥ 9? No! The 4 is the dip, so pivot stops here.',
            pointers: [{ at: 2, label: 'pivot', tone: 'orange' }],
            marks: [
              { from: 3, to: 5, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: '2', tone: 'orange' }],
            say: { text: 'the dip: 4', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Tally, pick a digit',
      title: 'Tally the tail, pick the next digit',
      tone: 'purple',
      body: [
        'Count each tail tile into its tally box. Then look for the dip’s new digit: start at **4 + 1** and climb until a tally box is not empty.',
        'That digit takes the dip’s place, so it leaves the tally, and the old dip digit [[orange|4]] joins the tally instead.',
      ],
      note: 'The first non-empty box above 4 is the smallest tail digit bigger than the dip.',
      scene: {
        kind: 'array',
        headline: 'Tiles on top, tally boxes 0 to 9 below',
        rows: [
          { label: 'tiles', values: tiles },
          { label: 'tally', values: empty },
        ],
        frames: [
          {
            hint: 'Every tally box starts at 0. The tail is tiles 3 to 5.',
            pointers: [{ at: 2, label: 'pivot', tone: 'orange' }],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Tile 3 is a 9: tally box 9 goes up to 1.',
            values: [tiles, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]],
            pointers: [{ at: 3, label: 'index', tone: 'purple' }],
            links: [{ from: [0, 3], to: [1, 9], tone: 'purple' }],
          },
          {
            hint: 'Tile 4 is a 7: tally box 7 goes up to 1.',
            values: [tiles, [0, 0, 0, 0, 0, 0, 0, 1, 0, 1]],
            pointers: [{ at: 4, label: 'index', tone: 'purple' }],
            links: [{ from: [0, 4], to: [1, 7], tone: 'purple' }],
          },
          {
            hint: 'Tile 5 is a 6: tally box 6 goes up to 1. The tail is counted.',
            values: [tiles, tally],
            pointers: [{ at: 5, label: 'index', tone: 'purple' }],
            links: [{ from: [0, 5], to: [1, 6], tone: 'purple' }],
          },
          {
            hint: 'The dip is a 4. Try 5 as its new digit: tally box 5 is empty.',
            pointers: [
              { row: 0, at: 2, label: 'pivot', tone: 'orange' },
              { row: 1, at: 5, label: 'try', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'original', value: '4', tone: 'orange' },
              { label: 'try 5', value: 'empty', tone: 'red' },
            ],
          },
          {
            hint: 'Try 6: tally box 6 holds one. The new digit is 6.',
            pointers: [
              { row: 0, at: 2, label: 'pivot', tone: 'orange' },
              { row: 1, at: 6, label: 'try', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'original', value: '4', tone: 'orange' },
              { label: 'replacement', value: '6', tone: 'green' },
            ],
          },
          {
            hint: 'The 6 leaves the tally and the 4 joins it. The dip tile becomes 6.',
            values: [[5, 3, 6, 9, 7, 6], afterSwap],
            pointers: [{ row: 0, at: 2, label: 'pivot', tone: 'green' }],
            links: [
              { from: [1, 6], to: [0, 2], tone: 'green', label: '6 up' },
              { from: [0, 2], to: [1, 4], tone: 'orange', label: '4 in' },
            ],
            board: [
              { label: 'tiles', value: '536976' },
              { label: 'tally', value: 'one 4, 7, 9', tone: 'purple' },
            ],
            say: { text: 'the old tail tiles get written over next', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'rebuild',
      label: 'Write it back',
      title: 'Write the tally back, smallest first',
      tone: 'blue',
      body: [
        '**write** starts at the tile just after the dip. Read the tally boxes from 0 to 9: each digit still counted is written into the next tile, and its box goes down by one.',
        'Empty boxes write nothing. The tail comes out [[purple|rising]]: 4 7 9.',
      ],
      note: 'Writing a 7 over a 7 changes nothing, but the code still writes it.',
      scene: {
        kind: 'array',
        headline: 'Tally boxes 0 → 9 fill tiles 3 → 5',
        rows: [
          { label: 'tiles', values: [5, 3, 6, 9, 7, 6] },
          { label: 'tally', values: afterSwap },
        ],
        frames: [
          {
            hint: 'The old tail 9 7 6 will be written over. write starts at tile 3.',
            pointers: [{ row: 0, at: 3, label: 'write', tone: 'blue' }],
            marks: [{ row: 0, from: 3, to: 5, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'Boxes 0 to 3 are empty. Box 4 has one: write a 4 at tile 3.',
            values: [
              [5, 3, 6, 4, 7, 6],
              [0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
            ],
            pointers: [{ row: 1, at: 4, label: 'digit', tone: 'blue' }],
            links: [{ from: [1, 4], to: [0, 3], tone: 'blue' }],
            board: [{ label: 'write', value: '3 → 4', tone: 'blue' }],
          },
          {
            hint: 'Boxes 5 and 6 are empty. Box 7 has one: write a 7 at tile 4.',
            values: [
              [5, 3, 6, 4, 7, 6],
              [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
            ],
            pointers: [{ row: 1, at: 7, label: 'digit', tone: 'blue' }],
            links: [{ from: [1, 7], to: [0, 4], tone: 'blue' }],
            board: [{ label: 'write', value: '4 → 5', tone: 'blue' }],
          },
          {
            hint: 'Box 8 is empty. Box 9 has one: write a 9 at tile 5. Every box is empty now.',
            values: [[5, 3, 6, 4, 7, 9], empty],
            pointers: [{ row: 1, at: 9, label: 'digit', tone: 'blue' }],
            links: [{ from: [1, 9], to: [0, 5], tone: 'blue' }],
            marks: [{ row: 0, from: 3, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'write', value: '5 → 6', tone: 'blue' }],
            say: { text: '534976 → 536479', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
