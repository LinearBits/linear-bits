import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): points = [[3,5,1,0],[4,0,2,5],[4,3,2,1]] → 12.
 * Every chest below checks every chest above: offer = dp[previous] − |previous − column|.
 *   level 2 (dp 3 5 1 0): col 0 offers 3 4 −1 −3 → 4 + 4 = 8; col 1 offers 2 5 0 −2 → 5 + 0 = 5;
 *                         col 2 offers 1 4 1 −1 → 4 + 2 = 6; col 3 offers 0 3 0 0 → 3 + 5 = 8
 *   level 3 (dp 8 5 6 8): col 0 offers 8 4 4 5 → 8 + 4 = 12; col 1 offers 7 5 5 6 → 7 + 3 = 10;
 *                         col 2 offers 6 4 6 7 → 7 + 2 = 9;  col 3 offers 5 3 5 8 → 8 + 1 = 9
 * Biggest of 12 10 9 9 → 12. 32 checks in all (16 per level).
 */

const e = '';
const blank: SpecCell[] = [e, e, e, e];
const level1: SpecCell[] = [3, 5, 1, 0];
const dp2: SpecCell[] = [8, 5, 6, 8];
const mine: SpecCell[][] = [
  [3, 5, 1, 0],
  [4, 0, 2, 5],
  [4, 3, 2, 1],
];

const rows = (dp: SpecCell[]): ArrayScene['rows'] => [
  { label: 'dp', values: dp },
  { label: 'offer', values: blank },
  { label: 'next', values: blank },
];

