import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [-1, 0, 3, 5, 9, 12]. target 9 → 4, target 2 → -1.
 * Trace from the catalog solution (instrumented):
 *   target 9: lo 0 hi 5 mid 2 (3 < 9) → lo = 3; lo 3 hi 5 mid 4 (9) → return 4.
 *   target 2: lo 0 hi 5 mid 2 (3 > 2) → hi = 1; lo 0 hi 1 mid 0 (−1 < 2) → lo = 1;
 *             lo 1 hi 1 mid 1 (0 < 2) → lo = 2; lo 2 > hi 1 → return −1.
 */

const jars = [-1, 0, 3, 5, 9, 12];

const spec: ScribbleSpec = {
  itemId: 'binary-search',
  title: 'How Binary Search works',
  kicker: 'Six jars in a row, one number to find, and half the shelf gone per peek',
  steps: [
    {
      id: 'story',
      label: 'The jar shelf',
      title: 'Which jar holds the 9?',
      tone: 'teal',
      body: [
        'Six jars stand on a shelf. Each one has a number on its lid, and they go up from left to right: **−1, 0, 3, 5, 9, 12**.',
        'You want the jar with [[pink|9]]. Say its spot on the shelf (counting from 0). If no jar has your number, say **−1**.',
      ],
      note: 'Every lid has a different number, and they are already in order. That order is the whole trick.',
      scene: {
        kind: 'story',
        headline: 'Find the spot of the number 9',
        props: [
          { icon: 'shelf', label: 'Six jars', sub: '−1 0 3 5 9 12', tone: 'orange', badge: '6' },
          { icon: 'magnifier', label: 'Look for', sub: 'the number 9', tone: 'pink' },
          { icon: 'flag', label: 'Answer', sub: 'its spot, or −1', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'peek at lids', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Small numbers on the left, big numbers on the right.',
      },
    },
    {
      id: 'two-ways',
      label: 'Left to right?',
      title: 'Peek at every jar, or start in the middle?',
      tone: 'pink',
      body: [
        'The easy way: lift lid after lid from the left until you see 9. The 9 is in spot 4, so that takes **5** peeks.',
        'The clever way: peek at the [[green|middle]] jar first. Its number tells you which half the 9 must be in, so the other half is never opened. Here that takes only **2** peeks.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the 9',
        cards: [
          {
            title: 'Left to right',
            lines: ['−1? 0? 3? 5? 9!', 'one jar at a time'],
            value: '5 peeks',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Middle first',
            lines: ['3? too small → right', '9! found'],
            value: '2 peeks',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Next: why the gap grows huge on a long shelf.',
      },
    },
    {
      id: 'growth',
      label: 'Long shelves',
      title: 'Halving beats walking, by a lot',
      tone: 'orange',
      body: [
        'Walking left to right may need a peek at **every** jar. Halving cuts the shelf in two with each peek, so even a giant shelf runs out fast.',
        'A million jars halve down to one jar in about **20** peeks.',
      ],
      note: 'The worst case for halving is the number of times you can split the shelf in half, plus one.',
      scene: {
        kind: 'growth',
        headline: 'Most peeks needed: walk vs halve',
        rows: [
          { left: '6 jars', right: '6 vs 3 peeks' },
          { left: '1,000 jars', right: '1,000 vs 10 peeks' },
          { left: '1 million jars', right: '1 million vs 20' },
        ],
        mood: 'happy',
        footer: 'Doubling the shelf adds just one more peek.',
      },
    },
    {
      id: 'key-idea',
      label: 'One peek, half gone',
      title: 'Why one peek throws away half',
      tone: 'purple',
      body: [
        'Peek at the middle jar, spot 2. Its lid says **3**, which is smaller than 9.',
        'The jars are in order, so every jar to the left of it is even smaller. None of them can be 9. They are [[red|crossed out]] without lifting a single lid.',
      ],
      note: 'The same works the other way: a lid bigger than the target crosses out everything to its right.',
      scene: {
        kind: 'array',
        headline: 'Peek at the middle jar',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'Six jars in order. The 9 could be anywhere.',
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'The middle jar says 3. 3 is smaller than 9.',
            pointers: [{ at: 2, label: 'mid', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'peek', value: '3', tone: 'orange' },
              { label: 'want', value: '9', tone: 'pink' },
            ],
          },
          {
            hint: 'So −1, 0 and 3 are all too small. Only 5, 9, 12 can still hold the 9.',
            pointers: [{ at: 2, label: 'mid', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            say: { text: 'one peek, three jars gone', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-found',
      label: 'Find the 9',
      title: 'Squeeze lo and hi around the 9',
      tone: 'green',
      body: [
        'Finger [[blue|lo]] marks the left end of the jars still in play, [[purple|hi]] the right end. [[orange|mid]] is the jar halfway between.',
        'Too small? lo jumps to mid + 1. Too big? hi jumps to mid − 1. Equal? Found it.',
      ],
      note: 'mid = lo + (hi − lo) / 2 rounds down: (0 + 5) / 2 gives 2.',
      scene: {
        kind: 'array',
        headline: 'Looking for 9',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'Start: lo at spot 0, hi at spot 5. All six jars are in play.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'lo', value: '0', tone: 'blue' },
              { label: 'hi', value: '5', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 2, lid 3. 3 < 9, too small. lo jumps to mid + 1 = 3.',
            pointers: [
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: '2 → lid 3', tone: 'orange' },
              { label: 'move', value: 'lo = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 3 + (5 − 3) / 2 = 4, lid 9. Equal! The answer is spot 4.',
            pointers: [
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'mid', value: '4 → lid 9', tone: 'orange' },
              { label: 'answer', value: '4', tone: 'green' },
              { label: 'peeks', value: '2' },
            ],
            say: { text: 'found the 9 in spot 4 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-miss',
      label: 'A missing number',
      title: 'What if the number is not there?',
      tone: 'orange',
      body: [
        'Now look for [[pink|2]]. No jar has it, so the window of jars in play keeps shrinking until it is **empty**.',
        'When lo walks past hi, there is nothing left to peek at. That is how the search knows to say −1.',
      ],
      note: 'The loop runs while lo ≤ hi. lo = 2 and hi = 1 means zero jars left.',
      scene: {
        kind: 'array',
        headline: 'Looking for 2',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'Start again: lo at 0, hi at 5.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'want', value: '2', tone: 'pink' }],
          },
          {
            hint: 'mid = 2, lid 3. 3 > 2, too big. hi jumps to mid − 1 = 1.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'purple' },
              { at: 2, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'faint', style: 'cross' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: '2 → lid 3', tone: 'orange' },
              { label: 'move', value: 'hi = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 0, lid −1. −1 < 2, too small. lo jumps to 1.',
            pointers: [
              { at: 0, label: 'mid', tone: 'orange' },
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: '0 → lid −1', tone: 'orange' },
              { label: 'move', value: 'lo = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 1, lid 0. 0 < 2, too small. lo jumps to 2.',
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 1, label: 'hi', tone: 'purple' },
              { at: 2, label: 'lo', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '1 → lid 0', tone: 'orange' },
              { label: 'move', value: 'lo = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'lo = 2 is past hi = 1. No jars are left in play, so the answer is −1.',
            pointers: [
              { at: 1, label: 'hi', tone: 'purple' },
              { at: 2, label: 'lo', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 5, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'lo > hi', value: '2 > 1', tone: 'red' },
              { label: 'answer', value: '−1', tone: 'red' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: '2 would sit between 0 and 3, but no jar has it', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Spot 4 for the 9, −1 for the 2',
      tone: 'pink',
      body: [
        'Looking for 9 took **2** peeks and gave spot **4**. Looking for 2 took **3** peeks and gave **−1**.',
        'Either way, most jars were never opened. Each peek cut the jars still in play roughly in half.',
      ],
      scene: {
        kind: 'array',
        headline: 'What each search peeked at',
        rows: [
          { label: 'find 9', values: jars },
          { label: 'find 2', values: jars },
        ],
        frames: [
          {
            hint: 'Find 9 peeked at 3, then 9. Find 2 peeked at 3, −1, 0.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'find 9', value: 'spot 4', tone: 'green' },
              { label: 'find 2', value: '−1', tone: 'red' },
            ],
            say: { text: 'never more than 3 peeks on 6 jars', tone: 'green' },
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
        'lo and hi are the two fingers. The loop keeps going while the window has a jar in it. The switch is the peek: equal, too small, or too big.',
      ],
      scene: {
        kind: 'code',
        code: 'func search(nums []int, target int) int {\n\tlo, hi := 0, len(nums)-1\n\tfor lo <= hi {\n\t\tmid := lo + (hi-lo)/2\n\t\tswitch {\n\t\tcase nums[mid] == target:\n\t\t\treturn mid\n\t\tcase nums[mid] < target:\n\t\t\tlo = mid + 1\n\t\tdefault:\n\t\t\thi = mid - 1\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'lo, hi := 0',
            note: 'fingers at both ends of the shelf',
            tone: 'blue',
            role: 'setup',
            why: 'At the start any of the six jars could hold the number.',
          },
          {
            match: 'for lo <= hi',
            note: 'while at least one jar is in play',
            tone: 'purple',
            role: 'loop',
            why: 'lo ≤ hi means the window still has a jar; lo 2 past hi 1 means none left.',
          },
          {
            match: 'mid := lo',
            note: 'the middle jar, rounded down',
            tone: 'orange',
            role: 'setup',
            why: 'lo + (hi − lo) / 2 cannot overflow on a huge shelf the way (lo + hi) / 2 can: 0 + (5 − 0) / 2 = 2.',
          },
          {
            match: 'switch {',
            note: 'peek: equal, too small, or too big',
            tone: 'orange',
            role: 'branch',
            why: 'One peek has exactly three outcomes, so the switch lists them.',
          },
          {
            match: 'nums[mid] == target',
            note: 'equal: found the spot',
            tone: 'green',
            role: 'compare',
            why: 'Looking for 9, the second peek lands on spot 4.',
          },
          {
            match: 'return mid',
            note: 'answer: spot 4',
            tone: 'green',
            role: 'result',
            why: 'Done after 2 peeks.',
          },
          {
            match: 'nums[mid] < target',
            note: 'lid smaller than the target?',
            tone: 'blue',
            role: 'compare',
            why: 'The shelf is in order, so everything left of mid is even smaller.',
          },
          {
            match: 'lo = mid + 1',
            note: 'too small: cross out the left half',
            tone: 'blue',
            role: 'move',
            why: 'mid 2 has lid 3 < 9, so lo jumps to 3.',
          },
          {
            match: 'hi = mid - 1',
            note: 'too big: cross out the right half',
            tone: 'purple',
            role: 'move',
            why: 'Looking for 2, lid 3 is too big, so hi jumps to 1.',
          },
          {
            match: 'return -1',
            note: 'lo passed hi: no jar has it',
            tone: 'red',
            role: 'result',
            why: 'The window emptied without a match, so 2 is not on the shelf.',
          },
        ],
        cost: {
          time: 'the window halves each peek → O(log n)',
          space: 'just lo, hi and mid → O(1)',
        },
      },
    },
  ],
};

export default spec;
