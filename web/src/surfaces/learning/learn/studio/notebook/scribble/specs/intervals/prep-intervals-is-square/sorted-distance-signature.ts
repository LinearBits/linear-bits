import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: points (1,0), (2,3), (3,1), (0,2) — a tilted square → true.
 * Instrumented variant (points[0..3] = p1..p4, squared distances):
 *   d(0,1) p1-p2: dx −1, dy −3 → 10    d(0,2) p1-p3: dx −2, dy −1 → 5
 *   d(0,3) p1-p4: dx  1, dy −2 → 5     d(1,2) p2-p3: dx −1, dy  2 → 5
 *   d(1,3) p2-p4: dx  2, dy  1 → 5     d(2,3) p3-p4: dx  3, dy −1 → 10
 *   raw [10, 5, 5, 5, 5, 10] → sorted [5, 5, 5, 5, 10, 10]
 *   5 > 0 ✓, 5 = 5 = 5 = 5 ✓, 10 = 10 ✓, 10 = 2 × 5 ✓ → true
 * Trap: rhombus (0,0), (2,1), (3,3), (1,2):
 *   raw [5, 18, 5, 5, 2, 5] → sorted [2, 5, 5, 5, 5, 18]
 *   2 > 0 ✓, then 2 = 5? ✗ → false (Go's && stops there)
 * Graph positions as in the reference: x = 15 + 23·X, y = 85 − 25·Y.
 */

const tilted: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'p1', x: 38, y: 85 },
    { id: 'p2', x: 61, y: 10 },
    { id: 'p3', x: 84, y: 60 },
    { id: 'p4', x: 15, y: 35 },
  ],
  edges: [
    { from: 'p1', to: 'p2', hidden: true },
    { from: 'p1', to: 'p3', hidden: true },
    { from: 'p1', to: 'p4', hidden: true },
    { from: 'p2', to: 'p3', hidden: true },
    { from: 'p2', to: 'p4', hidden: true },
    { from: 'p3', to: 'p4', hidden: true },
  ],
};

const coords = { p1: '(1,0)', p2: '(2,3)', p3: '(3,1)', p4: '(0,2)' };

type Edge = NonNullable<GraphFrame['edges']>[number];
const side = (from: string, to: string): Edge => ({ from, to, tone: 'blue', style: 'bold' });
const diag = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });
const now = (from: string, to: string): Edge => ({ from, to, tone: 'pink', style: 'bold' });
const done = (from: string, to: string): Edge => ({ from, to, tone: 'faint' });

const pairs: [string, string][] = [
  ['p1', 'p2'],
  ['p1', 'p3'],
  ['p1', 'p4'],
  ['p2', 'p3'],
  ['p2', 'p4'],
  ['p3', 'p4'],
];
const lengths = [10, 5, 5, 5, 5, 10];
const sortedLengths = [5, 5, 5, 5, 10, 10];

/** Strings measured before string k drawn faint, string k in pink. */
const measured = (k: number): Edge[] => [
  ...pairs.slice(0, k).map(([from, to]) => done(from, to)),
  now(pairs[k]![0], pairs[k]![1]),
];
const listSoFar = (k: number) => ({
  label: 'lengths',
  items: lengths.slice(0, k + 1).map(String),
});

