import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [3, 1, 3, 2, 3, 1] → {1: 2, 2: 1, 3: 3} (the reference example).
 * Trace from the Go variant, instrumented:
 *   ordered = [1, 1, 2, 3, 3, 3]; a is still [3, 1, 3, 2, 3, 1]
 *   start 0: end 1 equal (1), end 2 differs (2) → counts[1] = 2 − 0 = 2
 *   start 2: end 3 differs (3)                 → counts[2] = 3 − 2 = 1
 *   start 3: end 4 equal, end 5 equal, end 6 off the end → counts[3] = 6 − 3 = 3
 * Go returns map[1:2 2:1 3:3]. Runs come out smallest number first, so the
 * drawing fills the sheet 1, 2, 3; a Go map itself keeps no order.
 */

const marbles = [3, 1, 3, 2, 3, 1];
const sorted = [1, 1, 2, 3, 3, 3];

const spec: ScribbleSpec = {
  itemId: 'frequency-counts-core',
  solution: {
    approachId: 'sorted-run-length-counts',
    label: 'Sorted run-length counts',
    file: 'variants/sorted-run-counts.go',
  },
  title: 'Frequency table by sorted runs',
  kicker: 'Line the marbles up in order, then measure each run of twins',
  steps: [
    {
      id: 'story',
      label: 'The marble bag',
      title: 'How many marbles of each number?',
      tone: 'teal',
      body: [
        'You tip out a bag of six numbered marbles: 3, 1, 3, 2, 3, 1.',
        'Make a **tally sheet**: every number that shows up, and how many marbles carry it.',
      ],
      note: 'The answer is a map: number → how many times it appears.',
      scene: {
        kind: 'story',
        headline: 'Count the marbles of each number',
        props: [
          { icon: 'box', label: 'Marble bag', sub: '3 1 3 2 3 1', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Tally sheet', sub: 'number → count', tone: 'blue' },
        ],
        arrows: [{ from: 0, to: 1, label: 'tally', tone: 'faint', dashed: true }],
        footer: 'This time: sort the marbles first, then count each run.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Tick as you go, or sort first?',
      tone: 'pink',
      body: [
        'The main way keeps a [[blue|tally sheet]] beside you and adds one tick per marble, in a single walk of the bag.',
        'This way is different: line up a [[green|sorted copy]] of the marbles first. Twins then sit side by side, so each number’s count is just the **length of its run**.',
      ],
      note: 'Sorting costs more than ticking, so this way is slower on a big bag. Same answer, a different way to look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the sheet',
        cards: [
          {
            title: 'Tally sheet',
            lines: ['one walk of the bag', 'one tick per marble', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Sort, then runs',
            lines: ['sort a copy of the bag', 'twins sit side by side', 'count = length of a run'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted runs.',
      },
    },
    {
      id: 'sort-copy',
      label: 'Sort a copy',
      title: 'Sort a copy: the twins line up',
      tone: 'purple',
      body: [
        'Copy the marbles into a new row, then **sort** the copy, smallest number first. The bag we were handed stays exactly as it was.',
        'Now each number’s marbles sit together in one [[purple|run]]: two 1s, one 2, three 3s.',
      ],
      note: 'Why a copy? Sorting the row we were given would shuffle the caller’s own marbles.',
      scene: {
        kind: 'array',
        headline: 'The bag, and a sorted copy of it',
        rows: [
          { label: 'bag', values: marbles },
          { label: 'sorted', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'The bag as given: 3, 1, 3, 2, 3, 1. The copy is still empty.',
          },
          {
            hint: 'The sorted copy: 1, 1, 2, 3, 3, 3. The bag row above has not moved.',
            fresh: true,
            values: [marbles, sorted],
            marks: [{ row: 1, from: 0, to: 5, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Equal numbers now touch: three runs, one for each number.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { row: 1, from: 2, to: 2, tone: 'orange', style: 'bracket' },
              { row: 1, from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            say: { text: 'a run = all the marbles of one number', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'runs',
      label: 'Measure the runs',
      title: 'Measure each run with two fingers',
      tone: 'blue',
      body: [
        'Finger [[blue|start]] sits on the first marble of a run. Finger [[orange|end]] walks right while it sees the same number.',
        'When end meets a different number, or falls off the row, the run holds **end − start** marbles. Write that count, then start jumps to end.',
      ],
      note: 'end always stops one box past the run, so end − start counts the run exactly.',
      scene: {
        kind: 'array',
        headline: 'Each run becomes one line on the sheet',
        rows: [
          { label: 'sorted', values: sorted },
          { label: 'number', values: ['', '', ''], showIndex: false },
          { label: 'count', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'start = 0, and end = start + 1 = 1. The sheet is empty.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 1, label: 'end', tone: 'orange' },
            ],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 1 holds a 1, the same as box 0. The run goes on: end steps to 2.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 2, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'start', value: '0', tone: 'blue' },
              { label: 'end', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 2 holds a 2: different. The run of 1s is 2 − 0 = 2 long, so counts[1] = 2.',
            values: [sorted, [1, '', ''], [2, '', '']],
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 2, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue', label: '2 − 0' }],
            board: [{ label: 'run', value: '2 − 0 = 2', tone: 'blue' }],
          },
          {
            hint: 'start jumps to 2, end = 3. Box 3 holds a 3, different at once: counts[2] = 3 − 2 = 1.',
            values: [sorted, [1, 2, ''], [2, 1, '']],
            pointers: [
              { at: 2, label: 'start', tone: 'blue' },
              { at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, to: 2, tone: 'orange', style: 'bracket' },
            ],
            links: [{ from: [0, 2], to: [1, 1], tone: 'orange', label: '3 − 2' }],
            board: [{ label: 'run', value: '3 − 2 = 1', tone: 'orange' }],
          },
          {
            hint: 'start jumps to 3, end = 4. Box 4 is a 3 too: end steps to 5.',
            pointers: [
              { at: 3, label: 'start', tone: 'blue' },
              { at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'end', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 5 is a 3 as well: end steps to 6, one past the last box.',
            pointers: [
              { at: 3, label: 'start', tone: 'blue' },
              { at: 6, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '3', tone: 'blue' },
              { label: 'end', value: '6', tone: 'orange' },
            ],
          },
          {
            hint: 'end fell off the row. The run of 3s is 6 − 3 = 3 long: counts[3] = 3. Done!',
            values: [sorted, [1, 2, 3], [2, 1, 3]],
            pointers: [
              { at: 3, label: 'start', tone: 'blue' },
              { at: 6, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 2], tone: 'green', label: '6 − 3' }],
            board: [{ label: 'run', value: '6 − 3 = 3', tone: 'green' }],
            say: { text: 'three runs, three lines on the sheet', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The finished tally sheet',
      tone: 'green',
      body: [
        'Two marbles say 1, one says 2, and three say 3. The counts add up to **6**, one per marble.',
        'It is the very same map the main way builds. Only the road to it changed.',
      ],
      note: 'Answer: {1: 2, 2: 1, 3: 3}. Go prints it sorted by key: map[1:2 2:1 3:3].',
      scene: {
        kind: 'array',
        headline: 'Number → how many marbles',
        showIndex: false,
        rows: [
          { label: 'number', values: [1, 2, 3] },
          { label: 'count', values: [2, 1, 3] },
        ],
        frames: [
          {
            hint: '2 + 1 + 3 = 6: every marble sat in exactly one run.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'answer', value: '{1:2, 2:1, 3:3}', tone: 'green' },
              { label: 'total', value: '6' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price of sorting',
      title: 'Sorting is the slow part',
      tone: 'orange',
      body: [
        'Measuring the runs is one quick walk. The **sort** before it is the costly part: about n × log n looks.',
        'The tally sheet never sorts at all, so on a big bag the main way wins easily.',
      ],
      note: 'log n is how many times you can halve n: about 10 for 1,000 marbles.',
      scene: {
        kind: 'growth',
        headline: 'Looks just to sort the copy',
        rows: [
          { left: '6 marbles', right: 'sort: ~16 looks' },
          { left: '1,000 marbles', right: 'sort: ~10,000 looks' },
          { left: '1 million', right: 'sort: ~20 million' },
        ],
        mood: 'worried',
        footer: 'The tally sheet: just 6, 1,000 or 1 million ticks.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'ordered is the sorted copy. The outer loop is finger start, the inner loop walks finger end along the run, and end − start is the count.',
      ],
      note: 'start = end skips the whole run at once, so every marble is looked at only once after the sort.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc getAllElementCounts(a []int) map[int]int {\n\tcounts := make(map[int]int)\n\tif len(a) == 0 {\n\t\treturn counts\n\t}\n\tordered := append([]int(nil), a...)\n\tsort.Ints(ordered)\n\tfor start := 0; start < len(ordered); {\n\t\tend := start + 1\n\t\tfor end < len(ordered) && ordered[end] == ordered[start] {\n\t\t\tend++\n\t\t}\n\t\tcounts[ordered[start]] = end - start\n\t\tstart = end\n\t}\n\treturn counts\n}\n',
        notes: [
          {
            match: 'counts := make(map[int]int)',
            note: 'the empty tally sheet',
            tone: 'green',
            role: 'setup',
            why: 'The answer is still a map, but this method writes each number into it only once, with its full count.',
          },
          {
            match: 'if len(a) == 0',
            note: 'no marbles: an empty sheet',
            tone: 'red',
            role: 'guard',
            why: 'An empty bag has no runs to measure, so the sheet stays blank.',
          },
          {
            match: 'return counts',
            note: 'nothing to count: the empty sheet',
            tone: 'red',
            role: 'result',
            why: 'An empty map (not nil) is still a usable answer for the caller.',
          },
          {
            match: 'ordered := append',
            note: 'a copy: the caller’s bag stays put',
            tone: 'blue',
            role: 'setup',
            why: 'Sorting in place would scramble the caller’s [3, 1, 3, 2, 3, 1], so this method sorts a copy.',
          },
          {
            match: 'sort.Ints(ordered)',
            note: 'twins now sit side by side',
            tone: 'purple',
            role: 'sort',
            why: 'After sorting, equal numbers form runs: [1 1 2 3 3 3]. The price is O(n log n) instead of one O(n) pass.',
          },
          {
            match: 'for start := 0',
            note: 'finger start: first marble of a run',
            tone: 'blue',
            role: 'loop',
            why: 'Each pass of this loop measures one whole run, so it runs once per distinct number.',
          },
          {
            match: 'end := start + 1',
            note: 'finger end peeks at the next box',
            tone: 'orange',
            role: 'setup',
            why: 'The run has at least one marble, so the search for its end begins right after start.',
          },
          {
            match: 'ordered[end] == ordered[start]',
            note: 'same number? the run goes on',
            tone: 'orange',
            role: 'compare',
            why: 'Sorted means twins are neighbours, so the run ends at the first different number or the end.',
          },
          {
            match: 'end++',
            note: 'stretch the run by one',
            tone: 'orange',
            role: 'move',
            why: 'For the 3s, end slides from 4 to 6, off the end of the row.',
          },
          {
            match: 'counts[ordered[start]] = end - start',
            note: 'run length = end − start',
            tone: 'green',
            role: 'store',
            why: 'The gap between the fingers is the count: 6 − 3 = 3 for the number 3.',
          },
          {
            match: 'start = end',
            note: 'the next run starts where this ended',
            tone: 'blue',
            role: 'move',
            why: 'Jumping the whole run means every marble is looked at only once after the sort.',
          },
          {
            match: 'return counts',
            note: 'the finished sheet: {1:2, 2:1, 3:3}',
            tone: 'green',
            role: 'result',
            why: 'Three runs, three lines: each number was written once, with its whole count.',
          },
        ],
        cost: {
          time: 'sort a copy, then one walk of the runs → O(n log n)',
          space: 'the sorted copy plus the sheet → O(n)',
        },
      },
    },
  ],
};

export default spec;
