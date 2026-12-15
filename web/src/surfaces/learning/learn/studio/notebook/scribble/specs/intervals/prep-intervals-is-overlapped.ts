import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: rug A p1 (0,0) – p2 (4,3), rug B q1 (2,1) – q2 (6,5) → true.
 * Trace from the catalog solution:
 *   x: min(4, 6) = 4 > max(0, 2) = 2 → true
 *   y: min(3, 5) = 3 > max(0, 1) = 1 → true          → overlapped
 * Touching case: B moved to (4,0) – (6,2):
 *   x: min(4, 6) = 4 > max(0, 4) = 4 → false          → not overlapped (y: 2 > 0 true)
 * Cross case: A (0,1) – (6,3), B (2,0) – (4,5):
 *   x: min(6, 4) = 4 > max(0, 2) = 2 → true; y: min(3, 5) = 3 > max(1, 0) = 1 → true
 *   No corner of either rug lies inside the other, yet they overlap.
 * Floor grid: column c is the tile from x = c to c + 1; row r is the tile from
 * y = 4 − r to 5 − r (row 0 is the top). A cell says which rug covers it.
 */

const cols = ['0-1', '1-2', '2-3', '3-4', '4-5', '5-6'];
const rows = ['4-5', '3-4', '2-3', '1-2', '0-1'];

const main: SpecCell[][] = [
  ['', '', 'B', 'B', 'B', 'B'],
  ['', '', 'B', 'B', 'B', 'B'],
  ['A', 'A', 'AB', 'AB', 'B', 'B'],
  ['A', 'A', 'AB', 'AB', 'B', 'B'],
  ['A', 'A', 'A', 'A', '', ''],
];

const touch: SpecCell[][] = [
  ['', '', '', '', '', ''],
  ['', '', '', '', '', ''],
  ['A', 'A', 'A', 'A', '', ''],
  ['A', 'A', 'A', 'A', 'B', 'B'],
  ['A', 'A', 'A', 'A', 'B', 'B'],
];