const allSix: Edge[] = [
  diag('p1', 'p2'),
  side('p1', 'p3'),
  side('p1', 'p4'),
  side('p2', 'p3'),
  side('p2', 'p4'),
  diag('p3', 'p4'),
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-is-square',
  solution: {
    approachId: 'sorted-distance-signature',
    label: 'Sorted distance signature',
    file: 'variants/sorted-distance-signature.go',
  },
  title: 'Is Square by a sorted signature',
  kicker: 'Measure all six strings, line them up short to long, read the pattern',
  steps: [
    {
      id: 'story',
      label: 'Four pins',
      title: 'Do four pins make a square?',
      tone: 'teal',
      body: [
        'A treasure map has four pins at (1, 0), (2, 3), (3, 1) and (0, 2). The pins come in a jumbled order.',
        'Are they the four corners of a **perfect square**? The square is allowed to be tilted, like a floor tile turned onto its corner.',
      ],
      note: 'All four pins sit on whole-number grid points. A "square" of size 0 (pins on top of each other) does not count.',
      scene: {
        kind: 'story',
        headline: 'Square or not?',
        props: [
          { icon: 'map', label: 'Four pins', sub: 'any order', tone: 'orange', badge: '4' },
          { icon: 'chain', label: 'Strings', sub: 'pin to pin', tone: 'blue' },
          { icon: 'magnifier', label: 'Square?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'measure', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'compare', tone: 'faint', dashed: true },
        ],
        footer: 'This time: measure all six strings, then sort them.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Tally the lengths, or sort them?',
      tone: 'pink',
      body: [
        'The main way picks the side and the diagonal from p1’s three strings, then tallies all six lengths in a map: 4 sides, 2 diagonals, and the two must differ.',
        'This way skips the tally. Line the six lengths up from [[blue|short]] to [[orange|long]] and check they match a square’s pattern, including that the long one is exactly **twice** the short one.',
      ],
      note: 'Both always measure six strings, so both are O(1). Sorting six numbers is a tiny job.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read six lengths',
        cards: [
          {
            title: 'Tally',
            lines: ['side, diag from p1', 'tally all six lengths', '4 sides + 2 diagonals'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Sorted lengths',
            lines: ['measure all six', 'sort them short to long', 'match s s s s 2s 2s'],
            value: 'O(1)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted lengths.',
      },
    },
    {
      id: 'signature',
      label: 'The signature',
      title: 'A square’s six lengths, sorted',
      tone: 'orange',
      body: [
        'Measure every string as a **squared** length and sort them. For any real square they come out the same way: [[blue|s, s, s, s]] for the four sides, then [[orange|2s, 2s]] for the two diagonals.',
        'Why 2s? Two sides meet at a right angle, and Pythagoras says side² + side² = diagonal².',
      ],
      note: 'Any order of pins, any tilt: the sorted list looks the same. That is why it works as a signature.',
      scene: {
        kind: 'array',
        headline: 'The pattern every square makes',
        rows: [{ label: 'sorted', values: ['s', 's', 's', 's', '2s', '2s'] }],
        frames: [
          {
            hint: 'Short to long: four equal sides first, then two equal diagonals.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'first four', value: 'the sides', tone: 'blue' },
              { label: 'last two', value: 'the diagonals', tone: 'orange' },
            ],
          },
          {
            hint: 'Two sides at a right angle: s + s = 2s, the diagonal’s squared length.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 1, to: 4, tone: 'orange', label: 's + s' }],
            board: [{ label: 'diagonal²', value: 's + s = 2s', tone: 'orange' }],
          },
          {
            hint: 'And s must be more than 0. A length of 0 means two pins on one spot.',
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'smallest', value: 's > 0', tone: 'green' }],
            say: { text: 'four equal, two equal, long = 2 × short', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'measure',
      label: 'Measure all six',
      title: 'Measure every pair of pins',
      tone: 'blue',
      body: [
        'The code measures the six strings in a fixed order: pin 0 to pins 1, 2 and 3, then pin 1 to pins 2 and 3, then pin 2 to pin 3.',
        'Each length is dx² + dy², with no square root, so every number stays a whole number.',
      ],
      note: 'Here p1 is points[0], p2 is points[1], and so on. The order of the pins does not matter: all six pairs get measured.',
      scene: {
        ...tilted,
        headline: 'Six strings, one after another',
        frames: [
          {
            hint: 'Start: four pins, no strings measured yet.',
            tags: coords,
          },
          {
            hint: 'p1 to p2: dx = −1, dy = −3, so 1 + 9 = 10.',
            tags: coords,
            nodes: { p1: 'current', p2: 'current' },
            edges: measured(0),
            strip: listSoFar(0),
            board: [{ label: 'p1-p2', value: '1 + 9 = 10', tone: 'pink' }],
          },
          {
            hint: 'p1 to p3: dx = −2, dy = −1, so 4 + 1 = 5.',
            tags: coords,
            nodes: { p1: 'current', p3: 'current' },
            edges: measured(1),
            strip: listSoFar(1),
            board: [{ label: 'p1-p3', value: '4 + 1 = 5', tone: 'pink' }],
          },
          {
            hint: 'p1 to p4: dx = 1, dy = −2, so 1 + 4 = 5.',
            tags: coords,
            nodes: { p1: 'current', p4: 'current' },
            edges: measured(2),
            strip: listSoFar(2),
            board: [{ label: 'p1-p4', value: '1 + 4 = 5', tone: 'pink' }],
          },
          {
            hint: 'p2 to p3: dx = −1, dy = 2, so 1 + 4 = 5.',
            tags: coords,
            nodes: { p2: 'current', p3: 'current' },
            edges: measured(3),
            strip: listSoFar(3),
            board: [{ label: 'p2-p3', value: '1 + 4 = 5', tone: 'pink' }],
          },
          {
            hint: 'p2 to p4: dx = 2, dy = 1, so 4 + 1 = 5.',
            tags: coords,
            nodes: { p2: 'current', p4: 'current' },
            edges: measured(4),
            strip: listSoFar(4),
            board: [{ label: 'p2-p4', value: '4 + 1 = 5', tone: 'pink' }],
          },
          {
            hint: 'p3 to p4: dx = 3, dy = −1, so 9 + 1 = 10. All six measured.',
            tags: coords,
            nodes: { p3: 'current', p4: 'current' },
            edges: measured(5),
            strip: listSoFar(5),
            board: [{ label: 'p3-p4', value: '9 + 1 = 10', tone: 'pink' }],
            say: { text: 'six lengths, still in measuring order', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort them',
      title: 'Line the lengths up, short to long',
      tone: 'purple',
      body: [
        'sort.Ints puts the six lengths in order, smallest first. The pins do not matter any more: only the lengths do.',
      ],
      note: 'After sorting, distances[0] is the shortest string and distances[5] the longest.',
      scene: {
        kind: 'array',
        headline: 'sort.Ints(distances)',
        rows: [{ label: 'length²', values: lengths }],
        frames: [
          {
            hint: 'Start: the six lengths in measuring order: 10, 5, 5, 5, 5, 10.',
          },
          {
            hint: 'Sorted: the four 5s slide to the front, the two 10s to the back.',
            values: [sortedLengths],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
            ],
            say: { text: '5 5 5 5 10 10: it looks like s s s s 2s 2s', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'check',
      label: 'Check the pattern',
      title: 'Read the sorted list, check by check',
      tone: 'green',
      body: [
        'Now test the sorted list against the signature: the [[green|smallest]] is not 0, the first four are [[blue|equal]], the last two are [[orange|equal]], and the long one is twice the short one.',
      ],
      note: 'The checks are joined by &&, so the first one that fails stops the whole test.',
      scene: {
        kind: 'array',
        headline: 'Does 5 5 5 5 10 10 fit s s s s 2s 2s?',
        rows: [{ label: 'length²', values: sortedLengths }],
        frames: [
          {
            hint: 'Start: the six sorted lengths, distances[0] to distances[5].',
          },
          {
            hint: 'distances[0] = 5, more than 0: no two pins share a spot.',
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'd[0] > 0', value: '5 > 0 ✓', tone: 'green' }],
          },
          {
            hint: 'distances[0] = distances[1]: 5 = 5.',
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '=' }],
            board: [{ label: 'd[0] = d[1]', value: '5 = 5 ✓', tone: 'blue' }],
          },
          {
            hint: 'distances[1] = distances[2]: 5 = 5.',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            hops: [{ from: 1, to: 2, tone: 'blue', label: '=' }],
            board: [{ label: 'd[1] = d[2]', value: '5 = 5 ✓', tone: 'blue' }],
          },
          {
            hint: 'distances[2] = distances[3]: 5 = 5. Four equal sides.',
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'fill' }],
            hops: [{ from: 2, to: 3, tone: 'blue', label: '=' }],
            board: [
              { label: 'd[2] = d[3]', value: '5 = 5 ✓', tone: 'blue' },
              { label: 'sides', value: 'four 5s ✓', tone: 'blue' },
            ],
          },
          {
            hint: 'distances[4] = distances[5]: 10 = 10. Two equal diagonals.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 4, to: 5, tone: 'orange', label: '=' }],
            board: [
              { label: 'd[4] = d[5]', value: '10 = 10 ✓', tone: 'orange' },
              { label: 'diagonals', value: 'two 10s ✓', tone: 'orange' },
            ],
          },
          {
            hint: 'distances[4] = 2 × distances[0]: 10 = 2 × 5. Every check passes: true.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 4, tone: 'purple', style: 'ring' },
            ],
            hops: [{ from: 0, to: 4, tone: 'purple', label: '× 2' }],
            board: [
              { label: 'long = 2×', value: '10 = 2 × 5 ✓', tone: 'purple' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
            say: { text: 'it matches the signature: a square!', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'diamond',
      label: 'The diamond trap',
      title: 'A diamond breaks the pattern early',
      tone: 'red',
      body: [
        'Try a squashed diamond: (0, 0), (2, 1), (3, 3), (1, 2). Its four sides all measure 5, but its diagonals are 18 and 2.',
        'Sorted, the short diagonal [[red|2]] lands at the front. The very second check, 2 = 5, fails, so the answer is false.',
      ],
      note: 'Four equal sides alone would have said yes. The sorted pattern needs the four equal ones to be the shortest.',
      scene: {
        kind: 'array',
        headline: 'Diamond: six lengths, sorted',
        rows: [{ label: 'length²', values: [5, 18, 5, 5, 2, 5] }],
        frames: [
          {
            hint: 'Start: the diamond’s lengths in measuring order: 5, 18, 5, 5, 2, 5.',
          },
          {
            hint: 'Sorted: 2, 5, 5, 5, 5, 18. The short diagonal 2 jumps to the front.',
            values: [[2, 5, 5, 5, 5, 18]],
            marks: [
              { from: 0, tone: 'red', style: 'fill' },
              { from: 1, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: '2 > 0 holds, but distances[0] = distances[1]? 2 ≠ 5. Stop: false.',
            marks: [
              { from: 0, tone: 'red', style: 'fill' },
              { from: 1, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
              { from: 0, to: 1, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 0, to: 1, tone: 'red', label: '≠' }],
            board: [
              { label: 'd[0] > 0', value: '2 > 0 ✓', tone: 'green' },
              { label: 'd[0] = d[1]', value: '2 = 5? ✗', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'pink' },
            ],
            say: { text: 'the other checks are never even reached', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Our four pins make a square',
      tone: 'pink',
      body: [
        'For the map pins the sorted lengths read [[blue|5, 5, 5, 5]], [[orange|10, 10]]: four equal sides, two equal diagonals, and 10 = 2 × 5. The answer is **true**: a tilted square.',
      ],
      note: 'Answer: true. Each side is √5 long, and each diagonal is √10.',
      scene: {
        ...tilted,
        headline: 'Tilted square: sides 5, diagonals 10',
        frames: [
          {
            hint: 'Four equal blue sides, two equal orange diagonals.',
            tags: coords,
            nodes: { p1: 'done', p2: 'done', p3: 'done', p4: 'done' },
            edges: allSix,
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: '5 5 5 5 10 10 ✓', tone: 'green' },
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
        'distPoint is the squared string length. distances holds all six strings, sort.Ints lines them up, and the long return line is the check of the signature.',
      ],
      note: 'If two pins share a spot, the shortest length is 0 and the first check fails.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype Point struct {\n\tX int\n\tY int\n}\n\nfunc distPoint(first Point, second Point) int {\n\tdeltaX := first.X - second.X\n\tdeltaY := first.Y - second.Y\n\treturn deltaX*deltaX + deltaY*deltaY\n}\n\nfunc isSquare(points []Point) bool {\n\tif len(points) != 4 {\n\t\treturn false\n\t}\n\tdistances := []int{\n\t\tdistPoint(points[0], points[1]),\n\t\tdistPoint(points[0], points[2]),\n\t\tdistPoint(points[0], points[3]),\n\t\tdistPoint(points[1], points[2]),\n\t\tdistPoint(points[1], points[3]),\n\t\tdistPoint(points[2], points[3]),\n\t}\n\tsort.Ints(distances)\n\treturn distances[0] > 0 &&\n\t\tdistances[0] == distances[1] &&\n\t\tdistances[1] == distances[2] &&\n\t\tdistances[2] == distances[3] &&\n\t\tdistances[4] == distances[5] &&\n\t\tdistances[4] == 2*distances[0]\n}\n',
        notes: [
          {
            match: 'deltaX := first.X - second.X',
            note: 'how far apart across',
            tone: 'orange',
            role: 'setup',
            why: 'One side of the right triangle between two pins.',
          },
          {
            match: 'deltaY := first.Y - second.Y',
            note: 'how far apart up',
            tone: 'orange',
            role: 'setup',
            why: 'The other side.',
          },
          {
            match: 'return deltaX*deltaX + deltaY*deltaY',
            note: 'squared length: no square root',
            tone: 'orange',
            role: 'result',
            why: 'Whole numbers stay whole, so "equal" checks are exact — p1 to p2 is 1 + 9 = 10.',
          },
          {
            match: 'if len(points) != 4',
            note: 'need exactly four pins',
            tone: 'red',
            role: 'guard',
            why: 'The checks below read points[0..3], and a square has four corners.',
          },
          {
            match: 'return false',
            note: 'not four pins: not a square',
            tone: 'red',
            role: 'result',
            why: 'Any other count can’t be a square.',
          },
          {
            match: 'distances := []int{',
            note: 'all six strings, in one list',
            tone: 'pink',
            role: 'setup',
            why: 'The reference reasons from p1’s three strings; this method measures every pair and compares the whole sorted list.',
          },
          {
            match: 'distPoint(points[0], points[1]),',
            note: 'p1–p2',
            tone: 'pink',
            role: 'push',
            why: 'p1–p2: 10.',
          },
          {
            match: 'distPoint(points[0], points[2]),',
            note: 'p1–p3',
            tone: 'pink',
            role: 'push',
            why: 'p1–p3: 5.',
          },
          {
            match: 'distPoint(points[0], points[3]),',
            note: 'p1–p4',
            tone: 'pink',
            role: 'push',
            why: 'p1–p4: 5.',
          },
          {
            match: 'distPoint(points[1], points[2]),',
            note: 'p2–p3',
            tone: 'pink',
            role: 'push',
            why: 'p2–p3: 5.',
          },
          {
            match: 'distPoint(points[1], points[3]),',
            note: 'p2–p4',
            tone: 'pink',
            role: 'push',
            why: 'p2–p4: 5.',
          },
          {
            match: 'distPoint(points[2], points[3]),',
            note: 'p3–p4',
            tone: 'pink',
            role: 'push',
            why: 'p3–p4: 10 — six strings, whatever order the pins came in.',
          },
          {
            match: 'sort.Ints(distances)',
            note: 'line them up short to long',
            tone: 'purple',
            role: 'sort',
            why: 'Sorted, a square always reads 4 sides then 2 diagonals: [5, 5, 5, 5, 10, 10].',
          },
          {
            match: 'return distances[0] > 0 &&',
            note: 'no two pins on one spot',
            tone: 'green',
            role: 'result',
            why: 'A zero length would mean two pins share a spot — four equal zeros is not a square.',
          },
          {
            match: 'distances[0] == distances[1] &&',
            note: 'side 1 = side 2',
            tone: 'blue',
            role: 'compare',
            why: 'The rhombus trap fails right here: 2 ≠ 5.',
          },
          {
            match: 'distances[1] == distances[2] &&',
            note: 'side 2 = side 3',
            tone: 'blue',
            role: 'compare',
            why: 'Chained equals check all four short strings match.',
          },
          {
            match: 'distances[2] == distances[3] &&',
            note: 'four equal sides',
            tone: 'blue',
            role: 'compare',
            why: 'All four sides are 5.',
          },
          {
            match: 'distances[4] == distances[5] &&',
            note: 'two equal diagonals',
            tone: 'orange',
            role: 'compare',
            why: 'Equal diagonals rule out a rhombus that isn’t square.',
          },
          {
            match: 'distances[4] == 2*distances[0]',
            note: 'diagonal² = 2 × side²',
            tone: 'purple',
            role: 'compare',
            why: 'Pythagoras for a right corner: 10 = 2 × 5, so the answer is [[green|true]].',
          },
        ],
        cost: {
          time: 'always six strings and a sort of six → O(1)',
          space: 'a list of six lengths → O(1)',
        },
      },
    },
  ],
};

export default spec;
