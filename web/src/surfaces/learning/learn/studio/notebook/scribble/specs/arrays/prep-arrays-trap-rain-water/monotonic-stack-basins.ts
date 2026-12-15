import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: height = [3, 1, 2, 5, 0, 1, 4, 2] → 10 (same towers as the main explainer).
 * Instrumented Go trace (the stack holds tower indexes; a taller tower pops a floor and adds a layer):
 *   i0 push → [0];  i1 push → [0 1]
 *   i2 (2): pop 1 (floor 1), left wall 0 (3): (min(3, 2) − 1) × 1 = 1 → water 1; push → [0 2]
 *   i3 (5): pop 2 (floor 2), left wall 0: (min(3, 5) − 2) × 2 = 2 → 3; pop 0, stack empty → break; push → [3]
 *   i4 push → [3 4]
 *   i5 (1): pop 4 (floor 0), left wall 3 (5): (min(5, 1) − 0) × 1 = 1 → 4; push → [3 5]
 *   i6 (4): pop 5 (floor 1), left wall 3: (min(5, 4) − 1) × 2 = 6 → 10; 4 ≤ 5 stops; push → [3 6]
 *   i7 push → [3 6 7]; return 10. 8 pushes, 5 pops.
 */

const towers = [3, 1, 2, 5, 0, 1, 4, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-trap-rain-water',
  solution: {
    approachId: 'monotonic-stack-basins',
    label: 'Monotonic stack basins',
    file: 'variants/monotonic-stack-basins.go',
  },
  title: 'Trap Rain Water with a stack',
  kicker: 'A blocky world, a rainstorm, and dips filled one flat layer at a time',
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
        footer: 'This time: fill the dips layer by layer, with a stack.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two walls, or a stack of towers?',
      tone: 'pink',
      body: [
        'The main way puts a wall at each end and moves the lower one in, settling one tower’s water per step.',
        'This way walks left to right once, keeping a [[purple|stack]] of towers still waiting for a wall on their right. When a taller tower shows up, it closes a dip, and the water goes in as one flat [[blue|layer]].',
      ],
      note: 'Same towers, same 10 blocks — a different way to count them.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the water',
        cards: [
          {
            title: 'Two walls',
            lines: ['a wall at each end', 'move the lower side in', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Stack of basins',
            lines: ['keep a downhill stack', 'a taller tower closes', 'a dip: add one layer'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Both take O(n) time; the stack can hold n towers.',
      },
    },
    {
      id: 'layers',
      label: 'Flat layers',
      title: 'Water goes in flat layers',
      tone: 'orange',
      body: [
        'Water in a dip can be sliced into flat [[blue|layers]]. Each layer lies on a **floor**, between a [[blue|left wall]] and a [[orange|right wall]], and rises only as high as the lower wall.',
        'Blocks in a layer = (lower wall − floor) × width, where width counts the towers between the two walls.',
      ],
      note: 'The main way counts water tower by tower. Same water, sliced the other way.',
      scene: {
        kind: 'array',
        headline: 'The dip between the 3 and the 5',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Look at the dip left of the 5. The stack will fill it in two flat layers.',
            marks: [{ from: 1, to: 2, tone: 'teal', style: 'bracket' }],
          },
          {
            hint: 'Layer 1: floor 1 (tower 1), walls 3 and 2. (2 − 1) high × 1 wide = 1 block.',
            pointers: [{ at: 1, label: 'floor', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 2 },
            ],
            board: [
              { label: 'walls', value: '3 and 2', tone: 'blue' },
              { label: 'layer', value: '(2 − 1) × 1 = 1', tone: 'teal' },
            ],
          },
          {
            hint: 'Layer 2: floor 2, walls 3 and 5, towers 1–2 between them. (3 − 2) × 2 = 2 blocks.',
            pointers: [{ at: 2, label: 'floor', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 1, to: 2, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'walls', value: '3 and 5', tone: 'blue' },
              { label: 'layer', value: '(3 − 2) × 2 = 2', tone: 'teal' },
            ],
          },
          {
            hint: '1 + 2 = 3 blocks: the same as tower by tower (2 on tower 1, 1 on tower 2).',
            marks: [{ from: 1, to: 2, tone: 'blue', style: 'water', level: 3 }],
            board: [{ label: 'water', value: '1 + 2 = 3', tone: 'teal' }],
            say: { text: 'height × width, one layer at a time', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'left-dip',
      label: 'The left dip',
      title: 'Walk the stack through the left dip',
      tone: 'green',
      body: [
        'Walk left to right. A tower that is **not taller** than the stack’s top gets pushed: the stack always steps downhill.',
        'A **taller** tower is a right wall. Pop the top: that tower is the [[orange|floor]], and the new top is the [[blue|left wall]]. Add one layer, and keep popping while the tower is still taller.',
      ],
      note: 'Purple = towers on the stack. The stack holds tower numbers (indexes), not heights.',
      scene: {
        kind: 'array',
        headline: 'Towers 0 to 3',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Tower 0 (height 3). The stack is empty, so push 0.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'water', value: '0', tone: 'teal' }],
          },
          {
            hint: 'Tower 1 (height 1) is not taller than the top (3). Push 1: the stack steps downhill.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'water', value: '0', tone: 'teal' }],
          },
          {
            hint: 'Tower 2 (height 2) is taller than the top. Pop 1: floor 1, left wall tower 0.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'floor', tone: 'orange' },
              { at: 2, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 2 },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [
              { label: 'walls', value: '3 and 2', tone: 'blue' },
              { label: 'layer', value: '(2 − 1) × 1 = 1', tone: 'teal' },
              { label: 'water', value: '1', tone: 'teal' },
            ],
          },
          {
            hint: 'The new top is tower 0 (3). 2 is not taller, so stop popping and push 2.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'blue', style: 'water', level: 2 },
            ],
            strip: { label: 'stack', items: ['0', '2'] },
            board: [{ label: 'water', value: '1', tone: 'teal' }],
          },
          {
            hint: 'Tower 3 (height 5) is taller than the top. Pop 2: floor 2, walls 3 and 5, 2 wide.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'floor', tone: 'orange' },
              { at: 3, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 1, to: 2, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [
              { label: 'walls', value: '3 and 5', tone: 'blue' },
              { label: 'layer', value: '(3 − 2) × 2 = 2', tone: 'teal' },
              { label: 'water', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: '5 is still taller than the top, tower 0. Pop it: the stack is empty, so no left wall.',
            pointers: [
              { at: 0, label: 'pop', tone: 'red' },
              { at: 3, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'water', value: '3', tone: 'teal' }],
            say: { text: 'nothing on its left: stop popping', tone: 'red' },
          },
          {
            hint: 'Push 3. The tall 5 waits at the bottom of the stack for a right wall.',
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
            ],
            strip: { label: 'stack', items: ['3'] },
            board: [{ label: 'water', value: '3', tone: 'teal' }],
          },
        ],
      },
    },
    {
      id: 'right-dip',
      label: 'The right dip',
      title: 'Same walk through the right dip',
      tone: 'blue',
      body: [
        'The 5 waits at the bottom of the stack. Every tower after it is shorter, so the 5 is never popped: it stays the left wall for the whole right dip.',
        'The 1 closes a tiny dip over the 0. Then the 4 closes a wide one: 2 towers wide and 3 blocks high, the biggest layer of all.',
      ],
      note: 'Each pop adds one layer, so a dip can be filled in several pops.',
      scene: {
        kind: 'array',
        headline: 'Towers 4 to 7',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Tower 4 (height 0) is not taller than the 5. Push 4.',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, to: 4, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
            ],
            strip: { label: 'stack', items: ['3', '4'] },
            board: [{ label: 'water', value: '3', tone: 'teal' }],
          },
          {
            hint: 'Tower 5 (height 1) is taller than the top. Pop 4: floor 0, walls 5 and 1, 1 wide.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 4, label: 'floor', tone: 'orange' },
              { at: 5, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, tone: 'blue', style: 'water', level: 1 },
            ],
            strip: { label: 'stack', items: ['3'] },
            board: [
              { label: 'walls', value: '5 and 1', tone: 'blue' },
              { label: 'layer', value: '(1 − 0) × 1 = 1', tone: 'teal' },
              { label: 'water', value: '4', tone: 'teal' },
            ],
          },
          {
            hint: 'The new top is the 5. 1 is not taller, so push 5.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 5, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, tone: 'blue', style: 'water', level: 1 },
            ],
            strip: { label: 'stack', items: ['3', '5'] },
            board: [{ label: 'water', value: '4', tone: 'teal' }],
          },
          {
            hint: 'Tower 6 (height 4) is taller than the top. Pop 5: floor 1, walls 5 and 4, 2 wide.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 5, label: 'floor', tone: 'orange' },
              { at: 6, label: 'i', tone: 'green' },
            ],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
              { from: 4, to: 5, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['3'] },
            board: [
              { label: 'walls', value: '5 and 4', tone: 'blue' },
              { label: 'layer', value: '(4 − 1) × 2 = 6', tone: 'teal' },
              { label: 'water', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: 'The new top is the 5. 4 is not taller, so stop popping and push 6.',
            pointers: [{ at: 6, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            strip: { label: 'stack', items: ['3', '6'] },
            board: [{ label: 'water', value: '10', tone: 'teal' }],
          },
          {
            hint: 'Tower 7 (height 2) is not taller than the 4. Push 7. No towers left: return 10.',
            pointers: [{ at: 7, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, tone: 'purple', style: 'fill' },
              { from: 6, to: 7, tone: 'purple', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            strip: { label: 'stack', items: ['3', '6', '7'] },
            board: [{ label: 'water', value: '10', tone: 'teal' }],
            say: { text: '5, 4, 2 never get a right wall: no water', tone: 'purple' },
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
        'Four layers went in: 1 and 2 blocks in the left dip, 1 and 6 in the right one. In total, [[pink|10 blocks]] of water stay.',
        'Tower by tower it is the same water: 2 + 1 on the left, 4 + 3 on the right.',
      ],
      note: 'Answer: 10.',
      scene: {
        kind: 'array',
        headline: 'Two dips, 10 blocks of water',
        display: 'bars',
        rows: [{ values: towers }],
        frames: [
          {
            hint: 'Layers 1 + 2 fill the left dip; layers 1 + 6 fill the right dip.',
            marks: [
              { from: 1, to: 2, tone: 'blue', style: 'water', level: 3 },
              { from: 4, to: 5, tone: 'blue', style: 'water', level: 4 },
            ],
            board: [{ label: 'answer', value: '10', tone: 'pink' }],
            say: { text: '1 + 2 + 1 + 6 = 10 blocks ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'In once, out once',
      title: 'Each tower goes in once, out once',
      tone: 'purple',
      body: [
        'Every tower is pushed exactly once and popped at most once. So even with the inner loop, the work is at most about **2 × n** moves: O(n), like the main way.',
        'The price is memory. On a long downhill row the stack holds every tower, while the two walls only ever keep four numbers.',
      ],
      note: 'Here: 8 pushes and 5 pops for 8 towers.',
      scene: {
        kind: 'cards',
        headline: 'Counting the stack’s work',
        cards: [
          {
            title: 'Pushes',
            lines: ['each tower once', '8 towers → 8'],
            value: '8',
            tone: 'purple',
            icon: 'box',
          },
          {
            title: 'Pops',
            lines: ['at most once each', 'here: 5 pops'],
            value: '5',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'Memory',
            lines: ['the stack can', 'hold n towers'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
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
        'stack holds tower indexes, downhill from bottom to top. The inner for loop is the popping: basin is the floor, leftWall the new top, index the right wall.',
      ],
      note: 'The break is the empty-stack case: a floor with no left wall holds no water.',
      scene: {
        kind: 'code',
        code: 'func trapRainWater(height []int) int {\n\twater := 0\n\tstack := []int{}\n\tfor index, currentHeight := range height {\n\t\tfor len(stack) > 0 && currentHeight > height[stack[len(stack)-1]] {\n\t\t\tbasin := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tif len(stack) == 0 {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tleftWall := stack[len(stack)-1]\n\t\t\twidth := index - leftWall - 1\n\t\t\tboundedHeight := height[leftWall]\n\t\t\tif currentHeight < boundedHeight {\n\t\t\t\tboundedHeight = currentHeight\n\t\t\t}\n\t\t\twater += (boundedHeight - height[basin]) * width\n\t\t}\n\t\tstack = append(stack, index)\n\t}\n\treturn water\n}\n',
        notes: [
          {
            match: 'water := 0',
            note: 'the water total',
            tone: 'teal',
            role: 'setup',
            why: 'Layers are added one at a time as dips close, so the total starts empty.',
          },
          {
            match: 'stack := []int{}',
            note: 'towers still waiting for a right wall',
            tone: 'purple',
            role: 'setup',
            why: 'The stack holds indexes, so a layer’s width can be counted; on a long downhill it holds every tower.',
          },
          {
            match: 'for index, currentHeight := range height',
            note: 'walk the towers left to right',
            tone: 'green',
            role: 'loop',
            why: 'One walk is enough: each tower is pushed once and popped at most once, so the work stays O(n).',
          },
          {
            match: 'for len(stack) > 0 && currentHeight > height[stack[len(stack)-1]]',
            note: 'taller than the top? a right wall',
            tone: 'green',
            role: 'loop',
            why: 'A taller tower closes the dip over the top tower; it may close several layers, so this keeps popping.',
          },
          {
            match: 'basin := stack[len(stack)-1]',
            note: 'the top tower is the floor',
            tone: 'orange',
            role: 'lookup',
            why: 'The top tower is lower than both its neighbours on the stack, so it is the floor of the next layer.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'the floor leaves the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Once its layer is counted, that floor can never hold more water.',
          },
          {
            match: 'if len(stack) == 0',
            note: 'no left wall: no water here',
            tone: 'red',
            role: 'guard',
            why: 'Without a wall on the left the water runs off the end — like when the 5 pops the 3 and nothing is left.',
          },
          {
            match: 'break',
            note: 'stop popping',
            tone: 'red',
            role: 'guard',
            why: 'An empty stack means no more layers can close; this tower is just pushed.',
          },
          {
            match: 'leftWall := stack[len(stack)-1]',
            note: 'the new top is the left wall',
            tone: 'blue',
            role: 'lookup',
            why: 'The stack steps downhill, so the tower under the floor is at least as tall — it is the left wall.',
          },
          {
            match: 'width := index - leftWall - 1',
            note: 'towers between the two walls',
            tone: 'teal',
            role: 'update',
            why: 'The layer spans every tower strictly between the walls — 2 wide when the 4 closes over the 0 and the 1.',
          },
          {
            match: 'boundedHeight := height[leftWall]',
            note: 'start with the left wall’s height',
            tone: 'blue',
            role: 'setup',
            why: 'Water rises only to the lower wall, so take one wall and swap in the other if it is lower.',
          },
          {
            match: 'if currentHeight < boundedHeight',
            note: 'the lower wall decides',
            tone: 'blue',
            role: 'compare',
            why: 'A layer higher than either wall would spill over it.',
          },
          {
            match: 'boundedHeight = currentHeight',
            note: 'the right wall is lower',
            tone: 'blue',
            role: 'update',
            why: 'When the 4 closes against the 5, the 4 is lower, so the layer tops out at 4.',
          },
          {
            match: 'water += (boundedHeight - height[basin]) * width',
            note: 'add one flat layer',
            tone: 'blue',
            role: 'update',
            why: 'Water goes in flat layers here, not tower by tower: (4 − 1) × 2 = 6 is the biggest one.',
          },
          {
            match: 'stack = append(stack, index)',
            note: 'push this tower',
            tone: 'purple',
            role: 'push',
            why: 'This tower now waits for a taller one on its right; the stack stays downhill.',
          },
          {
            match: 'return water',
            note: 'all the trapped water',
            tone: 'pink',
            role: 'result',
            why: 'The four layers 1 + 2 + 1 + 6 add up to 10 blocks — the same as the two walls give.',
          },
        ],
        cost: {
          time: 'each tower pushed once, popped at most once → O(n)',
          space: 'the stack can hold every tower → O(n)',
        },
      },
    },
  ],
};

export default spec;
