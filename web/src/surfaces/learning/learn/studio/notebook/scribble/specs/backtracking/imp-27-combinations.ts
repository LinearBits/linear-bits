import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 4, k = 2 → [[1 2] [1 3] [1 4] [2 3] [2 4] [3 4]] (Go output, same order).
 * Instrumented trace: the loop limit is n − (k − len(path)) + 1:
 *   path [] → num 1..3 (4 is never tried);  path [1] → 2..4;  [2] → 3..4;  [3] → 4..4.
 * Saves in order: #1 [1 2], #2 [1 3], #3 [1 4], #4 [2 3], #5 [2 4], #6 [3 4].
 * Picking in any order would give 12 ordered pairs for these 6 teams.
 */

const o = '·';

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '{}', x: 50, y: 5 },
    { id: '1', x: 15, y: 40 },
    { id: '2', x: 50, y: 40 },
    { id: '3', x: 74, y: 40 },
    { id: '4', x: 95, y: 40 },
    { id: '12', x: 2, y: 80 },
    { id: '13', x: 15, y: 80 },
    { id: '14', x: 28, y: 80 },
    { id: '23', x: 43, y: 80 },
    { id: '24', x: 57, y: 80 },
    { id: '34', x: 74, y: 80 },
  ],
  edges: [
    { from: '{}', to: '1' },
    { from: '{}', to: '2' },
    { from: '{}', to: '3' },
    { from: '{}', to: '4', hidden: true },
    { from: '1', to: '12' },
    { from: '1', to: '13' },
    { from: '1', to: '14' },
    { from: '2', to: '23' },
    { from: '2', to: '24' },
    { from: '3', to: '34' },
  ],
};

/** The order nodes first appear in. */
const order = ['{}', '1', '12', '13', '14', '2', '23', '24', '3', '34', '4'];
const hiddenAfter = (count: number) => order.slice(count);
const teams = ['12', '13', '14', '23', '24', '34'];
const tagsFor = (count: number): Record<string, string> =>
  Object.fromEntries(
    teams.filter((id) => order.indexOf(id) < count).map((id) => [id, `#${teams.indexOf(id) + 1}`]),
  );

type Edge = NonNullable<GraphFrame['edges']>[number];
const walk = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });

