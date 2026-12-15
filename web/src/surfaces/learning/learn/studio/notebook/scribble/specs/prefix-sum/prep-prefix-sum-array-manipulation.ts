import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 5, queries [1, 2, 100], [2, 5, 100], [3, 4, 100] → 200.
 * Trace from the catalog solution (diff has n + 2 = 7 boxes, 0..6):
 *   q [1,2,100] → diff [0, 100, 0, -100, 0, 0, 0]
 *   q [2,5,100] → diff [0, 100, 100, -100, 0, 0, -100]
 *   q [3,4,100] → diff [0, 100, 100, 0, 0, -100, -100]
 *   sweep i = 1..5: cur 100, 200, 200, 200, 100; res 100, 200, 200, 200, 200 → 200.
 * The array itself would be [100, 200, 200, 200, 100].
 */

const zero = [0, 0, 0, 0, 0, 0, 0];
const d1 = [0, 100, 0, -100, 0, 0, 0];
const d2 = [0, 100, 100, -100, 0, 0, -100];
const d3 = [0, 100, 100, 0, 0, -100, -100];
const none = ['', '', '', '', '', '', ''];
const jars = (upTo: number, run: number[]) =>
  none.map((_, i) => (i >= 1 && i <= upTo ? run[i - 1]! : ''));
const run3 = [100, 200, 200, 200, 100];

