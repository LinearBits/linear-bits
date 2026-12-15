import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): size 3, then next(1) next(10) next(3) next(5) next(2)
 * → 1, 5.5, 4.666…, 6, 3.333….
 * Instrumented trace of variants/fixed-circular-buffer.go:
 *   start    values [0 0 0] head 0 count 0 sum 0
 *   next(1)  not full: slot (0+0)%3 = 0 → [1 0 0]  count 1 sum 1  → 1
 *   next(10) not full: slot (0+1)%3 = 1 → [1 10 0] count 2 sum 11 → 5.5
 *   next(3)  not full: slot (0+2)%3 = 2 → [1 10 3] count 3 sum 14 → 4.666666666666667
 *   next(5)  full: sum −= values[0] = 1, values[0] = 5 → [5 10 3], head 1, sum 18 → 6
 *   next(2)  full: sum −= values[1] = 10, values[1] = 2 → [5 2 3], head 2, sum 10 → 3.3333333333333335
 * head never wraps in this example; the ring step says what (2 + 1) % 3 = 0 would do.
 */

const scores = [1, 10, 3, 5, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-find-moving-average-in-sliding',
  solution: {
    approachId: 'fixed-circular-buffer',
    label: 'Fixed circular buffer',
    file: 'variants/fixed-circular-buffer.go',
  },
  title: 'Moving Average with a ring of slots',
  kicker: 'Three fixed slots take turns: each new game writes over the oldest one',
  steps: [
    {
      id: 'story',
      label: 'The scoreboard',
      title: 'Average of the last three games',
      tone: 'teal',
      body: [
        'After every basketball game, the gym scoreboard shows one number: the [[teal|average]] of your last **3** games. Older games drop off.',
        'Your points come in one game at a time: 1, 10, 3, 5, 2. What does the board show after each game?',
      ],
      note: 'Before 3 games exist, the board averages the games you have so far.',
      scene: {
        kind: 'story',
        headline: 'Average of the last 3 games, every game',
        props: [
          { icon: 'person', label: 'You', sub: 'score each game', tone: 'pink' },
          { icon: 'box', label: 'Window', sub: 'last 3 games', tone: 'blue', badge: '3' },
          { icon: 'chart', label: 'Scoreboard', sub: 'shows the average', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'next(points)', tone: 'faint' },
          { from: 1, to: 2, label: 'average', tone: 'faint' },
        ],
        footer: 'This time: three fixed slots that take turns.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A queue, or a ring of slots?',
      tone: 'pink',
      body: [
        'The main way keeps a [[blue|queue]]: each new game joins the back, and when there is one too many, the oldest leaves the front. A running sum adds the new score and takes away the old one.',
        'This way makes [[green|3 slots]] once and never grows. Each new game writes over the oldest slot, and a marker called head goes round and round.',
      ],
      note: 'Both answer each game in a few steps. The ring never adds or drops a slot after the start.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember the last 3 games',
        cards: [
          {
            title: 'Queue + sum',
            lines: ['new game joins the back', 'oldest leaves the front', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Ring of slots',
            lines: ['3 slots, made once', 'new game writes over', 'the oldest slot'],
            value: 'O(1)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Same speed. Here we follow the ring.',
      },
    },
    {
      id: 'the-ring',
      label: 'The ring',
      title: 'Three slots in a ring',
      tone: 'orange',
      body: [
        'Picture the 3 slots in a [[green|circle]]: after slot 2 comes slot 0 again. Once the ring is full, [[orange|head]] points at the oldest game.',
        'A new game writes over the slot head points at, and head steps to the next slot — which now holds the oldest game.',
      ],
      note: '% is the remainder after dividing: (2 + 1) % 3 = 0, so head never runs off the end.',
      scene: {
        kind: 'graph',
        headline: 'The ring after three games',
        directed: true,
        nodes: [
          { id: 's0', x: 50, y: 12 },
          { id: 's1', x: 82, y: 80 },
          { id: 's2', x: 18, y: 80 },
        ],
        edges: [
          { from: 's0', to: 's1' },
          { from: 's1', to: 's2' },
          { from: 's2', to: 's0' },
        ],
        frames: [
          {
            hint: 'Slots 0, 1, 2 hold 1, 10, 3. head points at slot 0: the 1 is the oldest game.',
            nodes: { s0: 'current' },
            labels: { s0: '1', s1: '10', s2: '3' },
            tags: { s0: 'head' },
            board: [{ label: 'oldest', value: '1 (slot 0)', tone: 'orange' }],
          },
          {
            hint: 'next(5): the 5 writes over the 1, and head steps on to slot 1.',
            nodes: { s0: 'done', s1: 'current' },
            labels: { s0: '5', s1: '10', s2: '3' },
            tags: { s1: 'head' },
            edges: [{ from: 's0', to: 's1', tone: 'orange', style: 'bold' }],
            board: [{ label: 'oldest', value: '10 (slot 1)', tone: 'orange' }],
          },
          {
            hint: 'next(2): the 2 writes over the 10, and head steps on to slot 2.',
            nodes: { s0: 'done', s1: 'done', s2: 'current' },
            labels: { s0: '5', s1: '2', s2: '3' },
            tags: { s2: 'head' },
            edges: [{ from: 's1', to: 's2', tone: 'orange', style: 'bold' }],
            board: [{ label: 'oldest', value: '3 (slot 2)', tone: 'orange' }],
          },
          {
            hint: 'A sixth game would write over the 3, and head would wrap round to slot 0.',
            nodes: { s2: 'current', s0: 'frontier' },
            labels: { s0: '5', s1: '2', s2: '3' },
            tags: { s2: 'head' },
            edges: [{ from: 's2', to: 's0', tone: 'purple', style: 'dashed' }],
            board: [{ label: 'next head', value: '(2 + 1) % 3 = 0', tone: 'purple' }],
            say: { text: 'round and round, never off the end', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'filling',
      label: 'Filling up',
      title: 'First, fill the empty slots',
      tone: 'blue',
      body: [
        'Go makes the 3 slots up front, each holding 0. [[blue|count]] says how many hold real games. While the ring is not full, the new game goes into slot (head + count) % 3.',
        'Add it to the sum, then divide by count — not by 3 — so the early averages are right.',
      ],
      note: 'The zeros are just empty slots: count keeps them out of the average.',
      scene: {
        kind: 'array',
        headline: 'Window size 3: three slots',
        rows: [{ label: 'slots', values: [0, 0, 0] }],
        frames: [
          {
            hint: 'Start: three slots holding 0. head = 0, count = 0, sum = 0.',
            pointers: [{ at: 0, label: 'head', tone: 'orange' }],
            board: [
              { label: 'count', value: '0', tone: 'blue' },
              { label: 'sum', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'next(1): slot (0 + 0) % 3 = 0 gets the 1. count 1, sum 1 → 1 ÷ 1 = 1.',
            values: [[1, 0, 0]],
            pointers: [
              { at: 0, label: 'head', tone: 'orange' },
              { at: 0, label: 'write', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'call', value: 'next(1)', tone: 'green' },
              { label: 'count', value: '1', tone: 'blue' },
              { label: 'gives', value: '1 ÷ 1 = 1', tone: 'pink' },
            ],
          },
          {
            hint: 'next(10): slot (0 + 1) % 3 = 1 gets the 10. count 2, sum 11 → 11 ÷ 2 = 5.5.',
            values: [[1, 10, 0]],
            pointers: [
              { at: 0, label: 'head', tone: 'orange' },
              { at: 1, label: 'write', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'call', value: 'next(10)', tone: 'green' },
              { label: 'count', value: '2', tone: 'blue' },
              { label: 'gives', value: '11 ÷ 2 = 5.5', tone: 'pink' },
            ],
          },
          {
            hint: 'next(3): slot (0 + 2) % 3 = 2 gets the 3. count 3: full. 14 ÷ 3 ≈ 4.67.',
            values: [[1, 10, 3]],
            pointers: [
              { at: 0, label: 'head', tone: 'orange' },
              { at: 2, label: 'write', tone: 'green' },
            ],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'call', value: 'next(3)', tone: 'green' },
              { label: 'count', value: '3 — full', tone: 'blue' },
              { label: 'gives', value: '14 ÷ 3 ≈ 4.67', tone: 'pink' },
            ],
            say: { text: 'head still points at the oldest game, the 1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'writing-over',
      label: 'Writing over',
      title: 'Then the newest writes over the oldest',
      tone: 'green',
      body: [
        'Once count is 3, every new game does three things: take the [[red|oldest score]] (the one at head) off the sum, write the [[green|new score]] into that slot, and move head one slot on.',
        'Then add the new score to the sum and divide by 3.',
      ],
      note: 'A crossed-out number is the game that was just written over.',
      scene: {
        kind: 'array',
        headline: 'A full ring: head marks the oldest',
        rows: [{ label: 'slots', values: [1, 10, 3] }],
        frames: [
          {
            hint: 'The ring is full: 1, 10, 3, sum 14. head = 0 points at the oldest game, the 1.',
            pointers: [{ at: 0, label: 'head', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'count', value: '3', tone: 'blue' },
              { label: 'sum', value: '14', tone: 'blue' },
            ],
          },
          {
            hint: 'next(5): take the 1 off the sum, write 5 over it, head steps to 1. 18 ÷ 3 = 6.',
            values: [[5, 10, 3]],
            pointers: [{ at: 1, label: 'head', tone: 'orange' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'next(5)', tone: 'green' },
              { label: 'sum', value: '14 − 1 + 5 = 18', tone: 'blue' },
              { label: 'gives', value: '18 ÷ 3 = 6', tone: 'pink' },
            ],
          },
          {
            hint: 'next(2): take the 10 off, write 2 over it, head steps to 2. 10 ÷ 3 ≈ 3.33.',
            values: [[5, 2, 3]],
            pointers: [{ at: 2, label: 'head', tone: 'orange' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'next(2)', tone: 'green' },
              { label: 'sum', value: '18 − 10 + 2 = 10', tone: 'blue' },
              { label: 'gives', value: '10 ÷ 3 ≈ 3.33', tone: 'pink' },
            ],
          },
          {
            hint: 'Now head points at the 3: the oldest game left, and the next one to go.',
            pointers: [{ at: 2, label: 'head', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'slots', value: '5, 2, 3', tone: 'blue' },
              { label: 'sum', value: '10', tone: 'blue' },
            ],
            say: { text: 'the slots are not in game order — head knows', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the scoreboard showed',
      tone: 'pink',
      body: [
        'Five games, five averages: [[pink|1, 5.5, 4.67, 6, 3.33]] (4.67 and 3.33 are really 4.666… and 3.333…) — the same as the main way.',
        'The big 10 lifted the average for exactly three games, until the 2 wrote over it.',
      ],
      note: 'Answers: 1, 5.5, 4.666…, 6, 3.333….',
      scene: {
        kind: 'array',
        headline: 'Each game and the board after it',
        showIndex: false,
        rows: [
          { label: 'points', values: scores },
          { label: 'average', values: [1, 5.5, '4.67', 6, '3.33'] },
        ],
        frames: [
          {
            hint: 'Games with the 10 in a slot are shaded: averages 5.5, 4.67 and 6.',
            marks: [
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'window', value: 'last 3 games', tone: 'blue' },
              { label: 'answers', value: '5 averages', tone: 'pink' },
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
        'values is the ring of slots, made once with make. Next has two branches: not full yet (fill the next empty slot) and full (write over the slot at head, then move head).',
      ],
      note: 'The sum is a float64, so the division gives 5.5, not 5.',
      scene: {
        kind: 'code',
        code: 'type MovingAverage struct {\n\tvalues []int\n\thead   int\n\tcount  int\n\tsum    float64\n}\n\nfunc NewMovingAverage(size int) *MovingAverage {\n\treturn &MovingAverage{values: make([]int, size)}\n}\n\nfunc (m *MovingAverage) Next(val int) float64 {\n\tif len(m.values) == 0 {\n\t\treturn 0\n\t}\n\tif m.count < len(m.values) {\n\t\tindex := (m.head + m.count) % len(m.values)\n\t\tm.values[index] = val\n\t\tm.count++\n\t} else {\n\t\tm.sum -= float64(m.values[m.head])\n\t\tm.values[m.head] = val\n\t\tm.head = (m.head + 1) % len(m.values)\n\t}\n\tm.sum += float64(val)\n\treturn m.sum / float64(m.count)\n}\n\nfunc findMovingAverageInSliding(size int) *MovingAverage {\n\treturn NewMovingAverage(size)\n}\n',
        notes: [
          {
            match: 'values []int',
            note: 'the ring of slots',
            tone: 'green',
            role: 'setup',
            why: 'A fixed slice of size slots is reused forever, so the window never grows or shifts.',
          },
          {
            match: 'head   int',
            note: 'the oldest slot, once full',
            tone: 'orange',
            role: 'setup',
            why: 'Once every slot is used, head marks the score to replace next.',
          },
          {
            match: 'count  int',
            note: 'how many slots hold real games',
            tone: 'blue',
            role: 'setup',
            why: 'Until the ring fills, the average divides by fewer than size games.',
          },
          {
            match: 'sum    float64',
            note: 'the running sum',
            tone: 'blue',
            role: 'setup',
            why: 'Keeping the sum means each average is one division, not a fresh add-up.',
          },
          {
            match: 'return &MovingAverage{values: make',
            note: 'size slots, all 0, made once',
            tone: 'green',
            role: 'result',
            why: 'All memory is set aside up front; Next never allocates.',
          },
          {
            match: 'if len(m.values) == 0',
            note: 'a 0-size window answers 0',
            tone: 'red',
            role: 'guard',
            why: 'With no slots, the % below would divide by zero.',
          },
          {
            match: 'return 0',
            note: 'nothing to average',
            tone: 'red',
            role: 'result',
            why: 'An empty window has an average of 0.',
          },
          {
            match: 'if m.count < len(m.values)',
            note: 'still empty slots?',
            tone: 'teal',
            role: 'branch',
            why: 'The first size games just fill the ring; nobody leaves yet.',
          },
          {
            match: 'index := (m.head + m.count)',
            note: 'not full: the next empty slot',
            tone: 'teal',
            role: 'lookup',
            why: 'With head 0, games 1, 10, 3 land in slots 0, 1, 2.',
          },
          {
            match: 'm.values[index] = val',
            note: 'write the game there',
            tone: 'teal',
            role: 'store',
            why: 'The slot was empty, so nothing leaves the sum.',
          },
          {
            match: 'm.count++',
            note: 'one more real game',
            tone: 'blue',
            role: 'update',
            why: 'The average now divides by one more game.',
          },
          {
            match: 'm.sum -= float64(m.values[m.head])',
            note: 'full: the oldest leaves the sum',
            tone: 'red',
            role: 'update',
            why: 'At next(5) the 1 in slot 0 is the oldest, so it is taken out first.',
          },
          {
            match: 'm.values[m.head] = val',
            note: 'write over the oldest',
            tone: 'orange',
            role: 'store',
            why: 'The new game reuses the oldest slot, so no slice ever shifts.',
          },
          {
            match: 'm.head = (m.head + 1)',
            note: 'head steps on, wrapping round',
            tone: 'orange',
            role: 'move',
            why: 'The next oldest is one slot on; % wraps 2 + 1 back to 0.',
          },
          {
            match: 'm.sum += float64(val)',
            note: 'add the new score',
            tone: 'green',
            role: 'update',
            why: 'Every game joins the sum, whether or not one left.',
          },
          {
            match: 'return m.sum / float64(m.count)',
            note: 'divide by the games we have',
            tone: 'pink',
            role: 'result',
            why: '18 / 3 = 6 after next(5); count stops at 3 once the ring is full.',
          },
          {
            match: 'return NewMovingAverage(size)',
            note: 'build the machine',
            tone: 'pink',
            role: 'result',
            why: 'The entry point just hands back a fresh ring of the given size.',
          },
        ],
        cost: {
          time: 'each next() does a few steps → O(1)',
          space: 'exactly k = size slots, made once → O(k)',
        },
      },
    },
  ],
};

export default spec;
