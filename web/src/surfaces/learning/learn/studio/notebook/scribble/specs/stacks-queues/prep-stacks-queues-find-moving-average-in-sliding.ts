import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: size 3, then next(1) next(10) next(3) next(5) next(2)
 * → 1, 5.5, 4.666…, 6, 3.333….
 * Instrumented catalog solution (Python and Go agree):
 *   next(1)  queue [1]        sum 1   → 1
 *   next(10) queue [1 10]     sum 11  → 5.5
 *   next(3)  queue [1 10 3]   sum 14  → 4.666666666666667
 *   next(5)  1 leaves, queue [10 3 5]  sum 18 → 6
 *   next(2)  10 leaves, queue [3 5 2]  sum 10 → 3.3333333333333335
 */

const _ = '';
const scores = [1, 10, 3, 5, 2];

const streamRows: ArrayScene['rows'] = [{ label: 'scores', values: [_, _, _, _, _] }];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-find-moving-average-in-sliding',
  title: 'How Moving Average works',
  kicker: 'A scoreboard that only remembers the last three games',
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
        footer: 'One button: next(points). It answers right away.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to add',
      title: 'Add them all up, every game?',
      tone: 'pink',
      body: [
        'The obvious way: after each game, add up all the games in the window again and divide. With a window of 3 that is cheap, but with a window of 1,000 it is 1,000 adds per game.',
        'The smart way: keep a [[green|running sum]]. Add the new game, take away the game that fell out. Two moves, whatever the size.',
      ],
      note: 'The window slides by one game each time, so only two numbers change.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to get the average',
        cards: [
          {
            title: 'Add all again',
            lines: ['every game: add the', 'whole window again', 'size 1,000 → 1,000 adds'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Running sum',
            lines: ['add the new game', 'take away the old one', 'any size → 2 moves'],
            value: 'fast',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'slide',
      label: 'The window slides',
      title: 'One in, one out',
      tone: 'blue',
      body: [
        'Games 1, 10, 3 are in the window: sum 14. Then the 5 arrives. The window slides right: the [[green|5 comes in]] and the [[red|1 falls out]].',
        'New sum = 14 + 5 − 1 = 18. No need to look at the 10 or the 3 again.',
      ],
      note: 'The oldest game is always the one that falls out — first in, first out. That is a queue.',
      scene: {
        kind: 'array',
        headline: 'The window slides one game right',
        rows: [{ label: 'scores', values: scores }],
        frames: [
          {
            hint: 'The window holds games 0–2: 1 + 10 + 3 = 14.',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'sum', value: '14', tone: 'blue' }],
          },
          {
            hint: 'The 5 comes in, the 1 falls out: 14 + 5 − 1 = 18.',
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'sum', value: '14 + 5 − 1 = 18', tone: 'blue' }],
            say: { text: 'two moves, not three adds', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'early-games',
      label: 'The first games',
      title: 'Divide by what you have',
      tone: 'orange',
      body: [
        'After game one there is only one score. Dividing by 3 would say 1 ÷ 3 ≈ 0.33 — as if you had played two games scoring zero.',
        'So divide by [[orange|how many games are in the window]] right now: 1 ÷ 1 = 1. Once the window is full, that count stays 3.',
      ],
      note: 'In the code that count is len(m.dq), the length of the queue.',
      scene: {
        kind: 'cards',
        headline: 'After game one: score 1',
        cards: [
          {
            title: 'Divide by 3',
            lines: ['1 ÷ 3', 'counts games', 'that never happened'],
            value: '0.33',
            tone: 'red',
            icon: 'calendar',
          },
          {
            title: 'Divide by count',
            lines: ['1 ÷ 1', 'only the games', 'in the window'],
            value: '1',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press next()',
      title: 'Five games, five averages',
      tone: 'green',
      body: [
        'Each press of next(points) puts the score at the back of the [[blue|queue]] and adds it to the sum. If the queue grows past 3, the front game leaves and its points come off the sum.',
        'Then the board shows sum ÷ games in the queue.',
      ],
      note: 'The shaded item in the queue strip is its front — the next game to fall out.',
      scene: {
        kind: 'array',
        headline: 'Window size 3',
        rows: streamRows,
        frames: [
          {
            hint: 'next(1): 1 joins the queue. Sum 1, one game → 1 ÷ 1 = 1.',
            values: [[1, _, _, _, _]],
            pointers: [{ at: 0, label: 'new', tone: 'green' }],
            marks: [{ from: 0, to: 0, tone: 'blue', style: 'bracket' }],
            strip: { label: 'queue', items: ['1'] },
            board: [
              { label: 'call', value: 'next(1)', tone: 'green' },
              { label: 'gives', value: '1 ÷ 1 = 1', tone: 'pink' },
            ],
          },
          {
            hint: 'next(10): 10 joins. Sum 11, two games → 11 ÷ 2 = 5.5.',
            values: [[1, 10, _, _, _]],
            pointers: [{ at: 1, label: 'new', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            strip: { label: 'queue', items: ['1', '10'] },
            board: [
              { label: 'call', value: 'next(10)', tone: 'green' },
              { label: 'gives', value: '11 ÷ 2 = 5.5', tone: 'pink' },
            ],
          },
          {
            hint: 'next(3): 3 joins. The window is full now. Sum 14 → 14 ÷ 3 ≈ 4.67.',
            values: [[1, 10, 3, _, _]],
            pointers: [{ at: 2, label: 'new', tone: 'green' }],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            strip: { label: 'queue', items: ['1', '10', '3'] },
            board: [
              { label: 'call', value: 'next(3)', tone: 'green' },
              { label: 'gives', value: '14 ÷ 3 ≈ 4.67', tone: 'pink' },
            ],
          },
          {
            hint: 'next(5): 4 games is one too many. The front game, 1, leaves. 18 ÷ 3 = 6.',
            values: [[1, 10, 3, 5, _]],
            pointers: [{ at: 3, label: 'new', tone: 'green' }],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['10', '3', '5'] },
            board: [
              { label: 'call', value: 'next(5)', tone: 'green' },
              { label: 'gives', value: '18 ÷ 3 = 6', tone: 'pink' },
              { label: 'sum', value: '14 + 5 − 1 = 18', tone: 'blue' },
            ],
          },
          {
            hint: 'next(2): the front game, 10, leaves. Sum 18 + 2 − 10 = 10 → 10 ÷ 3 ≈ 3.33.',
            values: [[1, 10, 3, 5, 2]],
            pointers: [{ at: 4, label: 'new', tone: 'green' }],
            marks: [
              { from: 2, to: 4, tone: 'blue', style: 'bracket' },
              { from: 0, to: 1, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: ['3', '5', '2'] },
            board: [
              { label: 'call', value: 'next(2)', tone: 'green' },
              { label: 'gives', value: '10 ÷ 3 ≈ 3.33', tone: 'pink' },
              { label: 'sum', value: '18 + 2 − 10 = 10', tone: 'blue' },
            ],
            say: { text: 'the 10 left, so the average dropped', tone: 'orange' },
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
        'Five games, five averages: [[pink|1, 5.5, 4.67, 6, 3.33]] (4.67 and 3.33 are really 4.666… and 3.333…).',
        'The big 10 lifted the average for exactly three games, then fell out of the window.',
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
            hint: 'Games with the 10 in the window are shaded: averages 5.5, 4.67 and 6.',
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
        'dq is the queue of games in the window, sum is the running sum and winSize is 3. Next adds at the back and, when the queue is too long, takes the front off.',
      ],
      note: 'm.dq[1:] drops the front game; the sum forgets it on the line before.',
      scene: {
        kind: 'code',
        code: 'type MovingAverage struct {\n\twinSize int\n\tsum     float64\n\tdq      []int\n}\n\nfunc NewMovingAverage(size int) *MovingAverage {\n\treturn &MovingAverage{winSize: size}\n}\n\nfunc (m *MovingAverage) Next(val int) float64 {\n\tm.dq = append(m.dq, val)\n\tm.sum += float64(val)\n\tif len(m.dq) > m.winSize {\n\t\tm.sum -= float64(m.dq[0])\n\t\tm.dq = m.dq[1:]\n\t}\n\treturn m.sum / float64(len(m.dq))\n}\n\nfunc findMovingAverageInSliding(size int) *MovingAverage {\n\treturn NewMovingAverage(size)\n}\n',
        notes: [
          {
            match: 'winSize int',
            note: 'the window: last 3 games',
            tone: 'blue',
            role: 'setup',
            why: 'The board only ever averages this many recent games.',
          },
          {
            match: 'sum     float64',
            note: 'the running sum',
            tone: 'blue',
            role: 'setup',
            why: 'Keeping the sum means each game costs two moves, however big the window.',
          },
          {
            match: 'dq      []int',
            note: 'the queue of games in the window',
            tone: 'blue',
            role: 'setup',
            why: 'A queue, because the oldest game is always the one to leave.',
          },
          {
            match: 'return &MovingAverage{winSize: size}',
            note: 'a fresh board: no games yet',
            tone: 'teal',
            role: 'result',
            why: 'sum starts at 0 and the queue empty — only the window size is set.',
          },
          {
            match: 'm.dq = append(m.dq, val)',
            note: 'new game joins the back',
            tone: 'green',
            role: 'push',
            why: 'The newest game is the last to fall out.',
          },
          {
            match: 'm.sum += float64(val)',
            note: 'add its points',
            tone: 'green',
            role: 'update',
            why: 'One add instead of re-adding the whole window: 14 + 5 = 19 for a moment.',
          },
          {
            match: 'if len(m.dq) > m.winSize',
            note: 'one game too many?',
            tone: 'orange',
            role: 'guard',
            why: 'Only from the 4th game on does a game have to leave.',
          },
          {
            match: 'm.sum -= float64(m.dq[0])',
            note: 'take the oldest off the sum',
            tone: 'red',
            role: 'update',
            why: 'The 1 leaves: 19 − 1 = 18. The 10 and 3 are not re-added; the running sum already holds them.',
          },
          {
            match: 'm.dq = m.dq[1:]',
            note: 'and off the front of the queue',
            tone: 'red',
            role: 'pop',
            why: 'The window is back to 3 games.',
          },
          {
            match: 'return m.sum / float64(len(m.dq))',
            note: 'divide by the games we have',
            tone: 'pink',
            role: 'result',
            why: 'After game one there is 1 game, not 3, so the board shows 1, not 0.33.',
          },
          {
            match: 'return NewMovingAverage(size)',
            note: 'build the board',
            tone: 'teal',
            role: 'result',
            why: 'The catalog entry point just hands back a new machine.',
          },
        ],
        cost: {
          time: 'each next() does a few steps → O(1)',
          space: 'the queue holds at most size games → O(size)',
        },
      },
    },
  ],
};

export default spec;
