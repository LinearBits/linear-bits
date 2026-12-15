import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 3, logs
 *   0:start:0  1:start:2  1:end:3  2:start:4  2:end:4  0:end:5  → [3, 2, 1].
 * Nested duration frames, from the Go run (plate = {job, start, inner}):
 *   0:start:0 push {0,0,0}               1:start:2 push {1,2,0}
 *   1:end:3  pop {1,2,0}: whole 2, job 1 +2, cake inner 0 → 2
 *   2:start:4 push {2,4,0}
 *   2:end:4  pop {2,4,0}: whole 1, job 2 +1, cake inner 2 → 3
 *   0:end:5  pop {0,0,3}: whole 6, job 0 +3, pile empty.   result [3 2 1]
 * Story: job 0 = cake (pink), job 1 = frosting (blue), job 2 = chocolate (orange).
 * The hands row (index = tick) is only for our eyes: when a job ends, its own
 * ticks (the blank ones inside its span) get its number.
 */

const _ = '';

type Marks = NonNullable<ArrayFrame['marks']>;
type Pointers = NonNullable<ArrayFrame['pointers']>;

const kitchen = (inner: (number | string)[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 'hands', values: [_, _, _, _, _, _] },
    { label: 'inner', values: inner },
    { label: 'time', values: [0, 0, 0] },
  ],
});

/** Plates still on the pile: a ring on their start tick, their inner box shaded. */
const open = (plates: { job: 0 | 1 | 2; start: number }[]): Marks =>
  plates.flatMap(({ job, start }) => {
    const tone = (['pink', 'blue', 'orange'] as const)[job];
    return [
      { row: 0, from: start, tone, style: 'ring' as const },
      { row: 1, from: job, tone, style: 'fill' as const },
    ];
  });

const frosting: Marks = [{ row: 0, from: 2, to: 3, tone: 'blue', style: 'fill' }];
const chocolate: Marks = [{ row: 0, from: 4, tone: 'orange', style: 'fill' }];
const cakeOwn: Marks = [
  { row: 0, from: 0, to: 1, tone: 'pink', style: 'fill' },
  { row: 0, from: 5, tone: 'pink', style: 'fill' },
];
const gone = (...jobs: number[]): Marks =>
  jobs.map((job) => ({ row: 1, from: job, tone: 'faint' as const, style: 'cross' as const }));

