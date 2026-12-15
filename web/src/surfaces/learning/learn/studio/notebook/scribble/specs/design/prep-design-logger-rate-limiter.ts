import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: shouldPrintMessage at (1, cake) (3, rain) (5, cake) (11, cake)
 * (12, rain) (13, rain) → true, true, false, true, false, true.
 * Notebook (last read-out second) after each call, from the catalog solution
 * (Go stores ts, Python stores ts + 10 — same answers):
 *   {cake 1} {cake 1, rain 3} same {cake 11, rain 3} same {cake 11, rain 13}.
 * The mistake (writing the time even when quiet): cake at 1, 5, 11 →
 * true, false, false.
 */

const _ = '';

const notebookRows: ArrayScene['rows'] = [
  { label: 'message', values: [_, _] },
  { label: 'last read', values: [_, _] },
];

const timeline = (cells: Record<number, string>) =>
  Array.from({ length: 14 }, (_unused, second) => cells[second] ?? _);

const spec: ScribbleSpec = {
  itemId: 'prep-design-logger-rate-limiter',
  title: 'How the Logger Rate Limiter works',
  kicker: 'A school loudspeaker, a 10-second quiet rule, and a notebook of times',
  steps: [
    {
      id: 'story',
      label: 'The loudspeaker',
      title: 'No repeats within 10 seconds',
      tone: 'teal',
      body: [
        'The school loudspeaker reads out messages like “cake” (cake in the hall!) and “rain” (play inside!). Each message arrives with the [[blue|second]] it was sent.',
        'The rule: if the **same** message was read out less than [[orange|10 seconds]] ago, stay quiet. Otherwise, read it out.',
      ],
      note: 'In a computer this is a **logger**: it prints messages. The **rate limiter** stops it printing the same one too often.',
      scene: {
        kind: 'story',
        headline: 'The same message? Wait 10 seconds',
        props: [
          { icon: 'envelope', label: 'A message', sub: '“cake” at 1 s', tone: 'blue' },
          { icon: 'clock', label: '10-second rule', sub: 'same one? wait', tone: 'orange' },
          { icon: 'robot', label: 'Loudspeaker', sub: 'reads it out', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'check', tone: 'faint' },
          { from: 1, to: 2, label: 'ok!', tone: 'faint', dashed: true },
        ],
        footer: 'Answer true (read it out) or false (stay quiet).',
      },
    },
    {
      id: 'button',
      label: 'One button',
      title: 'The loudspeaker has one button',
      tone: 'blue',
      body: [
        '[[blue|shouldPrintMessage(ts, msg)]] asks: may I read out msg now, at second ts? It answers **true** (read it out) or **false** (stay quiet).',
        '[[purple|Constructor()]] makes a brand-new loudspeaker that has never read anything out.',
      ],
      note: 'ts is short for **timestamp**: the second on the clock. Messages arrive in time order; the clock never goes backwards.',
      scene: {
        kind: 'cards',
        headline: 'Every message presses the same button',
        cards: [
          {
            title: 'Constructor()',
            lines: ['a brand-new loudspeaker', 'nothing read out yet'],
            tone: 'purple',
            icon: 'robot',
          },
          {
            title: 'Read it out?',
            lines: ['shouldPrintMessage(ts, msg)', 'true: read it out now', 'false: stay quiet'],
            tone: 'blue',
          },
        ],
        footer: 'Six messages will arrive in our example.',
      },
    },
    {
      id: 'quiet-time',
      label: 'Quiet time',
      title: 'Ten quiet seconds',
      tone: 'orange',
      body: [
        'Each box is one second on the clock. When “cake” is read out at second 1, cake gets an [[orange|orange quiet time]]: any second **less than** 1 + 10 = 11.',
        'A “cake” inside the bracket stays quiet. At second 11 the quiet time is over, so exactly 10 seconds later is allowed.',
      ],
      note: 'The test is ts < last + 10. At 11: is 11 < 11? No. So cake is read out.',
      scene: {
        kind: 'array',
        headline: 'Seconds 0 to 13, only for “cake”',
        rows: [{ values: timeline({}) }],
        frames: [
          {
            hint: 'Second 1: “cake” is read out. Quiet time for cake: seconds 1 to 10.',
            values: [timeline({ 1: 'cake' })],
            pointers: [{ at: 1, label: 'now', tone: 'blue' }],
            marks: [
              { from: 1, to: 10, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'cake read at', value: '1', tone: 'green' },
              { label: 'quiet until', value: 'second 11', tone: 'orange' },
            ],
          },
          {
            hint: 'Second 5: “cake” again. 5 is inside the bracket (5 < 11), so stay quiet.',
            values: [timeline({ 1: 'cake', 5: 'cake' })],
            pointers: [{ at: 5, label: 'now', tone: 'blue' }],
            marks: [
              { from: 1, to: 10, tone: 'orange', style: 'bracket' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'cake read at', value: '1', tone: 'green' },
              { label: 'check', value: '5 < 11: quiet', tone: 'red' },
            ],
          },
          {
            hint: 'Second 11: “cake” again. 11 < 11? No! Read it out. A new quiet time starts.',
            values: [timeline({ 1: 'cake', 5: 'cake', 11: 'cake' })],
            pointers: [{ at: 11, label: 'now', tone: 'blue' }],
            marks: [
              { from: 5, tone: 'red', style: 'cross' },
              { from: 11, tone: 'green', style: 'ring' },
              { from: 11, to: 13, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'cake read at', value: '11', tone: 'green' },
              { label: 'quiet until', value: 'second 21', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'slow-way',
      label: 'The long scroll',
      title: 'Search a long scroll every time?',
      tone: 'pink',
      body: [
        'One idea: keep a long **scroll** of everything ever read out. When “cake” arrives, read the scroll backwards until you find the last “cake”.',
        'But the scroll only grows. If “cake” was read out long ago, or never, one check may read the **whole** scroll.',
      ],
      note: 'We only need **one** fact per message: when was it last read out?',
      scene: {
        kind: 'growth',
        headline: 'Lines on the scroll → lines one check may read',
        rows: [
          { left: '10 so far', right: 'up to 10 lines' },
          { left: '1,000 so far', right: 'up to 1,000 lines' },
          { left: '1 million', right: 'up to 1 million lines' },
        ],
        mood: 'worried',
        footer: 'A smarter loudspeaker remembers only one time each.',
      },
    },
    {
      id: 'notebook',
      label: 'A notebook',
      title: 'One line per message',
      tone: 'green',
      body: [
        'Keep a [[green|notebook]] instead: one line per message, with the second it was **last read out**. Looking up one message is a single peek. This kind of notebook is called a **map**.',
        'When msg arrives at ts: look it up. Found at t, and ts < t + 10? Stay quiet. Otherwise read it out and write ts as its new time.',
      ],
      note: 'The notebook never grows longer than the number of different messages.',
      scene: {
        kind: 'array',
        headline: 'The notebook after second 3',
        showIndex: false,
        rows: [
          { label: 'message', values: ['cake', 'rain'] },
          { label: 'last read', values: [1, 3] },
        ],
        frames: [
          {
            hint: 'cake was last read out at second 1, rain at second 3.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'fill' }],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green' },
              { from: [0, 1], to: [1, 1], tone: 'green' },
            ],
            board: [{ label: 'quiet if', value: 'ts < last + 10', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'mistake',
      label: 'The sneaky mistake',
      title: 'Don’t write it down when quiet',
      tone: 'red',
      body: [
        'Tempting: every time “cake” arrives, write its time in the notebook, even when it was kept quiet.',
        'Then each quiet try pushes the quiet time later. Kids pressing the button every few seconds could keep “cake” quiet forever! Only write when the message is [[green|read out]].',
      ],
      note: 'Only a message that gets read out changes the notebook.',
      scene: {
        kind: 'cards',
        headline: '“cake” at seconds 1, 5 and 11',
        cards: [
          {
            title: 'Always write',
            lines: ['1 s: read out, write 1', '5 s: quiet, but write 5', '11 s: 11 < 15, quiet!?'],
            value: 'false',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Write on true',
            lines: ['1 s: read out, write 1', '5 s: quiet, keep 1', '11 s: 11 < 11? no: read'],
            value: 'true',
            tone: 'green',
            icon: 'envelope',
            wins: true,
          },
        ],
        footer: 'Same three messages, different answer at second 11.',
      },
    },
    {
      id: 'walk',
      label: 'Six messages',
      title: 'Six messages arrive',
      tone: 'green',
      body: [
        'Press play. Each frame is one press of the button, written as (ts, msg). Watch the **notebook** fill in.',
        'A crossed-out time means the message was read out again and got a new time.',
      ],
      note: 'Two messages stay quiet: one “cake” and one “rain”.',
      scene: {
        kind: 'array',
        headline: 'Each press: shouldPrintMessage(ts, msg)',
        showIndex: false,
        rows: notebookRows,
        frames: [
          {
            hint: '1 s, “cake”: not in the notebook yet. Read it out! Write cake → 1.',
            values: [
              ['cake', _],
              [1, _],
            ],
            pointers: [{ at: 0, label: 'look', tone: 'blue' }],
            board: [
              { label: 'call', value: '(1, "cake")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: '3 s, “rain”: not in the notebook yet. Read it out! Write rain → 3.',
            values: [
              ['cake', 'rain'],
              [1, 3],
            ],
            pointers: [{ at: 1, label: 'look', tone: 'blue' }],
            board: [
              { label: 'call', value: '(3, "rain")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: '5 s, “cake”: last read at 1. 5 < 1 + 10, so stay quiet. Nothing is written.',
            pointers: [{ at: 0, label: 'look', tone: 'blue' }],
            marks: [{ row: 1, from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: '(5, "cake")', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'check', value: '5 < 11', tone: 'orange' },
            ],
          },
          {
            hint: '11 s, “cake”: last read at 1. 11 < 11? No. Read it out! Write 11.',
            values: [
              ['cake', 'rain'],
              [11, 3],
            ],
            pointers: [{ at: 0, label: 'look', tone: 'blue' }],
            board: [
              { label: 'call', value: '(11, "cake")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '11 < 11? no', tone: 'orange' },
            ],
          },
          {
            hint: '12 s, “rain”: last read at 3. 12 < 3 + 10, so stay quiet.',
            pointers: [{ at: 1, label: 'look', tone: 'blue' }],
            marks: [{ row: 1, from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: '(12, "rain")', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'check', value: '12 < 13', tone: 'orange' },
            ],
          },
          {
            hint: '13 s, “rain”: last read at 3. 13 < 13? No. Read it out! Write 13.',
            values: [
              ['cake', 'rain'],
              [11, 13],
            ],
            pointers: [{ at: 1, label: 'look', tone: 'blue' }],
            board: [
              { label: 'call', value: '(13, "rain")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'check', value: '13 < 13? no', tone: 'orange' },
            ],
            say: { text: 'true, true, false, true, false, true', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the loudspeaker said',
      tone: 'pink',
      body: [
        'Six messages: four read out, two kept quiet. Each quiet one came less than 10 seconds after the same message was read out.',
        'Both repeats at exactly 10 seconds later (cake at 11, rain at 13) were read out.',
      ],
      note: 'Answers: true, true, false, true, false, true.',
      scene: {
        kind: 'array',
        headline: 'Each message and its answer',
        showIndex: false,
        rows: [
          { label: 'message', values: ['cake', 'rain', 'cake', 'cake', 'rain', 'rain'] },
          { label: 'second', values: [1, 3, 5, 11, 12, 13] },
          { label: 'read out?', values: ['yes', 'yes', 'no', 'yes', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: 'Green: read out. Red: the same message had been read out under 10 seconds ago.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'red', style: 'ring' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
              { row: 2, from: 4, tone: 'red', style: 'ring' },
              { row: 2, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'read out', value: '4 times', tone: 'green' },
              { label: 'quiet', value: '2 times', tone: 'red' },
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
        'In the code, **print** means read out loud. The notebook is a Go map from a message to the second it was last read out. The button is one check and, maybe, one write.',
      ],
      note: 'The write sits **after** the return false, so a quiet message never touches the notebook.',
      scene: {
        kind: 'code',
        code: 'type Logger struct{ logs map[string]int }\n\nfunc Constructor() Logger { return Logger{map[string]int{}} }\n\nfunc (l *Logger) ShouldPrintMessage(ts int, msg string) bool {\n\tif t, ok := l.logs[msg]; ok && ts < t+10 {\n\t\treturn false\n\t}\n\tl.logs[msg] = ts\n\treturn true\n}\n',
        notes: [
          {
            match: 'type Logger struct{ logs map[string]int }',
            note: 'the notebook: message → last read-out second',
            tone: 'green',
            role: 'setup',
            why: 'One line per message is enough — only the last read-out time decides the next answer.',
          },
          {
            match: 'func Constructor()',
            note: 'a new loudspeaker, an empty notebook',
            tone: 'purple',
            role: 'setup',
            why: 'Nothing has been read out yet, so every message is new.',
          },
          {
            match: 'if t, ok := l.logs[msg]; ok && ts < t+10 {',
            note: 'seen before and still in its quiet time?',
            tone: 'orange',
            role: 'guard',
            why: 'cake at 5 is inside 1 to 10, but cake at 11 is not: 11 < 11 is false.',
          },
          {
            match: 'return false',
            note: 'stay quiet; the notebook is not touched',
            tone: 'red',
            role: 'result',
            why: 'Writing 5 here would push cake’s quiet time to 15 and wrongly silence it at 11.',
          },
          {
            match: 'l.logs[msg] = ts',
            note: 'read out: write down this second',
            tone: 'green',
            role: 'store',
            why: 'A new quiet time starts only when the message is really read out — cake → 11.',
          },
          {
            match: 'return true',
            note: 'read it out loud',
            tone: 'green',
            role: 'result',
            why: 'New or quiet long enough: the answers come out true, true, false, true, false, true.',
          },
        ],
        cost: {
          time: 'one notebook look-up per message → O(1) on average',
          space: 'one line per different message → O(m)',
        },
      },
    },
  ],
};

export default spec;
