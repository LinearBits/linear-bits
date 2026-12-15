import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: points [[3, 3], [5, -1], [-2, 4]], k = 2 → [[3, 3], [-2, 4]].
 * Trace from the catalog solution (and the Go reference):
 *   squared distances: A (3, 3) → 18, B (5, -1) → 26, C (-2, 4) → 20.
 *   sorted by squared distance: A 18, C 20, B 26 → first 2: [[3, 3], [-2, 4]].
 *   Go's sort.Slice on 3 items is an insertion sort: B vs A stays, C vs B swaps,
 *   C vs A stays → [A, C, B].
 */

const blank = ['', '', '', '', '', '', '', ''];
const map = [
  ['C', '', '', '', '', '', '', ''],
  ['', '', '', '', '', 'A', '', ''],
  blank,
  blank,
  ['', '', 'you', '', '', '', '', ''],
  ['', '', '', '', '', '', '', 'B'],
];
const plane = {
  kind: 'grid' as const,
  rowLabels: ['4', '3', '2', '1', '0', '-1'],
  colLabels: ['-2', '-1', '0', '1', '2', '3', '4', '5'],
  cells: map,
};

const spec: ScribbleSpec = {
  itemId: 'prep-math-k-closest-points-to-origin',
  title: 'How K Closest Points works',
  kicker: 'A campfire, three tents, and a walkie-talkie that reaches only two',
  steps: [
    {
      id: 'story',
      label: 'The campfire',
      title: 'Which tents are nearest the fire?',
      tone: 'teal',
      body: [
        'You sit at the campfire, the spot (0, 0). Three friends pitched tents nearby: A at (3, 3), B at (5, −1) and C at (−2, 4).',
        'Your walkie-talkie only reaches **k = 2** tents. Which two are [[green|closest]] to the fire?',
      ],
      note: 'The first number is steps east (right), the second is steps north (up). Minus means west or south.',
      scene: {
        kind: 'story',
        headline: 'The 2 tents nearest (0, 0)?',
        props: [
          { icon: 'person', label: 'You', sub: 'at (0, 0)', tone: 'orange' },
          { icon: 'house', label: 'Tent A', sub: '(3, 3)', tone: 'blue' },
          { icon: 'house', label: 'Tent B', sub: '(5, −1)', tone: 'purple' },
          { icon: 'house', label: 'Tent C', sub: '(−2, 4)', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Distance is straight-line, as the crow flies.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Put the tents on a map',
      tone: 'blue',
      body: [
        'Draw the camp as a grid. Columns are steps east, rows are steps north. You sit in the [[orange|you]] square.',
        'A straight line from you to a tent is its distance. Eyeballing it is hard: A and C look about the same.',
      ],
      note: 'Rows count down from y = 4 at the top to y = −1 at the bottom.',
      scene: {
        ...plane,
        headline: 'Camp map: x across, y up',
        frames: [
          {
            hint: 'You at (0, 0). A at (3, 3), B at (5, −1), C at (−2, 4).',
            marks: [
              { r: 4, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 5, tone: 'blue', style: 'ring' },
              { r: 5, c: 7, tone: 'purple', style: 'ring' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
          },
          {
            hint: 'The line to A goes 3 across and 3 up. The line to C goes 2 across and 4 up.',
            marks: [
              { r: 4, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 5, tone: 'blue', style: 'ring' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [4, 2],
                [1, 5],
              ],
              tone: 'teal',
            },
            say: { text: 'which line is shorter? hard to tell by eye', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'no-root',
      label: 'Skip the square root',
      title: 'Compare squares, not distances',
      tone: 'pink',
      body: [
        'The exact distance to (x, y) is √(x² + y²). For A that is √18, about 4.24. Square roots are slow and messy.',
        'But a bigger square always has a bigger root. So if we only want to **compare**, x² + y² gives the same order. No roots needed!',
      ],
      note: 'This number, x² + y², is called the squared distance.',
      scene: {
        kind: 'cards',
        headline: 'How far is tent A?',
        cards: [
          {
            title: 'Exact distance',
            lines: ['√(3² + 3²) = √18', 'about 4.24', 'a square root each'],
            value: '4.24',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Squared distance',
            lines: ['3² + 3² = 18', 'whole numbers only', 'same order as above'],
            value: '18',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Smaller square ⇔ smaller distance.',
      },
    },
    {
      id: 'score',
      label: 'Score each tent',
      title: 'Give every tent its x² + y²',
      tone: 'purple',
      body: [
        'Square the east steps, square the north steps, add them. Minus signs vanish when you square: (−2)² = 4.',
      ],
      note: 'A: 9 + 9 = 18. B: 25 + 1 = 26. C: 4 + 16 = 20.',
      scene: {
        kind: 'array',
        headline: 'x² + y² for each tent',
        showIndex: false,
        rows: [
          { label: 'tent', values: ['A', 'B', 'C'] },
          { label: 'x, y', values: ['3,3', '5,-1', '-2,4'] },
          { label: 'x² + y²', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Three tents, no scores yet.',
          },
          {
            hint: 'A (3, 3): 9 + 9 = 18.',
            values: [
              ['A', 'B', 'C'],
              ['3,3', '5,-1', '-2,4'],
              [18, '', ''],
            ],
            marks: [{ row: 2, from: 0, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'B (5, −1): 25 + 1 = 26.',
            values: [
              ['A', 'B', 'C'],
              ['3,3', '5,-1', '-2,4'],
              [18, 26, ''],
            ],
            marks: [{ row: 2, from: 1, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'C (−2, 4): 4 + 16 = 20. So A is closer than C after all.',
            values: [
              ['A', 'B', 'C'],
              ['3,3', '5,-1', '-2,4'],
              [18, 26, 20],
            ],
            marks: [{ row: 2, from: 2, tone: 'pink', style: 'fill' }],
            say: { text: '18 < 20 < 26', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Line them up',
      title: 'Sort the tents by score',
      tone: 'green',
      body: [
        'Now line the tents up from smallest score to biggest. The nearest tents end up at the front.',
        'For a list this short, Go’s sort walks each tent left, swapping it past any neighbour with a [[orange|bigger]] score.',
      ],
      note: 'Go sorts the points list in place: the same list, rearranged.',
      scene: {
        kind: 'array',
        headline: 'Smallest x² + y² first',
        rows: [
          { label: 'tent', values: ['A', 'B', 'C'] },
          { label: 'x² + y²', values: [18, 26, 20] },
        ],
        frames: [
          {
            hint: 'Start: A 18, B 26, C 20.',
          },
          {
            hint: 'B (26) vs A (18): 26 is not smaller. B stays put.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            pointers: [{ row: 1, at: 1, label: 'B', tone: 'purple' }],
          },
          {
            hint: 'C (20) vs B (26): 20 is smaller. Swap them!',
            values: [
              ['A', 'C', 'B'],
              [18, 20, 26],
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'orange', both: true, label: 'swap' }],
            pointers: [{ row: 1, at: 1, label: 'C', tone: 'pink' }],
          },
          {
            hint: 'C (20) vs A (18): 20 is not smaller. C stops. Sorted!',
            values: [
              ['A', 'C', 'B'],
              [18, 20, 26],
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
            pointers: [{ row: 1, at: 1, label: 'C', tone: 'pink' }],
            say: { text: 'A 18, C 20, B 26', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'take-k',
      label: 'Take the first k',
      title: 'The first two are the answer',
      tone: 'orange',
      body: [
        'The list is sorted, so the **first k = 2** tents are the nearest: A and C.',
        'B, the tent that looked farthest east, is left out.',
      ],
      note: 'Go returns points[:k], the front slice of the sorted list.',
      scene: {
        kind: 'array',
        headline: 'Keep the front k = 2',
        rows: [
          { label: 'tent', values: ['A', 'C', 'B'] },
          { label: 'x, y', values: ['3,3', '-2,4', '5,-1'] },
        ],
        frames: [
          {
            hint: 'Slice off the first two: A (3, 3) and C (−2, 4).',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'fill' },
            ],
            pointers: [{ row: 1, at: 2, label: 'cut', tone: 'orange' }],
            board: [{ label: 'answer', value: '[3,3] [-2,4]', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Call tents A and C',
      tone: 'pink',
      body: [
        'Back on the map: the walkie-talkie reaches [[blue|A]] (score 18) and [[pink|C]] (score 20). B (score 26) is too far.',
      ],
      note: 'Answer: (3, 3) and (−2, 4), in any order.',
      scene: {
        ...plane,
        headline: 'The two tents in reach',
        frames: [
          {
            hint: 'A and C are the two nearest tents. B is out of reach.',
            marks: [
              { r: 4, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 5, tone: 'green', style: 'done' },
              { r: 0, c: 0, tone: 'green', style: 'done' },
              { r: 5, c: 7, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'A', value: '18', tone: 'green' },
              { label: 'C', value: '20', tone: 'green' },
              { label: 'B', value: '26' },
            ],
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
        'The whole solution is one sort. The less function compares two points by x² + y², the score we wrote under each tent. Then the front k points are returned.',
      ],
      note: 'Picking only the k smallest with a heap or quickselect can be faster, but sorting is the simplest.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc kClosest(points [][]int, k int) [][]int {\n\tsort.Slice(points, func(i, j int) bool {\n\t\treturn points[i][0]*points[i][0]+points[i][1]*points[i][1] < points[j][0]*points[j][0]+points[j][1]*points[j][1]\n\t})\n\treturn points[:k]\n}\n',
        notes: [
          {
            match: 'sort.Slice(points',
            note: 'line the tents up by score',
            tone: 'green',
            role: 'sort',
            why: 'Once the tents are sorted nearest first, the answer is simply the front of the list.',
          },
          {
            match: 'return points[i][0]*points[i][0]',
            note: 'compare x² + y²: no square roots',
            tone: 'purple',
            role: 'compare',
            why: 'A bigger x² + y² always means a bigger distance, so comparing scores (18 < 20 < 26) gives the right order without √.',
          },
          {
            match: 'return points[:k]',
            note: 'the first k are the nearest',
            tone: 'orange',
            role: 'result',
            why: 'After the sort, the first k = 2 points are A and C, the two closest tents.',
          },
        ],
        cost: {
          time: 'one sort of n points → O(n log n)',
          space: 'sorts in place → O(log n) for the sort itself',
        },
      },
    },
  ],
};

export default spec;
