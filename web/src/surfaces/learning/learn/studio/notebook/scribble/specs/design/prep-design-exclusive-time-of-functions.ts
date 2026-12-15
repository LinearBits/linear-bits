import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example, from the catalog solution: n = 3, logs
 *   0:start:0  1:start:2  1:end:3  2:start:4  2:end:4  0:end:5  → [3, 2, 1].
 * After each log (pays · result · stack · prev):
 *   none · [0 0 0] · [0] · 0      job 0 +2 · [2 0 0] · [0 1] · 2
 *   job 1 +2 · [2 2 0] · [0] · 4  job 0 +0 · [2 2 0] · [0 2] · 4
 *   job 2 +1 · [2 2 1] · [0] · 5  job 0 +1 · [3 2 1] · [] · 6
 * Story: job 0 = cake (pink), job 1 = frosting (blue), job 2 = chocolate (orange).
 * The hands row (index = tick) shows which job got paid for each tick.
 */

type Job = 0 | 1 | 2;
const COLOUR = { 0: 'pink', 1: 'blue', 2: 'orange' } as const;
const _ = '';

const kitchen: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'hands', values: [_, _, _, _, _, _] },
    { label: 'time', values: [0, 0, 0] },
  ],
};

/** Colour every paid tick (row 0) and every job box (row 1) in its job's colour. */
function paid(ticks: (Job | null)[]): NonNullable<ArrayFrame['marks']> {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  ticks.forEach((job, tick) => {
    if (job !== null) marks.push({ row: 0, from: tick, tone: COLOUR[job], style: 'fill' });
  });
  ([0, 1, 2] as const).forEach((job) =>
    marks.push({ row: 1, from: job, tone: COLOUR[job], style: 'fill' }),
  );
  return marks;
}

