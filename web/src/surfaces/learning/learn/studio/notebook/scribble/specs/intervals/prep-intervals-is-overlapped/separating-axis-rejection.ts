import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: rug A p1 (0,0) – p2 (4,3), rug B q1 (2,1) – q2 (6,5) → true.
 * Instrumented variant (four "is there a gap?" checks):
 *   A left of B: p2.X 4 ≤ q1.X 2? no · B left of A: q2.X 6 ≤ p1.X 0? no → separatedHorizontally false
 *   A below B:   p2.Y 3 ≤ q1.Y 1? no · B below A: q2.Y 5 ≤ p1.Y 0? no → separatedVertically false
 *   return !false && !false → true
 * Touching case: B moved to (4,0) – (6,2):
 *   A left of B: 4 ≤ 4? yes → separatedHorizontally true (Go's || skips the second check)
 *   y: 3 ≤ 0? no · 2 ≤ 0? no → separatedVertically false → return false
 * Plus case: A (0,1) – (6,3), B (2,0) – (4,5):
 *   6 ≤ 2? no · 4 ≤ 0? no · 3 ≤ 0? no · 5 ≤ 1? no → no gap → true
 * Floor grid as in the reference: column c is the tile from x = c to c + 1;
 * row r is the tile from y = 4 − r to 5 − r (row 0 is the top).
 * Zone grid (key idea): A in the middle 3 × 3, the outer ring is where B can
 * lie without touching A's inside.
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

const zones: SpecCell[][] = [
  ['', '', '', '', ''],
  ['', 'A', 'A', 'A', ''],
  ['', 'A', 'A', 'A', ''],
  ['', 'A', 'A', 'A', ''],
  ['', '', '', '', ''],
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
const ring = (r: number, r2: number, c: number, c2: number, tone: Mark['tone']): Mark => ({
  r,
  r2,
  c,
  c2,
  tone,
  style: 'ring',
});

const floor = (headline: string, cells: SpecCell[][], frames: GridFrame[]): GridScene => ({
  kind: 'grid',
  headline,
  rowLabels: rows,
  colLabels: cols,
  cells,
  frames,
});

const rugA = rug(2, 4, 0, 3, 'blue');
const rugB = rug(0, 3, 2, 5, 'orange');
const middleA = rug(1, 3, 1, 3, 'blue');

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-is-overlapped',
  solution: {
    approachId: 'separating-axis-rejection',
    label: 'Separating-axis rejection',
    file: 'variants/separating-axis.go',
  },
  title: 'Is Overlapped by hunting for a gap',
  kicker: 'Two rugs overlap unless one lies wholly to one side of the other',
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
        footer: 'This time: look for a gap between the two rugs.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Shared stretch, or a gap?',
      tone: 'pink',
      body: [
        'The main way squashes each rug onto two lines and checks that the two shadows share a stretch on **both** lines: min right end > max left end.',
        'This way asks the opposite question: is there a [[orange|gap]]? If one rug lies wholly left of, right of, above or below the other, they cannot overlap. No gap anywhere means they [[green|must overlap]].',
      ],
      note: 'Both make a few fixed comparisons and keep no lists, so both are O(1). It is the same test turned inside out.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test the rugs',
        cards: [
          {
            title: 'Two shadows',
            lines: ['shadows on x and on y', 'min right > max left', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Look for a gap',
            lines: ['wholly left? right?', 'wholly below? above?', 'any gap → no overlap'],
            value: 'O(1)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the gap hunt.',
      },
    },
    {
      id: 'four-gaps',
      label: 'Four ways apart',
      title: 'Four ways for rug B to miss rug A',
      tone: 'orange',
      body: [
        'Put rug A in the middle. Rug B shares no floor with it only if B sits wholly in one of four zones: [[orange|left]], right, below or above A.',
        'Each zone is one comparison of two edges. Anywhere else, B must cover some of A.',
      ],
      note: 'The tests use ≤, not <. A rug that ends exactly where the other starts is in the zone, so touching rugs count as apart.',
      scene: {
        kind: 'grid',
        headline: 'The four zones around rug A',
        cells: zones,
        frames: [
          {
            hint: 'Rug A fills the middle. Where can rug B lie and share no floor with it?',
            marks: [middleA],
          },
          {
            hint: 'Wholly left of A: B’s right edge is at or before A’s left edge.',
            marks: [middleA, rug(0, 4, 0, 0, 'orange')],
            board: [{ label: 'B left of A', value: 'q2.X ≤ p1.X', tone: 'orange' }],
          },
          {
            hint: 'Wholly right of A: A’s right edge is at or before B’s left edge.',
            marks: [middleA, rug(0, 4, 4, 4, 'orange')],
            board: [{ label: 'A left of B', value: 'p2.X ≤ q1.X', tone: 'orange' }],
          },
          {
            hint: 'Wholly below A: B’s top edge is at or below A’s bottom edge.',
            marks: [middleA, rug(4, 4, 0, 4, 'purple')],
            board: [{ label: 'B below A', value: 'q2.Y ≤ p1.Y', tone: 'purple' }],
          },
          {
            hint: 'Wholly above A: A’s top edge is at or below B’s bottom edge.',
            marks: [middleA, rug(0, 0, 0, 4, 'purple')],
            board: [{ label: 'A below B', value: 'p2.Y ≤ q1.Y', tone: 'purple' }],
          },
          {
            hint: 'Left or right is a gap in x. Below or above is a gap in y. One gap is enough.',
            marks: [
              rug(1, 3, 0, 0, 'orange'),
              rug(1, 3, 4, 4, 'orange'),
              rug(0, 0, 0, 4, 'purple'),
              rug(4, 4, 0, 4, 'purple'),
              middleA,
            ],
            board: [
              { label: 'apart in x', value: 'left or right', tone: 'orange' },
              { label: 'apart in y', value: 'below or above', tone: 'purple' },
            ],
            say: { text: 'no gap in x and no gap in y → overlap', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Hunt for a gap',
      title: 'Check our two rugs for a gap',
      tone: 'green',
      body: [
        'First the two side-to-side checks, then the two up-and-down checks. Each one compares the [[blue|edge of A]] with the [[orange|edge of B]] that would have to pass it.',
      ],
      note: 'Rings mark the two edges being compared in each check.',
      scene: floor('Is one rug wholly on one side?', main, [
        {
          hint: 'Start: rug A (blue) and rug B (orange) on the floor tiles.',
          marks: [rugA, rugB],
        },
        {
          hint: 'Is A wholly left of B? A ends at x = 4, B starts at x = 2. 4 ≤ 2? No.',
          marks: [rugA, rugB, ring(2, 4, 3, 3, 'blue'), ring(0, 3, 2, 2, 'orange')],
          board: [{ label: 'A left of B', value: '4 ≤ 2? no', tone: 'teal' }],
        },
        {
          hint: 'Is B wholly left of A? B ends at x = 6, A starts at x = 0. 6 ≤ 0? No.',
          marks: [rugA, rugB, ring(0, 3, 5, 5, 'orange'), ring(2, 4, 0, 0, 'blue')],
          board: [
            { label: 'B left of A', value: '6 ≤ 0? no', tone: 'teal' },
            { label: 'apart in x', value: 'false', tone: 'green' },
          ],
        },
        {
          hint: 'Is A wholly below B? A’s top is y = 3, B’s bottom is y = 1. 3 ≤ 1? No.',
          marks: [rugA, rugB, ring(2, 2, 0, 3, 'blue'), ring(3, 3, 2, 5, 'orange')],
          board: [
            { label: 'apart in x', value: 'false', tone: 'green' },
            { label: 'A below B', value: '3 ≤ 1? no', tone: 'purple' },
          ],
        },
        {
          hint: 'Is B wholly below A? B’s top is y = 5, A’s bottom is y = 0. 5 ≤ 0? No.',
          marks: [rugA, rugB, ring(0, 0, 2, 5, 'orange'), ring(4, 4, 0, 3, 'blue')],
          board: [
            { label: 'apart in x', value: 'false', tone: 'green' },
            { label: 'B below A', value: '5 ≤ 0? no', tone: 'purple' },
            { label: 'apart in y', value: 'false', tone: 'green' },
          ],
        },
        {
          hint: 'No gap side to side and no gap up and down, so the rugs share floor: true.',
          marks: [rugA, rugB, { r: 2, r2: 3, c: 2, c2: 3, tone: 'green', style: 'done' }],
          board: [
            { label: 'apart in x', value: 'false', tone: 'green' },
            { label: 'apart in y', value: 'false', tone: 'green' },
            { label: 'answer', value: 'true', tone: 'pink' },
          ],
          say: { text: 'not apart in x, not apart in y → overlap', tone: 'green' },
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
        'The very first check asks: does A end at or before B starts? 4 ≤ 4 is [[red|true]], so B is in the right-hand zone. One gap is enough: the answer is false.',
      ],
      note: 'Go stops an || line at the first true part, so "B left of A" is never even checked. The y line still runs, but it cannot save the overlap.',
      scene: floor('B now starts where A ends', touch, [
        {
          hint: 'Start: rug A as before, rug B moved to (4, 0) – (6, 2).',
          fresh: true,
          marks: [rugA, rug(3, 4, 4, 5, 'orange')],
        },
        {
          hint: 'Is A wholly left of B? A ends at x = 4 and B starts at x = 4. 4 ≤ 4? Yes!',
          marks: [
            rugA,
            rug(3, 4, 4, 5, 'orange'),
            ring(2, 4, 3, 3, 'blue'),
            ring(3, 4, 4, 4, 'red'),
          ],
          board: [
            { label: 'A left of B', value: '4 ≤ 4? yes', tone: 'red' },
            { label: 'apart in x', value: 'true', tone: 'red' },
          ],
          say: { text: 'touching counts as apart, thanks to ≤', tone: 'red' },
        },
        {
          hint: 'y: 3 ≤ 0? no, 2 ≤ 0? no, so not apart in y. But the x gap already decides it: false.',
          marks: [rugA, rug(3, 4, 4, 5, 'orange'), ring(2, 4, 3, 4, 'red')],
          board: [
            { label: 'apart in x', value: 'true', tone: 'red' },
            { label: 'apart in y', value: 'false', tone: 'purple' },
            { label: 'answer', value: 'false', tone: 'pink' },
          ],
          say: { text: 'one gap is enough → false', tone: 'red' },
        },
      ]),
    },
    {
      id: 'plus',
      label: 'The plus sign',
      title: 'The plus sign has no gap at all',
      tone: 'purple',
      body: [
        'Lay a wide rug A (0, 1) – (6, 3) across a tall rug B (2, 0) – (4, 5). No corner of either rug is inside the other, yet they clearly overlap.',
        'The gap hunt never looks at corners. All four checks say no, so the answer is [[green|true]].',
      ],
      note: 'B pokes out above and below A, but it is never wholly above or wholly below it.',
      scene: floor('No corner inside, still overlapping', cross, [
        {
          hint: 'Start: the wide rug A and the tall rug B make a plus sign.',
          fresh: true,
          marks: [rug(2, 3, 0, 5, 'blue'), rug(0, 4, 2, 3, 'orange')],
        },
        {
          hint: 'x: 6 ≤ 2? no, 4 ≤ 0? no. y: 3 ≤ 0? no, 5 ≤ 1? no. Not one gap: true.',
          marks: [
            rug(2, 3, 0, 5, 'blue'),
            rug(0, 4, 2, 3, 'orange'),
            { r: 2, r2: 3, c: 2, c2: 3, tone: 'green', style: 'done' },
          ],
          board: [
            { label: 'apart in x', value: 'false', tone: 'green' },
            { label: 'apart in y', value: 'false', tone: 'green' },
            { label: 'answer', value: 'true', tone: 'pink' },
          ],
          say: { text: 'the middle AB patch is shared', tone: 'green' },
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'No gap, so the rugs overlap',
      tone: 'pink',
      body: [
        'For our first two rugs, all four gap checks said no. Not apart in x, not apart in y, so they [[green|overlap]]: the answer is **true**.',
        'However big the floor is, the code makes at most these four comparisons.',
      ],
      note: 'Answer: true. The shared patch runs from (2, 1) to (4, 3).',
      scene: floor('Shared patch (2,1) to (4,3)', main, [
        {
          hint: 'The AB tiles are the patch under both rugs.',
          fresh: true,
          marks: [rugA, rugB, { r: 2, r2: 3, c: 2, c2: 3, tone: 'green', style: 'done' }],
          board: [{ label: 'answer', value: 'true', tone: 'pink' }],
          say: { text: 'no gap in x, no gap in y ✓', tone: 'green' },
        },
      ]),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'p1, p2 are rug A’s corners; q1, q2 are rug B’s. The first line is the side-to-side gap hunt, the second the up-and-down one. The answer is true only when neither found a gap.',
      ],
      note: '!separatedHorizontally && !separatedVertically is the same as the main way’s two shadow tests, flipped inside out.',
      scene: {
        kind: 'code',
        code: 'type Point struct {\n\tX int\n\tY int\n}\n\nfunc isOverlapped(p1, p2, q1, q2 Point) bool {\n\tseparatedHorizontally := p2.X <= q1.X || q2.X <= p1.X\n\tseparatedVertically := p2.Y <= q1.Y || q2.Y <= p1.Y\n\treturn !separatedHorizontally && !separatedVertically\n}\n',
        notes: [
          {
            match: 'func isOverlapped(p1, p2, q1, q2 Point) bool',
            note: 'A = p1..p2, B = q1..q2',
            tone: 'purple',
            role: 'setup',
            why: 'Each rug is given by its bottom-left and top-right corners, so its edges are just their X and Y.',
          },
          {
            match: 'separatedHorizontally := p2.X <= q1.X || q2.X <= p1.X',
            note: 'A wholly left of B, or B of A?',
            tone: 'orange',
            role: 'compare',
            why: 'Instead of measuring the overlap like the reference, look for a gap: A ends at x 4, B starts at 2 — no gap across.',
          },
          {
            match: 'separatedVertically := p2.Y <= q1.Y || q2.Y <= p1.Y',
            note: 'A wholly below B, or B below A?',
            tone: 'purple',
            role: 'compare',
            why: 'Same test up and down; "≤" means rugs that only touch count as apart.',
          },
          {
            match: 'return !separatedHorizontally && !separatedVertically',
            note: 'no gap either way → overlap',
            tone: 'green',
            role: 'result',
            why: 'Two rugs overlap exactly when no straight line slips between them — here none does, so [[green|true]].',
          },
        ],
        cost: {
          time: 'at most four comparisons → O(1)',
          space: 'two true/false flags → O(1)',
        },
      },
    },
  ],
};

export default spec;
