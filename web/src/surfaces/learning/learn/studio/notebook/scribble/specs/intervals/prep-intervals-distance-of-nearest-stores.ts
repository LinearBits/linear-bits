import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: stores S1 (1,1), S2 (6,4); customers A (2,3), B (5,1), C (7,7)
 *   → [5, 10, 10]. Trace from the catalog solution (Python and Go agree):
 *   A: S1 dx 1 dy 2 → 5 (best −1 → 5);  S2 dx −4 dy −1 → 17 (keep 5)   res[0] = 5
 *   B: S1 dx 4 dy 0 → 16 (best −1 → 16); S2 dx −1 dy −3 → 10 (→ 10)    res[1] = 10
 *   C: S1 dx 6 dy 6 → 72 (best −1 → 72); S2 dx 1 dy 3 → 10 (→ 10)      res[2] = 10
 * Go's res starts as make([]float64, 3) = [0, 0, 0].
 * Grid cell [r, c] is the point (x = c, y = 7 − r): y grows upward.
 */

const S1: [number, number] = [6, 1];
const S2: [number, number] = [3, 6];
const A: [number, number] = [4, 2];
const B: [number, number] = [6, 5];
const C: [number, number] = [0, 7];

const town = (): (number | string)[][] => {
  const cells: (number | string)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => ''),
  );
  const put = ([r, c]: [number, number], name: string) => {
    const row = cells[r];
    if (row) row[c] = name;
  };
  put(S1, 'S1');
  put(S2, 'S2');
  put(A, 'A');
  put(B, 'B');
  put(C, 'C');
  return cells;
};

type Marks = NonNullable<GridFrame['marks']>;

const shops: Marks = [
  { r: S1[0], c: S1[1], tone: 'green', style: 'fill' },
  { r: S2[0], c: S2[1], tone: 'green', style: 'fill' },
];
const homes = (tone: Marks[number]['tone'] = 'blue'): Marks => [
  { r: A[0], c: A[1], tone, style: 'fill' },
  { r: B[0], c: B[1], tone, style: 'fill' },
  { r: C[0], c: C[1], tone, style: 'fill' },
];
const at = ([r, c]: [number, number], tone: Marks[number]['tone']): Marks[number] => ({
  r,
  c,
  tone,
  style: 'ring',
});

