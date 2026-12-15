import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): height = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] → 6.
 * Instrumented Go trace of variants/monotonic-stack.go (the stack holds pillar indexes;
 * a taller pillar pops a floor and adds one flat layer):
 *   i0 push → [0]
 *   i1 (1): pop 0, stack empty → break; push → [1]
 *   i2 push → [1 2]
 *   i3 (2): pop 2 (floor 0), left 1 (1): (min(1, 2) − 0) × 1 = 1 → water 1
 *           pop 1, stack empty → break; push → [3]
 *   i4 push → [3 4];  i5 push → [3 4 5]
 *   i6 (1): pop 5 (floor 0), left 4 (1): (1 − 0) × 1 = 1 → water 2; 1 > 1? no; push → [3 4 6]
 *   i7 (3): pop 6 (floor 1), left 4 (1): (1 − 1) × 2 = 0 → water 2
 *           pop 4 (floor 1), left 3 (2): (2 − 1) × 3 = 3 → water 5
 *           pop 3, stack empty → break; push → [7]
 *   i8 push → [7 8];  i9 push → [7 8 9]
 *   i10 (2): pop 9 (floor 1), left 8 (2): (2 − 1) × 1 = 1 → water 6; 2 > 2? no; push → [7 8 10]
 *   i11 push → [7 8 10 11]; return 6. 12 pushes, 8 pops.
 */

const bars = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1];

type Marks = NonNullable<ArrayFrame['marks']>;

/** Water so far, drawn as each pillar's level once its layers are in. */
const pool = (levels: Record<number, number>): Marks =>
  Object.entries(levels).map(([at, level]) => ({
    from: Number(at),
    tone: 'blue' as const,
    style: 'water' as const,
    level,
  }));

const onStack = (indexes: number[]): Marks =>
  indexes.map((at) => ({ from: at, tone: 'purple' as const, style: 'fill' as const }));

const strip = (indexes: number[]) => ({ label: 'stack', items: indexes.map(String) });

const total = (water: number) => ({ label: 'water', value: String(water), tone: 'teal' as const });

const at = (i: number): NonNullable<ArrayFrame['pointers']> => [
  { at: i, label: 'i', tone: 'green' },
];

