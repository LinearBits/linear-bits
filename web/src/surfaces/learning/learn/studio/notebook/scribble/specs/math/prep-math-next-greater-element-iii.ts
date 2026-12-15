import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 534976 → 536479. Overflow case: n = 2147483486 → −1.
 * Instrumented trace of the catalog solution:
 *   534976: i=4 (7>=6) left, i=3 (9>=7) left, i=2 (4<9) stop.
 *           j=5: 6 > 4 stop. swap → 536974. flip l=3,r=5 → 536479; l=r=4 stop.
 *           536479 <= 2147483647 → 536479.
 *   2147483486: i=8 (8>=6) left, i=7 (4<8) stop. j=9: 6 > 4 stop.
 *           swap → 2147483684. flip l=8,r=9 → 2147483648 > 2147483647 → −1.
 *   4321: i=2, 1, 0 all falling → i = −1 → −1.
 */

const tiles = [5, 3, 4, 9, 7, 6];
const big = [2, 1, 4, 7, 4, 8, 3, 4, 8, 6];
const maxInt = [2, 1, 4, 7, 4, 8, 3, 6, 4, 7];

const spec: ScribbleSpec = {
  itemId: 'prep-math-next-greater-element-iii',
  title: 'How Next Greater Element III works',
  kicker: 'Six number tiles, one small shuffle, and a 32-bit ceiling',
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
        footer: 'No bigger shuffle, or too big to fit? Answer −1.',
      },
    },
    {
      id: 'too-many',
      label: 'Try every shuffle?',
      title: 'Listing every shuffle is too slow',
      tone: 'pink',
      body: [
        'One way: write every shuffle of the tiles, sort them, and pick the one right after 534976.',
        'Six tiles already make 720 shuffles. Ten tiles, the most a 32-bit number has, make over **3.6 million**.',
      ],
      note: 'n tiles → n × (n − 1) × … × 1 shuffles.',
      scene: {
        kind: 'growth',
        headline: 'Shuffles of n tiles',
        rows: [
          { left: '3 tiles', right: '6 shuffles' },
          { left: '6 tiles', right: '720 shuffles' },
          { left: '10 tiles', right: '3,628,800 shuffles' },
        ],
        mood: 'dizzy',
        footer: 'We want to jump straight to the next one.',
      },
    },
    {
      id: 'idea',
      label: 'Find the dip',
      title: 'Change the tiles as far right as you can',
      tone: 'orange',
      body: [
        'A number grows the **least** when you change its rightmost tiles, like the last wheels of a bike lock.',
        'The tail 9 7 6 is [[purple|falling]]: it is already the biggest those three tiles can make. So the change must start at the tile just before it, the [[orange|dip]] 4.',
      ],
      note: 'The dip is the first tile, from the right, that is smaller than its right neighbour.',
      scene: {
        kind: 'array',
        headline: 'A falling tail can’t get any bigger',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: '9 7 6 falls from left to right: no shuffle of it is bigger. The 4 is the dip.',
            marks: [
              { from: 3, to: 5, tone: 'purple', style: 'fill' },
              { from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: '4 < 9: the dip', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Dip, swap, flip',
      title: 'Find the dip, swap, flip the tail',
      tone: 'green',
      body: [
        'Three moves. **Find the dip** i from the right. **Swap** it with the rightmost tile j that beats it. **Flip** the tail after i so it rises.',
        'The swap makes the front a little bigger; the flip makes the tail as small as it can be.',
      ],
      note: 'The tail falls, so its rightmost tile that beats the dip is also the smallest one that does.',
      scene: {
        kind: 'array',
        headline: '534976: dip, swap, flip',
        rows: [{ label: 'tiles', values: tiles }],
        frames: [
          {
            hint: 'Start: i begins one tile in from the right.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
          },
          {
            hint: 'i = 4: is 7 ≥ 6? Yes, still falling. Move left.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [{ from: 4, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'i', value: '4', tone: 'orange' }],
          },
          {
            hint: 'i = 3: is 9 ≥ 7? Yes, still falling. Move left.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [{ from: 3, to: 5, tone: 'purple', style: 'fill' }],
            board: [{ label: 'i', value: '3', tone: 'orange' }],
          },
          {
            hint: 'i = 2: is 4 ≥ 9? No! The 4 is the dip.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, to: 5, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'i', value: '2', tone: 'orange' }],
          },
          {
            hint: 'j starts at the right end: is 6 bigger than 4? Yes. Stop right there.',
            pointers: [
              { at: 2, label: 'i', tone: 'orange' },
              { at: 5, label: 'j', tone: 'blue' },
            ],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 5, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '2', tone: 'orange' },
              { label: 'j', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'Swap them: 5 3 6 9 7 4. The front now starts 536 instead of 534.',
            values: [[5, 3, 6, 9, 7, 4]],
            pointers: [
              { at: 2, label: 'i', tone: 'orange' },
              { at: 5, label: 'j', tone: 'blue' },
            ],
            hops: [{ from: 2, to: 5, tone: 'green', label: 'swap', both: true }],
            marks: [{ from: 3, to: 5, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'Flip the tail 9 7 4: l = 3 and r = 5 swap → 5 3 6 4 7 9.',
            values: [[5, 3, 6, 4, 7, 9]],
            pointers: [
              { at: 3, label: 'l', tone: 'purple' },
              { at: 5, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 3, to: 5, tone: 'purple', label: 'flip', both: true }],
            marks: [{ from: 3, to: 5, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'l = r = 4: they meet in the middle. The tail 4 7 9 now rises.',
            pointers: [{ at: 4, label: 'l·r', tone: 'purple' }],
            marks: [
              { from: 3, to: 5, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: '534976 → 536479', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'fits',
      label: 'Does it fit?',
      title: 'Last check: does it fit in 32 bits?',
      tone: 'purple',
      body: [
        'Glue the tiles back into a number, 536479, and compare it with the 32-bit ceiling **2147483647**.',
        'It is far below, so 536479 is the answer.',
      ],
      note: 'Only a 10-digit number can go over the ceiling.',
      scene: {
        kind: 'array',
        headline: '536479 against the ceiling',
        showIndex: false,
        rows: [{ label: 'answer', values: [5, 3, 6, 4, 7, 9] }],
        frames: [
          {
            hint: '6 digits: far below the 10-digit ceiling. Return it.',
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            board: [
              { label: 'val', value: '536479' },
              { label: 'ceiling', value: '2147483647' },
              { label: 'fits?', value: 'yes', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'overflow',
      label: 'Too big to fit',
      title: 'When the next shuffle overflows',
      tone: 'red',
      body: [
        'Now try **2147483486**. The same three moves work: the dip is the 4 at i = 7, it swaps with the 6, and the tail 8 4 flips.',
        'The shuffle is 2147483648: just **one** more than the ceiling. It does not fit, so the answer is [[red|−1]].',
      ],
      note: 'Go’s int holds the 10-digit value safely, so the code can compare it with the ceiling.',
      scene: {
        kind: 'array',
        headline: '2147483486: next shuffle vs the ceiling',
        rows: [
          { label: 'tiles', values: big },
          { label: 'ceiling', values: maxInt },
        ],
        frames: [
          {
            hint: 'Ten tiles, the most a 32-bit number has. The ceiling sits below.',
          },
          {
            hint: 'i = 8: 8 ≥ 6, falling. i = 7: 4 < 8, so the 4 is the dip.',
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [
              { from: 8, to: 9, tone: 'purple', style: 'fill' },
              { from: 7, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'j = 9: 6 > 4. Swap them → 2147483684.',
            values: [[2, 1, 4, 7, 4, 8, 3, 6, 8, 4], maxInt],
            pointers: [
              { at: 7, label: 'i', tone: 'orange' },
              { at: 9, label: 'j', tone: 'blue' },
            ],
            hops: [{ from: 7, to: 9, tone: 'green', label: 'swap', both: true }],
          },
          {
            hint: 'Flip the tail 8 4 → 4 8. The tiles read 2147483648.',
            values: [[2, 1, 4, 7, 4, 8, 3, 6, 4, 8], maxInt],
            pointers: [
              { at: 8, label: 'l', tone: 'purple' },
              { at: 9, label: 'r', tone: 'purple' },
            ],
            hops: [{ from: 8, to: 9, tone: 'purple', label: 'flip', both: true }],
          },
          {
            hint: 'Same digits as the ceiling until the very last: 8 > 7. Too big!',
            marks: [
              { row: 0, from: 0, to: 8, tone: 'faint', style: 'fill' },
              { row: 1, from: 0, to: 8, tone: 'faint', style: 'fill' },
              { row: 0, from: 9, tone: 'red', style: 'ring' },
              { row: 1, from: 9, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'val', value: '2147483648', tone: 'red' },
              { label: 'ceiling', value: '2147483647' },
              { label: 'answer', value: '−1', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'no-dip',
      label: 'No dip at all',
      title: 'Already the biggest shuffle',
      tone: 'orange',
      body: [
        'Try **4321**. Every tile is bigger than the one on its right, so the dip search runs off the left end: i = −1.',
        'No shuffle of 4 3 2 1 is bigger, so the answer is [[red|−1]]. Unlike Next Permutation, we do not wrap around.',
      ],
      note: 'One rule: no dip means no bigger shuffle.',
      scene: {
        kind: 'array',
        headline: '4321 only falls',
        rows: [{ label: 'tiles', values: [4, 3, 2, 1] }],
        frames: [
          {
            hint: 'i = 2, 1, 0: each tile is ≥ its right neighbour. i falls off to −1.',
            pointers: [{ at: -1, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 3, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'i', value: '−1', tone: 'orange' },
              { label: 'answer', value: '−1', tone: 'red' },
            ],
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
        'The tiles now read [[pink|536479]]. Only two things changed: the dip went up from 4 to 6, and the tail was set to its smallest order, 4 7 9.',
      ],
      note: 'Answer: 536479. (2147483486 → −1 and 4321 → −1.)',
      scene: {
        kind: 'array',
        headline: '534976 → 536479',
        rows: [{ label: 'tiles', values: [5, 3, 6, 4, 7, 9] }],
        frames: [
          {
            hint: 'The 6 sits where the dip was; 4 7 9 is the tail, rising.',
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 5, tone: 'purple', style: 'fill' },
              { from: 3, to: 5, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: '536479', tone: 'pink' }],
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
        'Turn the number into a row of digit tiles, then the same three moves: find the dip, swap it, flip the tail. Last, glue the tiles back and check the 32-bit ceiling.',
      ],
      note: 'Comparing digit bytes works because the characters 0 to 9 are stored in counting order.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"math"\n\t"strconv"\n)\n\nfunc nextGreaterElement(n int) int {\n\ts := []byte(strconv.Itoa(n))\n\tk := len(s)\n\ti := k - 2\n\tfor i >= 0 && s[i] >= s[i+1] {\n\t\ti--\n\t}\n\tif i < 0 {\n\t\treturn -1\n\t}\n\tj := k - 1\n\tfor s[j] <= s[i] {\n\t\tj--\n\t}\n\ts[i], s[j] = s[j], s[i]\n\tfor l, r := i+1, k-1; l < r; l, r = l+1, r-1 {\n\t\ts[l], s[r] = s[r], s[l]\n\t}\n\tval, _ := strconv.Atoi(string(s))\n\tif val > math.MaxInt32 {\n\t\treturn -1\n\t}\n\treturn val\n}\n',
        notes: [
          {
            match: 's := []byte(strconv.Itoa(n))',
            note: 'the number as a row of digit tiles',
            tone: 'teal',
            role: 'setup',
            why: 'Tiles in a byte slice can be compared and swapped one by one.',
          },
          {
            match: 'k := len(s)',
            note: 'how many tiles',
            tone: 'teal',
            role: 'setup',
            why: 'The last tile sits at k − 1; the dip search starts just before it.',
          },
          {
            match: 'i := k - 2',
            note: 'start one tile from the end',
            tone: 'orange',
            role: 'setup',
            why: 'The dip is a tile smaller than its right neighbour, so the search starts at the second-to-last tile.',
          },
          {
            match: 'for i >= 0 && s[i] >= s[i+1]',
            note: 'still falling? move left to the dip',
            tone: 'orange',
            role: 'loop',
            why: 'A falling tail like 9 7 6 is already its biggest, so the change must start further left.',
          },
          {
            match: 'i--',
            note: 'one tile further left',
            tone: 'orange',
            role: 'move',
            why: 'For 534976 the finger stops on the 4 at i = 2.',
          },
          {
            match: 'if i < 0',
            note: 'no dip: already the biggest → −1',
            tone: 'red',
            role: 'guard',
            why: 'Every tile beat its right neighbour, as in 4321, so no bigger shuffle exists.',
          },
          {
            match: 'return -1',
            note: 'no bigger shuffle',
            tone: 'red',
            role: 'result',
            why: 'Unlike Next Permutation, we do not wrap around to the smallest order.',
          },
          {
            match: 'j := k - 1',
            note: 'search from the last tile',
            tone: 'blue',
            role: 'setup',
            why: 'The tail is falling, so its rightmost tile that beats the dip is the smallest such tile.',
          },
          {
            match: 'for s[j] <= s[i]',
            note: 'rightmost tile bigger than the dip',
            tone: 'blue',
            role: 'loop',
            why: 'Skip tiles that do not beat the dip; for 534976 the 6 at the end beats 4 at once.',
          },
          {
            match: 'j--',
            note: 'step left',
            tone: 'blue',
            role: 'move',
            why: 'A dip always has a bigger tile to its right, so j never runs past i.',
          },
          {
            match: 's[i], s[j] = s[j], s[i]',
            note: 'swap the dip with it',
            tone: 'green',
            role: 'move',
            why: 'The dip grows by the least possible step: 4 becomes 6, giving 536974.',
          },
          {
            match: 'for l, r := i+1, k-1; l < r',
            note: 'flip the tail so it rises',
            tone: 'purple',
            role: 'loop',
            why: 'The tail is still falling after the swap; reversing it makes it the smallest order.',
          },
          {
            match: 's[l], s[r] = s[r], s[l]',
            note: 'swap the tail ends inward',
            tone: 'purple',
            role: 'move',
            why: '9 7 4 becomes 4 7 9, so 536974 turns into 536479.',
          },
          {
            match: 'val, _ := strconv.Atoi(string(s))',
            note: 'glue the tiles back',
            tone: 'green',
            role: 'setup',
            why: 'The answer is a number, and it must be checked against the 32-bit ceiling.',
          },
          {
            match: 'if val > math.MaxInt32',
            note: 'over the 32-bit ceiling → −1',
            tone: 'red',
            role: 'guard',
            why: '2147483486 shuffles to 2147483648, one too big, so it must answer −1.',
          },
          {
            match: 'return -1',
            note: 'too big for 32 bits',
            tone: 'red',
            role: 'result',
            why: 'The rules say a shuffle that does not fit counts as no answer.',
          },
          {
            match: 'return val',
            note: '536479',
            tone: 'pink',
            role: 'result',
            why: 'The smallest bigger shuffle of 534976 is [[pink|536479]].',
          },
        ],
        cost: {
          time: 'a few walks over at most 10 digits → O(d)',
          space: 'one row of d digit tiles → O(d)',
        },
      },
    },
  ],
};

export default spec;