const map: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['7', '6', '5', '4', '3', '2', '1', '0'],
  colLabels: ['0', '1', '2', '3', '4', '5', '6', '7'],
  cells: town(),
};

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-distance-of-nearest-stores',
  title: 'How Nearest Stores works',
  kicker: 'Two shops, three homes, and a ruler that never needs a square root',
  steps: [
    {
      id: 'story',
      label: 'The town map',
      title: 'Which shop is nearest?',
      tone: 'teal',
      body: [
        'A town map has two shops, [[green|S1]] at (1, 1) and [[green|S2]] at (6, 4), and three homes, [[blue|A]] at (2, 3), [[blue|B]] at (5, 1) and [[blue|C]] at (7, 7).',
        'For each home, find the shop nearest **as the crow flies**, and report the squared distance: dx² + dy².',
      ],
      note: 'A point (x, y): x counts across, y counts up.',
      scene: {
        kind: 'story',
        headline: 'Nearest shop for every home',
        props: [
          { icon: 'house', label: 'Three homes', sub: 'A, B, C', tone: 'blue', badge: '3' },
          { icon: 'building', label: 'Two shops', sub: 'S1, S2', tone: 'green', badge: '2' },
          { icon: 'map', label: 'Squared distance', sub: 'to the nearest', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'how far?', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'One answer per home, in the same order: A, B, C.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Shops and homes on a grid',
      tone: 'blue',
      body: [
        'Here is the town on a grid. Columns are x (0 to 7, left to right), rows are y (0 at the bottom, 7 at the top).',
        'Green squares are shops, blue squares are homes.',
      ],
      note: 'Home C is far up in the corner, away from both shops.',
      scene: {
        ...map,
        headline: 'x across, y up',
        frames: [
          {
            hint: 'S1 (1, 1) and S2 (6, 4) are shops. A (2, 3), B (5, 1), C (7, 7) are homes.',
            marks: [...shops, ...homes()],
          },
        ],
      },
    },
    {
      id: 'square',
      label: 'Across and up',
      title: 'Distance from across and up',
      tone: 'orange',
      body: [
        'From A to S1: go [[orange|1 across]] (dx) and [[orange|2 down]] (dy). The [[pink|straight line]] is the long side of that right triangle.',
        'Pythagoras: the straight line squared = dx² + dy² = 1 + 4 = **5**. We keep it squared, so no square root is needed.',
      ],
      note: 'A bigger distance always has a bigger square, so the nearest shop wins either way.',
      scene: {
        ...map,
        headline: 'A to S1: 1 across, 2 down',
        frames: [
          {
            hint: 'Walk from A: 1 square left, then 2 squares down to S1. dx² + dy² = 1 + 4 = 5.',
            marks: [...shops, ...homes(), at(A, 'orange'), at(S1, 'orange')],
            path: {
              cells: [A, [4, 1], [5, 1], S1],
              tone: 'orange',
            },
            arrows: [{ from: A, to: S1, tone: 'pink', label: '√5' }],
            board: [
              { label: 'dx', value: '2 − 1 = 1', tone: 'orange' },
              { label: 'dy', value: '3 − 1 = 2', tone: 'orange' },
              { label: 'squared', value: '1² + 2² = 5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'steps-or-line',
      label: 'Steps or straight?',
      title: 'Street steps would call it a tie',
      tone: 'pink',
      body: [
        'Home B is 4 squares from S1, all to the left. To S2 it is 1 right and 3 up: also 4 street steps. A tie?',
        'No! In a straight line S2 is nearer: [[green|1 + 9 = 10]] beats [[red|16 + 0 = 16]]. So we compare dx² + dy², never steps.',
      ],
      note: 'The problem asks for the squared distance itself, so 10 is B’s answer.',
      scene: {
        kind: 'cards',
        headline: 'Home B: which shop is nearer?',
        cards: [
          {
            title: 'Street steps',
            lines: ['to S1: 4 + 0 = 4', 'to S2: 1 + 3 = 4', 'a tie: wrong rule'],
            value: 'tie ✗',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Straight line²',
            lines: ['to S1: 4² + 0² = 16', 'to S2: 1² + 3² = 10', 'S2 is nearer'],
            value: '10 ✓',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Check every shop',
      title: 'Each home checks every shop',
      tone: 'green',
      body: [
        'For each home, start with best = −1 (“nothing yet”). Measure the squared distance to each shop in turn. If best is still −1, or the new one is smaller, it becomes best.',
        'After the last shop, write best into that home’s slot in [[pink|res]].',
      ],
      note: 'res starts as three zeros; each slot is filled once its home is done.',
      scene: {
        ...map,
        headline: 'Home by home, shop by shop',
        frames: [
          {
            hint: 'Start with home A. best = −1: no shop measured yet.',
            marks: [...shops, ...homes(), at(A, 'orange')],
            board: [
              { label: 'home', value: 'A (2, 3)', tone: 'blue' },
              { label: 'best', value: '−1', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['0', '0', '0'] },
          },
          {
            hint: 'A to S1: 1² + 2² = 5. best was −1, so best = 5.',
            marks: [...shops, ...homes(), at(A, 'orange'), at(S1, 'orange')],
            arrows: [{ from: A, to: S1, tone: 'orange', label: '5' }],
            board: [
              { label: 'A → S1', value: '1² + 2² = 5', tone: 'orange' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['0', '0', '0'] },
          },
          {
            hint: 'A to S2: (−4)² + (−1)² = 17. Bigger than 5: keep 5. A is done, res[0] = 5.',
            marks: [...shops, ...homes(), at(A, 'orange'), at(S2, 'red')],
            arrows: [{ from: A, to: S2, tone: 'red', label: '17' }],
            board: [
              { label: 'A → S2', value: '(−4)² + (−1)² = 17', tone: 'red' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['5', '0', '0'] },
          },
          {
            hint: 'Home B, best = −1. B to S1: 4² + 0² = 16, so best = 16.',
            marks: [...shops, ...homes(), at(B, 'orange'), at(S1, 'orange')],
            arrows: [{ from: B, to: S1, tone: 'orange', label: '16' }],
            board: [
              { label: 'B → S1', value: '4² + 0² = 16', tone: 'orange' },
              { label: 'best', value: '16', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['5', '0', '0'] },
          },
          {
            hint: 'B to S2: (−1)² + (−3)² = 10. Smaller than 16: best = 10. res[1] = 10.',
            marks: [...shops, ...homes(), at(B, 'orange'), at(S2, 'green')],
            arrows: [{ from: B, to: S2, tone: 'green', label: '10' }],
            board: [
              { label: 'B → S2', value: '(−1)² + (−3)² = 10', tone: 'green' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['5', '10', '0'] },
            say: { text: 'the second shop wins for B', tone: 'green' },
          },
          {
            hint: 'Home C, best = −1. C to S1: 6² + 6² = 72, so best = 72 for now.',
            marks: [...shops, ...homes(), at(C, 'orange'), at(S1, 'orange')],
            arrows: [{ from: C, to: S1, tone: 'orange', label: '72' }],
            board: [
              { label: 'C → S1', value: '6² + 6² = 72', tone: 'orange' },
              { label: 'best', value: '72', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['5', '10', '0'] },
          },
          {
            hint: 'C to S2: 1² + 3² = 10. Much smaller than 72: best = 10. res[2] = 10.',
            marks: [...shops, ...homes(), at(C, 'orange'), at(S2, 'green')],
            arrows: [{ from: C, to: S2, tone: 'green', label: '10' }],
            board: [
              { label: 'C → S2', value: '1² + 3² = 10', tone: 'green' },
              { label: 'best', value: '10', tone: 'pink' },
            ],
            strip: { label: 'res', items: ['5', '10', '10'] },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every home, its nearest shop',
      tone: 'pink',
      body: [
        'A is nearest to [[green|S1]] (5). B and C are both nearest to [[green|S2]] (10 each).',
        'Six measurements in all: 3 homes × 2 shops. The answer, in home order: **[5, 10, 10]**.',
      ],
      note: 'Answer: [5, 10, 10].',
      scene: {
        ...map,
        headline: 'res = [5, 10, 10]',
        frames: [
          {
            hint: 'Each home’s arrow points to its nearest shop, labelled with the squared distance.',
            marks: [...shops, ...homes()],
            arrows: [
              { from: A, to: S1, tone: 'green', label: '5' },
              { from: B, to: S2, tone: 'green', label: '10' },
              { from: C, to: S2, tone: 'green', label: '10' },
            ],
            board: [{ label: 'answer', value: '[5, 10, 10]', tone: 'pink' }],
            say: { text: '3 homes × 2 shops = 6 checks ✓', tone: 'green' },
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
        'distED is the across-and-up rule: dx² + dy², no square root. The outer loop walks the homes, the inner loop walks the shops, and best keeps the smallest one seen.',
      ],
      note: 'best = −1 means “no shop measured yet”, since a real squared distance is never negative.',
      scene: {
        kind: 'code',
        code: 'type Point struct {\n\tX, Y int\n}\n\ntype GeoPoint struct {\n\tX    float64\n\tY    float64\n\tDist float64\n}\n\nfunc distED(p1, p2 GeoPoint) float64 {\n\tdx := p1.X - p2.X\n\tdy := p1.Y - p2.Y\n\treturn dx*dx + dy*dy\n}\n\nfunc distanceOfNearestStores(stores, customers []GeoPoint) []float64 {\n\tres := make([]float64, len(customers))\n\tfor i, cust := range customers {\n\t\tbest := -1.0\n\t\tfor _, store := range stores {\n\t\t\td := distED(cust, store)\n\t\t\tif best < 0 || d < best {\n\t\t\t\tbest = d\n\t\t\t}\n\t\t}\n\t\tres[i] = best\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'dx := p1.X - p2.X',
            note: 'how far across',
            tone: 'orange',
            role: 'setup',
            why: 'From A (2, 3) to S1 (1, 1) that is 1 across.',
          },
          {
            match: 'dy := p1.Y - p2.Y',
            note: 'how far up or down',
            tone: 'orange',
            role: 'setup',
            why: 'From A to S1 that is 2 down.',
          },
          {
            match: 'return dx*dx + dy*dy',
            note: 'dx² + dy²: no square root',
            tone: 'orange',
            role: 'result',
            why: 'Pythagoras gives the straight line squared; the nearest shop wins either way, so no root is needed.',
          },
          {
            match: 'res := make([]float64, len(customers))',
            note: 'one slot per home, all 0',
            tone: 'pink',
            role: 'setup',
            why: 'The answers come back in home order: A, B, C.',
          },
          {
            match: 'for i, cust := range customers',
            note: 'home by home',
            tone: 'blue',
            role: 'loop',
            why: 'Every home gets its own nearest shop.',
          },
          {
            match: 'best := -1.0',
            note: 'nothing measured yet',
            tone: 'purple',
            role: 'setup',
            why: '−1 can’t be a real distance, so it means “no shop checked yet”.',
          },
          {
            match: 'for _, store := range stores',
            note: 'check every shop',
            tone: 'green',
            role: 'loop',
            why: 'Any shop might be nearest, so each one is measured.',
          },
          {
            match: 'd := distED(cust, store)',
            note: 'straight-line distance, squared',
            tone: 'orange',
            role: 'recurse',
            why: 'B to S2 is 1 + 9 = 10, nearer than S1’s 16 + 0 = 16.',
          },
          {
            match: 'if best < 0 || d < best',
            note: 'first, or nearer: keep it',
            tone: 'green',
            role: 'compare',
            why: 'The first shop always counts; after that only a nearer one replaces it.',
          },
          {
            match: 'best = d',
            note: 'the nearest so far',
            tone: 'green',
            role: 'update',
            why: 'A keeps 5 from S1, since S2’s 17 is farther.',
          },
          {
            match: 'res[i] = best',
            note: 'this home’s answer',
            tone: 'pink',
            role: 'store',
            why: 'After the last shop, best is this home’s nearest distance.',
          },
          {
            match: 'return res',
            note: '[5, 10, 10]',
            tone: 'pink',
            role: 'result',
            why: 'A is nearest to S1 (5); B and C to S2 (10 each).',
          },
        ],
        cost: {
          time: 'every home checks every shop → O(homes × shops)',
          space: 'one answer per home → O(homes)',
        },
      },
    },
  ],
};

export default spec;
