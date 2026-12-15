import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: matrix
 *   1 0 1 0 0
 *   1 0 1 1 1
 *   1 1 1 1 1
 *   1 0 0 1 0
 * → 6 (rows 1–2, columns 2–4). Row 2's towers are 3 1 3 2 2.
 */

const sheet = [
  [1, 0, 1, 0, 0],
  [1, 0, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [1, 0, 0, 1, 0],
];

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const popped: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 1, tone: 'red', style: 'cross' },
  { r: 0, c: 3, c2: 4, tone: 'red', style: 'cross' },
  { r: 1, c: 1, tone: 'red', style: 'cross' },
  { r: 3, c: 1, c2: 2, tone: 'red', style: 'cross' },
  { r: 3, c: 4, tone: 'red', style: 'cross' },
];

/* Row 2's towers plus the extra 0 the code appends. */
const skyline = [3, 1, 3, 2, 2, 0];

const spec: ScribbleSpec = {
  itemId: 'imp-70-maximal-rectangle',
  title: 'How Maximal Rectangle works',
  kicker: 'A half-popped sheet of bubble wrap and the biggest patch still full',
  steps: [
    {
      id: 'story',
      label: 'Bubble wrap',
      title: 'The biggest unpopped patch',
      tone: 'teal',
      body: [
        'Someone has been popping a sheet of [[blue|bubble wrap]]: 4 rows of 5 bubbles. A **1** is a bubble that is still full; a **0** has been [[red|popped]].',
        'You want to cut out the biggest **rectangle** with no popped bubbles, to wrap a present. How many bubbles can it hold?',
      ],
      note: 'Any rectangle shape counts: tall, wide or square.',
      scene: {
        kind: 'story',
        headline: 'Biggest rectangle of full bubbles?',
        props: [
          { icon: 'map', label: 'Bubble sheet', sub: '4 × 5 bubbles', tone: 'blue' },
          { icon: 'bomb', label: 'Popped = 0', sub: 'can’t use these', tone: 'red' },
          { icon: 'gift', label: 'Rectangle', sub: 'as big as it gets', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the bubbles inside it: that’s the area.',
      },
    },
    {
      id: 'check-all',
      label: 'Check them all?',
      title: 'Check every rectangle?',
      tone: 'pink',
      body: [
        'The obvious way: try every rectangle on the sheet and look inside each one for a popped bubble. Even this small sheet has [[red|150]] rectangles.',
        'The smart way: think about one row at a time, and the [[green|towers]] of full bubbles standing on it.',
      ],
      note: 'A 100 × 100 sheet has over 25 million rectangles — each checked bubble by bubble.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search',
        cards: [
          {
            title: 'Check them all',
            lines: ['every top-left corner', 'every bottom-right corner', 'scan inside for pops'],
            value: '150 tries',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Build towers',
            lines: ['one row at a time', 'towers of full bubbles', 'one sweep per row'],
            value: '4 sweeps',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'towers',
      label: 'Towers',
      title: 'Every row is a skyline',
      tone: 'blue',
      body: [
        'Stand on one row and look up. In each column, count the full bubbles in an unbroken line from this row upwards. That count is a [[blue|tower]].',
        'Every rectangle has a bottom row. So the biggest rectangle is the biggest one that fits under the towers of **some** row.',
      ],
      note: 'A popped bubble on the row itself means a tower of 0.',
      scene: {
        kind: 'grid',
        headline: 'Row 2 as the floor: towers 3 1 3 2 2',
        ...labels,
        cells: sheet,
        frames: [
          {
            hint: 'The sheet. Red crosses are popped bubbles.',
            marks: popped,
          },
          {
            hint: 'Standing on row 2: towers of 3, 1, 3, 2 and 2 full bubbles.',
            marks: [
              ...popped,
              { r: 0, c: 0, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 3, r2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, r2: 2, tone: 'blue', style: 'fill' },
            ],
            say: { text: 'row 2 towers: 3 1 3 2 2', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'heights',
      label: 'Towers row by row',
      title: 'Update the towers row by row',
      tone: 'blue',
      body: [
        'Going down the sheet, a [[blue|full bubble]] adds 1 to its tower and a [[red|popped]] one knocks it down to 0. After each row, find the biggest rectangle under the towers.',
      ],
      note: 'Only one row of towers is kept — it is rewritten for every new row.',
      scene: {
        kind: 'array',
        headline: 'heights after each row',
        display: 'bars',
        rows: [{ label: 'heights', values: [0, 0, 0, 0, 0] }],
        frames: [
          {
            hint: 'Before any row, every tower is 0.',
            board: [{ label: 'best so far', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Row 0 (1 0 1 0 0): towers 1 0 1 0 0. Biggest rectangle: 1.',
            values: [[1, 0, 1, 0, 0]],
            marks: [{ from: 0, tone: 'pink', style: 'fill', level: 1 }],
            board: [
              { label: 'here', value: '1 × 1 = 1', tone: 'orange' },
              { label: 'best so far', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 1 (1 0 1 1 1): towers 2 0 2 1 1. Height 1 across 3 towers: 3.',
            values: [[2, 0, 2, 1, 1]],
            marks: [
              { from: 2, to: 4, tone: 'pink', style: 'fill', level: 1 },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'here', value: '1 × 3 = 3', tone: 'orange' },
              { label: 'best so far', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2 (1 1 1 1 1): towers 3 1 3 2 2. Height 2 across 3 towers: 6!',
            values: [[3, 1, 3, 2, 2]],
            marks: [
              { from: 2, to: 4, tone: 'pink', style: 'fill', level: 2 },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'here', value: '2 × 3 = 6', tone: 'orange' },
              { label: 'best so far', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3 (1 0 0 1 0): towers 4 0 0 3 0. Best here is 4 — not more than 6.',
            values: [[4, 0, 0, 3, 0]],
            marks: [{ from: 0, tone: 'pink', style: 'fill', level: 4 }],
            board: [
              { label: 'here', value: '4 × 1 = 4', tone: 'orange' },
              { label: 'best so far', value: '6', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'stretch',
      label: 'Stretch each tower',
      title: 'How wide can a tower stretch?',
      tone: 'orange',
      body: [
        'Under a skyline, take any tower. The best rectangle exactly that tall stretches **left and right** until it bumps into a **shorter** tower.',
        'Do that for every tower and keep the biggest. The trick is finding those walls fast.',
      ],
      note: 'rectangle = tower height × width between the shorter towers',
      scene: {
        kind: 'array',
        headline: 'Row 2’s towers: 3 1 3 2 2',
        display: 'bars',
        rows: [{ values: [3, 1, 3, 2, 2] }],
        frames: [
          {
            hint: 'The tower at index 3 (height 2) stretches over indexes 2 to 4: 2 × 3 = 6.',
            pointers: [{ at: 3, label: 'h=2', tone: 'orange' }],
            marks: [
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'fill', level: 2 },
              { from: 1, tone: 'blue', style: 'fill' },
            ],
            say: { text: 'stopped by the shorter 1 on the left', tone: 'blue' },
          },
          {
            hint: 'The tower at index 1 (height 1) is the shortest: it stretches all 5 wide → 5.',
            pointers: [{ at: 1, label: 'h=1', tone: 'orange' }],
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'bracket' },
              { from: 0, to: 4, tone: 'orange', style: 'fill', level: 1 },
            ],
            say: { text: '1 × 5 = 5', tone: 'orange' },
          },
          {
            hint: 'The tower at index 0 (height 3) can’t stretch at all: 3 × 1 = 3.',
            pointers: [{ at: 0, label: 'h=3', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'fill', level: 3 },
              { from: 1, tone: 'blue', style: 'fill' },
            ],
            say: { text: 'the 1 next door is a wall', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'stack',
      label: 'The stack',
      title: 'A stack finds the walls',
      tone: 'purple',
      body: [
        'Walk the towers left to right with a [[purple|stack]]: a pile of tower indexes whose heights never go **down**. The code adds a 0 at the end so every tower gets measured.',
        'When a shorter tower arrives, taller ones pop off the pile and get [[orange|measured]]. The new tower [[green|i]] is the right wall; the tower left under it on the pile is the [[blue|left wall]].',
      ],
      note: 'An empty pile means the tower stretches all the way to the left edge.',
      scene: {
        kind: 'array',
        headline: 'Row 2, with the extra 0 at the end',
        display: 'bars',
        rows: [{ values: skyline }],
        frames: [
          {
            hint: 'i = 0 (height 3): the pile is empty — push 0.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ from: 0, tone: 'purple', style: 'fill' }],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'best', value: '0', tone: 'pink' }],
          },
          {
            hint: 'i = 1 (height 1) is shorter: pop 0. Pile empty → width 1, area 3 × 1 = 3. Push 1.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill', level: 3 },
              { from: 0, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'area', value: '3 × 1 = 3', tone: 'orange' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 2 (height 3) is taller than the top: just push 2.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'i = 3 (height 2) is shorter: pop 2. Walls at 1 and 3 → width 1, area 3. Push 3.',
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill', level: 3 },
              { from: 2, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['1', '3'] },
            board: [
              { label: 'area', value: '3 × 1 = 3', tone: 'orange' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 4 (height 2) is not shorter than the top (2): push 4.',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, tone: 'purple', style: 'fill' },
              { from: 3, to: 4, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['1', '3', '4'] },
            board: [{ label: 'best', value: '3', tone: 'pink' }],
          },
          {
            hint: 'i = 5, the extra 0: pop 4. Walls at 3 and 5 → width 1, area 2 × 1 = 2.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill', level: 2 },
              { from: 4, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['1', '3'] },
            board: [
              { label: 'area', value: '2 × 1 = 2', tone: 'orange' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 3. Walls at 1 and 5 → width 3, area 2 × 3 = 6. New best!',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'pink', style: 'fill', level: 2 },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'area', value: '2 × 3 = 6', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Pop 1. Pile empty → width 5, area 1 × 5 = 5. Push 5. Best stays 6.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'bracket' },
              { from: 0, to: 4, tone: 'orange', style: 'fill', level: 1 },
            ],
            strip: { label: 'stack', items: ['5'] },
            board: [
              { label: 'area', value: '1 × 5 = 5', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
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
        'The best of all four rows was [[pink|6]], found on row 2: towers of height 2 across columns 2 to 4.',
        'On the sheet, that is rows 1–2 and columns 2–4: six full bubbles, no pops.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'grid',
        headline: 'A 2 × 3 patch of full bubbles',
        ...labels,
        cells: sheet,
        frames: [
          {
            hint: 'Rows 1–2, columns 2–4: 2 tall × 3 wide = 6 bubbles.',
            marks: [
              ...popped,
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, r2: 2, c2: 4, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '2 × 3 = 6', tone: 'pink' }],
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
        'The first function updates the towers row by row. The second one is the stack walk you just played, run once per row.',
      ],
      note: 'Each tower is pushed and popped at most once per row.',
      scene: {
        kind: 'code',
        code: "func maxRectangleSumInMatrix(matrix [][]byte) int {\n\tif len(matrix) == 0 {\n\t\treturn 0\n\t}\n\tm, n := len(matrix), len(matrix[0])\n\theights := make([]int, n)\n\tres := 0\n\tfor r := 0; r < m; r++ {\n\t\tfor c := 0; c < n; c++ {\n\t\t\tif matrix[r][c] == '1' {\n\t\t\t\theights[c]++\n\t\t\t} else {\n\t\t\t\theights[c] = 0\n\t\t\t}\n\t\t}\n\t\tres = max(res, btMaxRectHistogram(heights))\n\t}\n\treturn res\n}\n\nfunc btMaxRectHistogram(heights []int) int {\n\tstack := []int{}\n\tres := 0\n\theights = append(heights, 0)\n\tfor i, h := range heights {\n\t\tfor len(stack) > 0 && heights[stack[len(stack)-1]] > h {\n\t\t\theight := heights[stack[len(stack)-1]]\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\twidth := i\n\t\t\tif len(stack) > 0 {\n\t\t\t\twidth = i - stack[len(stack)-1] - 1\n\t\t\t}\n\t\t\tres = max(res, height*width)\n\t\t}\n\t\tstack = append(stack, i)\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'if len(matrix) == 0',
            note: 'no sheet at all?',
            tone: 'red',
            role: 'guard',
            why: 'With no rows there are no bubbles, and matrix[0] would crash.',
          },
          {
            match: 'return 0',
            note: 'no bubbles, no rectangle',
            tone: 'red',
            role: 'result',
            why: 'An empty sheet holds a rectangle of 0 bubbles.',
          },
          {
            match: 'm, n := len(matrix)',
            note: '4 rows of 5 bubbles',
            tone: 'teal',
            role: 'setup',
            why: 'Rows are walked top to bottom and each row has one tower per column.',
          },
          {
            match: 'heights := make',
            note: 'one tower per column',
            tone: 'blue',
            role: 'setup',
            why: 'Each column’s tower counts full bubbles in a line up from the current row.',
          },
          {
            match: 'res := 0',
            note: 'best rectangle so far',
            tone: 'pink',
            role: 'setup',
            why: 'The answer is the best rectangle over every row’s skyline.',
          },
          {
            match: 'for r := 0; r < m; r++ {',
            note: 'stand on each row in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Every rectangle has a bottom row, so trying each row as the bottom finds them all.',
          },
          {
            match: 'for c := 0; c < n; c++ {',
            note: 'update each column’s tower',
            tone: 'blue',
            role: 'loop',
            why: 'Every tower must be up to date before the skyline is measured.',
          },
          {
            match: "if matrix[r][c] == '1'",
            note: 'is this bubble still full?',
            tone: 'blue',
            role: 'branch',
            why: 'Only a full bubble can stand on top of the tower above it.',
          },
          {
            match: 'heights[c]++',
            note: 'full bubble: tower grows by 1',
            tone: 'blue',
            role: 'update',
            why: 'The unbroken line of full bubbles above gets one taller.',
          },
          {
            match: 'heights[c] = 0',
            note: 'popped: tower falls to 0',
            tone: 'red',
            role: 'store',
            why: 'A popped bubble breaks the line, so no rectangle can stand on it.',
          },
          {
            match: 'res = max(res, btMaxRect',
            note: 'best rectangle under this skyline',
            tone: 'pink',
            role: 'recurse',
            why: 'Row 2’s towers 3 1 3 2 2 hide the best rectangle: [[pink|6]].',
          },
          {
            match: 'return res',
            note: 'the biggest unpopped patch',
            tone: 'pink',
            role: 'result',
            why: 'The best over all four rows is [[pink|6]] bubbles.',
          },
          {
            match: 'stack := []int{}',
            note: 'the pile of tower indexes',
            tone: 'purple',
            role: 'setup',
            why: 'The pile keeps towers whose heights never go down, waiting for a shorter tower to end them.',
          },
          {
            match: 'res := 0',
            note: 'biggest rectangle in this skyline',
            tone: 'pink',
            role: 'setup',
            why: 'Each popped tower is measured and the biggest area is kept.',
          },
          {
            match: 'heights = append(heights, 0)',
            note: 'the extra 0 measures every tower',
            tone: 'orange',
            role: 'push',
            why: 'A last tower of height 0 is shorter than everything, so it pops the whole pile.',
          },
          {
            match: 'for i, h := range heights',
            note: 'walk the towers left to right',
            tone: 'purple',
            role: 'loop',
            why: 'Each tower is pushed once and popped once, so the walk stays fast.',
          },
          {
            match: 'for len(stack) > 0 &&',
            note: 'shorter tower: pop the taller ones',
            tone: 'orange',
            role: 'loop',
            why: 'A shorter tower is the right wall for every taller tower on the pile.',
          },
          {
            match: 'height := heights[stack',
            note: 'the popped tower’s height',
            tone: 'orange',
            role: 'lookup',
            why: 'The rectangle we measure is exactly as tall as this tower.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'take it off the pile',
            tone: 'orange',
            role: 'pop',
            why: 'Once its right wall is known, this tower is done.',
          },
          {
            match: 'width := i',
            note: 'empty pile: stretches to the left edge',
            tone: 'blue',
            role: 'setup',
            why: 'Nothing shorter is left of it, so it reaches all the way to column 0.',
          },
          {
            match: 'if len(stack) > 0',
            note: 'a shorter tower on its left?',
            tone: 'blue',
            role: 'branch',
            why: 'The tower below it on the pile is shorter, so it is the left wall.',
          },
          {
            match: 'width = i - stack',
            note: 'walls: new tower and the pile’s top',
            tone: 'blue',
            role: 'update',
            why: 'The rectangle fits between the two walls, not including them.',
          },
          {
            match: 'res = max(res, height*width)',
            note: 'area = height × width',
            tone: 'pink',
            role: 'update',
            why: 'Height 2 across columns 2–4 gives 2 × 3 = [[pink|6]].',
          },
          {
            match: 'stack = append(stack, i)',
            note: 'push: heights on the pile never drop',
            tone: 'purple',
            role: 'push',
            why: 'All taller towers are gone, so this one joins the pile in rising order.',
          },
          {
            match: 'return res',
            note: 'biggest area under this skyline',
            tone: 'pink',
            role: 'result',
            why: 'The caller compares this skyline’s best with the other rows’.',
          },
        ],
        cost: {
          time: 'each row: update towers + one stack walk → O(m × n)',
          space: 'one row of towers + the stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
