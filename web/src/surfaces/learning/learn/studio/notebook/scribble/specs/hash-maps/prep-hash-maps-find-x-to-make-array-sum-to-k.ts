import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [4, 9, 3], target = 10 → 4.
 * Trace from the catalog solution (instrumented):
 *   sorted a = [3, 4, 9]; lo = 3, hi = 9.
 *   capped sums for x = 3..9: 9, 11, 12, 13, 14, 15, 16.
 *   lo 3 hi 9 → mid 6, capped [3, 4, 6] = 13 ≥ 10 → hi = 6.
 *   lo 3 hi 6 → mid 4, capped [3, 4, 4] = 11 ≥ 10 → hi = 4.
 *   lo 3 hi 4 → mid 3, capped [3, 3, 3] = 9 < 10 → lo = 4.
 *   lo = hi = 4 → return 4.
 */

const xs = [3, 4, 5, 6, 7, 8, 9];
const sums = [9, 11, 12, 13, 14, 15, 16];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-x-to-make-array-sum-to-k',
  title: 'How Find X to Sum to K works',
  kicker: 'Three block towers, one low ceiling, and a guess that halves each time',
  steps: [
    {
      id: 'story',
      label: 'The towers',
      title: 'How low can the ceiling go?',
      tone: 'teal',
      body: [
        'Three towers of blocks stand **4**, **9** and **3** blocks tall. You slide a ceiling down to height **x**. Any tower taller than x gets squashed down to exactly x.',
        'You need at least **10** blocks left standing. What is the [[pink|lowest]] ceiling x that still keeps 10?',
      ],
      note: 'x must stay between the shortest tower (3) and the tallest (9).',
      scene: {
        kind: 'story',
        headline: 'Squash to x, keep at least 10 blocks',
        props: [
          {
            icon: 'box',
            label: 'Three towers',
            sub: '4, 9, 3 blocks',
            tone: 'orange',
            badge: '16',
          },
          { icon: 'flag', label: 'Need', sub: 'at least 10 left', tone: 'blue' },
          { icon: 'magnifier', label: 'Lowest x', sub: 'between 3 and 9', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'squash to x', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'All 16 blocks stand when nothing is squashed.',
      },
    },
    {
      id: 'squash',
      label: 'What squashing does',
      title: 'Try one ceiling: x = 6',
      tone: 'orange',
      body: [
        'First the code lines the towers up from short to tall: **3, 4, 9**. Now the shortest is first and the tallest is last, and the total is still 16.',
        'Now try x = 6. The 3 and the 4 fit under it. The 9 is squashed to [[orange|6]]. Blocks left: 3 + 4 + 6 = **13**.',
      ],
      note: 'The kept count is called the capped sum: every tower counts as min(height, x).',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Towers before and after a ceiling at 6',
        rows: [{ values: [4, 9, 3] }],
        showIndex: false,
        frames: [
          {
            hint: 'Three towers, 4, 9 and 3 blocks: 16 in all.',
            board: [{ label: 'blocks', value: '16' }],
          },
          {
            hint: 'Sort them short to tall: 3, 4, 9.',
            values: [[3, 4, 9]],
            fresh: true,
            board: [{ label: 'blocks', value: '16' }],
          },
          {
            hint: 'Ceiling at 6: the 9 is squashed to 6. Blocks left: 3 + 4 + 6 = 13.',
            values: [[3, 4, 6]],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'x', value: '6', tone: 'orange' },
              { label: 'kept', value: '13', tone: 'green' },
            ],
            say: { text: '13 ≥ 10, so 6 works. Can we go lower?', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Try every x?',
      title: 'Check every x, or guess in the middle?',
      tone: 'pink',
      body: [
        'One way: try x = 3, then 4, then 5 … and stop at the first one that keeps 10. Each try adds up every tower again.',
        'With tall towers there could be millions of x values to try. A smarter way guesses in the [[green|middle]] and throws away half the choices each time.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the lowest x',
        cards: [
          {
            title: 'Every x in turn',
            lines: ['3, 4, 5, 6 …', 'add up the towers', 'each time'],
            value: 'slow',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Halve the range',
            lines: ['guess the middle x', 'keep the half', 'that can still win'],
            value: 'fast',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Halving only works because of one neat fact (next step).',
      },
    },
    {
      id: 'key-idea',
      label: 'Higher x, more blocks',
      title: 'A higher ceiling never keeps fewer',
      tone: 'purple',
      body: [
        'Raise the ceiling by one and every tower keeps the same or one more block. So the kept count only [[purple|grows]] as x grows.',
        'That means the line of x values splits cleanly: a run of [[red|too few]] on the left, then [[green|enough]] all the way to the right. We want the first green one.',
      ],
      note: 'This table is just to see the pattern. The code never builds it.',
      scene: {
        kind: 'array',
        headline: 'Blocks kept for every ceiling x',
        showIndex: false,
        rows: [
          { label: 'x', values: xs },
          { label: 'kept', values: sums },
        ],
        frames: [
          {
            hint: 'Kept blocks for x = 3 to 9: 9, 11, 12, 13, 14, 15, 16. Always rising.',
            hops: [{ row: 1, from: 0, to: 6, tone: 'purple', label: 'grows' }],
          },
          {
            hint: 'Only x = 3 keeps too few (9). From x = 4 on, there are always 10 or more.',
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'fill' },
              { row: 1, from: 1, to: 6, tone: 'green', style: 'fill' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
            ],
            say: { text: 'no, then yes, yes, yes … find the first yes', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Halve the range',
      title: 'Guess the middle, keep the good half',
      tone: 'green',
      body: [
        'Fingers [[blue|lo]] and [[blue|hi]] start at the shortest and tallest tower: 3 and 9. Guess [[orange|mid]] halfway between.',
        'If mid keeps 10 or more, it might be the answer, so **hi** moves down to mid. If not, the answer is higher, so **lo** jumps to mid + 1. Stop when lo meets hi.',
      ],
      note: 'mid = lo + (hi − lo) / 2 rounds down, so mid can equal lo but never hi.',
      scene: {
        kind: 'array',
        headline: 'Ceiling choices from 3 to 9',
        showIndex: false,
        rows: [{ label: 'x', values: xs }],
        frames: [
          {
            hint: 'lo = 3 (shortest tower), hi = 9 (tallest). The answer is somewhere in here.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 6, label: 'hi', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'mid = 6. Squash to 6: 3 + 4 + 6 = 13 ≥ 10. Enough! hi moves down to 6.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 3, label: 'hi', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '6', tone: 'orange' },
              { label: 'kept', value: '3+4+6 = 13', tone: 'green' },
              { label: 'move', value: 'hi = 6' },
            ],
          },
          {
            hint: 'mid = 4. Squash to 4: 3 + 4 + 4 = 11 ≥ 10. Enough again! hi moves to 4.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 1, label: 'hi', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, to: 6, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '4', tone: 'orange' },
              { label: 'kept', value: '3+4+4 = 11', tone: 'green' },
              { label: 'move', value: 'hi = 4' },
            ],
          },
          {
            hint: 'mid = 3. Squash to 3: 3 + 3 + 3 = 9 < 10. Too few! lo jumps to 3 + 1 = 4.',
            pointers: [
              { at: 0, label: 'mid', tone: 'orange' },
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 2, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'mid', value: '3', tone: 'orange' },
              { label: 'kept', value: '3+3+3 = 9', tone: 'red' },
              { label: 'move', value: 'lo = 4' },
            ],
          },
          {
            hint: 'lo = hi = 4. Only one choice is left, so the loop stops. The answer is 4.',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'done' },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'tries', value: '3' },
              { label: 'answer', value: 'x = 4', tone: 'green' },
            ],
            say: { text: 'three guesses instead of trying all seven', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The ceiling sits at 4',
      tone: 'pink',
      body: [
        'At x = 4 the 9-block tower is squashed to 4. Blocks left: 3 + 4 + 4 = [[green|11]], enough.',
        'One lower, at x = 3, the 4 would be squashed too: 3 + 3 + 3 = [[red|9]], too few. So **4** is the lowest ceiling that works.',
      ],
      note: 'Answer: 4.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Squashed to 4, then to 3',
        showIndex: false,
        rows: [{ values: [3, 4, 4] }],
        frames: [
          {
            hint: 'x = 4: towers 3, 4, 4 keep 11 blocks. That is at least 10.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'x', value: '4', tone: 'green' },
              { label: 'kept', value: '11 ≥ 10', tone: 'green' },
            ],
          },
          {
            hint: 'x = 3: towers 3, 3, 3 keep only 9 blocks. Not enough.',
            values: [[3, 3, 3]],
            marks: [{ from: 0, to: 2, tone: 'red', style: 'fill' }],
            board: [
              { label: 'x', value: '3', tone: 'red' },
              { label: 'kept', value: '9 < 10', tone: 'red' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
            say: { text: 'the lowest ceiling that still keeps 10 is 4', tone: 'pink' },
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
        'cappedSum squashes the towers to x and counts what is left. The loop is the lo and hi fingers closing in on the first x that keeps enough.',
      ],
      note: 'Each guess costs one walk over the towers, and the range halves every guess.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\nfunc cappedSum(a []int, x int) int {\n\ts := 0\n\tfor _, v := range a {\n\t\tif v > x {\n\t\t\ts += x\n\t\t} else {\n\t\t\ts += v\n\t\t}\n\t}\n\treturn s\n}\n\nfunc findXToMakeArraySumToK(a []int, target int) int {\n\tsort.Ints(a)\n\tlo, hi := a[0], a[len(a)-1]\n\tfor lo < hi {\n\t\tmid := lo + (hi-lo)/2\n\t\tif cappedSum(a, mid) >= target {\n\t\t\thi = mid\n\t\t} else {\n\t\t\tlo = mid + 1\n\t\t}\n\t}\n\treturn lo\n}\n',
        notes: [
          {
            match: 's := 0',
            note: 'no blocks counted yet',
            tone: 'green',
            role: 'setup',
            why: 'cappedSum answers one question: with the ceiling at x, how many blocks still stand?',
          },
          {
            match: 'for _, v := range a',
            note: 'look at each tower',
            tone: 'orange',
            role: 'loop',
            why: 'Every tower adds some blocks, so all of them must be counted for each guess.',
          },
          {
            match: 'if v > x',
            note: 'taller than the ceiling?',
            tone: 'orange',
            role: 'compare',
            why: 'Only towers above the ceiling lose blocks; with x = 6 that is just the 9.',
          },
          {
            match: 's += x',
            note: 'squashed: counts only x blocks',
            tone: 'orange',
            role: 'update',
            why: 'A squashed tower is cut to the ceiling height, so it keeps exactly x blocks.',
          },
          {
            match: 's += v',
            note: 'short tower: keeps all its blocks',
            tone: 'green',
            role: 'update',
            why: 'Towers under the ceiling are untouched — 3 and 4 keep everything at x = 6.',
          },
          {
            match: 'return s',
            note: 'blocks left under the ceiling',
            tone: 'green',
            role: 'result',
            why: 'At x = 6 that is 3 + 4 + 6 = 13.',
          },
          {
            match: 'sort.Ints(a)',
            note: 'line the towers up short to tall',
            tone: 'teal',
            role: 'sort',
            why: 'Sorted, the shortest and tallest towers sit at the two ends, giving the search range.',
          },
          {
            match: 'lo, hi := a[0], a[len(a)-1]',
            note: 'lo = shortest, hi = tallest tower',
            tone: 'blue',
            role: 'setup',
            why: 'Ceilings above 9 change nothing, so the answer lies between 3 and 9.',
          },
          {
            match: 'for lo < hi',
            note: 'until lo and hi meet',
            tone: 'blue',
            role: 'loop',
            why: 'Each guess halves the range, because a higher ceiling never keeps fewer blocks.',
          },
          {
            match: 'mid := lo + (hi-lo)/2',
            note: 'guess the middle ceiling',
            tone: 'orange',
            role: 'setup',
            why: 'Writing it as lo + half the gap avoids overflow on huge towers.',
          },
          {
            match: 'if cappedSum(a, mid) >= target',
            note: 'keeps enough blocks?',
            tone: 'green',
            role: 'compare',
            why: 'Kept blocks only rise with x, so one test tells which half can still hold the lowest x.',
          },
          {
            match: 'hi = mid',
            note: 'yes: mid might be the answer',
            tone: 'green',
            role: 'move',
            why: 'mid works, but a lower ceiling might too, so keep mid in the range: 6, then 4.',
          },
          {
            match: 'lo = mid + 1',
            note: 'no: the answer is higher',
            tone: 'red',
            role: 'move',
            why: 'At x = 3 only 9 blocks stand, so 3 and everything below it is ruled out.',
          },
          {
            match: 'return lo',
            note: 'lo met hi: the lowest x that works',
            tone: 'pink',
            role: 'result',
            why: 'The range shrank to one ceiling, 4, which keeps 11 ≥ 10 blocks while 3 keeps only 9.',
          },
        ],
        cost: {
          time: 'sort n log n, then log(max − min) guesses × n each',
          space: 'O(1) extra (the sort works in place)',
        },
      },
    },
  ],
};

export default spec;
