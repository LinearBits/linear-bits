import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 × 4 seating chart
 *   1 1 0 0
 *   0 0 1 0
 *   1 0 0 1
 *   1 1 0 1   → 5 (with only 4 sides it would be 3).
 *
 * Instrumented trace (pythonSolution, dirs right, down, left, up, ↘, ↙, ↗, ↖ — same as the Go):
 *   scan hit (0,0): sink (0,0) → right (0,1) → ↘ (1,2) → ↘ (2,3) → down (3,3)
 *     hand back: (3,3) 1, (2,3) 2, (1,2) 3, (0,1) 4, (0,0) 5     region 5, best 5
 *   scan hit (2,0): sink (2,0) → down (3,0) → right (3,1)
 *     hand back: (3,1) 1, (3,0) 2, (2,0) 3                      region 3, best 5
 *   → 5
 */

const seats = [
  [1, 1, 0, 0],
  [0, 0, 1, 0],
  [1, 0, 0, 1],
  [1, 1, 0, 1],
];

const s1 = [
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [1, 0, 0, 1],
  [1, 1, 0, 1],
];
const s2 = [
  [0, 0, 0, 0],
  [0, 0, 1, 0],
  [1, 0, 0, 1],
  [1, 1, 0, 1],
];
const s3 = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [1, 0, 0, 1],
  [1, 1, 0, 1],
];
const s4 = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [1, 0, 0, 0],
  [1, 1, 0, 1],
];
const afterFirst = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [1, 0, 0, 0],
  [1, 1, 0, 0],
];
const t1 = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [1, 1, 0, 0],
];
const t2 = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 1, 0, 0],
];
const empty = [
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
];

const room: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
};