const popped = (left: number, floor: number, i: number): NonNullable<ArrayFrame['pointers']> => [
  { at: left, label: 'left', tone: 'blue' },
  { at: floor, label: 'floor', tone: 'orange' },
  { at: i, label: 'i', tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-trapping-rain-water',
  solution: {
    approachId: 'monotonic-basin-stack',
    label: 'Monotonic basin stack',
    file: 'variants/monotonic-stack.go',
  },
  title: 'Trapping Rain Water with a stack',
  kicker: 'A skyline after the storm, and dips filled one flat layer at a time',
  steps: [
    {
      id: 'story',
      label: 'After the storm',
      title: 'How much rain is trapped?',
      tone: 'teal',
      body: [
        'Twelve pillars stand in a row, each one block wide: 0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1 blocks tall.',
        'A [[blue|rainstorm]] fills every dip between taller pillars. Water runs off the two ends. How many **blocks of water** stay trapped?',
      ],
      note: 'A pillar of height 0 is just bare ground.',
      scene: {
        kind: 'story',
        headline: 'Count the trapped water blocks',
        props: [
          { icon: 'building', label: 'Twelve pillars', sub: '0 1 0 2 1 0 1 3…', tone: 'orange' },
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
      title: 'Two walkers, or a stack of pillars?',
      tone: 'pink',
      body: [
        'The main way sends one walker in from each end. The lower side is settled, one pillar’s water per step.',
        'This way walks left to right once and keeps a [[purple|stack]] of pillars still waiting for a wall on their right. When a taller pillar shows up it closes a dip, and the water goes in as one flat [[blue|layer]].',
      ],
      note: 'Same pillars, same 6 blocks — a different way to slice the water.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the water',
        cards: [
          {
            title: 'Two walkers',
            lines: ['one at each end', 'the lower one steps in', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Basin stack',
            lines: ['keep a downhill stack', 'a taller pillar closes', 'a dip: add one layer'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Both take O(n) time; the stack can hold all n pillars.',
      },
    },
    {
      id: 'layers',
      label: 'Flat layers',
      title: 'Water goes in flat layers',
      tone: 'orange',
      body: [
        'Water in a dip can be sliced into flat [[blue|layers]]. Each layer lies on a **floor**, between a [[blue|left wall]] and a [[orange|right wall]], and rises only as high as the lower wall.',
        'Blocks in a layer = (lower wall − floor) × width, where width counts the pillars between the two walls.',
      ],
      note: 'The main way counts water pillar by pillar. Same water, sliced the other way.',
      scene: {
        kind: 'array',
        headline: 'The dip between the 2 and the 3',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'Look at the dip between pillar 3 (height 2) and pillar 7 (height 3).',
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
              { from: 4, to: 6, tone: 'teal', style: 'bracket' },
            ],
          },
          {
            hint: 'Bottom layer: floor 0 (pillar 5), walls 1 and 1. (1 − 0) × 1 = 1 block.',
            pointers: [{ at: 5, label: 'floor', tone: 'orange' }],
            marks: [
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'blue', style: 'water', level: 1 },
            ],
            board: [
              { label: 'walls', value: '1 and 1', tone: 'blue' },
              { label: 'layer', value: '(1 − 0) × 1 = 1', tone: 'teal' },
            ],
          },
          {
            hint: 'Top layer: floor 1, walls 2 and 3, pillars 4–6 between them. (2 − 1) × 3 = 3.',
            pointers: [{ at: 4, label: 'floor', tone: 'orange' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
              { from: 4, to: 6, tone: 'blue', style: 'water', level: 2 },
              { from: 4, to: 6, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'walls', value: '2 and 3', tone: 'blue' },
              { label: 'layer', value: '(2 − 1) × 3 = 3', tone: 'teal' },
            ],
          },
          {
            hint: '1 + 3 = 4 blocks: the same as pillar by pillar (1 + 2 + 1).',
            marks: [{ from: 4, to: 6, tone: 'blue', style: 'water', level: 2 }],
            board: [{ label: 'water', value: '1 + 3 = 4', tone: 'teal' }],
            say: { text: 'height × width, one layer at a time', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'left-half',
      label: 'Pillars 0 to 6',
      title: 'Walk the stack through pillars 0–6',
      tone: 'green',
      body: [
        'A pillar that is **not taller** than the stack’s top gets pushed: the stack always steps downhill (or stays level).',
        'A **taller** pillar is a right wall. Pop the top: that is the [[orange|floor]], and the new top is the [[blue|left wall]]. Add one layer, and keep popping while the pillar is still taller.',
      ],
      note: 'Purple = pillars on the stack. The stack holds pillar numbers (indexes), not heights.',
      scene: {
        kind: 'array',
        headline: 'Pillars 0 to 6',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'Pillar 0 (height 0). The stack is empty, so push 0.',
            pointers: at(0),
            marks: onStack([0]),
            strip: strip([0]),
            board: [total(0)],
          },
          {
            hint: 'Pillar 1 (1) is taller than the top (0). Pop 0: the stack is empty, no left wall.',
            pointers: [
              { at: 0, label: 'pop', tone: 'red' },
              { at: 1, label: 'i', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            strip: strip([]),
            board: [total(0)],
            say: { text: 'nothing on its left: no water', tone: 'red' },
          },
          {
            hint: 'Push 1.',
            pointers: at(1),
            marks: onStack([1]),
            strip: strip([1]),
            board: [total(0)],
          },
          {
            hint: 'Pillar 2 (0) is not taller than the top (1). Push 2: the stack steps downhill.',
            pointers: at(2),
            marks: onStack([1, 2]),
            strip: strip([1, 2]),
            board: [total(0)],
          },
          {
            hint: 'Pillar 3 (2) is taller than the top. Pop 2: floor 0, left wall pillar 1, 1 wide.',
            pointers: popped(1, 2, 3),
            marks: [...onStack([1]), ...pool({ 2: 1 })],
            strip: strip([1]),
            board: [
              { label: 'walls', value: '1 and 2', tone: 'blue' },
              { label: 'layer', value: '(1 − 0) × 1 = 1', tone: 'teal' },
              total(1),
            ],
          },
          {
            hint: '2 is still taller than the top, pillar 1 (1). Pop 1: the stack is empty, no wall.',
            pointers: [
              { at: 1, label: 'pop', tone: 'red' },
              { at: 3, label: 'i', tone: 'green' },
            ],
            marks: [{ from: 1, tone: 'red', style: 'ring' }, ...pool({ 2: 1 })],
            strip: strip([]),
            board: [total(1)],
          },
          {
            hint: 'Push 3. It waits for a right wall.',
            pointers: at(3),
            marks: [...onStack([3]), ...pool({ 2: 1 })],
            strip: strip([3]),
            board: [total(1)],
          },
          {
            hint: 'Pillar 4 (1) is not taller than 2. Push 4.',
            pointers: at(4),
            marks: [...onStack([3, 4]), ...pool({ 2: 1 })],
            strip: strip([3, 4]),
            board: [total(1)],
          },
          {
            hint: 'Pillar 5 (0) is not taller than 1. Push 5.',
            pointers: at(5),
            marks: [...onStack([3, 4, 5]), ...pool({ 2: 1 })],
            strip: strip([3, 4, 5]),
            board: [total(1)],
          },
          {
            hint: 'Pillar 6 (1) is taller than the top (0). Pop 5: floor 0, left wall pillar 4, 1 wide.',
            pointers: popped(4, 5, 6),
            marks: [...onStack([3, 4]), ...pool({ 2: 1, 5: 1 })],
            strip: strip([3, 4]),
            board: [
              { label: 'walls', value: '1 and 1', tone: 'blue' },
              { label: 'layer', value: '(1 − 0) × 1 = 1', tone: 'teal' },
              total(2),
            ],
          },
          {
            hint: 'The new top is pillar 4 (1). 1 is not taller than 1, so stop popping and push 6.',
            pointers: at(6),
            marks: [...onStack([3, 4, 6]), ...pool({ 2: 1, 5: 1 })],
            strip: strip([3, 4, 6]),
            board: [total(2)],
            say: { text: 'equal heights stay side by side on the stack', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'right-half',
      label: 'Pillars 7 to 11',
      title: 'The tall 3 closes the big dip',
      tone: 'blue',
      body: [
        'Pillar 7 is the tallest, so it pops three pillars in a row. The first layer is [[red|0 blocks]]: pillars 4 and 6 are the same height, so nothing fits between them at that level.',
        'Then the next pop gives the widest layer: 3 pillars wide, 1 block high.',
      ],
      note: 'A pop can add 0 blocks. That is fine: the next pop fills the space above.',
      scene: {
        kind: 'array',
        headline: 'Pillars 7 to 11',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'Pillar 7 (3) is taller than the top (6, height 1). Pop 6: floor 1, left wall pillar 4.',
            pointers: popped(4, 6, 7),
            marks: [...onStack([3, 4]), ...pool({ 2: 1, 5: 1 })],
            strip: strip([3, 4]),
            board: [
              { label: 'walls', value: '1 and 3', tone: 'blue' },
              { label: 'layer', value: '(1 − 1) × 2 = 0', tone: 'red' },
              total(2),
            ],
          },
          {
            hint: '3 is still taller than pillar 4 (1). Pop 4: floor 1, left wall pillar 3, 3 wide.',
            pointers: popped(3, 4, 7),
            marks: [
              ...onStack([3]),
              ...pool({ 2: 1, 4: 2, 5: 2, 6: 2 }),
              { from: 4, to: 6, tone: 'teal', style: 'bracket' },
            ],
            strip: strip([3]),
            board: [
              { label: 'walls', value: '2 and 3', tone: 'blue' },
              { label: 'layer', value: '(2 − 1) × 3 = 3', tone: 'teal' },
              total(5),
            ],
          },
          {
            hint: '3 is still taller than pillar 3 (2). Pop 3: the stack is empty, no left wall.',
            pointers: [
              { at: 3, label: 'pop', tone: 'red' },
              { at: 7, label: 'i', tone: 'green' },
            ],
            marks: [{ from: 3, tone: 'red', style: 'ring' }, ...pool({ 2: 1, 4: 2, 5: 2, 6: 2 })],
            strip: strip([]),
            board: [total(5)],
          },
          {
            hint: 'Push 7. The tallest pillar waits at the bottom of the stack.',
            pointers: at(7),
            marks: [...onStack([7]), ...pool({ 2: 1, 4: 2, 5: 2, 6: 2 })],
            strip: strip([7]),
            board: [total(5)],
          },
          {
            hint: 'Pillar 8 (2) is not taller than 3. Push 8.',
            pointers: at(8),
            marks: [...onStack([7, 8]), ...pool({ 2: 1, 4: 2, 5: 2, 6: 2 })],
            strip: strip([7, 8]),
            board: [total(5)],
          },
          {
            hint: 'Pillar 9 (1) is not taller than 2. Push 9.',
            pointers: at(9),
            marks: [...onStack([7, 8, 9]), ...pool({ 2: 1, 4: 2, 5: 2, 6: 2 })],
            strip: strip([7, 8, 9]),
            board: [total(5)],
          },
          {
            hint: 'Pillar 10 (2) is taller than the top (1). Pop 9: floor 1, left wall pillar 8, 1 wide.',
            pointers: popped(8, 9, 10),
            marks: [...onStack([7, 8]), ...pool({ 2: 1, 4: 2, 5: 2, 6: 2, 9: 2 })],
            strip: strip([7, 8]),
            board: [
              { label: 'walls', value: '2 and 2', tone: 'blue' },
              { label: 'layer', value: '(2 − 1) × 1 = 1', tone: 'teal' },
              total(6),
            ],
          },
          {
            hint: 'The new top is pillar 8 (2). 2 is not taller than 2: stop popping, push 10.',
            pointers: at(10),
            marks: [...onStack([7, 8, 10]), ...pool({ 2: 1, 4: 2, 5: 2, 6: 2, 9: 2 })],
            strip: strip([7, 8, 10]),
            board: [total(6)],
          },
          {
            hint: 'Pillar 11 (1) is not taller than 2. Push 11. No pillars left: return 6.',
            pointers: at(11),
            marks: [...onStack([7, 8, 10, 11]), ...pool({ 2: 1, 4: 2, 5: 2, 6: 2, 9: 2 })],
            strip: strip([7, 8, 10, 11]),
            board: [total(6)],
            say: { text: '7, 8, 10, 11 never get a right wall: no water', tone: 'purple' },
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
        'Five layers went in: 1, 1, 0, 3 and 1 blocks. In total, [[pink|6 blocks]] of water stay trapped.',
        'Pillar by pillar it is the same water: 1 on pillar 2, 1 + 2 + 1 on pillars 4–6, 1 on pillar 9.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        headline: 'Three pools, 6 blocks of water',
        display: 'bars',
        rows: [{ values: bars }],
        frames: [
          {
            hint: 'Layers 1, 1, 0, 3 and 1 fill the three pools.',
            marks: pool({ 2: 1, 4: 2, 5: 2, 6: 2, 9: 2 }),
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: '1 + 1 + 0 + 3 + 1 = 6 blocks ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'In once, out once',
      title: 'Each pillar goes in once, out once',
      tone: 'purple',
      body: [
        'Every pillar is pushed exactly once and popped at most once. So even with the inner loop, the work is at most about **2 × n** moves: O(n), like the main way.',
        'The price is memory. On a long downhill row the stack holds every pillar, while the two walkers only ever keep four numbers.',
      ],
      note: 'Here: 12 pushes and 8 pops for 12 pillars.',
      scene: {
        kind: 'cards',
        headline: 'Counting the stack’s work',
        cards: [
          {
            title: 'Pushes',
            lines: ['each pillar once', '12 pillars → 12'],
            value: '12',
            tone: 'purple',
            icon: 'box',
          },
          {
            title: 'Pops',
            lines: ['at most once each', 'here: 8 pops'],
            value: '8',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'Memory',
            lines: ['the stack can', 'hold n pillars'],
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
        'stack holds pillar indexes, downhill from bottom to top. The inner for loop is the popping: bottom is the floor, left the new top, and right the pillar closing the dip.',
      ],
      note: 'The break is the empty-stack case: a floor with no left wall holds no water.',
      scene: {
        kind: 'code',
        code: 'func trap(height []int) int {\n\tstack := make([]int, 0, len(height))\n\twater := 0\n\tfor right, currentHeight := range height {\n\t\tfor len(stack) > 0 && currentHeight > height[stack[len(stack)-1]] {\n\t\t\tbottom := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tif len(stack) == 0 {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tleft := stack[len(stack)-1]\n\t\t\tboundaryHeight := height[left]\n\t\t\tif currentHeight < boundaryHeight {\n\t\t\t\tboundaryHeight = currentHeight\n\t\t\t}\n\t\t\twater += (boundaryHeight - height[bottom]) * (right - left - 1)\n\t\t}\n\t\tstack = append(stack, right)\n\t}\n\treturn water\n}\n',
        notes: [
          {
            match: 'stack := make',
            note: 'pillars still waiting for a right wall',
            tone: 'purple',
            role: 'setup',
            why: 'Heights on the stack only go down, so each one is a floor or wall for a dip still open.',
          },
          {
            match: 'water := 0',
            note: 'the water total',
            tone: 'teal',
            role: 'setup',
            why: 'Water is added one flat layer at a time, not column by column.',
          },
          {
            match: 'for right, currentHeight := range height',
            note: 'walk the pillars left to right',
            tone: 'green',
            role: 'loop',
            why: 'Each new pillar may close one or more dips to its left.',
          },
          {
            match: 'for len(stack) > 0 && currentHeight >',
            note: 'taller than the top? it closes a dip',
            tone: 'green',
            role: 'compare',
            why: 'A taller pillar on the right means the top pillar has walls on both sides.',
          },
          {
            match: 'bottom := stack[len(stack)-1]',
            note: 'pop the top: the floor',
            tone: 'orange',
            role: 'lookup',
            why: 'The popped pillar is the floor of the layer we are about to fill.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Each pillar is popped once at most, so the whole walk is O(n).',
          },
          {
            match: 'if len(stack) == 0',
            note: 'no left wall: no water here',
            tone: 'red',
            role: 'guard',
            why: 'Water needs a wall on the left too, or it would run off the edge.',
          },
          {
            match: 'break',
            note: 'stop filling for now',
            tone: 'red',
            role: 'guard',
            why: 'Nothing is left to the left, so push the new pillar and move on.',
          },
          {
            match: 'left := stack[len(stack)-1]',
            note: 'the new top is the left wall',
            tone: 'blue',
            role: 'lookup',
            why: 'The pillar under the floor is taller than it, so it holds the water in.',
          },
          {
            match: 'boundaryHeight := height[left]',
            note: 'start with the left wall’s height',
            tone: 'blue',
            role: 'setup',
            why: 'Water can only rise to the lower of the two walls.',
          },
          {
            match: 'if currentHeight < boundaryHeight',
            note: 'the lower wall decides',
            tone: 'blue',
            role: 'compare',
            why: 'Water spills over whichever wall is shorter.',
          },
          {
            match: 'boundaryHeight = currentHeight',
            note: 'the right wall is lower',
            tone: 'blue',
            role: 'update',
            why: 'Here the right wall caps the water. It never runs on our example: each closing pillar, like the 2 at i3 over a left wall of 1, is at least as tall.',
          },
          {
            match: 'water += (boundaryHeight',
            note: 'one layer: height × width between walls',
            tone: 'blue',
            role: 'update',
            why: 'At i7 the layer over floor 1 between walls 3 and 7 adds (2 − 1) × 3 = 3.',
          },
          {
            match: 'stack = append(stack, right)',
            note: 'push this pillar',
            tone: 'purple',
            role: 'push',
            why: 'It may be the left wall or floor of a dip that a later, taller pillar closes.',
          },
          {
            match: 'return water',
            note: 'all the trapped water',
            tone: 'pink',
            role: 'result',
            why: 'The layers add up to 6, with O(n) extra room for the stack.',
          },
        ],
        cost: {
          time: 'each pillar pushed once, popped at most once → O(n)',
          space: 'the stack can hold every pillar → O(n)',
        },
      },
    },
  ],
};

export default spec;
