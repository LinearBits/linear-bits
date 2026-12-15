import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: nums = [5, 2, 8, 1, 6, 4] → 0 (team 8 + 1 + 4 = 13 vs 5 + 2 + 6 = 13).
 * Grid row k: left-half sums using k kids | right-half sums using 3 − k kids.
 */

const e = '';
const kids = [5, 2, 8, 1, 6, 4];

const emptyLists: SpecCell[][] = [
  [e, e, e, '+', e, e, e],
  [e, e, e, '+', e, e, e],
  [e, e, e, '+', e, e, e],
  [e, e, e, '+', e, e, e],
];
const leftOnly: SpecCell[][] = [
  [0, e, e, '+', e, e, e],
  [5, 2, 8, '+', e, e, e],
  [7, 13, 10, '+', e, e, e],
  [15, e, e, '+', e, e, e],
];
const unsorted: SpecCell[][] = [
  [0, e, e, '+', 11, e, e],
  [5, 2, 8, '+', 7, 5, 10],
  [7, 13, 10, '+', 1, 6, 4],
  [15, e, e, '+', 0, e, e],
];
const sorted: SpecCell[][] = [
  [0, e, e, '+', 11, e, e],
  [5, 2, 8, '+', 5, 7, 10],
  [7, 13, 10, '+', 1, 4, 6],
  [15, e, e, '+', 0, e, e],
];

const lists: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0+3', '1+2', '2+1', '3+0'],
  colLabels: ['L', 'L', 'L', e, 'R', 'R', 'R'],
};

