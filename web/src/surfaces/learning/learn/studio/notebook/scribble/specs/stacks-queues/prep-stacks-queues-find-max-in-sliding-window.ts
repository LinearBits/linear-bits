import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: nums = [7, 2, 4, 3, 1, 5], k = 3 → [7, 4, 4, 5].
 *
 * Instrumented trace of the catalog solution (deque of indices, front first):
 *   i=0 x=7 push → dq [0]
 *   i=1 x=2 tail 7 > 2 stays, push → dq [0, 1]
 *   i=2 x=4 pop 1 (2 ≤ 4), push → dq [0, 2]; window full → res [7]
 *   i=3 x=3 push → dq [0, 2, 3]; front 0 ≤ 3−3 → drop → dq [2, 3]; res [7, 4]
 *   i=4 x=1 push → dq [2, 3, 4]; res [7, 4, 4]
 *   i=5 x=5 pop 4, 3, 2 (1, 3, 4 ≤ 5), push → dq [5]; res [7, 4, 4, 5]
 */

const hills = [7, 2, 4, 3, 1, 5];
const res = (...values: SpecCell[]): SpecCell[] => [...values, '', '', '', ''].slice(0, 4);

const twoRows = (answers: SpecCell[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 'nums', values: hills },
    { label: 'res', values: answers, showIndex: false },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-find-max-in-sliding-window',
  title: 'How Max in Sliding Window works',
  kicker: 'A train window shows three hills at a time: which one is tallest?',
  steps: [
    {
      id: 'story',
      label: 'The train window',
      title: 'The tallest hill in the window',
      tone: 'teal',
      body: [
        'You ride a train past six hills with heights 7, 2, 4, 3, 1, 5. The window shows [[teal|3 hills]] at a time and slides one hill to the right at each stop.',
        'At every stop, write down the **tallest** hill you can see.',
      ],
      note: 'k = 3 hills per window, so there are 6 − 3 + 1 = 4 stops.',
      scene: {
        kind: 'story',
        headline: 'Tallest of every 3 hills in a row?',
        props: [
          { icon: 'mountain', label: 'Hill heights', sub: '7 2 4 3 1 5', tone: 'green' },
          { icon: 'camera', label: 'Window of 3', sub: 'slides right', tone: 'blue' },
          { icon: 'trophy', label: 'Tallest in view', sub: 'at each stop', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'max', tone: 'faint', dashed: true },
        ],
        footer: 'The answer is one number per stop, left to right.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Look again, or keep contenders?',
      tone: 'pink',
      body: [
        'The obvious way: at each stop, look at all 3 hills and pick the tallest. But neighbouring windows share 2 of their 3 hills, so you keep looking at the same hills again.',
        'The smart way: keep a short line of [[purple|contenders]] — hills that could still be the tallest later.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find each window’s max',
        cards: [
          {
            title: 'Look at all k',
            lines: ['each window: look at', 'all 3 hills again', 'n × k looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Keep contenders',
            lines: ['drop smaller ones behind', 'drop the one that left', 'front = the tallest'],
            value: 'fast',
            tone: 'green',
            icon: 'camera',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'slow',
      label: 'Too many looks',
      title: 'Looking again adds up fast',
      tone: 'red',
      body: [
        'With n hills and a window of k, there are n − k + 1 stops, and each stop looks at k hills.',
        'For a long ride with a wide window that is [[red|millions]] of looks, most of them at hills you already saw.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Looks needed by the simple way',
        rows: [
          { left: '6 hills, k = 3', right: '4 windows × 3 = 12' },
          { left: '1,000, k = 100', right: '90,100 looks' },
          { left: '100k, k = 1000', right: '99 million looks' },
        ],
        mood: 'worried',
      },
    },
    {
      id: 'idea',
      label: 'Losers leave early',
      title: 'A smaller, older hill can never win',
      tone: 'orange',
      body: [
        'Keep a [[purple|deque]] — a line you can trim at both ends — of hill positions whose heights go **down** from front to back.',
        'When a new hill arrives, any hill at the back that is not taller can never be a window’s tallest again: the new one is taller and stays in view longer. Throw it out.',
      ],
      note: 'So the front of the line is always the tallest hill in view.',
      scene: {
        kind: 'array',
        headline: 'Height 4 arrives at i = 2',
        rows: [{ label: 'nums', values: hills }],
        frames: [
          {
            hint: 'The line holds positions 0 and 1 (heights 7 and 2). Now the 4 at i = 2 arrives.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'deque', items: ['0', '1'] },
          },
          {
            hint: 'The back is height 2, and 2 ≤ 4. Position 1 can never win again: pop it.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'deque', items: ['0'] },
            board: [{ label: 'pop', value: '2 ≤ 4', tone: 'red' }],
          },
          {
            hint: 'The back is now 7, which is taller than 4. Stop popping, and push position 2.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'deque', items: ['0', '2'] },
            say: { text: 'heights in the line: 7, 4 — going down', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Ride the train',
      title: 'Ride the train with the deque',
      tone: 'green',
      body: [
        'For each new hill: pop smaller-or-equal hills off the back, push the new one. If the front has slid **out** of the window, drop it. Once the window is full, the front is its max.',
        'Purple = in the line. The bracket = the window. Pink ring = the front, the max.',
      ],
      note: 'The line holds positions, so “out of the window” is easy to check: front ≤ i − k.',
      scene: {
        ...twoRows(res()),
        headline: 'Trim the back, trim the front, read the front',
        frames: [
          {
            hint: 'Start: the line is empty and no window is full yet.',
            strip: { label: 'deque', items: [] },
          },
          {
            hint: 'i = 0, height 7: nothing to pop. Push 0.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'deque', items: ['0'] },
          },
          {
            hint: 'i = 1, height 2: the back is 7, taller. Push 1 behind it.',
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 0, to: 1, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'deque', items: ['0', '1'] },
          },
          {
            hint: 'i = 2, height 4: the back is 2 ≤ 4. Pop 1.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'deque', items: ['0'] },
            board: [{ label: 'pop', value: '2 ≤ 4', tone: 'red' }],
          },
          {
            hint: 'Push 2. The window 0–2 is full: the front is 0, so its max is 7.',
            values: [hills, res(7)],
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'purple', style: 'fill' },
              { from: 0, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['0', '2'] },
            board: [{ label: 'front', value: 'nums[0] = 7', tone: 'pink' }],
          },
          {
            hint: 'i = 3, height 3: the back is 4, taller. Push 3. But the front, 0, is ≤ 3 − 3 = 0.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'fill' },
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 2, to: 3, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'deque', items: ['0', '2', '3'] },
            board: [{ label: 'front', value: '0 ≤ 3 − 3: gone', tone: 'orange' }],
          },
          {
            hint: 'Hill 0 has slid out of the window: drop it. The new front is 2, so the max is 4.',
            values: [hills, res(7, 4)],
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'cross' },
              { from: 2, to: 3, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['2', '3'] },
            board: [{ label: 'front', value: 'nums[2] = 4', tone: 'pink' }],
          },
          {
            hint: 'i = 4, height 1: the back is 3, taller. Push 4. Front 2 is still in view: max 4.',
            values: [hills, res(7, 4, 4)],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 2, to: 4, tone: 'blue', style: 'bracket' },
              { from: 2, to: 4, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['2', '3', '4'] },
            board: [{ label: 'front', value: 'nums[2] = 4', tone: 'pink' }],
          },
          {
            hint: 'i = 5, height 5: pop 4, 3 and 2 (heights 1, 3, 4 are all ≤ 5). The line is empty.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 2, to: 4, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'deque', items: [] },
            board: [{ label: 'pop', value: '1, 3, 4 ≤ 5', tone: 'red' }],
          },
          {
            hint: 'Push 5. It is the front, so the last window’s max is 5.',
            values: [hills, res(7, 4, 4, 5)],
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 5, tone: 'purple', style: 'fill' },
              { from: 5, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'deque', items: ['5'] },
            board: [{ label: 'front', value: 'nums[5] = 5', tone: 'pink' }],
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
        'The four stops give [[pink|7, 4, 4, 5]].',
        'Hill 2 (height 4) was the tallest for two stops in a row, and nobody had to look at it twice.',
      ],
      note: 'Answer: [7, 4, 4, 5].',
      scene: {
        ...twoRows(res(7, 4, 4, 5)),
        headline: 'Each answer came from the front of the line',
        frames: [
          {
            hint: 'res[0] is hill 0, res[1] and res[2] are hill 2, res[3] is hill 5.',
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 5, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'pink' },
              { from: [0, 2], to: [1, 1], tone: 'pink' },
              { from: [0, 2], to: [1, 2], tone: 'pink' },
              { from: [0, 5], to: [1, 3], tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '[7, 4, 4, 5]', tone: 'pink' }],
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
        'dq is the line of contenders (positions). The inner for loop trims the back, the if trims the front, and once i reaches k − 1 every step writes one answer.',
      ],
      note: 'Only one hill leaves the window per step, so one front check is enough.',
      scene: {
        kind: 'code',
        code: 'func findMaxInSlidingWindow(nums []int, k int) []int {\n\tif k == 0 || len(nums) == 0 {\n\t\treturn nil\n\t}\n\tvar dq []int\n\tvar res []int\n\tfor i, x := range nums {\n\t\tfor len(dq) > 0 && nums[dq[len(dq)-1]] <= x {\n\t\t\tdq = dq[:len(dq)-1]\n\t\t}\n\t\tdq = append(dq, i)\n\t\tif dq[0] <= i-k {\n\t\t\tdq = dq[1:]\n\t\t}\n\t\tif i >= k-1 {\n\t\t\tres = append(res, nums[dq[0]])\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'if k == 0 || len(nums) == 0',
            note: 'nothing to slide over',
            tone: 'teal',
            role: 'guard',
            why: 'No hills or no window means no stops to report.',
          },
          {
            match: 'return nil',
            note: 'no answers',
            tone: 'teal',
            role: 'result',
            why: 'An empty list of maxima.',
          },
          {
            match: 'var dq []int',
            note: 'the line of contenders (positions)',
            tone: 'purple',
            role: 'setup',
            why: 'Positions, not heights, so we can tell when a hill slides out of view.',
          },
          {
            match: 'var res []int',
            note: 'tallest hill at each stop',
            tone: 'pink',
            role: 'setup',
            why: 'One answer per full window: 4 stops.',
          },
          {
            match: 'for i, x := range nums',
            note: 'the train reaches the next hill',
            tone: 'teal',
            role: 'loop',
            why: 'Each hill joins and leaves the line at most once, so the ride is O(n).',
          },
          {
            match: 'nums[dq[len(dq)-1]] <= x',
            note: 'back not taller than the new hill? pop',
            tone: 'red',
            role: 'loop',
            why: 'A smaller, older hill can never win again — the new one is taller and stays in view longer.',
          },
          {
            match: 'dq = dq[:len(dq)-1]',
            note: 'throw the loser out',
            tone: 'red',
            role: 'pop',
            why: 'At hill 5, the 1, 3 and 4 are all popped.',
          },
          {
            match: 'dq = append(dq, i)',
            note: 'the new hill joins at the back',
            tone: 'purple',
            role: 'push',
            why: 'The line stays tallest-first from front to back.',
          },
          {
            match: 'if dq[0] <= i-k',
            note: 'front slid out of the window? drop',
            tone: 'orange',
            role: 'guard',
            why: 'At i = 3 the 7 (position 0) leaves the window of 3.',
          },
          {
            match: 'dq = dq[1:]',
            note: 'drop the front',
            tone: 'orange',
            role: 'pop',
            why: 'Only the front can be out of view — it is the oldest in the line.',
          },
          {
            match: 'if i >= k-1',
            note: 'window full: the front is its max',
            tone: 'pink',
            role: 'guard',
            why: "The first 2 hills don't fill a window of 3 yet.",
          },
          {
            match: 'res = append(res, nums[dq[0]])',
            note: 'write down nums[front]',
            tone: 'pink',
            role: 'push',
            why: 'The front is the tallest in view: 7, 4, 4, 5.',
          },
          {
            match: 'return res',
            note: '7, 4, 4, 5',
            tone: 'pink',
            role: 'result',
            why: 'One tallest hill per stop.',
          },
        ],
        cost: {
          time: 'each position pushed once, popped once → O(n)',
          space: 'the line holds about k positions → O(k)',
        },
      },
    },
  ],
};

export default spec;
