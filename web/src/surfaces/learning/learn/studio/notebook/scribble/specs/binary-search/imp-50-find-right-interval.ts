import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: intervals = [[3,5], [1,2], [6,8], [4,6]] → [2, 0, -1, 2].
 * Trace from the catalog solution (instrumented; starts are distinct, so Go's
 * sort.Slice gives the same order as Python's sorted):
 *   order = [1, 0, 3, 2], starts = [1, 3, 4, 6].
 *   #0 end 5: mid 1 (3 < 5) below 1 → low 2; mid 2 (4 < 5) below 2 → low 3;
 *             mid 3 (6 < 5? no) → high 2. slot 3 → order[3] = 2.
 *   #1 end 2: mid 1 (3 < 2? no) → high 0; mid 0 (1 < 2) below 0 → low 1. slot 1 → order[1] = 0.
 *   #2 end 8: mid 1, 2, 3 (3, 4, 6 all < 8) → below 3. slot 4 = n → −1.
 *   #3 end 6: mid 1 (3 < 6) → low 2; mid 2 (4 < 6) → low 3; mid 3 (6 < 6? no) → high 2.
 *             below 2, slot 3 → order[3] = 2.
 */

const starts = [1, 3, 4, 6];
const order = [1, 0, 3, 2];

const lowHigh = (low: number, high: number, mid?: number): NonNullable<ArrayFrame['pointers']> => [
  { at: low, label: 'low', tone: 'blue' },
  { at: high, label: 'high', tone: 'purple' },
  ...(mid === undefined ? [] : [{ at: mid, label: 'mid', tone: 'orange' as const }]),
];

const spec: ScribbleSpec = {
  itemId: 'imp-50-find-right-interval',
  title: 'How Find Right Interval works',
  kicker: 'Four shows on one stage, and the soonest show you can still catch after each',
  steps: [
    {
      id: 'story',
      label: 'Four shows',
      title: 'What can you catch after each show?',
      tone: 'teal',
      body: [
        'Four shows play today. Show **#0** runs 3 to 5, **#1** runs 1 to 2, **#2** runs 6 to 8, **#3** runs 4 to 6. No two start at the same time.',
        'When a show ends, which show starts [[pink|soonest]] at or after that moment? Write its number, or **−1** if nothing starts late enough.',
      ],
      note: 'Starting exactly when the other ends is fine: you walk straight in.',
      scene: {
        kind: 'story',
        headline: 'For each show: the next one you can catch',
        props: [
          { icon: 'ticket', label: 'Four shows', sub: '#0 to #3', tone: 'orange', badge: '4' },
          { icon: 'clock', label: 'It ends at', sub: 'say 5 o’clock', tone: 'blue' },
          { icon: 'flag', label: 'Soonest start', sub: 'at 5 or later', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'start ≥ end', tone: 'faint', dashed: true },
        ],
        footer: 'Shows: #0 3–5, #1 1–2, #2 6–8, #3 4–6.',
      },
    },
    {
      id: 'two-ways',
      label: 'Check every pair?',
      title: 'Check every show, or sort the starts?',
      tone: 'pink',
      body: [
        'The plain way: for each show, look at **all** four starts and keep the smallest one that is late enough. Four shows × four starts = 16 checks.',
        'With 10,000 shows that is 100 million checks. Instead, sort the starts once. Then each show can [[green|halve]] its way to the answer.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer every show',
        cards: [
          {
            title: 'Check all pairs',
            lines: ['each show looks at', 'every start'],
            value: '16 checks',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Sort + halve',
            lines: ['sort starts once', 'halve per show'],
            value: 'log n each',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Sorting loses the show numbers, so we keep a note of them.',
      },
    },
    {
      id: 'sort',
      label: 'Sort the starts',
      title: 'Line the starts up, but remember who',
      tone: 'blue',
      body: [
        'Sort the start times: **1, 3, 4, 6**. Under each one, write which show it came from. That second row is called **order**.',
        'The answer must be a show number, so whenever we land on a slot, we read the show from the [[orange|order]] row.',
      ],
      scene: {
        kind: 'array',
        headline: 'Start times and their shows',
        rows: [
          { label: 'start', values: [3, 1, 6, 4] },
          { label: 'show #', values: [0, 1, 2, 3] },
        ],
        frames: [
          {
            hint: 'As given: show #0 starts at 3, #1 at 1, #2 at 6, #3 at 4.',
          },
          {
            hint: 'Sorted by start: 1, 3, 4, 6. The shows under them: #1, #0, #3, #2.',
            values: [starts, order],
            fresh: true,
            marks: [{ row: 1, from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'order', value: '1, 0, 3, 2', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Too early, then ok',
      title: 'Find the last start that is too early',
      tone: 'purple',
      body: [
        'Take show #0, which ends at 5. Starts 1, 3, 4 are [[red|too early]] (before 5). Start 6 is fine. In the sorted row, all the too-early ones come first.',
        'The search finds the **last too-early** slot, called **below**. The answer is the very next slot, below + 1.',
      ],
      note: 'If nothing is too early, below stays −1 and the next slot is slot 0.',
      scene: {
        kind: 'array',
        headline: 'Show #0 ends at 5',
        rows: [
          { label: 'start', values: starts },
          { label: 'show #', values: order },
        ],
        frames: [
          {
            hint: '1, 3, 4 start before 5: too early. 6 is at or after 5.',
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Last too-early slot: 2. The next slot, 3, holds show #2.',
            pointers: [
              { at: 2, label: 'below', tone: 'red' },
              { at: 3, label: '+1', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'green' }],
            say: { text: 'after show #0 you can catch show #2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-zero',
      label: 'Show #0 (ends 5)',
      title: 'Halve the starts for show #0',
      tone: 'green',
      body: [
        'Peek at [[orange|mid]]. Start before the end? It is too early: write it in **below** and look right. Otherwise look left.',
      ],
      note: 'below only ever moves right, so it ends on the last too-early slot.',
      scene: {
        kind: 'array',
        headline: 'Show #0 ends at 5',
        rows: [
          { label: 'start', values: starts },
          { label: 'show #', values: order },
        ],
        frames: [
          {
            hint: 'low = 0, high = 3, below = −1.',
            pointers: lowHigh(0, 3),
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'below', value: '−1' },
            ],
          },
          {
            hint: 'mid = 1: start 3 < 5, too early. below = 1, look right: low = 2.',
            pointers: lowHigh(2, 3, 1),
            marks: [
              { from: 0, to: 1, tone: 'red', style: 'fill' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'below', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'mid = 2: start 4 < 5, too early. below = 2, low = 3.',
            pointers: lowHigh(3, 3, 2),
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'below', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'mid = 3: start 6 < 5? No, late enough. Look left: high = 2.',
            pointers: [
              { at: 2, label: 'high', tone: 'purple' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'end', value: '5', tone: 'pink' },
              { label: 'below', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'low passed high, stop. Slot below + 1 = 3 holds show #2.',
            pointers: [
              { at: 2, label: 'below', tone: 'red' },
              { at: 3, label: '+1', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'green' }],
            board: [{ label: 'show #0 →', value: '#2', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk-one',
      label: 'Show #1 (ends 2)',
      title: 'Show #1 ends early',
      tone: 'orange',
      body: [
        'Show #1 ends at **2**. Only start 1 is too early, so the answer is right near the front.',
      ],
      scene: {
        kind: 'array',
        headline: 'Show #1 ends at 2',
        rows: [
          { label: 'start', values: starts },
          { label: 'show #', values: order },
        ],
        frames: [
          {
            hint: 'low = 0, high = 3, below = −1.',
            pointers: lowHigh(0, 3),
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'below', value: '−1' },
            ],
          },
          {
            hint: 'mid = 1: start 3 < 2? No, late enough. Look left: high = 0.',
            pointers: lowHigh(0, 0, 1),
            marks: [
              { from: 1, tone: 'green', style: 'ring' },
              { from: 0, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'below', value: '−1' },
            ],
          },
          {
            hint: 'mid = 0: start 1 < 2, too early. below = 0, low = 1. low passed high, stop.',
            pointers: [
              { at: 0, label: 'mid', tone: 'orange' },
              { at: 0, label: 'high', tone: 'purple' },
              { at: 1, label: 'low', tone: 'blue' },
            ],
            marks: [{ from: 0, tone: 'red', style: 'fill' }],
            board: [
              { label: 'end', value: '2', tone: 'pink' },
              { label: 'below', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Slot below + 1 = 1 holds show #0. Show #0 starts at 3, after 2.',
            pointers: [
              { at: 0, label: 'below', tone: 'red' },
              { at: 1, label: '+1', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'fill' },
              { from: 1, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'green' }],
            board: [{ label: 'show #1 →', value: '#0', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk-rest',
      label: 'Shows #2 and #3',
      title: 'Off the end, and a perfect fit',
      tone: 'red',
      body: [
        'Show #2 ends at **8**. Every start is too early, so below lands on the last slot and the next slot is [[red|off the end]]: −1.',
        'Show #3 ends at **6**, and show #2 starts at exactly 6. Since 6 < 6 is false, that start is not too early. It is the answer.',
      ],
      scene: {
        kind: 'array',
        headline: 'Shows #2 (ends 8) and #3 (ends 6)',
        rows: [
          { label: 'start', values: starts },
          { label: 'show #', values: order },
        ],
        frames: [
          {
            hint: 'Show #2, end 8: mid 1, 2, 3 see starts 3, 4, 6. All < 8, so below = 3.',
            pointers: [{ at: 3, label: 'below', tone: 'red' }],
            marks: [{ from: 0, to: 3, tone: 'red', style: 'fill' }],
            board: [
              { label: 'end', value: '8', tone: 'pink' },
              { label: 'below', value: '3', tone: 'red' },
            ],
          },
          {
            hint: 'Slot below + 1 = 4 is off the end. Nothing starts at 8 or later: −1.',
            pointers: [
              { at: 3, label: 'below', tone: 'red' },
              { at: 4, label: '+1', tone: 'red' },
            ],
            marks: [{ from: 0, to: 3, tone: 'red', style: 'fill' }],
            board: [{ label: 'show #2 →', value: '−1', tone: 'red' }],
          },
          {
            hint: 'Show #3, end 6: mid 1 and mid 2 see starts 3, 4. Both < 6, so below = 2, low = 3.',
            pointers: lowHigh(3, 3),
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'end', value: '6', tone: 'pink' },
              { label: 'below', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'mid = 3: start 6 < 6? No! Starting right at the end is fine. high = 2.',
            pointers: [
              { at: 2, label: 'high', tone: 'purple' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'end', value: '6', tone: 'pink' },
              { label: '6 < 6?', value: 'no', tone: 'green' },
            ],
          },
          {
            hint: 'Stop. Slot below + 1 = 3 holds show #2, which starts right at 6.',
            pointers: [
              { at: 2, label: 'below', tone: 'red' },
              { at: 3, label: '+1', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'fill' },
              { from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'green' }],
            board: [{ label: 'show #3 →', value: '#2', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The answer: 2, 0, −1, 2',
      tone: 'pink',
      body: [
        'After #0 catch #2. After #1 catch #0. After #2 nothing is left: −1. After #3 catch #2, which starts the very moment #3 ends.',
        'Answer: [[green|2, 0, −1, 2]], written in the shows’ own order.',
      ],
      scene: {
        kind: 'array',
        headline: 'The next show for each show',
        rows: [
          { label: 'show #', values: [0, 1, 2, 3] },
          { label: 'ends at', values: [5, 2, 8, 6] },
          { label: 'catch #', values: [2, 0, -1, 2] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Each answer is the soonest show starting at or after that show ends.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'red', style: 'fill' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'answer', value: '[2, 0, −1, 2]', tone: 'green' },
              { label: 'peeks', value: '11 in all, not 16' },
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
        'order and starts are the two sorted rows. For each show, the inner loop is the halving that moves below. The answer is read from order at slot below + 1.',
      ],
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findRightInterval(intervals [][]int) []int {\n\tn := len(intervals)\n\torder := make([]int, n)\n\tfor i := range order {\n\t\torder[i] = i\n\t}\n\tsort.Slice(order, func(x, y int) bool {\n\t\treturn intervals[order[x]][0] < intervals[order[y]][0]\n\t})\n\tstarts := make([]int, n)\n\tfor slot, index := range order {\n\t\tstarts[slot] = intervals[index][0]\n\t}\n\tres := make([]int, n)\n\tfor i, interval := range intervals {\n\t\tlow, high := 0, n-1\n\t\tbelow := -1\n\t\tfor low <= high {\n\t\t\tmid := low + (high-low)/2\n\t\t\tif starts[mid] < interval[1] {\n\t\t\t\tbelow = mid\n\t\t\t\tlow = mid + 1\n\t\t\t} else {\n\t\t\t\thigh = mid - 1\n\t\t\t}\n\t\t}\n\t\tif below+1 < n {\n\t\t\tres[i] = order[below+1]\n\t\t} else {\n\t\t\tres[i] = -1\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'n := len(intervals)',
            note: 'four shows',
            tone: 'teal',
            role: 'setup',
            why: 'Sizes every row below.',
          },
          {
            match: 'order := make([]int, n)',
            note: 'show numbers, to be sorted',
            tone: 'orange',
            role: 'setup',
            why: 'The answer must be a show number, so we sort numbers, not just times.',
          },
          {
            match: 'for i := range order',
            note: 'one slot per show',
            tone: 'orange',
            role: 'loop',
            why: 'Fill in 0, 1, 2, 3 before sorting.',
          },
          {
            match: 'order[i] = i',
            note: 'show i in slot i',
            tone: 'orange',
            role: 'store',
            why: "Starts in the shows' own order.",
          },
          {
            match: 'sort.Slice(order, func(x, y int) bool',
            note: 'sort show numbers by their start',
            tone: 'orange',
            role: 'sort',
            why: 'Sorting once lets every show halve its way to the answer: order becomes 1, 0, 3, 2.',
          },
          {
            match: 'return intervals[order[x]][0] < intervals[order[y]][0]',
            note: 'earlier start comes first',
            tone: 'orange',
            role: 'compare',
            why: 'Starts are all different, so the order is fixed.',
          },
          {
            match: 'starts := make([]int, n)',
            note: 'the sorted start times',
            tone: 'blue',
            role: 'setup',
            why: 'A plain row of times is quick to peek at during halving.',
          },
          {
            match: 'for slot, index := range order',
            note: 'walk the sorted show numbers',
            tone: 'blue',
            role: 'loop',
            why: "Copies each show's start into its sorted slot.",
          },
          {
            match: 'starts[slot] = intervals[index][0]',
            note: 'the sorted row of start times',
            tone: 'blue',
            role: 'store',
            why: 'Gives 1, 3, 4, 6.',
          },
          {
            match: 'res := make([]int, n)',
            note: 'one answer per show',
            tone: 'green',
            role: 'setup',
            why: "Written in the shows' own order, not the sorted one.",
          },
          {
            match: 'for i, interval := range intervals',
            note: 'each show in turn',
            tone: 'teal',
            role: 'loop',
            why: 'Every show gets its own halving search.',
          },
          {
            match: 'low, high := 0, n-1',
            note: 'all start slots in play',
            tone: 'blue',
            role: 'setup',
            why: 'Any start could be the first late-enough one.',
          },
          {
            match: 'below := -1',
            note: 'no too-early start found yet',
            tone: 'teal',
            role: 'setup',
            why: 'If every start is late enough, below + 1 = 0 is the first slot.',
          },
          {
            match: 'for low <= high',
            note: 'halve the starts',
            tone: 'purple',
            role: 'loop',
            why: 'Too-early starts all come first, so halving finds their last one.',
          },
          {
            match: 'mid := low + (high-low)/2',
            note: 'peek at the middle start',
            tone: 'orange',
            role: 'setup',
            why: 'For show #0: start 3, then 4, then 6.',
          },
          {
            match: 'if starts[mid] < interval[1]',
            note: 'starts before this show ends?',
            tone: 'red',
            role: 'compare',
            why: 'Strictly before: show #2 starts at exactly 6, when #3 ends, so it counts as catchable.',
          },
          {
            match: 'below = mid',
            note: 'too early: remember it, look right',
            tone: 'red',
            role: 'update',
            why: 'below ends on the last too-early slot.',
          },
          {
            match: 'low = mid + 1',
            note: 'look right for a later start',
            tone: 'red',
            role: 'move',
            why: 'Everything up to mid is too early.',
          },
          {
            match: 'high = mid - 1',
            note: 'late enough: look left',
            tone: 'purple',
            role: 'move',
            why: 'The last too-early start must be further left.',
          },
          {
            match: 'if below+1 < n',
            note: 'is there a next slot?',
            tone: 'green',
            role: 'guard',
            why: 'For show #2 (ends 8) every start is too early, so below + 1 runs off the end.',
          },
          {
            match: 'res[i] = order[below+1]',
            note: 'next slot, read the show number',
            tone: 'green',
            role: 'store',
            why: 'Show #0: slot 3 → order[3] = show 2.',
          },
          {
            match: 'res[i] = -1',
            note: 'off the end: nothing to catch',
            tone: 'red',
            role: 'store',
            why: 'Show #2 ends after every start.',
          },
          {
            match: 'return res',
            note: '2, 0, −1, 2',
            tone: 'pink',
            role: 'result',
            why: "One answer per show, in the shows' own order.",
          },
        ],
        cost: {
          time: 'sort once, then halve per show → O(n log n)',
          space: 'order, starts and res → O(n)',
        },
      },
    },
  ],
};

export default spec;
