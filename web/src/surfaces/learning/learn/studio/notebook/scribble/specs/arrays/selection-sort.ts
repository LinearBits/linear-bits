import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: race times [16, 14, 12, 13, 11] → [11, 12, 13, 14, 16] in 4 rounds, 10 looks, 3 swaps. */

const times = [16, 14, 12, 13, 11];
const afterRound1 = [11, 14, 12, 13, 16];
const sorted = [11, 12, 13, 14, 16];

const spec: ScribbleSpec = {
  itemId: 'selection-sort',
  title: 'How Selection Sort works',
  kicker: 'Five race times, one results board, and the fastest picked each round',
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
        footer: 'Any two slots may swap — they don’t have to be neighbours.',
      },
    },
    {
      id: 'two-ways',
      label: 'Swap now or later',
      title: 'Swap every time, or once?',
      tone: 'pink',
      body: [
        'Each round you hunt for the fastest time left. You could swap every time you spot a new faster one — but most of those swaps get undone.',
        'Better: keep a finger, [[purple|min]], on the fastest time seen so far, and swap **once** when the round ends.',
      ],
      note: 'The code calls the finger minIdx: the slot of the fastest time seen this round.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to run a round',
        cards: [
          {
            title: 'Swap each time',
            lines: ['found a faster time?', 'swap it in right now', 'many swaps per round'],
            value: 'busy',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: 'Point, swap once',
            lines: ['keep a finger on the', 'fastest seen so far', 'one swap per round'],
            value: '≤ 1 swap',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'looks',
      label: 'Looks pile up',
      title: 'Every round looks at the rest',
      tone: 'pink',
      body: [
        'Finding the fastest of the rest means **looking at every one of them**. Round 1 looks at 4 times, round 2 at 3, then 2, then 1.',
        'That is about n × n ÷ 2 looks — even if the board was already in order.',
      ],
      note: 'The swaps stay cheap, though: never more than n − 1 of them.',
      scene: {
        kind: 'growth',
        headline: 'Looks needed to sort the board',
        rows: [
          { left: '5 times', right: '4+3+2+1 = 10 looks' },
          { left: '100 times', right: '4,950 looks' },
          { left: '10,000 times', right: '~50 million looks' },
        ],
        mood: 'worried',
        footer: 'Simple and steady — but slow on a big board.',
      },
    },
    {
      id: 'idea',
      label: 'Finished + the rest',
      title: 'A finished part that grows',
      tone: 'orange',
      body: [
        'Split the board in two: a [[green|finished]] part on the left and the rest on the right.',
        'Each round finds the fastest time in the rest and swaps it to the **front of the rest**. The finished part grows by one slot per round.',
      ],
      note: 'Once a slot is finished, nothing ever touches it again.',
      scene: {
        kind: 'array',
        headline: 'After 2 rounds: 2 slots are finished',
        rows: [{ values: [11, 12, 14, 13, 16] }],
        frames: [
          {
            hint: 'Slots 0–1 are final. Round 3 will put the fastest of 14, 13, 16 into slot 2.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-1',
      label: 'Round 1, slowly',
      title: 'Round 1 in slow motion',
      tone: 'blue',
      body: [
        'Round 1 fills slot [[blue|i = 0]]. Finger [[orange|j]] scans every time to its right, and finger [[purple|min]] remembers the fastest so far.',
        'Only when the scan ends do we swap — once.',
      ],
      note: 'Round 1 looked at 4 times and made 1 swap.',
      scene: {
        kind: 'array',
        headline: 'Find the fastest, then swap once',
        rows: [{ values: times }],
        frames: [
          {
            hint: 'Round 1 fills slot 0. The finger starts on slot 0 itself: fastest so far is 16.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 0, label: 'min', tone: 'purple' },
            ],
            board: [{ label: 'fastest', value: '16 (slot 0)', tone: 'purple' }],
          },
          {
            hint: 'j = 1: 14 beats 16. Move the finger to slot 1.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 1, label: 'j', tone: 'orange' },
              { at: 1, label: 'min', tone: 'purple' },
            ],
            marks: [{ from: 1, tone: 'purple', style: 'ring' }],
            board: [{ label: 'fastest', value: '14 (slot 1)', tone: 'purple' }],
          },
          {
            hint: 'j = 2: 12 beats 14. Finger → slot 2.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 2, label: 'j', tone: 'orange' },
              { at: 2, label: 'min', tone: 'purple' },
            ],
            marks: [{ from: 2, tone: 'purple', style: 'ring' }],
            board: [{ label: 'fastest', value: '12 (slot 2)', tone: 'purple' }],
          },
          {
            hint: 'j = 3: 13 doesn’t beat 12. The finger stays on slot 2.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
              { at: 2, label: 'min', tone: 'purple' },
            ],
            marks: [{ from: 2, tone: 'purple', style: 'ring' }],
            board: [{ label: 'fastest', value: '12 (slot 2)', tone: 'purple' }],
          },
          {
            hint: 'j = 4: 11 beats 12. Finger → slot 4.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
              { at: 4, label: 'min', tone: 'purple' },
            ],
            marks: [{ from: 4, tone: 'purple', style: 'ring' }],
            board: [{ label: 'fastest', value: '11 (slot 4)', tone: 'purple' }],
          },
          {
            hint: 'Scan over: the fastest is 11 in slot 4. Swap it with slot 0.',
            values: [afterRound1],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 4, label: 'min', tone: 'purple' },
            ],
            hops: [{ from: 4, to: 0, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            board: [{ label: 'fastest', value: '11 (slot 4)', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'other-rounds',
      label: 'The other rounds',
      title: 'Same round, one slot further',
      tone: 'green',
      body: [
        'Every round is the same scan, starting one slot further right. One frame per round this time.',
        'In round 4 the fastest time left is already in place, so the code **skips the swap** (minIdx = i).',
      ],
      note: 'The loop stops after round n − 1: when one time is left, it is already in place.',
      scene: {
        kind: 'array',
        headline: 'One round per frame',
        rows: [{ values: afterRound1 }],
        frames: [
          {
            hint: 'Round 2 (slot 1): scan 12, 13, 16 → fastest is 12 in slot 2. Swap it with 14.',
            values: [[11, 12, 14, 13, 16]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 2, label: 'min', tone: 'purple' },
            ],
            hops: [{ from: 2, to: 1, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Round 3 (slot 2): scan 13, 16 → fastest is 13 in slot 3. Swap it with 14.',
            values: [sorted],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 3, label: 'min', tone: 'purple' },
            ],
            hops: [{ from: 3, to: 2, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Round 4 (slot 3): 16 doesn’t beat 14, so the finger never moves — no swap.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 3, label: 'min', tone: 'purple' },
              { at: 4, label: 'j', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Only 16 is left, so it must be the slowest. Done after n − 1 = 4 rounds.',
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
        'The board now reads [[pink|11, 12, 13, 14, 16]] — fastest first.',
        '4 rounds and 10 looks, but only **3 swaps**. Selection sort never swaps more than n − 1 times, which is handy when moving things is expensive.',
      ],
      note: 'Answer: the same row, rearranged in place.',
      scene: {
        kind: 'array',
        headline: 'Fastest first',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '11 seconds wins, 16 seconds comes last.',
            marks: [{ from: 0, to: 4, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'rounds', value: '4', tone: 'blue' },
              { label: 'looks', value: '10', tone: 'orange' },
              { label: 'swaps', value: '3', tone: 'purple' },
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
        'The outer loop is a round, the inner loop is the scan. Each coloured line is something you just played.',
      ],
      note: 'minIdx is the finger: it stores a slot, not a time.',
      scene: {
        kind: 'code',
        code: 'func selectionSort(nums []int) {\n\tn := len(nums)\n\tfor i := 0; i < n-1; i++ {\n\t\tminIdx := i\n\t\tfor j := i + 1; j < n; j++ {\n\t\t\tif nums[j] < nums[minIdx] {\n\t\t\t\tminIdx = j\n\t\t\t}\n\t\t}\n\t\tif minIdx != i {\n\t\t\tnums[i], nums[minIdx] = nums[minIdx], nums[i]\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'five times on the board',
            tone: 'teal',
            role: 'setup',
            why: 'Rounds and scans are both measured against n.',
          },
          {
            match: 'for i := 0; i < n-1',
            note: 'round i fills slot i',
            tone: 'blue',
            role: 'loop',
            why: 'After n − 1 rounds the last time is the slowest and already in place.',
          },
          {
            match: 'minIdx := i',
            note: 'the finger starts on slot i',
            tone: 'purple',
            role: 'setup',
            why: 'Assume the front of the rest is fastest until the scan finds better.',
          },
          {
            match: 'for j := i + 1',
            note: 'j scans the rest of the board',
            tone: 'orange',
            role: 'loop',
            why: 'Every remaining time must be looked at — 4, 3, 2, 1 looks: 10 in all.',
          },
          {
            match: 'if nums[j] < nums[minIdx]',
            note: 'faster than the finger’s time?',
            tone: 'orange',
            role: 'compare',
            why: 'A smaller time is a faster runner.',
          },
          {
            match: 'minIdx = j',
            note: 'move the finger',
            tone: 'purple',
            role: 'update',
            why: 'Just remember where it is — no swap yet.',
          },
          {
            match: 'if minIdx != i',
            note: 'fastest not in place yet?',
            tone: 'green',
            role: 'compare',
            why: 'In round 4 the 14 is already in slot 3, so the swap is skipped.',
          },
          {
            match: 'nums[i], nums[minIdx] = ',
            note: 'the one swap of the round',
            tone: 'purple',
            role: 'move',
            why: 'At most one swap per round: only 3 swaps for this board.',
          },
        ],
        cost: {
          time: 'about n × n ÷ 2 looks, even when sorted → O(n²)',
          space: 'three fingers (i, j, minIdx) → O(1)',
        },
      },
    },
  ],
};

export default spec;
