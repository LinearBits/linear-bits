import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: timePoints = ["01:10", "23:50", "12:00", "00:20"] → 30 (the reference example).
 * Trace of the minute-occupancy variant (instrumented Go):
 *   peg 01:10 → 70, 23:50 → 1430, 12:00 → 720, 00:20 → 20 (no hole pegged twice)
 *   sweep 0..1439: 20 first; 70 gap 50 → best 50; 720 gap 650; 1430 gap 710
 *   wrap = 20 + 1440 − 1430 = 30 < 50 → best 30 → return 30.
 * What-if ["01:10", "23:50", "01:10"]: the third alarm finds hole 70 pegged → return 0.
 */

const holes = [0, '…', 20, '…', 70, '…', 720, '…', 1430, '…', 1439];
const empty = ['', '', '', '', '', '', '', '', '', '', ''];
const pegged = ['', '', '✓', '', '✓', '', '✓', '', '✓', '', ''];
const times = { '20': '00:20', '70': '01:10', '720': '12:00', '1430': '23:50' };

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-time-difference',
  solution: {
    approachId: 'minute-occupancy',
    label: 'Minute occupancy scan',
    file: 'variants/minute-occupancy.go',
  },
  title: 'Time Difference on a minute board',
  kicker: 'Four alarms, a board with 1440 peg holes, and one sweep from midnight',
  steps: [
    {
      id: 'story',
      label: 'The alarm clocks',
      title: 'Which two alarms ring closest?',
      tone: 'teal',
      body: [
        'Four alarms are set for **01:10**, **23:50**, **12:00** and **00:20**.',
        'Which two ring [[pink|closest together]], and how many minutes apart? Count the short way round the clock: 23:59 and 00:00 are just 1 minute apart.',
      ],
      note: 'Times are on a 24-hour clock. A day has 24 × 60 = 1440 minutes.',
      scene: {
        kind: 'story',
        headline: 'Fewest minutes between two alarms?',
        props: [
          { icon: 'clock', label: '01:10', sub: 'alarm 1', tone: 'blue' },
          { icon: 'clock', label: '23:50', sub: 'alarm 2', tone: 'orange' },
          { icon: 'clock', label: '12:00', sub: 'alarm 3', tone: 'green' },
          { icon: 'clock', label: '00:20', sub: 'alarm 4', tone: 'purple' },
        ],
        footer: 'This time: a board with a peg hole for every minute.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort the alarms, or peg a board?',
      tone: 'pink',
      body: [
        'The main way turns the alarms into minutes, **sorts** them, and checks next-door neighbours plus the midnight pair.',
        'This way never sorts. A day has only [[orange|1440 minutes]], so take a board with one hole per minute, put a peg in each alarm’s hole, and [[green|sweep the board]] from 00:00 to 23:59. The pegs come out already in order.',
      ],
      note: 'The sweep always walks all 1440 holes, even for just two alarms. That is the price of never sorting.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to put the alarms in order',
        cards: [
          {
            title: 'Sort first',
            lines: ['alarms → minutes', 'sort, check neighbours', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Minute board',
            lines: ['peg each alarm’s minute', 'sweep 00:00 → 23:59', 'always 1440 holes'],
            value: 'O(n + 1440)',
            tone: 'green',
            icon: 'calendar',
            wins: true,
          },
        ],
        footer: 'Here we follow the minute board.',
      },
    },
    {
      id: 'peg-board',
      label: 'Peg the board',
      title: 'One hole for every minute',
      tone: 'orange',
      body: [
        'Picture a long board with [[orange|1440 holes]], numbered 0 to 1439: one for each minute after midnight. 01:10 is minute 1 × 60 + 10 = 70.',
        'Each alarm puts a **peg** in its hole. Before pegging, it checks the hole: a peg already there means two alarms ring at the same minute.',
      ],
      note: 'The board is drawn squashed: each … stands for a long run of empty holes.',
      scene: {
        kind: 'array',
        headline: 'The minute board (squashed)',
        showIndex: false,
        rows: [
          { label: 'hole', values: holes },
          { label: 'peg', values: empty },
        ],
        frames: [
          {
            hint: '1440 empty holes. Only the holes that matter are drawn.',
            board: [{ label: 'a day', value: '1440 minutes' }],
          },
          {
            hint: '01:10 → 1 × 60 + 10 = 70. Hole 70 is empty: peg it.',
            values: [holes, ['', '', '', '', '✓', '', '', '', '', '', '']],
            marks: [{ row: 1, from: 4, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'alarm', value: '01:10' },
              { label: 'hole', value: '70', tone: 'orange' },
            ],
          },
          {
            hint: '23:50 → 23 × 60 + 50 = 1430. Hole 1430 is empty: peg it.',
            values: [holes, ['', '', '', '', '✓', '', '', '', '✓', '', '']],
            marks: [{ row: 1, from: 8, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'alarm', value: '23:50' },
              { label: 'hole', value: '1430', tone: 'orange' },
            ],
          },
          {
            hint: '12:00 → 12 × 60 = 720. Hole 720 is empty: peg it.',
            values: [holes, ['', '', '', '', '✓', '', '✓', '', '✓', '', '']],
            marks: [{ row: 1, from: 6, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'alarm', value: '12:00' },
              { label: 'hole', value: '720', tone: 'orange' },
            ],
          },
          {
            hint: '00:20 → 20. Hole 20 is empty: peg it. Four pegs, each in its own hole.',
            values: [holes, pegged],
            marks: [
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'done' },
              { row: 1, from: 6, tone: 'green', style: 'done' },
              { row: 1, from: 8, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'alarm', value: '00:20' },
              { label: 'hole', value: '20', tone: 'orange' },
            ],
            say: { text: 'no hole was pegged twice', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'same-minute',
      label: 'Same minute?',
      title: 'Two alarms in one hole',
      tone: 'red',
      body: [
        'What if the list were **01:10, 23:50, 01:10**? The third alarm finds hole 70 [[red|already pegged]].',
        'Two alarms at the same minute are 0 minutes apart, and nothing beats 0. The code returns [[red|0]] at once and never sweeps.',
      ],
      note: 'This check happens while pegging, before the sweep even starts.',
      scene: {
        kind: 'array',
        headline: 'What if: 01:10, 23:50, 01:10',
        showIndex: false,
        rows: [
          { label: 'hole', values: [0, '…', 70, '…', 1430, '…', 1439] },
          { label: 'peg', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'A fresh, empty board. Three alarms this time.',
          },
          {
            hint: '01:10 → hole 70: empty, peg it.',
            values: [
              [0, '…', 70, '…', 1430, '…', 1439],
              ['', '', '✓', '', '', '', ''],
            ],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
          },
          {
            hint: '23:50 → hole 1430: empty, peg it.',
            values: [
              [0, '…', 70, '…', 1430, '…', 1439],
              ['', '', '✓', '', '✓', '', ''],
            ],
            marks: [{ row: 1, from: 4, tone: 'orange', style: 'fill' }],
          },
          {
            hint: '01:10 again → hole 70 already has a peg! Return 0 right away.',
            marks: [
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'alarm', value: '01:10' },
              { label: 'return', value: '0', tone: 'red' },
            ],
            say: { text: 'same minute → 0 minutes apart', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Sweep the board',
      title: 'Sweep the holes from 0 to 1439',
      tone: 'blue',
      body: [
        'Back to our four alarms. Sweep the holes in order. The first peg found is remembered as [[blue|first]]; after that, each peg is compared with the [[purple|previous]] peg, and the gap between them is a neighbour gap.',
        '**best** starts at 1440, bigger than any real gap, and only ever shrinks.',
      ],
      note: 'Empty holes are skipped: that is most of the 1440.',
      scene: {
        kind: 'array',
        headline: 'Sweeping the minute board',
        showIndex: false,
        rows: [
          { label: 'hole', values: holes },
          { label: 'peg', values: pegged },
        ],
        frames: [
          {
            hint: 'Start at hole 0. No peg seen yet: first = −1, previous = −1, best = 1440.',
            pointers: [{ at: 0, label: 'sweep', tone: 'blue' }],
            board: [
              { label: 'first', value: '−1' },
              { label: 'previous', value: '−1' },
              { label: 'best', value: '1440', tone: 'pink' },
            ],
          },
          {
            hint: 'Hole 20 has the first peg: first = 20, previous = 20.',
            pointers: [{ at: 2, label: 'sweep', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'first', value: '20', tone: 'blue' },
              { label: 'previous', value: '20', tone: 'purple' },
              { label: 'best', value: '1440', tone: 'pink' },
            ],
          },
          {
            hint: 'Hole 70: gap 70 − 20 = 50, smaller than 1440. best = 50, previous = 70.',
            pointers: [{ at: 4, label: 'sweep', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            hops: [{ row: 1, from: 2, to: 4, tone: 'green', label: '50' }],
            board: [
              { label: 'gap', value: '50', tone: 'green' },
              { label: 'previous', value: '70', tone: 'purple' },
              { label: 'best', value: '50', tone: 'pink' },
            ],
          },
          {
            hint: 'Hole 720: gap 720 − 70 = 650. Not smaller than 50. previous = 720.',
            pointers: [{ at: 6, label: 'sweep', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            hops: [{ row: 1, from: 4, to: 6, tone: 'green', label: '650' }],
            board: [
              { label: 'gap', value: '650', tone: 'green' },
              { label: 'previous', value: '720', tone: 'purple' },
              { label: 'best', value: '50', tone: 'pink' },
            ],
          },
          {
            hint: 'Hole 1430: gap 1430 − 720 = 710. Not smaller. previous = 1430.',
            pointers: [{ at: 8, label: 'sweep', tone: 'blue' }],
            marks: [{ row: 1, from: 2, tone: 'blue', style: 'ring' }],
            hops: [{ row: 1, from: 6, to: 8, tone: 'green', label: '710' }],
            board: [
              { label: 'gap', value: '710', tone: 'green' },
              { label: 'previous', value: '1430', tone: 'purple' },
              { label: 'best', value: '50', tone: 'pink' },
            ],
          },
          {
            hint: 'The sweep reaches hole 1439 and stops. first = 20, previous = 1430, best = 50.',
            pointers: [{ at: 10, label: 'sweep', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 8, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'first', value: '20', tone: 'blue' },
              { label: 'previous', value: '1430', tone: 'purple' },
              { label: 'best', value: '50', tone: 'pink' },
            ],
            say: { text: 'one gap is still unchecked…', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'midnight',
      label: 'Past midnight',
      title: 'The last peg meets the first',
      tone: 'teal',
      body: [
        'The board is really a [[teal|circle]]: after hole 1439 comes hole 0 again. So the last peg and the first peg are neighbours too.',
        'Their gap is first + 1440 − previous = 20 + 1440 − 1430 = [[teal|30]]. That beats 50, so best becomes 30.',
      ],
      note: 'The main way starts with the midnight gap; this way checks it last. Same gap either way.',
      scene: {
        kind: 'graph',
        headline: 'The four pegs around the clock face',
        nodes: [
          { id: '1430', x: 34, y: 12 },
          { id: '20', x: 66, y: 12 },
          { id: '70', x: 86, y: 40 },
          { id: '720', x: 50, y: 90 },
        ],
        edges: [
          { from: '20', to: '70', weight: 50 },
          { from: '70', to: '720', weight: 650 },
          { from: '720', to: '1430', weight: 710 },
          { from: '1430', to: '20', weight: 30 },
        ],
        frames: [
          {
            hint: 'The sweep checked the three gaps along the board: 50, 650 and 710. Best so far: 50.',
            tags: times,
            edges: [
              { from: '20', to: '70', tone: 'green', style: 'bold' },
              { from: '70', to: '720', tone: 'green' },
              { from: '720', to: '1430', tone: 'green' },
            ],
            board: [{ label: 'best', value: '50', tone: 'pink' }],
          },
          {
            hint: 'Last peg → first peg, round past midnight: 20 + 1440 − 1430 = 30. Smaller than 50!',
            tags: times,
            nodes: { '1430': 'current', '20': 'current' },
            edges: [{ from: '1430', to: '20', tone: 'teal', style: 'bold' }],
            board: [
              { label: 'wrap', value: '30', tone: 'teal' },
              { label: 'best', value: '30', tone: 'pink' },
            ],
            say: { text: 'the midnight pair wins', tone: 'teal' },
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
        'The sweep met the pegs in order, 20, 70, 720, 1430, without any sorting. The midnight gap [[pink|30]] beat every neighbour gap.',
        'The closest alarms are **23:50 and 00:20**, 30 minutes apart.',
      ],
      note: 'Answer: 30.',
      scene: {
        kind: 'array',
        headline: 'The four gaps, in sweep order',
        showIndex: false,
        rows: [
          { label: 'from', values: [20, 70, 720, 1430] },
          { label: 'to', values: [70, 720, 1430, 20] },
          { label: 'gap', values: [50, 650, 710, 30] },
        ],
        frames: [
          {
            hint: '1430 → 20 means 23:50 → 00:20 the next day. Its gap, 30, is the smallest.',
            marks: [
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'ring' },
              { row: 2, from: 0, to: 2, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '30 minutes', tone: 'pink' }],
            say: { text: '23:50 → 00:20 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How much work',
      title: 'A fixed sweep, whatever the list',
      tone: 'purple',
      body: [
        'Pegging costs one step per alarm. The sweep always costs **1440** steps, however few alarms there are.',
        'So for 4 alarms the board does more work than sorting 4 numbers. For thousands of alarms it never sorts at all, and its work stays [[purple|n + 1440]].',
      ],
      note: 'With 1441 alarms or more, two must share a minute, so pegging stops early with 0.',
      scene: {
        kind: 'growth',
        headline: 'Steps for the minute board',
        rows: [
          { left: '4 alarms', right: '4 pegs + 1,440 holes' },
          { left: '1,000 alarms', right: '1,000 + 1,440 steps' },
          { left: '1,441 alarms', right: 'a repeat → 0' },
        ],
        mood: 'happy',
        footer: 'Few alarms: sorting is less work. Many: the board wins.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'occupied is the board. The first loop pegs each alarm and stops at a repeat. The second loop is the sweep, and the line after it checks the midnight gap.',
      ],
      note: 'timePoint[2] is the colon, so the code skips it and reads digits 0, 1, 3 and 4.',
      scene: {
        kind: 'code',
        code: "func findMinDifference(timePoints []string) int {\n\toccupied := [1440]bool{}\n\tfor _, timePoint := range timePoints {\n\t\tminute := int(timePoint[0]-'0')*600 + int(timePoint[1]-'0')*60 + int(timePoint[3]-'0')*10 + int(timePoint[4]-'0')\n\t\tif occupied[minute] {\n\t\t\treturn 0\n\t\t}\n\t\toccupied[minute] = true\n\t}\n\tfirst, previous, best := -1, -1, 1440\n\tfor minute, present := range occupied {\n\t\tif !present {\n\t\t\tcontinue\n\t\t}\n\t\tif first == -1 {\n\t\t\tfirst = minute\n\t\t} else if minute-previous < best {\n\t\t\tbest = minute - previous\n\t\t}\n\t\tprevious = minute\n\t}\n\tif first == -1 {\n\t\treturn 0\n\t}\n\tif wrap := first + 1440 - previous; wrap < best {\n\t\tbest = wrap\n\t}\n\treturn best\n}\n",
        notes: [
          {
            match: 'occupied := [1440]bool{}',
            note: 'the board: one hole per minute',
            tone: 'orange',
            role: 'setup',
            why: 'A day has only 1440 minutes, so a fixed board replaces sorting: times come out in order for free.',
          },
          {
            match: 'for _, timePoint := range timePoints',
            note: 'peg each alarm',
            tone: 'orange',
            role: 'loop',
            why: 'One pass turns every alarm into a peg on the board.',
          },
          {
            match: "minute := int(timePoint[0]-'0')*600",
            note: 'HH:MM → minutes after midnight',
            tone: 'orange',
            role: 'setup',
            why: 'Reading the four digits directly: 23:50 → 1430, with no string splitting.',
          },
          {
            match: 'if occupied[minute]',
            note: 'hole already pegged?',
            tone: 'red',
            role: 'lookup',
            why: 'Two alarms at the same minute are 0 apart, and nothing can beat that.',
          },
          {
            match: 'return 0',
            note: 'two alarms, same minute',
            tone: 'red',
            role: 'result',
            why: 'Stop at once: ["01:10", "23:50", "01:10"] returns 0 at the third alarm.',
          },
          {
            match: 'occupied[minute] = true',
            note: 'put the peg in',
            tone: 'orange',
            role: 'store',
            why: 'Pegs at 20, 70, 720 and 1430.',
          },
          {
            match: 'first, previous, best := -1, -1, 1440',
            note: 'no peg seen yet; best starts huge',
            tone: 'pink',
            role: 'setup',
            why: 'No two times are ever 1440 apart, so any real gap beats it. -1 means “no peg yet”.',
          },
          {
            match: 'for minute, present := range occupied',
            note: 'sweep holes 0 to 1439 in order',
            tone: 'blue',
            role: 'loop',
            why: 'Always 1440 steps, even for 2 alarms: the fixed cost of skipping the sort.',
          },
          {
            match: 'if !present',
            note: 'no peg here?',
            tone: 'blue',
            role: 'branch',
            why: 'Most holes are empty and say nothing about gaps.',
          },
          {
            match: 'continue',
            note: 'empty hole: skip it',
            tone: 'blue',
            role: 'guard',
            why: 'Move straight to the next minute.',
          },
          {
            match: 'if first == -1',
            note: 'the very first peg?',
            tone: 'blue',
            role: 'branch',
            why: 'The first peg has no left neighbour, but it is kept for the midnight gap.',
          },
          {
            match: 'first = minute',
            note: 'the first peg found',
            tone: 'blue',
            role: 'store',
            why: 'Minute 20, the earliest alarm.',
          },
          {
            match: '} else if minute-previous < best',
            note: 'gap to the last peg smaller?',
            tone: 'green',
            role: 'compare',
            why: 'In sorted order, the closest pair is always two neighbours: 50, 650, 710.',
          },
          {
            match: 'best = minute - previous',
            note: 'smaller neighbour gap: keep it',
            tone: 'green',
            role: 'update',
            why: 'best becomes 50 at minute 70.',
          },
          {
            match: 'previous = minute',
            note: 'remember this peg',
            tone: 'purple',
            role: 'update',
            why: 'The next peg measures its gap from here; at the end it is the last alarm, 1430.',
          },
          {
            match: 'if first == -1',
            note: 'no pegs at all?',
            tone: 'purple',
            role: 'guard',
            why: 'With an empty list there is no gap to measure.',
          },
          {
            match: 'return 0',
            note: 'nothing to compare',
            tone: 'purple',
            role: 'result',
            why: 'An empty list answers 0.',
          },
          {
            match: 'if wrap := first + 1440 - previous; wrap < best',
            note: 'the midnight gap: last → first',
            tone: 'teal',
            role: 'compare',
            why: 'The clock is a circle: 23:50 to 00:20 is 20 + 1440 − 1430 = 30.',
          },
          {
            match: 'best = wrap',
            note: 'midnight wins',
            tone: 'teal',
            role: 'update',
            why: '30 < 50, so the answer crosses midnight.',
          },
          {
            match: 'return best',
            note: 'the closest pair’s gap',
            tone: 'pink',
            role: 'result',
            why: '30 minutes.',
          },
        ],
        cost: {
          time: 'peg each alarm, then sweep 1440 holes → O(n + 1440)',
          space: 'the 1440-hole board → O(1440)',
        },
      },
    },
  ],
};

export default spec;
