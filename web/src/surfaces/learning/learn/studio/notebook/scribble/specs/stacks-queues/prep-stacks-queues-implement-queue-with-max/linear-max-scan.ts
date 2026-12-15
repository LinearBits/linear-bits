import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): enqueue(3) enqueue(1) enqueue(2) max() dequeue() max()
 * enqueue(5) max() dequeue() max() → 3, 3, 2, 5, 1, 5.
 * Instrumented trace of variants/linear-max-scan.go (values slice, head):
 *   enqueue 3, 1, 2      values [3 1 2]   head 0
 *   max()     scan 3 | 1 2       → 3
 *   dequeue() → 3, head 1; 1×2 = 2 < 3, no clean-up   values [3 1 2]
 *   max()     scan 1 | 2         → 2
 *   enqueue(5)           values [3 1 2 5] head 1
 *   max()     scan 1 | 2 5       → 5
 *   dequeue() → 1, head 2; 2×2 = 4 ≥ 4 → copy [2 5] to the front, values [2 5], head 0
 *   max()     scan 2 | 5         → 5
 * The row has one slot per place in the slice; blank = past the slice's end. Served
 * kids before head stay in their slots (crossed out faint) until the clean-up.
 */

const _ = '';
const line = (...values: SpecCell[]): SpecCell[] => [...values, _, _, _, _].slice(0, 4);

