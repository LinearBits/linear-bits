import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: heights [130, 160, 120, 140, 150] → [120, 130, 140, 150, 160].
 * Round 1 (left 0, right 4):
 *   forward  (0,1) keep, (1,2) swap, (2,3) swap, (3,4) swap → [130 120 140 150 160]; right = 3
 *   backward (2,3) keep, (1,2) keep, (0,1) swap           → [120 130 140 150 160]; left = 1
 * Round 2 (left 1, right 3):
 *   forward  (1,2) keep, (2,3) keep; right = 2
 *   backward (1,2) keep; left = 2; no swaps this round → return
 * 2 rounds, 10 checks, 4 swaps (plain bubble sort: 9 checks, 4 swaps on this line).
 */

const line = [130, 160, 120, 140, 150];
const afterForward = [130, 120, 140, 150, 160];
const sorted = [120, 130, 140, 150, 160];

const spec: ScribbleSpec = {
  itemId: 'bubble-sort',
  solution: {
    approachId: 'cocktail-shaker-passes',
    label: 'Cocktail shaker passes',
    file: 'variants/cocktail-shaker-passes.go',
  },
  title: 'Bubble sort, there and back',
  kicker: 'Walk the line to the right, then walk it back, like shaking a drink',
  steps: [
    {
      id: 'story',
      label: 'The photo line',
      title: 'Shortest to tallest',
      tone: 'teal',
      body: [
        'Five friends line up for a photo. Their heights are [[teal|130, 160, 120, 140, 150]] cm, and the photographer wants them **shortest to tallest**.',
        'One rule: you may only swap with the friend [[orange|right next to you]].',
      ],
      note: 'Sorted means every friend is no taller than the next one.',
      scene: {
        kind: 'story',
        headline: 'Sort the line using only neighbour swaps',
        props: [
          { icon: 'person', label: 'Five friends', sub: 'mixed heights', tone: 'teal' },
          { icon: 'stairs', label: 'Neighbour swaps', sub: 'one pair at a time', tone: 'orange' },
          { icon: 'phone', label: 'Photo', sub: 'short → tall', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: walk the line to the right, then back again.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One direction, or there and back?',
      tone: 'pink',
      body: [
        'The main way always walks [[blue|left → right]], swapping neighbours in the wrong order, until a walk makes no swaps.',
        'This way walks right and then [[green|walks back left]]. Going right carries the tallest to the end; coming back carries the shortest to the front. Both ends of the line settle.',
        'Honest trade: still about n × n ÷ 2 checks in the worst case, and still no extra space.',
      ],
      note: 'Same rule, same answer — the walks just turn around.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to walk the line',
        cards: [
          {
            title: 'Bubble walks',
            lines: ['walk left → right only', 'tallest settles at the end', 'the main way'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Shaker walks',
            lines: [
              'walk right, then walk back',
              'tallest right, shortest left',
              'both ends shrink in',
            ],
            value: 'O(n²)',
            tone: 'green',
            icon: 'bottle',
            wins: true,
          },
        ],
        footer: 'Here we follow the shaker walks.',
      },
    },
    {
      id: 'idea',
      label: 'There and back',
      title: 'Tallest goes right, shortest goes left',
      tone: 'purple',
      body: [
        'Walking right, the [[purple|tallest friend]] wins every swap and rides all the way to the end — just like bubble sort.',
        'Walking back, the [[teal|shortest friend]] does the same thing in the other direction: every swap carries it one step closer to the front.',
      ],
      note: 'After a round there and back, one more friend is settled at **each** end.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Right carries 160, back carries 120',
        rows: [{ values: line }],
        frames: [
          {
            hint: 'Walking right, 160 wins every swap from slot 1 and rides to slot 4.',
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            hops: [{ from: 1, to: 4, tone: 'purple', label: '160 → end' }],
          },
          {
            hint: 'After that walk, 120 sits in slot 1. Walking back, it swaps into slot 0, the front.',
            values: [afterForward],
            fresh: true,
            marks: [
              { from: 1, tone: 'teal', style: 'fill' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 1, to: 0, tone: 'teal', label: '120 → front' }],
          },
        ],
      },
    },
    {
      id: 'round-1-right',
      label: 'Round 1: right',
      title: 'Round 1: walk to the right',
      tone: 'blue',
      body: [
        'Fingers [[blue|i]] and [[orange|i+1]] point at two neighbours between the walls [[teal|left]] and [[teal|right]]. Taller one first? **Swap.**',
        'At the end of the walk the tallest is home, so the right wall moves in by one.',
      ],
      note: 'The bracket shows the part of the line still being sorted. The code calls finger i “index”.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Walk right: is the left one taller?',
        rows: [{ values: line }],
        frames: [
          {
            hint: '130 vs 160: the left one is shorter — already in order, keep.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 1, label: 'i+1', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '4', tone: 'teal' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
          },
          {
            hint: '160 vs 120: taller one first — swap!',
            values: [[130, 120, 160, 140, 150]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 2, label: 'i+1', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            hops: [{ from: 1, to: 2, tone: 'purple', label: 'swap', both: true }],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '4', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: '160 vs 140: swap again.',
            values: [[130, 120, 140, 160, 150]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 3, label: 'i+1', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            hops: [{ from: 2, to: 3, tone: 'purple', label: 'swap', both: true }],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '4', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: '160 vs 150: swap — 160 reaches the end of the line.',
            values: [afterForward],
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 4, label: 'i+1', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'teal', style: 'bracket' }],
            hops: [{ from: 3, to: 4, tone: 'purple', label: 'swap', both: true }],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '4', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: 'The walk right is over: 160 is home. The right wall moves in: right = 3.',
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '3', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
            say: { text: '3 swaps · now turn around and walk back', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'round-1-back',
      label: 'Round 1: back',
      title: 'Round 1: walk back to the left',
      tone: 'teal',
      body: [
        'Now the fingers start at the right wall and walk **left**. Same question each time: is the left one of the pair taller? Then swap.',
        'This time it is the [[teal|shortest]] friend who rides the swaps — to the front. Then the left wall moves in.',
      ],
      note: 'The flag swapped is only checked after the walk back, at the end of the round.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Walk back: is the left one taller?',
        rows: [{ values: afterForward }],
        frames: [
          {
            hint: 'Start at the right wall, slot 3. 140 vs 150: in order, keep.',
            pointers: [
              { at: 2, label: 'i-1', tone: 'orange' },
              { at: 3, label: 'i', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '3', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: '120 vs 140: in order, keep.',
            pointers: [
              { at: 1, label: 'i-1', tone: 'orange' },
              { at: 2, label: 'i', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 1, to: 2, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '3', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: '130 vs 120: taller one first — swap! 120 reaches the front.',
            values: [sorted],
            pointers: [
              { at: 0, label: 'i-1', tone: 'orange' },
              { at: 1, label: 'i', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 0, to: 1, tone: 'purple', label: 'swap', both: true }],
            board: [
              { label: 'left', value: '0', tone: 'teal' },
              { label: 'right', value: '3', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
          },
          {
            hint: 'Back at the left wall: 120 is home, so left = 1. This round swapped, so go again.',
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '1', tone: 'teal' },
              { label: 'right', value: '3', tone: 'teal' },
              { label: 'swapped', value: 'yes', tone: 'yellow' },
            ],
            say: { text: 'both ends settled after one round', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Round 2: no swaps, so stop',
      tone: 'green',
      body: [
        'Round 2 only walks between the walls, slots 1 to 3. Right: two checks. Back: one check. [[green|Not a single swap]].',
        'A round with no swaps proves the middle is already in order, so the code **returns**.',
      ],
      note: 'The line was already sorted after round 1 — round 2 is the proof.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Round 2, between the walls',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: 'A new round: swapped starts as no. Walk right: 130 vs 140 — keep.',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 2, label: 'i+1', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'bracket' },
              { from: 1, to: 2, tone: 'blue', style: 'ring' },
              { from: 0, tone: 'green', style: 'done' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '1', tone: 'teal' },
              { label: 'right', value: '3', tone: 'teal' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
          },
          {
            hint: '140 vs 150: keep. The walk right is over, so right = 2.',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 3, label: 'i+1', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'blue', style: 'ring' },
              { from: 0, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '1', tone: 'teal' },
              { label: 'right', value: '2', tone: 'teal' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
          },
          {
            hint: 'Walk back from slot 2: 130 vs 140 — keep. Then left = 2.',
            pointers: [
              { at: 1, label: 'i-1', tone: 'orange' },
              { at: 2, label: 'i', tone: 'blue' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'ring' },
              { from: 0, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'left', value: '2', tone: 'teal' },
              { label: 'right', value: '2', tone: 'teal' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
          },
          {
            hint: 'The whole round made no swaps, so every friend is in order. Return!',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'left', value: '2', tone: 'teal' },
              { label: 'right', value: '2', tone: 'teal' },
              { label: 'swapped', value: 'no', tone: 'yellow' },
            ],
            say: { text: 'no swaps → return', tone: 'green' },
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
        'The line is now [[pink|120 130 140 150 160]] — ready for the photo.',
        'It took 2 rounds (four walks), 10 checks and 4 swaps. Plain bubble sort needed 9 checks on this line, so here the turning around cost one extra check.',
      ],
      note: 'Sorted in place: the line itself was rearranged, nothing is returned.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Shortest to tallest',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '120, 130, 140, 150, 160 — every friend is no taller than the next.',
            marks: [{ from: 0, to: 4, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'rounds', value: '2', tone: 'blue' },
              { label: 'checks', value: '4 + 3 + 2 + 1 = 10', tone: 'orange' },
              { label: 'swaps', value: '4', tone: 'purple' },
            ],
            say: { text: 'sorted ✓', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'When it helps',
      title: 'When does walking back pay off?',
      tone: 'purple',
      body: [
        'Counting checks on three lines: an already sorted line, our line, and nine friends in order except the [[teal|shortest standing last]].',
        'Bubble sort moves that last friend only one step per walk. The shaker carries it to the front in **one walk back** — that is where it wins.',
      ],
      note: 'Worst case, a line in reverse order: both need n × (n − 1) ÷ 2 checks, 10 for five friends.',
      scene: {
        kind: 'cards',
        headline: 'Checks: bubble vs shaker',
        cards: [
          {
            title: 'Sorted line',
            lines: ['5 friends', 'bubble: 4 checks', 'shaker: 7 checks'],
            value: 'bubble',
            tone: 'blue',
          },
          {
            title: 'Our line',
            lines: ['5 friends', 'bubble: 9 checks', 'shaker: 10 checks'],
            value: 'bubble',
            tone: 'orange',
          },
          {
            title: 'Shortest last',
            lines: ['9 friends', 'bubble: 36 checks', 'shaker: 26 checks'],
            value: 'shaker',
            tone: 'green',
          },
        ],
        footer: 'Different lines, different winners — same O(n²) worst case.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One round of the outer loop is a walk right and a walk back. left and right are the walls; each walk moves one wall in.',
      ],
      note: 'The swapped check sits after both walks, so even a round with no swaps finishes its walk back.',
      scene: {
        kind: 'code',
        code: 'func bubbleSort(nums []int) {\n\tleft, right := 0, len(nums)-1\n\tfor left < right {\n\t\tswapped := false\n\t\tfor index := left; index < right; index++ {\n\t\t\tif nums[index] > nums[index+1] {\n\t\t\t\tnums[index], nums[index+1] = nums[index+1], nums[index]\n\t\t\t\tswapped = true\n\t\t\t}\n\t\t}\n\t\tright--\n\t\tfor index := right; index > left; index-- {\n\t\t\tif nums[index-1] > nums[index] {\n\t\t\t\tnums[index-1], nums[index] = nums[index], nums[index-1]\n\t\t\t\tswapped = true\n\t\t\t}\n\t\t}\n\t\tleft++\n\t\tif !swapped {\n\t\t\treturn\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'left, right := 0',
            note: 'the two walls start at the ends',
            tone: 'teal',
            role: 'setup',
            why: 'Two walls mark the unsorted middle: the tallest settles past the right wall, the shortest past the left one.',
          },
          {
            match: 'for left < right',
            note: 'one round: there and back',
            tone: 'blue',
            role: 'loop',
            why: 'Each round shrinks the middle from both sides, so once the walls meet nothing is left to sort.',
          },
          {
            match: 'swapped := false',
            note: 'no swaps yet this round',
            tone: 'yellow',
            role: 'setup',
            why: 'A fresh flag per round lets us notice a round of **zero swaps** — proof the middle is already in order.',
          },
          {
            match: 'index := left; index < right',
            note: 'walk right, wall to wall',
            tone: 'blue',
            role: 'loop',
            why: 'The walk right only covers the unsorted middle, carrying its [[purple|tallest]] friend to the right wall.',
          },
          {
            match: 'if nums[index] > nums[index+1]',
            note: 'left one taller?',
            tone: 'orange',
            role: 'compare',
            why: 'Only a taller friend on the left is out of order; equal heights stay put, so ties keep their order.',
          },
          {
            match: 'nums[index], nums[index+1] = ',
            note: 'swap: tallest rides right',
            tone: 'purple',
            role: 'move',
            why: 'Swapping neighbours is the only move allowed, and it keeps the tallest so far riding toward the right wall.',
          },
          {
            match: 'swapped = true',
            note: 'a swap happened this round',
            tone: 'yellow',
            role: 'update',
            why: 'Any swap means the line was not sorted yet, so another round may still be needed.',
          },
          {
            match: 'right--',
            note: 'tallest is home: right wall in',
            tone: 'teal',
            role: 'move',
            why: 'The walk right parked the tallest at the end, so it never needs checking again.',
          },
          {
            match: 'index := right; index > left',
            note: 'walk back to the left',
            tone: 'teal',
            role: 'loop',
            why: 'Turning around is what this method adds: the walk back carries the [[teal|shortest]] to the front in one go.',
          },
          {
            match: 'if nums[index-1] > nums[index]',
            note: 'left one taller?',
            tone: 'orange',
            role: 'compare',
            why: 'Same question as on the way right, so the order rule never changes — only the direction of the walk.',
          },
          {
            match: 'nums[index-1], nums[index] = ',
            note: 'swap: shortest rides left',
            tone: 'purple',
            role: 'move',
            why: 'Each swap on the way back moves the shortest friend one step closer to the front.',
          },
          {
            match: 'swapped = true',
            note: 'a swap on the way back too',
            tone: 'yellow',
            role: 'update',
            why: 'Swaps on the way back count too: the round only proves "sorted" if both walks found nothing.',
          },
          {
            match: 'left++',
            note: 'shortest is home: left wall in',
            tone: 'teal',
            role: 'move',
            why: 'The walk back parked the shortest at the front, so the left wall can step in past it.',
          },
          {
            match: 'if !swapped',
            note: 'a round with no swaps: sorted',
            tone: 'green',
            role: 'branch',
            why: 'In round 2 not a single pair was swapped, which proves the middle is in order — no need to keep walking.',
          },
          {
            match: 'return',
            note: 'stop early: the line is ready',
            tone: 'green',
            role: 'guard',
            why: 'Stopping early is what makes an already sorted line cost only one round instead of about n ÷ 2.',
          },
        ],
        cost: {
          time: 'up to n × n ÷ 2 checks → O(n²); sorted line → O(n)',
          space: 'every swap happens inside the line → O(1)',
        },
      },
    },
  ],
};

export default spec;
