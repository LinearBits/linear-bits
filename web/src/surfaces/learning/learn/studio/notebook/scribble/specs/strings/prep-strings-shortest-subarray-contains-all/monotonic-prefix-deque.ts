import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [2, 3, 1, 2, 4, 3], target = 7 → 2 (bags 4..5: 4 + 3).
 * Trace of the monotonic prefix deque (Go, instrumented):
 *   prefix = [0, 2, 5, 6, 8, 12, 15]; best starts at len(nums) + 1 = 7 ("none").
 *   index 0..3: gaps 2, 5, 6 from front 0 are < 7 → push → deque [0 1 2 3].
 *   index 4: 8 − 0 = 8 ≥ 7 → len 4, best 4, pop 0; 8 − 2 = 6 < 7 → push 4 → [1 2 3 4].
 *   index 5: 12 − 2 = 10 → len 4 (not better), pop 1; 12 − 5 = 7 → len 3, best 3, pop 2;
 *            12 − 6 = 6 < 7 → push 5 → [3 4 5].
 *   index 6: 15 − 6 = 9 → len 3 (not better), pop 3; 15 − 8 = 7 → len 2, best 2, pop 4;
 *            15 − 12 = 3 < 7 → push 6 → [5 6]. Return 2.
 *   The back-pop loop never fires: all bags ≥ 1, so prefix keeps climbing.
 * Also run: target 100 → 0. And (outside this problem) [3, −2, 4], target 4:
 *   prefix [0 3 1 5]; at index 2 the back rule drops start 1; answer 1.
 */

const bags = [2, 3, 1, 2, 4, 3];
const prefix = [0, 2, 5, 6, 8, 12, 15];
const E = '';

