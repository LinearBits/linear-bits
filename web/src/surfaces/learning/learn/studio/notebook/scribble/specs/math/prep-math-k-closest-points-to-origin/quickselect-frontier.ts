import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: points [[3, 3], [5, -1], [-2, 4]], k = 2 → [[3, 3], [-2, 4]] (the reference spec's camp).
 * Scores: A (3, 3) 18, B (5, -1) 26, C (-2, 4) 20. target = k - 1 = 1.
 * Trace from a Go run of the alternate (instrumented partitionClosest / kClosest):
 *   partition [0..2], pivot C 20: index 0 A 18 ≤ 20 → swap with store 0, store 1;
 *     index 1 B 26 > 20 → skip; pivot into 1 → [A, C, B]; pivot 1 == target → break.
 *   sort.Slice(points[:2]): A 18 before C 20, nothing moves → [[3, 3], [-2, 4]].
 * Second walk (same three tents, listed C, B, A) shows a miss, which the camp order never hits:
 *   partition [0..2], pivot A 18: C 20 skip, B 26 skip; pivot into 0 → [A, B, C];
 *     0 < target → left = 1.
 *   partition [1..2], pivot C 20: B 26 skip; pivot into 1 → [A, C, B]; 1 == target → break.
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
  solution: {
    approachId: 'quickselect-frontier',
    label: 'Quickselect frontier',
    file: 'variants/quickselect-frontier.go',
  },
  title: 'K Closest Points by quickselect',
  kicker: 'Split the camp around a pivot tent until the near two sit up front',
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
        footer: 'This time: split the tents around one, not sort them all.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort them all, or split around one?',
      tone: 'pink',
      body: [
        'The main way sorts **every** tent by x² + y² and keeps the first k.',
        'Quickselect only needs the [[green|nearest k]] up front. It picks a pivot tent, moves every tent no farther than it to its left, and repeats on one side only. At the end it sorts just those k tents.',
      ],
      note: 'About n + k log k steps on average. The pivot is always the last tent, so an unlucky order can cost about n² instead.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the 2 nearest',
        cards: [
          {
            title: 'Sort them all',
            lines: ['score every tent', 'sort the whole list', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Quickselect',
            lines: ['split around a pivot', 'keep only one side', 'sort just the first k'],
            value: 'O(n) avg',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow quickselect.',
      },
    },
    {
      id: 'score',
      label: 'Score each tent',
      title: 'Give every tent its x² + y²',
      tone: 'purple',
      body: [
        'Like the main way, compare **squared** distances, x² + y²: a bigger square always has a bigger root, so no square roots are needed.',
        'Minus signs vanish when you square: (−2)² = 4.',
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
            hint: 'A: 9 + 9 = 18. B: 25 + 1 = 26. C: 4 + 16 = 20.',
            values: [
              ['A', 'B', 'C'],
              ['3,3', '5,-1', '-2,4'],
              [18, 26, 20],
            ],
            marks: [
              { row: 2, from: 0, tone: 'blue', style: 'fill' },
              { row: 2, from: 1, tone: 'purple', style: 'fill' },
              { row: 2, from: 2, tone: 'pink', style: 'fill' },
            ],
            say: { text: 'smaller score = nearer tent', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Where the pivot lands',
      title: 'The pivot lands where sorting would',
      tone: 'orange',
      body: [
        'Split the list around a [[purple|pivot]] tent: tents no farther than it go to its left, the rest go to its right. The pivot then sits on the very spot a full sort would give it.',
        'Compare that spot with the **frontier**, spot k − 1 (spot 1 when k = 2), and you know which side to keep.',
      ],
      note: 'Spots count from 0, so the k nearest fill spots 0 to k − 1.',
      scene: {
        kind: 'cards',
        headline: 'Where did the pivot land?',
        cards: [
          {
            title: 'On k − 1',
            lines: ['spots 0 to k − 1', 'are the k nearest'],
            value: 'stop',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
          {
            title: 'Before k − 1',
            lines: ['too few up front', 'split the right'],
            value: 'go right',
            tone: 'blue',
          },
          {
            title: 'After k − 1',
            lines: ['too many up front', 'split the left'],
            value: 'go left',
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Split around C',
      title: 'Split the camp around tent C',
      tone: 'green',
      body: [
        'The pivot is the **last** tent of the range: C, score 20. [[blue|store]] marks the spot where the next near tent goes.',
        '[[orange|index]] walks the range. A tent with score ≤ 20 swaps into store’s spot, and store moves on. At the end the pivot swaps into store’s spot.',
      ],
      scene: {
        kind: 'array',
        headline: 'Range 0 to 2, pivot C (20)',
        rows: [
          { label: 'tent', values: ['A', 'B', 'C'] },
          { label: 'x² + y²', values: [18, 26, 20] },
        ],
        frames: [
          {
            hint: 'Pivot = the last tent, C (20). store = 0. The frontier is spot k − 1 = 1.',
            pointers: [{ row: 1, at: 0, label: 'store', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
          },
          {
            hint: 'index 0: A (18) ≤ 20. Swap A with spot 0, itself. store moves to 1.',
            pointers: [
              { row: 1, at: 0, label: 'index', tone: 'orange' },
              { row: 1, at: 1, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
              { label: '18 ≤ 20', value: 'near side', tone: 'green' },
            ],
          },
          {
            hint: 'index 1: B (26) > 20. Leave it where it is; store stays 1.',
            pointers: [
              { row: 1, at: 1, label: 'index', tone: 'orange' },
              { row: 1, at: 1, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
              { label: '26 > 20', value: 'far side', tone: 'red' },
            ],
          },
          {
            hint: 'Scan done. Swap the pivot C into store’s spot 1; B moves to the end.',
            values: [
              ['A', 'C', 'B'],
              [18, 20, 26],
            ],
            pointers: [{ row: 1, at: 1, label: 'store', tone: 'blue' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'purple', both: true, label: 'swap' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'pivot at', value: 'spot 1', tone: 'purple' }],
          },
          {
            hint: 'C landed on spot 1, the frontier. Everything up to it is nearer: stop!',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'pivot at', value: 'spot 1', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
            say: { text: 'one split was enough', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'miss',
      label: 'A pivot that misses',
      title: 'When the pivot misses the frontier',
      tone: 'blue',
      body: [
        'The camp order got lucky. Say the same tents were listed [[blue|C, B, A]]: now A, the nearest tent, is the pivot, and it lands on spot 0, short of the frontier.',
        'Too few tents up front, so left jumps to 1 and only spots 1 to 2 get split again. Spot 0 is settled and never split again.',
      ],
      note: 'Each miss throws away the side that cannot hold the frontier.',
      scene: {
        kind: 'array',
        headline: 'Listed C, B, A',
        rows: [
          { label: 'tent', values: ['C', 'B', 'A'] },
          { label: 'x² + y²', values: [20, 26, 18] },
        ],
        frames: [
          {
            hint: 'Range 0 to 2. Pivot = the last tent, A (18). store = 0.',
            pointers: [{ row: 1, at: 0, label: 'store', tone: 'blue' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'range', value: '0 to 2', tone: 'teal' },
              { label: 'pivot', value: 'A = 18', tone: 'purple' },
            ],
          },
          {
            hint: 'index 0: C (20) > 18. Leave it.',
            pointers: [
              { row: 1, at: 0, label: 'index', tone: 'orange' },
              { row: 1, at: 0, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: 'A = 18', tone: 'purple' }],
          },
          {
            hint: 'index 1: B (26) > 18. Leave it too; store is still 0.',
            pointers: [
              { row: 1, at: 1, label: 'index', tone: 'orange' },
              { row: 1, at: 0, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'pivot', value: 'A = 18', tone: 'purple' }],
          },
          {
            hint: 'Swap A into spot 0. It landed on 0, before the frontier 1: left = 1.',
            values: [
              ['A', 'B', 'C'],
              [18, 26, 20],
            ],
            pointers: [{ row: 1, at: 1, label: 'left', tone: 'teal' }],
            hops: [{ row: 1, from: 0, to: 2, tone: 'purple', both: true, label: 'swap' }],
            board: [
              { label: 'pivot at', value: 'spot 0', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
            say: { text: 'too few up front → split the right side', tone: 'blue' },
          },
          {
            hint: 'Range 1 to 2. Pivot = C (20), store = 1. index 1: B (26) > 20, leave it.',
            pointers: [
              { row: 1, at: 1, label: 'index', tone: 'orange' },
              { row: 1, at: 1, label: 'store', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'range', value: '1 to 2', tone: 'teal' },
              { label: 'pivot', value: 'C = 20', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap C into spot 1. It landed on the frontier: stop!',
            values: [
              ['A', 'C', 'B'],
              [18, 20, 26],
            ],
            hops: [{ row: 1, from: 1, to: 2, tone: 'purple', both: true, label: 'swap' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'pivot at', value: 'spot 1', tone: 'purple' },
              { label: 'frontier', value: 'spot 1', tone: 'green' },
            ],
            say: { text: 'two splits, same near pair: A and C', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sort-front',
      label: 'Sort the front k',
      title: 'Sort just the first k tents',
      tone: 'teal',
      body: [
        'Quickselect only promises the right tents in spots 0 to k − 1, not their order. So the code sorts that front part: k tents instead of all n.',
        'Here A (18) already sits before C (20), so nothing moves.',
      ],
      note: 'The answer is points[:k], a slice of the rearranged input list.',
      scene: {
        kind: 'array',
        headline: 'sort.Slice(points[:2])',
        rows: [
          { label: 'tent', values: ['A', 'C', 'B'] },
          { label: 'x² + y²', values: [18, 20, 26] },
        ],
        frames: [
          {
            hint: 'The front k = 2 spots: A and C. B, past the frontier, is never sorted.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { row: 1, from: 2, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '18 < 20: already in order. Return points[:2].',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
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
      note: 'Answer: (3, 3) and (−2, 4).',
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
      id: 'cost',
      label: 'Lucky or not',
      title: 'Fast on average, slow when unlucky',
      tone: 'purple',
      body: [
        'If each pivot lands near the middle, every split halves the range: n + n/2 + n/4 + … is about **2n** looks.',
        'But the pivot is always the last tent. If the list is already sorted near to far and k is small, the last tent is the farthest every time, the range shrinks by just one, and the looks add up to about [[red|n²/2]].',
      ],
      note: 'Either way, the final sort adds k log k for the front k tents.',
      scene: {
        kind: 'cards',
        headline: 'Looks needed for n tents',
        cards: [
          {
            title: 'Lucky pivots',
            lines: ['each split halves', 'n + n/2 + n/4 + …', 'about 2n looks'],
            value: 'O(n)',
            tone: 'green',
            icon: 'trophy',
          },
          {
            title: 'Unlucky pivots',
            lines: ['pivot is the farthest', 'range shrinks by 1', 'n + (n − 1) + …'],
            value: 'O(n²)',
            tone: 'red',
            icon: 'bomb',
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
        'partitionClosest is one split: pivot is the range’s last tent, store collects the near ones. kClosest keeps splitting one side until the pivot lands on target = k − 1, then sorts the front k.',
      ],
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc pointDistance(point []int) int {\n\treturn point[0]*point[0] + point[1]*point[1]\n}\n\nfunc partitionClosest(points [][]int, left, right int) int {\n\tpivotDistance := pointDistance(points[right])\n\tstore := left\n\tfor index := left; index < right; index++ {\n\t\tif pointDistance(points[index]) <= pivotDistance {\n\t\t\tpoints[index], points[store] = points[store], points[index]\n\t\t\tstore++\n\t\t}\n\t}\n\tpoints[store], points[right] = points[right], points[store]\n\treturn store\n}\n\nfunc kClosest(points [][]int, k int) [][]int {\n\tif k <= 0 || len(points) == 0 {\n\t\treturn [][]int{}\n\t}\n\ttarget := k - 1\n\tleft, right := 0, len(points)-1\n\tfor left <= right {\n\t\tpivot := partitionClosest(points, left, right)\n\t\tif pivot == target {\n\t\t\tbreak\n\t\t}\n\t\tif pivot < target {\n\t\t\tleft = pivot + 1\n\t\t} else {\n\t\t\tright = pivot - 1\n\t\t}\n\t}\n\tsort.Slice(points[:k], func(left, right int) bool {\n\t\treturn pointDistance(points[left]) < pointDistance(points[right])\n\t})\n\treturn points[:k]\n}\n',
        notes: [
          {
            match: 'func pointDistance',
            note: 'a tent’s score: x² + y²',
            tone: 'purple',
            role: 'setup',
            why: 'Comparing squared distances ranks tents the same as real distances, with no square root.',
          },
          {
            match: 'return point[0]*point[0] + point[1]*point[1]',
            note: 'A: 9 + 9 = 18',
            tone: 'purple',
            role: 'result',
            why: 'Whole-number maths only, so scores like 18, 26, 20 compare exactly.',
          },
          {
            match: 'pivotDistance := pointDistance(points[right])',
            note: 'pivot = last tent of the range',
            tone: 'purple',
            role: 'setup',
            why: 'Every tent is split by this score: C’s 20. Always taking the last tent is simple but can be unlucky.',
          },
          {
            match: 'store := left',
            note: 'where the next near tent goes',
            tone: 'blue',
            role: 'setup',
            why: 'Everything before store is no farther than the pivot.',
          },
          {
            match: 'for index := left; index < right; index++',
            note: 'visit every tent but the pivot',
            tone: 'blue',
            role: 'loop',
            why: 'One walk over the range sorts each tent to the near or far side.',
          },
          {
            match: 'if pointDistance(points[index]) <= pivotDistance',
            note: 'no farther than the pivot?',
            tone: 'green',
            role: 'compare',
            why: 'A’s 18 is not more than 20, so A belongs on the near side; B’s 26 stays put.',
          },
          {
            match: 'points[index], points[store] = points[store], points[index]',
            note: 'swap it to the near side',
            tone: 'green',
            role: 'move',
            why: 'Swapping in place means no second list is needed.',
          },
          {
            match: 'store++',
            note: 'the near side grows by one',
            tone: 'blue',
            role: 'update',
            why: 'The next near tent goes one spot further right.',
          },
          {
            match: 'points[store], points[right] = points[right], points[store]',
            note: 'the pivot lands on store’s spot',
            tone: 'purple',
            role: 'move',
            why: 'Now everything left of it is nearer and everything right is farther, so its spot is final: C at 1.',
          },
          {
            match: 'return store',
            note: 'where the pivot landed',
            tone: 'purple',
            role: 'result',
            why: 'The caller compares this spot with the frontier k − 1.',
          },
          {
            match: 'if k <= 0 || len(points) == 0',
            note: 'nothing to pick',
            tone: 'red',
            role: 'guard',
            why: 'With no tents or k = 0 there is no frontier to look for.',
          },
          {
            match: 'return [][]int{}',
            note: 'an empty answer',
            tone: 'red',
            role: 'result',
            why: 'No tents are asked for, so the list is empty.',
          },
          {
            match: 'target := k - 1',
            note: 'the frontier spot',
            tone: 'orange',
            role: 'setup',
            why: 'Spots count from 0, so the k nearest fill spots 0 to k − 1: target is 1.',
          },
          {
            match: 'left, right := 0, len(points)-1',
            note: 'the whole camp to start',
            tone: 'blue',
            role: 'setup',
            why: 'The frontier could be anywhere until the first split narrows it.',
          },
          {
            match: 'for left <= right',
            note: 'keep splitting the side that matters',
            tone: 'blue',
            role: 'loop',
            why: 'Only one side can hold the frontier, so the other is thrown away: O(n) work on average, O(n²) if every pivot is unlucky.',
          },
          {
            match: 'pivot := partitionClosest(points, left, right)',
            note: 'split around the last tent',
            tone: 'purple',
            role: 'recurse',
            why: 'The pivot lands where a full sort would put it, without sorting anything else.',
          },
          {
            match: 'if pivot == target',
            note: 'landed on the frontier: stop',
            tone: 'green',
            role: 'compare',
            why: 'C landed on spot 1, so spots 0 and 1 already hold the 2 nearest.',
          },
          {
            match: 'break',
            note: 'the front k are the nearest',
            tone: 'green',
            role: 'guard',
            why: 'No more splitting is needed; the work stops early.',
          },
          {
            match: 'if pivot < target',
            note: 'landed before the frontier?',
            tone: 'blue',
            role: 'compare',
            why: 'Too few tents are known to be near, so the frontier lies to the right.',
          },
          {
            match: 'left = pivot + 1',
            note: 'too few up front: go right',
            tone: 'blue',
            role: 'move',
            why: 'Everything up to the pivot is already near; only the right side needs splitting.',
          },
          {
            match: 'right = pivot - 1',
            note: 'too many up front: go left',
            tone: 'blue',
            role: 'move',
            why: 'The frontier is left of the pivot, so the far side is thrown away.',
          },
          {
            match: 'sort.Slice(points[:k], func(left, right int) bool',
            note: 'sort only the front k',
            tone: 'teal',
            role: 'sort',
            why: 'Only k tents are sorted, k log k, instead of the whole camp.',
          },
          {
            match: 'return pointDistance(points[left]) < pointDistance(points[right])',
            note: 'nearer score first',
            tone: 'teal',
            role: 'compare',
            why: 'A’s 18 comes before C’s 20, so nothing moves here.',
          },
          {
            match: 'return points[:k]',
            note: 'the k nearest tents',
            tone: 'pink',
            role: 'result',
            why: 'The answer is a slice of the rearranged input: (3, 3) and (−2, 4), with no new list built.',
          },
        ],
        cost: {
          time: 'average O(n + k log k); unlucky O(n² + k log k)',
          space: 'splits in place; the k-sort uses O(log k)',
        },
      },
    },
  ],
};

export default spec;
