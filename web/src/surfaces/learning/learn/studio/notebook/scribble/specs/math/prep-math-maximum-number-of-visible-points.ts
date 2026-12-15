import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: points [[1, 0], [1, 1], [-1, 1], [-1, 0], [-1, -1], [0, 0]],
 *          angle = 90, location = [0, 0] → 4.
 * Trace from the catalog solution (the Go reference prints the same numbers):
 *   [0, 0] is the location → same = 1.
 *   angles: A (1, 0) 0, B (1, 1) 45, C (-1, 1) 135, D (-1, 0) 180, E (-1, -1) -135.
 *   sorted: [-135, 0, 45, 135, 180]; doubled: [... , 225, 360, 405, 495, 540].
 *   i=0 (-135) j=1 window 1 · i=1 (0) j=3 window 2 · i=2 (45) j=4 window 2
 *   i=3 (135) j=6 window 3 (135, 180, 225) · i=4 (180) j=6 window 2 → res 3.
 *   answer = 3 + same 1 = 4.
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
const names = ['E', 'A', 'B', 'C', 'D', 'E', 'A', 'B', 'C', 'D'];
const sorted: (number | string)[] = [-135, 0, 45, 135, 180, '', '', '', '', ''];
const doubled = [-135, 0, 45, 135, 180, 225, 360, 405, 495, 540];