const spec: ScribbleSpec = {
  itemId: 'imp-73-maximum-number-of-points-with-cost',
  solution: {
    approachId: 'quadratic-transition-dynamic-programming',
    label: 'Quadratic transition dynamic programming',
    file: 'variants/quadratic-transitions.go',
  },
  title: 'Points with Cost, checking every chest',
  kicker: 'Each chest below asks every chest above: “what is your total, minus the slide?”',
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
        footer: 'This time: every chest checks every chest above it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sweep the best, or check them all?',
      tone: 'pink',
      body: [
        'The main way slides the best total along the row with a left sweep and a right sweep, so each level costs three short walks.',
        'This way is the plain, direct idea: every chest on the next level looks at [[orange|every]] chest above and takes the best “total − slide”. Easy to trust — but it repeats a full scan of the row for every chest.',
      ],
      note: 'Same answer, 12. The trade-off: C × C checks per level instead of about 3 × C (C = chests per level).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to go down a level',
        cards: [
          {
            title: 'Slide the best',
            lines: ['left sweep, right sweep', 'then add the gems', '3 walks per level'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Check them all',
            lines: ['each chest below checks', 'every chest above', 'C × C checks per level'],
            value: 'O(R·C²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the check-them-all way.',
      },
    },
    {
      id: 'offers',
      label: 'Every chest offers',
      title: 'Every chest above makes an offer',
      tone: 'orange',
      body: [
        '[[green|dp]] holds the best total ending at each chest of the level above. For chest 0 on level 2, every chest above makes an [[orange|offer]]: its total minus the columns you would slide.',
        'Take the best offer, then add chest 0’s own gems.',
      ],
      note: 'offer = dp[previous] − |previous − column|',
      scene: {
        kind: 'array',
        headline: 'Chest 0 on level 2 (it holds 4 gems)',
        rows: rows(level1),
        frames: [
          {
            hint: 'From chest 0 above: 3 gems so far, no sliding → offer 3. Best so far: 3.',
            values: [level1, [3, e, e, e], blank],
            pointers: [
              { row: 0, at: 0, label: 'prev', tone: 'blue' },
              { row: 2, at: 0, label: 'col', tone: 'orange' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: '−0' }],
            board: [{ label: 'best', value: '3', tone: 'purple' }],
          },
          {
            hint: 'From chest 1: 5 gems so far, slide 1 column → 5 − 1 = 4. Better!',
            values: [level1, [3, 4, e, e], blank],
            pointers: [
              { row: 0, at: 1, label: 'prev', tone: 'blue' },
              { row: 2, at: 0, label: 'col', tone: 'orange' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: '−1' }],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'ring' }],
            board: [{ label: 'best', value: '4', tone: 'purple' }],
          },
          {
            hint: 'From chest 2: 1 − 2 columns = −1. Worse.',
            values: [level1, [3, 4, -1, e], blank],
            pointers: [
              { row: 0, at: 2, label: 'prev', tone: 'blue' },
              { row: 2, at: 0, label: 'col', tone: 'orange' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: '−2' }],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'ring' }],
            board: [{ label: 'best', value: '4', tone: 'purple' }],
          },
          {
            hint: 'From chest 3: 0 − 3 columns = −3. Worse. All four chests checked.',
            values: [level1, [3, 4, -1, -3], blank],
            pointers: [
              { row: 0, at: 3, label: 'prev', tone: 'blue' },
              { row: 2, at: 0, label: 'col', tone: 'orange' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange', label: '−3' }],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'best', value: '4', tone: 'purple' },
              { label: 'checks', value: '4', tone: 'red' },
            ],
          },
          {
            hint: 'Best offer 4 (from chest 1) + chest 0’s own 4 gems = 8.',
            values: [level1, [3, 4, -1, -3], [8, e, e, e]],
            pointers: [{ row: 2, at: 0, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 1], to: [2, 0], tone: 'green', label: '+4 gems' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'next[0]', value: '4 + 4 = 8', tone: 'green' }],
            say: { text: 'best: start on chest 1, slide left to chest 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'level-2',
      label: 'Level 2',
      title: 'Level 2: four chests, four checks each',
      tone: 'green',
      body: [
        'The other three chests on level 2 do exactly the same: check all four chests above, keep the best offer, add their own gems.',
        'Watch the [[red|checks]] count climb: 4 for every chest.',
      ],
      note: 'The offer row is rewritten for each chest — every chest needs its own four offers.',
      scene: {
        kind: 'array',
        headline: 'Level 2 gems: 4 0 2 5',
        rows: [
          { label: 'dp', values: level1 },
          { label: 'offer', values: [3, 4, -1, -3] },
          { label: 'next', values: [8, e, e, e] },
        ],
        frames: [
          {
            hint: 'Chest 0 is done: 8. Its offers are still on the row.',
            pointers: [{ row: 2, at: 0, label: 'col', tone: 'orange' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'checks', value: '4', tone: 'red' }],
          },
          {
            hint: 'Chest 1 checks all four: 3 − 1, 5 − 0, 1 − 1, 0 − 2. Best 5, plus 0 gems = 5.',
            values: [level1, [2, 5, 0, -2], [8, 5, e, e]],
            fresh: true,
            pointers: [{ row: 2, at: 1, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 1], to: [2, 1], tone: 'green', label: '+0' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '5', tone: 'purple' },
              { label: 'next[1]', value: '5 + 0 = 5', tone: 'green' },
              { label: 'checks', value: '8', tone: 'red' },
            ],
          },
          {
            hint: 'Chest 2 checks all four: 3 − 2, 5 − 1, 1 − 0, 0 − 1. Best 4, plus 2 gems = 6.',
            values: [level1, [1, 4, 1, -1], [8, 5, 6, e]],
            fresh: true,
            pointers: [{ row: 2, at: 2, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 1], to: [2, 2], tone: 'green', label: '+2' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '4', tone: 'purple' },
              { label: 'next[2]', value: '4 + 2 = 6', tone: 'green' },
              { label: 'checks', value: '12', tone: 'red' },
            ],
          },
          {
            hint: 'Chest 3 checks all four: 3 − 3, 5 − 2, 1 − 1, 0 − 0. Best 3, plus 5 gems = 8.',
            values: [level1, [0, 3, 0, 0], dp2],
            fresh: true,
            pointers: [{ row: 2, at: 3, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 1], to: [2, 3], tone: 'green', label: '+5' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '3', tone: 'purple' },
              { label: 'next[3]', value: '3 + 5 = 8', tone: 'green' },
              { label: 'checks', value: '16', tone: 'red' },
            ],
            say: { text: 'next = 8 5 6 8 becomes dp for level 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'level-3',
      label: 'Level 3',
      title: 'Level 3: sixteen more checks',
      tone: 'purple',
      body: [
        'Now [[green|dp]] = 8 5 6 8, the best totals ending on level 2. Level 3’s chests (4 3 2 1 gems) each check all four of them.',
      ],
      note: 'A tie never replaces the best offer — only a bigger one does.',
      scene: {
        kind: 'array',
        headline: 'Level 3 gems: 4 3 2 1',
        rows: rows(dp2),
        frames: [
          {
            hint: 'Chest 0: offers 8, 5 − 1, 6 − 2, 8 − 3. Best 8 (straight down), plus 4 gems = 12.',
            values: [dp2, [8, 4, 4, 5], [12, e, e, e]],
            pointers: [{ row: 2, at: 0, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 0], to: [2, 0], tone: 'green', label: '+4' }],
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '8', tone: 'purple' },
              { label: 'next[0]', value: '8 + 4 = 12', tone: 'green' },
              { label: 'checks', value: '20', tone: 'red' },
            ],
          },
          {
            hint: 'Chest 1: offers 7, 5, 5, 6. Best 7 (from chest 0), plus 3 gems = 10.',
            values: [dp2, [7, 5, 5, 6], [12, 10, e, e]],
            fresh: true,
            pointers: [{ row: 2, at: 1, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 0], to: [2, 1], tone: 'green', label: '+3' }],
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '7', tone: 'purple' },
              { label: 'next[1]', value: '7 + 3 = 10', tone: 'green' },
              { label: 'checks', value: '24', tone: 'red' },
            ],
          },
          {
            hint: 'Chest 2: offers 6, 4, 6, 7. The second 6 only ties; 7 from chest 3 wins. 7 + 2 = 9.',
            values: [dp2, [6, 4, 6, 7], [12, 10, 9, e]],
            fresh: true,
            pointers: [{ row: 2, at: 2, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 3], to: [2, 2], tone: 'green', label: '+2' }],
            marks: [
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '7', tone: 'purple' },
              { label: 'next[2]', value: '7 + 2 = 9', tone: 'green' },
              { label: 'checks', value: '28', tone: 'red' },
            ],
          },
          {
            hint: 'Chest 3: offers 5, 3, 5, 8. Best 8 (straight down), plus 1 gem = 9.',
            values: [dp2, [5, 3, 5, 8], [12, 10, 9, 9]],
            fresh: true,
            pointers: [{ row: 2, at: 3, label: 'col', tone: 'orange' }],
            links: [{ from: [1, 3], to: [2, 3], tone: 'green', label: '+1' }],
            marks: [
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '8', tone: 'purple' },
              { label: 'next[3]', value: '8 + 1 = 9', tone: 'green' },
              { label: 'checks', value: '32', tone: 'red' },
            ],
          },
          {
            hint: 'The last level reads 12 10 9 9. The biggest box is the answer: 12.',
            marks: [
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'checks', value: '32 in all', tone: 'red' }],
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
      id: 'cost',
      label: 'How many checks',
      title: 'Checks pile up on wide mines',
      tone: 'red',
      body: [
        'Each chest checks every chest above, so a level with C chests costs **C × C** checks. Here: 16 per level, 32 in all.',
        'The sweeps need only about 3 × C per level. On a narrow mine nobody notices; on a mine 50,000 chests wide, it is the difference between instant and [[red|crawling]].',
      ],
      note: 'Simple and easy to trust — a good first version, and a good way to test the faster sweeps.',
      scene: {
        kind: 'growth',
        headline: 'Checks per level: this way vs the sweeps',
        rows: [
          { left: '4 columns', right: '16 vs 12' },
          { left: '1,000 columns', right: '1 million vs 3,000' },
          { left: '50,000 cols', right: '2.5 billion vs 150k' },
        ],
        mood: 'worried',
        footer: 'Same answer either way — only the speed differs.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'For each level and each chest, the inner loop is the offer row: it checks every chest above and keeps the best total minus the slide.',
      ],
      note: 'Three loops nested: levels × chests × chests above. That last loop is the C².',
      scene: {
        kind: 'code',
        code: 'func maxPoints(points [][]int) int64 {\n\tif len(points) == 0 || len(points[0]) == 0 {\n\t\treturn 0\n\t}\n\tcolumns := len(points[0])\n\tdp := make([]int64, columns)\n\tfor column := 0; column < columns; column++ {\n\t\tdp[column] = int64(points[0][column])\n\t}\n\tfor row := 1; row < len(points); row++ {\n\t\tnext := make([]int64, columns)\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tbest := dp[0] - int64(column)\n\t\t\tfor previous := 1; previous < columns; previous++ {\n\t\t\t\tdistance := previous - column\n\t\t\t\tif distance < 0 {\n\t\t\t\t\tdistance = -distance\n\t\t\t\t}\n\t\t\t\tcandidate := dp[previous] - int64(distance)\n\t\t\t\tif candidate > best {\n\t\t\t\t\tbest = candidate\n\t\t\t\t}\n\t\t\t}\n\t\t\tnext[column] = best + int64(points[row][column])\n\t\t}\n\t\tdp = next\n\t}\n\tbest := dp[0]\n\tfor _, score := range dp[1:] {\n\t\tif score > best {\n\t\t\tbest = score\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'if len(points) == 0 || len(points[0]) == 0',
            note: 'no mine: nothing to collect',
            tone: 'red',
            role: 'guard',
            why: 'points[0] is read next, so an empty mine must stop first.',
          },
          {
            match: 'return 0',
            note: 'empty mine: 0 points',
            tone: 'red',
            role: 'result',
            why: 'No levels or no chests means nothing to collect, so 0 — returned before points[0] is read.',
          },
          {
            match: 'columns := len(points[0])',
            note: 'how many chests per level',
            tone: 'green',
            role: 'setup',
            why: 'Every level has the same chests, so dp needs one box per column.',
          },
          {
            match: 'dp := make([]int64, columns)',
            note: 'dp[c]: best total ending at chest c',
            tone: 'green',
            role: 'setup',
            why: 'Only the level above matters for the next level, so one row of totals is kept.',
          },
          {
            match: 'for column := 0; column < columns; column++',
            note: 'each chest on level 1',
            tone: 'green',
            role: 'loop',
            why: 'The first level has nothing above it to slide from.',
          },
          {
            match: 'dp[column] = int64(points[0][column])',
            note: 'level 1: just the gems',
            tone: 'green',
            role: 'store',
            why: 'Starting at a chest costs nothing, so its total is its own gems: 3 5 1 0.',
          },
          {
            match: 'for row := 1; row < len(points); row++',
            note: 'each next level',
            tone: 'blue',
            role: 'loop',
            why: 'Each level’s totals depend only on the finished level above.',
          },
          {
            match: 'next := make([]int64, columns)',
            note: 'a fresh row for this level',
            tone: 'teal',
            role: 'setup',
            why: 'dp must stay unchanged while every chest below reads it.',
          },
          {
            match: 'for column := 0; column < columns; column++',
            note: 'each chest on this level',
            tone: 'orange',
            role: 'loop',
            why: 'Every chest picks its own best chest above.',
          },
          {
            match: 'best := dp[0] - int64(column)',
            note: 'chest 0 above makes the first offer',
            tone: 'orange',
            role: 'setup',
            why: 'Coming from column 0 costs a slide of column steps, so that offer starts the comparison.',
          },
          {
            match: 'for previous := 1; previous < columns; previous++',
            note: 'then every other chest above',
            tone: 'orange',
            role: 'loop',
            why: 'Checking every pair is the simple, slow way: 16 checks per level, O(n²), where the reference uses left/right sweeps for O(n).',
          },
          {
            match: 'distance := previous - column',
            note: 'how many columns you would slide',
            tone: 'orange',
            role: 'setup',
            why: 'The penalty is how far apart the two chests are.',
          },
          {
            match: 'if distance < 0',
            note: 'slid left? flip the sign',
            tone: 'orange',
            role: 'compare',
            why: 'Sliding left or right costs the same, so only the size counts.',
          },
          {
            match: 'distance = -distance',
            note: 'distance is never negative',
            tone: 'orange',
            role: 'update',
            why: 'This makes |previous − column| without a library call.',
          },
          {
            match: 'candidate := dp[previous] - int64(distance)',
            note: 'offer = total so far − slide',
            tone: 'orange',
            role: 'setup',
            why: 'Level 2, chest 0: from chest 1 the offer is 5 − 1 = 4.',
          },
          {
            match: 'if candidate > best',
            note: 'keep the best offer',
            tone: 'purple',
            role: 'compare',
            why: 'Only the best chest above matters; the rest are thrown away.',
          },
          {
            match: 'best = candidate',
            note: 'a better chest above',
            tone: 'purple',
            role: 'update',
            why: 'Remember the biggest offer seen for this chest.',
          },
          {
            match: 'next[column] = best + int64(points[row][column])',
            note: 'best offer + this chest’s gems',
            tone: 'green',
            role: 'store',
            why: 'Level 3, chest 0: best offer 8 + its 4 gems = 12.',
          },
          {
            match: 'dp = next',
            note: 'this level becomes “above”',
            tone: 'blue',
            role: 'update',
            why: 'The finished level is the only thing the next level needs.',
          },
          {
            match: 'best := dp[0]',
            note: 'start with the first chest',
            tone: 'pink',
            role: 'setup',
            why: 'The trip can end at any chest of the last level; begin with column 0.',
          },
          {
            match: 'for _, score := range dp[1:]',
            note: 'biggest total on the last level',
            tone: 'pink',
            role: 'loop',
            why: 'Compare the rest of 12 10 9 9 against it.',
          },
          {
            match: 'if score > best',
            note: 'a bigger total?',
            tone: 'pink',
            role: 'compare',
            why: 'Keep only the largest finishing total.',
          },
          {
            match: 'best = score',
            note: 'keep it',
            tone: 'pink',
            role: 'update',
            why: 'Nothing beats 12, so the answer is [[pink|12]].',
          },
          {
            match: 'return best',
            note: 'the best finishing total',
            tone: 'pink',
            role: 'result',
            why: 'The last level ends on 12 10 9 9; the biggest, [[pink|12]], is the most points after paying for every slide.',
          },
        ],
        cost: {
          time: 'every chest checks every chest above → O(R · C²)',
          space: 'dp and next: two rows → O(C)',
        },
      },
    },
  ],
};

export default spec;