const spec: ScribbleSpec = {
  itemId: 'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
  title: 'How Partition Into Two Halves works',
  kicker: 'Six kids, a tug-of-war rope, and two teams of three as even as possible',
  steps: [
    {
      id: 'story',
      label: 'Tug-of-war',
      title: 'Make the teams fair',
      tone: 'teal',
      body: [
        'Six kids want a tug-of-war. Their strengths are [[blue|5, 2, 8, 1, 6, 4]]. Split them into two teams of **exactly three**.',
        'Make the two teams’ total strengths as close as possible. What is the smallest gap?',
      ],
      note: 'All six add up to 26, so a perfect split would be 13 vs 13.',
      scene: {
        kind: 'story',
        headline: 'Two teams of three, as even as possible',
        props: [
          { icon: 'person', label: 'Six kids', sub: '5 2 8 1 6 4', tone: 'blue' },
          { icon: 'flag', label: 'Two teams', sub: 'three kids each', tone: 'orange' },
          { icon: 'magnifier', label: 'Smallest gap', sub: '|team A − team B|', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'split', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Total 26: we want team A as close to 13 as we can.',
      },
    },
    {
      id: 'every-team',
      label: 'Every team?',
      title: 'Try every team?',
      tone: 'pink',
      body: [
        'Six kids make only 20 possible teams of three — easy to try. But the problem allows **30 kids**.',
        'Choosing 15 of 30 kids can be done in over 155 million ways. Too many.',
      ],
      note: 'Once we know team A’s total S, the gap is just |26 − 2 × S|.',
      scene: {
        kind: 'growth',
        headline: 'Ways to pick team A (half the kids)',
        icon: 'person',
        rows: [
          { left: '6 kids', right: '20 teams' },
          { left: '20 kids', right: '184,756 teams' },
          { left: '30 kids', right: '155 million' },
        ],
        mood: 'dizzy',
        footer: 'Idea: split the line, and solve each half on its own.',
      },
    },
    {
      id: 'halves',
      label: 'Split the line',
      title: 'Meet in the middle',
      tone: 'orange',
      body: [
        'Cut the line of kids in half: [[blue|5 2 8]] on the left, [[orange|1 6 4]] on the right. Team A takes **k** kids from the left half and **3 − k** from the right.',
        'Each half has only 2³ = 8 ways to pick kids. Two small lists instead of one huge one.',
      ],
      note: 'For 30 kids: two halves of 2¹⁵ = 32,768 sums each, not 155 million teams.',
      scene: {
        kind: 'array',
        headline: 'Team A = k from the left + 3 − k from the right',
        rows: [{ label: 'kids', values: kids }],
        frames: [
          {
            hint: 'Left half: kids 0–2. Right half: kids 3–5.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 5, tone: 'orange', style: 'bracket' },
            ],
          },
          {
            hint: 'For example, k = 2: take 5 and 8 from the left, 1 from the right. S = 14, gap 2.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, to: 5, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'teal', style: 'ring' },
              { from: 2, tone: 'teal', style: 'ring' },
              { from: 3, tone: 'teal', style: 'ring' },
            ],
            board: [
              { label: 'team A', value: '5 + 8 + 1 = 14', tone: 'teal' },
              { label: 'gap', value: '|26 − 28| = 2', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'lists',
      label: 'List each half',
      title: 'List every sum, by team size',
      tone: 'blue',
      body: [
        'For each half, add up every possible pick and file the sum by **how many kids** it uses.',
        'Row k pairs the left sums with k kids and the right sums with 3 − k kids. So every pair in a row makes a team of exactly three.',
      ],
      note: 'The right rows get sorted — that makes them quick to search.',
      scene: {
        ...lists,
        headline: 'left sums  +  right sums',
        cells: emptyLists,
        frames: [
          {
            hint: 'Left half 5 2 8: pick 0 kids → 0; 1 kid → 5, 2, 8; 2 kids → 7, 13, 10; all 3 → 15.',
            values: leftOnly,
            marks: [{ r: 0, c: 0, r2: 3, c2: 2, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Right half 1 6 4, filed in reverse: row 1 gets the 2-kid sums 7, 5, 10.',
            values: unsorted,
            marks: [{ r: 0, c: 4, r2: 3, c2: 6, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Sort every right row, smallest first: 5 7 10 and 1 4 6.',
            values: sorted,
            marks: [
              { r: 1, c: 4, c2: 6, tone: 'orange', style: 'ring' },
              { r: 2, c: 4, c2: 6, tone: 'orange', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Look it up fast',
      title: 'Binary search for a partner',
      tone: 'purple',
      body: [
        'Holding a left sum, we want a right sum near [[green|13 − left sum]]. In a sorted row, **binary search** finds the first sum that is at least that big.',
        'The best partner is that sum or the one just before it. Here: left sum 5 needs about 8, in the row 5 7 10.',
      ],
      note: 'A row of 6,435 sums takes about 13 looks, not 6,435.',
      scene: {
        kind: 'array',
        headline: 'Need ≈ 8 in the row 5 7 10',
        rows: [{ label: 'right', values: [5, 7, 10] }],
        frames: [
          {
            hint: 'Look in the middle: 7. Is 7 ≥ 8? No — so the answer is to its right.',
            pointers: [{ at: 1, label: 'mid', tone: 'purple' }],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'need', value: '8', tone: 'green' }],
          },
          {
            hint: 'Middle of what is left: 10. Is 10 ≥ 8? Yes — the first big-enough sum.',
            pointers: [{ at: 2, label: 'mid', tone: 'purple' }],
            marks: [
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'need', value: '8', tone: 'green' }],
          },
          {
            hint: 'idx = 2. Try 10 (5 + 10 = 15, gap 4) and the one before, 7 (12, gap 2).',
            pointers: [
              { at: 2, label: 'idx', tone: 'purple' },
              { at: 1, label: 'idx−1', tone: 'teal' },
            ],
            marks: [{ from: 1, to: 2, tone: 'green', style: 'ring' }],
            board: [
              { label: '5 + 10', value: 'gap 4', tone: 'orange' },
              { label: '5 + 7', value: 'gap 2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Find the best pair',
      title: 'Every left sum finds its partner',
      tone: 'green',
      body: [
        'Go through every left sum, row by row. Binary-search its row on the right, try the two nearest sums, and keep the **smallest gap** seen.',
        '[[blue|Blue]]: the left sum. [[orange|Ringed]]: the nearest right sums. [[green|Shaded]]: the better partner. gap = |26 − 2 × (left + right)|.',
      ],
      note: 'The code doesn’t stop at gap 0 — it checks every left sum.',
      scene: {
        ...lists,
        headline: 'left sum + right partner ≈ 13',
        cells: sorted,
        frames: [
          {
            hint: 'Row 0+3: left 0 needs ≈ 13. Only 11 is there: S = 11, gap 4.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, tone: 'green', style: 'fill' },
              { r: 0, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 0 = 13', tone: 'green' },
              { label: 'pair', value: '0 + 11 → gap 4', tone: 'green' },
              { label: 'best gap', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Left 5 needs ≈ 8: 10 gives gap 4, 7 gives S = 12, gap 2.',
            marks: [
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 1, c: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 5, c2: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 5 = 8', tone: 'green' },
              { label: 'pair', value: '5 + 7 → gap 2', tone: 'green' },
              { label: 'best gap', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Left 2 needs ≈ 11: everything is smaller, so try 10. S = 12, gap 2.',
            marks: [
              { r: 1, c: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 6, tone: 'green', style: 'fill' },
              { r: 1, c: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 2 = 11', tone: 'green' },
              { label: 'pair', value: '2 + 10 → gap 2', tone: 'green' },
              { label: 'best gap', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Left 8 needs ≈ 5: the row has a 5! S = 13, gap 0.',
            marks: [
              { r: 1, c: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'fill' },
              { r: 1, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 8 = 5', tone: 'green' },
              { label: 'pair', value: '8 + 5 → gap 0', tone: 'pink' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2+1: left 7 needs ≈ 6: 6 gives 13 (gap 0), 4 gives 11 (gap 4).',
            marks: [
              { r: 2, c: 0, tone: 'blue', style: 'fill' },
              { r: 2, c: 6, tone: 'pink', style: 'fill' },
              { r: 2, c: 5, c2: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 7 = 6', tone: 'green' },
              { label: 'pair', value: '7 + 6 → gap 0', tone: 'pink' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Left 13 needs ≈ 0: the smallest is 1. S = 14, gap 2.',
            marks: [
              { r: 2, c: 1, tone: 'blue', style: 'fill' },
              { r: 2, c: 4, tone: 'green', style: 'fill' },
              { r: 2, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 13 = 0', tone: 'green' },
              { label: 'pair', value: '13 + 1 → gap 2', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Left 10 needs ≈ 3: 4 gives 14 (gap 2), 1 gives 11 (gap 4).',
            marks: [
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 5, tone: 'green', style: 'fill' },
              { r: 2, c: 4, c2: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 10 = 3', tone: 'green' },
              { label: 'pair', value: '10 + 4 → gap 2', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3+0: left 15 needs ≈ −2: only 0 is there. S = 15, gap 4. Done!',
            marks: [
              { r: 3, c: 0, tone: 'blue', style: 'fill' },
              { r: 3, c: 4, tone: 'green', style: 'fill' },
              { r: 3, c: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '13 − 15 = −2', tone: 'green' },
              { label: 'pair', value: '15 + 0 → gap 4', tone: 'green' },
              { label: 'best gap', value: '0', tone: 'pink' },
            ],
            say: { text: 'Smallest gap seen: 0', tone: 'pink' },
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
        'Left sum 8 (the kid with 8) plus right sum 5 (the kids with 1 and 4) makes [[teal|13]]. The other three, 5 + 2 + 6, also make [[orange|13]].',
        'The gap is |13 − 13| = [[pink|0]] — a perfectly fair tug-of-war.',
      ],
      note: 'Answer: 0.',
      scene: {
        kind: 'array',
        headline: 'Team A: 8, 1, 4 — team B: 5, 2, 6',
        rows: [{ label: 'kids', values: kids }],
        frames: [
          {
            hint: 'Team A = 8 + 1 + 4 = 13. Team B = 5 + 2 + 6 = 13.',
            marks: [
              { from: 2, tone: 'teal', style: 'fill' },
              { from: 3, tone: 'teal', style: 'fill' },
              { from: 5, tone: 'teal', style: 'fill' },
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'team A', value: '13', tone: 'teal' },
              { label: 'team B', value: '13', tone: 'orange' },
              { label: 'answer', value: '0', tone: 'pink' },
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
        'The code splits the kids, lists each half’s sums by size, sorts the right lists, and binary-searches a partner for every left sum.',
      ],
      note: 'sort.Search is Go’s binary search: it returns the first index where the test is true.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc absInt(x int) int {\n\tif x < 0 {\n\t\treturn -x\n\t}\n\treturn x\n}\n\nfunc minimumDifference(nums []int) int {\n\tn := len(nums) / 2\n\ttotal := 0\n\tfor _, x := range nums {\n\t\ttotal += x\n\t}\n\tleft, right := nums[:n], nums[n:]\n\tls, rs := genSubsetSums(left), genSubsetSums(right)\n\tfor i := range rs {\n\t\tsort.Ints(rs[i])\n\t}\n\tres := 1 << 30\n\ttarget := total / 2\n\tfor sz := 0; sz <= n; sz++ {\n\t\trSz := n - sz\n\t\tfor _, lSum := range ls[sz] {\n\t\t\tt := target - lSum\n\t\t\tarr := rs[rSz]\n\t\t\tidx := sort.Search(len(arr), func(i int) bool { return arr[i] >= t })\n\t\t\tif idx < len(arr) {\n\t\t\t\td := absInt(total - 2*(lSum+arr[idx]))\n\t\t\t\tif d < res {\n\t\t\t\t\tres = d\n\t\t\t\t}\n\t\t\t}\n\t\t\tif idx > 0 {\n\t\t\t\td := absInt(total - 2*(lSum+arr[idx-1]))\n\t\t\t\tif d < res {\n\t\t\t\t\tres = d\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n\nfunc genSubsetSums(arr []int) [][]int {\n\tk := len(arr)\n\tsums := make([][]int, k+1)\n\tfor mask := 0; mask < (1 << k); mask++ {\n\t\ts, cnt := 0, 0\n\t\tfor i := 0; i < k; i++ {\n\t\t\tif mask&(1<<i) != 0 {\n\t\t\t\ts += arr[i]\n\t\t\t\tcnt++\n\t\t\t}\n\t\t}\n\t\tsums[cnt] = append(sums[cnt], s)\n\t}\n\treturn sums\n}\n',
        notes: [
          {
            match: 'if x < 0',
            note: 'negative? flip the sign',
            tone: 'purple',
            role: 'compare',
            why: 'A gap is a distance, so it can’t be negative.',
          },
          {
            match: 'return -x',
            note: 'the size of a negative gap',
            tone: 'purple',
            role: 'result',
            why: '−4 and 4 are the same distance between teams.',
          },
          {
            match: 'return x',
            note: 'already the distance',
            tone: 'purple',
            role: 'result',
            why: 'A gap that isn’t negative is already its size.',
          },
          {
            match: 'n := len(nums) / 2',
            note: 'team size: 3 kids',
            tone: 'teal',
            role: 'setup',
            why: 'Each team gets exactly half the kids, and each half of the line has n kids too.',
          },
          {
            match: 'total := 0',
            note: 'the total strength',
            tone: 'teal',
            role: 'setup',
            why: 'Knowing the total lets one team’s sum tell us the other team’s sum.',
          },
          {
            match: 'for _, x := range nums',
            note: 'add up every kid',
            tone: 'teal',
            role: 'loop',
            why: 'We need the strength of all six kids together.',
          },
          {
            match: 'total += x',
            note: 'everyone’s strength, added up',
            tone: 'teal',
            role: 'update',
            why: '5 + 2 + 8 + 1 + 6 + 4 = 26.',
          },
          {
            match: 'left, right := nums[:n], nums[n:]',
            note: 'cut the line in half',
            tone: 'orange',
            role: 'setup',
            why: 'Each half has only 2³ = 8 picks — two small lists instead of one huge one.',
          },
          {
            match: 'ls, rs := genSubsetSums',
            note: 'every sum, filed by team size',
            tone: 'blue',
            role: 'recurse',
            why: 'Row k lists the sums using k kids, so pairs in a row always make a team of exactly three.',
          },
          {
            match: 'for i := range rs',
            note: 'every right row…',
            tone: 'blue',
            role: 'loop',
            why: 'Each row is searched later, and binary search needs sorted rows.',
          },
          {
            match: 'sort.Ints(rs[i])',
            note: 'sort each right row',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted sums let binary search find a near partner fast.',
          },
          {
            match: 'res := 1 << 30',
            note: 'best gap so far: huge',
            tone: 'pink',
            role: 'setup',
            why: 'Any real team split beats this starting value.',
          },
          {
            match: 'target := total / 2',
            note: 'half the total: 13',
            tone: 'teal',
            role: 'setup',
            why: 'A perfectly fair team has strength 13, so we aim for that.',
          },
          {
            match: 'for sz := 0; sz <= n; sz++',
            note: 'k kids from the left half',
            tone: 'orange',
            role: 'loop',
            why: 'Team A can take 0, 1, 2 or 3 kids from the left half.',
          },
          {
            match: 'rSz := n - sz',
            note: 'k from the left, n − k from the right',
            tone: 'orange',
            role: 'setup',
            why: 'The rest of team A comes from the right half, so the team always has three kids.',
          },
          {
            match: 'for _, lSum := range ls[sz]',
            note: 'every left sum of that size',
            tone: 'blue',
            role: 'loop',
            why: 'Each left pick needs its own best partner from the right.',
          },
          {
            match: 't := target - lSum',
            note: 'the partner we hope for',
            tone: 'green',
            role: 'setup',
            why: 'Left sum 8 needs about 13 − 8 = 5 from the right to reach a fair 13.',
          },
          {
            match: 'arr := rs[rSz]',
            note: 'the matching right row',
            tone: 'orange',
            role: 'lookup',
            why: 'Only right sums with the right number of kids can complete the team.',
          },
          {
            match: 'idx := sort.Search',
            note: 'binary search: first sum ≥ need',
            tone: 'purple',
            role: 'lookup',
            why: 'In a sorted row, the best partner is this sum or the one just before it.',
          },
          {
            match: 'if idx < len(arr)',
            note: 'is there a sum that big?',
            tone: 'green',
            role: 'guard',
            why: 'If every right sum is too small, there is no sum at or above the need.',
          },
          {
            match: 'lSum+arr[idx]))',
            note: 'gap with that sum…',
            tone: 'green',
            role: 'setup',
            why: 'Team A has lSum + partner; the other team has the rest, so the gap is |total − 2 × team A|.',
          },
          {
            match: 'if d < res',
            note: 'smaller gap?',
            tone: 'pink',
            role: 'compare',
            why: 'We want the smallest gap over every pair.',
          },
          {
            match: 'res = d',
            note: 'keep the fairest split',
            tone: 'pink',
            role: 'update',
            why: '8 with 1 + 4 makes 13 vs 13: gap [[pink|0]].',
          },
          {
            match: 'if idx > 0',
            note: 'a smaller sum just before it?',
            tone: 'green',
            role: 'guard',
            why: 'The sum just below the need might be even closer.',
          },
          {
            match: 'lSum+arr[idx-1]))',
            note: '…and with the one just before it',
            tone: 'green',
            role: 'setup',
            why: 'Trying both neighbours of the target finds the nearest partner.',
          },
          {
            match: 'if d < res',
            note: 'smaller gap?',
            tone: 'pink',
            role: 'compare',
            why: 'The lower neighbour may give a fairer split.',
          },
          {
            match: 'res = d',
            note: 'keep the fairest split',
            tone: 'pink',
            role: 'update',
            why: 'Remember the best gap found so far.',
          },
          {
            match: 'return res',
            note: 'the smallest gap',
            tone: 'pink',
            role: 'result',
            why: 'The best split is 8 + 1 + 4 vs 5 + 2 + 6: gap [[pink|0]].',
          },
          {
            match: 'k := len(arr)',
            note: 'kids in this half: 3',
            tone: 'blue',
            role: 'setup',
            why: 'Each kid in the half is either picked or not, so there are 2^k picks.',
          },
          {
            match: 'sums := make',
            note: 'one list per team size',
            tone: 'blue',
            role: 'setup',
            why: 'Sums are filed by how many kids they use, from 0 to k.',
          },
          {
            match: 'for mask := 0',
            note: 'every pick from this half (2^k)',
            tone: 'blue',
            role: 'loop',
            why: 'Each mask’s bits say which kids are picked.',
          },
          {
            match: 's, cnt := 0, 0',
            note: 'this pick’s sum and size',
            tone: 'blue',
            role: 'setup',
            why: 'Both start empty for every new pick.',
          },
          {
            match: 'for i := 0; i < k; i++',
            note: 'look at each kid',
            tone: 'blue',
            role: 'loop',
            why: 'Check every bit of the mask.',
          },
          {
            match: 'if mask&(1<<i) != 0',
            note: 'is kid i picked?',
            tone: 'blue',
            role: 'compare',
            why: 'Bit i set means this kid is on the pick.',
          },
          {
            match: 's += arr[i]',
            note: 'add their strength',
            tone: 'blue',
            role: 'update',
            why: 'The pick’s sum grows by this kid’s strength.',
          },
          {
            match: 'cnt++',
            note: 'one more kid',
            tone: 'blue',
            role: 'update',
            why: 'We file the sum by how many kids it uses.',
          },
          {
            match: 'sums[cnt] = append',
            note: 'file the sum under its team size',
            tone: 'blue',
            role: 'push',
            why: 'Row cnt gathers every sum that uses exactly cnt kids.',
          },
          {
            match: 'return sums',
            note: 'all sums, by team size',
            tone: 'blue',
            role: 'result',
            why: 'The caller pairs these rows with the other half’s rows.',
          },
        ],
        cost: {
          time: '2^n sums per half, each binary-searched → O(n · 2^n)',
          space: 'the two lists of half sums → O(2^n)',
        },
      },
    },
  ],
};

export default spec;