const spec: ScribbleSpec = {
  itemId: 'prep-strings-shortest-subarray-contains-all',
  solution: {
    approachId: 'monotonic-prefix-deque',
    label: 'Monotonic prefix deque',
    file: 'variants/monotonic-prefix-deque.go',
  },
  title: 'Shortest Subarray with a prefix deque',
  kicker: 'Running candy totals, and a line of start bags that leave once they have won',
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
      note: 'Every bag has at least one candy. Keep that in mind: it will matter later.',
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
        footer: 'This time: running totals and a line of start bags.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A stretchy grabber, or a line of starts?',
      tone: 'pink',
      body: [
        'The main way is a stretchy grabber: add a bag on the right, and drop bags on the left while the candy still reaches 7.',
        'This way first writes [[orange|running totals]], then keeps a line of [[blue|possible start bags]] (a deque: you can remove from both ends). It is the tool for a harder puzzle where bags may hold negative candy. Here it gives the same answer, using more memory.',
      ],
      note: 'Same speed, more memory. We follow it to learn the deque trick.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shortest row',
        cards: [
          {
            title: 'Stretchy grabber',
            lines: ['grow right, shrink left', 'one running sum', 'three numbers: O(1) space'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'backpack',
          },
          {
            title: 'Prefix + deque',
            lines: ['running totals first', 'a line of start bags', 'two lists: O(n) space'],
            value: 'O(n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the prefix deque.',
      },
    },
    {
      id: 'totals',
      label: 'Running totals',
      title: 'Write the candy total so far',
      tone: 'orange',
      body: [
        'prefix[k] is the candy in the first k bags. It starts at **0** (no bags yet), and each new total is the last total plus the next bag.',
        'Six bags give seven totals, one more than the bags.',
      ],
      note: 'prefix[3] = 6 means bags 0, 1 and 2 hold 6 candies together.',
      scene: {
        kind: 'array',
        headline: 'prefix[k + 1] = prefix[k] + bag k',
        rows: [
          { label: 'candies', values: bags },
          { label: 'prefix', values: [0, E, E, E, E, E, E] },
        ],
        frames: [
          {
            hint: 'Start: prefix[0] = 0, the candy before any bag.',
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 'prefix[1] = 0 + 2 = 2.',
            values: [bags, [0, 2, E, E, E, E, E]],
            links: [{ from: [0, 0], to: [1, 1], tone: 'orange', label: '+2' }],
          },
          {
            hint: 'prefix[2] = 2 + 3 = 5.',
            values: [bags, [0, 2, 5, E, E, E, E]],
            links: [{ from: [0, 1], to: [1, 2], tone: 'orange', label: '+3' }],
          },
          {
            hint: 'prefix[3] = 5 + 1 = 6.',
            values: [bags, [0, 2, 5, 6, E, E, E]],
            links: [{ from: [0, 2], to: [1, 3], tone: 'orange', label: '+1' }],
          },
          {
            hint: 'prefix[4] = 6 + 2 = 8.',
            values: [bags, [0, 2, 5, 6, 8, E, E]],
            links: [{ from: [0, 3], to: [1, 4], tone: 'orange', label: '+2' }],
          },
          {
            hint: 'prefix[5] = 8 + 4 = 12.',
            values: [bags, [0, 2, 5, 6, 8, 12, E]],
            links: [{ from: [0, 4], to: [1, 5], tone: 'orange', label: '+4' }],
          },
          {
            hint: 'prefix[6] = 12 + 3 = 15: all six bags together.',
            values: [bags, prefix],
            links: [{ from: [0, 5], to: [1, 6], tone: 'orange', label: '+3' }],
            board: [{ label: 'all bags', value: '15', tone: 'orange' }],
            say: { text: 'the totals only ever go up', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'A gap is a row',
      title: 'Two totals give the candy in a row',
      tone: 'purple',
      body: [
        'Candy in bags i up to j − 1 is a **gap** between two totals: prefix[j] − prefix[i]. Bags 4 and 5: 15 − 8 = 7.',
        'So total i can be a row’s **start**, and total j its **end**. The deque is a line of starts still worth trying, oldest at the [[blue|front]].',
      ],
      note: 'Once a start reaches 7 at some end, every later end only makes a longer row. So that start can leave the line for good.',
      scene: {
        kind: 'array',
        headline: 'Bags 4..5 = prefix[6] − prefix[4]',
        rows: [
          { label: 'candies', values: bags },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'Bags 4 and 5 hold 4 + 3 = 7. The totals say the same: 15 − 8 = 7.',
            marks: [
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'blue', style: 'ring' },
              { row: 1, from: 6, tone: 'purple', style: 'ring' },
            ],
            pointers: [
              { row: 1, at: 4, label: 'start', tone: 'blue' },
              { row: 1, at: 6, label: 'end', tone: 'purple' },
            ],
            board: [
              { label: 'gap', value: '15 − 8 = 7', tone: 'green' },
              { label: 'length', value: '6 − 4 = 2' },
            ],
            say: { text: 'one subtraction instead of adding bags up', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-early',
      label: 'Totals 0 to 4',
      title: 'Starts join the line',
      tone: 'blue',
      body: [
        'Visit the totals left to right. At each [[purple|index]], check the gap to the [[blue|front]] start. While it reaches 7, write the length if it is a new best and pop that start. Then the index joins the back of the line.',
      ],
      note: 'best starts at 7, one more than any real row: it stands for “none yet”.',
      scene: {
        kind: 'array',
        headline: 'target = 7',
        rows: [{ label: 'prefix', values: prefix }],
        frames: [
          {
            hint: 'Start: the line of starts is empty, and best = 7 means none yet.',
            strip: { label: 'deque', items: [] },
            board: [{ label: 'best', value: '7 (none)' }],
          },
          {
            hint: 'index 0: nothing to compare with. 0 joins the line as a possible start.',
            pointers: [{ at: 0, label: 'index', tone: 'purple' }],
            strip: { label: 'deque', items: ['0'] },
            board: [{ label: 'best', value: '7 (none)' }],
          },
          {
            hint: 'index 1: gap to front 0 is 2 − 0 = 2, less than 7. 1 joins the line.',
            pointers: [
              { at: 0, label: 'front', tone: 'blue' },
              { at: 1, label: 'index', tone: 'purple' },
            ],
            strip: { label: 'deque', items: ['0', '1'] },
            board: [
              { label: 'gap', value: '2' },
              { label: 'best', value: '7 (none)' },
            ],
          },
          {
            hint: 'index 2: gap 5 − 0 = 5, still short. 2 joins the line.',
            pointers: [
              { at: 0, label: 'front', tone: 'blue' },
              { at: 2, label: 'index', tone: 'purple' },
            ],
            strip: { label: 'deque', items: ['0', '1', '2'] },
            board: [
              { label: 'gap', value: '5' },
              { label: 'best', value: '7 (none)' },
            ],
          },
          {
            hint: 'index 3: gap 6 − 0 = 6, one short. 3 joins the line.',
            pointers: [
              { at: 0, label: 'front', tone: 'blue' },
              { at: 3, label: 'index', tone: 'purple' },
            ],
            strip: { label: 'deque', items: ['0', '1', '2', '3'] },
            board: [
              { label: 'gap', value: '6' },
              { label: 'best', value: '7 (none)' },
            ],
          },
          {
            hint: 'index 4: gap 8 − 0 = 8 ≥ 7! Length 4 − 0 = 4, so best = 4. Pop start 0.',
            pointers: [
              { at: 0, label: 'front', tone: 'blue' },
              { at: 4, label: 'index', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['1', '2', '3'] },
            board: [
              { label: 'gap', value: '8', tone: 'green' },
              { label: 'length', value: '4' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Front is now 1: gap 8 − 2 = 6 < 7. Stop popping, and 4 joins the line.',
            pointers: [
              { at: 1, label: 'front', tone: 'blue' },
              { at: 4, label: 'index', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            strip: { label: 'deque', items: ['1', '2', '3', '4'] },
            board: [
              { label: 'gap', value: '6' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-late',
      label: 'Totals 5 and 6',
      title: 'Winning starts leave the front',
      tone: 'green',
      body: [
        'The bigger totals 12 and 15 reach 7 from several starts. Each one that reaches it is checked for a new best and then popped, until the front start falls short.',
      ],
      note: 'Every start joins the line once and leaves at most once.',
      scene: {
        kind: 'array',
        headline: 'target = 7',
        rows: [{ label: 'prefix', values: prefix }],
        frames: [
          {
            hint: 'index 5 arrives. The line holds starts 1, 2, 3, 4, and best = 4.',
            pointers: [
              { at: 1, label: 'front', tone: 'blue' },
              { at: 5, label: 'index', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            strip: { label: 'deque', items: ['1', '2', '3', '4'] },
            board: [{ label: 'best', value: '4', tone: 'pink' }],
          },
          {
            hint: 'Gap 12 − 2 = 10 ≥ 7. Length 5 − 1 = 4, not better than 4. Pop start 1.',
            pointers: [
              { at: 1, label: 'front', tone: 'blue' },
              { at: 5, label: 'index', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['2', '3', '4'] },
            board: [
              { label: 'gap', value: '10', tone: 'green' },
              { label: 'length', value: '4' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Front 2: gap 12 − 5 = 7 ≥ 7. Length 5 − 2 = 3, so best = 3. Pop start 2.',
            pointers: [
              { at: 2, label: 'front', tone: 'blue' },
              { at: 5, label: 'index', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['3', '4'] },
            board: [
              { label: 'gap', value: '7', tone: 'green' },
              { label: 'length', value: '3' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Front 3: gap 12 − 6 = 6 < 7. Stop popping, and 5 joins the line.',
            pointers: [
              { at: 3, label: 'front', tone: 'blue' },
              { at: 5, label: 'index', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 2, tone: 'faint', style: 'cross' }],
            strip: { label: 'deque', items: ['3', '4', '5'] },
            board: [
              { label: 'gap', value: '6' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'index 6: gap 15 − 6 = 9 ≥ 7. Length 6 − 3 = 3, not better. Pop start 3.',
            pointers: [
              { at: 3, label: 'front', tone: 'blue' },
              { at: 6, label: 'index', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'ring' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['4', '5'] },
            board: [
              { label: 'gap', value: '9', tone: 'green' },
              { label: 'length', value: '3' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Front 4: gap 15 − 8 = 7 ≥ 7. Length 6 − 4 = 2, so best = 2. Pop start 4.',
            pointers: [
              { at: 4, label: 'front', tone: 'blue' },
              { at: 6, label: 'index', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['5'] },
            board: [
              { label: 'gap', value: '7', tone: 'green' },
              { label: 'length', value: '2' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Front 5: gap 15 − 12 = 3 < 7. Stop, and 6 joins the line. Every total is done.',
            pointers: [
              { at: 5, label: 'front', tone: 'blue' },
              { at: 6, label: 'index', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 4, tone: 'faint', style: 'cross' }],
            strip: { label: 'deque', items: ['5', '6'] },
            board: [
              { label: 'gap', value: '3' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
            say: { text: 'best = 2 is not 7, so it is a real answer', tone: 'green' },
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
        'The best row came from start 4 and end 6: bags 4 and 5, **4 + 3 = 7** candies. No single bag holds 7, so one bag can never work.',
        'Ask for 100 instead: no gap ever reaches it, best stays at its “none” value 7, and the code returns [[orange|0]].',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: 'The shortest row with ≥ 7 candies',
        rows: [
          { label: 'candies', values: bags },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'prefix[6] − prefix[4] = 15 − 8 = 7: bags 4 and 5, length 6 − 4 = 2.',
            marks: [
              { from: 4, to: 5, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'pink', style: 'ring' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'target', value: '7' },
              { label: 'gap', value: '15 − 8 = 7' },
              { label: 'answer', value: '2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'back-rule',
      label: 'The back rule',
      title: 'Why the back of the line never moved',
      tone: 'teal',
      body: [
        'The code has a second rule: before an index joins, starts at the **back** with a total at least as big are thrown out. With these bags it never fired: every bag holds at least 1 candy, so the totals always climb.',
        'It matters only if a bag could hold negative candy. Then a later, lower total is a better start: closer to the end, with a bigger gap.',
      ],
      note: 'With [3, −2, 4] and target 4, the rule throws out start 1, and start 2 then finds the 1-bag answer.',
      scene: {
        kind: 'cards',
        headline: 'When does the back rule fire?',
        cards: [
          {
            title: 'All bags ≥ 1',
            lines: ['totals 0 2 5 6 8 12 15', 'each one bigger', 'back rule never fires'],
            value: 'idle',
            tone: 'blue',
            icon: 'gift',
          },
          {
            title: 'With a −2 bag',
            lines: [
              '3, −2, 4: totals 0 3 1 5',
              'total 1 throws out start 1',
              'then bag 2 alone: answer 1',
            ],
            value: 'fires',
            tone: 'teal',
            icon: 'chart',
          },
        ],
        footer: 'Both were run through the solution.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop writes the running totals. Then each index checks the front start, pops the winners, applies the back rule, and joins the line.',
      ],
      scene: {
        kind: 'code',
        code: 'func shortestSubarrayContainsAll(nums []int, target int) int {\n\tprefix := make([]int, len(nums)+1)\n\tfor index, value := range nums {\n\t\tprefix[index+1] = prefix[index] + value\n\t}\n\tdeque := make([]int, 0, len(prefix))\n\tbest := len(nums) + 1\n\tfor index := range prefix {\n\t\tfor len(deque) > 0 && prefix[index]-prefix[deque[0]] >= target {\n\t\t\tif index-deque[0] < best {\n\t\t\t\tbest = index - deque[0]\n\t\t\t}\n\t\t\tdeque = deque[1:]\n\t\t}\n\t\tfor len(deque) > 0 && prefix[index] <= prefix[deque[len(deque)-1]] {\n\t\t\tdeque = deque[:len(deque)-1]\n\t\t}\n\t\tdeque = append(deque, index)\n\t}\n\tif best == len(nums)+1 {\n\t\treturn 0\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'prefix := make([]int, len(nums)+1)',
            note: 'seven totals, starting at 0',
            tone: 'orange',
            role: 'setup',
            why: 'Any row’s sum is one total minus an earlier one, so rows can be measured without re-adding bags.',
          },
          {
            match: 'for index, value := range nums',
            note: 'add the bags up',
            tone: 'orange',
            role: 'loop',
            why: 'One pass builds every running total: 0, 2, 5, 6, 8, 12, 15.',
          },
          {
            match: 'prefix[index+1] = prefix[index] + value',
            note: 'each total = last total + this bag',
            tone: 'orange',
            role: 'store',
            why: 'Shifted by one so prefix[0] = 0 stands for “no bags yet”.',
          },
          {
            match: 'deque := make([]int, 0, len(prefix))',
            note: 'the line of possible starts',
            tone: 'blue',
            role: 'setup',
            why: 'A deque with rising totals handles negative bags too, which the plain sliding window cannot.',
          },
          {
            match: 'best := len(nums) + 1',
            note: '7 stands for “none yet”',
            tone: 'purple',
            role: 'setup',
            why: 'No real row is longer than 6, so any found row beats it.',
          },
          {
            match: 'for index := range prefix',
            note: 'each total as a possible end',
            tone: 'green',
            role: 'loop',
            why: 'Every end is tried once against the best starts still waiting in the line.',
          },
          {
            match: 'for len(deque) > 0 && prefix[index]-prefix[deque[0]] >= target',
            note: 'front start reaches the target?',
            tone: 'green',
            role: 'loop',
            why: 'The front start is the oldest, so if it works it gives the longest row; keep popping to find shorter ones.',
          },
          {
            match: 'if index-deque[0] < best',
            note: 'shorter than the best?',
            tone: 'pink',
            role: 'compare',
            why: 'The row from that start to here might be the shortest yet.',
          },
          {
            match: 'best = index - deque[0]',
            note: 'a shorter row: new best',
            tone: 'pink',
            role: 'update',
            why: '4, then 3, then 2: bags 4 and 3.',
          },
          {
            match: 'deque = deque[1:]',
            note: 'that start is done: pop the front',
            tone: 'red',
            role: 'pop',
            why: 'Any later end would give it a longer row, so this start can never win again.',
          },
          {
            match: 'for len(deque) > 0 && prefix[index] <= prefix[deque[len(deque)-1]]',
            note: 'back rule: never fires when bags ≥ 1',
            tone: 'teal',
            role: 'loop',
            why: 'A start with a bigger total and an earlier spot is always worse; with only positive bags totals keep rising.',
          },
          {
            match: 'deque = deque[:len(deque)-1]',
            note: 'drop the worse start at the back',
            tone: 'teal',
            role: 'pop',
            why: 'Keeps the totals in the line rising, which is what makes the front check correct.',
          },
          {
            match: 'deque = append(deque, index)',
            note: 'this index joins the line as a start',
            tone: 'blue',
            role: 'push',
            why: 'Every total can start a later row.',
          },
          {
            match: 'if best == len(nums)+1',
            note: 'still “none”: return 0',
            tone: 'orange',
            role: 'guard',
            why: 'No row ever reached the target, like target 100.',
          },
          {
            match: 'return 0',
            note: 'no row works',
            tone: 'orange',
            role: 'result',
            why: '0 means no answer.',
          },
          {
            match: 'return best',
            note: 'answer: 2',
            tone: 'pink',
            role: 'result',
            why: 'Bags 4 and 3 make 7 with just two bags.',
          },
        ],
        cost: {
          time: 'each index joins once and leaves at most once → O(n)',
          space: 'the totals and the deque, n + 1 each → O(n)',
        },
      },
    },
  ],
};

export default spec;
