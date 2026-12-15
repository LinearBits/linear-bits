import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: race times [16, 14, 12, 13, 11] → [11, 12, 13, 14, 16] (same board as the main explainer).
 * Instrumented Go trace:
 *   round left 0, right 4: looks 14 (min 1), 12 (min 2), 13 (—), 11 (min 4); max stays 0 (16)
 *     swap 0↔4 → [11 14 12 13 16]; maximum == left → maximum = 4; swap 4↔4 (no change)
 *   round left 1, right 3: looks 12 (min 2), 13 (—); max stays 1 (14)
 *     swap 1↔2 → [11 12 14 13 16]; maximum == left → maximum = 2; swap 3↔2 → [11 12 13 14 16]
 *   left 2 = right 2 → stop. 2 rounds, 6 looks (12 comparisons), 4 swaps (one swaps slot 4 with itself).
 *   The repair fires in both rounds on this board.
 */

const times = [16, 14, 12, 13, 11];
const afterRound1 = [11, 14, 12, 13, 16];
const sorted = [11, 12, 13, 14, 16];

const spec: ScribbleSpec = {
  itemId: 'selection-sort',
  solution: {
    approachId: 'bidirectional-min-max-selection',
    label: 'Bidirectional min-max selection',
    file: 'variants/bidirectional-min-max-selection.go',
  },
  title: 'Selection Sort from both ends',
  kicker: 'Five race times, and the fastest and slowest both placed every round',
  steps: [
    {
      id: 'story',
      label: 'The results board',
      title: 'Fastest first',
      tone: 'teal',
      body: [
        'Five runners just finished a 100 m race. Their times went up on the board in lane order: [[teal|16, 14, 12, 13, 11]] seconds.',
        'Rewrite the board **fastest first**. You may swap any two times on the board — but only two at once.',
      ],
      note: 'Smaller time = faster runner = nearer the top of the board.',
      scene: {
        kind: 'story',
        headline: 'Put the race times in order',
        props: [
          { icon: 'clock', label: 'Five times', sub: '16 14 12 13 11', tone: 'teal' },
          { icon: 'person', label: 'Swap any two', sub: 'one swap at a time', tone: 'orange' },
          { icon: 'trophy', label: 'Fastest first', sub: 'smallest in slot 0', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: place the fastest and the slowest each round.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One end, or both ends?',
      tone: 'pink',
      body: [
        'The main way scans the rest of the board each round for the **fastest** time and swaps it to the front. One slot is finished per round.',
        'This way keeps two fingers during the same scan: [[purple|min]] on the fastest and [[orange|max]] on the slowest. Then it swaps one to each end, finishing **two** slots per round.',
      ],
      note: 'Half the rounds, but each look now checks against two fingers instead of one.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to run a round',
        cards: [
          {
            title: 'One end',
            lines: ['scan for the fastest', 'swap it to the front', '5 times → 4 rounds'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Both ends',
            lines: ['scan for fastest + slowest', 'one to each end', '5 times → 2 rounds'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow both ends.',
      },
    },
    {
      id: 'idea',
      label: 'Two finished ends',
      title: 'The finished parts grow from both sides',
      tone: 'orange',
      body: [
        'Each round works on a window from [[blue|left]] to [[blue|right]]. The fastest time in it goes to the window’s left end, the slowest to its right end.',
        'Then the window shrinks by one slot on **each** side. Finished slots are never touched again.',
      ],
      note: 'The rounds stop when left and right meet: one time in the middle is already in place.',
      scene: {
        kind: 'array',
        headline: 'After round 1: both ends are finished',
        rows: [{ values: afterRound1 }],
        frames: [
          {
            hint: '11 and 16 are final. Round 2 only scans the window 14, 12, 13.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-1-scan',
      label: 'Round 1: the scan',
      title: 'Round 1: one scan, two fingers',
      tone: 'blue',
      body: [
        'Finger [[green|i]] walks the window. At each time, ask two questions: faster than [[purple|min]]? Move min. Slower than [[orange|max]]? Move max.',
      ],
      note: 'Both fingers start on the window’s first slot.',
      scene: {
        kind: 'array',
        headline: 'Window: slots 0 to 4',
        rows: [{ values: times }],
        frames: [
          {
            hint: 'Round 1: left = 0, right = 4. min and max both start on slot 0: 16.',
            pointers: [
              { at: 0, label: 'min', tone: 'purple' },
              { at: 0, label: 'max', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'fastest', value: '16 (slot 0)', tone: 'purple' },
              { label: 'slowest', value: '16 (slot 0)', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 1: 14 beats 16, so min → slot 1. 14 is not slower than 16: max stays.',
            pointers: [
              { at: 0, label: 'max', tone: 'orange' },
              { at: 1, label: 'i', tone: 'green' },
              { at: 1, label: 'min', tone: 'purple' },
            ],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'fastest', value: '14 (slot 1)', tone: 'purple' },
              { label: 'slowest', value: '16 (slot 0)', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 2: 12 beats 14, so min → slot 2. max stays on 16.',
            pointers: [
              { at: 0, label: 'max', tone: 'orange' },
              { at: 2, label: 'i', tone: 'green' },
              { at: 2, label: 'min', tone: 'purple' },
            ],
            marks: [
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'fastest', value: '12 (slot 2)', tone: 'purple' },
              { label: 'slowest', value: '16 (slot 0)', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 3: 13 is not faster than 12 and not slower than 16. Nobody moves.',
            pointers: [
              { at: 0, label: 'max', tone: 'orange' },
              { at: 2, label: 'min', tone: 'purple' },
              { at: 3, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'fastest', value: '12 (slot 2)', tone: 'purple' },
              { label: 'slowest', value: '16 (slot 0)', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 4: 11 beats 12, so min → slot 4. The scan is over.',
            pointers: [
              { at: 0, label: 'max', tone: 'orange' },
              { at: 4, label: 'i', tone: 'green' },
              { at: 4, label: 'min', tone: 'purple' },
            ],
            marks: [
              { from: 4, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'fastest', value: '11 (slot 4)', tone: 'purple' },
              { label: 'slowest', value: '16 (slot 0)', tone: 'orange' },
            ],
            say: { text: '4 looks found both fingers’ times', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'round-1-swaps',
      label: 'Round 1: two swaps',
      title: 'Two swaps, and a finger to fix',
      tone: 'purple',
      body: [
        'First swap: the fastest time goes to slot [[blue|left]]. But here the slowest time **was** in slot left, so that swap just carried it off to slot 4.',
        'So before the second swap, the code fixes [[orange|max]]: if max was on slot left, the slowest time now sits where min was.',
      ],
      note: 'Without the fix, the second swap would move the 11 instead of the 16.',
      scene: {
        kind: 'array',
        headline: 'min → left end, max → right end',
        rows: [{ values: times }],
        frames: [
          {
            hint: 'Scan done: fastest 11 in slot 4, slowest 16 in slot 0. Two swaps to go.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'max', tone: 'orange' },
              { at: 4, label: 'right', tone: 'blue' },
              { at: 4, label: 'min', tone: 'purple' },
            ],
            marks: [
              { from: 4, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Swap the fastest into slot left = 0. But that carries the slowest, 16, to slot 4!',
            values: [afterRound1],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'max', tone: 'orange' },
              { at: 4, label: 'right', tone: 'blue' },
              { at: 4, label: 'min', tone: 'purple' },
            ],
            hops: [{ from: 4, to: 0, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'max still points at slot 0, which now holds 11. Fix it: max = min = slot 4.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'blue' },
              { at: 4, label: 'max', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'max was on left → max = min', tone: 'red' },
          },
          {
            hint: 'Swap slot right = 4 with slot max = 4: the same slot, so nothing moves. Both ends done.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'blue' },
              { at: 4, label: 'max', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            say: { text: '11 and 16 are finished', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Round 2: a smaller window',
      tone: 'green',
      body: [
        'The window shrinks to slots 1–3. Same scan, same two swaps — and the same trouble: the slowest time, 14, sits in slot left again, so max needs fixing again.',
      ],
      note: 'After round 2, left and right meet in the middle and the loop stops.',
      scene: {
        kind: 'array',
        headline: 'Window: slots 1 to 3',
        rows: [{ values: afterRound1 }],
        frames: [
          {
            hint: 'Round 2: left = 1, right = 3. min and max both start on slot 1: 14.',
            pointers: [
              { at: 1, label: 'min', tone: 'purple' },
              { at: 1, label: 'max', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 1, to: 3, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'fastest', value: '14 (slot 1)', tone: 'purple' },
              { label: 'slowest', value: '14 (slot 1)', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 2: 12 beats 14, so min → slot 2. 12 is not slower: max stays on 14.',
            pointers: [
              { at: 1, label: 'max', tone: 'orange' },
              { at: 2, label: 'i', tone: 'green' },
              { at: 2, label: 'min', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'fastest', value: '12 (slot 2)', tone: 'purple' },
              { label: 'slowest', value: '14 (slot 1)', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 3: 13 is not faster than 12 and not slower than 14. The scan is over.',
            pointers: [
              { at: 1, label: 'max', tone: 'orange' },
              { at: 2, label: 'min', tone: 'purple' },
              { at: 3, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'fastest', value: '12 (slot 2)', tone: 'purple' },
              { label: 'slowest', value: '14 (slot 1)', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the fastest, 12, into slot left = 1. That pushes the slowest, 14, to slot 2.',
            values: [[11, 12, 14, 13, 16]],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 1, label: 'max', tone: 'orange' },
              { at: 2, label: 'min', tone: 'purple' },
              { at: 3, label: 'right', tone: 'blue' },
            ],
            hops: [{ from: 2, to: 1, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'max still points at slot 1, which now holds 12. Fix it again: max = min = slot 2.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'max', tone: 'orange' },
              { at: 3, label: 'right', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'max was on left → max = min', tone: 'red' },
          },
          {
            hint: 'Swap the slowest, 14, into slot right = 3. Slots 1 and 3 are finished.',
            values: [sorted],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'max', tone: 'orange' },
              { at: 3, label: 'right', tone: 'blue' },
            ],
            hops: [{ from: 2, to: 3, tone: 'orange', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'left and right both move to slot 2 and meet: one time left, already in place.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            say: { text: 'fastest first: 11 12 13 14 16', tone: 'green' },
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
        'The board reads [[pink|11, 12, 13, 14, 16]], fastest first, after just **2 rounds** and 6 looks. The main way needed 4 rounds and 10 looks.',
        'But every look compared a time with **both** fingers: 12 comparisons, against the main way’s 10. Fewer rounds, not less work: both are O(n²).',
      ],
      note: 'Swaps: 4, but one of them swapped slot 4 with itself.',
      scene: {
        kind: 'array',
        headline: 'Fastest first',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '11 seconds wins, 16 seconds comes last.',
            marks: [{ from: 0, to: 4, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'rounds', value: '2', tone: 'blue' },
              { label: 'looks', value: '6', tone: 'orange' },
              { label: 'compares', value: '12', tone: 'purple' },
            ],
            say: { text: 'sorted ✓', tone: 'pink' },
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
        'The outer loop is a round: left and right close in by one slot each. The inner loop is the scan with two fingers, then come the two swaps and the fix in between.',
      ],
      note: 'minimum and maximum store slots, not times — that is why the fix is needed.',
      scene: {
        kind: 'code',
        code: 'func selectionSort(nums []int) {\n\tfor left, right := 0, len(nums)-1; left < right; left, right = left+1, right-1 {\n\t\tminimum, maximum := left, left\n\t\tfor index := left + 1; index <= right; index++ {\n\t\t\tif nums[index] < nums[minimum] {\n\t\t\t\tminimum = index\n\t\t\t}\n\t\t\tif nums[index] > nums[maximum] {\n\t\t\t\tmaximum = index\n\t\t\t}\n\t\t}\n\t\tnums[left], nums[minimum] = nums[minimum], nums[left]\n\t\tif maximum == left {\n\t\t\tmaximum = minimum\n\t\t}\n\t\tnums[right], nums[maximum] = nums[maximum], nums[right]\n\t}\n}\n',
        notes: [
          {
            match: 'for left, right := 0, len(nums)-1',
            note: 'a round: the window closes in from both ends',
            tone: 'blue',
            role: 'loop',
            why: 'Each round finishes **two** slots, one at each end, so about n ÷ 2 rounds are enough.',
          },
          {
            match: 'minimum, maximum := left, left',
            note: 'both fingers start on slot left',
            tone: 'purple',
            role: 'setup',
            why: 'The first time in the window is both the fastest and the slowest seen so far.',
          },
          {
            match: 'index := left + 1; index <= right',
            note: 'scan the rest of the window',
            tone: 'green',
            role: 'loop',
            why: 'One scan feeds both fingers, so a single pass over the window finds both the fastest and the slowest time.',
          },
          {
            match: 'if nums[index] < nums[minimum]',
            note: 'faster? move min',
            tone: 'purple',
            role: 'compare',
            why: 'Each look is compared with **both** fingers, which is why the comparisons do not shrink.',
          },
          {
            match: 'minimum = index',
            note: 'min jumps to the faster time',
            tone: 'purple',
            role: 'update',
            why: 'In round 1 min moves to the 14, then the 12, then the 11.',
          },
          {
            match: 'if nums[index] > nums[maximum]',
            note: 'slower? move max',
            tone: 'orange',
            role: 'compare',
            why: 'The second question finds the slowest time in the same scan.',
          },
          {
            match: 'maximum = index',
            note: 'max jumps to the slower time',
            tone: 'orange',
            role: 'update',
            why: 'On this board max never moves: the slowest time starts in slot left both rounds.',
          },
          {
            match: 'nums[left], nums[minimum] = ',
            note: 'fastest to the left end',
            tone: 'purple',
            role: 'move',
            why: 'The fastest time in the window belongs at its left end, finished for good.',
          },
          {
            match: 'if maximum == left',
            note: 'did that swap move the slowest?',
            tone: 'red',
            role: 'branch',
            why: 'If the slowest sat in slot left, the first swap just carried it to where min was.',
          },
          {
            match: 'maximum = minimum',
            note: 'follow it to where min was',
            tone: 'red',
            role: 'update',
            why: 'Without this fix the second swap would grab the wrong time — it fires in both rounds here.',
          },
          {
            match: 'nums[right], nums[maximum] = ',
            note: 'slowest to the right end',
            tone: 'orange',
            role: 'move',
            why: 'The slowest time belongs at the window’s right end, so both ends finish this round.',
          },
        ],
        cost: {
          time: 'about n × n ÷ 2 comparisons, even when sorted → O(n²)',
          space: 'five fingers: left, right, i, min, max → O(1)',
        },
      },
    },
  ],
};

export default spec;
