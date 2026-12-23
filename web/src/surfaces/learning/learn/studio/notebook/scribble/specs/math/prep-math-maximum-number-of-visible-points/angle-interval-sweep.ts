import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-math-maximum-number-of-visible-points/angle-interval-sweepPart2';
import {
  chart,
  column,
  ranges,
} from '../_parts/prep-math-maximum-number-of-visible-points/angle-interval-sweepShared';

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
    ...stepsPart2,
  ],
};

export default spec;
