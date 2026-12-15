import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [-1, 0, 3, 5, 9, 12]. target 9 → 4, target 2 → -1 (the reference spec's jars).
 * Instrumented trace of the half-open lower bound:
 *   target 9: left 0 right 6 middle 3 (5 < 9) → left 4; left 4 right 6 middle 5 (12 ≥ 9) → right 5;
 *             left 4 right 5 middle 4 (9 ≥ 9) → right 4; stop at left 4; nums[4] = 9 → 4.
 *   target 2: left 0 right 6 middle 3 (5 ≥ 2) → right 3; left 0 right 3 middle 1 (0 < 2) → left 2;
 *             left 2 right 3 middle 2 (3 ≥ 2) → right 2; stop at left 2; nums[2] = 3 ≠ 2 → -1.
 */

const jars = [-1, 0, 3, 5, 9, 12];

const spec: ScribbleSpec = {
  itemId: 'binary-search',
  solution: {
    approachId: 'half-open-lower-bound',
    label: 'Half-open lower bound',
    file: 'variants/half-open-lower-bound.go',
  },
  title: 'Binary Search, half-open style',
  kicker: 'Squeeze two fingers to the first jar that is big enough, then check it',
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
        footer: 'This time: find where 9 would go, then check it is there.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Stop on a match, or squeeze to the border?',
      tone: 'pink',
      body: [
        'The main way keeps fingers on the first and last jar still in play, and stops the moment the middle jar says 9.',
        'This way never stops early. It hunts for the [[green|first jar that is not smaller than 9]], with the right finger parked **one past** the last jar in play. Only at the very end does it check that this jar really says 9.',
      ],
      note: 'Both take about log n peeks. This one always squeezes all the way, so it can need a peek more.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to halve the shelf',
        cards: [
          {
            title: 'Closed window',
            lines: ['lo and hi both in play', 'stop when mid is 9', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Half-open window',
            lines: ['right edge left out', 'find the first jar ≥ 9', 'then check it is 9'],
            value: 'O(log n)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Same speed; this way also finds where a 2 would go.',
      },
    },
    {
      id: 'half-open',
      label: 'One open edge',
      title: 'A window with one open edge',
      tone: 'purple',
      body: [
        'Finger [[blue|left]] is the first jar still unchecked. Finger [[purple|right]] sits **one past** the last unchecked jar, so at the start it is 6: a spot just off the end of the shelf.',
        'Every jar before left is known to be **too small**. Every jar from right on is known to be **big enough**. Squeeze until left = right: that spot is the first big-enough jar.',
      ],
      note: 'Big enough means not smaller than 9. The 9 itself counts as big enough.',
      scene: {
        kind: 'array',
        headline: 'Where does “smaller than 9” stop?',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'left = 0, right = 6: one past the last jar. All six jars are still unchecked.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'unchecked', value: 'spots 0 to 5', tone: 'blue' }],
          },
          {
            hint: 'Is each lid smaller than 9? −1, 0, 3 and 5 are. 9 and 12 are not.',
            marks: [
              { from: 0, to: 3, tone: 'red', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'smaller?', value: 'yes ×4, then no', tone: 'purple' }],
          },
          {
            hint: 'The border is between 5 and 9. Squeezed together, left and right both land on spot 4.',
            pointers: [
              { at: 4, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'red', style: 'fill' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            say: { text: 'find the first lid that is not smaller', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-nine',
      label: 'Find the 9',
      title: 'Squeeze left and right together',
      tone: 'green',
      body: [
        'Peek at [[orange|middle]]. Smaller than 9? It and everything before it are too small: left = middle + 1. Big enough? It might be the first big-enough jar, so keep it: right = middle.',
        'There is no “found it!” inside the loop. It just squeezes until the fingers meet.',
      ],
      note: 'right = middle, not middle − 1: the middle jar may be the very jar we want.',
      scene: {
        kind: 'array',
        headline: 'Looking for 9',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'Start: left = 0, right = 6. No jar is checked yet.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'left', value: '0', tone: 'blue' },
              { label: 'right', value: '6', tone: 'purple' },
            ],
          },
          {
            hint: 'middle = 0 + (6 − 0) / 2 = 3, lid 5. 5 < 9, too small: left = 4.',
            pointers: [
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 4, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'middle', value: '3 → lid 5', tone: 'orange' },
              { label: 'move', value: 'left = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'middle = 4 + (6 − 4) / 2 = 5, lid 12. Not smaller than 9, so big enough: right = 5.',
            pointers: [
              { at: 4, label: 'left', tone: 'blue' },
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 5, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'green', style: 'fill' },
              { from: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'middle', value: '5 → lid 12', tone: 'orange' },
              { label: 'move', value: 'right = 5', tone: 'purple' },
            ],
          },
          {
            hint: 'middle = 4 + (5 − 4) / 2 = 4, lid 9. Not smaller either: right = 4. left meets right.',
            pointers: [
              { at: 4, label: 'left', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 4, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'middle', value: '4 → lid 9', tone: 'orange' },
              { label: 'move', value: 'right = 4', tone: 'purple' },
            ],
            say: { text: 'no “found it!” here: just squeeze', tone: 'purple' },
          },
          {
            hint: 'The loop is over with left = 4. Is the lid there 9? Yes! The answer is spot 4.',
            pointers: [{ at: 4, label: 'left', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'nums[4]', value: '9 = 9 ✓', tone: 'green' },
              { label: 'answer', value: '4', tone: 'green' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: 'found the 9 in spot 4 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-two',
      label: 'A missing number',
      title: 'What if the number is not there?',
      tone: 'orange',
      body: [
        'Now look for [[pink|2]]. The fingers squeeze to the first jar that is not smaller than 2, exactly as before.',
        'This time the jar they land on says 3, not 2. So no jar has a 2, and the answer is **−1**. The landing spot still tells you where a 2 would slot in.',
      ],
      note: 'If the target were bigger than every lid, left would end at 6, off the shelf: that is why the code checks left < len(nums).',
      scene: {
        kind: 'array',
        headline: 'Looking for 2',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'Start again: left = 0, right = 6.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'want', value: '2', tone: 'pink' }],
          },
          {
            hint: 'middle = 3, lid 5. 5 is not smaller than 2, so it is big enough: right = 3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'middle', value: '3 → lid 5', tone: 'orange' },
              { label: 'move', value: 'right = 3', tone: 'purple' },
            ],
          },
          {
            hint: 'middle = 0 + (3 − 0) / 2 = 1, lid 0. 0 < 2, too small: left = 2.',
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
              { from: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'middle', value: '1 → lid 0', tone: 'orange' },
              { label: 'move', value: 'left = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'middle = 2, lid 3. Not smaller than 2: right = 2. left meets right.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 2, label: 'right', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'middle', value: '2 → lid 3', tone: 'orange' },
              { label: 'move', value: 'right = 2', tone: 'purple' },
            ],
          },
          {
            hint: 'left = 2, but the lid there is 3, not 2. No jar has a 2: the answer is −1.',
            pointers: [{ at: 2, label: 'left', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'nums[2]', value: '3 ≠ 2', tone: 'red' },
              { label: 'answer', value: '−1', tone: 'red' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: 'spot 2 is where a 2 would slot in', tone: 'orange' },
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
        'Looking for 9 took **3** peeks and landed on spot **4**, which holds the 9. Looking for 2 took **3** peeks and landed on spot 2, which holds a 3, so the answer is **−1**.',
        'The main way found the 9 in 2 peeks, because it stops on a match. This way always squeezes to the border, but its landing spot is useful by itself: where the target is, or would go.',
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
            hint: 'Find 9 peeked at 5, 12, 9 and landed on 4. Find 2 peeked at 5, 0, 3 and landed on 2.',
            pointers: [
              { row: 0, at: 4, label: 'lands', tone: 'green' },
              { row: 1, at: 2, label: 'lands', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 3, tone: 'orange', style: 'ring' },
              { row: 0, from: 5, tone: 'orange', style: 'ring' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'find 9', value: 'spot 4', tone: 'green' },
              { label: 'find 2', value: '−1', tone: 'red' },
            ],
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
        'right starts at len(nums), one past the end. The loop only asks “smaller than the target?” and moves one finger. After the loop, one check picks between the landing spot and −1.',
      ],
      scene: {
        kind: 'code',
        code: 'func search(nums []int, target int) int {\n\tleft, right := 0, len(nums)\n\tfor left < right {\n\t\tmiddle := left + (right-left)/2\n\t\tif nums[middle] < target {\n\t\t\tleft = middle + 1\n\t\t} else {\n\t\t\tright = middle\n\t\t}\n\t}\n\tif left < len(nums) && nums[left] == target {\n\t\treturn left\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'left, right := 0, len(nums)',
            note: 'right starts one past the last jar',
            tone: 'blue',
            role: 'setup',
            why: 'Half-open [left, right): right = 6 lets the answer land past the last jar for a too-big target, and left == right means the window is empty.',
          },
          {
            match: 'for left < right',
            note: 'until the two fingers meet',
            tone: 'purple',
            role: 'loop',
            why: 'This method never stops early on a match; it always narrows to one border spot.',
          },
          {
            match: 'middle := left',
            note: 'the middle jar, rounded down',
            tone: 'blue',
            role: 'setup',
            why: 'left + (right-left)/2 never overflows, and always lands inside the window.',
          },
          {
            match: 'nums[middle] < target',
            note: 'too small? so is all before it',
            tone: 'orange',
            role: 'compare',
            why: 'One question per step instead of three (equal, less, more) — the equal case is checked once at the end.',
          },
          {
            match: 'left = middle + 1',
            note: 'too small: left jumps past middle',
            tone: 'orange',
            role: 'move',
            why: 'The middle and everything before it are too small, so none can be the answer.',
          },
          {
            match: 'right = middle',
            note: 'big enough: keep it as the new right',
            tone: 'green',
            role: 'move',
            why: 'The middle might be the first jar ≥ target, so it stays as the border.',
          },
          {
            match: 'nums[left] == target',
            note: 'on the shelf, and really the target?',
            tone: 'green',
            role: 'compare',
            why: 'left can be one past the end, so it is checked first; then one look says if 9 is really there.',
          },
          {
            match: 'return left',
            note: 'yes: the landing spot is the answer',
            tone: 'green',
            role: 'result',
            why: 'Target 9 lands at spot 4, which holds 9.',
          },
          {
            match: 'return -1',
            note: 'no jar has the target',
            tone: 'red',
            role: 'result',
            why: 'Target 2 lands at spot 2, which holds 3, so it is not on the shelf.',
          },
        ],
        cost: {
          time: 'the unchecked window halves each peek → O(log n)',
          space: 'just left, right and middle → O(1)',
        },
      },
    },
  ],
};

export default spec;