const spec: ScribbleSpec = {
  itemId: 'prep-math-maximum-number-of-visible-points',
  title: 'How Visible Points works',
  kicker: 'A camera with a 90° view, six garden gnomes, and one turn to find',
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
        footer: 'You may turn, but you may not walk.',
      },
    },
    {
      id: 'map',
      label: 'The garden map',
      title: 'Where the gnomes stand',
      tone: 'blue',
      body: [
        'Gnomes A and B are to the east. C, D and E stand to the west. F shares your square.',
        'Facing east you would catch A and B. Facing west, C, D and E. Which turn is best? Guessing is risky.',
      ],
      note: 'Columns are x (east is right), rows are y (north is up).',
      scene: {
        ...map,
        headline: 'Garden map: you stand on F’s square',
        frames: [
          {
            hint: 'Six gnomes. You stand in the middle square, at (0, 0).',
            marks: [{ r: 1, c: 1, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'F is at your feet: it is in every photo, whichever way you face.',
            marks: [{ r: 1, c: 1, tone: 'green', style: 'done' }],
            board: [{ label: 'always seen', value: 'F', tone: 'green' }],
          },
          {
            hint: 'Facing east gets A and B. Facing west gets C, D and E.',
            marks: [
              { r: 1, c: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, r2: 1, c2: 2, tone: 'blue', style: 'ring' },
              { r: 0, c: 0, r2: 2, c2: 0, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'there are endless ways to face', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'angles-idea',
      label: 'Gnomes as angles',
      title: 'Turn each gnome into a compass angle',
      tone: 'pink',
      body: [
        'Trying every direction never ends: there are endless ways to face. But only the **gnomes** matter.',
        'Give every gnome its compass angle (east = 0°, north = 90°, south = −90°). Then a photo is a window of angles **90°** wide, and we can slide it along a sorted list.',
      ],
      note: 'math.Atan2(dy, dx) gives the angle in radians; × 180 / π turns it into degrees.',
      scene: {
        kind: 'cards',
        headline: 'Search turns, or search angles?',
        cards: [
          {
            title: 'Try every turn',
            lines: ['0°, 0.1°, 0.2° …', 'never runs out', 'of directions'],
            value: 'endless',
            tone: 'red',
            icon: 'camera',
          },
          {
            title: 'Sort the angles',
            lines: ['one angle per gnome', 'slide a 90° window', 'count inside it'],
            value: '1 pass',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'A best photo can always start right on some gnome’s angle.',
      },
    },
    {
      id: 'measure',
      label: 'Measure the angles',
      title: 'Each gnome gets its angle',
      tone: 'purple',
      body: [
        'Measure from you to each gnome. East is 0°, north-east is 45°, west is 180°, south-west is −135°.',
        'F stands on your spot, so it has no direction. It goes into a separate [[green|same]] counter instead.',
      ],
      scene: {
        kind: 'array',
        headline: 'atan2 angle of each gnome, in degrees',
        showIndex: false,
        rows: [
          { label: 'gnome', values: ['A', 'B', 'C', 'D', 'E', 'F'] },
          { label: 'angle', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Five gnomes around you, one (F) on your spot. No angles yet.',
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
            hint: 'C (−1, 1) is 135°. D (−1, 0) is 180°. E (−1, −1) is −135°.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, 135, 180, -135, ''],
            ],
            marks: [{ row: 1, from: 2, to: 4, tone: 'pink', style: 'fill' }],
          },
          {
            hint: 'F is at (0, 0), your own spot: no angle. same = 1.',
            values: [
              ['A', 'B', 'C', 'D', 'E', 'F'],
              [0, 45, 135, 180, -135, 'same'],
            ],
            marks: [{ row: 1, from: 5, tone: 'green', style: 'ring' }],
            board: [{ label: 'same', value: '1', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'wrap',
      label: 'Sort and wrap around',
      title: 'Sort, then go round a second time',
      tone: 'orange',
      body: [
        'Sort the five angles. But a photo can face across the −180° / 180° seam: west, where 180° and −135° are neighbours.',
        'Fix: copy every angle again with **+360°** added. −135° comes back as 225°, right after 180°. Now any window is one straight stretch.',
      ],
      note: '225° and −135° are the same direction: one full turn apart.',
      scene: {
        kind: 'array',
        headline: 'Sorted angles, then once more + 360',
        rows: [
          { label: 'gnome', values: names },
          { label: 'angle', values: sorted },
        ],
        frames: [
          {
            hint: 'Sorted: E −135, A 0, B 45, C 135, D 180.',
            marks: [{ row: 1, from: 0, to: 4, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Add 360 to each one for a second lap: 225, 360, 405, 495, 540.',
            values: [names, doubled],
            marks: [
              { row: 1, from: 0, to: 4, tone: 'orange', style: 'fill' },
              { row: 1, from: 5, to: 9, tone: 'yellow', style: 'fill' },
            ],
            links: [{ from: [1, 0], to: [0, 5], tone: 'orange', label: '+360' }],
            say: { text: 'E shows up again as 225, just after D', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'slide',
      label: 'Slide the window',
      title: 'Start the view at each gnome',
      tone: 'green',
      body: [
        'For each start gnome **i** in the first lap, finger [[blue|j]] runs right while the angle is at most i’s angle + 90°. Then j − i gnomes fit in the photo.',
        'j never walks back, and it may not pass i + 5, so no gnome is counted twice.',
      ],
      note: 'j points at the first box that does NOT fit. The bracket shows the gnomes in the photo.',
      scene: {
        kind: 'array',
        headline: 'A 90° window over the angles',
        rows: [
          { label: 'gnome', values: names },
          { label: 'angle', values: doubled },
        ],
        frames: [
          {
            hint: 'Start: i = 0, j = 0, best = 0.',
            pointers: [{ row: 1, at: 0, label: 'i', tone: 'green' }],
            board: [
              { label: 'j', value: '0', tone: 'blue' },
              { label: 'best', value: '0' },
            ],
          },
          {
            hint: 'i at E (−135): the view ends at −45. Only E fits. Window 1.',
            pointers: [
              { row: 1, at: 0, label: 'i', tone: 'green' },
              { row: 1, at: 1, label: 'j', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'view', value: '−135 to −45' },
              { label: 'window', value: '1' },
              { label: 'best', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'i at A (0): the view ends at 90. A and B fit, C (135) does not. Window 2.',
            pointers: [
              { row: 1, at: 1, label: 'i', tone: 'green' },
              { row: 1, at: 3, label: 'j', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 1, to: 2, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'view', value: '0 to 90' },
              { label: 'window', value: '2' },
              { label: 'best', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'i at B (45): the view ends at 135. C sits right on the edge, so it counts. Window 2.',
            pointers: [
              { row: 1, at: 2, label: 'i', tone: 'green' },
              { row: 1, at: 4, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 2, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'view', value: '45 to 135' },
              { label: 'window', value: '2' },
              { label: 'best', value: '2' },
            ],
          },
          {
            hint: 'i at C (135): the view ends at 225. C, D and E’s copy (225) fit. Window 3!',
            pointers: [
              { row: 1, at: 3, label: 'i', tone: 'green' },
              { row: 1, at: 6, label: 'j', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 3, to: 5, tone: 'green', style: 'bracket' },
              { row: 0, from: 3, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'view', value: '135 to 225' },
              { label: 'window', value: '3' },
              { label: 'best', value: '3', tone: 'green' },
            ],
            say: { text: 'the second lap lets the view cross the seam', tone: 'orange' },
          },
          {
            hint: 'i at D (180): the view ends at 270. D and E’s copy fit, 360 does not. Window 2.',
            pointers: [
              { row: 1, at: 4, label: 'i', tone: 'green' },
              { row: 1, at: 6, label: 'j', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 4, to: 5, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'view', value: '180 to 270' },
              { label: 'window', value: '2' },
              { label: 'best', value: '3', tone: 'green' },
            ],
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
        'The best window held **3** gnomes: C, D and E, facing from 135° round to 225°, that is, west.',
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
              { label: 'best window', value: '3' },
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
        'The first loop measures angles and counts gnomes on your spot. Then sort, add the second lap, and slide the window with i and j.',
      ],
      note: 'The tiny 1e-12 lets an edge gnome count even if rounding makes its angle a hair too big.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"math"\n\t"sort"\n)\n\nfunc visiblePoints(points [][]int, angle int, location []int) int {\n\tsame := 0\n\tvar angles []float64\n\tfor _, p := range points {\n\t\tif p[0] == location[0] && p[1] == location[1] {\n\t\t\tsame++\n\t\t} else {\n\t\t\ta := math.Atan2(float64(p[1]-location[1]), float64(p[0]-location[0])) * 180 / math.Pi\n\t\t\tangles = append(angles, a)\n\t\t}\n\t}\n\tsort.Float64s(angles)\n\tn := len(angles)\n\tfor i := 0; i < n; i++ {\n\t\tangles = append(angles, angles[i]+360)\n\t}\n\tres, j := 0, 0\n\tlimit := float64(angle) + 1e-12\n\tfor i := 0; i < n; i++ {\n\t\tfor j < i+n && angles[j]-angles[i] <= limit {\n\t\t\tj++\n\t\t}\n\t\tif j-i > res {\n\t\t\tres = j - i\n\t\t}\n\t}\n\treturn res + same\n}\n',
        notes: [
          {
            match: 'same := 0',
            note: 'gnomes at your feet, so far',
            tone: 'green',
            role: 'setup',
            why: 'A gnome on your own spot has no direction, so it is counted apart and added to every photo.',
          },
          {
            match: 'var angles []float64',
            note: 'compass angles of the others',
            tone: 'purple',
            role: 'setup',
            why: 'Only the gnomes matter, so each one becomes a single angle to slide a window over.',
          },
          {
            match: 'for _, p := range points',
            note: 'visit every gnome',
            tone: 'purple',
            role: 'loop',
            why: 'Each gnome is either at your feet or gets an angle; one pass sorts them into the two groups.',
          },
          {
            match: 'if p[0] == location[0] && p[1] == location[1]',
            note: 'is it standing on your spot?',
            tone: 'green',
            role: 'branch',
            why: 'F shares your square, and an angle to yourself means nothing, so it must not go into the list.',
          },
          {
            match: 'same++',
            note: 'a gnome at your feet: always seen',
            tone: 'green',
            role: 'update',
            why: 'F is in every photo whichever way you turn, so it is simply counted once.',
          },
          {
            match: 'a := math.Atan2',
            note: 'the gnome’s compass angle in degrees',
            tone: 'purple',
            role: 'setup',
            why: 'Atan2 gives the direction from you to the gnome; × 180 / π turns it into degrees like east = 0°, west = 180°.',
          },
          {
            match: 'angles = append(angles, a)',
            note: 'add it to the list',
            tone: 'purple',
            role: 'push',
            why: 'Five gnomes go in the list; F stays out of it.',
          },
          {
            match: 'sort.Float64s(angles)',
            note: 'line the angles up',
            tone: 'orange',
            role: 'sort',
            why: 'Sorted angles make every photo a stretch of neighbours, so a sliding window can find it.',
          },
          {
            match: 'n := len(angles)',
            note: 'five gnomes with an angle',
            tone: 'orange',
            role: 'setup',
            why: 'n marks where the first lap ends, before the +360° copies are added.',
          },
          {
            match: 'for i := 0; i < n; i++',
            note: 'copy each angle once',
            tone: 'orange',
            role: 'loop',
            why: 'Every gnome needs a twin one full turn later, so the window can wrap past the 180° seam.',
          },
          {
            match: 'angles[i]+360',
            note: 'second lap: cross the seam',
            tone: 'orange',
            role: 'push',
            why: '−135° comes back as 225°, right after 180°, so facing west is one straight stretch.',
          },
          {
            match: 'res, j := 0, 0',
            note: 'best photo so far; window end',
            tone: 'blue',
            role: 'setup',
            why: 'j only ever moves right, so the whole slide stays one pass over the angles.',
          },
          {
            match: 'limit := float64(angle)',
            note: 'the view is angle degrees wide',
            tone: 'blue',
            role: 'setup',
            why: 'A gnome fits when it is at most 90° past the start; the tiny 1e-12 forgives rounding in the angles.',
          },
          {
            match: 'for i := 0; i < n; i++',
            note: 'start the view at gnome i',
            tone: 'blue',
            role: 'loop',
            why: 'The best photo always starts at some gnome, so trying each first-lap gnome as the left edge covers every case.',
          },
          {
            match: 'for j < i+n && angles[j]-angles[i] <= limit',
            note: 'j runs right while the gnome fits',
            tone: 'blue',
            role: 'loop',
            why: 'j < i + n stops the window wrapping onto i’s own twin, so no gnome is counted twice.',
          },
          {
            match: 'j++',
            note: 'one more gnome in the photo',
            tone: 'blue',
            role: 'move',
            why: 'j never steps back, because a later start can only reach as far or farther.',
          },
          {
            match: 'if j-i > res',
            note: 'more gnomes than the best?',
            tone: 'green',
            role: 'compare',
            why: 'j − i is the number of gnomes from i up to just before j: 3 for the window from 135° to 225°.',
          },
          {
            match: 'res = j - i',
            note: 'best window so far',
            tone: 'green',
            role: 'update',
            why: 'The west-facing window with C, D and E beats the two-gnome east window.',
          },
          {
            match: 'return res + same',
            note: 'best window + gnomes at your feet',
            tone: 'pink',
            role: 'result',
            why: 'F is in every photo, so 3 + 1 = [[pink|4]] gnomes.',
          },
        ],
        cost: {
          time: 'the sort dominates → O(n log n)',
          space: 'two laps of angles → O(n)',
        },
      },
    },
  ],
};

export default spec;
