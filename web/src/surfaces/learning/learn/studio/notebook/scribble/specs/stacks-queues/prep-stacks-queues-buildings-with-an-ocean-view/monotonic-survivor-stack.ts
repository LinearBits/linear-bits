import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: heights = [4, 2, 3, 3, 1] → [0, 3, 4] (the reference example). The ocean is on the right.
 *
 * Instrumented Go trace (left to right, stack bottom → top):
 *   index 0 h 4: stack empty → push → [0]
 *   index 1 h 2: top 0 (h 4) > 2 stays → push → [0, 1]
 *   index 2 h 3: top 1 (h 2) ≤ 3 → pop → [0]; top 0 (h 4) > 3 stays → push → [0, 2]
 *   index 3 h 3: top 2 (h 3) ≤ 3 → pop (a tie) → [0]; top 0 stays → push → [0, 3]
 *   index 4 h 1: top 3 (h 3) > 1 stays → push → [0, 3, 4]      → return [0, 3, 4]
 * Extremes for the cost step: [5, 4, 3, 2, 1] → [0, 1, 2, 3, 4] (5 pushes, 0 pops);
 *   [1, 2, 3, 4, 5] → [4] (5 pushes, 4 pops).
 */

const street = [4, 2, 3, 3, 1];

const streetRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  display: 'bars',
  rows: [{ values: street }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-buildings-with-an-ocean-view',
  solution: {
    approachId: 'monotonic-survivor-stack',
    label: 'Monotonic survivor stack',
    file: 'variants/monotonic-stack.go',
  },
  title: 'Ocean View with a survivor stack',
  kicker: 'Walk toward the sea; each new building knocks out the shorter ones behind it',
  steps: [
    {
      id: 'story',
      label: 'Sea views',
      title: 'Which buildings can see the sea?',
      tone: 'teal',
      body: [
        'Five buildings stand in a row with heights 4, 2, 3, 3, 1. The [[blue|ocean]] is on the right, past the last one.',
        'A building has a sea view only if **every** building to its right is strictly shorter. Which ones? Give their positions from left to right.',
      ],
      note: 'Strictly shorter: a building of the same height blocks the view.',
      scene: {
        kind: 'story',
        headline: 'Who sees the ocean on the right?',
        props: [
          { icon: 'building', label: 'Five buildings', sub: '4 2 3 3 1', tone: 'orange' },
          { icon: 'water', label: 'The ocean', sub: 'to the right', tone: 'blue' },
          { icon: 'magnifier', label: 'Sea views', sub: 'which positions?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'look right', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: walk toward the sea, keeping a list of survivors.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk from the sea, or toward it?',
      tone: 'pink',
      body: [
        'The main way starts at the water and walks left, remembering only the [[orange|tallest building so far]]. It writes the views backwards, then flips the list.',
        'This way walks [[green|toward]] the sea, left to right, keeping a stack of buildings that still have a view. Each new building knocks out every candidate behind it that is not taller.',
      ],
      note: 'Both are one walk, O(n). The main way keeps one number; the stack can hold every building. But the stack is the answer, already in order.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the sea views',
        cards: [
          {
            title: 'Walk from sea',
            lines: ['start at the water', 'remember the tallest', 'flip the list at the end'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Survivor stack',
            lines: ['walk toward the sea', 'knock out shorter ones', 'survivors are the answer'],
            value: 'O(n)',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Here we follow the survivor stack.',
      },
    },
    {
      id: 'idea',
      label: 'Knocked out',
      title: 'A new building hides the ones behind',
      tone: 'orange',
      body: [
        'When building 2 (height 3) appears, look at building 1 (height 2) just behind it. Building 2 stands between building 1 and the sea, and it is not shorter.',
        'So building 1 can **never** see the sea, whatever comes later. Knock it out for good.',
      ],
      note: 'A building of the same height knocks out too: the view needs strictly shorter ones.',
      scene: {
        ...streetRow,
        headline: 'Building 2 arrives behind building 1',
        frames: [
          {
            hint: 'Candidates so far: buildings 0 and 1. Now building 2, height 3, arrives.',
            pointers: [{ at: 2, label: 'new', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0', '1'] },
          },
          {
            hint: 'Building 1 is 2 tall, and 2 ≤ 3: building 2 blocks its view. Pop it.',
            pointers: [{ at: 2, label: 'new', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'check', value: '2 ≤ 3? pop', tone: 'red' }],
            say: { text: 'blocked forever: it never comes back', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk to the sea',
      title: 'Walk left to right',
      tone: 'green',
      body: [
        'For each new building: while the building on top of the stack is **not taller** than it, pop that one. Then push the new building.',
        'Green = still a candidate on the stack. Crossed = knocked out.',
      ],
      note: 'The stack always goes from tallest to shortest, like stairs down to the sea.',
      scene: {
        ...streetRow,
        headline: 'Pop the ones that are not taller, then push',
        frames: [
          {
            hint: 'Start at the left end. The survivor stack is empty.',
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'index 0, height 4. Nothing on the stack to check. Push 0.',
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: 'index 1, height 2. Top is building 0 (4): 4 ≤ 2? No, it stays. Push 1.',
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'check', value: '4 ≤ 2? no, stay', tone: 'green' }],
          },
          {
            hint: 'index 2, height 3. Top is building 1 (2): 2 ≤ 3, so pop it.',
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'check', value: '2 ≤ 3? pop', tone: 'red' }],
          },
          {
            hint: 'Top is now building 0 (4): 4 ≤ 3? No, stop popping. Push 2.',
            pointers: [{ at: 2, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['0', '2'] },
            board: [{ label: 'check', value: '4 ≤ 3? no, stay', tone: 'green' }],
          },
          {
            hint: 'index 3, height 3. Top is building 2 (3): 3 ≤ 3, a tie. Pop it.',
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'check', value: '3 ≤ 3? pop', tone: 'red' }],
            say: { text: 'a tie blocks the view', tone: 'red' },
          },
          {
            hint: 'Top is building 0 (4): 4 ≤ 3? No. Push 3.',
            pointers: [{ at: 3, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['0', '3'] },
            board: [{ label: 'check', value: '4 ≤ 3? no, stay', tone: 'green' }],
          },
          {
            hint: 'index 4, height 1. Top is building 3 (3): 3 ≤ 1? No. Push 4. The walk is over.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['0', '3', '4'] },
            board: [{ label: 'check', value: '3 ≤ 1? no, stay', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The survivors are the answer',
      tone: 'pink',
      body: [
        'Nothing comes after building 4, so nobody can knock out the survivors any more. The stack holds [[pink|0, 3 and 4]], already in increasing order.',
        'No flip needed: the code just returns the stack.',
      ],
      note: 'The last building always survives: nothing comes after it.',
      scene: {
        ...streetRow,
        headline: 'Green buildings see the ocean',
        frames: [
          {
            hint: 'Views at 0, 3 and 4. Buildings 1 and 2 were knocked out on the way.',
            pointers: [{ at: 5, label: 'sea', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['0', '3', '4'] },
            board: [{ label: 'answer', value: '[0, 3, 4]', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Pushes and pops',
      title: 'In once, out at most once',
      tone: 'purple',
      body: [
        'Every building is pushed **once** and popped **at most once**, so the whole walk is at most 2n moves: O(n).',
        'But look at a street that goes down toward the sea: nobody is ever knocked out, so the stack holds all n buildings. The main way would keep just one number.',
      ],
      note: 'Our street took 5 pushes and 2 pops.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Two extreme streets',
        rows: [{ values: [5, 4, 3, 2, 1] }],
        frames: [
          {
            hint: 'Heights 5, 4, 3, 2, 1: each new one is shorter, so nobody is popped.',
            marks: [{ from: 0, to: 4, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['0', '1', '2', '3', '4'] },
            board: [
              { label: 'pushes', value: '5' },
              { label: 'pops', value: '0' },
            ],
            say: { text: 'the stack holds every building', tone: 'orange' },
          },
          {
            hint: 'Heights 1, 2, 3, 4, 5: each new one knocks out the one before it.',
            values: [[1, 2, 3, 4, 5]],
            fresh: true,
            marks: [
              { from: 0, to: 3, tone: 'red', style: 'cross' },
              { from: 4, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['4'] },
            board: [
              { label: 'pushes', value: '5' },
              { label: 'pops', value: '4' },
            ],
            say: { text: 'still at most 2 moves per building', tone: 'green' },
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
        'stack holds the positions of the survivors. The inner for loop knocks out every top that is not taller than the new building; then append pushes it.',
      ],
      note: 'The stack keeps positions, not heights, so the loop looks up each top building’s height in heights.',
      scene: {
        kind: 'code',
        code: 'func findBuildings(heights []int) []int {\n\tstack := make([]int, 0, len(heights))\n\tfor index, height := range heights {\n\t\tfor len(stack) > 0 && heights[stack[len(stack)-1]] <= height {\n\t\t\tstack = stack[:len(stack)-1]\n\t\t}\n\t\tstack = append(stack, index)\n\t}\n\treturn stack\n}\n',
        notes: [
          {
            match: 'stack := make',
            note: 'room for every building, empty to start',
            tone: 'purple',
            role: 'setup',
            why: 'The stack holds the buildings that can still see the sea, in left-to-right order.',
          },
          {
            match: 'for index, height := range heights',
            note: 'walk toward the sea, left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Walking toward the sea means each new building can block the ones behind it.',
          },
          {
            match: 'for len(stack) > 0 &&',
            note: 'top not taller? its view is blocked',
            tone: 'red',
            role: 'compare',
            why: 'A building no taller than the newcomer can never see past it, so it can never be an answer.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'knock it out: pop',
            tone: 'red',
            role: 'pop',
            why: 'Each building is popped at most once, which keeps the whole walk O(n).',
          },
          {
            match: 'stack = append(stack, index)',
            note: 'the new building is a candidate',
            tone: 'green',
            role: 'push',
            why: 'Nothing to its right blocks it yet, so it stays until a taller or equal one arrives.',
          },
          {
            match: 'return stack',
            note: 'the survivors, already in order',
            tone: 'pink',
            role: 'result',
            why: 'Pushing left to right keeps the indices sorted, so [0, 3, 4] needs no reversing.',
          },
        ],
        cost: {
          time: 'each building pushed once, popped at most once → O(n)',
          space: 'the stack can hold every building → O(n)',
        },
      },
    },
  ],
};

export default spec;