const at = (t: number, start?: { at: number; tone: 'pink' | 'blue' | 'orange' }): Pointers => [
  { row: 0, at: t, label: 't', tone: 'green' },
  ...(start ? [{ row: 0, at: start.at, label: 'start', tone: start.tone }] : []),
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-exclusive-time-of-functions',
  solution: {
    approachId: 'nested-duration-frames',
    label: 'Nested duration frames',
    file: 'variants/nested-duration-frames.go',
  },
  title: 'Exclusive Time by whole minus inner',
  kicker: 'Each plate remembers when its job began and how long the jobs inside it took',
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
        footer: 'This time: a job’s whole span, minus the jobs inside it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pay as you go, or settle at the end?',
      tone: 'pink',
      body: [
        'The main way keeps a bookmark, prev, and every log line pays the job on top of the pile for the ticks since prev.',
        'This way pays nobody until a job **ends**. Its plate remembers when the job began and how many ticks the [[blue|jobs inside it]] used. At the end: [[pink|whole span − inner ticks]].',
      ],
      note: 'Same pile, same speed, same answer. The difference is what each plate carries.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to share out the ticks',
        cards: [
          {
            title: 'Pay as you go',
            lines: ['bookmark: prev', 'every line pays the top job', 'the main way'],
            value: 'O(M + n)',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Whole − inner',
            lines: ['plate: start + inner ticks', 'pay only at the end', 'no bookmark needed'],
            value: 'O(M + n)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow whole − inner. M = log lines, n = jobs.',
      },
    },
    {
      id: 'key-idea',
      label: 'Whole minus inner',
      title: 'The cake’s span, minus what ran inside',
      tone: 'orange',
      body: [
        'The cake started at tick 0 and ended at tick 5. Its **whole span** is 5 − 0 + 1 = 6 ticks. The + 1 is there because an end line finishes at the **end** of its tick.',
        'But [[blue|frosting]] and [[orange|chocolate]] ran inside that span. Take their ticks away and what is left is the cake’s own time.',
      ],
      note: 'A job inside only knows its **whole** span. That is fine: the plate below just adds it to its inner ticks.',
      scene: {
        kind: 'array',
        headline: 'Cake: 0:start:0 … 0:end:5',
        rows: [{ label: 'hands', values: [_, _, _, _, _, _] }],
        frames: [
          {
            hint: 'Cake’s whole span: ticks 0 to 5. That is 5 − 0 + 1 = 6 ticks.',
            pointers: [
              { at: 0, label: 'start', tone: 'pink' },
              { at: 5, label: 'end', tone: 'pink' },
            ],
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'bracket' }],
            board: [{ label: 'whole', value: '5 − 0 + 1 = 6', tone: 'pink' }],
          },
          {
            hint: 'Inside it, frosting used ticks 2–3 and chocolate used tick 4: 3 inner ticks.',
            values: [[_, _, '1', '1', '2', _]],
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'bracket' }, ...frosting, ...chocolate],
            board: [
              { label: 'whole', value: '6', tone: 'pink' },
              { label: 'inner', value: '2 + 1 = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'What is left is the cake’s own time: 6 − 3 = 3 ticks, which are ticks 0, 1 and 5.',
            values: [['0', '0', '1', '1', '2', '0']],
            marks: [...frosting, ...chocolate, ...cakeOwn],
            board: [
              { label: 'whole', value: '6', tone: 'pink' },
              { label: 'inner', value: '3', tone: 'blue' },
              { label: 'cake', value: '6 − 3 = 3', tone: 'pink' },
            ],
            say: { text: 'own time = whole span − inner ticks', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'plates',
      label: 'What a plate holds',
      title: 'Each plate carries two numbers',
      tone: 'purple',
      body: [
        'Keep a **stack**: a pile of plates where you only put on or take off the top one. Each plate is a job that has started but not ended. It notes its [[green|start tick]] and its [[blue|inner ticks]], which start at 0.',
        'When a job ends, its plate is on top. Work out its share, then hand its whole span to the plate **below**, because that job was waiting the whole time.',
      ],
      note: 'A start line pays nobody. Only end lines pay.',
      scene: {
        kind: 'cards',
        headline: 'Two kinds of log line, two rules',
        cards: [
          {
            title: 'start at t',
            lines: ['put a new plate on top', 'it notes: start = t', 'and inner = 0'],
            tone: 'green',
            icon: 'plates',
          },
          {
            title: 'end at t',
            lines: [
              'take the top plate off',
              'job gets whole − inner',
              'plate below: inner + whole',
            ],
            tone: 'red',
            icon: 'plates',
          },
        ],
        footer: 'whole = t − start + 1: the end tick counts too.',
      },
    },
    {
      id: 'up-close',
      label: 'One end line',
      title: 'Frosting ends: three small moves',
      tone: 'blue',
      body: [
        'Zoom in on 1:end:3. Frosting’s plate is on top: it started at tick 2, and nothing ran inside it.',
        'Watch the three moves: measure the [[blue|whole span]], pay [[blue|whole − inner]], then add the whole span to the [[pink|cake’s inner ticks]].',
      ],
      note: 'The cake does not know yet how long it will take. It only learns that 2 of its ticks were not its own.',
      scene: {
        ...kitchen([0, 0, _]),
        headline: 'Pile: cake, frosting on top',
        frames: [
          {
            hint: 'Before 1:end:3: frosting is on top (start 2, inner 0). Cake waits under it (start 0).',
            pointers: [{ row: 0, at: 2, label: 'start', tone: 'blue' }],
            marks: open([
              { job: 0, start: 0 },
              { job: 1, start: 2 },
            ]),
            board: [{ label: 'pile', value: '0, 1 (1 on top)' }],
          },
          {
            hint: '1:end:3 — take frosting off. It started at 2 and ends at 3: whole = 3 − 2 + 1 = 2.',
            pointers: at(3, { at: 2, tone: 'blue' }),
            marks: [
              ...open([{ job: 0, start: 0 }]),
              { row: 0, from: 2, to: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'pile', value: '0' },
              { label: 'whole', value: '3 − 2 + 1 = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Its inner is 0, so frosting keeps all 2 ticks: time of job 1 = 2 − 0 = 2.',
            values: [
              [_, _, '1', '1', _, _],
              [0, 0, _],
              [0, 2, 0],
            ],
            pointers: at(3),
            marks: [
              ...open([{ job: 0, start: 0 }]),
              ...frosting,
              { row: 2, from: 1, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'whole', value: '2', tone: 'blue' },
              { label: 'job 1 gets', value: '2 − 0 = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Those 2 ticks happened while the cake waited: the cake’s plate adds 2 to its inner.',
            values: [
              [_, _, '1', '1', _, _],
              [2, 0, _],
              [0, 2, 0],
            ],
            pointers: at(3),
            marks: [...open([{ job: 0, start: 0 }]), ...frosting, ...gone(1)],
            links: [{ from: [0, 3], to: [1, 0], tone: 'blue', label: '+ 2' }],
            board: [
              { label: 'pile', value: '0' },
              { label: 'cake inner', value: '0 + 2 = 2', tone: 'pink' },
            ],
            say: { text: 'measure, pay, pass the whole span down', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read the log book',
      title: 'Six log lines, one at a time',
      tone: 'green',
      body: [
        'Now all six lines. A ring on the hands row marks where each plate still on the pile started. The [[green|t]] arrow is this line’s tick.',
        'The inner row is each plate’s inner ticks, and the time row is the answer filling in. Only end lines change the time row.',
      ],
      note: 'A crossed-out inner box means that plate has left the pile.',
      scene: {
        ...kitchen([0, _, _]),
        headline: 'n = 3 jobs, ticks 0 to 5',
        frames: [
          {
            hint: '0:start:0 — cake’s plate goes on the pile: start 0, inner 0. Nobody is paid.',
            pointers: at(0, { at: 0, tone: 'pink' }),
            marks: open([{ job: 0, start: 0 }]),
            board: [{ label: 'pile', value: '0' }],
          },
          {
            hint: '1:start:2 — frosting’s plate goes on top: start 2, inner 0. Still nobody is paid.',
            values: [
              [_, _, _, _, _, _],
              [0, 0, _],
              [0, 0, 0],
            ],
            pointers: at(2, { at: 2, tone: 'blue' }),
            marks: open([
              { job: 0, start: 0 },
              { job: 1, start: 2 },
            ]),
            board: [{ label: 'pile', value: '0, 1 (1 on top)' }],
          },
          {
            hint: '1:end:3 — frosting off: whole 3 − 2 + 1 = 2, minus inner 0 → 2. Cake’s inner + 2.',
            values: [
              [_, _, '1', '1', _, _],
              [2, 0, _],
              [0, 2, 0],
            ],
            pointers: at(3, { at: 2, tone: 'blue' }),
            marks: [
              ...open([{ job: 0, start: 0 }]),
              ...frosting,
              { row: 0, from: 2, to: 3, tone: 'blue', style: 'bracket' },
              ...gone(1),
            ],
            links: [{ from: [0, 3], to: [1, 0], tone: 'blue', label: '+ 2' }],
            board: [
              { label: 'pile', value: '0' },
              { label: 'whole', value: '3 − 2 + 1 = 2', tone: 'blue' },
              { label: 'job 1 gets', value: '2 − 0 = 2', tone: 'blue' },
            ],
          },
          {
            hint: '2:start:4 — chocolate’s plate goes on top: start 4, inner 0. Cake waits again.',
            values: [
              [_, _, '1', '1', _, _],
              [2, 0, 0],
              [0, 2, 0],
            ],
            pointers: at(4, { at: 4, tone: 'orange' }),
            marks: [
              ...open([
                { job: 0, start: 0 },
                { job: 2, start: 4 },
              ]),
              ...frosting,
              ...gone(1),
            ],
            board: [{ label: 'pile', value: '0, 2 (2 on top)' }],
          },
          {
            hint: '2:end:4 — chocolate off: whole 4 − 4 + 1 = 1, minus inner 0 → 1. Cake’s inner + 1.',
            values: [
              [_, _, '1', '1', '2', _],
              [3, 0, 0],
              [0, 2, 1],
            ],
            pointers: at(4, { at: 4, tone: 'orange' }),
            marks: [
              ...open([{ job: 0, start: 0 }]),
              ...frosting,
              ...chocolate,
              { row: 0, from: 4, tone: 'orange', style: 'bracket' },
              ...gone(1, 2),
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'orange' }],
            board: [
              { label: 'pile', value: '0' },
              { label: 'whole', value: '4 − 4 + 1 = 1', tone: 'orange' },
              { label: 'job 2 gets', value: '1 − 0 = 1', tone: 'orange' },
            ],
          },
          {
            hint: '0:end:5 — cake off: whole 5 − 0 + 1 = 6, minus inner 3 → 3. The pile is empty.',
            values: [
              ['0', '0', '1', '1', '2', '0'],
              [3, 0, 0],
              [3, 2, 1],
            ],
            pointers: at(5, { at: 0, tone: 'pink' }),
            marks: [
              ...frosting,
              ...chocolate,
              ...cakeOwn,
              { row: 0, from: 0, to: 5, tone: 'pink', style: 'bracket' },
              ...gone(0, 1, 2),
            ],
            board: [
              { label: 'pile', value: 'empty' },
              { label: 'whole', value: '5 − 0 + 1 = 6', tone: 'pink' },
              { label: 'job 0 gets', value: '6 − 3 = 3', tone: 'pink' },
            ],
            say: { text: 'cake 3, frosting 2, chocolate 1', tone: 'green' },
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
        'The answer is the time row: [[pink|3]], [[blue|2]], [[orange|1]]. Each job was paid exactly once, when its end line came.',
        'Check the cake: whole span 6, inner ticks 2 + 1 = 3, so 6 − 3 = 3. Together the three make 6 ticks, exactly ticks 0 to 5.',
      ],
      note: 'Answer: [3, 2, 1] — the same as the main way.',
      scene: {
        ...kitchen([3, 0, 0]),
        headline: 'exclusiveTime(3, logs) = [3, 2, 1]',
        frames: [
          {
            hint: '3 pink ticks for cake, 2 blue for frosting, 1 orange for chocolate.',
            values: [
              ['0', '0', '1', '1', '2', '0'],
              [3, 0, 0],
              [3, 2, 1],
            ],
            fresh: true,
            marks: [
              ...frosting,
              ...chocolate,
              ...cakeOwn,
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 1, tone: 'blue', style: 'fill' },
              { row: 2, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'job 0', value: '6 − 3 = 3', tone: 'pink' },
              { label: 'job 1', value: '2 − 0 = 2', tone: 'blue' },
              { label: 'job 2', value: '1 − 0 = 1', tone: 'orange' },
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
        'A callFrame is one plate: the job’s id, its start tick, and childDuration, the inner ticks. result is the time row and stack is the pile.',
      ],
      note: 'Start lines only push a plate. All the paying happens on end lines.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n\t"strings"\n)\n\ntype callFrame struct {\n\tid            int\n\tstart         int\n\tchildDuration int\n}\n\nfunc exclusiveTime(n int, logs []string) []int {\n\tresult := make([]int, n)\n\tstack := make([]callFrame, 0)\n\tfor _, entry := range logs {\n\t\tparts := strings.Split(entry, ":")\n\t\tid, _ := strconv.Atoi(parts[0])\n\t\ttimestamp, _ := strconv.Atoi(parts[2])\n\t\tif parts[1] == "start" {\n\t\t\tstack = append(stack, callFrame{id: id, start: timestamp})\n\t\t\tcontinue\n\t\t}\n\t\tframe := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\ttotalDuration := timestamp - frame.start + 1\n\t\tresult[frame.id] += totalDuration - frame.childDuration\n\t\tif len(stack) > 0 {\n\t\t\tstack[len(stack)-1].childDuration += totalDuration\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'type callFrame struct {',
            note: 'a plate on the pile',
            tone: 'yellow',
            role: 'setup',
            why: 'Each plate settles its own job at the end, so it must carry what it needs: a start and inner ticks.',
          },
          {
            match: 'start         int',
            note: 'the tick the job began',
            tone: 'green',
            role: 'setup',
            why: "Knowing the start lets the end line measure the job's whole span in one subtraction.",
          },
          {
            match: 'childDuration int',
            note: 'inner ticks: jobs that ran inside',
            tone: 'blue',
            role: 'setup',
            why: 'These ticks belonged to other jobs, so they are taken away from the whole span at the end.',
          },
          {
            match: 'result := make([]int, n)',
            note: 'the time row: one box per job',
            tone: 'pink',
            role: 'setup',
            why: "Each job's own time is added here once, when its end line comes.",
          },
          {
            match: 'stack := make([]callFrame, 0)',
            note: 'the pile of plates',
            tone: 'yellow',
            role: 'setup',
            why: 'Jobs nest like plates: the job that started last always ends first.',
          },
          {
            match: 'for _, entry := range logs {',
            note: 'read each log line in order',
            tone: 'purple',
            role: 'loop',
            why: 'Lines come in tick order, so one pass through them settles every job.',
          },
          {
            match: 'parts := strings.Split(entry, ":")',
            note: 'cut "1:start:2" at the colons',
            tone: 'purple',
            role: 'setup',
            why: 'Each line holds three pieces: job id, start or end, and the tick.',
          },
          {
            match: 'id, _ := strconv.Atoi(parts[0])',
            note: 'which job',
            tone: 'purple',
            role: 'setup',
            why: 'The job id picks the box in the time row.',
          },
          {
            match: 'timestamp, _ := strconv.Atoi(parts[2])',
            note: 'at which tick',
            tone: 'purple',
            role: 'setup',
            why: 'The tick becomes the start of a plate or the end of a span.',
          },
          {
            match: 'if parts[1] == "start" {',
            note: 'a start line?',
            tone: 'green',
            role: 'branch',
            why: 'Start lines pay nobody in this way — they only put a plate on the pile.',
          },
          {
            match: 'stack = append(stack, callFrame{id: id, start: timestamp})',
            note: 'start: new plate on top, inner 0',
            tone: 'green',
            role: 'push',
            why: 'The new job is now the one cooking; nothing has run inside it yet.',
          },
          {
            match: 'continue',
            note: 'next line',
            tone: 'green',
            role: 'move',
            why: 'Only end lines do the paying, so a start line is done.',
          },
          {
            match: 'frame := stack[len(stack)-1]',
            note: 'end: the top plate is the job',
            tone: 'red',
            role: 'pop',
            why: 'Jobs nest, so the job that ends is always the one on top.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'take it off the pile',
            tone: 'red',
            role: 'pop',
            why: 'The finished job leaves; the plate below becomes the job that was waiting.',
          },
          {
            match: 'totalDuration := timestamp - frame.start + 1',
            note: 'whole span: the end tick counts too',
            tone: 'orange',
            role: 'setup',
            why: 'An end line finishes at the end of its tick, so cake 0 to 5 spans 6 ticks, not 5.',
          },
          {
            match: 'result[frame.id] += totalDuration - frame.childDuration',
            note: 'pay its own time: whole − inner',
            tone: 'pink',
            role: 'update',
            why: "Taking away the inner ticks leaves only this job's own time: cake 6 − 3 = 3.",
          },
          {
            match: 'if len(stack) > 0 {',
            note: 'a plate waiting below?',
            tone: 'blue',
            role: 'guard',
            why: 'The outermost job has no plate below it to tell.',
          },
          {
            match: 'stack[len(stack)-1].childDuration += totalDuration',
            note: 'its inner ticks grow by the whole span',
            tone: 'blue',
            role: 'update',
            why: "The job below waited the whole span, so all of it — not just this job's own time — is inner ticks for it.",
          },
          {
            match: 'return result',
            note: 'gives: cake 3, frosting 2, chocolate 1',
            tone: 'pink',
            role: 'result',
            why: 'Each job was paid exactly once, and the three shares add up to all 6 ticks.',
          },
        ],
        cost: {
          time: 'a few steps per log line, n boxes → O(M + n)',
          space: 'n time boxes + a plate per open job → O(n + D)',
        },
      },
    },
  ],
};

export default spec;