const cross: SpecCell[][] = [
  ['', '', 'B', 'B', '', ''],
  ['', '', 'B', 'B', '', ''],
  ['A', 'A', 'AB', 'AB', 'A', 'A'],
  ['A', 'A', 'AB', 'AB', 'A', 'A'],
  ['', '', 'B', 'B', '', ''],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const rug = (r: number, r2: number, c: number, c2: number, tone: Mark['tone']): Mark => ({
  r,
  r2,
  c,
  c2,
  tone,
  style: 'fill',
});

const floor = (headline: string, cells: SpecCell[][], frames: GridFrame[]): GridScene => ({
  kind: 'grid',
  headline,
  rowLabels: rows,
  colLabels: cols,
  cells,
  frames,
});

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-is-overlapped',
  title: 'How Is Overlapped works',
  kicker: 'Two rugs on a tiled floor, and the shadows they cast on two walls',
  steps: [
    {
      id: 'story',
      label: 'Two rugs',
      title: 'Do the two rugs overlap?',
      tone: 'teal',
      body: [
        'Two straight rugs lie on a tiled floor. [[blue|Rug A]] runs from corner (0, 0) to corner (4, 3). [[orange|Rug B]] runs from (2, 1) to (6, 5).',
        'Does some patch of floor lie under **both** rugs? Rugs that only touch along an edge or at a corner do not count.',
      ],
      note: 'Each rug is given by its bottom-left and its top-right corner. The sides always run along the tiles.',
      scene: {
        kind: 'story',
        headline: 'Is any floor under both rugs?',
        props: [
          { icon: 'map', label: 'Rug A', sub: '(0,0) to (4,3)', tone: 'blue' },
          { icon: 'map', label: 'Rug B', sub: '(2,1) to (6,5)', tone: 'orange' },
          { icon: 'magnifier', label: 'Shared patch?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Just touching an edge is not overlapping.',
      },
    },
    {
      id: 'ideas',
      label: 'Obvious ideas',
      title: 'Count tiles, or hunt for corners?',
      tone: 'pink',
      body: [
        'Idea one: check every floor tile and ask "is it under both?". That works, but a floor with corners like (0, 0) and (900000, 700000) has far too many tiles.',
        'Idea two: "is a corner of one rug inside the other?". It looks smart, but two rugs laid in a **plus sign** overlap with no corner inside at all.',
      ],
      note: 'We want a test that is always right and takes the same tiny time for any size of rug.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to test the rugs',
        cards: [
          {
            title: 'Every tile',
            lines: ['ask each tile', 'huge floors =', 'millions of tiles'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Corner in?',
            lines: ['look for a corner', 'of B inside A', 'fooled by a +'],
            value: 'wrong',
            tone: 'orange',
            icon: 'flag',
          },
          {
            title: 'Two shadows',
            lines: ['one side-to-side', 'one up-and-down', 'both must overlap'],
            value: '2 tests',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'shadows',
      label: 'Two shadows',
      title: 'Squash each rug onto a line',
      tone: 'orange',
      body: [
        'Shine a lamp straight down: each rug throws a shadow on the [[teal|x line]] (side to side). Shine one from the side: shadows on the [[purple|y line]] (up and down).',
        'Two shadows on one line share a stretch when the **smaller right end** is past the **bigger left end**. The rugs overlap only if that happens on both lines.',
      ],
      note: 'Shared length = min(right ends) − max(left ends). It must be more than 0, so touching (length 0) fails.',
      scene: {
        kind: 'grid',
        headline: 'Each rug becomes two short bars',
        rowLabels: ['A x', 'B x', 'A y', 'B y'],
        colLabels: cols,
        cells: [
          ['A', 'A', 'A', 'A', '', ''],
          ['', '', 'B', 'B', 'B', 'B'],
          ['A', 'A', 'A', '', '', ''],
          ['', 'B', 'B', 'B', 'B', ''],
        ],
        gaps: { rows: [1] },
        frames: [
          {
            hint: 'Top pair: the x shadows (A: 0 to 4, B: 2 to 6). Bottom pair: y (A: 0 to 3, B: 1 to 5).',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, c2: 5, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, c2: 4, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'x line: smaller right end is 4, bigger left end is 2. 4 > 2, so they share 2 to 4.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, c2: 5, tone: 'orange', style: 'fill' },
              { r: 0, r2: 1, c: 2, c2: 3, tone: 'green', style: 'ring' },
              { r: 2, r2: 3, c: 0, c2: 4, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'min right', value: 'min(4, 6) = 4', tone: 'teal' },
              { label: 'max left', value: 'max(0, 2) = 2', tone: 'teal' },
              { label: 'x', value: '4 > 2 ✓', tone: 'green' },
            ],
          },
          {
            hint: 'y line: smaller top is 3, bigger bottom is 1. 3 > 1, so they share 1 to 3.',
            marks: [
              { r: 0, r2: 1, c: 0, c2: 5, tone: 'faint', style: 'fill' },
              { r: 2, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, c2: 4, tone: 'orange', style: 'fill' },
              { r: 2, r2: 3, c: 1, c2: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'min top', value: 'min(3, 5) = 3', tone: 'purple' },
              { label: 'max bottom', value: 'max(0, 1) = 1', tone: 'purple' },
              { label: 'y', value: '3 > 1 ✓', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'floor',
      label: 'Back on the floor',
      title: 'Both shadows overlap: the rugs do too',
      tone: 'green',
      body: [
        'Put the two shared stretches together: x from 2 to 4 and y from 1 to 3. That is a real patch of floor, and it sits under [[green|both rugs]].',
      ],
      note: 'The tiles marked AB are the shared patch: 2 wide and 2 tall.',
      scene: floor('The x stretch × the y stretch', main, [
        {
          hint: 'Start: rug A (blue) and rug B (orange) on the floor tiles.',
          marks: [rug(2, 4, 0, 3, 'blue'), rug(0, 3, 2, 5, 'orange')],
        },
        {
          hint: 'The x test kept x from 2 to 4: the two middle columns.',
          marks: [
            rug(2, 4, 0, 3, 'blue'),
            rug(0, 3, 2, 5, 'orange'),
            { r: 0, r2: 4, c: 2, c2: 3, tone: 'teal', style: 'ring' },
          ],
          board: [{ label: 'x', value: '4 > 2 ✓', tone: 'green' }],
        },
        {
          hint: 'The y test kept y from 1 to 3. Where the two strips cross: the AB patch.',
          marks: [
            rug(2, 4, 0, 3, 'blue'),
            rug(0, 3, 2, 5, 'orange'),
            { r: 0, r2: 4, c: 2, c2: 3, tone: 'teal', style: 'ring' },
            { r: 2, r2: 3, c: 0, c2: 5, tone: 'purple', style: 'ring' },
            { r: 2, r2: 3, c: 2, c2: 3, tone: 'green', style: 'done' },
          ],
          board: [
            { label: 'x', value: '4 > 2 ✓', tone: 'green' },
            { label: 'y', value: '3 > 1 ✓', tone: 'green' },
            { label: 'answer', value: 'true', tone: 'pink' },
          ],
          say: { text: 'both tests pass: the rugs overlap', tone: 'green' },
        },
      ]),
    },
    {
      id: 'touch',
      label: 'Just touching',
      title: 'Slide B over: the edges only touch',
      tone: 'red',
      body: [
        'Now move rug B to (4, 0) – (6, 2). It ends up right next to A, sharing just the line x = 4.',
        'On the x line the smaller right end is 4 and the bigger left end is also 4. [[red|4 > 4 is false]], so the answer is false at once.',
      ],
      note: 'The y test (2 > 0) would pass, but both must pass. The strict > is what throws out touching rugs.',
      scene: floor('B now starts where A ends', touch, [
        {
          hint: 'Start: rug A as before, rug B moved to (4, 0) – (6, 2).',
          fresh: true,
          marks: [rug(2, 4, 0, 3, 'blue'), rug(3, 4, 4, 5, 'orange')],
        },
        {
          hint: 'x: min(4, 6) = 4, max(0, 4) = 4. A shared stretch of length 0: no patch.',
          marks: [
            rug(2, 4, 0, 3, 'blue'),
            rug(3, 4, 4, 5, 'orange'),
            { r: 3, r2: 4, c: 3, c2: 4, tone: 'red', style: 'ring' },
          ],
          board: [
            { label: 'min right', value: 'min(4,6) = 4', tone: 'teal' },
            { label: 'max left', value: 'max(0,4) = 4', tone: 'teal' },
            { label: 'x', value: '4 > 4 ✗', tone: 'red' },
          ],
          say: { text: 'x fails → false: touching does not count', tone: 'red' },
        },
      ]),
    },
    {
      id: 'plus',
      label: 'The plus sign',
      title: 'The plus sign that fools corners',
      tone: 'purple',
      body: [
        'Lay a wide rug A (0, 1) – (6, 3) across a tall rug B (2, 0) – (4, 5). No corner of either rug is inside the other, yet they clearly overlap.',
        'The shadows still get it right: x gives 4 > 2 and y gives 3 > 1, so the answer is [[green|true]].',
      ],
      note: 'The shadow test never looks at corners, so the shape of the crossing cannot fool it.',
      scene: floor('No corner inside, still overlapping', cross, [
        {
          hint: 'Start: the wide rug A and the tall rug B make a plus sign.',
          fresh: true,
          marks: [rug(2, 3, 0, 5, 'blue'), rug(0, 4, 2, 3, 'orange')],
        },
        {
          hint: 'x: min(6, 4) = 4 > max(0, 2) = 2. y: min(3, 5) = 3 > max(1, 0) = 1. Both pass.',
          marks: [
            rug(2, 3, 0, 5, 'blue'),
            rug(0, 4, 2, 3, 'orange'),
            { r: 2, r2: 3, c: 2, c2: 3, tone: 'green', style: 'done' },
          ],
          board: [
            { label: 'x', value: '4 > 2 ✓', tone: 'green' },
            { label: 'y', value: '3 > 1 ✓', tone: 'green' },
            { label: 'answer', value: 'true', tone: 'pink' },
          ],
          say: { text: 'the middle AB patch is shared', tone: 'green' },
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two comparisons decide it',
      tone: 'pink',
      body: [
        'For our first two rugs: x passes (4 > 2) and y passes (3 > 1), so they [[green|overlap]]: the answer is **true**.',
        'Every pair of rugs needs only these two checks, however big the floor is.',
      ],
      note: 'Answer: true. The shared patch runs from (2, 1) to (4, 3).',
      scene: floor('Shared patch (2,1) to (4,3)', main, [
        {
          hint: 'The AB tiles are the patch under both rugs.',
          fresh: true,
          marks: [
            rug(2, 4, 0, 3, 'blue'),
            rug(0, 3, 2, 5, 'orange'),
            { r: 2, r2: 3, c: 2, c2: 3, tone: 'green', style: 'done' },
          ],
          board: [{ label: 'answer', value: 'true', tone: 'pink' }],
          say: { text: 'x overlaps and y overlaps ✓', tone: 'green' },
        },
      ]),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'p1, p2 are rug A’s bottom-left and top-right corners; q1, q2 are rug B’s. The first line is the x shadow test, the second the y shadow test.',
      ],
      note: '&& means both must pass: if x fails, Go does not even check y.',
      scene: {
        kind: 'code',
        code: 'type Point struct {\n\tX int\n\tY int\n}\n\nfunc isOverlapped(p1, p2, q1, q2 Point) bool {\n\treturn min(p2.X, q2.X) > max(p1.X, q1.X) &&\n\t\tmin(p2.Y, q2.Y) > max(p1.Y, q1.Y)\n}\n',
        notes: [
          {
            match: 'func isOverlapped',
            note: 'A = p1..p2, B = q1..q2',
            tone: 'purple',
            role: 'setup',
            why: 'Each rug is given by two opposite corners: bottom-left and top-right.',
          },
          {
            match: 'min(p2.X, q2.X) > max(p1.X, q1.X)',
            note: 'x: min right > max left',
            tone: 'teal',
            role: 'compare',
            why: 'On the x line: 4 > 2, so the shadows share a stretch. Strictly bigger, so rugs that only touch don’t count.',
          },
          {
            match: 'min(p2.Y, q2.Y) > max(p1.Y, q1.Y)',
            note: 'y: min top > max bottom',
            tone: 'purple',
            role: 'result',
            why: 'On the y line: 3 > 1. Both shadows overlap, so a real patch lies under both rugs: [[green|true]].',
          },
        ],
        cost: {
          time: 'two mins, two maxes, two compares → O(1)',
          space: 'nothing stored → O(1)',
        },
      },
    },
  ],
};

export default spec;
