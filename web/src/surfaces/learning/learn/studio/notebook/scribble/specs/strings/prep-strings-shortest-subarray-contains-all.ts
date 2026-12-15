import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [2, 3, 1, 2, 4, 3], target = 7 → 2 (bags 4..5: 4 + 3).
 * Trace from the catalog solution:
 *   r=0 sum 2; r=1 sum 5; r=2 sum 6;
 *   r=3 sum 8 ≥ 7 → window 0..3 len 4, best 4; drop 2 → sum 6, l=1.
 *   r=4 sum 10 → window 1..4 len 4 (not better); drop 3 → sum 7, l=2;
 *        window 2..4 len 3, best 3; drop 1 → sum 6, l=3.
 *   r=5 sum 9 → window 3..5 len 3 (not better); drop 2 → sum 7, l=4;
 *        window 4..5 len 2, best 2; drop 4 → sum 3, l=5. Loop ends → 2.
 * Also run: target 100 → 0 (all six bags make only 15). 6 bags have 21 windows.
 */

const bags = [2, 3, 1, 2, 4, 3];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-shortest-subarray-contains-all',
  title: 'How Shortest Subarray works',
  kicker: 'Six candy bags in a row, and a stretchy grabber that grows and shrinks',
  steps: [
    {
      id: 'story',
      label: 'The candy bags',
      title: 'Grab at least 7 candies',
      tone: 'teal',
      body: [
        'Six candy bags sit in a row. They hold **2, 3, 1, 2, 4, 3** candies.',
        'You may grab bags that sit **side by side**, with no gaps. You need at least [[pink|7 candies]]. What is the fewest bags you can grab?',
      ],
      note: 'Every bag has at least one candy. That fact is what makes the trick work.',
      scene: {
        kind: 'story',
        headline: 'Fewest neighbouring bags with ≥ 7?',
        props: [
          { icon: 'gift', label: 'Six bags', sub: '2 3 1 2 4 3', tone: 'orange', badge: '6' },
          { icon: 'backpack', label: 'Grab a row', sub: 'side by side', tone: 'blue' },
          {
            icon: 'trophy',
            label: 'At least 7',
            sub: 'with fewest bags',
            tone: 'pink',
            badge: '≥7',
          },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'If no row of bags reaches 7, the answer is 0.',
      },
    },
    {
      id: 'every-row',
      label: 'Try every row?',
      title: 'Trying every row is a lot of adding',
      tone: 'pink',
      body: [
        'The obvious way: try every start bag and every end bag, add up the candies, and keep the shortest row that reaches 7.',
        'Six bags already have **21** rows to try. With 1,000 bags there are about half a million, and you add the same bags over and over.',
      ],
      note: 'Better: one stretchy grabber that only ever moves to the right.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search',
        cards: [
          {
            title: 'Every row',
            lines: ['each start, each end', '6 bags → 21 rows', 'same adds again'],
            value: 'slow',
            tone: 'red',
            icon: 'gift',
          },
          {
            title: 'Stretchy grabber',
            lines: ['grow the right side', 'shrink the left side', 'each bag in, then out'],
            value: 'one pass',
            tone: 'green',
            icon: 'backpack',
            wins: true,
          },
        ],
        footer: 'Each bag joins once and leaves once.',
      },
    },
    {
      id: 'key-idea',
      label: 'Why drop the left',
      title: 'Enough candy? Drop the left bag',
      tone: 'purple',
      body: [
        'Say bags 0 to 3 hold 8 candies: enough! Write down **4 bags**. Any longer row that also starts at bag 0 is worse, so bag 0 is no use to us anymore.',
        'So [[red|drop the left bag]] and see if the shorter row still reaches 7. Not enough? Then [[green|grow the right side]].',
      ],
      note: 'Bags only add candy, so growing makes the sum bigger and dropping makes it smaller.',
      scene: {
        kind: 'array',
        headline: 'Rows 0..3 already reach 7',
        rows: [{ label: 'candies', values: bags }],
        frames: [
          {
            hint: '2 + 3 + 1 + 2 = 8, enough. Starting at bag 0, nothing shorter reached 7.',
            pointers: [
              { at: 0, label: 'l', tone: 'red' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 3, tone: 'purple', style: 'bracket' }],
            board: [
              { label: 'sum', value: '8', tone: 'purple' },
              { label: 'length', value: '4' },
            ],
            say: { text: 'longer rows from bag 0 are worse → drop bag 0', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Grow and shrink',
      title: 'The grabber walks the row',
      tone: 'blue',
      body: [
        'Finger [[green|r]] adds one bag on the right each turn. While the candy reaches 7, write down the length if it is a new best, then finger [[red|l]] drops the left bag.',
      ],
      note: 'best starts as “none”: the Go code uses the biggest int as a stand-in.',
      scene: {
        kind: 'array',
        headline: 'target = 7',
        rows: [{ label: 'candies', values: bags }],
        frames: [
          {
            hint: 'Start: the grabber is empty. sum = 0, l = 0, no best yet.',
            pointers: [{ at: 0, label: 'l', tone: 'red' }],
            board: [
              { label: 'sum', value: '0' },
              { label: 'best', value: 'none' },
            ],
          },
          {
            hint: 'r = 0: grab the 2. sum = 2, less than 7.',
            pointers: [
              { at: 0, label: 'l', tone: 'red' },
              { at: 0, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '2' },
              { label: 'best', value: 'none' },
            ],
          },
          {
            hint: 'r = 1: grab the 3. sum = 5, still short.',
            pointers: [
              { at: 0, label: 'l', tone: 'red' },
              { at: 1, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '5' },
              { label: 'best', value: 'none' },
            ],
          },
          {
            hint: 'r = 2: grab the 1. sum = 6, one short.',
            pointers: [
              { at: 0, label: 'l', tone: 'red' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '6' },
              { label: 'best', value: 'none' },
            ],
          },
          {
            hint: 'r = 3: grab the 2. sum = 8, enough! Bags 0..3 make 4 bags: best = 4.',
            pointers: [
              { at: 0, label: 'l', tone: 'red' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'sum', value: '8', tone: 'green' },
              { label: 'length', value: '4' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Drop bag 0 (2 candies). sum = 6, not enough, so stop shrinking.',
            pointers: [
              { at: 1, label: 'l', tone: 'red' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '6' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 4: grab the 4. sum = 10, enough. Bags 1..4 are 4 bags: not better than 4.',
            pointers: [
              { at: 1, label: 'l', tone: 'red' },
              { at: 4, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 1, to: 4, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '10', tone: 'green' },
              { label: 'length', value: '4' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Drop the 3: sum = 7, still enough! Bags 2..4 are 3 bags: best = 3.',
            pointers: [
              { at: 2, label: 'l', tone: 'red' },
              { at: 4, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
              { from: 2, to: 4, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '7', tone: 'green' },
              { label: 'length', value: '3' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Drop the 1: sum = 6, not enough. Stop shrinking.',
            pointers: [
              { at: 3, label: 'l', tone: 'red' },
              { at: 4, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '6' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 5: grab the 3. sum = 9, enough. Bags 3..5 are 3 bags: not better than 3.',
            pointers: [
              { at: 3, label: 'l', tone: 'red' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '9', tone: 'green' },
              { label: 'length', value: '3' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Drop the 2: sum = 7, still enough! Bags 4..5 are 2 bags: best = 2.',
            pointers: [
              { at: 4, label: 'l', tone: 'red' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '7', tone: 'green' },
              { label: 'length', value: '2' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Drop the 4: sum = 3, not enough. r has no bags left, so the walk is over.',
            pointers: [
              { at: 5, label: 'l', tone: 'red' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
              { from: 5, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'sum', value: '3' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
            say: { text: 'every bag joined once and left at most once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two bags are enough',
      tone: 'pink',
      body: [
        'The best row is bags 4 and 5: **4 + 3 = 7** candies, exactly enough. No single bag holds 7, so 1 bag can never work.',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: 'The shortest row with ≥ 7 candies',
        rows: [{ label: 'candies', values: bags }],
        frames: [
          {
            hint: 'Bags 4..5 hold 7 candies. The biggest bag holds 4, so one bag is never enough.',
            marks: [{ from: 4, to: 5, tone: 'green', style: 'fill' }],
            board: [
              { label: 'target', value: '7' },
              { label: 'sum', value: '4 + 3 = 7' },
              { label: 'answer', value: '2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'no-row',
      label: 'When none is enough',
      title: 'No row big enough? Say 0',
      tone: 'orange',
      body: [
        'Ask for **100** candies instead. All six bags together hold only 15, so the sum never reaches 100 and best is never written.',
        'The code spots that best is still its “none” stand-in and returns [[orange|0]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Same bags, different targets',
        cards: [
          {
            title: 'target 7',
            lines: ['bags 4 and 5', 'best 4, then 3, 2'],
            value: '2',
            tone: 'green',
          },
          {
            title: 'target 15',
            lines: ['needs all 6 bags', '2+3+1+2+4+3'],
            value: '6',
            tone: 'blue',
          },
          {
            title: 'target 100',
            lines: ['never gets there', 'best stays none'],
            value: '0',
            tone: 'orange',
          },
        ],
        footer: 'Each answer comes from running the solution.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'r is the right finger that grabs, l is the left finger that drops. The inner loop keeps shrinking while the candy still reaches the target.',
      ],
      scene: {
        kind: 'code',
        code: 'func shortestSubarrayContainsAll(nums []int, target int) int {\n\tsum, l, best := 0, 0, int(^uint(0)>>1)\n\tfor r := 0; r < len(nums); r++ {\n\t\tsum += nums[r]\n\t\tfor sum >= target {\n\t\t\tif r-l+1 < best {\n\t\t\t\tbest = r - l + 1\n\t\t\t}\n\t\t\tsum -= nums[l]\n\t\t\tl++\n\t\t}\n\t}\n\tif best == int(^uint(0)>>1) {\n\t\treturn 0\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'sum, l, best := 0, 0, int(^uint(0)>>1)',
            note: 'empty grabber; best = “none” (max int)',
            tone: 'purple',
            role: 'setup',
            why: 'The biggest int stands for "no row found yet", so any real row beats it.',
          },
          {
            match: 'for r := 0; r < len(nums); r++ {',
            note: 'r grabs bags left to right',
            tone: 'green',
            role: 'loop',
            why: 'The right finger visits each bag once, so the whole walk is one pass.',
          },
          {
            match: 'sum += nums[r]',
            note: 'r grabs one more bag',
            tone: 'green',
            role: 'update',
            why: 'The candy climbs 2, 5, 6, 8: at bag 3 it first reaches 7.',
          },
          {
            match: 'for sum >= target {',
            note: 'enough candy: keep shrinking',
            tone: 'blue',
            role: 'loop',
            why: 'Once a row has enough, a longer row from the same start is never better, so we try dropping.',
          },
          {
            match: 'if r-l+1 < best {',
            note: 'shorter than the best?',
            tone: 'pink',
            role: 'compare',
            why: 'Rows of 4, 4, 3, 3 and 2 bags reach 7; only the strictly shorter ones count.',
          },
          {
            match: 'best = r - l + 1',
            note: 'a shorter row: new best',
            tone: 'pink',
            role: 'update',
            why: 'The best shrinks 4 → 3 → 2 (bags 4 and 5).',
          },
          {
            match: 'sum -= nums[l]',
            note: 'l drops the left bag',
            tone: 'red',
            role: 'update',
            why: 'Every bag has candy, so dropping one always makes the sum smaller.',
          },
          {
            match: 'l++',
            note: 'left finger steps right',
            tone: 'red',
            role: 'move',
            why: 'l only moves right, so each bag is dropped at most once.',
          },
          {
            match: 'if best == int(^uint(0)>>1) {',
            note: 'never reached the target',
            tone: 'orange',
            role: 'guard',
            why: 'For target 100 the sum tops out at 15, so best was never written.',
          },
          {
            match: 'return 0',
            note: 'so the answer is 0',
            tone: 'orange',
            role: 'result',
            why: 'The problem asks for 0 when no row holds enough candy.',
          },
          {
            match: 'return best',
            note: 'fewest bags: 2',
            tone: 'pink',
            role: 'result',
            why: 'Bags 4 and 5 hold 4 + 3 = 7, and no single bag holds 7.',
          },
        ],
        cost: {
          time: 'each bag joins once and leaves once → O(n)',
          space: 'three numbers: sum, l, best → O(1)',
        },
      },
    },
  ],
};

export default spec;
