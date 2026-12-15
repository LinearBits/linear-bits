import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: tasks = [A, A, A, B, B, C], n = 2 → 7 (A B C A B idle A).
   Busy case: [A, A, B, B, C, C, D], n = 1 → frame 5 < 7 tasks → 7. */

const orders = ['A', 'A', 'A', 'B', 'B', 'C'];
const empty = '';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-task-scheduler',
  title: 'How Task scheduler works',
  kicker: 'One cook, one stove, and pans that need two minutes to cool',
  steps: [
    {
      id: 'story',
      label: 'The kitchen',
      title: 'Cook every order, fast',
      tone: 'teal',
      body: [
        'A cook makes one dish per minute. The orders: [[orange|A]] pancakes ×3, [[blue|B]] burgers ×2 and [[green|C]] corn ×1.',
        'After a dish, its pan must cool for **n = 2 minutes** before the same dish again. The cook may stand idle. What is the fewest minutes to finish everything?',
      ],
      note: 'Different dishes can go back to back — only the same dish has to wait.',
      scene: {
        kind: 'story',
        headline: 'Same dish? Wait 2 minutes in between',
        props: [
          { icon: 'person', label: 'One cook', sub: '1 dish a minute', tone: 'teal' },
          { icon: 'cards', label: 'Orders', sub: 'A A A B B C', tone: 'orange', badge: '6' },
          { icon: 'clock', label: 'Pan cooldown', sub: 'n = 2 minutes', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cooks', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count idle minutes too.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Cook in order, or busiest first?',
      tone: 'pink',
      body: [
        'Cooking the orders in the order they came in wastes time: A, wait, wait, A, wait, wait, A, B, wait, wait, B, C — [[red|12 minutes]].',
        'Smarter: let the [[orange|busiest dish]] set the rhythm and slip the others into its waiting gaps.',
      ],
      note: 'And we won’t even need to build the schedule — just count.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to run the kitchen',
        cards: [
          {
            title: 'Cook in order',
            lines: ['A _ _ A _ _ A B _ _ B C', 'B waits behind the As', 'lots of idle minutes'],
            value: '12 min',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Busiest first',
            lines: ['A B C A B _ A', 'others fill the gaps', 'count, then one formula'],
            value: '7 min',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'count',
      label: 'Count the orders',
      title: 'Count each dish',
      tone: 'green',
      body: [
        'First walk the orders and count each dish. Keep [[orange|maxF]], the biggest count so far.',
        'Then ask: how many dishes **tie** for that biggest count? Call it [[purple|cntMax]].',
      ],
      note: 'Only the counts matter — not the order the tickets came in.',
      scene: {
        kind: 'array',
        headline: 'Tally the tickets',
        rows: [{ label: 'orders', values: orders }],
        frames: [
          {
            hint: 'A: A has 1. maxF = 1.',
            pointers: [{ at: 0, label: 't', tone: 'green' }],
            marks: [{ from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'freq', value: 'A1', tone: 'green' },
              { label: 'maxF', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'A again: A has 2. maxF = 2.',
            pointers: [{ at: 1, label: 't', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'freq', value: 'A2', tone: 'green' },
              { label: 'maxF', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'A again: A has 3. maxF = 3.',
            pointers: [{ at: 2, label: 't', tone: 'green' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'freq', value: 'A3', tone: 'green' },
              { label: 'maxF', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'B: B has 1. maxF stays 3.',
            pointers: [{ at: 3, label: 't', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'freq', value: 'A3 B1', tone: 'green' },
              { label: 'maxF', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'B again: B has 2.',
            pointers: [{ at: 4, label: 't', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'freq', value: 'A3 B2', tone: 'green' },
              { label: 'maxF', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'C: C has 1. All counted: A 3, B 2, C 1.',
            pointers: [{ at: 5, label: 't', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'freq', value: 'A3 B2 C1', tone: 'green' },
              { label: 'maxF', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Which dishes have the top count, 3? Only A. So cntMax = 1.',
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 0, to: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'freq', value: 'A3 B2 C1', tone: 'green' },
              { label: 'maxF', value: '3', tone: 'orange' },
              { label: 'cntMax', value: '1', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'frame',
      label: 'The A frame',
      title: 'The busiest dish sets the rhythm',
      tone: 'orange',
      body: [
        'Every A needs 2 minutes of gap after it. So lay the minutes out in rows of [[orange|n + 1 = 3]], each row starting with an A.',
        'Three As make three rows, but the last row only holds the dishes tied for busiest — here just A, so it is [[purple|cntMax = 1]] minute long. The frame is (maxF − 1) × (n + 1) + cntMax minutes.',
      ],
      note: 'frame = (3 − 1) × (2 + 1) + 1 = 7',
      scene: {
        kind: 'grid',
        headline: 'Rows of n + 1 = 3 minutes',
        rowLabels: ['row1', 'row2', 'last'],
        colLabels: ['1st', '2nd', '3rd'],
        cells: [
          ['A', empty, empty],
          ['A', empty, empty],
          ['A', empty, empty],
        ],
        frames: [
          {
            hint: 'One A per row: the A pan cools for the other 2 minutes of the row.',
            marks: [{ r: 0, c: 0, r2: 2, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'orange', label: 'cool 2' },
              { from: [1, 0], to: [2, 0], tone: 'orange', label: 'cool 2' },
            ],
          },
          {
            hint: '2 full rows of 3 minutes, plus 1 minute for the last A: 7 minutes.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'purple', style: 'ring' },
              { r: 2, c: 1, c2: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'full rows', value: '(3 − 1) × 3', tone: 'orange' },
              { label: 'last row', value: '+ 1', tone: 'purple' },
              { label: 'frame', value: '7', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the gaps',
      title: 'Slip the others into the gaps',
      tone: 'blue',
      body: [
        'The other dishes appear fewer times than A, so they always fit into the gaps without breaking their own cooldown.',
        'Fill the gaps row by row. Any gap left over is an [[red|idle]] minute.',
      ],
      note: 'Each B lands 3 minutes after the last — its cooldown is safe too.',
      scene: {
        kind: 'grid',
        headline: 'Fill the gaps in the A frame',
        rowLabels: ['row1', 'row2', 'last'],
        colLabels: ['1st', '2nd', '3rd'],
        cells: [
          ['A', empty, empty],
          ['A', empty, empty],
          ['A', empty, empty],
        ],
        frames: [
          {
            hint: 'The two Bs go in the 2nd spot of the first two rows.',
            values: [
              ['A', 'B', empty],
              ['A', 'B', empty],
              ['A', empty, empty],
            ],
            marks: [{ r: 0, c: 1, r2: 1, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'The C takes the next gap.',
            values: [
              ['A', 'B', 'C'],
              ['A', 'B', empty],
              ['A', empty, empty],
            ],
            marks: [
              { r: 0, c: 1, r2: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 2, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'One gap is left: the cook idles for 1 minute.',
            values: [
              ['A', 'B', 'C'],
              ['A', 'B', 'idle'],
              ['A', empty, empty],
            ],
            marks: [
              { r: 1, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 1, c2: 2, tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'Read it row by row: A B C A B idle A — 7 minutes.',
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 0],
                [1, 1],
                [1, 2],
                [2, 0],
              ],
              tone: 'teal',
            },
            marks: [{ r: 2, c: 1, c2: 2, tone: 'faint', style: 'cross' }],
            board: [{ label: 'minutes', value: '7', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'busy',
      label: 'A crowded kitchen',
      title: 'When the gaps run out',
      tone: 'purple',
      body: [
        'With lots of different dishes the frame can be too small. Take A A B B C C D with n = 1. The frame is (2 − 1) × 2 + 3 = 5, but there are [[purple|7 orders]].',
        'No problem — just make the rows longer. Nobody ever idles, so the answer is simply the number of orders.',
      ],
      note: 'Answer = the bigger of the frame and the number of orders.',
      scene: {
        kind: 'cards',
        headline: 'Frame or orders — whichever is bigger',
        cards: [
          {
            title: 'A A A B B C',
            lines: ['n = 2, frame = 7', '6 orders', 'frame wins: 1 idle'],
            value: '7',
            tone: 'orange',
            icon: 'clock',
          },
          {
            title: 'A A B B C C D',
            lines: ['n = 1, frame = 5', '7 orders', 'orders win: no idle'],
            value: '7',
            tone: 'purple',
            icon: 'cards',
          },
        ],
        footer: 'A B A B C D C works for the second one: 7 minutes.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'For A A A B B C with n = 2 the frame is 7, more than the 6 orders, so the answer is [[pink|7 minutes]].',
        'Check the gaps: between two As there are 2 other minutes, and the same for the Bs — every pan gets its 2 minutes to cool.',
      ],
      note: 'Answer: 7.',
      scene: {
        kind: 'array',
        headline: 'A B C A B idle A',
        rows: [{ label: 'minute', values: ['A', 'B', 'C', 'A', 'B', 'idle', 'A'] }],
        frames: [
          {
            hint: 'Two minutes between the As, and between the Bs. 7 minutes in all.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 3, tone: 'orange', label: 'gap 2' },
              { from: 3, to: 6, tone: 'orange', label: 'gap 2' },
            ],
            board: [{ label: 'answer', value: '7', tone: 'pink' }],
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
        'The code never builds a schedule. It counts, measures the A frame, and compares it with the number of orders.',
      ],
      note: 'The variable idle holds the frame size from the drawing.',
      scene: {
        kind: 'code',
        code: 'func taskScheduler(tasks []string, n int) int {\n\tfreq := map[string]int{}\n\tmaxF := 0\n\tfor _, t := range tasks {\n\t\tfreq[t]++\n\t\tif freq[t] > maxF {\n\t\t\tmaxF = freq[t]\n\t\t}\n\t}\n\tcntMax := 0\n\tfor _, f := range freq {\n\t\tif f == maxF {\n\t\t\tcntMax++\n\t\t}\n\t}\n\tidle := (maxF-1)*(n+1) + cntMax\n\tif idle < len(tasks) {\n\t\treturn len(tasks)\n\t}\n\treturn idle\n}\n',
        notes: [
          {
            match: 'freq := map',
            note: 'a tally for each dish',
            tone: 'green',
            role: 'setup',
            why: 'Only how many times each dish is ordered matters, not the order they came in.',
          },
          {
            match: 'maxF := 0',
            note: 'busiest count so far',
            tone: 'orange',
            role: 'setup',
            why: 'The busiest dish sets the rhythm of the whole schedule.',
          },
          {
            match: 'for _, t := range tasks',
            note: 'walk the orders',
            tone: 'green',
            role: 'loop',
            why: 'One walk counts every dish.',
          },
          {
            match: 'freq[t]++',
            note: 'tally each dish',
            tone: 'green',
            role: 'store',
            why: 'A ends at 3, B at 2, C at 1.',
          },
          {
            match: 'if freq[t] > maxF',
            note: 'the busiest count so far',
            tone: 'orange',
            role: 'compare',
            why: 'Track the top count while tallying, so no second pass is needed for it.',
          },
          {
            match: 'maxF = freq[t]',
            note: 'new busiest count',
            tone: 'orange',
            role: 'update',
            why: 'maxF ends at 3 (the As).',
          },
          {
            match: 'cntMax := 0',
            note: 'dishes tied for busiest',
            tone: 'purple',
            role: 'setup',
            why: 'Every dish tied for busiest needs a spot in the last row.',
          },
          {
            match: 'for _, f := range freq',
            note: 'look at every dish’s count',
            tone: 'purple',
            role: 'loop',
            why: 'Ties can only be counted once maxF is final.',
          },
          {
            match: 'if f == maxF',
            note: 'how many dishes tie for busiest?',
            tone: 'purple',
            role: 'compare',
            why: 'Only A has 3 orders, so cntMax = 1.',
          },
          {
            match: 'cntMax++',
            note: 'one more tied dish',
            tone: 'purple',
            role: 'update',
            why: 'Each tie adds one minute to the last row.',
          },
          {
            match: 'idle := (maxF-1)*(n+1) + cntMax',
            note: 'full rows of n + 1, plus the last row',
            tone: 'orange',
            role: 'setup',
            why: '2 full rows of 3 minutes, plus a last row of 1: a frame of 7.',
          },
          {
            match: 'if idle < len(tasks)',
            note: 'more orders than the frame holds?',
            tone: 'purple',
            role: 'compare',
            why: 'With many different dishes the gaps run out, so rows just get longer.',
          },
          {
            match: 'return len(tasks)',
            note: 'then no idling: one minute per order',
            tone: 'purple',
            role: 'result',
            why: 'When nobody idles, the answer is simply the number of orders.',
          },
          {
            match: 'return idle',
            note: 'otherwise the frame size',
            tone: 'pink',
            role: 'result',
            why: 'The frame of 7 beats the 6 orders: 7 minutes, with one idle.',
          },
        ],
        cost: {
          time: 'one walk over the orders → O(number of orders)',
          space: 'at most 26 letter counts → O(1)',
        },
      },
    },
  ],
};

export default spec;
