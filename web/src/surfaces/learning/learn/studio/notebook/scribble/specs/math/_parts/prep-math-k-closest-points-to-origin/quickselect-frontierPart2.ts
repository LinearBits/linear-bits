import type { SpecStep } from '../../../../spec/scribbleSpec';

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

export const stepsPart2: SpecStep[] = [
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
];
