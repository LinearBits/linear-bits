import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: points [[1, 0], [1, 1], [-1, 1], [-1, 0], [-1, -1], [0, 0]],
 *          angle = 90, location = [0, 0] → 4 (the reference spec's garden).
 * Trace from a Go run of the alternate (events printed in degrees after the sort):
 *   F (0, 0) is the location → same = 1.
 *   directions: A 0, B 45, C 135, D 180, E -135 + 360 = 225.
 *   ranges of view starts s (view covers s .. s + 90):
 *     A [-90, 0] wraps → [270-, 360] + [0, 0];  B [-45, 45] wraps → [315-, 360] + [0, 45];
 *     C [45-, 135];  D [90-, 180];  E [135-, 225]   (x- = x minus a 1e-12 slack)
 *   sorted sweep (active / best):
 *     0 +A 1/1 · 0 +B 2/2 · 0 -A 1/2 · 45- +C 2/2 · 45 -B 1/2 · 90- +D 2/2 ·
 *     135- +E 3/3 · 135 -C 2/3 · 180 -D 1/3 · 225 -E 0/3 · 270- +A 1/3 ·
 *     315- +B 2/3 · 360 -B, -A 0/3   → best 3, answer 3 + same 1 = 4.
 */

const garden = [
  ['C', '', 'B'],
  ['D', 'F', 'A'],
  ['E', '', ''],
];
const map = {
  kind: 'grid' as const,
  rowLabels: ['1', '0', '-1'],
  colLabels: ['-1', '0', '1'],
  cells: garden,
};

const blankRow = ['', '', '', '', '', '', '', '', ''];
const chart = {
  kind: 'grid' as const,
  rowLabels: ['A', 'B', 'C', 'D', 'E'],
  colLabels: ['0', '45', '90', '135', '180', '225', '270', '315', '360'],
  cells: [blankRow, blankRow, blankRow, blankRow, blankRow],
};
/* Each gnome's range of view starts, one fill per piece (columns are every 45°). */
const ranges = [
  { r: 0, c: 6, c2: 8, tone: 'blue' as const, style: 'fill' as const },
  { r: 0, c: 0, tone: 'blue' as const, style: 'fill' as const },
  { r: 1, c: 7, c2: 8, tone: 'purple' as const, style: 'fill' as const },
  { r: 1, c: 0, c2: 1, tone: 'purple' as const, style: 'fill' as const },
  { r: 2, c: 1, c2: 3, tone: 'pink' as const, style: 'fill' as const },
  { r: 3, c: 2, c2: 4, tone: 'orange' as const, style: 'fill' as const },
  { r: 4, c: 3, c2: 5, tone: 'teal' as const, style: 'fill' as const },
];
const column = (c: number) => ({
  r: 0,
  c,
  r2: 4,
  c2: c,
  tone: 'ink' as const,
  style: 'ring' as const,
});

const spec: ScribbleSpec = {
  itemId: 'prep-math-maximum-number-of-visible-points',
  solution: {
    approachId: 'angle-interval-sweep',
    label: 'Angle interval sweep',
    file: 'variants/angle-interval-sweep.go',
  },
  title: 'Visible Points by sweeping ranges',
  kicker: 'Give each gnome the range of turns that sees it, then sweep for the busiest',
  steps: [
    {
      id: 'story',
      label: 'The gnome photo',
      title: 'Fit the most gnomes in one photo',
      tone: 'teal',
      body: [
        'You stand in a garden at (0, 0) holding a camera. Its view is **90°** wide, a quarter of a full turn.',
        'Six gnomes stand around you. One of them, F, stands right at your feet. Turn to face any direction: how many gnomes can be in [[green|one photo]]?',
      ],
      note: 'A gnome exactly on the edge of the view still counts. A gnome at your own spot is always in the photo.',
      scene: {
        kind: 'story',
        headline: 'Most gnomes inside a 90° view?',
        props: [
          { icon: 'person', label: 'You', sub: 'at (0, 0)', tone: 'orange' },
          { icon: 'camera', label: 'Camera', sub: '90° wide view', tone: 'blue' },
          { icon: 'tree', label: 'Six gnomes', sub: 'all around you', tone: 'green', badge: '6' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'turn', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'how many?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: for each gnome, find every turn that sees it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Slide a window, or stack ranges?',
      tone: 'pink',
      body: [
        'The main way sorts the gnomes’ angles, adds a +360° lap, and slides a 90°-wide window along them.',
        'This way flips the question: for each gnome, which [[orange|turns of the camera]] see it? That is a range of directions. Then sweep once round the circle and count how many ranges overlap at each moment.',
      ],
      note: 'Both sort, so both take O(n log n) time and O(n) space. The sweep sorts up to 4 events per gnome; the main way sorts just 1 angle per gnome.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best turn',
        cards: [
          {
            title: 'Sliding window',
            lines: ['sort the gnome angles', 'add a +360° lap', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'camera',
          },
          {
            title: 'Range sweep',
            lines: ['each gnome → a range', 'cut ranges at 0°', 'count the overlaps'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the range sweep.',
      },
    },
    {
      id: 'measure',
      label: 'Measure directions',
      title: 'Each gnome gets a direction',
      tone: 'purple',
      body: [
        'Measure from you to each gnome, going round from east: east 0°, north-east 45°, west 180°.',
        'E is south-west: atan2 says −135°, and the code adds a full turn to make it [[purple|225°]], the same direction. F stands on your spot, so it goes into the [[green|same]] counter instead.',
      ],
      scene: {
        kind: 'array',
        headline: 'Direction of each gnome, 0° to 360°',
        showIndex: false,
        rows: [
          { label: 'gnome', values: ['A', 'B', 'C', 'D', 'E', 'F'] },
          { label: 'angle', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Five gnomes around you, one (F) on your spot. No directions yet.',
          },
          {
            hint: 'A (1, 0) is due east: 0°. B (1, 1) is north-east: 45°.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, '', '', '', ''],
            ],
            marks: [{ row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'C (−1, 1) is 135°. D (−1, 0) is 180°.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, 135, 180, '', ''],
            ],
            marks: [{ row: 1, from: 2, to: 3, tone: 'pink', style: 'fill' }],
          },
          {
            hint: 'E (−1, −1): atan2 gives −135°, below 0.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, 135, 180, -135, ''],
            ],
            marks: [{ row: 1, from: 4, tone: 'red', style: 'ring' }],
          },
          {
            hint: 'Add a full turn: −135° + 360° = 225°, the same direction.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, 135, 180, 225, ''],
            ],
            marks: [{ row: 1, from: 4, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'F is at (0, 0), your own spot: no direction. same = 1.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, 135, 180, 225, 'same'],
            ],
            marks: [{ row: 1, from: 5, tone: 'green', style: 'ring' }],
            board: [{ label: 'same', value: '1', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'range-idea',
      label: 'Which turns see C?',
      title: 'Each gnome is seen by a range of turns',
      tone: 'orange',
      body: [
        'Say the photo covers from a start direction **s** round to s + 90°. Gnome C at 135° is in it when s is anywhere from [[orange|45° to 135°]], edges included.',
        'So every gnome becomes a range of starts: from its direction − 90° up to its direction. A range that dips below 0° is cut in two, and the part below 0° moves up by 360°.',
      ],
      scene: {
        kind: 'array',
        headline: 'Start directions s, every 45°',
        showIndex: false,
        rows: [{ label: 'start s', values: [0, 45, 90, 135, 180, 225, 270, 315, 360] }],
        frames: [
          {
            hint: 'Every start direction s from 0° to 360°. The view covers s to s + 90°.',
          },
          {
            hint: 'C at 135° is in the photo for any start from 45° to 135°.',
            pointers: [{ at: 3, label: 'C', tone: 'pink' }],
            marks: [{ from: 1, to: 3, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'C', value: '135°', tone: 'pink' },
              { label: 'range', value: '45° to 135°', tone: 'orange' },
            ],
          },
          {
            hint: 'A at 0° needs starts from −90° to 0°. Cut at 0°: 270° to 360°, plus 0° itself.',
            pointers: [{ at: 0, label: 'A', tone: 'blue' }],
            marks: [
              { from: 6, to: 8, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'A', value: '0°', tone: 'blue' },
              { label: 'range', value: '270°–360° and 0°', tone: 'blue' },
            ],
            say: { text: 'a range that crosses 0° becomes two pieces', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'ranges',
      label: 'All the ranges',
      title: 'Stack every gnome’s range',
      tone: 'blue',
      body: [
        'One row per gnome, one column per start direction. C, D and E each get one piece. A and B dip below 0°, so each gets **two** pieces.',
        'Every piece is an [[green|enter]] event at its first start and a [[red|leave]] event at its last. The column crossed by the most pieces is the best turn.',
      ],
      note: 'The code widens the view by a tiny 1e-12, so a range starts a hair before its column. An edge gnome is never lost to rounding.',
      scene: {
        ...chart,
        headline: 'Ranges of view starts, gnome by gnome',
        frames: [
          {
            hint: 'Five gnomes, nine start directions. No ranges yet.',
          },
          {
            hint: 'C: 45° to 135°. D: 90° to 180°. E: 135° to 225°.',
            marks: ranges.slice(4),
          },
          {
            hint: 'A: 270° to 360°, plus the single start 0°.',
            marks: [...ranges.slice(0, 2), ...ranges.slice(4)],
          },
          {
            hint: 'B: 315° to 360°, plus 0° to 45°. All seven pieces are on the chart.',
            marks: ranges,
            say: { text: 'the busiest column is the best turn', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Sweep to 135°',
      title: 'Sweep round: enter and leave',
      tone: 'green',
      body: [
        'Sort all 14 events by direction and walk round from 0°. An **enter** adds one to [[blue|active]], a **leave** takes one away, and best keeps the biggest active seen.',
        'On a tie, enters go first. That is why A’s one-point piece at 0° still counts.',
      ],
      scene: {
        ...chart,
        headline: 'Sweep from 0°',
        frames: [
          {
            hint: 'Start at 0°: active = 0, best = 0.',
            marks: [...ranges, column(0)],
            board: [
              { label: 'active', value: '0', tone: 'blue' },
              { label: 'best', value: '0', tone: 'green' },
            ],
          },
          {
            hint: '0°: A’s one-point piece enters. active = 1, best = 1.',
            marks: [...ranges, column(0), { r: 0, c: 0, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['A'] },
            board: [
              { label: 'at', value: '0°' },
              { label: 'active', value: '1', tone: 'blue' },
              { label: 'best', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '0°: B’s piece 0°–45° enters too. active = 2, best = 2.',
            marks: [...ranges, column(0), { r: 1, c: 0, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['A', 'B'] },
            board: [
              { label: 'at', value: '0°' },
              { label: 'active', value: '2', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: '0°: A’s one-point piece leaves. active = 1.',
            marks: [...ranges, column(0), { r: 0, c: 0, tone: 'red', style: 'cross' }],
            strip: { label: 'in view', items: ['B'] },
            board: [
              { label: 'at', value: '0°' },
              { label: 'active', value: '1', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'A hair before 45°: C enters. active = 2.',
            marks: [...ranges, column(1), { r: 2, c: 1, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['B', 'C'] },
            board: [
              { label: 'at', value: '45° − a hair' },
              { label: 'active', value: '2', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: '45°: B’s piece leaves. active = 1.',
            marks: [...ranges, column(1), { r: 1, c: 1, tone: 'red', style: 'cross' }],
            strip: { label: 'in view', items: ['C'] },
            board: [
              { label: 'at', value: '45°' },
              { label: 'active', value: '1', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'A hair before 90°: D enters. active = 2.',
            marks: [...ranges, column(2), { r: 3, c: 2, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['C', 'D'] },
            board: [
              { label: 'at', value: '90° − a hair' },
              { label: 'active', value: '2', tone: 'blue' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'A hair before 135°: E enters while C is still in. active = 3, best = 3!',
            marks: [...ranges, column(3), { r: 4, c: 3, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['C', 'D', 'E'] },
            board: [
              { label: 'at', value: '135° − a hair' },
              { label: 'active', value: '3', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
            say: { text: 'start at 135°: C, D and E in one photo', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sweep-rest',
      label: 'Finish the lap',
      title: 'Finish the lap: best stays 3',
      tone: 'teal',
      body: [
        'Keep sweeping. C, D and E leave one by one, then the end pieces of A and B enter near 270° and 315°.',
        'Active never climbs past 3 again, so **best = 3**.',
      ],
      scene: {
        ...chart,
        headline: 'Sweep from 135° to 360°',
        frames: [
          {
            hint: '135°: C’s range leaves. active = 2.',
            marks: [...ranges, column(3), { r: 2, c: 3, tone: 'red', style: 'cross' }],
            strip: { label: 'in view', items: ['D', 'E'] },
            board: [
              { label: 'at', value: '135°' },
              { label: 'active', value: '2', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
          },
          {
            hint: '180°: D leaves. active = 1.',
            marks: [...ranges, column(4), { r: 3, c: 4, tone: 'red', style: 'cross' }],
            strip: { label: 'in view', items: ['E'] },
            board: [
              { label: 'at', value: '180°' },
              { label: 'active', value: '1', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
          },
          {
            hint: '225°: E leaves. active = 0: nobody is in view.',
            marks: [...ranges, column(5), { r: 4, c: 5, tone: 'red', style: 'cross' }],
            board: [
              { label: 'at', value: '225°' },
              { label: 'active', value: '0', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'A hair before 270°: A’s end piece enters. active = 1.',
            marks: [...ranges, column(6), { r: 0, c: 6, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['A'] },
            board: [
              { label: 'at', value: '270° − a hair' },
              { label: 'active', value: '1', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'A hair before 315°: B’s end piece enters. active = 2.',
            marks: [...ranges, column(7), { r: 1, c: 7, tone: 'green', style: 'done' }],
            strip: { label: 'in view', items: ['A', 'B'] },
            board: [
              { label: 'at', value: '315° − a hair' },
              { label: 'active', value: '2', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
          },
          {
            hint: '360°: both end pieces leave. active = 0, and best stays 3.',
            marks: [
              ...ranges,
              column(8),
              { r: 0, c: 8, tone: 'red', style: 'cross' },
              { r: 1, c: 8, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'at', value: '360°' },
              { label: 'active', value: '0', tone: 'blue' },
              { label: 'best', value: '3', tone: 'green' },
            ],
            say: { text: 'the busiest moment held 3 gnomes', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Face west: four gnomes in the photo',
      tone: 'pink',
      body: [
        'The busiest start was 135°: the view from 135° round to 225° holds C, D and E. That is west.',
        'Add the [[green|1]] gnome at your feet: 3 + 1 = **4** gnomes in one photo.',
      ],
      note: 'Answer: 4.',
      scene: {
        ...map,
        headline: 'The photo facing west',
        frames: [
          {
            hint: 'C, D and E fill the 90° view. F at your feet is always in.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 0, tone: 'green', style: 'done' },
              { r: 1, c: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, r2: 1, c2: 2, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'best', value: '3' },
              { label: 'same', value: '1' },
              { label: 'answer', value: '4', tone: 'green' },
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
        'The first loop turns each gnome into a range of view starts, cut in two when it dips below 0°. Then the events are sorted, enters first on ties, and one sweep keeps active and best.',
      ],
      scene: {
        kind: 'code',
        code: 'import (\n\t"math"\n\t"sort"\n)\n\ntype viewEvent struct {\n\tposition float64\n\tdelta    int\n}\n\nfunc visiblePoints(points [][]int, angle int, location []int) int {\n\tif angle >= 360 {\n\t\treturn len(points)\n\t}\n\tfullTurn := 2 * math.Pi\n\twidth := float64(angle)*math.Pi/180 + 1e-12 // slack so rounding never drops a point on the edge\n\tsame := 0\n\tevents := make([]viewEvent, 0, len(points)*4)\n\tfor _, point := range points {\n\t\tif point[0] == location[0] && point[1] == location[1] {\n\t\t\tsame++\n\t\t\tcontinue\n\t\t}\n\t\tdirection := math.Atan2(float64(point[1]-location[1]), float64(point[0]-location[0]))\n\t\tif direction < 0 {\n\t\t\tdirection += fullTurn\n\t\t}\n\t\tstart := direction - width\n\t\tif start < 0 {\n\t\t\tevents = append(events,\n\t\t\t\tviewEvent{start + fullTurn, 1},\n\t\t\t\tviewEvent{fullTurn, -1},\n\t\t\t\tviewEvent{0, 1},\n\t\t\t\tviewEvent{direction, -1},\n\t\t\t)\n\t\t} else {\n\t\t\tevents = append(events, viewEvent{start, 1}, viewEvent{direction, -1})\n\t\t}\n\t}\n\tsort.Slice(events, func(left, right int) bool {\n\t\tif events[left].position == events[right].position {\n\t\t\treturn events[left].delta > events[right].delta\n\t\t}\n\t\treturn events[left].position < events[right].position\n\t})\n\tactive, best := 0, 0\n\tfor _, event := range events {\n\t\tactive += event.delta\n\t\tif active > best {\n\t\t\tbest = active\n\t\t}\n\t}\n\treturn best + same\n}\n',
        notes: [
          {
            match: 'if angle >= 360',
            note: 'a full-circle view sees everyone',
            tone: 'teal',
            role: 'guard',
            why: 'A full turn of view needs no sweep; ranges would also wrap more than once.',
          },
          {
            match: 'return len(points)',
            note: 'every gnome is in the photo',
            tone: 'teal',
            role: 'result',
            why: 'Nothing can be outside a 360° view.',
          },
          {
            match: 'fullTurn := 2 * math.Pi',
            note: 'one whole turn: 360°',
            tone: 'purple',
            role: 'setup',
            why: 'Directions are worked out in radians, where a full turn is 2π.',
          },
          {
            match: 'width := float64(angle)*math.Pi/180 + 1e-12',
            note: 'the view’s width, plus a hair of slack',
            tone: 'blue',
            role: 'setup',
            why: 'Degrees become radians; the tiny 1e-12 keeps an edge gnome from being lost to rounding.',
          },
          {
            match: 'same := 0',
            note: 'gnomes at your own spot',
            tone: 'green',
            role: 'setup',
            why: 'A gnome on your spot has no direction, so it is counted apart and added at the end.',
          },
          {
            match: 'events := make([]viewEvent, 0, len(points)*4)',
            note: 'room for up to 4 events per gnome',
            tone: 'orange',
            role: 'setup',
            why: 'A range that wraps past 0° splits into two pieces, each with an enter and a leave.',
          },
          {
            match: 'for _, point := range points',
            note: 'turn each gnome into a range',
            tone: 'orange',
            role: 'loop',
            why: 'Each gnome becomes the range of starting turns from which it is in view.',
          },
          {
            match: 'if point[0] == location[0] && point[1] == location[1]',
            note: 'standing right on your spot?',
            tone: 'green',
            role: 'compare',
            why: 'Atan2 of (0, 0) has no meaning, so gnome F is handled apart.',
          },
          {
            match: 'same++',
            note: 'a gnome at your feet: always seen',
            tone: 'green',
            role: 'update',
            why: 'F is in every photo, whichever way you face.',
          },
          {
            match: 'continue',
            note: 'no range for it',
            tone: 'green',
            role: 'guard',
            why: 'F needs no events, so the loop moves on.',
          },
          {
            match: 'direction := math.Atan2(',
            note: 'the gnome’s direction',
            tone: 'purple',
            role: 'setup',
            why: 'Atan2 gives the angle from you to the gnome: B at (1, 1) is 45°.',
          },
          {
            match: 'if direction < 0',
            note: 'below 0°?',
            tone: 'purple',
            role: 'branch',
            why: 'Atan2 returns −180° to 180°; E at −135° must become 225° so all directions run 0–360.',
          },
          {
            match: 'direction += fullTurn',
            note: 'below 0°: add a full turn',
            tone: 'purple',
            role: 'update',
            why: '−135° + 360° = 225°: the same direction, now on the 0–360 ruler.',
          },
          {
            match: 'start := direction - width',
            note: 'the first start that sees it',
            tone: 'orange',
            role: 'setup',
            why: 'A view starting at s covers s to s + 90°, so it sees the gnome from direction − 90° to direction.',
          },
          {
            match: 'if start < 0',
            note: 'dips below 0°: cut into two pieces',
            tone: 'orange',
            role: 'branch',
            why: 'A’s range −90° to 0° wraps round, so it becomes 270°–360° plus 0°–0°.',
          },
          {
            match: 'events = append(events,',
            note: 'two pieces, four events',
            tone: 'orange',
            role: 'push',
            why: 'Each piece needs its own enter and leave on the 0–360 ruler.',
          },
          {
            match: 'viewEvent{start + fullTurn, 1},',
            note: 'enter near the end of the lap',
            tone: 'orange',
            role: 'push',
            why: 'The wrapped part starts at start + 360°: 270° for A.',
          },
          {
            match: 'viewEvent{fullTurn, -1},',
            note: 'leave at 360°',
            tone: 'orange',
            role: 'push',
            why: 'The wrapped piece runs to the end of the lap.',
          },
          {
            match: 'viewEvent{0, 1},',
            note: 'enter again at 0°',
            tone: 'orange',
            role: 'push',
            why: 'The rest of the range starts the lap at 0°.',
          },
          {
            match: 'viewEvent{direction, -1},',
            note: 'leave at its direction',
            tone: 'orange',
            role: 'push',
            why: 'Past its own direction the gnome falls off the left edge of the view.',
          },
          {
            match: 'events = append(events, viewEvent{start, 1}, viewEvent{direction, -1})',
            note: 'one piece: enter, then leave',
            tone: 'orange',
            role: 'push',
            why: 'C’s range 45°–135° sits wholly on the ruler: one enter, one leave.',
          },
          {
            match: 'sort.Slice(events, func(left, right int) bool',
            note: 'put every event in turn order',
            tone: 'blue',
            role: 'sort',
            why: 'The sweep must meet events in order round the circle; up to 4 per gnome makes this sort bigger.',
          },
          {
            match: 'if events[left].position == events[right].position',
            note: 'two events at the same turn?',
            tone: 'blue',
            role: 'compare',
            why: 'At 0° both A and B enter and A leaves; the order decides if they are counted together.',
          },
          {
            match: 'return events[left].delta > events[right].delta',
            note: 'a tie: enters before leaves',
            tone: 'blue',
            role: 'result',
            why: 'An edge gnome still counts, so a gnome entering at a turn is counted before another one leaves.',
          },
          {
            match: 'return events[left].position < events[right].position',
            note: 'otherwise the smaller turn first',
            tone: 'blue',
            role: 'result',
            why: 'Events are walked in the order a turning camera would meet them.',
          },
          {
            match: 'active, best := 0, 0',
            note: 'in view now, and the most so far',
            tone: 'green',
            role: 'setup',
            why: 'active rises and falls as ranges open and close; best keeps the peak.',
          },
          {
            match: 'for _, event := range events',
            note: 'sweep once round the circle',
            tone: 'blue',
            role: 'loop',
            why: 'One lap past every event finds the turn where the most ranges overlap.',
          },
          {
            match: 'active += event.delta',
            note: 'enter +1, leave −1',
            tone: 'blue',
            role: 'update',
            why: 'active is how many gnomes a view starting here would see: 3 at 135°.',
          },
          {
            match: 'if active > best',
            note: 'more than ever before?',
            tone: 'green',
            role: 'compare',
            why: 'Only the busiest moment matters for the photo.',
          },
          {
            match: 'best = active',
            note: 'the busiest moment so far',
            tone: 'green',
            role: 'update',
            why: 'At 135° C, D and E are all in view, so best becomes 3.',
          },
          {
            match: 'return best + same',
            note: 'best turn + gnomes at your feet',
            tone: 'pink',
            role: 'result',
            why: 'F is in every photo, so it adds to the best turn: 3 + 1 = 4.',
          },
        ],
        cost: {
          time: 'sort up to 4 events per gnome → O(n log n)',
          space: 'the event list → O(n)',
        },
      },
    },
  ],
};

export default spec;
