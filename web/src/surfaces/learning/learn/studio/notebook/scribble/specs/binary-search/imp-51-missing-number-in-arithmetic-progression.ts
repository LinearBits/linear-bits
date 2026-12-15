import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [2, 5, 8, 11, 14, 20, 23, 26] → 17.
 * Trace from the catalog solution (instrumented):
 *   n = 8, diff = (26 − 2) / 8 = 3
 *   low 0 high 7 mid 3: a[3] = 11, expected 11 → match → low = 4
 *   low 4 high 7 mid 5: a[5] = 20, expected 17 → mismatch → high = 4
 *   low 4 high 4 mid 4: a[4] = 14, expected 14 → match → low = 5
 *   low 5 > high 4 → return 2 + 5 × 3 = 17.
 */

const log = [2, 5, 8, 11, 14, 20, 23, 26];

const spec: ScribbleSpec = {
  itemId: 'imp-51-missing-number-in-arithmetic-progression',
  title: 'How Missing Number in AP works',
  kicker: 'A bus that comes every 3 minutes, and one stop nobody wrote down',
  steps: [
    {
      id: 'story',
      label: 'The bus log',
      title: 'Which bus time is missing?',
      tone: 'teal',
      body: [
        'A bus stops at your corner on a steady beat. The driver’s log shows 8 times: **2, 5, 8, 11, 14, 20, 23, 26**.',
        'One stop in the middle was never written down — not the first, not the last. Which time is [[pink|missing]]?',
      ],
      note: 'Numbers with the same gap every time are an arithmetic progression (AP). One term fell out of this one.',
      scene: {
        kind: 'story',
        headline: 'Find the stop that fell out of the log',
        props: [
          { icon: 'car', label: 'Bus log', sub: '8 times written', tone: 'orange', badge: '8' },
          { icon: 'clock', label: 'Steady beat', sub: 'same gap each time', tone: 'blue' },
          { icon: 'magnifier', label: 'Missing stop', sub: 'which time?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The first and last stops are always in the log.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Check every gap, or halve the log?',
      tone: 'pink',
      body: [
        'The obvious way: walk the log and look at every pair of neighbours until one gap is too big. That is a look per time.',
        'The smart way: ask the middle stop one question — [[green|are you on time?]] — and throw half the log away with each answer.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the hole',
        cards: [
          {
            title: 'Check every gap',
            lines: [
              'look at each pair of times',
              'find the one gap that is big',
              '8 times → up to 7 looks',
            ],
            value: 'n looks',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Halve the log',
            lines: ['ask the middle: on time?', 'yes → the hole is right', '8 times → 3 looks'],
            value: 'log n',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'gap',
      label: 'One gap',
      title: 'How long is one gap?',
      tone: 'blue',
      body: [
        'The full timetable had 9 stops, so there were **8 equal gaps** from the first stop to the last. The log has 8 numbers, so n = 8 is also the number of gaps.',
        'One gap = (last − first) ÷ n = (26 − 2) ÷ 8 = [[blue|3 minutes]].',
      ],
      note: 'This works without knowing where the hole is: the first and last stops are always there.',
      scene: {
        kind: 'array',
        headline: 'First 2, last 26, eight gaps between',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'First 2, last 26. Nine stops make 8 gaps, so diff = (26 − 2) / 8 = 3.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'last − first', value: '26 − 2 = 24', tone: 'blue' },
              { label: 'n', value: '8', tone: 'purple' },
              { label: 'diff', value: '24 / 8 = 3', tone: 'teal' },
            ],
          },
          {
            hint: 'Neighbours are 3 apart — except 14 → 20, a jump of 6. The hole hides there.',
            hops: [
              { from: 3, to: 4, tone: 'blue', label: '+3' },
              { from: 4, to: 5, tone: 'red', label: '+6' },
              { from: 5, to: 6, tone: 'blue', label: '+3' },
            ],
            board: [{ label: 'diff', value: '3', tone: 'teal' }],
            say: { text: 'but we will find it without checking every gap', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'on-time',
      label: 'On time or late?',
      title: 'Before the hole on time, after it late',
      tone: 'orange',
      body: [
        'Stop number i **should** come at 2 + 3 × i. Before the hole, every logged time matches that. After the hole, every logged time is one gap late.',
        'So the log splits into a [[green|matching]] left part and a [[red|late]] right part. We only need to find where red begins — a perfect job for binary search.',
      ],
      scene: {
        kind: 'array',
        headline: 'Log vs. timetable: green, then red',
        rows: [
          { label: 'log', values: log },
          { label: 'expected', values: [2, 5, 8, 11, 14, 17, 20, 23] },
        ],
        frames: [
          {
            hint: 'Up to index 4, log = expected (green). From index 5 on, the log is 3 late (red).',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 0, from: 5, to: 7, tone: 'red', style: 'fill' },
            ],
            links: [{ from: [1, 5], to: [0, 5], tone: 'red', label: 'late +3' }],
            board: [
              { label: 'expected', value: '2 + 3 × index', tone: 'purple' },
              { label: 'first late', value: 'index 5', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Halve the log',
      title: 'Ask the middle stop, again and again',
      tone: 'green',
      body: [
        'Look at the middle stop. If it is [[green|on time]], the hole is to its right: low = mid + 1. If it is [[red|late]], the hole is at mid or to its left: high = mid − 1.',
        'When low passes high, low sits on the first late stop — the spot where the missing time belongs.',
      ],
      note: 'Grey boxes are ruled out. The bracket is what is still in play.',
      scene: {
        kind: 'array',
        headline: 'Where does the log start running late?',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'Start: low = 0, high = 7. The first late stop is somewhere in here.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 7, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 7, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'low', value: '0', tone: 'blue' },
              { label: 'high', value: '7', tone: 'purple' },
              { label: 'diff', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'mid = 3: expected 2 + 3 × 3 = 11, log says 11. On time → hole is right: low = 4.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 7, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 7, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '3', tone: 'orange' },
              { label: 'expected', value: '11', tone: 'purple' },
              { label: 'a[mid]', value: '11', tone: 'green' },
              { label: 'move', value: 'low = 4', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 5: expected 2 + 3 × 5 = 17, log says 20. Late → hole is here or left: high = 4.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 7, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 4, to: 7, tone: 'blue', style: 'bracket' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '5', tone: 'orange' },
              { label: 'expected', value: '17', tone: 'purple' },
              { label: 'a[mid]', value: '20', tone: 'red' },
              { label: 'move', value: 'high = 4', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 4: expected 2 + 3 × 4 = 14, log says 14. On time → low = 5.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 4, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'fill' },
              { from: 5, to: 7, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: '4', tone: 'orange' },
              { label: 'expected', value: '14', tone: 'purple' },
              { label: 'a[mid]', value: '14', tone: 'green' },
              { label: 'move', value: 'low = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'low = 5 has passed high = 4, so the loop stops. low is on the first late stop.',
            pointers: [
              { at: 4, label: 'high', tone: 'purple' },
              { at: 5, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, to: 7, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'low', value: '5', tone: 'blue' },
              { label: 'high', value: '4', tone: 'purple' },
            ],
            say: { text: 'on time up to 4, late from 5 on', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the missing time',
      tone: 'pink',
      body: [
        'low = 5 is where the missing stop belongs: it should have been stop number 5. Its time is the first time plus 5 gaps: 2 + 5 × 3 = [[pink|17]].',
        'Check: 14 → 17 → 20 fills the 6-minute hole with two 3-minute gaps.',
      ],
      note: 'Answer: 17. Three looks found it, out of 8 times.',
      scene: {
        kind: 'array',
        headline: 'The bus at minute 17 was never logged',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'The hole sits just before index 5. Missing time = a[0] + low × diff = 2 + 5 × 3.',
            pointers: [{ at: 5, label: 'low', tone: 'blue' }],
            marks: [{ from: 5, tone: 'pink', style: 'ring' }],
            hops: [{ from: 4, to: 5, tone: 'pink', label: '17 goes here' }],
            board: [
              { label: 'missing', value: '2 + 5 × 3 = 17', tone: 'pink' },
              { label: 'looks', value: '3', tone: 'green' },
            ],
            say: { text: '14 → 17 → 20: every gap is 3 again ✓', tone: 'green' },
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
        'diff is the one-gap size. expected is where stop mid should be. low and high close in on the first late stop, and the answer is built from low.',
      ],
      note: 'Go’s integer division also works for a falling AP (a negative diff): every step uses the same diff.',
      scene: {
        kind: 'code',
        code: 'func findMissingInAp(a []int) int {\n\tn := len(a)\n\tlow, high := 0, n-1\n\tdiff := (a[high] - a[low]) / n\n\tfor low <= high {\n\t\tmid := low + (high-low)/2\n\t\texpected := a[0] + mid*diff\n\t\tif a[mid] == expected {\n\t\t\tlow = mid + 1\n\t\t} else {\n\t\t\thigh = mid - 1\n\t\t}\n\t}\n\treturn a[0] + low*diff\n}\n',
        notes: [
          {
            match: 'n := len(a)',
            note: '8 logged times = 8 gaps',
            tone: 'teal',
            role: 'setup',
            why: 'With one stop missing, the log has as many numbers as the timetable has gaps.',
          },
          {
            match: 'low, high := 0, n-1',
            note: 'fingers at both ends of the log',
            tone: 'blue',
            role: 'setup',
            why: 'The missing spot could be anywhere in the middle.',
          },
          {
            match: 'diff := (a[high] - a[low]) / n',
            note: 'one gap: (26 − 2) / 8 = 3',
            tone: 'teal',
            role: 'setup',
            why: 'First and last stops are never missing, so they pin down the beat.',
          },
          {
            match: 'for low <= high',
            note: 'search until low passes high',
            tone: 'purple',
            role: 'loop',
            why: 'The log splits into on-time stops, then late ones; we hunt the border.',
          },
          {
            match: 'mid := low + (high-low)/2',
            note: 'look at the middle stop',
            tone: 'orange',
            role: 'setup',
            why: 'Stops 3, 5, then 4.',
          },
          {
            match: 'expected := a[0] + mid*diff',
            note: 'where stop mid should be',
            tone: 'purple',
            role: 'setup',
            why: 'Stop i should come at 2 + 3 × i.',
          },
          {
            match: 'if a[mid] == expected',
            note: 'is this stop on time?',
            tone: 'green',
            role: 'compare',
            why: 'Stop 3 at 11 is on time; stop 5 at 20 is late (should be 17).',
          },
          {
            match: 'low = mid + 1',
            note: 'on time: the hole is to the right',
            tone: 'green',
            role: 'move',
            why: 'Everything up to an on-time stop is on time too.',
          },
          {
            match: 'high = mid - 1',
            note: 'late: the hole is here or left',
            tone: 'red',
            role: 'move',
            why: 'Everything after a late stop is late too.',
          },
          {
            match: 'return a[0] + low*diff',
            note: '2 + 5 × 3 = 17',
            tone: 'pink',
            role: 'result',
            why: 'low ends on the first late stop — the spot where the missing time belongs.',
          },
        ],
        cost: {
          time: 'half the log is ruled out per look → O(log n)',
          space: 'a few numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
