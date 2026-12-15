import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): shouldPrintMessage at (1, cake) (3, rain) (5, cake)
 * (11, cake) (12, rain) (13, rain) → true, true, false, true, false, true.
 * From the expiring-queue Go, instrumented (events slice, head, blocked set):
 *   (1, cake)  nothing to drop · join slot 0 · blocked {cake}                → true
 *   (3, rain)  front (1, cake) 2 s old, stays · join slot 1 · {cake, rain}   → true
 *   (5, cake)  front 4 s old, stays · cake blocked                           → false
 *   (11, cake) drop (1, cake) (1 ≤ 11 − 10), head 1 · join slot 2 · {rain, cake} → true
 *              (no tidy: head 1, 1 × 2 < 3)
 *   (12, rain) front (3, rain) 9 s old, stays · rain blocked                 → false
 *   (13, rain) drop (3, rain) (3 ≤ 3), head 2 · join slot 3 · {cake, rain}
 *              tidy: 2 × 2 ≥ 4 → slide (11, cake) (13, rain) to slots 0–1, head 0 → true
 */

const _ = '';

const queueRows: ArrayScene['rows'] = [
  { label: 'second', values: [_, _, _, _] },
  { label: 'message', values: [_, _, _, _] },
];

const head = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at, label: 'head', tone: 'purple' },
];

/** Slots before head are used up: crossed out faintly on both rows. */
const usedUp = (count: number): NonNullable<ArrayFrame['marks']> =>
  count === 0
    ? []
    : [
        { row: 0, from: 0, to: count - 1, tone: 'faint', style: 'cross' },
        { row: 1, from: 0, to: count - 1, tone: 'faint', style: 'cross' },
      ];

const timeline = (cells: Record<number, string>) =>
  Array.from({ length: 14 }, (_unused, second) => cells[second] ?? _);

