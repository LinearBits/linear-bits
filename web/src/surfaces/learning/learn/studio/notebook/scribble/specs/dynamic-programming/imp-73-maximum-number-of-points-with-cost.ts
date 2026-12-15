import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: points = [[3,5,1,0],[4,0,2,5],[4,3,2,1]] → 12 (chests 1, 0, 0). */

const e = '';
const blank: SpecCell[] = [e, e, e, e];
const mine: SpecCell[][] = [
  [3, 5, 1, 0],
  [4, 0, 2, 5],
  [4, 3, 2, 1],
];
const level1: SpecCell[] = [3, 5, 1, 0];
const left2: SpecCell[] = [3, 5, 4, 3];
const right2: SpecCell[] = [4, 5, 1, 0];
const dp2: SpecCell[] = [8, 5, 6, 8];

const spec: ScribbleSpec = {
  itemId: 'imp-73-maximum-number-of-points-with-cost',
  title: 'How Points with Cost works',
  kicker: 'A mine with three levels of chests, and a toll for every sideways step',
  steps: [
    {
      id: 'story',
      label: 'The gem mine',
      title: 'One chest per level',
      tone: 'teal',
      body: [
        'A gem mine has **3 levels**, each with a row of **4 chests**. Going down, you open exactly [[blue|one chest per level]] and keep its gems.',
        'Sliding sideways costs: going from chest c on one level to chest c′ on the next, you pay [[red|1 gem per column]] you slide over.',
      ],
      note: 'Gems: level 1 = 3 5 1 0, level 2 = 4 0 2 5, level 3 = 4 3 2 1.',
      scene: {
        kind: 'story',
        headline: 'Most gems, minus the sliding toll',
        props: [
          { icon: 'mountain', label: 'The mine', sub: '3 levels', tone: 'teal' },
          { icon: 'gem', label: 'One chest', sub: 'per level', tone: 'blue' },
          { icon: 'stairs', label: 'Sliding', sub: '−1 per column', tone: 'red' },
          { icon: 'trophy', label: 'Most gems', sub: 'at the bottom', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Total = gems collected − columns slid.',
      },
    },
    {
      id: 'greedy',
      label: 'Grab the biggest?',
      title: 'Grab the biggest chest?',
      tone: 'pink',
      body: [
        'Obvious idea: on every level, open the chest with the most gems. You grab 5, slide 2 columns for the other 5, then slide 3 columns back for a 4.',
        'All that sliding eats the gems. Staying near the left wins: 5, then 4 (slide 1), then 4 (no slide).',
      ],
      note: 'The best chest on a level depends on where you were — and where you go next.',
      scene: {
        kind: 'grid',
        headline: 'Two routes down the mine',
        rowLabels: ['lvl1', 'lvl2', 'lvl3'],
        cells: mine,
        frames: [
          {
            hint: 'Greedy: 5 + 5 + 4 = 14 gems, but 2 + 3 = 5 columns of sliding. Total 9.',
            path: {
              cells: [
                [0, 1],
                [1, 3],
                [2, 0],
              ],
              tone: 'red',
            },
            marks: [
              { r: 0, c: 1, tone: 'red', style: 'ring' },
              { r: 1, c: 3, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'greedy', value: '14 − 5 = 9', tone: 'red' }],
          },
          {
            hint: 'Smarter: 5 + 4 + 4 = 13 gems, only 1 column of sliding. Total 12.',
            path: {
              cells: [
                [0, 1],
                [1, 0],
                [2, 0],
              ],
              tone: 'green',
            },
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'ring' },
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 2, c: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'greedy', value: '9', tone: 'red' },
              { label: 'smarter', value: '13 − 1 = 12', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Check every pair',
      title: 'Check every chest above?',
      tone: 'pink',
      body: [
        'A safer idea: for every chest on the next level, look at **every** chest on the level above and take the best “gems so far − slide”.',
        'That is n × n checks per level. Wide mines make it crawl.',
      ],
      note: 'We want each level done in a few walks along the row, not n × n checks.',
      scene: {
        kind: 'growth',
        headline: 'Checks per level, chest × chest',
        rows: [
          { left: '4 columns', right: '16 checks' },
          { left: '1,000 columns', right: '1 million checks' },
          { left: '50,000 cols', right: '2.5 billion checks' },
        ],
        mood: 'worried',
        footer: 'Is there a way to slide the best value along instead?',
      },
    },
    {
      id: 'slide',
      label: 'Slide the best along',
      title: 'Slide the best along the row',
      tone: 'orange',
      body: [
        '[[green|dp]] holds the best total ending at each chest of the level above. For a chest below, we need the best “dp − distance”, coming from its left or from its right.',
        'Sweep left to right with [[orange|left]]: each box keeps its own dp, or the box to its left **minus 1** — whichever is bigger.',
      ],
      note: 'left[j] = max(dp[j], left[j − 1] − 1). One step = one gem of toll.',
      scene: {
        kind: 'array',
        headline: 'Level 1 → left sweep',
        rows: [
          { label: 'dp', values: level1 },
          { label: 'left', values: blank },
          { label: 'right', values: blank },
        ],
        frames: [
          {
            hint: 'left[0] = dp[0] = 3. Nothing is further left.',
            values: [level1, [3, e, e, e], blank],
            pointers: [{ row: 1, at: 0, label: 'j', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
          },
          {
            hint: 'left[1]: its own 5, or 3 slid over (3 − 1 = 2). Keep 5.',
            values: [level1, [3, 5, e, e], blank],
            pointers: [{ row: 1, at: 1, label: 'j', tone: 'orange' }],
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            hops: [{ row: 1, from: 0, to: 1, tone: 'orange', label: '−1' }],
          },
          {
            hint: 'left[2]: its own 1, or 5 slid over (5 − 1 = 4). Keep 4!',
            values: [level1, [3, 5, 4, e], blank],
            pointers: [{ row: 1, at: 2, label: 'j', tone: 'orange' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'orange', label: '−1' }],
          },
          {
            hint: 'left[3]: its own 0, or 4 slid over (4 − 1 = 3). Keep 3.',
            values: [level1, left2, blank],
            pointers: [{ row: 1, at: 3, label: 'j', tone: 'orange' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ row: 1, from: 2, to: 3, tone: 'orange', label: '−1' }],
            say: { text: 'The 5 slides right, losing 1 per step', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'level-2',
      label: 'Level 2',
      title: 'Level 2: sweep back, then add',
      tone: 'green',
      body: [
        'Now sweep right to left with [[purple|right]], the same way. Then each chest on level 2 gets its gems **plus the bigger** of left and right.',
        'The new numbers overwrite [[green|dp]] — it now means “best total ending on level 2”.',
      ],
      note: 'left and right are still about level 1’s totals. Level 2’s own gems only join in the last four moves.',
      scene: {
        kind: 'array',
        headline: 'Level 2 gems: 4 0 2 5',
        rows: [
          { label: 'dp', values: level1 },
          { label: 'left', values: left2 },
          { label: 'right', values: blank },
        ],
        frames: [
          {
            hint: 'right[3] = dp[3] = 0. Nothing is further right.',
            values: [level1, left2, [e, e, e, 0]],
            pointers: [{ row: 2, at: 3, label: 'j', tone: 'purple' }],
            marks: [{ from: 3, tone: 'green', style: 'ring' }],
          },
          {
            hint: 'right[2]: its own 1, or 0 slid over (−1). Keep 1.',
            values: [level1, left2, [e, e, 1, 0]],
            pointers: [{ row: 2, at: 2, label: 'j', tone: 'purple' }],
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            hops: [{ row: 2, from: 3, to: 2, tone: 'purple', label: '−1' }],
          },
          {
            hint: 'right[1]: its own 5, or 1 slid over (0). Keep 5.',
            values: [level1, left2, [e, 5, 1, 0]],
            pointers: [{ row: 2, at: 1, label: 'j', tone: 'purple' }],
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            hops: [{ row: 2, from: 2, to: 1, tone: 'purple', label: '−1' }],
          },
          {
            hint: 'right[0]: its own 3, or 5 slid over (4). Keep 4!',
            values: [level1, left2, right2],
            pointers: [{ row: 2, at: 0, label: 'j', tone: 'purple' }],
            marks: [{ row: 2, from: 0, tone: 'purple', style: 'fill' }],
            hops: [{ row: 2, from: 1, to: 0, tone: 'purple', label: '−1' }],
          },
          {
            hint: 'Chest 0 has 4 gems: 4 + max(3, 4) = 8.',
            values: [[8, 5, 1, 0], left2, right2],
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'dp[0]', value: '4 + 4 = 8', tone: 'green' }],
          },
          {
            hint: 'Chest 1 has 0 gems: 0 + max(5, 5) = 5.',
            marks: [
              { from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'dp[1]', value: '0 + 5 = 5', tone: 'green' }],
          },
          {
            hint: 'Chest 2 has 2 gems: 2 + max(4, 1) = 6.',
            values: [[8, 5, 6, 0], left2, right2],
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
              { row: 2, from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'dp[2]', value: '2 + 4 = 6', tone: 'green' }],
          },
          {
            hint: 'Chest 3 has 5 gems: 5 + max(3, 0) = 8. Level 2 is done.',
            values: [dp2, left2, right2],
            marks: [
              { from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 2, from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'dp[3]', value: '5 + 3 = 8', tone: 'green' }],
            say: { text: 'dp = 8 5 6 8: best totals ending on level 2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'level-3',
      label: 'Level 3',
      title: 'Level 3: the same three sweeps',
      tone: 'purple',
      body: [
        'Fresh [[orange|left]] and [[purple|right]] rows, built from level 2’s dp = 8 5 6 8. Then add level 3’s gems: 4 3 2 1.',
      ],
      note: 'Each level costs three walks along the row — never n × n.',
      scene: {
        kind: 'array',
        headline: 'Level 3 gems: 4 3 2 1',
        rows: [
          { label: 'dp', values: dp2 },
          { label: 'left', values: blank },
          { label: 'right', values: blank },
        ],
        frames: [
          {
            hint: 'Left sweep: 8, then 8 − 1 = 7 beats 5, 7 − 1 = 6 ties 6, then its own 8.',
            values: [dp2, [8, 7, 6, 8], blank],
            hops: [
              { row: 1, from: 0, to: 1, tone: 'orange', label: '−1' },
              { row: 1, from: 1, to: 2, tone: 'orange', label: '−1' },
            ],
            marks: [{ row: 1, from: 1, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Right sweep: 8, then 8 − 1 = 7 beats 6, then 7 − 1 = 6 beats 5, then its own 8.',
            values: [dp2, [8, 7, 6, 8], [8, 6, 7, 8]],
            hops: [
              { row: 2, from: 3, to: 2, tone: 'purple', label: '−1' },
              { row: 2, from: 2, to: 1, tone: 'purple', label: '−1' },
            ],
            marks: [{ row: 2, from: 1, to: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Add the gems: 4 + 8, 3 + 7, 2 + 7, 1 + 8 → dp = 12, 10, 9, 9.',
            values: [
              [12, 10, 9, 9],
              [8, 7, 6, 8],
              [8, 6, 7, 8],
            ],
            board: [{ label: 'gems', value: '4 3 2 1', tone: 'blue' }],
          },
          {
            hint: 'The biggest box on the last level is the answer: 12.',
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'return 12', tone: 'pink' },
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
        'The best total is [[pink|12]]: chest 1 on level 1 (5 gems), slide one column left to chest 0 (4 gems, −1), then straight down (4 gems).',
        '5 + 4 + 4 − 1 = 12.',
      ],
      note: 'Answer: 12. The code never stores the route, only the best totals.',
      scene: {
        kind: 'grid',
        headline: 'Best route: 5, then 4, then 4',
        rowLabels: ['lvl1', 'lvl2', 'lvl3'],
        cells: mine,
        frames: [
          {
            hint: '13 gems, 1 column of sliding. Total 12.',
            path: {
              cells: [
                [0, 1],
                [1, 0],
                [2, 0],
              ],
              tone: 'teal',
            },
            marks: [
              { r: 0, c: 1, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, tone: 'pink', style: 'fill' },
              { r: 2, c: 0, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '12', tone: 'pink' }],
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
        'Three short loops per level — left sweep, right sweep, add the gems — and one dp row reused all the way down.',
      ],
      note: 'int64 because totals get big: up to 100,000 levels of up to 100,000 gems each.',
      scene: {
        kind: 'code',
        code: 'func maxPoints(points [][]int) int64 {\n\tn := len(points[0])\n\tdp := make([]int64, n)\n\tfor j := 0; j < n; j++ {\n\t\tdp[j] = int64(points[0][j])\n\t}\n\tfor i := 1; i < len(points); i++ {\n\t\tleft := make([]int64, n)\n\t\tleft[0] = dp[0]\n\t\tfor j := 1; j < n; j++ {\n\t\t\tleft[j] = dp[j]\n\t\t\tif left[j-1]-1 > left[j] {\n\t\t\t\tleft[j] = left[j-1] - 1\n\t\t\t}\n\t\t}\n\t\tright := make([]int64, n)\n\t\tright[n-1] = dp[n-1]\n\t\tfor j := n - 2; j >= 0; j-- {\n\t\t\tright[j] = dp[j]\n\t\t\tif right[j+1]-1 > right[j] {\n\t\t\t\tright[j] = right[j+1] - 1\n\t\t\t}\n\t\t}\n\t\tfor j := 0; j < n; j++ {\n\t\t\tbest := left[j]\n\t\t\tif right[j] > best {\n\t\t\t\tbest = right[j]\n\t\t\t}\n\t\t\tdp[j] = int64(points[i][j]) + best\n\t\t}\n\t}\n\tvar res int64\n\tfor _, v := range dp {\n\t\tif v > res {\n\t\t\tres = v\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'n := len(points[0])',
            note: '4 chests per level',
            tone: 'teal',
            role: 'setup',
            why: 'Every level has the same number of chests, so all rows are n wide.',
          },
          {
            match: 'dp := make',
            note: 'dp[j]: best total ending at chest j',
            tone: 'green',
            role: 'setup',
            why: 'One row of totals is enough: each level only needs the level just above it.',
          },
          {
            match: 'for j := 0; j < n; j++ {',
            note: 'fill in level 1',
            tone: 'green',
            role: 'loop',
            why: 'On the first level there is no slide yet, so every chest starts with its own gems.',
          },
          {
            match: 'dp[j] = int64(points[0][j])',
            note: 'level 1: just the gems',
            tone: 'green',
            role: 'store',
            why: 'Level 1 gives dp = 3 5 1 0.',
          },
          {
            match: 'for i := 1; i < len(points)',
            note: 'each next level',
            tone: 'blue',
            role: 'loop',
            why: 'Each level builds on the best totals of the level above.',
          },
          {
            match: 'left := make',
            note: 'the left sweep row',
            tone: 'orange',
            role: 'setup',
            why: 'left[j] will be the best “dp − distance” for a chest above at or left of j.',
          },
          {
            match: 'left[0] = dp[0]',
            note: 'left sweep starts at the wall',
            tone: 'orange',
            role: 'store',
            why: 'Nothing is left of chest 0, so its best is its own total.',
          },
          {
            match: 'for j := 1; j < n; j++ {',
            note: 'sweep left to right',
            tone: 'orange',
            role: 'loop',
            why: 'Each box only needs its left neighbour, which is already done.',
          },
          {
            match: 'left[j] = dp[j]',
            note: 'start with straight down',
            tone: 'orange',
            role: 'store',
            why: 'Coming straight down costs no slide.',
          },
          {
            match: 'if left[j-1]-1 > left[j]',
            note: 'slide from the left: −1 per step',
            tone: 'orange',
            role: 'compare',
            why: 'The box to the left already holds its best; one more column costs 1 gem.',
          },
          {
            match: 'left[j] = left[j-1] - 1',
            note: 'the slid-in total wins',
            tone: 'orange',
            role: 'store',
            why: 'Sliding the best along the row avoids checking every chest above — n checks instead of n × n.',
          },
          {
            match: 'right := make',
            note: 'the right sweep row',
            tone: 'purple',
            role: 'setup',
            why: 'right[j] holds the best total coming from chests at or right of j.',
          },
          {
            match: 'right[n-1] = dp[n-1]',
            note: 'right sweep starts at the other wall',
            tone: 'purple',
            role: 'store',
            why: 'Nothing is right of the last chest, so it keeps its own total.',
          },
          {
            match: 'for j := n - 2; j >= 0; j--',
            note: 'sweep right to left',
            tone: 'purple',
            role: 'loop',
            why: 'Each box needs its right neighbour, so we walk backwards.',
          },
          {
            match: 'right[j] = dp[j]',
            note: 'start with straight down',
            tone: 'purple',
            role: 'store',
            why: 'Straight down is always one choice.',
          },
          {
            match: 'if right[j+1]-1 > right[j]',
            note: 'slide from the right: −1 per step',
            tone: 'purple',
            role: 'compare',
            why: 'Like the left sweep: the neighbour’s best minus one column of sliding.',
          },
          {
            match: 'right[j] = right[j+1] - 1',
            note: 'the slid-in total wins',
            tone: 'purple',
            role: 'store',
            why: 'Now right[j] holds the best route arriving from the right side.',
          },
          {
            match: 'for j := 0; j < n; j++ {',
            note: 'now fill this level’s chests',
            tone: 'teal',
            role: 'loop',
            why: 'Every chest picks its best route from above, then adds its own gems.',
          },
          {
            match: 'best := left[j]',
            note: 'bigger of the two directions…',
            tone: 'teal',
            role: 'setup',
            why: 'The best route above comes from either the left side or the right side.',
          },
          {
            match: 'if right[j] > best',
            note: 'is the right side better?',
            tone: 'teal',
            role: 'compare',
            why: 'Whichever direction is bigger is the best way to arrive.',
          },
          {
            match: 'best = right[j]',
            note: 'take the right side',
            tone: 'teal',
            role: 'update',
            why: 'The right sweep found a better route into this chest.',
          },
          {
            match: 'dp[j] = int64(points[i][j]) + best',
            note: '…plus this chest’s gems',
            tone: 'green',
            role: 'store',
            why: 'dp now means “best total ending on this level”, ready for the next one.',
          },
          {
            match: 'var res int64',
            note: 'the best total so far',
            tone: 'pink',
            role: 'setup',
            why: 'The route can end at any chest on the last level.',
          },
          {
            match: 'for _, v := range dp',
            note: 'biggest box on the last level',
            tone: 'pink',
            role: 'loop',
            why: 'Every chest on the last level is a possible finish.',
          },
          {
            match: 'if v > res',
            note: 'bigger than the best so far?',
            tone: 'pink',
            role: 'compare',
            why: 'We keep the largest total.',
          },
          {
            match: 'res = v',
            note: 'a new best total',
            tone: 'pink',
            role: 'update',
            why: 'Chest 0 on level 3 holds [[pink|12]].',
          },
          {
            match: 'return res',
            note: 'the most gems you can keep',
            tone: 'pink',
            role: 'result',
            why: '5 + 4 + 4 − 1 = [[pink|12]] gems.',
          },
        ],
        cost: {
          time: 'three walks along each level → O(m · n)',
          space: 'dp, left and right: three rows → O(n)',
        },
      },
    },
  ],
};

export default spec;