const chips = (path: string, tries: string, count: number): NonNullable<GraphFrame['board']> => [
  { label: 'path', value: path, tone: 'orange' },
  { label: 'tries', value: tries, tone: 'blue' },
  { label: 'saved', value: String(count), tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-27-combinations',
  title: 'How Combinations works',
  kicker: 'Four kids, a two-seat canoe, and every pair that can paddle together',
  steps: [
    {
      id: 'story',
      label: 'The canoe',
      title: 'Every pair for the canoe',
      tone: 'teal',
      body: [
        'Four kids wear shirts numbered **1** to **4**. The canoe has exactly **2** seats.',
        'List every different pair of kids who could paddle together. Kids 1 and 2 are the same pair as kids 2 and 1.',
      ],
      note: 'In general: pick k different numbers out of 1 to n. Here n = 4 and k = 2.',
      scene: {
        kind: 'story',
        headline: 'Which 2 of the 4 kids go?',
        props: [
          {
            icon: 'person',
            label: 'Four kids',
            sub: 'shirts 1 to 4',
            tone: 'orange',
            badge: 'n=4',
          },
          { icon: 'water', label: 'The canoe', sub: '2 seats', tone: 'blue', badge: 'k=2' },
          { icon: 'book', label: 'Every pair', sub: 'each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick 2', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Seat order does not matter, only who is in.',
      },
    },
    {
      id: 'counts',
      label: 'How many teams?',
      title: 'The list gets long fast',
      tone: 'pink',
      body: [
        'Four kids make only 6 pairs. But picking half of a bigger group explodes: 10 kids, 5 seats already gives 252 teams.',
        'Every team must be written, so the work is at least the length of the list. The job is to write each team **once** and waste nothing.',
      ],
      note: 'These counts were checked with the solution’s own formula, n choose k.',
      scene: {
        kind: 'growth',
        headline: 'n kids, k seats: how many teams?',
        rows: [
          { left: '4 kids, 2', right: '6 teams' },
          { left: '10 kids, 5', right: '252 teams' },
          { left: '20 kids, 10', right: '184,756 teams' },
          { left: '30 kids, 15', right: '155,117,520 teams' },
        ],
        mood: 'worried',
        footer: 'So never write the same team twice.',
      },
    },
    {
      id: 'increasing',
      label: 'Smaller first',
      title: 'Always seat a bigger number next',
      tone: 'orange',
      body: [
        'Seating any kid in any order writes “1 then 2” and “2 then 1”: the same pair twice.',
        'The fix: the next kid must have a [[orange|bigger]] number than the last one seated. Each team then has only one way to be built: smallest first.',
      ],
      note: 'Checked: any-order picking makes 12 lists for just 6 pairs.',
      scene: {
        kind: 'cards',
        headline: 'Same pair, twice?',
        cards: [
          {
            title: 'Any order',
            lines: ['1 then 2', '2 then 1: same pair!', '12 lists, 6 pairs'],
            value: 'twice',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Bigger next',
            lines: ['after 1: 2, 3 or 4', 'never 2 then 1', 'each pair once'],
            value: '6',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'room',
      label: 'Leave room',
      title: 'Don’t pick a kid with no partner',
      tone: 'blue',
      body: [
        'With “bigger next”, kid 4 can never go first: nobody is bigger than 4 to fill seat 2.',
        'So the loop stops early. With s seats still free, the last kid worth trying is [[blue|n − s + 1]]. That leaves just enough bigger kids for the other seats.',
      ],
      note: 'In code: num <= n − (k − len(path)) + 1. Here k − len(path) is the number of free seats.',
      scene: {
        kind: 'array',
        headline: 'Kids 1 to 4, waiting on the dock',
        rows: [{ label: 'kids', values: [1, 2, 3, 4] }],
        frames: [
          {
            hint: 'Empty canoe, 2 seats free. Last kid to try first: 4 − 2 + 1 = 3.',
            pointers: [{ at: 2, label: 'last', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'free seats', value: '2', tone: 'blue' },
              { label: 'try', value: '1, 2, 3', tone: 'blue' },
            ],
          },
          {
            hint: 'Kid 4 first? No bigger kid is left for seat 2. So 4 is never tried here.',
            pointers: [{ at: 2, label: 'last', tone: 'blue' }],
            marks: [{ from: 3, tone: 'red', style: 'cross' }],
            board: [
              { label: 'free seats', value: '2', tone: 'blue' },
              { label: 'try', value: '1, 2, 3', tone: 'blue' },
            ],
            say: { text: 'no partner possible → skip', tone: 'red' },
          },
          {
            hint: 'Kid 1 is seated, 1 seat free. Last kid to try: 4 − 1 + 1 = 4.',
            pointers: [{ at: 3, label: 'last', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'free seats', value: '1', tone: 'blue' },
              { label: 'try', value: '2, 3, 4', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'Grow the tree',
      title: 'Seat, save, go back, seat the next',
      tone: 'green',
      body: [
        'Each node is a call, named after the kids seated so far. [[orange|Orange]] lines are the path right now. When both seats are full, save the pair and go back up.',
        'The tags are the save order.',
      ],
      note: 'Only full canoes are saved. The single-kid nodes are steps on the way.',
      scene: {
        ...tree,
        headline: 'Each leaf is one saved pair',
        frames: [
          {
            hint: 'Empty canoe. The loop will try kids 1, 2 and 3.',
            nodes: { '{}': 'current' },
            hide: hiddenAfter(1),
            board: chips('{ }', '1 to 3', 0),
          },
          {
            hint: 'Seat kid 1. One seat left: try 2, 3 and 4.',
            nodes: { '{}': 'visited', '1': 'current' },
            hide: hiddenAfter(2),
            edges: [walk('{}', '1')],
            board: chips('{1}', '2 to 4', 0),
          },
          {
            hint: 'Seat kid 2 → {1, 2}. Both seats full: save #1 and go back.',
            nodes: { '{}': 'visited', '1': 'visited', '12': 'current' },
            tags: tagsFor(3),
            hide: hiddenAfter(3),
            edges: [walk('{}', '1'), walk('1', '12')],
            board: chips('{1, 2}', 'full', 1),
          },
          {
            hint: 'Next try for seat 2: kid 3 → {1, 3}. Save #2.',
            nodes: { '{}': 'visited', '1': 'visited', '12': 'done', '13': 'current' },
            tags: tagsFor(4),
            hide: hiddenAfter(4),
            edges: [walk('{}', '1'), walk('1', '13')],
            board: chips('{1, 3}', 'full', 2),
          },
          {
            hint: 'Kid 4 → {1, 4}. Save #3. Kid 1 has no more partners to try.',
            nodes: { '{}': 'visited', '1': 'visited', '12': 'done', '13': 'done', '14': 'current' },
            tags: tagsFor(5),
            hide: hiddenAfter(5),
            edges: [walk('{}', '1'), walk('1', '14')],
            board: chips('{1, 4}', 'full', 3),
          },
          {
            hint: 'Back at the empty canoe, seat kid 2. Seat 2 can be 3 or 4.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '13': 'done',
              '14': 'done',
              '2': 'current',
            },
            tags: tagsFor(6),
            hide: hiddenAfter(6),
            edges: [walk('{}', '2')],
            board: chips('{2}', '3 to 4', 3),
          },
          {
            hint: 'Kid 3 → {2, 3}. Save #4.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '13': 'done',
              '14': 'done',
              '2': 'visited',
              '23': 'current',
            },
            tags: tagsFor(7),
            hide: hiddenAfter(7),
            edges: [walk('{}', '2'), walk('2', '23')],
            board: chips('{2, 3}', 'full', 4),
          },
          {
            hint: 'Kid 4 → {2, 4}. Save #5.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '13': 'done',
              '14': 'done',
              '2': 'visited',
              '23': 'done',
              '24': 'current',
            },
            tags: tagsFor(8),
            hide: hiddenAfter(8),
            edges: [walk('{}', '2'), walk('2', '24')],
            board: chips('{2, 4}', 'full', 5),
          },
          {
            hint: 'Back at the empty canoe, seat kid 3. Seat 2 can only be kid 4.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '13': 'done',
              '14': 'done',
              '2': 'done',
              '23': 'done',
              '24': 'done',
              '3': 'current',
            },
            tags: tagsFor(9),
            hide: hiddenAfter(9),
            edges: [walk('{}', '3')],
            board: chips('{3}', '4 to 4', 5),
          },
          {
            hint: 'Kid 4 → {3, 4}. Save #6.',
            nodes: {
              '{}': 'visited',
              '1': 'done',
              '12': 'done',
              '13': 'done',
              '14': 'done',
              '2': 'done',
              '23': 'done',
              '24': 'done',
              '3': 'visited',
              '34': 'current',
            },
            tags: tagsFor(10),
            hide: hiddenAfter(10),
            edges: [walk('{}', '3'), walk('3', '34')],
            board: chips('{3, 4}', 'full', 6),
          },
          {
            hint: 'The empty canoe’s loop stops at 3. Kid 4 alone is never tried: no partner left.',
            nodes: {
              '{}': 'done',
              '1': 'done',
              '12': 'done',
              '13': 'done',
              '14': 'done',
              '2': 'done',
              '23': 'done',
              '24': 'done',
              '3': 'done',
              '34': 'done',
              '4': 'dim',
            },
            tags: { ...tagsFor(11), '4': 'skip' },
            edges: [{ from: '{}', to: '4', tone: 'red', style: 'cross' }],
            board: chips('{ }', 'stop at 3', 6),
            say: { text: '6 leaves = 6 pairs, each once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six pairs, in save order',
      tone: 'pink',
      body: [
        'Read the six leaves #1 to #6 off the tree. Each row below is one pair: a number means that kid is in the canoe.',
        'Every row has exactly 2 kids, and no pair appears twice.',
      ],
      note: 'Answer: [1 2], [1 3], [1 4], [2 3], [2 4], [3 4]. Any order is allowed.',
      scene: {
        kind: 'grid',
        headline: 'One row per pair',
        rowLabels: ['#1', '#2', '#3', '#4', '#5', '#6'],
        colLabels: ['1', '2', '3', '4'],
        cells: [
          [1, 2, o, o],
          [1, o, 3, o],
          [1, o, o, 4],
          [o, 2, 3, o],
          [o, 2, o, 4],
          [o, o, 3, 4],
        ],
        frames: [
          {
            hint: 'Shaded = in the canoe. Kid 1 is in the first three pairs, kid 4 in three too.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 0, tone: 'orange', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, r2: 4, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 2, tone: 'green', style: 'fill' },
              { r: 5, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
              { r: 4, c: 3, r2: 5, c2: 3, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'pairs', value: '6 = 4 choose 2', tone: 'pink' }],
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
        'btComb is one node of the tree. path is the kids seated so far, idx is the smallest kid allowed next. A full path is copied into the answer.',
      ],
      note: 'The loop limit is the “leave room” rule. It never starts a branch that cannot fill every seat.',
      scene: {
        kind: 'code',
        code: 'func combinationNums(n, k int) [][]int {\n\tres := make([][]int, 0)\n\tbtComb(1, n, k, []int{}, &res)\n\treturn res\n}\n\nfunc btComb(idx, n, k int, path []int, res *[][]int) {\n\tif len(path) == k {\n\t\trow := make([]int, k)\n\t\tcopy(row, path)\n\t\t*res = append(*res, row)\n\t\treturn\n\t}\n\tfor num := idx; num <= n-(k-len(path))+1; num++ {\n\t\tbtComb(num+1, n, k, append(path, num), res)\n\t}\n}\n',
        notes: [
          {
            match: 'res := make([][]int, 0)',
            note: 'an empty list of canoe pairs',
            tone: 'green',
            role: 'setup',
            why: 'The answer starts empty and the calls add each full pair to it, so main can hand back `[]` even when nothing fits.',
          },
          {
            match: 'btComb(1, n, k, []int{}, &res)',
            note: 'start: empty canoe, kid 1 first',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the tree: no kids seated, and the smallest kid allowed is 1. Passing &res lets every call write into the same list.',
          },
          {
            match: 'return res',
            note: 'all six pairs, in save order',
            tone: 'pink',
            role: 'result',
            why: 'When the root call returns, the whole tree has been walked, so res holds [1 2] … [3 4] in the order they were saved.',
          },
          {
            match: 'if len(path) == k {',
            note: 'every seat full: save',
            tone: 'green',
            role: 'guard',
            why: 'A path with k kids is a finished team: a leaf of the tree. Going deeper would only overfill the canoe.',
          },
          {
            match: 'row := make([]int, k)',
            note: 'save a copy: path keeps changing',
            tone: 'pink',
            role: 'setup',
            why: 'path shares memory with its siblings, so the next seating would scribble over [1 2]. A fresh row keeps the saved pair safe.',
          },
          {
            match: 'copy(row, path)',
            note: 'copy the two kids into the row',
            tone: 'pink',
            role: 'store',
            why: 'Fills the fresh row with the kids seated right now, so it no longer depends on path.',
          },
          {
            match: '*res = append(*res, row)',
            note: 'add the pair to the answer',
            tone: 'green',
            role: 'push',
            why: 'This is the moment a tag #1 … #6 is written: the finished pair joins the list in save order.',
          },
          {
            match: 'return',
            note: 'back up to try the next kid',
            tone: 'green',
            role: 'guard',
            why: 'A full canoe has no more seats, so this call is done and control goes back to the parent loop.',
          },
          {
            match: 'for num := idx; num <= n-(k-len(path))+1; num++ {',
            note: 'bigger kids only, and leave room',
            tone: 'blue',
            role: 'loop',
            why: 'Starting at idx keeps numbers growing, so no pair repeats. Stopping at n − s + 1 skips kids like 4 who could never get a partner.',
          },
          {
            match: 'btComb(num+1, n, k, append(path, num), res)',
            note: 'seat kid num; next must be bigger',
            tone: 'orange',
            role: 'recurse',
            why: 'Going one level down the tree: kid num is seated, and num+1 makes sure the next kid has a bigger number.',
          },
        ],
        cost: {
          time: 'C(n, k) teams, k steps to copy each → O(k · C(n, k))',
          space: 'the answer is O(k · C(n, k)); the path is k deep',
        },
      },
    },
  ],
};

export default spec;