const spec: ScribbleSpec = {
  itemId: 'prep-prefix-sum-array-manipulation',
  title: 'How Array Manipulation works',
  kicker: 'Five jars, three helpers with buckets of marbles, and two chalk marks per helper',
  steps: [
    {
      id: 'story',
      label: 'The marble jars',
      title: 'Which jar ends up fullest?',
      tone: 'teal',
      body: [
        'Five empty jars stand in a row, numbered 1 to 5. Three helpers come by. Each one drops the same number of marbles into **every** jar in a range.',
        'Helper 1: jars 1–2, 100 each. Helper 2: jars 2–5, 100 each. Helper 3: jars 3–4, 100 each. How many marbles are in the [[pink|fullest jar]]?',
      ],
      note: 'Big inputs can have millions of jars and thousands of helpers, so pouring into each jar one by one is far too slow.',
      scene: {
        kind: 'story',
        headline: 'Three helpers, five jars',
        props: [
          { icon: 'bottle', label: 'Five jars', sub: 'numbered 1 to 5', tone: 'blue', badge: '5' },
          {
            icon: 'person',
            label: 'Three helpers',
            sub: 'a range + marbles',
            tone: 'orange',
            badge: '3',
          },
          { icon: 'trophy', label: 'Fullest jar', sub: 'how many marbles?', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'pour', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: '[1,2,100]  [2,5,100]  [3,4,100]',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to pour',
      title: 'Pour into every jar?',
      tone: 'pink',
      body: [
        'The obvious way: each helper walks along the range and drops marbles in every jar. A wide range means a long walk, and every helper walks again.',
        'The smart way: each helper only makes [[orange|two chalk marks]], one where the pouring starts and one just after it stops. Count everything at the end in one walk.',
      ],
      note: 'Helpers × jars pours versus helpers × 2 marks + one walk along the jars.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to apply the helpers',
        cards: [
          {
            title: 'Pour every jar',
            lines: [
              'each helper walks its range',
              'thousands × millions of jars',
              'way too many pours',
            ],
            value: 'slow',
            tone: 'red',
            icon: 'bottle',
          },
          {
            title: 'Two chalk marks',
            lines: ['+k where it starts', '−k just after it ends', 'one walk adds them up'],
            value: 'fast',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Two marks per helper',
      title: 'A start mark and a stop mark',
      tone: 'orange',
      body: [
        'Write a [[green|+100]] under jar 1, where helper 1 starts, and a [[red|−100]] under jar 3, just after the range ends.',
        'Now walk left to right adding up the marks. The running total is 100 at jars 1 and 2, and drops back to 0 from jar 3 on: exactly helper 1’s marbles.',
      ],
      note: 'The diff list has two extra boxes: box 0 is never used, and box 6 catches a stop mark for a range that ends at jar 5.',
      scene: {
        kind: 'array',
        headline: 'diff: +k at a, −k at b + 1',
        rows: [
          { label: 'diff', values: zero },
          { label: 'jar', values: none, showIndex: false },
        ],
        frames: [
          { hint: 'An empty diff list, boxes 0 to 6. The jars are boxes 1 to 5.' },
          {
            hint: 'Helper 1 (jars 1–2, 100): +100 at box 1, −100 at box 2 + 1 = 3.',
            values: [d1, none],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Walk and add: 100, 100, then −100 brings it back to 0, 0, 0.',
            values: [d1, jars(5, [100, 100, 0, 0, 0])],
            marks: [
              { row: 1, from: 1, to: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 1, to: 3, tone: 'orange', style: 'bracket' },
            ],
            say: { text: 'only jars 1 and 2 got the marbles ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'marks',
      label: 'All three helpers',
      title: 'Every helper makes two marks',
      tone: 'blue',
      body: [
        'Each helper adds k at its first jar a and takes k away at b + 1. Marks in the same box simply add up.',
      ],
      note: 'Three helpers, six marks. However wide a range is, it still costs just two marks.',
      scene: {
        kind: 'array',
        headline: 'diff[a] += k, diff[b+1] −= k',
        rows: [{ label: 'diff', values: zero }],
        frames: [
          { hint: 'Start: all zeros.' },
          {
            hint: 'Helper 1 [1, 2, 100]: +100 at box 1, −100 at box 3.',
            values: [d1],
            marks: [
              { from: 1, tone: 'green', style: 'ring' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'helper', value: '[1, 2, 100]', tone: 'orange' }],
          },
          {
            hint: 'Helper 2 [2, 5, 100]: +100 at box 2, −100 at box 6 (the spare box).',
            values: [d2],
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { from: 6, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'helper', value: '[2, 5, 100]', tone: 'orange' }],
          },
          {
            hint: 'Helper 3 [3, 4, 100]: +100 at box 3 cancels the −100 there to 0. −100 at box 5.',
            values: [d3],
            marks: [
              { from: 3, tone: 'green', style: 'ring' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'helper', value: '[3, 4, 100]', tone: 'orange' }],
            say: { text: 'helper 1 stops where helper 3 starts', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'One walk',
      title: 'Walk the jars, keep a running total',
      tone: 'green',
      body: [
        'Walk jars 1 to 5. [[orange|cur]] adds each diff box: that is how many marbles the jar holds. [[pink|res]] remembers the biggest cur so far.',
      ],
      note: 'res only changes when cur is strictly bigger: 100 at jar 1, 200 at jar 2, then it just stays 200.',
      scene: {
        kind: 'array',
        headline: 'cur += diff[i], res = biggest cur',
        rows: [
          { label: 'diff', values: d3 },
          { label: 'jar', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: cur = 0, res = 0.',
            board: [
              { label: 'cur', value: '0', tone: 'orange' },
              { label: 'res', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Jar 1: cur = 0 + 100 = 100. Bigger than 0: res = 100.',
            values: [d3, jars(1, run3)],
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: '+100' }],
            board: [
              { label: 'cur', value: '100', tone: 'orange' },
              { label: 'res', value: '100', tone: 'pink' },
            ],
          },
          {
            hint: 'Jar 2: cur = 100 + 100 = 200. New best: res = 200.',
            values: [d3, jars(2, run3)],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: '+100' }],
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'cur', value: '200', tone: 'orange' },
              { label: 'res', value: '200', tone: 'pink' },
            ],
          },
          {
            hint: 'Jar 3: diff is 0, so cur stays 200. Not bigger: res stays 200.',
            values: [d3, jars(3, run3)],
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange', label: '+0' }],
            board: [
              { label: 'cur', value: '200', tone: 'orange' },
              { label: 'res', value: '200', tone: 'pink' },
            ],
          },
          {
            hint: 'Jar 4: diff 0 again, cur 200. res stays 200.',
            values: [d3, jars(4, run3)],
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 4], tone: 'orange', label: '+0' }],
            board: [
              { label: 'cur', value: '200', tone: 'orange' },
              { label: 'res', value: '200', tone: 'pink' },
            ],
          },
          {
            hint: 'Jar 5: −100, helper 3 has stopped. cur = 100. res stays 200. Done.',
            values: [d3, jars(5, run3)],
            pointers: [{ row: 0, at: 5, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 5], to: [1, 5], tone: 'red', label: '−100' }],
            board: [
              { label: 'cur', value: '100', tone: 'orange' },
              { label: 'res', value: '200', tone: 'pink' },
            ],
            say: { text: 'box 6 is never read: i stops at n = 5', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The fullest jars hold 200',
      tone: 'pink',
      body: [
        'The jars end up with 100, 200, 200, 200, 100 marbles. The fullest hold [[pink|200]]: jars 2, 3 and 4 each got marbles from two helpers.',
        'Six chalk marks and one walk of five jars: that is all the work it took.',
      ],
      note: 'Answer: 200. The code uses int64 because the totals can grow past what an int32 holds.',
      scene: {
        kind: 'array',
        headline: 'Jars: 100, 200, 200, 200, 100',
        display: 'bars',
        rows: [{ values: [0, 100, 200, 200, 200, 100, 0] }],
        frames: [
          {
            hint: 'Jars 2, 3 and 4 are tallest at 200 marbles.',
            marks: [
              { from: 2, to: 4, tone: 'pink', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '200', tone: 'pink' }],
            say: { text: 'boxes 0 and 6 are not jars, so they stay empty', tone: 'faint' },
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
        'diff is the row of chalk marks, two per query. The second loop is the walk: cur is the jar’s total, res the biggest one.',
      ],
      note: 'diff has n + 2 boxes so that diff[b+1] still fits when b = n.',
      scene: {
        kind: 'code',
        code: 'func arrayManipulation(n int32, queries [][]int32) int64 {\n\tdiff := make([]int64, n+2)\n\tfor _, q := range queries {\n\t\ta, b, k := q[0], q[1], int64(q[2])\n\t\tdiff[a] += k\n\t\tdiff[b+1] -= k\n\t}\n\tvar res, cur int64\n\tfor i := int32(1); i <= n; i++ {\n\t\tcur += diff[i]\n\t\tif cur > res {\n\t\t\tres = cur\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'diff := make',
            note: 'chalk-mark row, boxes 0..n+1',
            tone: 'orange',
            role: 'setup',
            why: 'A stop mark goes at b + 1, which can be n + 1, so the row needs n + 2 boxes.',
          },
          {
            match: 'for _, q := range queries',
            note: 'each helper in turn',
            tone: 'green',
            role: 'loop',
            why: 'Every helper makes just two marks, however wide its range.',
          },
          {
            match: 'a, b, k := q[0], q[1], int64(q[2])',
            note: 'first jar, last jar, marbles each',
            tone: 'green',
            role: 'setup',
            why: 'int64 because many big helpers can overflow a 32-bit total.',
          },
          {
            match: 'diff[a] += k',
            note: 'start mark: +k',
            tone: 'green',
            role: 'store',
            why: 'From jar a on, the running total carries k more marbles.',
          },
          {
            match: 'diff[b+1] -= k',
            note: 'stop mark just after the range: −k',
            tone: 'red',
            role: 'store',
            why: 'Cancels the k again right after jar b, so jars past the range stay untouched.',
          },
          {
            match: 'var res, cur int64',
            note: 'fullest jar so far; running total',
            tone: 'pink',
            role: 'setup',
            why: 'Both start at 0: empty jars.',
          },
          {
            match: 'for i := int32(1)',
            note: 'walk jars 1 to n',
            tone: 'blue',
            role: 'loop',
            why: 'One walk turns the marks into real jar counts.',
          },
          {
            match: 'cur += diff[i]',
            note: 'running total = this jar',
            tone: 'orange',
            role: 'update',
            why: 'All marks up to here add up to the marbles in jar i: 100, 200, 200, 200, 100.',
          },
          {
            match: 'if cur > res',
            note: 'fuller than any before?',
            tone: 'pink',
            role: 'compare',
            why: 'Only the biggest jar matters, so no jar count is stored.',
          },
          {
            match: 'res = cur',
            note: 'new fullest jar',
            tone: 'pink',
            role: 'update',
            why: 'res reaches 200 at jar 2 and stays there.',
          },
          {
            match: 'return res',
            note: 'the fullest jar',
            tone: 'pink',
            role: 'result',
            why: '200 marbles in jars 2, 3 and 4.',
          },
        ],
        cost: {
          time: 'two marks per query + one walk → O(n + m)',
          space: 'the diff row → O(n)',
        },
      },
    },
  ],
};

export default spec;