const head = (at: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { at, label: 'head', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-implement-queue-with-max',
  solution: {
    approachId: 'linear-max-scan',
    label: 'Linear maximum scan',
    file: 'variants/linear-max-scan.go',
  },
  title: 'Queue with Max by checking every kid',
  kicker: 'No helper line: when the driver asks, look in every pocket from the front',
  steps: [
    {
      id: 'story',
      label: 'The ice-cream line',
      title: 'Who has the most coins?',
      tone: 'teal',
      body: [
        'Kids join the back of an ice-cream line and leave from the front. Each kid holds some [[orange|coins]].',
        'The truck driver keeps asking: **what is the most coins anyone in the line holds right now?** Kids keep joining and leaving, and every answer must be instant.',
      ],
      note: 'Three buttons: enqueue(coins) adds a kid, dequeue() serves the front kid, max() asks the question. An empty line answers 0.',
      scene: {
        kind: 'story',
        headline: 'A line that always knows its richest kid',
        props: [
          { icon: 'person', label: 'Kids in line', sub: 'join at the back', tone: 'blue' },
          { icon: 'coin', label: 'Coins', sub: 'each kid has some', tone: 'orange' },
          { icon: 'crown', label: 'max()', sub: 'most coins in line', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: max() simply checks every pocket in the line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A helper line, or just look?',
      tone: 'pink',
      body: [
        'The main way keeps a [[green|helper line]] beside the real one, holding only the kids who could still be the max. max() reads its front in one look.',
        'This way keeps [[blue|just the line]]. Joining and leaving stay quick, but every max() walks the line from the front to the back and checks every pocket.',
      ],
      note: 'Much simpler — but slower to ask: one max() on a line of n kids takes n looks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer max()',
        cards: [
          {
            title: 'Helper line',
            lines: ['a helper deque keeps', 'kids who could be max', 'the main way'],
            value: 'O(1) max',
            tone: 'blue',
            icon: 'crown',
          },
          {
            title: 'Check every kid',
            lines: ['only the real line', 'max(): look in every', 'pocket, keep the best'],
            value: 'O(n) max',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the plain line and check every kid.',
      },
    },
    {
      id: 'best-so-far',
      label: 'Best so far',
      title: 'Keep the best so far',
      tone: 'orange',
      body: [
        'max() starts with the kid at the [[blue|front]] as the best so far. Then it looks at each kid behind, one by one. Whenever a pocket holds more, that kid becomes the [[pink|new best]].',
        'After the last kid, the best so far is the answer.',
      ],
      note: 'Kids already served are skipped: the look starts at head, the front of the line.',
      scene: {
        kind: 'array',
        headline: 'max() after enqueue(5): line 1, 2, 5',
        rows: [{ label: 'line', values: [3, 1, 2, 5] }],
        frames: [
          {
            hint: 'The 3 was served already, so the line starts at head = 1. best = its 1.',
            pointers: head(1),
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'best', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Look at the next kid: 2 coins. More than 1, so best = 2.',
            pointers: [...head(1), { at: 2, label: 'look', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'look', value: '2 > 1', tone: 'orange' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Look at the last kid: 5 coins. More than 2, so best = 5. max() gives 5.',
            pointers: [...head(1), { at: 3, label: 'look', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'look', value: '5 > 2', tone: 'orange' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            say: { text: '3 kids in line → 3 pockets checked', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Ten button presses',
      tone: 'green',
      body: [
        'enqueue adds a kid at the back. dequeue hands out the kid at [[blue|head]] and moves head one slot on — the served slot is not emptied yet.',
        'Once head reaches half the slots, a [[purple|clean-up]] slides the waiting kids back to the front. max() checks every kid from head to the back.',
      ],
      note: 'Faint crosses: kids already served. Blank slots are past the end of the line.',
      scene: {
        kind: 'array',
        headline: 'One slot per place in the line',
        rows: [{ label: 'line', values: line() }],
        frames: [
          {
            hint: 'enqueue(3): the first kid joins. head = 0 is the front.',
            values: [line(3)],
            pointers: head(0),
            board: [{ label: 'call', value: 'enqueue(3)', tone: 'green' }],
          },
          {
            hint: 'enqueue(1): joins at the back.',
            values: [line(3, 1)],
            pointers: head(0),
            board: [{ label: 'call', value: 'enqueue(1)', tone: 'green' }],
          },
          {
            hint: 'enqueue(2): joins at the back.',
            values: [line(3, 1, 2)],
            pointers: head(0),
            board: [{ label: 'call', value: 'enqueue(2)', tone: 'green' }],
          },
          {
            hint: 'max(): check 3, 1, 2 from head. The best is 3.',
            pointers: head(0),
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'checked', value: '3 kids', tone: 'orange' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'dequeue(): hand out the 3, head = 1. 1 × 2 < 3 slots, so no clean-up yet.',
            pointers: head(1),
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'call', value: 'dequeue()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
              { label: 'clean-up?', value: '1 × 2 < 3: no', tone: 'purple' },
            ],
          },
          {
            hint: 'max(): check 1 and 2. The best is 2.',
            pointers: head(1),
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'checked', value: '2 kids', tone: 'orange' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'enqueue(5): joins at the back, in the last slot.',
            values: [line(3, 1, 2, 5)],
            pointers: head(1),
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
            board: [{ label: 'call', value: 'enqueue(5)', tone: 'green' }],
          },
          {
            hint: 'max(): check 1, 2 and 5. The best is 5.',
            pointers: head(1),
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'checked', value: '3 kids', tone: 'orange' },
              { label: 'gives', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'dequeue(): hand out the 1, head = 2. Now 2 × 2 ≥ 4 slots: half are used up.',
            pointers: head(2),
            marks: [{ from: 0, to: 1, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'call', value: 'dequeue()', tone: 'blue' },
              { label: 'gives', value: '1', tone: 'pink' },
              { label: 'clean-up?', value: '2 × 2 ≥ 4: yes', tone: 'purple' },
            ],
          },
          {
            hint: 'Clean-up: copy 2 and 5 to the front, cut the line to 2 slots, head = 0.',
            values: [line(2, 5)],
            pointers: head(0),
            hops: [
              { from: 2, to: 0, tone: 'purple' },
              { from: 3, to: 1, tone: 'purple' },
            ],
            board: [
              { label: 'clean-up', value: 'slide to the front', tone: 'purple' },
              { label: 'line', value: '2, 5', tone: 'blue' },
            ],
          },
          {
            hint: 'max(): check 2 and 5. The best is 5.',
            pointers: head(0),
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'checked', value: '2 kids', tone: 'orange' },
              { label: 'gives', value: '5', tone: 'pink' },
            ],
            say: { text: 'answers: 3, 3, 2, 5, 1, 5', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the buttons said',
      tone: 'pink',
      body: [
        'Six calls gave answers: max 3, dequeue 3, max 2, max 5, dequeue 1, max 5 — the same as the main way.',
        'But every max() was a walk down the line: 3 + 2 + 3 + 2 = [[orange|10 pockets]] checked for four questions.',
      ],
      note: 'Answers: 3, 3, 2, 5, 1, 5.',
      scene: {
        kind: 'array',
        headline: 'Each call that answers',
        showIndex: false,
        rows: [
          { label: 'call', values: ['max', 'deq', 'max', 'max', 'deq', 'max'] },
          { label: 'gives', values: [3, 3, 2, 5, 1, 5] },
        ],
        frames: [
          {
            hint: 'Pink: max() answers, each found by checking every kid. Blue: kids served.',
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'max()', value: '4 calls', tone: 'pink' },
              { label: 'pockets', value: '3 + 2 + 3 + 2 = 10', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Long lines',
      title: 'A long line means a long look',
      tone: 'red',
      body: [
        'Each max() checks every kid still in line. With a short line that is nothing, but with a [[red|million kids]] it is a million pockets for every single question.',
        'Joining stays quick. Leaving is quick too on average, though the rare clean-up copies the whole waiting line at once.',
      ],
      note: 'The helper line of the main way answers every max() with one look at its front.',
      scene: {
        kind: 'growth',
        headline: 'Pockets checked by one max()',
        rows: [
          { left: '3 kids', right: '3 pockets' },
          { left: '1,000 kids', right: '1,000 pockets' },
          { left: '1 million', right: '1 million pockets' },
        ],
        mood: 'worried',
        footer: 'Main way: 1 look, however long the line.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the line in joining order and head is its front. Dequeue moves head and sometimes cleans up; Max walks from head to the back keeping the best.',
      ],
      note: 'copy slides the waiting kids to slot 0; the slice is then cut to just them.',
      scene: {
        kind: 'code',
        code: 'type QueueWithMax struct {\n\tvalues []int\n\thead   int\n}\n\nfunc (q *QueueWithMax) Enqueue(val int) {\n\tq.values = append(q.values, val)\n}\n\nfunc (q *QueueWithMax) Dequeue() int {\n\tif q.head == len(q.values) {\n\t\treturn 0\n\t}\n\tvalue := q.values[q.head]\n\tq.head++\n\tif q.head*2 >= len(q.values) {\n\t\tcopy(q.values, q.values[q.head:])\n\t\tq.values = q.values[:len(q.values)-q.head]\n\t\tq.head = 0\n\t}\n\treturn value\n}\n\nfunc (q *QueueWithMax) Max() int {\n\tif q.head == len(q.values) {\n\t\treturn 0\n\t}\n\tbest := q.values[q.head]\n\tfor _, value := range q.values[q.head+1:] {\n\t\tif value > best {\n\t\t\tbest = value\n\t\t}\n\t}\n\treturn best\n}\n\nfunc implementQueueWithMax() *QueueWithMax {\n\treturn &QueueWithMax{}\n}\n',
        notes: [
          {
            match: 'values []int',
            note: 'the line, in joining order',
            tone: 'blue',
            role: 'setup',
            why: 'One plain slice holds everyone; there is no helper line of maxima.',
          },
          {
            match: 'head   int',
            note: 'where the front of the line is',
            tone: 'blue',
            role: 'setup',
            why: 'Moving head instead of cutting the slice makes dequeue cheap.',
          },
          {
            match: 'q.values = append(q.values, val)',
            note: 'join at the back',
            tone: 'green',
            role: 'push',
            why: 'Enqueue does nothing else: all max work waits until someone asks.',
          },
          {
            match: 'if q.head == len(q.values)',
            note: 'nobody in line?',
            tone: 'red',
            role: 'guard',
            why: 'Head has caught up with the end, so there is no one to serve.',
          },
          {
            match: 'return 0',
            note: 'empty line answers 0',
            tone: 'red',
            role: 'result',
            why: 'The problem’s convention for an empty queue.',
          },
          {
            match: 'value := q.values[q.head]',
            note: 'serve the kid at head',
            tone: 'blue',
            role: 'lookup',
            why: 'The front kid is the one who joined first: 3, then 1.',
          },
          {
            match: 'q.head++',
            note: 'the front moves one slot on',
            tone: 'blue',
            role: 'move',
            why: 'The served kid stays in the slice but is now behind the front.',
          },
          {
            match: 'if q.head*2 >= len(q.values)',
            note: 'half the slots used up?',
            tone: 'purple',
            role: 'branch',
            why: 'Cleaning only when half is wasted keeps dequeue O(1) on average.',
          },
          {
            match: 'copy(q.values, q.values[q.head:])',
            note: 'clean-up: slide the waiting kids forward',
            tone: 'purple',
            role: 'move',
            why: 'At head 2 of 4, [2 5] slides to the front so the old slots can be reused.',
          },
          {
            match: 'q.values = q.values[:len(q.values)-q.head]',
            note: 'cut off the leftovers',
            tone: 'purple',
            role: 'update',
            why: 'Only the waiting kids remain: values [2 5].',
          },
          {
            match: 'q.head = 0',
            note: 'the front is slot 0 again',
            tone: 'purple',
            role: 'update',
            why: 'After the slide the front kid sits at the start.',
          },
          {
            match: 'return value',
            note: 'the served kid’s coins',
            tone: 'blue',
            role: 'result',
            why: 'Dequeue hands back the front value: 3, then 1.',
          },
          {
            match: 'if q.head == len(q.values)',
            note: 'nobody in line?',
            tone: 'red',
            role: 'guard',
            why: 'An empty queue has no max.',
          },
          {
            match: 'return 0',
            note: 'empty line answers 0',
            tone: 'red',
            role: 'result',
            why: 'Same convention as Dequeue.',
          },
          {
            match: 'best := q.values[q.head]',
            note: 'best so far: the front kid',
            tone: 'pink',
            role: 'setup',
            why: 'The scan starts with the front kid as the best.',
          },
          {
            match: 'for _, value := range q.values[q.head+1:]',
            note: 'look at every kid behind',
            tone: 'orange',
            role: 'loop',
            why: 'No helper line means max must look in every pocket: O(n) per call.',
          },
          {
            match: 'if value > best',
            note: 'more coins? new best',
            tone: 'orange',
            role: 'compare',
            why: 'Only a strictly bigger value changes the best.',
          },
          {
            match: 'best = value',
            note: 'remember the bigger one',
            tone: 'pink',
            role: 'update',
            why: 'After enqueue(5), the scan 1 | 2 5 ends with best 5.',
          },
          {
            match: 'return best',
            note: 'max = the best after the walk',
            tone: 'pink',
            role: 'result',
            why: 'Simple and memory-light, but slow for many max() calls on a long line.',
          },
          {
            match: 'return &QueueWithMax{}',
            note: 'an empty line',
            tone: 'green',
            role: 'result',
            why: 'The zero value is ready to use: no slice, head 0.',
          },
        ],
        cost: {
          time: 'enqueue O(1), dequeue O(1) on average, max() O(n)',
          space: 'just the line → O(n)',
        },
      },
    },
  ],
};

export default spec;
