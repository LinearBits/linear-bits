import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: height = [3, 1, 2, 5, 0, 1, 4, 2] → 10 (same towers as the main explainer).
 * Instrumented Go trace:
 *   leftMax  = [3, 3, 3, 5, 5, 5, 5, 5]   (walk right, keep the tallest so far)
 *   rightMax = [5, 5, 5, 5, 4, 4, 4, 2]   (walk left, keep the tallest so far)
 *   water per tower = min(leftMax, rightMax) − height = 0, 2, 1, 0, 4, 3, 0, 0
 *   running total: 0, 2, 3, 3, 7, 10, 10, 10 → 10
 */

const towers = [3, 1, 2, 5, 0, 1, 4, 2];
const leftMax = [3, 3, 3, 5, 5, 5, 5, 5];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-trap-rain-water',
  solution: {
    approachId: 'prefix-suffix-maxima',
    label: 'Prefix/suffix maxima',
    file: 'variants/prefix-suffix.go',
  },
  title: 'Trap Rain Water with two lists',
  kicker: 'Write down the tallest tower on each side, then read off the water',
  steps: [
    {
      id: 'story',
      label: 'The blocky world',
      title: 'How much rain stays?',
      tone: 'teal',
      body: [
        'In a blocky video-game world, eight towers of blocks stand side by side: 3, 1, 2, 5, 0, 1, 4, 2 blocks tall.',
        'A [[blue|rainstorm]] passes. Water fills every dip between taller towers and runs off the two ends. How many **blocks of water** stay trapped?',
      ],
      note: 'Every tower is one block wide, so water is counted in whole blocks.',
      scene: {
        kind: 'story',
        headline: 'Count the trapped water blocks',
        props: [
          { icon: 'building', label: 'Block towers', sub: '3 1 2 5 0 1 4 2', tone: 'orange' },
          { icon: 'water', label: 'Rainstorm', sub: 'fills every dip', tone: 'blue' },
          { icon: 'magnifier', label: 'Count water', sub: 'how many blocks?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: write down the tallest wall on each side first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Close in, or write it all down?',
      tone: 'pink',
      body: [
        'The main way closes two walls in from the ends and settles one tower per step, remembering only four numbers.',
        'This way is more patient. First [[blue|walk right]], writing down the tallest tower so far. Then [[orange|walk left]] and do the same. After that, every tower’s water is a quick look-up.',
      ],
      note: 'Three simple walks instead of one clever one.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the walls',
        cards: [
          {
            title: 'Two walls',
            lines: ['a wall at each end', 'move the lower side in', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Two lists',
            lines: [
              'tallest so far, from left',
              'tallest so far, from right',
              'then add up each tower',
            ],
            value: 'O(n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Both take O(n) time; the lists cost 2 × n extra boxes.',
      },
    },
    {
      id: 'one-tower',
      label: 'Two walls per tower',
      title: 'Each tower needs two numbers',
      tone: 'orange',
      body: [
        'Water over a tower rises to the **lower** of two walls: the tallest tower on its [[blue|left]] and the tallest on its [[orange|right]]. Water = lower wall − height.',
        'So write both walls down for every tower first, in two lists: [[blue|leftMax]] and [[orange|rightMax]].',
      ],
      note: 'Each list counts the tower itself, so a tall tower gets 0 water, never less.',
      scene: {
        kind: 'array',
        headline: 'The lower of the two walls decides',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Tower 4 (height 0): tallest on the left is 5, on the right 4. Water: 4 − 0 = 4.',
            pointers: [{ at: 4, label: 'here', tone: 'teal' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'water', value: '4 − 0 = 4', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 1 (height 1): tallest on the left is 3, on the right 5. Water: 3 − 1 = 2.',
            pointers: [{ at: 1, label: 'here', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 3 },
            ],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'water', value: '3 − 1 = 2', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 3 (height 5) counts itself on both sides: 5 and 5. Water: 5 − 5 = 0.',
            pointers: [{ at: 3, label: 'here', tone: 'teal' }],
            marks: [{ from: 3, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'water', value: '5 − 5 = 0', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'left-list',
      label: 'Walk right',
      title: 'Walk right: the tallest so far',
      tone: 'blue',
      body: [
        'Walk from the left end. Each box of [[blue|leftMax]] copies the box before it, unless this tower is taller, in which case the tower takes over.',
      ],
      note: 'The tallest so far can only stay or grow, never shrink.',
      scene: {
        kind: 'array',
        headline: 'Fill leftMax from the left',
        rows: [
          { label: 'height', values: towers },
          { label: 'leftMax', values: [_, _, _, _, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'leftMax is empty. Walk right, remembering the tallest tower so far.',
          },
          {
            hint: 'leftMax[0] = 3: the first tower is the tallest so far.',
            values: [towers, [3, _, _, _, _, _, _, _]],
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            board: [{ label: 'tallest', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Tower 1 is 1, not taller than 3: copy, leftMax[1] = 3.',
            values: [towers, [3, 3, _, _, _, _, _, _]],
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            hops: [{ row: 1, from: 0, to: 1, tone: 'blue', label: 'copy' }],
            board: [{ label: 'tallest', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Tower 2 is 2, still not taller than 3: leftMax[2] = 3.',
            values: [towers, [3, 3, 3, _, _, _, _, _]],
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'blue', label: 'copy' }],
            board: [{ label: 'tallest', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Tower 3 is 5, taller than 3: it takes over. leftMax[3] = 5.',
            values: [towers, [3, 3, 3, 5, _, _, _, _]],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 3, tone: 'blue', style: 'ring' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'blue', label: 'taller!' }],
            board: [{ label: 'tallest', value: '5', tone: 'blue' }],
          },
          {
            hint: 'Towers 4 to 7 (0, 1, 4, 2) never beat 5, so leftMax stays 5 to the end.',
            values: [towers, leftMax],
            pointers: [{ at: 7, label: 'i', tone: 'blue' }],
            marks: [{ row: 1, from: 4, to: 7, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'tallest', value: '5', tone: 'blue' }],
            say: { text: 'leftMax: 3 3 3 5 5 5 5 5', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'right-list',
      label: 'Walk left',
      title: 'Walk left: the tallest from the right',
      tone: 'orange',
      body: [
        'Now the same walk from the **right** end, filling [[orange|rightMax]]. Each box copies the box to its right, unless this tower is taller.',
      ],
      note: 'This walk runs backwards, from index 7 down to 0.',
      scene: {
        kind: 'array',
        headline: 'Fill rightMax from the right',
        rows: [
          { label: 'height', values: towers },
          { label: 'rightMax', values: [_, _, _, _, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'rightMax is empty. Start at the right end and walk left.',
          },
          {
            hint: 'rightMax[7] = 2: the last tower is the tallest so far from the right.',
            values: [towers, [_, _, _, _, _, _, _, 2]],
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            links: [{ from: [0, 7], to: [1, 7], tone: 'orange' }],
            board: [{ label: 'tallest', value: '2', tone: 'orange' }],
          },
          {
            hint: 'Tower 6 is 4, taller than 2: it takes over. rightMax[6] = 4.',
            values: [towers, [_, _, _, _, _, _, 4, 2]],
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [{ row: 0, from: 6, tone: 'orange', style: 'ring' }],
            links: [{ from: [0, 6], to: [1, 6], tone: 'orange', label: 'taller!' }],
            board: [{ label: 'tallest', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Tower 5 is 1, not taller than 4: copy, rightMax[5] = 4.',
            values: [towers, [_, _, _, _, _, 4, 4, 2]],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            hops: [{ row: 1, from: 6, to: 5, tone: 'orange', label: 'copy' }],
            board: [{ label: 'tallest', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Tower 4 is 0, not taller than 4: rightMax[4] = 4.',
            values: [towers, [_, _, _, _, 4, 4, 4, 2]],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            hops: [{ row: 1, from: 5, to: 4, tone: 'orange', label: 'copy' }],
            board: [{ label: 'tallest', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Tower 3 is 5, taller than 4: it takes over. rightMax[3] = 5.',
            values: [towers, [_, _, _, 5, 4, 4, 4, 2]],
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [{ row: 0, from: 3, tone: 'orange', style: 'ring' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange', label: 'taller!' }],
            board: [{ label: 'tallest', value: '5', tone: 'orange' }],
          },
          {
            hint: 'Towers 2, 1, 0 (2, 1, 3) never beat 5, so rightMax stays 5 to the left end.',
            values: [towers, [5, 5, 5, 5, 4, 4, 4, 2]],
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'tallest', value: '5', tone: 'orange' }],
            say: { text: 'rightMax: 5 5 5 5 4 4 4 2', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'add-up',
      label: 'Add it up',
      title: 'Third walk: read off the water',
      tone: 'green',
      body: [
        'Walk the towers one last time. For each one, take the [[teal|lower]] of its leftMax and rightMax, subtract its height, and add that to the total.',
      ],
      note: 'No searching any more: both walls are already written down.',
      scene: {
        kind: 'array',
        headline: 'water += min(leftMax, rightMax) − height',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Tower 0: min(3, 5) − 3 = 0. Nothing on top.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'add', value: '3 − 3 = 0', tone: 'teal' },
              { label: 'water', value: '0', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 1: min(3, 5) − 1 = 2 blocks. Total 2.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ from: 1, tone: 'blue', style: 'water', level: 3 }],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'add', value: '3 − 1 = 2', tone: 'teal' },
              { label: 'water', value: '2', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 2: min(3, 5) − 2 = 1 block. Total 3.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [{ from: 1, to: 2, tone: 'blue', style: 'water', level: 3 }],
            board: [
              { label: 'leftMax', value: '3', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'add', value: '3 − 2 = 1', tone: 'teal' },
              { label: 'water', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 3: min(5, 5) − 5 = 0. The total stays 3.',
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [{ from: 1, to: 2, tone: 'blue', style: 'water', level: 3 }],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '5', tone: 'orange' },
              { label: 'add', value: '5 − 5 = 0', tone: 'teal' },
              { label: 'water', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 4: min(5, 4) − 0 = 4 blocks. Total 7.',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'add', value: '4 − 0 = 4', tone: 'teal' },
              { label: 'water', value: '7', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 5: min(5, 4) − 1 = 3 blocks. Total 10.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'add', value: '4 − 1 = 3', tone: 'teal' },
              { label: 'water', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 6: min(5, 4) − 4 = 0. The total stays 10.',
            pointers: [{ at: 6, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '4', tone: 'orange' },
              { label: 'add', value: '4 − 4 = 0', tone: 'teal' },
              { label: 'water', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: 'Tower 7: min(5, 2) − 2 = 0. The walk is over: return 10.',
            pointers: [{ at: 7, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [
              { label: 'leftMax', value: '5', tone: 'blue' },
              { label: 'rightMax', value: '2', tone: 'orange' },
              { label: 'add', value: '2 − 2 = 0', tone: 'teal' },
              { label: 'water', value: '10', tone: 'teal' },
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
        'Two pools: 2 + 1 blocks left of the 5, and 4 + 3 blocks right of it. In total, [[pink|10 blocks]] of water stay.',
        'Three walks over 8 towers, plus two lists of 8 boxes each to remember the walls.',
      ],
      note: 'Answer: 10.',
      scene: {
        kind: 'array',
        headline: 'Two pools, 10 blocks of water',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Water: 2 on tower 1, 1 on tower 2, 4 on tower 4, 3 on tower 5.',
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [{ label: 'answer', value: '10', tone: 'pink' }],
            say: { text: '0 + 2 + 1 + 0 + 4 + 3 + 0 + 0 = 10 ✓', tone: 'green' },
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
        'Three loops, one per walk: leftMax fills going right, rightMax fills going left, and the last loop adds the water over every tower.',
      ],
      note: 'boundary is the lower wall; boundary − value is never negative, since both lists count the tower itself.',
      scene: {
        kind: 'code',
        code: 'func trapRainWater(height []int) int {\n\tn := len(height)\n\tif n == 0 {\n\t\treturn 0\n\t}\n\tleftMax := make([]int, n)\n\trightMax := make([]int, n)\n\tleftMax[0] = height[0]\n\tfor index := 1; index < n; index++ {\n\t\tleftMax[index] = leftMax[index-1]\n\t\tif height[index] > leftMax[index] {\n\t\t\tleftMax[index] = height[index]\n\t\t}\n\t}\n\trightMax[n-1] = height[n-1]\n\tfor index := n - 2; index >= 0; index-- {\n\t\trightMax[index] = rightMax[index+1]\n\t\tif height[index] > rightMax[index] {\n\t\t\trightMax[index] = height[index]\n\t\t}\n\t}\n\twater := 0\n\tfor index, value := range height {\n\t\tboundary := leftMax[index]\n\t\tif rightMax[index] < boundary {\n\t\t\tboundary = rightMax[index]\n\t\t}\n\t\twater += boundary - value\n\t}\n\treturn water\n}',
        notes: [
          {
            match: 'n := len(height)',
            note: 'n towers',
            tone: 'teal',
            role: 'setup',
            why: 'All three walks and both lists use the same length, so it is read once.',
          },
          {
            match: 'if n == 0',
            note: 'no towers, no water',
            tone: 'red',
            role: 'guard',
            why: 'The lists start from height[0], which would crash on an empty row.',
          },
          {
            match: 'return 0',
            note: 'nothing to trap',
            tone: 'red',
            role: 'result',
            why: 'With no towers there is no dip for water to stay in.',
          },
          {
            match: 'leftMax := make([]int, n)',
            note: 'list: tallest so far from the left',
            tone: 'blue',
            role: 'setup',
            why: 'Writing the left wall down for every tower costs n boxes, where the two walls keep just four numbers.',
          },
          {
            match: 'rightMax := make([]int, n)',
            note: 'list: tallest so far from the right',
            tone: 'orange',
            role: 'setup',
            why: 'A second list of n boxes holds every tower’s right wall.',
          },
          {
            match: 'leftMax[0] = height[0]',
            note: 'the first tower starts the list',
            tone: 'blue',
            role: 'store',
            why: 'Nothing stands left of the first tower, so its own height is the tallest so far.',
          },
          {
            match: 'index := 1; index < n',
            note: 'walk right',
            tone: 'blue',
            role: 'loop',
            why: 'Each box builds on the one before it, so one walk right fills the whole list.',
          },
          {
            match: 'leftMax[index] = leftMax[index-1]',
            note: 'copy the tallest so far',
            tone: 'blue',
            role: 'store',
            why: 'The tallest tower to the left is still there — unless this tower beats it.',
          },
          {
            match: 'if height[index] > leftMax[index]',
            note: 'this tower taller?',
            tone: 'blue',
            role: 'compare',
            why: 'A taller tower becomes the new left wall for everything after it, like the 5.',
          },
          {
            match: 'leftMax[index] = height[index]',
            note: 'a taller tower takes over',
            tone: 'blue',
            role: 'store',
            why: 'leftMax becomes 3 3 3 5 5 5 5 5 once the 5 takes over.',
          },
          {
            match: 'rightMax[n-1] = height[n-1]',
            note: 'start again from the last tower',
            tone: 'orange',
            role: 'store',
            why: 'Nothing stands right of the last tower, so it starts its own list.',
          },
          {
            match: 'index := n - 2; index >= 0',
            note: 'walk left',
            tone: 'orange',
            role: 'loop',
            why: 'The right wall depends on towers to the right, so this walk goes backwards.',
          },
          {
            match: 'rightMax[index] = rightMax[index+1]',
            note: 'copy the tallest from the right',
            tone: 'orange',
            role: 'store',
            why: 'The tallest tower on the right is still there — unless this one beats it.',
          },
          {
            match: 'if height[index] > rightMax[index]',
            note: 'this tower taller?',
            tone: 'orange',
            role: 'compare',
            why: 'A taller tower becomes the right wall for everything to its left.',
          },
          {
            match: 'rightMax[index] = height[index]',
            note: 'a taller tower takes over',
            tone: 'orange',
            role: 'store',
            why: 'rightMax becomes 5 5 5 5 4 4 4 2 by the end of the walk left.',
          },
          {
            match: 'water := 0',
            note: 'the water total',
            tone: 'teal',
            role: 'setup',
            why: 'Both walls are known for every tower now, so the third walk only adds.',
          },
          {
            match: 'for index, value := range height',
            note: 'third walk: every tower',
            tone: 'green',
            role: 'loop',
            why: 'Each tower’s water depends only on its two list boxes, so one more walk reads it all off.',
          },
          {
            match: 'boundary := leftMax[index]',
            note: 'the lower of the two walls…',
            tone: 'teal',
            role: 'lookup',
            why: 'Start with the left wall, then swap in the right wall if it is lower.',
          },
          {
            match: 'if rightMax[index] < boundary',
            note: 'right wall lower?',
            tone: 'teal',
            role: 'compare',
            why: 'Water spills over the lower wall, so the lower one sets the water level.',
          },
          {
            match: 'boundary = rightMax[index]',
            note: 'use the right wall',
            tone: 'teal',
            role: 'update',
            why: 'Over the 0 the walls are 5 and 4, so the water level is 4.',
          },
          {
            match: 'water += boundary - value',
            note: 'lower wall − height on top',
            tone: 'teal',
            role: 'update',
            why: 'Over the 0 that is 4 − 0 = 4 blocks; towers that are walls add 0.',
          },
          {
            match: 'return water',
            note: 'all the trapped water',
            tone: 'pink',
            role: 'result',
            why: 'The towers add 2 + 1 + 4 + 3 = 10 blocks — the same as the main way.',
          },
        ],
        cost: {
          time: 'three walks over n towers → O(n)',
          space: 'two lists of n tallest-so-far → O(n)',
        },
      },
    },
  ],
};

export default spec;