const firstGroup = [
  { r: 0, c: 0, r2: 0, c2: 1, tone: 'green' as const, style: 'fill' as const },
  { r: 1, c: 2, tone: 'green' as const, style: 'fill' as const },
  { r: 2, c: 3, r2: 3, c2: 3, tone: 'green' as const, style: 'fill' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-max-region',
  title: 'How Max Region works',
  kicker: 'A classroom of whisperers, and the biggest group that can pass a secret',
  steps: [
    {
      id: 'story',
      label: 'The whisper groups',
      title: 'Who can pass a secret?',
      tone: 'teal',
      body: [
        'A classroom seating chart is a 4 × 4 grid: [[yellow|1 = a kid]], 0 = an empty desk. A kid can whisper to anyone in the **8 desks around** them, corners included.',
        'Kids who can pass a secret along, whisper by whisper, form one group. How many kids are in the **biggest group**?',
      ],
      note: 'No kids at all? Then the answer is 0.',
      scene: {
        kind: 'story',
        headline: 'Whispers reach all 8 desks around',
        props: [
          { icon: 'person', label: 'Kids', sub: 'a 1 on the chart', tone: 'yellow', badge: '1' },
          { icon: 'envelope', label: 'A whisper', sub: 'to any of 8 desks', tone: 'blue' },
          { icon: 'trophy', label: 'Biggest group', sub: 'how many kids?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Corners count: a diagonal neighbour can hear you.',
      },
    },
    {
      id: 'corners',
      label: 'Corners count',
      title: 'Corners change the groups',
      tone: 'blue',
      body: [
        'If whispers only went to the 4 sides, the chart would split into four small groups, the biggest of size 3.',
        'But corners count. The kid at (0, 1) can whisper ↘ to (1, 2), who whispers ↘ to (2, 3). Suddenly [[green|5 kids]] form one group.',
      ],
      note: 'This is why the code checks 8 neighbours, not 4.',
      scene: {
        ...room,
        headline: '4 sides only vs all 8 around',
        cells: seats,
        frames: [
          {
            hint: 'Sides only: groups of 2, 1, 3 and 2. The biggest is 3.',
            marks: [
              { r: 0, c: 0, r2: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, r2: 3, c2: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'fill' },
              { r: 2, c: 3, r2: 3, c2: 3, tone: 'teal', style: 'fill' },
            ],
            board: [{ label: '4 sides', value: 'biggest 3', tone: 'red' }],
          },
          {
            hint: 'With corners: two whispers ↘ join three groups into one of 5.',
            marks: [
              ...firstGroup,
              { r: 2, c: 0, r2: 3, c2: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'fill' },
            ],
            arrows: [
              { from: [0, 1], to: [1, 2], tone: 'green', label: '↘' },
              { from: [1, 2], to: [2, 3], tone: 'green', label: '↘' },
            ],
            board: [{ label: '8 around', value: 'biggest 5', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'count-or-clear',
      label: 'Count the kids?',
      title: 'Count everyone, or group by group?',
      tone: 'pink',
      body: [
        'Adding up all the 1s gives 7: that is the whole class, not one group.',
        'Instead: scan the chart, and the moment you find a kid, start a new group and [[blue|send the whole group out to recess]], counting each kid as they leave. Nobody can be counted twice.',
      ],
      note: 'Sending a kid out = turning their 1 into a 0.',
      scene: {
        kind: 'cards',
        headline: 'Kids are not groups',
        cards: [
          {
            title: 'Count the 1s',
            lines: ['add up every kid', 'gets 7', 'but no group has 7'],
            value: '7 ✗',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Count + send out',
            lines: ['find a kid: new group', 'send the group out', 'counting as they go'],
            value: '5 ✓',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Eight whispers',
      title: 'A kid passes it to 8 desks',
      tone: 'orange',
      body: [
        'When a kid leaves, they whisper to all 8 desks around, in a fixed order: the [[blue|4 sides]] first (right, down, left, up), then the [[orange|4 corners]].',
        'Each desk hands back how many kids left because of it: 0 for an empty desk or the edge of the chart. The group size = **1 + all 8 answers**.',
      ],
      note: 'size = 1 + right + down + left + up + ↘ + ↙ + ↗ + ↖',
      scene: {
        ...room,
        headline: 'The 8 tries, in the order the code makes them',
        cells: seats,
        frames: [
          {
            hint: 'From (1, 2): 1 right, 2 down, 3 left, 4 up, then the corners 5 to 8.',
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [
              { from: [1, 2], to: [1, 3], tone: 'blue', label: '1' },
              { from: [1, 2], to: [2, 2], tone: 'blue', label: '2' },
              { from: [1, 2], to: [1, 1], tone: 'blue', label: '3' },
              { from: [1, 2], to: [0, 2], tone: 'blue', label: '4' },
              { from: [1, 2], to: [2, 3], tone: 'orange', label: '5 ↘' },
              { from: [1, 2], to: [2, 1], tone: 'orange', label: '6 ↙' },
              { from: [1, 2], to: [0, 3], tone: 'orange', label: '7 ↗' },
              { from: [1, 2], to: [0, 1], tone: 'orange', label: '8 ↖' },
            ],
            say: { text: 'empty desk or off the chart? it hands back 0', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'group-one',
      label: 'The first group',
      title: 'Send the first group out',
      tone: 'green',
      body: [
        'The scan starts at the top-left. The very first desk has a kid, so a new group starts there.',
        'Watch the whisper travel: each kid leaves (1 → 0) and passes it on. When nobody is left around, the counts are handed back.',
      ],
      note: 'A crossed-out 1 is a kid who just left for recess.',
      scene: {
        ...room,
        headline: 'Find a kid → send the group out',
        cells: seats,
        frames: [
          {
            hint: 'Scan starts at (0, 0): a kid! A new group begins.',
            marks: [{ r: 0, c: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'sent out', value: '0', tone: 'green' },
              { label: 'biggest', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '(0, 0) leaves. First try is right: (0, 1) has a kid.',
            values: s1,
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'blue', label: 'right' }],
            board: [
              { label: 'sent out', value: '1', tone: 'green' },
              { label: 'biggest', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '(0, 1) leaves. Right and down are empty, left is gone, up is off. ↘ (1, 2): a kid!',
            values: s2,
            marks: [
              { r: 0, c: 0, r2: 0, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [1, 2], tone: 'orange', label: '↘' }],
            board: [
              { label: 'sent out', value: '2', tone: 'green' },
              { label: 'biggest', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '(1, 2) leaves. All 4 sides are empty, but ↘ (2, 3) has a kid.',
            values: s3,
            marks: [
              { r: 0, c: 0, r2: 0, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [2, 3], tone: 'orange', label: '↘' }],
            board: [
              { label: 'sent out', value: '3', tone: 'green' },
              { label: 'biggest', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '(2, 3) leaves. Right is off the chart. Down: (3, 3) has a kid.',
            values: s4,
            marks: [
              { r: 0, c: 0, r2: 0, c2: 1, tone: 'green', style: 'fill' },
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'green', style: 'fill' },
              { r: 3, c: 3, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 3], to: [3, 3], tone: 'blue', label: 'down' }],
            board: [
              { label: 'sent out', value: '4', tone: 'green' },
              { label: 'biggest', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: '(3, 3) leaves. Nobody is left around it, so it hands back just 1.',
            values: afterFirst,
            marks: firstGroup,
            board: [
              { label: 'sent out', value: '5', tone: 'green' },
              { label: 'biggest', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Counts come back: (2, 3) says 2, (1, 2) 3, (0, 1) 4, (0, 0) 5. Group of 5!',
            marks: firstGroup,
            path: {
              cells: [
                [3, 3],
                [2, 3],
                [1, 2],
                [0, 1],
                [0, 0],
              ],
              tone: 'green',
            },
            board: [
              { label: 'group', value: '5', tone: 'green' },
              { label: 'biggest', value: '5', tone: 'pink' },
            ],
            say: { text: '1 + 1 + 1 + 1 + 1 = 5 kids', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'group-two',
      label: 'Keep scanning',
      title: 'The next group',
      tone: 'purple',
      body: [
        'Back to the scan, right after (0, 0). The first group is gone, so the scan glides past its desks until it meets the kid at (2, 0).',
      ],
      note: 'Every desk is scanned once, and every kid leaves at most once.',
      scene: {
        ...room,
        headline: 'The first group already left',
        cells: afterFirst,
        frames: [
          {
            hint: 'Rows 0 and 1 are all 0 now. Then (2, 0): a kid! A new group begins.',
            marks: [...firstGroup, { r: 2, c: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'sent out', value: '0', tone: 'purple' },
              { label: 'biggest', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '(2, 0) leaves. Right (2, 1) is empty. Down: (3, 0) has a kid.',
            values: t1,
            marks: [
              ...firstGroup,
              { r: 2, c: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 0], to: [3, 0], tone: 'blue', label: 'down' }],
            board: [
              { label: 'sent out', value: '1', tone: 'purple' },
              { label: 'biggest', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '(3, 0) leaves. First try is right: (3, 1) has a kid.',
            values: t2,
            marks: [
              ...firstGroup,
              { r: 2, c: 0, r2: 3, c2: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [3, 0], to: [3, 1], tone: 'blue', label: 'right' }],
            board: [
              { label: 'sent out', value: '2', tone: 'purple' },
              { label: 'biggest', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '(3, 1) leaves. Nobody around. Counts come back: 1, then 2, then 3.',
            values: empty,
            marks: [
              ...firstGroup,
              { r: 2, c: 0, r2: 3, c2: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'group', value: '3', tone: 'purple' },
              { label: 'biggest', value: '5', tone: 'pink' },
            ],
            say: { text: '3 is not bigger than 5: biggest stays 5', tone: 'purple' },
          },
          {
            hint: 'The scan checks the rest: every desk is empty now. Done!',
            marks: [
              ...firstGroup,
              { r: 2, c: 0, r2: 3, c2: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'biggest', value: '5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The biggest group has 5 kids',
      tone: 'pink',
      body: [
        'Two whisper groups: [[green|5 kids]] snaking down through the corners, and [[purple|3 kids]] in the bottom-left. The biggest is [[pink|5]].',
      ],
      note: 'Answer: 5. (The code empties the chart as it goes, so it ends up all 0s.)',
      scene: {
        ...room,
        headline: 'Two groups: 5 and 3',
        cells: seats,
        frames: [
          {
            hint: 'Green group: 5 kids. Purple group: 3 kids.',
            marks: [
              ...firstGroup,
              { r: 2, c: 0, r2: 3, c2: 0, tone: 'purple', style: 'fill' },
              { r: 3, c: 1, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '5 kids', tone: 'pink' }],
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
        'Two loops scan the chart. One helper sends a kid out, then asks all 8 desks around and adds up what they hand back.',
      ],
      note: 'Turning 1s into 0s marks kids as counted, so no separate “visited” grid is needed.',
      scene: {
        kind: 'code',
        code: 'func maxRegion(mat [][]int) int {\n\tif len(mat) == 0 {\n\t\treturn 0\n\t}\n\tm, n := len(mat), len(mat[0])\n\tdirs := [8][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}}\n\tvar dfs func(int, int) int\n\tdfs = func(i, j int) int {\n\t\tif i < 0 || j < 0 || i >= m || j >= n || mat[i][j] != 1 {\n\t\t\treturn 0\n\t\t}\n\t\tmat[i][j] = 0\n\t\tarea := 1\n\t\tfor _, d := range dirs {\n\t\t\tarea += dfs(i+d[0], j+d[1])\n\t\t}\n\t\treturn area\n\t}\n\tbest := 0\n\tfor i := 0; i < m; i++ {\n\t\tfor j := 0; j < n; j++ {\n\t\t\tif mat[i][j] == 1 {\n\t\t\t\tif a := dfs(i, j); a > best {\n\t\t\t\t\tbest = a\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no chart at all: answer 0',
            tone: 'red',
            role: 'guard',
            why: 'An empty chart has no kids, and len(mat[0]) below would crash.',
          },
          {
            match: 'return 0',
            note: 'no kids, no group',
            tone: 'red',
            role: 'result',
            why: 'The biggest group of nobody is 0.',
          },
          {
            match: 'm, n := len(mat)',
            note: 'chart size',
            tone: 'teal',
            role: 'setup',
            why: "The edge check needs the chart's size.",
          },
          {
            match: 'dirs := [8][2]int',
            note: '4 sides first, then the 4 corners',
            tone: 'orange',
            role: 'setup',
            why: 'Corners count here — without them the biggest group would be 3, not 5.',
          },
          {
            match: 'dfs = func(i, j int) int',
            note: 'send out the group from this desk',
            tone: 'blue',
            role: 'recurse',
            why: 'Returns how many kids left because of this desk.',
          },
          {
            match: 'mat[i][j] != 1',
            note: 'off the chart or no kid: hand back 0',
            tone: 'red',
            role: 'guard',
            why: 'Checking on arrival lets the loop try all 8 desks without its own checks.',
          },
          {
            match: 'return 0',
            note: 'nobody left from here',
            tone: 'red',
            role: 'result',
            why: 'An empty desk or the edge adds nothing to the group.',
          },
          {
            match: 'mat[i][j] = 0',
            note: 'send this kid out: never counted again',
            tone: 'blue',
            role: 'store',
            why: 'Clearing the desk before whispering stops kids passing the secret back and forth forever.',
          },
          {
            match: 'area := 1',
            note: 'count this kid',
            tone: 'green',
            role: 'setup',
            why: 'The group from here is this kid plus whoever they reach.',
          },
          {
            match: 'for _, d := range dirs',
            note: 'whisper to all 8 desks',
            tone: 'orange',
            role: 'loop',
            why: 'Right first, then down… so (0, 0) reaches (0, 1), then ↘ (1, 2).',
          },
          {
            match: 'area += dfs(i+d[0], j+d[1])',
            note: '+ what each of the 8 desks hands back',
            tone: 'green',
            role: 'recurse',
            why: 'Each desk reports how many kids it sent out; the totals pile up 1, 2, 3, 4, 5.',
          },
          {
            match: 'return area',
            note: "this kid's share of the group",
            tone: 'green',
            role: 'result',
            why: 'Back at (0, 0) the share is the whole group: 5.',
          },
          {
            match: 'best := 0',
            note: 'biggest group so far',
            tone: 'pink',
            role: 'setup',
            why: 'Groups are found one at a time, so we keep the best.',
          },
          {
            match: 'for i := 0; i < m',
            note: 'scan row by row…',
            tone: 'yellow',
            role: 'loop',
            why: "The scan finds each group's first kid.",
          },
          {
            match: 'for j := 0; j < n',
            note: '…desk by desk',
            tone: 'yellow',
            role: 'loop',
            why: 'Desks of a group already sent out read 0 and are glided past.',
          },
          {
            match: 'if mat[i][j] == 1',
            note: 'a kid still here: a new group',
            tone: 'yellow',
            role: 'compare',
            why: 'Any kid still seated belongs to a group not counted yet — (0, 0), then (2, 0).',
          },
          {
            match: 'if a := dfs(i, j); a > best',
            note: 'keep the biggest group',
            tone: 'pink',
            role: 'compare',
            why: 'Group sizes 5 then 3; only the 5 sticks.',
          },
          {
            match: 'best = a',
            note: 'new biggest group',
            tone: 'pink',
            role: 'update',
            why: 'Set to 5 by the first group.',
          },
          {
            match: 'return best',
            note: 'biggest group: 5 kids',
            tone: 'pink',
            role: 'result',
            why: 'The group snaking down through the corners.',
          },
        ],
        cost: {
          time: 'each desk scanned once, each kid sent out once → O(m × n)',
          space: 'the whisper chain can be m × n calls deep → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
