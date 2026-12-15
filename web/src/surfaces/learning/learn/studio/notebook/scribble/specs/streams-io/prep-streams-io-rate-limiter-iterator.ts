import type { ArrayFrame, ScribbleSpec, SpecBoardChip } from '../../spec/scribbleSpec';

/*
 * Example: values [10, 20, 30, 40, 50], rate 1 token per second, burst 2.
 * Calls: next, next, next, (caller rests 5 s), next, next, hasNext, next.
 * Go reference run with time.Now / time.Sleep swapped for a fake clock (so the
 * numbers are exact; a real clock adds microseconds):
 *   start  t=0    tokens 2
 *   next() → 10   t=0    tokens 1       (no naps)
 *   next() → 20   t=0    tokens 0       (no naps)
 *   next() → 30   t=1.00 tokens 0       (100 naps of 10 ms; at nap 50, t=0.50, tokens 0.5)
 *   rest 5 s      t=6    tokens 0 before refill
 *   next() → 40   t=6    tokens 1       (refill 0 + 5 → capped at 2, spend 1)
 *   next() → 50   t=6    tokens 0       hasNext false after it
 *   hasNext() → false · next() → (0, false)
 * Refill alone from an empty bucket (step 4 bars), same fake clock:
 *   t = 0, 0.5, 1, 1.5, 2, 3, 6 → tokens 0, 0.5, 1, 1.5, 2, 2, 2.
 * Same run with a 6th value 60: it comes out at t=7.00 (the jar held only 2).
 * The catalog Python (time.monotonic, min(capacity, …)) gives the same run.
 */

const _ = '';
const VALUES = [10, 20, 30, 40, 50];

/** Bucket slots: a whole token shows "tok", a part-filled slot shows its amount. */
function bucket(tokens: number): string[] {
  if (tokens >= 2) return ['tok', 'tok'];
  if (tokens >= 1) return ['tok', _];
  if (tokens > 0) return [String(tokens), _];
  return [_, _];
}

/** One button press: `given` values are done, `next` points at the next value. */
function press(
  hint: string,
  given: number,
  tokens: number,
  board: SpecBoardChip[],
  extra: Partial<ArrayFrame> = {},
): ArrayFrame {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  if (given > 0) marks.push({ row: 0, from: 0, to: given - 1, tone: 'green', style: 'done' });
  return {
    hint,
    values: [VALUES, bucket(tokens)],
    marks,
    pointers: [{ row: 0, at: given, label: given < VALUES.length ? 'next' : 'end', tone: 'blue' }],
    board,
    ...extra,
  };
}