const spec: ScribbleSpec = {
  itemId: 'prep-design-logger-rate-limiter',
  solution: {
    approachId: 'expiring-message-queue',
    label: 'Expiring message queue',
    file: 'variants/expiring-message-queue.go',
  },
  title: 'Logger Rate Limiter by a fading queue',
  kicker: 'A line of recent read-outs: old ones drop off the front after 10 seconds',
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
        footer: 'This time: remember only the last 10 seconds.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A notebook, or a line that fades?',
      tone: 'pink',
      body: [
        'The main way keeps a notebook: every message ever read out, with the second it was last read out. Check: ts < last + 10? Stay quiet.',
        'This way keeps a [[green|line]] of recent read-outs, oldest at the front, plus a [[orange|quiet list]] of the messages in that line. Before each check, read-outs 10 seconds old drop off the front.',
      ],
      note: 'Same answers, both quick. The line forgets a message 10 seconds after it was read out; the notebook never forgets one.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember read-outs',
        cards: [
          {
            title: 'Notebook',
            lines: ['message → last read-out', 'quiet if ts < last + 10', 'the main way'],
            value: 'keeps all',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Fading queue',
            lines: [
              'a line of recent read-outs',
              'drop the 10-second-old ones',
              'still in line? quiet',
            ],
            value: 'last 10 s',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the fading queue.',
      },
    },
    {
      id: 'key-idea',
      label: 'The last 10 seconds',
      title: 'Only the last 10 seconds can block',
      tone: 'orange',
      body: [
        'Each box is one second. The [[orange|bracket]] is the last 10 seconds, ending at “now”. A read-out inside the bracket still blocks its message.',
        'A read-out at least 10 seconds old has left the bracket. It can never block anything again, so it can be thrown away.',
      ],
      note: 'The test is: read out at a second ≤ now − 10? Then drop it. At 11: is 1 ≤ 1? Yes.',
      scene: {
        kind: 'array',
        headline: 'Read-outs on the clock, seconds 0 to 13',
        rows: [{ values: timeline({ 1: 'cake', 3: 'rain' }) }],
        frames: [
          {
            hint: 'Now is 5 and “cake” asks. Both read-outs, cake at 1 and rain at 3, are in the bracket.',
            pointers: [{ at: 5, label: 'now', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'asks', value: 'cake at 5', tone: 'blue' },
              { label: 'cake at 1', value: 'inside: stay quiet', tone: 'red' },
            ],
          },
          {
            hint: 'Now is 11. The bracket is seconds 2 to 11: cake at 1 has fallen out. Read cake out!',
            values: [timeline({ 1: 'cake', 3: 'rain', 11: 'cake' })],
            pointers: [{ at: 11, label: 'now', tone: 'blue' }],
            marks: [
              { from: 2, to: 11, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 11, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'asks', value: 'cake at 11', tone: 'blue' },
              { label: 'cake at 1', value: 'too old: drop it', tone: 'green' },
            ],
          },
          {
            hint: 'Now is 13. The bracket is 4 to 13: rain at 3 has fallen out too. Read rain out!',
            values: [timeline({ 1: 'cake', 3: 'rain', 11: 'cake', 13: 'rain' })],
            pointers: [{ at: 13, label: 'now', tone: 'blue' }],
            marks: [
              { from: 4, to: 13, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 13, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'asks', value: 'rain at 13', tone: 'blue' },
              { label: 'rain at 3', value: 'too old: drop it', tone: 'green' },
            ],
            say: { text: 'read-outs leave in time order: always the oldest first', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Five messages',
      title: 'The line and the quiet list',
      tone: 'green',
      body: [
        'Each column is one read-out in the [[green|line]]: its second on top, its message below. [[purple|head]] points at the front: boxes before it are used up.',
        'The strip is the [[orange|quiet list]]: messages still in the line. Each frame is one press of the button.',
      ],
      note: 'The used-up boxes are not erased yet. head just moves past them, which is quick.',
      scene: {
        kind: 'array',
        headline: 'Each press: shouldPrintMessage(ts, msg)',
        rows: queueRows,
        frames: [
          {
            hint: 'Constructor(): an empty line, an empty quiet list. head is at slot 0.',
            pointers: head(0),
            strip: { label: 'quiet', items: [] },
            board: [
              { label: 'call', value: 'Constructor()', tone: 'purple' },
              { label: 'gives', value: 'an empty logger', tone: 'purple' },
            ],
          },
          {
            hint: '1 s, “cake”: nothing to drop, cake is not quiet. Read it out: it joins the line.',
            values: [
              [1, _, _, _],
              ['cake', _, _, _],
            ],
            pointers: head(0),
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'quiet', items: ['cake'] },
            board: [
              { label: 'call', value: '(1, "cake")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: '3 s, “rain”: the front (1, cake) is only 2 s old, it stays. rain joins the line.',
            values: [
              [1, 3, _, _],
              ['cake', 'rain', _, _],
            ],
            pointers: head(0),
            marks: [{ row: 1, from: 1, tone: 'green', style: 'ring' }],
            strip: { label: 'quiet', items: ['cake', 'rain'] },
            board: [
              { label: 'call', value: '(3, "rain")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: '5 s, “cake”: the front is 4 s old, it stays. cake is on the quiet list: stay quiet.',
            pointers: head(0),
            marks: [{ row: 1, from: 0, tone: 'red', style: 'ring' }],
            strip: { label: 'quiet', items: ['cake', 'rain'] },
            board: [
              { label: 'call', value: '(5, "cake")', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'front age', value: '4 s: stays' },
            ],
          },
          {
            hint: '11 s, “cake”: the front (1, cake) is 10 s old. Drop it, head → 1. cake is free: join!',
            values: [
              [1, 3, 11, _],
              ['cake', 'rain', 'cake', _],
            ],
            pointers: head(1),
            marks: [...usedUp(1), { row: 1, from: 2, tone: 'green', style: 'ring' }],
            strip: { label: 'quiet', items: ['rain', 'cake'] },
            board: [
              { label: 'call', value: '(11, "cake")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'dropped', value: '(1, cake)' },
            ],
          },
          {
            hint: '12 s, “rain”: the front (3, rain) is 9 s old, it stays. rain is quiet: false.',
            pointers: head(1),
            marks: [...usedUp(1), { row: 1, from: 1, tone: 'red', style: 'ring' }],
            strip: { label: 'quiet', items: ['rain', 'cake'] },
            board: [
              { label: 'call', value: '(12, "rain")', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'front age', value: '9 s: stays' },
            ],
            say: { text: '9 seconds is not enough: rain stays quiet', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'tidy',
      label: 'Second 13',
      title: 'Second 13, and a tidy-up',
      tone: 'purple',
      body: [
        'At 13 s “rain” asks again. The front (3, rain) is exactly 10 s old, so it drops and rain is free. rain joins the back of the line.',
        'Now half of the line is used-up boxes. Time to [[teal|tidy]]: slide the live read-outs to the front, so the line never grows forever.',
      ],
      note: 'The tidy-up only happens when at least half the boxes are used up, so it is rare.',
      scene: {
        kind: 'array',
        headline: 'One press: shouldPrintMessage(13, "rain")',
        rows: [
          { label: 'second', values: [1, 3, 11, _] },
          { label: 'message', values: ['cake', 'rain', 'cake', _] },
        ],
        frames: [
          {
            hint: 'The front (3, rain) is 13 − 3 = 10 s old: drop it. head → 2, rain leaves the quiet list.',
            pointers: head(2),
            marks: usedUp(2),
            strip: { label: 'quiet', items: ['cake'] },
            board: [
              { label: 'call', value: '(13, "rain")', tone: 'blue' },
              { label: 'dropped', value: '(3, rain)' },
              { label: 'front age', value: '2 s: stays' },
            ],
          },
          {
            hint: 'rain is not quiet any more, so read it out. (13, rain) joins at slot 3.',
            values: [
              [1, 3, 11, 13],
              ['cake', 'rain', 'cake', 'rain'],
            ],
            pointers: head(2),
            marks: [...usedUp(2), { row: 1, from: 3, tone: 'green', style: 'ring' }],
            strip: { label: 'quiet', items: ['cake', 'rain'] },
            board: [
              { label: 'call', value: '(13, "rain")', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'head is 2 of 4 boxes: half used up. Slide the 2 live read-outs to the front. head → 0.',
            values: [
              [11, 13, _, _],
              ['cake', 'rain', _, _],
            ],
            fresh: true,
            pointers: head(0),
            hops: [
              { from: 2, to: 0, tone: 'teal' },
              { from: 3, to: 1, tone: 'teal' },
            ],
            strip: { label: 'quiet', items: ['cake', 'rain'] },
            board: [
              { label: 'call', value: '(13, "rain")', tone: 'blue' },
              { label: 'tidy', value: '2 × 2 ≥ 4: slide', tone: 'teal' },
            ],
            say: { text: 'the line holds only the last 10 seconds', tone: 'teal' },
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
        'Six messages: four read out, two kept quiet. Each quiet one found its message still in the line, read out less than 10 seconds before.',
        'Both repeats at exactly 10 seconds later (cake at 11, rain at 13) were read out: the old read-out had just dropped off the front.',
      ],
      note: 'Answers: true, true, false, true, false, true. The same as the notebook way.',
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
            hint: 'Green: read out. Red: the same message was still in the line.',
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
      id: 'cost',
      label: 'Why it is quick',
      title: 'Join once, leave once',
      tone: 'teal',
      body: [
        'A press may drop several old read-outs at once. But each read-out joins the line **once** and drops off **once**, so over many presses the work evens out to a few steps each.',
        'And the line only ever holds read-outs from the last 10 seconds, not every message ever.',
      ],
      note: 'Steps that are cheap on average, even if one press does a little more, are called **amortized** O(1).',
      scene: {
        kind: 'cards',
        headline: 'Where the work goes',
        cards: [
          {
            title: 'Join once',
            lines: ['read out?', 'join the back', '1 step'],
            value: '1 each',
            tone: 'green',
            icon: 'envelope',
          },
          {
            title: 'Leave once',
            lines: ['10 s old?', 'leaves the front', '1 step'],
            value: '1 each',
            tone: 'orange',
            icon: 'clock',
          },
          {
            title: 'Tidy rarely',
            lines: ['half used up?', 'slide the rest', 'not often'],
            value: 'rare',
            tone: 'teal',
            icon: 'box',
          },
        ],
        footer: 'So each press costs O(1) on average.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'In the code, **print** means read out loud. events is the line, head is the front, and blocked is the quiet list: a Go map used as a set.',
      ],
      note: 'The for loop at the top drops every read-out that is 10 seconds old or more, before the check.',
      scene: {
        kind: 'code',
        code: 'type loggerEvent struct {\n\ttimestamp int\n\tmessage   string\n}\n\ntype Logger struct {\n\tevents  []loggerEvent\n\thead    int\n\tblocked map[string]struct{}\n}\n\nfunc Constructor() Logger {\n\treturn Logger{blocked: map[string]struct{}{}}\n}\n\nfunc (l *Logger) ShouldPrintMessage(timestamp int, message string) bool {\n\tfor l.head < len(l.events) && l.events[l.head].timestamp <= timestamp-10 {\n\t\tdelete(l.blocked, l.events[l.head].message)\n\t\tl.head++\n\t}\n\tif _, found := l.blocked[message]; found {\n\t\treturn false\n\t}\n\tl.events = append(l.events, loggerEvent{timestamp: timestamp, message: message})\n\tl.blocked[message] = struct{}{}\n\tif l.head > 0 && l.head*2 >= len(l.events) {\n\t\tcopy(l.events, l.events[l.head:])\n\t\tl.events = l.events[:len(l.events)-l.head]\n\t\tl.head = 0\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'type loggerEvent struct {',
            note: 'one read-out: its second and message',
            tone: 'green',
            role: 'setup',
            why: 'Each read-out remembers when it happened, so it knows when it is old enough to drop off.',
          },
          {
            match: 'events  []loggerEvent',
            note: 'the line of read-outs, oldest first',
            tone: 'green',
            role: 'setup',
            why: 'Seconds only grow, so read-outs join in time order and the oldest is always at the front.',
          },
          {
            match: 'head    int',
            note: 'the front: boxes before it are used up',
            tone: 'purple',
            role: 'setup',
            why: 'Moving a front marker drops a read-out in one step, without shifting the whole line each time.',
          },
          {
            match: 'blocked map[string]struct{}',
            note: 'the quiet list: messages in the line',
            tone: 'orange',
            role: 'setup',
            why: "Checking a message is one look; unlike the main way's notebook, it only holds messages from the last 10 s.",
          },
          {
            match: 'return Logger{blocked: map[string]struct{}{}}',
            note: 'an empty line, an empty quiet list',
            tone: 'purple',
            role: 'result',
            why: 'Nothing read out yet, so nothing is blocked.',
          },
          {
            match: 'for l.head < len(l.events) && l.events[l.head].timestamp <= timestamp-10 {',
            note: 'is the front 10 s old or more?',
            tone: 'orange',
            role: 'loop',
            why: 'A read-out 10 s old can never block again, so old ones drop off before the check — cake at 1 frees cake at 11.',
          },
          {
            match: 'delete(l.blocked, l.events[l.head].message)',
            note: 'its message is free again',
            tone: 'orange',
            role: 'store',
            why: 'A message is only in the line once, so leaving the line frees it.',
          },
          {
            match: 'l.head++',
            note: 'drop it off the front',
            tone: 'purple',
            role: 'move',
            why: 'Each read-out drops off once, so over many presses the work evens out to a few steps each.',
          },
          {
            match: 'if _, found := l.blocked[message]; found {',
            note: 'still in the line? stay quiet',
            tone: 'red',
            role: 'lookup',
            why: 'Being on the quiet list means it was read out less than 10 seconds ago.',
          },
          {
            match: 'return false',
            note: 'quiet: nothing changes',
            tone: 'red',
            role: 'result',
            why: "A quiet message is not added, so it doesn't restart its own 10 seconds.",
          },
          {
            match:
              'l.events = append(l.events, loggerEvent{timestamp: timestamp, message: message})',
            note: 'read out: join the back',
            tone: 'green',
            role: 'push',
            why: 'The newest read-out is the last to expire, so it goes to the back.',
          },
          {
            match: 'l.blocked[message] = struct{}{}',
            note: 'and go on the quiet list',
            tone: 'green',
            role: 'store',
            why: 'Repeats in the next 10 seconds will find it here and stay quiet.',
          },
          {
            match: 'if l.head > 0 && l.head*2 >= len(l.events) {',
            note: 'half the boxes used up?',
            tone: 'teal',
            role: 'compare',
            why: 'Tidying only when half is used up keeps the line from growing forever, at a small average cost.',
          },
          {
            match: 'copy(l.events, l.events[l.head:])',
            note: 'slide the live part to the front',
            tone: 'teal',
            role: 'move',
            why: 'The used-up boxes are overwritten by the read-outs still in the last 10 s.',
          },
          {
            match: 'l.events = l.events[:len(l.events)-l.head]',
            note: 'cut off the leftover tail',
            tone: 'teal',
            role: 'update',
            why: 'After sliding, only the live read-outs remain in the line.',
          },
          {
            match: 'l.head = 0',
            note: 'the front is box 0 again',
            tone: 'purple',
            role: 'update',
            why: 'No used-up boxes are left after the tidy.',
          },
          {
            match: 'return true',
            note: 'read it out loud',
            tone: 'green',
            role: 'result',
            why: 'Not blocked, so the loudspeaker reads it.',
          },
        ],
        cost: {
          time: 'each read-out joins once, leaves once → O(1) on average',
          space: 'only read-outs from the last 10 seconds → O(A)',
        },
      },
    },
  ],
};

export default spec;
