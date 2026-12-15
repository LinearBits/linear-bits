import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: enqueue(3) enqueue(1) enqueue(2) max() dequeue() max() enqueue(5)
 * max() dequeue() max() → 3, 3, 2, 5, 1, 5.
 * Instrumented catalog solution (queue / maxDQ after each call):
 *   enqueue(3)  [3]      [3]
 *   enqueue(1)  [3 1]    [3 1]
 *   enqueue(2)  [3 1 2]  [3 2]   (1 dropped from the back)
 *   max() → 3
 *   dequeue() → 3  [1 2]  [2]   (front of maxDQ was 3, dropped)
 *   max() → 2
 *   enqueue(5)  [1 2 5]  [5]     (2 dropped from the back)
 *   max() → 5
 *   dequeue() → 1  [2 5]  [5]   (front of maxDQ is 5 ≠ 1, kept)
 *   max() → 5
 * The rows have one slot per kid in arrival order; the helper row keeps each
 * kid it still holds under that kid's slot, so its left-most number is its front.
 */

const _ = '';

const lineRows: ArrayScene['rows'] = [
  { label: 'line', values: [_, _, _, _] },
  { label: 'helper', values: [_, _, _, _] },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-implement-queue-with-max',
  title: 'How Queue with Max works',
  kicker: 'An ice-cream line, a pocketful of coins, and a helper who forgets the small fry',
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
        footer: 'Join at the back, leave from the front: a queue.',
      },
    },
    {
      id: 'ideas',
      label: 'Obvious ideas',
      title: 'Count every pocket, or remember one?',
      tone: 'pink',
      body: [
        'Idea 1: on every max(), check every kid. Correct, but a long line means a long wait.',
        'Idea 2: remember just the biggest number. Fast — until that kid is served and leaves. Who is biggest now? You would have to check everyone again.',
        'Idea 3: a [[green|helper line]] that keeps only the kids who could still become the max.',
      ],
      note: 'The helper is a deque: it can drop kids from its back and from its front.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to answer max()',
        cards: [
          {
            title: 'Check all',
            lines: ['look in every', 'pocket each time', 'long line → slow'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'One number',
            lines: ['remember the max', 'it leaves → lost', 'check all again'],
            value: 'broken',
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'Helper line',
            lines: ['keep only kids', 'who could still', 'be the max'],
            value: 'instant',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'never-max',
      label: 'Hopeless kids',
      title: 'Some kids can never be the max',
      tone: 'orange',
      body: [
        'The line holds kids with 3 and 1 coins. Now a kid with [[green|2 coins]] joins behind them.',
        'The kid with 1 stands **ahead** of the 2, so it leaves sooner. While it is in line, the 2 is there too and beats it. It can never be the max — the helper [[red|drops it]].',
      ],
      note: 'So the helper line always goes from biggest at the front to smallest at the back.',
      scene: {
        kind: 'array',
        headline: 'A 2 joins behind a 1',
        rows: [
          { label: 'line', values: [3, 1, _] },
          { label: 'helper', values: [3, 1, _] },
        ],
        frames: [
          {
            hint: 'Before: line 3, 1. The helper keeps both — once 3 leaves, 1 could be the max.',
            pointers: [{ row: 1, at: 0, label: 'max', tone: 'pink' }],
            board: [{ label: 'max', value: '3', tone: 'pink' }],
          },
          {
            hint: 'The 2 joins. The 1 is smaller and leaves first, so it can never win. Drop it.',
            values: [
              [3, 1, 2],
              [3, _, 2],
            ],
            pointers: [{ row: 1, at: 0, label: 'max', tone: 'pink' }],
            marks: [{ row: 0, from: 2, tone: 'green', style: 'ring' }],
            hops: [{ row: 1, from: 2, to: 1, tone: 'red', label: 'smaller: out' }],
            board: [{ label: 'max', value: '3', tone: 'pink' }],
            say: { text: 'a bigger kid behind you hides you for good', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-drops',
      label: 'Two ways out',
      title: 'How kids leave the helper',
      tone: 'purple',
      body: [
        'From the [[orange|back]]: when a new kid joins, every smaller kid at the helper’s back is dropped.',
        'From the [[blue|front]]: when the line serves a kid, the helper drops its front only if it is **that same kid**. If not, the served kid was already dropped long ago.',
      ],
      note: 'The helper’s front is always the answer to max().',
      scene: {
        kind: 'cards',
        headline: 'Two ways to leave the helper',
        cards: [
          {
            title: 'Dropped at back',
            lines: ['a bigger kid joins', 'smaller kids at the', 'back can never win'],
            tone: 'orange',
            icon: 'person',
          },
          {
            title: 'Dropped at front',
            lines: ['the line serves a kid', 'same as the front?', 'then it goes too'],
            tone: 'blue',
            icon: 'door',
          },
        ],
        footer: 'Each kid enters and leaves the helper at most once.',
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Ten button presses',
      tone: 'green',
      body: [
        'One slot per kid, in the order they joined. The top row is the real line; the bottom row is the [[green|helper]], with each kid it keeps under that kid’s slot.',
        'A crossed-out number means that kid just left that row.',
      ],
      note: 'front = the next kid to be served. max = the helper’s front.',
      scene: {
        kind: 'array',
        headline: 'Line on top, helper below',
        rows: lineRows,
        frames: [
          {
            hint: 'enqueue(3): the first kid joins both rows.',
            values: [
              [3, _, _, _],
              [3, _, _, _],
            ],
            pointers: [
              { row: 0, at: 0, label: 'front', tone: 'blue' },
              { row: 1, at: 0, label: 'max', tone: 'pink' },
            ],
            board: [{ label: 'call', value: 'enqueue(3)', tone: 'green' }],
          },
          {
            hint: 'enqueue(1): 1 is not bigger than 3, so nobody is dropped. Both keep it.',
            values: [
              [3, 1, _, _],
              [3, 1, _, _],
            ],
            pointers: [
              { row: 0, at: 0, label: 'front', tone: 'blue' },
              { row: 1, at: 0, label: 'max', tone: 'pink' },
            ],
            board: [{ label: 'call', value: 'enqueue(1)', tone: 'green' }],
          },
          {
            hint: 'enqueue(2): 2 beats the 1 at the helper’s back, so the 1 is dropped.',
            values: [
              [3, 1, 2, _],
              [3, _, 2, _],
            ],
            pointers: [
              { row: 0, at: 0, label: 'front', tone: 'blue' },
              { row: 1, at: 0, label: 'max', tone: 'pink' },
            ],
            board: [
              { label: 'call', value: 'enqueue(2)', tone: 'green' },
              { label: 'dropped', value: '1 (at the back)', tone: 'orange' },
            ],
          },
          {
            hint: 'max(): read the helper’s front. 3.',
            pointers: [
              { row: 0, at: 0, label: 'front', tone: 'blue' },
              { row: 1, at: 0, label: 'max', tone: 'pink' },
            ],
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'dequeue(): the 3 is served. It is also the helper’s front, so it leaves both.',
            values: [
              [_, 1, 2, _],
              [_, _, 2, _],
            ],
            pointers: [
              { row: 0, at: 1, label: 'front', tone: 'blue' },
              { row: 1, at: 2, label: 'max', tone: 'pink' },
            ],
            board: [
              { label: 'call', value: 'dequeue()', tone: 'blue' },
              { label: 'gives', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'max(): the helper’s front is now 2.',
            pointers: [
              { row: 0, at: 1, label: 'front', tone: 'blue' },
              { row: 1, at: 2, label: 'max', tone: 'pink' },
            ],
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'gives', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'enqueue(5): 5 beats the 2 at the helper’s back. The 2 is dropped; 5 is alone.',
            values: [
              [_, 1, 2, 5],
              [_, _, _, 5],
            ],
            pointers: [
              { row: 0, at: 1, label: 'front', tone: 'blue' },
              { row: 1, at: 3, label: 'max', tone: 'pink' },
            ],
            board: [
              { label: 'call', value: 'enqueue(5)', tone: 'green' },
              { label: 'dropped', value: '2 (at the back)', tone: 'orange' },
            ],
          },
          {
            hint: 'max(): the helper’s front is 5.',
            pointers: [
              { row: 0, at: 1, label: 'front', tone: 'blue' },
              { row: 1, at: 3, label: 'max', tone: 'pink' },
            ],
            marks: [{ row: 1, from: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
              { label: 'gives', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'dequeue(): the 1 is served. The helper’s front is 5, not 1, so it stays put.',
            values: [
              [_, _, 2, 5],
              [_, _, _, 5],
            ],
            pointers: [
              { row: 0, at: 2, label: 'front', tone: 'blue' },
              { row: 1, at: 3, label: 'max', tone: 'pink' },
            ],
            board: [
              { label: 'call', value: 'dequeue()', tone: 'blue' },
              { label: 'gives', value: '1', tone: 'pink' },
              { label: 'helper', value: 'untouched', tone: 'green' },
            ],
          },
          {
            hint: 'max(): still 5. The 2 is in the line, but 5 is bigger and stays longer.',
            pointers: [
              { row: 0, at: 2, label: 'front', tone: 'blue' },
              { row: 1, at: 3, label: 'max', tone: 'pink' },
            ],
            marks: [{ row: 1, from: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'max()', tone: 'blue' },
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
        'Six calls gave answers: max 3, dequeue 3, max 2, max 5, dequeue 1, max 5.',
        'Every max() was one look at the helper’s front — never a walk down the line.',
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
            hint: 'Pink: max() answers, read off the helper’s front. Blue: kids served.',
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, to: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'max()', value: '4 calls', tone: 'pink' },
              { label: 'dequeue()', value: '2 calls', tone: 'blue' },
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
        'queue is the real line. maxDQ is the helper: biggest at the front, smaller towards the back.',
      ],
      note: 'The for loop in Enqueue is the “drop smaller kids at the back” move.',
      scene: {
        kind: 'code',
        code: 'type QueueWithMax struct {\n\tqueue []int\n\tmaxDQ []int\n}\n\nfunc (q *QueueWithMax) Enqueue(val int) {\n\tq.queue = append(q.queue, val)\n\tfor len(q.maxDQ) > 0 && q.maxDQ[len(q.maxDQ)-1] < val {\n\t\tq.maxDQ = q.maxDQ[:len(q.maxDQ)-1]\n\t}\n\tq.maxDQ = append(q.maxDQ, val)\n}\n\nfunc (q *QueueWithMax) Dequeue() int {\n\tif len(q.queue) == 0 {\n\t\treturn 0\n\t}\n\tv := q.queue[0]\n\tq.queue = q.queue[1:]\n\tif len(q.maxDQ) > 0 && q.maxDQ[0] == v {\n\t\tq.maxDQ = q.maxDQ[1:]\n\t}\n\treturn v\n}\n\nfunc (q *QueueWithMax) Max() int {\n\tif len(q.maxDQ) == 0 {\n\t\treturn 0\n\t}\n\treturn q.maxDQ[0]\n}\n\nfunc implementQueueWithMax() *QueueWithMax {\n\treturn &QueueWithMax{}\n}\n',
        notes: [
          {
            match: 'queue []int',
            note: 'the real line',
            tone: 'blue',
            role: 'setup',
            why: 'Kids are served from the front in the order they joined.',
          },
          {
            match: 'maxDQ []int',
            note: 'the helper line',
            tone: 'green',
            role: 'setup',
            why: 'Only kids who could still be the max, biggest at the front.',
          },
          {
            match: 'q.queue = append(q.queue, val)',
            note: 'join the back of the line',
            tone: 'blue',
            role: 'push',
            why: 'The real line keeps every kid.',
          },
          {
            match: 'q.maxDQ[len(q.maxDQ)-1] < val',
            note: "smaller kid at the helper's back?",
            tone: 'orange',
            role: 'loop',
            why: 'A smaller kid ahead of the new one leaves first and is always beaten while in line.',
          },
          {
            match: 'q.maxDQ = q.maxDQ[:len(q.maxDQ)-1]',
            note: 'drop it: it can never win',
            tone: 'orange',
            role: 'pop',
            why: 'enqueue(2) drops the 1; enqueue(5) drops the 2.',
          },
          {
            match: 'q.maxDQ = append(q.maxDQ, val)',
            note: 'the new kid joins the helper',
            tone: 'green',
            role: 'push',
            why: 'It might be the max once everyone ahead has left.',
          },
          {
            match: 'if len(q.queue) == 0',
            note: 'nobody in line?',
            tone: 'red',
            role: 'guard',
            why: 'There is no front kid to serve.',
          },
          {
            match: 'return 0',
            note: 'empty line answers 0',
            tone: 'red',
            role: 'result',
            why: 'A safe answer instead of crashing.',
          },
          {
            match: 'v := q.queue[0]',
            note: 'the front kid',
            tone: 'blue',
            role: 'lookup',
            why: 'Remembered so the helper can check whether it held this kid.',
          },
          {
            match: 'q.queue = q.queue[1:]',
            note: 'serve the front kid',
            tone: 'blue',
            role: 'pop',
            why: 'dequeue() serves 3, later 1.',
          },
          {
            match: 'q.maxDQ[0] == v',
            note: "was it the helper's front too?",
            tone: 'purple',
            role: 'compare',
            why: 'If not, the served kid was dropped long ago — like the 1 when 5 is in front.',
          },
          {
            match: 'q.maxDQ = q.maxDQ[1:]',
            note: 'then it leaves the helper too',
            tone: 'purple',
            role: 'pop',
            why: "Serving 3 empties the helper's front, so 2 becomes the max.",
          },
          {
            match: 'return v',
            note: 'hand back the served kid',
            tone: 'blue',
            role: 'result',
            why: 'dequeue() answers 3, then 1.',
          },
          {
            match: 'if len(q.maxDQ) == 0',
            note: 'helper empty?',
            tone: 'red',
            role: 'guard',
            why: 'An empty line has no max.',
          },
          {
            match: 'return 0',
            note: 'no max: answer 0',
            tone: 'red',
            role: 'result',
            why: 'Same safe answer as an empty dequeue.',
          },
          {
            match: 'return q.maxDQ[0]',
            note: "max = the helper's front",
            tone: 'pink',
            role: 'result',
            why: 'One look, no walk: 3, then 2, then 5, then 5.',
          },
          {
            match: 'return &QueueWithMax{}',
            note: 'a fresh, empty machine',
            tone: 'teal',
            role: 'result',
            why: 'Both lines start empty.',
          },
        ],
        cost: {
          time: 'each kid enters and leaves the helper once → O(1) average',
          space: 'the line plus the helper → O(n)',
        },
      },
    },
  ],
};

export default spec;