const call = (what: string): SpecBoardChip => ({ label: 'call', value: what, tone: 'green' });
const gives = (what: string): SpecBoardChip => ({ label: 'gives', value: what, tone: 'pink' });
const tokens = (what: string): SpecBoardChip => ({ label: 'tokens', value: what, tone: 'orange' });
const clock = (what: string): SpecBoardChip => ({ label: 'clock', value: what });

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-rate-limiter-iterator',
  title: 'How the Rate Limiter Iterator works',
  kicker: 'A candy machine that needs a token per candy, and a jar that drips tokens',
  steps: [
    {
      id: 'story',
      label: 'The token jar',
      title: 'One token, one candy',
      tone: 'teal',
      body: [
        'A candy machine holds five candies in a row: [[teal|10, 20, 30, 40, 50]]. Each candy costs one token from a jar.',
        'The jar drips in [[orange|1 token every second]] and holds at most **2**. It starts full. Out of tokens? The machine waits until a whole token has dripped in.',
      ],
      note: 'The jar is called a **token bucket**. Rate = how fast it fills (1 per second). Burst = how many it holds (2).',
      scene: {
        kind: 'story',
        headline: 'Candies come out no faster than tokens drip',
        props: [
          { icon: 'bottle', label: 'Token jar', sub: 'holds 2, full', tone: 'orange', badge: '2' },
          { icon: 'gift', label: 'Candy machine', sub: '10 20 30 40 50', tone: 'teal' },
          { icon: 'person', label: 'You', sub: 'press next()', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: '1 per candy', tone: 'faint' },
          { from: 1, to: 2, label: 'candy', tone: 'faint', dashed: true },
        ],
        footer: 'Drips 1 token per second, never more than 2 inside.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The machine has two buttons',
      tone: 'blue',
      body: [
        '[[blue|hasNext()]] asks: are there candies left? It never waits and never spends a token.',
        '[[green|next()]] gives the next candy, in order. If the jar has less than one token, it **waits** first, as long as needed.',
      ],
      note: 'In Go, next() also says ok = false when the candies have run out.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'hasNext()',
            lines: ['any candies left?', 'true or false', 'no waiting, no token'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'next()',
            lines: ['wait for a whole token', 'spend it', 'give the next candy'],
            tone: 'green',
            icon: 'gift',
          },
        ],
        footer: 'Here: jar of 2, 1 token per second.',
      },
    },
    {
      id: 'why-jar',
      label: 'Why a jar?',
      title: 'Not too fast, not too stiff',
      tone: 'orange',
      body: [
        'With no limit, a greedy caller could grab everything at once and flood whoever is on the other end.',
        'A strict “one per second” rule is too stiff: after a long rest you still wait. The [[green|jar]] lets a short burst through, then slows down to the drip rate.',
      ],
      note: 'Burst = the jar size. Over a long time, you never beat the drip rate.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to pace the candies',
        cards: [
          {
            title: 'No limit',
            lines: ['all 5 at once', 'floods the other', 'end of the pipe'],
            value: '5 in 0 s',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'One per sec',
            lines: ['always 1 s apart', 'even after a rest', 'no bursts ever'],
            value: '5 in 4 s',
            tone: 'orange',
            icon: 'clock',
          },
          {
            title: 'Token jar',
            lines: ['2 right away', 'then 1 per second', 'rest = new burst'],
            value: 'burst 2',
            tone: 'green',
            icon: 'bottle',
            wins: true,
          },
        ],
        footer: 'Our jar: holds 2, drips 1 token per second.',
      },
    },
    {
      id: 'refill',
      label: 'The drip rule',
      title: 'Drip by the clock, stop at full',
      tone: 'purple',
      body: [
        'Nobody pours tokens in on a timer. Instead, every time next() looks at the jar, it asks the clock how long it has been, and adds [[purple|time passed × rate]].',
        'Then it caps the jar: tokens = **min(burst, tokens + elapsed × rate)**. Extra drips spill over the top.',
      ],
      note: 'Tokens can be part-filled: after half a second, half a token. next() needs a whole one.',
      scene: {
        kind: 'array',
        headline: 'Tokens at t = 0, 0.5, 1, 1.5, 2, 3, 6 seconds',
        display: 'bars',
        showIndex: false,
        rows: [{ label: 'tokens', values: [0, 0.5, 1, 1.5, 2, 2, 2] }],
        frames: [
          {
            hint: 'An empty jar, checked at 0, 0.5, 1, 1.5 and 2 s: half a token per half second.',
            marks: [{ from: 0, to: 4, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'At 3 s and 6 s the jar is still 2: full, so the extra drips spill over.',
            marks: [
              { from: 0, to: 4, tone: 'purple', style: 'fill' },
              { from: 4, to: 6, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'cap', value: 'burst = 2', tone: 'orange' }],
            say: { text: 'tokens = min(2, tokens + elapsed × 1)', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Seven presses, one long wait',
      tone: 'green',
      body: [
        'The top row is the candies, the bottom row is the jar’s two token slots. Watch two quick candies, then a wait, then a burst after a rest.',
        'While it waits, next() naps for 10 ms, looks at the clock, refills, and checks again.',
      ],
      note: 'Clock times are exact here. A real clock adds a few microseconds per press.',
      scene: {
        kind: 'array',
        headline: 'Rate 1 per second, burst 2',
        showIndex: false,
        rows: [
          { label: 'candies', values: VALUES },
          { label: 'jar', values: [_, _] },
        ],
        frames: [
          {
            hint: 'Start: the jar is full with 2 tokens. The clock reads 0 s.',
            values: [VALUES, bucket(2)],
            fresh: true,
            pointers: [{ row: 0, at: 0, label: 'next', tone: 'blue' }],
            board: [tokens('2'), clock('0 s')],
          },
          press('next(): refill adds 0 (no time passed). 2 tokens ≥ 1: spend one, give 10.', 1, 1, [
            call('next()'),
            gives('10'),
            tokens('2 → 1'),
            clock('0 s'),
          ]),
          press('next() right away: 1 token ≥ 1. Spend it, give 20. The jar is empty.', 2, 0, [
            call('next()'),
            gives('20'),
            tokens('1 → 0'),
            clock('0 s'),
          ]),
          press(
            'next(): 0 tokens. Nap 10 ms, refill, check… At 0.5 s: half a token. Not enough.',
            2,
            0.5,
            [
              call('next()'),
              { label: 'waits', value: '10 ms naps' },
              tokens('0.5'),
              clock('0.5 s'),
            ],
          ),
          press('After 100 naps, at 1 s, a whole token has dripped in. Spend it, give 30.', 3, 0, [
            call('next()'),
            gives('30'),
            tokens('1 → 0'),
            clock('1 s'),
          ]),
          press('You rest 5 s. next(): 0 + 5 × 1 = 5, capped at 2. Spend one, give 40.', 4, 1, [
            call('next()'),
            gives('40'),
            tokens('5 → 2 → 1'),
            clock('6 s'),
          ]),
          press('next() right away: 1 token left. Spend it, give 50. No waiting: a burst!', 5, 0, [
            call('next()'),
            gives('50'),
            tokens('1 → 0'),
            clock('6 s'),
          ]),
          press('hasNext(): index 5 = length 5, so no candies left.', 5, 0, [
            call('hasNext()'),
            gives('false'),
            tokens('0'),
          ]),
          press(
            'next() with nothing left: it returns (0, false) at once, no token spent.',
            5,
            0,
            [call('next()'), gives('0, false'), tokens('0')],
            { say: { text: 'candies at 0, 0, 1, 6, 6 seconds', tone: 'pink' } },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every candy and its time',
      tone: 'pink',
      body: [
        'The candies came out in order: 10, 20, 30, 40, 50. The only wait was for [[pink|30]]: one second, the time to drip one token.',
        '40 and 50 came out together at 6 s, because the rest refilled the jar, but only up to 2.',
      ],
      note: 'With a 6th candy, a 3rd press at 6 s would wait until 7 s: the jar never holds more than 2.',
      scene: {
        kind: 'array',
        headline: 'Each candy and the clock when it came out',
        showIndex: false,
        rows: [
          { label: 'candy', values: VALUES },
          { label: 'at (s)', values: [0, 0, 1, 6, 6] },
        ],
        frames: [
          {
            hint: 'Two bursts of 2 from a full jar. One candy had to wait for its token.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'burst', value: '10 20, then 40 50', tone: 'green' },
              { label: 'waited', value: '30: 1 s', tone: 'pink' },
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
        'tokens is the jar, burst its size, rate the drip. refill is the drip rule. next loops: refill, and if a whole token is there, spend it; if not, nap 10 ms and try again.',
      ],
      note: 'lastTime remembers when the jar was last topped up, so time is never counted twice.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"time"\n)\n\ntype rateLimiterIterator struct {\n\tsource   []int\n\tindex    int\n\trate     float64\n\tburst    float64\n\ttokens   float64\n\tlastTime time.Time\n}\n\nfunc newRateLimiterIterator(source []int, ratePerSec float64, burst float64) *rateLimiterIterator {\n\treturn &rateLimiterIterator{\n\t\tsource:   source,\n\t\trate:     ratePerSec,\n\t\tburst:    burst,\n\t\ttokens:   burst,\n\t\tlastTime: time.Now(),\n\t}\n}\n\nfunc (it *rateLimiterIterator) refill() {\n\tnow := time.Now()\n\telapsed := now.Sub(it.lastTime).Seconds()\n\tit.tokens += elapsed * it.rate\n\tif it.tokens > it.burst {\n\t\tit.tokens = it.burst\n\t}\n\tit.lastTime = now\n}\n\nfunc (it *rateLimiterIterator) hasNext() bool {\n\treturn it.index < len(it.source)\n}\n\nfunc (it *rateLimiterIterator) next() (int, bool) {\n\tif !it.hasNext() {\n\t\treturn 0, false\n\t}\n\tfor {\n\t\tit.refill()\n\t\tif it.tokens >= 1 {\n\t\t\tit.tokens--\n\t\t\tval := it.source[it.index]\n\t\t\tit.index++\n\t\t\treturn val, true\n\t\t}\n\t\ttime.Sleep(time.Millisecond * 10)\n\t}\n}\n',
        notes: [
          {
            match: 'return &rateLimiterIterator{',
            note: 'build the candy machine',
            tone: 'teal',
            role: 'result',
            why: 'Everything the machine needs fits in a few numbers next to the candy list — no queue of timers.',
          },
          {
            match: 'source:   source,',
            note: 'the candies: 10 20 30 40 50',
            tone: 'teal',
            role: 'setup',
            why: 'The machine hands these out in order; index starts at 0, the first candy.',
          },
          {
            match: 'rate:     ratePerSec,',
            note: 'drip speed: 1 token per second',
            tone: 'purple',
            role: 'setup',
            why: 'The rate sets the long-run pace: never more candies than tokens dripped.',
          },
          {
            match: 'burst:    burst,',
            note: 'the jar holds at most 2',
            tone: 'orange',
            role: 'setup',
            why: 'The cap limits how many candies can rush out after a long rest.',
          },
          {
            match: 'tokens:   burst,',
            note: 'the jar starts full',
            tone: 'orange',
            role: 'setup',
            why: 'A full jar lets the first 2 candies (10 and 20) come out right away.',
          },
          {
            match: 'lastTime: time.Now(),',
            note: 'start the clock at 0 s',
            tone: 'purple',
            role: 'setup',
            why: 'Drips are counted from the last look, so the first look needs a starting time.',
          },
          {
            match: 'now := time.Now()',
            note: 'read the clock',
            tone: 'purple',
            role: 'lookup',
            why: 'Tokens are worked out from real time, not from a background timer.',
          },
          {
            match: 'elapsed := now.Sub(it.lastTime).Seconds()',
            note: 'how long since we last looked',
            tone: 'purple',
            role: 'lookup',
            why: 'Between looks the jar filled at a steady speed, so only the gap matters.',
          },
          {
            match: 'it.tokens += elapsed * it.rate',
            note: 'drip: time passed × rate',
            tone: 'purple',
            role: 'update',
            why: 'Half a second at 1 token per second adds half a token — tokens can be fractions.',
          },
          {
            match: 'if it.tokens > it.burst',
            note: 'over full? spill down to burst',
            tone: 'orange',
            role: 'compare',
            why: 'After the 5 s rest the jar would hold 5, but it only fits 2, so bursts stay small.',
          },
          {
            match: 'it.tokens = it.burst',
            note: 'cut back to 2',
            tone: 'orange',
            role: 'update',
            why: 'Extra drips spill over; this caps the next burst at 2 candies.',
          },
          {
            match: 'it.lastTime = now',
            note: 'remember when we looked',
            tone: 'purple',
            role: 'update',
            why: 'The next refill counts only drips since now, so no time is counted twice.',
          },
          {
            match: 'return it.index < len(it.source)',
            note: 'hasNext: any candies left?',
            tone: 'blue',
            role: 'result',
            why: 'hasNext never waits or spends — asking must not use up a token.',
          },
          {
            match: 'if !it.hasNext()',
            note: 'all 5 candies given?',
            tone: 'red',
            role: 'guard',
            why: 'Waiting for a token makes no sense if there is no candy to give.',
          },
          {
            match: 'return 0, false',
            note: 'nothing left: (0, false)',
            tone: 'red',
            role: 'result',
            why: 'The false tells the caller the 0 is not a real candy.',
          },
          {
            match: 'it.refill()',
            note: 'top up the jar for the time passed',
            tone: 'purple',
            role: 'update',
            why: 'Every look first adds the drips since the last look, so the count is fresh.',
          },
          {
            match: 'if it.tokens >= 1',
            note: 'a whole token? spend it, give the candy',
            tone: 'green',
            role: 'compare',
            why: 'A candy costs one whole token; half a token is not enough, so 30 had to wait.',
          },
          {
            match: 'it.tokens--',
            note: 'spend one token',
            tone: 'orange',
            role: 'update',
            why: 'Taking a token out is what keeps the pace at the drip rate.',
          },
          {
            match: 'val := it.source[it.index]',
            note: 'the next candy',
            tone: 'blue',
            role: 'lookup',
            why: 'Candies come out in list order: 10, 20, 30, 40, 50.',
          },
          {
            match: 'it.index++',
            note: 'move to the candy after it',
            tone: 'blue',
            role: 'move',
            why: 'Each candy is given exactly once.',
          },
          {
            match: 'return val, true',
            note: 'give the candy',
            tone: 'green',
            role: 'result',
            why: 'true marks a real candy; times were 0, 0, 1, 6, 6 seconds.',
          },
          {
            match: 'time.Sleep(time.Millisecond * 10)',
            note: 'not yet: nap 10 ms, look again',
            tone: 'pink',
            role: 'loop',
            why: 'A short nap avoids spinning the CPU while the jar slowly drips toward a whole token.',
          },
          {
            match: 'for {',
            note: 'look, nap, look again',
            tone: 'pink',
            role: 'loop',
            why: 'A press may need many looks: the one that gives 30 naps 100 times before a whole token drips in.',
          },
        ],
        cost: {
          time: 'O(1) work per candy, plus the wait the rate demands',
          space: 'O(1): a few numbers next to the source list',
        },
      },
    },
  ],
};

export default spec;