const at = (t: number, prev: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at: t, label: 't', tone: 'green' },
  { row: 0, at: prev, label: 'prev', tone: 'purple' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-exclusive-time-of-functions',
  title: 'How Exclusive Time works',
  kicker: 'One chef, one pair of hands, a kitchen timer, and a pile of plates',
  steps: [
    {
      id: 'story',
      label: 'One pair of hands',
      title: 'One chef, three jobs',
      tone: 'teal',
      body: [
        'Chef Sam has only **one pair of hands**. A kitchen timer ticks 0, 1, 2, 3, 4, 5. Sam starts the [[pink|cake (job 0)]] at tick 0.',
        'Halfway, the cake recipe says “make [[blue|frosting (job 1)]]”, and later “melt [[orange|chocolate (job 2)]]”. The cake waits while Sam does each one.',
      ],
      note: 'How many ticks did Sam’s hands really spend on each job? That is its **exclusive time**.',
      scene: {
        kind: 'story',
        headline: 'Who got Sam’s hands, and for how long?',
        props: [
          { icon: 'person', label: 'Chef Sam', sub: 'one pair of hands', tone: 'teal' },
          { icon: 'clock', label: 'Timer', sub: 'ticks 0 to 5', tone: 'purple', badge: '6' },
          { icon: 'scroll', label: 'Log book', sub: '6 lines', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'writes', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Only the log book is given. Work out the ticks from it.',
      },
    },
    {
      id: 'log-lines',
      label: 'The log book',
      title: 'Start lines and end lines',
      tone: 'blue',
      body: [
        'The machine has one button: [[purple|exclusiveTime(n, logs)]]. It gets n jobs and the log book, in time order, and answers each job’s ticks.',
        'A line like 1:start:2 means job 1 begins at the **start** of tick 2. A line like 1:end:3 means job 1 stops at the **end** of tick 3 — tick 3 counts!',
      ],
      note: 'Our log: 0:start:0, 1:start:2, 1:end:3, 2:start:4, 2:end:4, 0:end:5.',
      scene: {
        kind: 'cards',
        headline: 'Each log line is job : start or end : tick',
        cards: [
          {
            title: 'id:start:t',
            lines: ['1:start:2', 'job 1 begins at', 'the START of tick 2'],
            tone: 'green',
            icon: 'flag',
          },
          {
            title: 'id:end:t',
            lines: ['1:end:3', 'job 1 stops at', 'the END of tick 3'],
            tone: 'red',
            icon: 'clock',
          },
        ],
        footer: 'So job 1 worked ticks 2 and 3: two ticks.',
      },
    },
    {
      id: 'clock-on-off',
      label: 'Start to end?',
      title: 'From its start to its end?',
      tone: 'pink',
      body: [
        'Tempting idea: the cake started at tick 0 and ended at tick 5, so it took ticks 0 to 5 — six ticks.',
        'Wrong! During ticks 2–3 Sam’s hands made frosting, and during tick 4 they melted chocolate. Those ticks belong to the jobs **inside**, not to the cake.',
      ],
      note: 'Each tick belongs to exactly one job: whichever one is in Sam’s hands.',
      scene: {
        kind: 'cards',
        headline: 'How long did the cake take?',
        cards: [
          {
            title: 'Start to end',
            lines: ['cake: ticks 0 to 5', '= 6 ticks', 'but 3 were not cake!'],
            value: '6 ✗',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Who holds it?',
            lines: ['each tick goes to', 'the job in the hands', 'cake: ticks 0, 1, 5'],
            value: '3 ✓',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'We need to know which job is in the hands right now.',
      },
    },
    {
      id: 'plates',
      label: 'A pile of plates',
      title: 'The top plate is in Sam’s hands',
      tone: 'purple',
      body: [
        'Keep a **stack**: a pile of plates where you only put on or take off the top one. Each plate is a job. The **top plate** is the job in Sam’s hands.',
        'Also keep a bookmark, [[purple|prev]]: the first tick nobody has been paid for yet. Every log line pays the top job from prev up to now.',
      ],
      note: 'The job under the top plate is paused, waiting for the one above it to finish.',
      scene: {
        kind: 'cards',
        headline: 'Two kinds of log line, two rules',
        cards: [
          {
            title: 'start at t',
            lines: ['pay the top job', 't − prev ticks', 'new job on top, prev = t'],
            tone: 'green',
            icon: 'plates',
          },
          {
            title: 'end at t',
            lines: ['pay the top job', 't − prev + 1 ticks', 'take it off, prev = t + 1'],
            tone: 'red',
            icon: 'plates',
          },
        ],
        footer: 'Pay first, then change the pile.',
      },
    },
    {
      id: 'walk',
      label: 'Read the log book',
      title: 'Six log lines, one at a time',
      tone: 'green',
      body: [
        'Read the log lines in order. The [[purple|prev]] arrow is the bookmark; the [[green|t]] arrow is this line’s tick.',
        'The hands row is coloured as ticks get paid: [[pink|pink]] for cake, [[blue|blue]] for frosting, [[orange|orange]] for chocolate. The time row adds them up.',
      ],
      note: 'The shaded plate in the stack is the top: the job in Sam’s hands.',
      scene: {
        ...kitchen,
        headline: 'n = 3 jobs, ticks 0 to 5',
        frames: [
          {
            hint: '0:start:0 — the pile is empty, so nobody gets paid. Cake goes on the pile.',
            pointers: at(0, 0),
            marks: paid([null, null, null, null, null, null]),
            strip: { label: 'stack', items: ['0'] },
            board: [
              { label: 'log', value: '0:start:0', tone: 'green' },
              { label: 'pays', value: 'nobody' },
            ],
          },
          {
            hint: '1:start:2 — pay cake (the top) 2 − 0 = 2, for ticks 0–1. Frosting on top; prev = 2.',
            values: [
              ['0', '0', _, _, _, _],
              [2, 0, 0],
            ],
            pointers: at(2, 2),
            marks: [
              ...paid([0, 0, null, null, null, null]),
              { row: 0, from: 0, to: 1, tone: 'pink', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [
              { label: 'log', value: '1:start:2', tone: 'green' },
              { label: 'pays job 0', value: '2 − 0 = 2', tone: 'pink' },
            ],
          },
          {
            hint: '1:end:3 — frosting stops at the END of tick 3. Pay it 3 − 2 + 1 = 2. prev = 4.',
            values: [
              ['0', '0', '1', '1', _, _],
              [2, 2, 0],
            ],
            pointers: at(3, 4),
            marks: [
              ...paid([0, 0, 1, 1, null, null]),
              { row: 0, from: 2, to: 3, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [
              { label: 'log', value: '1:end:3', tone: 'red' },
              { label: 'pays job 1', value: '3 − 2 + 1 = 2', tone: 'blue' },
            ],
          },
          {
            hint: '2:start:4 — pay cake 4 − 4 = 0: no ticks since frosting ended. Chocolate on top.',
            pointers: at(4, 4),
            marks: paid([0, 0, 1, 1, null, null]),
            strip: { label: 'stack', items: ['0', '2'] },
            board: [
              { label: 'log', value: '2:start:4', tone: 'green' },
              { label: 'pays job 0', value: '4 − 4 = 0', tone: 'pink' },
            ],
          },
          {
            hint: '2:end:4 — chocolate used all of tick 4: 4 − 4 + 1 = 1. Off the pile; prev = 5.',
            values: [
              ['0', '0', '1', '1', '2', _],
              [2, 2, 1],
            ],
            pointers: at(4, 5),
            marks: [
              ...paid([0, 0, 1, 1, 2, null]),
              { row: 0, from: 4, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [
              { label: 'log', value: '2:end:4', tone: 'red' },
              { label: 'pays job 2', value: '4 − 4 + 1 = 1', tone: 'orange' },
            ],
          },
          {
            hint: '0:end:5 — cake is back on top. Pay it 5 − 5 + 1 = 1 for tick 5. The pile is empty.',
            values: [
              ['0', '0', '1', '1', '2', '0'],
              [3, 2, 1],
            ],
            pointers: at(5, 6),
            marks: [
              ...paid([0, 0, 1, 1, 2, 0]),
              { row: 0, from: 5, tone: 'pink', style: 'bracket' },
            ],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'log', value: '0:end:5', tone: 'red' },
              { label: 'pays job 0', value: '5 − 5 + 1 = 1', tone: 'pink' },
            ],
            say: { text: 'cake 3, frosting 2, chocolate 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'plus-one',
      label: 'Why the + 1?',
      title: 'Start and end on the same tick',
      tone: 'orange',
      body: [
        'Chocolate has 2:start:4 and 2:end:4. Plain subtraction says 4 − 4 = 0 ticks — but Sam really melted chocolate for one whole tick.',
        'A start means the **start** of its tick. An end means the **end** of its tick. So an end line always adds one more: the tick it ends in.',
      ],
      note: 'After an end at t, tick t is used up — so the bookmark jumps to prev = t + 1.',
      scene: {
        kind: 'array',
        headline: 'Chocolate: 2:start:4, then 2:end:4',
        rows: [{ label: 'hands', values: ['0', '0', '1', '1', '2', '0'] }],
        frames: [
          {
            hint: '2:start:4 — chocolate begins as tick 4 begins.',
            pointers: [{ at: 4, label: 'start', tone: 'green' }],
            marks: [{ from: 4, tone: 'orange', style: 'fill' }],
            board: [{ label: 'start', value: 'tick 4 begins', tone: 'green' }],
          },
          {
            hint: '2:end:4 — chocolate stops as tick 4 ends. It used the whole of tick 4.',
            pointers: [{ at: 4, label: 'end', tone: 'red' }],
            marks: [{ from: 4, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'end − start', value: '4 − 4 = 0 ✗', tone: 'red' },
              { label: 'with + 1', value: '4 − 4 + 1 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'Tick 4 is used up, so the first unpaid tick is 5: prev = 4 + 1 = 5.',
            pointers: [{ at: 5, label: 'prev', tone: 'purple' }],
            marks: [{ from: 4, tone: 'orange', style: 'done' }],
            board: [{ label: 'prev', value: '4 + 1 = 5', tone: 'purple' }],
            say: { text: 'an end line pays for its own tick too', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Cake 3, frosting 2, chocolate 1',
      tone: 'pink',
      body: [
        'The answer is the time row: [[pink|3]], [[blue|2]], [[orange|1]]. Count the colours in the hands row and you get the same numbers.',
        'Together they make 6 ticks — exactly ticks 0 to 5. Every tick was paid once, to one job.',
      ],
      note: 'Answer: [3, 2, 1].',
      scene: {
        ...kitchen,
        headline: 'exclusiveTime(3, logs) = [3, 2, 1]',
        frames: [
          {
            hint: '3 pink ticks for cake, 2 blue for frosting, 1 orange for chocolate.',
            values: [
              ['0', '0', '1', '1', '2', '0'],
              [3, 2, 1],
            ],
            fresh: true,
            marks: paid([0, 0, 1, 1, 2, 0]),
            board: [
              { label: 'job 0', value: '3 ticks', tone: 'pink' },
              { label: 'job 1', value: '2 ticks', tone: 'blue' },
              { label: 'job 2', value: '1 tick', tone: 'orange' },
              { label: 'total', value: '6' },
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
        'res is the time row, stack is the pile of plates (job numbers), and prev is the bookmark. Each log line is cut at its colons into id, start or end, and the tick.',
      ],
      note: 'The hands row was only for our eyes — the code never stores it.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\nfunc exclusiveTime(n int, logs []string) []int {\n\tres := make([]int, n)\n\tvar stack []int\n\tprev := 0\n\tfor _, log := range logs {\n\t\tparts := strings.Split(log, ":")\n\t\tid, _ := strconv.Atoi(parts[0])\n\t\tts, _ := strconv.Atoi(parts[2])\n\t\tif parts[1] == "start" {\n\t\t\tif len(stack) > 0 {\n\t\t\t\tres[stack[len(stack)-1]] += ts - prev\n\t\t\t}\n\t\t\tstack = append(stack, id)\n\t\t\tprev = ts\n\t\t} else {\n\t\t\tres[stack[len(stack)-1]] += ts - prev + 1\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tprev = ts + 1\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'res := make([]int, n)',
            note: 'the time row: one box per job',
            tone: 'pink',
            role: 'setup',
            why: 'Each job’s own ticks pile up in its box: cake, frosting, chocolate.',
          },
          {
            match: 'var stack []int',
            note: 'the pile of plates (job numbers)',
            tone: 'yellow',
            role: 'setup',
            why: 'The job on top is the one in Sam’s hands; jobs below are paused, waiting.',
          },
          {
            match: 'prev := 0',
            note: 'bookmark: first tick not paid yet',
            tone: 'purple',
            role: 'setup',
            why: 'Paying from prev means no tick is ever paid twice or forgotten.',
          },
          {
            match: 'for _, log := range logs {',
            note: 'one log line at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Logs are in time order, so one pass is enough.',
          },
          {
            match: 'parts := strings.Split(log, ":")',
            note: 'cut “1:start:2” at the colons',
            tone: 'blue',
            role: 'setup',
            why: 'Each line holds three facts: which job, start or end, and the tick.',
          },
          {
            match: 'id, _ := strconv.Atoi(parts[0])',
            note: 'which job',
            tone: 'blue',
            role: 'setup',
            why: 'The job number picks the box in the time row.',
          },
          {
            match: 'ts, _ := strconv.Atoi(parts[2])',
            note: 'which tick',
            tone: 'blue',
            role: 'setup',
            why: 'The tick says how far the clock has run since the bookmark.',
          },
          {
            match: 'if parts[1] == "start" {',
            note: 'a start line?',
            tone: 'green',
            role: 'branch',
            why: 'A start happens at the beginning of a tick, an end at its end — they pay differently.',
          },
          {
            match: 'if len(stack) > 0 {',
            note: 'was someone in Sam’s hands?',
            tone: 'green',
            role: 'guard',
            why: 'The very first start has nobody to pay yet.',
          },
          {
            match: 'res[stack[len(stack)-1]] += ts - prev',
            note: 'pay the top job: ticks prev to t − 1',
            tone: 'green',
            role: 'update',
            why: 'Frosting starting at 2 pays cake 2 − 0 = 2 ticks before it is paused.',
          },
          {
            match: 'stack = append(stack, id)',
            note: 'new job on top of the pile',
            tone: 'green',
            role: 'push',
            why: 'The new job is now in Sam’s hands.',
          },
          {
            match: 'prev = ts',
            note: 'tick t is not paid yet',
            tone: 'purple',
            role: 'update',
            why: 'The new job owns tick t onward, so the bookmark moves to t.',
          },
          {
            match: 'res[stack[len(stack)-1]] += ts - prev + 1',
            note: '+ 1: an end uses all of tick t',
            tone: 'red',
            role: 'update',
            why: 'Chocolate starts and ends on tick 4 but still used it: 4 − 4 + 1 = 1.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'take the finished job off',
            tone: 'red',
            role: 'pop',
            why: 'The job below it, like cake, goes back into Sam’s hands.',
          },
          {
            match: 'prev = ts + 1',
            note: 'tick t is used up: next is t + 1',
            tone: 'purple',
            role: 'update',
            why: 'Tick t is already paid, so the next job starts paying from t + 1.',
          },
          {
            match: 'return res',
            note: 'every job’s own time',
            tone: 'pink',
            role: 'result',
            why: 'Cake 3, frosting 2, chocolate 1: [3, 2, 1].',
          },
        ],
        cost: {
          time: 'a few steps per log line → O(number of logs)',
          space: 'n time boxes + a pile of jobs: O(n + logs)',
        },
      },
    },
  ],
};

export default spec;
