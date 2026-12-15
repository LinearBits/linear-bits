import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: heights = [2, 1, 5, 6, 2, 3] → 10 (buildings 2–3, height 5, width 2). */

const city = [2, 1, 5, 6, 2, 3];
/* The code walks one step past the end, where it pretends a 0-tall building stands. */
const cityWithEnd = [2, 1, 5, 6, 2, 3, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-rectangle-in-histogram',
  title: 'How Max Rectangle in Histogram works',
  kicker: 'Six buildings, one giant mural, and a stack of buildings waiting their turn',
  steps: [
    {
      id: 'story',
      label: 'The mural',
      title: 'Paint the biggest mural',
      tone: 'teal',
      body: [
        'Six buildings stand side by side, each one block wide, with heights 2, 1, 5, 6, 2, 3.',
        'You may paint one [[orange|rectangular mural]] across their fronts. It starts at the ground and **can’t go above any roof it covers**. What is the biggest area you can paint?',
      ],
      note: 'Area = width (how many buildings) × height.',
      scene: {
        kind: 'story',
        headline: 'Biggest rectangle on the building fronts?',
        props: [
          { icon: 'building', label: 'Six buildings', sub: '2 1 5 6 2 3', tone: 'blue' },
          { icon: 'flag', label: 'One mural', sub: 'from the ground up', tone: 'orange' },
          { icon: 'trophy', label: 'Biggest area', sub: 'how big?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The mural can’t go above any roof it covers.',
      },
    },
    {
      id: 'shortest-rules',
      label: 'Shortest roof rules',
      title: 'The shortest roof sets the height',
      tone: 'blue',
      body: [
        'Pick a stretch of buildings for the mural. Its height is stuck at the [[blue|shortest roof]] in that stretch.',
        'Wide stretches often have a short building in them, and tall ones are narrow. The best mural balances the two.',
      ],
      note: 'area = (shortest height in the stretch) × (number of buildings)',
      scene: {
        kind: 'array',
        headline: 'A mural is as tall as its shortest building',
        display: 'bars',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Buildings 2–5 (5, 6, 2, 3): the shortest is 2, so the mural is 2 × 4 = 8.',
            marks: [
              { from: 2, to: 5, tone: 'orange', style: 'fill', level: 2 },
              { from: 4, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'area', value: '2 × 4 = 8', tone: 'orange' }],
          },
          {
            hint: 'All six buildings: the shortest is 1, so the mural is only 1 × 6 = 6.',
            marks: [
              { from: 0, to: 5, tone: 'orange', style: 'fill', level: 1 },
              { from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'area', value: '1 × 6 = 6', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to search',
      title: 'Every stretch, or one walk?',
      tone: 'pink',
      body: [
        'The obvious way: try every stretch, find its shortest roof, work out the area. Six buildings already have 21 stretches; a big city has millions.',
        'The smart way: walk left to right once. Buildings [[purple|wait on a stack]] until a shorter building shows up — that is the moment their mural is finished.',
      ],
      note: 'Each building joins the stack once and leaves it once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the biggest mural',
        cards: [
          {
            title: 'Every stretch',
            lines: [
              'every start, every end',
              '6 buildings → 21 stretches',
              'find the shortest each time',
            ],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Waiting stack',
            lines: [
              'walk left to right once',
              'tall ones wait on a stack',
              'shorter one? pop & measure',
            ],
            value: '1 walk',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'When a mural ends',
      title: 'A shorter building ends a mural',
      tone: 'orange',
      body: [
        'The stack holds building numbers whose heights go **up** from bottom to top. When a shorter newcomer arrives, the top building’s mural can’t stretch past it: pop it and measure.',
        'Its left edge is just after the building now under it in the stack — the nearest shorter one on the left.',
      ],
      note: 'width = newcomer − (building below in the stack) − 1',
      scene: {
        kind: 'array',
        headline: 'Newcomer 4 is only 2 tall',
        display: 'bars',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Stack: 1, 2, 3 (heights 1, 5, 6). Newcomer 4 is only 2 tall, below 6: pop 3.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, to: 2, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill', level: 6 },
            ],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [
              { label: 'width', value: '4 − 2 − 1 = 1', tone: 'orange' },
              { label: 'area', value: '6 × 1 = 6', tone: 'orange' },
            ],
          },
          {
            hint: 'Height 2 is below 5 too: pop building 2. Its mural runs from after 1 to before 4.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 3, tone: 'orange', style: 'fill', level: 5 },
            ],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'width', value: '4 − 1 − 1 = 2', tone: 'orange' },
              { label: 'area', value: '5 × 2 = 10', tone: 'orange' },
            ],
            say: { text: 'building 1 (height 1) stops it on the left', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the city',
      title: 'Walk the city with a stack',
      tone: 'green',
      body: [
        'For each building: while it is [[orange|shorter than the top]] of the stack, pop the top and measure its mural. Then push the newcomer on the stack.',
        'Purple = waiting on the stack. Orange = the mural just measured.',
      ],
      note: 'The stack holds building numbers (indexes), not heights.',
      scene: {
        kind: 'array',
        headline: 'Pop the taller ones, then push',
        display: 'bars',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Building 0 (height 2): the stack is empty. Push 0.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Building 1 (height 1) is shorter than 2: pop 0. Stack empty → width = i = 1. 2 × 1 = 2.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'orange', style: 'fill', level: 2 }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'area', value: '2 × 1 = 2', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Nothing left to pop. Push 1.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['1'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Building 2 (height 5) is taller than the top (1). Just push 2.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 1, to: 2, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Building 3 (height 6) is taller than 5. Push 3.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ from: 1, to: 3, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['1', '2', '3'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Building 4 (height 2) is shorter than 6: pop 3. Width 4 − 2 − 1 = 1. 6 × 1 = 6.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, to: 2, tone: 'purple', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill', level: 6 },
            ],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [
              { label: 'area', value: '6 × 1 = 6', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Height 2 is below 5 too: pop building 2. Width 4 − 1 − 1 = 2. 5 × 2 = 10. New best!',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 3, tone: 'orange', style: 'fill', level: 5 },
            ],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'area', value: '5 × 2 = 10', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Building 1 is only 1 tall — height 2 isn’t below that, so popping stops. Push 4.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['1', '4'] },
            board: [{ label: 'best', value: '10', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'flush',
      label: 'The pretend 0',
      title: 'A pretend 0 empties the stack',
      tone: 'purple',
      body: [
        'Building 5 just gets pushed. But then the walk is over, and buildings 1, 4, 5 are still waiting — their murals were never measured.',
        'So the code takes one extra step and pretends a [[purple|0-tall building]] stands at the end. It is shorter than everything, so it pops the whole stack.',
      ],
      note: 'That is why the loop runs to i ≤ len(heights), one past the last building.',
      scene: {
        kind: 'array',
        headline: 'Index 6 is the pretend 0-tall building',
        display: 'bars',
        rows: [{ values: cityWithEnd }],
        frames: [
          {
            hint: 'Building 5 (height 3) is taller than 2. Push 5.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 4, to: 5, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['1', '4', '5'] },
            board: [{ label: 'best', value: '10', tone: 'pink' }],
          },
          {
            hint: 'i = 6: past the end, so h = 0. 0 < 3: pop 5. Width 6 − 4 − 1 = 1. 3 × 1 = 3.',
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 4, tone: 'purple', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill', level: 3 },
            ],
            strip: { label: 'stack', items: ['1', '4'] },
            board: [
              { label: 'area', value: '3 × 1 = 3', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: '0 < 2: pop 4. Width 6 − 1 − 1 = 4. 2 × 4 = 8 — not better than 10.',
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 5, tone: 'orange', style: 'fill', level: 2 },
            ],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'area', value: '2 × 4 = 8', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: '0 < 1: pop 1. The stack is empty → width = i = 6. 1 × 6 = 6.',
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 5, tone: 'orange', style: 'fill', level: 1 }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'area', value: '1 × 6 = 6', tone: 'orange' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'Push 6, and the loop ends. Every building’s mural has been measured.',
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            strip: { label: 'stack', items: ['6'] },
            board: [{ label: 'best', value: '10', tone: 'pink' }],
            say: { text: 'return 10', tone: 'pink' },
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
        'The biggest mural covers buildings 2 and 3, five blocks high: 5 × 2 = [[pink|10]].',
        'Six murals were measured — one per building, each as wide as it could go.',
      ],
      note: 'Answer: 10.',
      scene: {
        kind: 'array',
        headline: 'Buildings 2–3, five high',
        display: 'bars',
        rows: [{ values: city }],
        frames: [
          {
            hint: 'Height 5 (the shorter of 5 and 6) × width 2 = 10.',
            marks: [{ from: 2, to: 3, tone: 'pink', style: 'fill', level: 5 }],
            board: [{ label: 'answer', value: '5 × 2 = 10', tone: 'pink' }],
            say: { text: 'the biggest mural ✓', tone: 'green' },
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
        'stack is the line of waiting buildings. The inner loop is the popping; the width line is “from after the one below to before the newcomer”.',
      ],
      note: 'Every building is pushed once and popped once.',
      scene: {
        kind: 'code',
        code: 'func maxRectangleInHistogram(heights []int) int {\n\tstack := []int{}\n\tbest := 0\n\tfor i := 0; i <= len(heights); i++ {\n\t\th := 0\n\t\tif i < len(heights) {\n\t\t\th = heights[i]\n\t\t}\n\t\tfor len(stack) > 0 && h < heights[stack[len(stack)-1]] {\n\t\t\ttop := stack[len(stack)-1]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\twidth := i\n\t\t\tif len(stack) > 0 {\n\t\t\t\twidth = i - stack[len(stack)-1] - 1\n\t\t\t}\n\t\t\tif heights[top]*width > best {\n\t\t\t\tbest = heights[top] * width\n\t\t\t}\n\t\t}\n\t\tstack = append(stack, i)\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'stack := []int{}',
            note: 'waiting buildings, heights rising',
            tone: 'purple',
            role: 'setup',
            why: 'Buildings wait here until a shorter one ends their mural; they hold numbers, so widths can be measured.',
          },
          {
            match: 'best := 0',
            note: 'biggest mural so far',
            tone: 'pink',
            role: 'setup',
            why: 'No mural measured yet.',
          },
          {
            match: 'i <= len(heights)',
            note: 'one step past the end…',
            tone: 'blue',
            role: 'loop',
            why: 'The extra step makes sure every building still waiting gets measured.',
          },
          {
            match: 'h := 0',
            note: '…where a pretend 0-tall building stands',
            tone: 'blue',
            role: 'setup',
            why: 'A 0 is shorter than everything, so at the end it pops the whole stack.',
          },
          {
            match: 'if i < len(heights)',
            note: 'a real building?',
            tone: 'blue',
            role: 'guard',
            why: 'Only steps inside the city read a real height.',
          },
          {
            match: 'h = heights[i]',
            note: 'the newcomer’s height',
            tone: 'blue',
            role: 'lookup',
            why: 'Use the real roof height for buildings 0 to 5.',
          },
          {
            match: 'h < heights[stack',
            note: 'newcomer shorter than the top?',
            tone: 'orange',
            role: 'loop',
            why: 'A shorter newcomer stops the top building’s mural from stretching right.',
          },
          {
            match: 'top := stack',
            note: 'the top building: its mural ends here',
            tone: 'orange',
            role: 'lookup',
            why: 'The top building is the one whose mural is now finished.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'take it off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Once measured, the building never waits again.',
          },
          {
            match: 'width := i',
            note: 'empty stack: mural reaches the left edge',
            tone: 'orange',
            role: 'setup',
            why: 'No shorter building to the left means the mural runs all the way from slot 0.',
          },
          {
            match: 'if len(stack) > 0',
            note: 'someone still below?',
            tone: 'orange',
            role: 'branch',
            why: 'The building under it is the nearest shorter one on the left — the mural’s left wall.',
          },
          {
            match: 'width = i - stack',
            note: 'someone below: start just after them',
            tone: 'orange',
            role: 'update',
            why: 'Building 3 (6 tall) popped at i = 4 sits above building 2, so its width is 1.',
          },
          {
            match: 'heights[top]*width > best',
            note: 'bigger mural? new best',
            tone: 'pink',
            role: 'compare',
            why: 'Each popped building’s mural is as wide as it can go, so it is a fair candidate.',
          },
          {
            match: 'best = heights[top] * width',
            note: 'remember the area',
            tone: 'pink',
            role: 'update',
            why: 'Building 2 popped at i = 4 gives 5 × 2 = 10.',
          },
          {
            match: 'stack = append(stack, i)',
            note: 'the newcomer waits on the stack',
            tone: 'purple',
            role: 'push',
            why: 'After the pops, everything below is shorter, so the stack still rises.',
          },
          {
            match: 'return best',
            note: 'the biggest mural',
            tone: 'pink',
            role: 'result',
            why: 'Buildings 2–3, five high: 10.',
          },
        ],
        cost: {
          time: 'each building pushed once, popped once → O(n)',
          space: 'the stack can hold every building → O(n)',
        },
      },
    },
  ],
};

export default spec;
