import type { ArrayFrame, ScribbleSpec, SpecBoardChip } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): values [10, 20, 30, 40, 50], rate 1 token per second,
 * burst 2. Calls: next, next, next, (caller rests 5 s), next, next, hasNext, next.
 * Go run with time.Now / time.Sleep swapped for a fake clock (exact numbers):
 *   start  t=0  tokens 2
 *   next() → 10  t=0  tokens 2 → 1                    (no sleep)
 *   next() → 20  t=0  tokens 1 → 0                    (no sleep)
 *   next()       t=0  tokens 0 → wait (1 − 0) / 1 = 1s → sleep 1s (one sleep)
 *                t=1  refill → 1 token → spend → 30   (2 looks at the clock in all)
 *   rest 5 s     t=6  refill 0 + 5 → capped at 2 → spend → 40, tokens 1
 *   next() → 50  t=6  tokens 1 → 0
 *   hasNext() → false · next() → (0, false)
 * The same run with the reference's 10 ms naps looks at the clock 101 times for 30.
 * Wait formula, from Go: tokens 0, 0.25, 0.5, 0.75 → wait 1s, 750ms, 500ms, 250ms.
 * Rate 0, burst 2, same values: next → 10, next → 20, next → (0, false), hasNext() still true.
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
  solution: {
    approachId: 'calculated-token-wait',
    label: 'Calculated token wait',
    file: 'variants/calculated-token-wait.go',
  },
  title: 'Rate Limiter with one measured sleep',
  kicker: 'Out of tokens? Work out exactly how long the next one takes, then sleep once',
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
        footer: 'This time: work out the wait, then sleep just once.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep checking, or work it out?',
      tone: 'pink',
      body: [
        'Both ways use the same jar: refill by the clock, cap at 2, spend one token per candy. They differ only in **how they wait** when the jar is short.',
        'The main way naps for 10 ms, looks at the clock, and checks again, over and over. This way does a little sum: how much token is [[orange|missing]], and how long does that take to drip? Then it [[green|sleeps exactly that long]].',
      ],
      note: 'Same jar, same candy times. This way just wakes up far less often to check it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to wait for a token',
        cards: [
          {
            title: 'Nap and check',
            lines: ['nap 10 ms', 'refill, look again', 'the main way'],
            value: '100 naps',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Work out wait',
            lines: ['missing = 1 − tokens', 'wait = missing ÷ rate', 'one sleep, then spend'],
            value: '1 sleep',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'Counted for a 1-second wait from an empty jar.',
      },
    },
    {
      id: 'key-idea',
      label: 'The wait sum',
      title: 'Missing token ÷ drip rate',
      tone: 'orange',
      body: [
        'next() needs one **whole** token. If the jar holds less, the missing part is [[orange|1 − tokens]].',
        'The jar drips rate tokens per second, so the missing part takes [[green|(1 − tokens) ÷ rate]] seconds. Here the rate is 1, so the wait is simply the missing part.',
      ],
      note: 'The jar can hold part of a token, like 0.5. Only a whole one buys a candy.',
      scene: {
        kind: 'array',
        headline: 'How long until a whole token? (rate 1)',
        showIndex: false,
        rows: [
          { label: 'tokens', values: [0, 0.25, 0.5, 0.75] },
          { label: 'wait (s)', values: [1, 0.75, 0.5, 0.25] },
        ],
        frames: [
          {
            hint: 'Empty jar: a whole token is missing. Dripping 1 per second, that takes 1 s.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: '1 − 0' }],
            board: [
              { label: 'rate', value: '1 token / s' },
              { label: 'wait', value: '1 ÷ 1 = 1 s', tone: 'green' },
            ],
          },
          {
            hint: 'Half a token inside: only 0.5 is missing, so the wait is 0.5 s.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: '1 − 0.5' }],
            board: [
              { label: 'rate', value: '1 token / s' },
              { label: 'wait', value: '0.5 ÷ 1 = 0.5 s', tone: 'green' },
            ],
          },
          {
            hint: 'The fuller the jar, the shorter the sleep. No guessing, no checking in between.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'rate', value: '1 token / s' }],
            say: { text: 'wait = (1 − tokens) ÷ rate', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Seven presses, one measured sleep',
      tone: 'green',
      body: [
        'The top row is the candies, the bottom row is the jar’s two token slots. Watch two quick candies, then one sleep, then a burst after a rest.',
        'Every time round its loop, next() refills by the clock first. Only then does it spend, or work out a sleep.',
      ],
      note: 'Clock times are exact here. A real sleep can run a hair long or short; the loop just refills and checks again.',
      scene: {
        kind: 'array',
        headline: 'Rate 1 per second, burst 2',
        showIndex: false,
        rows: [
          { label: 'candies', values: VALUES },
          { label: 'jar', values: bucket(2) },
        ],
        frames: [
          {
            hint: 'Start: the jar is full with 2 tokens. The clock reads 0 s.',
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
            'next(): 0 tokens. Missing 1 − 0 = 1 token, at 1 per second: sleep exactly 1 s.',
            2,
            0,
            [
              call('next()'),
              { label: 'sleep', value: '1 ÷ 1 = 1 s', tone: 'purple' },
              tokens('0'),
              clock('0 s'),
            ],
          ),
          press('Wake at 1 s and loop: refill adds 1 s × 1 = 1 token. A whole one at last.', 2, 1, [
            call('next()'),
            tokens('0 → 1'),
            clock('1 s'),
          ]),
          press('1 token ≥ 1: spend it, give 30. One sleep, and only 2 looks at the clock.', 3, 0, [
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
          press('next() right away: 1 token left. Spend it, give 50. No sleep: a burst!', 5, 0, [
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
      id: 'no-drip',
      label: 'A jar that never drips',
      title: 'Rate 0: give up instead of waiting',
      tone: 'red',
      body: [
        'What if the rate is [[red|0]]? An empty jar would never refill, and (1 − tokens) ÷ 0 is not a real wait.',
        'So the code checks first: rate 0 or less and no whole token means next() gives up with **(0, false)**. The main way would nap forever here.',
      ],
      note: 'hasNext() still says true afterwards: the candy is there, it just can never be paid for.',
      scene: {
        kind: 'array',
        headline: 'Same candies, rate 0, burst 2',
        showIndex: false,
        rows: [
          { label: 'candies', values: VALUES },
          { label: 'jar', values: bucket(2) },
        ],
        frames: [
          {
            hint: 'The jar starts full with 2 tokens, but with rate 0 it never drips.',
            pointers: [{ row: 0, at: 0, label: 'next', tone: 'blue' }],
            board: [tokens('2'), { label: 'rate', value: '0', tone: 'red' }],
          },
          press(
            'Two quick presses spend both tokens: 10 and 20 come out. The jar is empty.',
            2,
            0,
            [call('next() ×2'), gives('10, then 20'), tokens('2 → 0')],
          ),
          press(
            'next(): 0 tokens and rate 0. No wait would ever help, so it returns (0, false).',
            2,
            0,
            [call('next()'), gives('0, false'), { label: 'rate', value: '0', tone: 'red' }],
          ),
          press('hasNext() still says true: 30 is waiting, but no token will ever come.', 2, 0, [
            call('hasNext()'),
            gives('true'),
            { label: 'rate', value: '0', tone: 'red' },
          ]),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every candy and its time',
      tone: 'pink',
      body: [
        'The candies came out in order: 10, 20, 30, 40, 50. The only wait was for [[pink|30]]: one sleep of exactly one second, the time to drip one token.',
        '40 and 50 came out together at 6 s, because the rest refilled the jar, but only up to 2.',
      ],
      note: 'Same times as the main way: only the waiting style changed, not the speed limit.',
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
              { label: 'waited', value: '30: 1 sleep, 1 s', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How often it wakes',
      title: 'Same wait, far fewer wake-ups',
      tone: 'purple',
      body: [
        'Waiting for candy 30 takes one second either way: the drip rate decides that, not the code.',
        'But the napping way looks at the clock [[blue|101 times]] in that second. The measured way looks [[green|twice]]: once to work out the sleep, once after waking.',
      ],
      note: 'Each look is O(1) work, so both ways are O(1) per candy plus the wait. Fewer wake-ups just leaves the computer free.',
      scene: {
        kind: 'cards',
        headline: 'Clock looks while waiting for candy 30',
        cards: [
          {
            title: 'Nap and check',
            lines: ['100 naps of 10 ms', 'refill after each one', 'may wake up to 10 ms late'],
            value: '101 looks',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Work out wait',
            lines: ['one sum, one sleep', 'refill once on waking', 'wakes when it is due'],
            value: '2 looks',
            tone: 'green',
            icon: 'bulb',
            wins: true,
          },
        ],
        footer: 'Both give candy 30 at the 1-second mark.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'tokens is the jar, burst its size, rate the drip. next loops: refill by the clock, and if a whole token is there, spend it. If not, work out the wait and sleep it.',
      ],
      note: 'If a sleep comes up a hair short, the loop refills, sees a tiny gap, and sleeps again for the rest.',
      scene: {
        kind: 'code',
        code: 'import "time"\n\ntype rateLimiterIterator struct {\n\tsource   []int\n\tindex    int\n\trate     float64\n\tburst    float64\n\ttokens   float64\n\tlastTime time.Time\n}\n\nfunc newRateLimiterIterator(source []int, ratePerSec float64, burst float64) *rateLimiterIterator {\n\treturn &rateLimiterIterator{\n\t\tsource:   source,\n\t\trate:     ratePerSec,\n\t\tburst:    burst,\n\t\ttokens:   burst,\n\t\tlastTime: time.Now(),\n\t}\n}\n\nfunc (it *rateLimiterIterator) hasNext() bool {\n\treturn it.index < len(it.source)\n}\n\nfunc (it *rateLimiterIterator) next() (int, bool) {\n\tif !it.hasNext() {\n\t\treturn 0, false\n\t}\n\tfor {\n\t\tnow := time.Now()\n\t\tit.tokens += now.Sub(it.lastTime).Seconds() * it.rate\n\t\tif it.tokens > it.burst {\n\t\t\tit.tokens = it.burst\n\t\t}\n\t\tit.lastTime = now\n\t\tif it.tokens >= 1 {\n\t\t\tit.tokens--\n\t\t\tvalue := it.source[it.index]\n\t\t\tit.index++\n\t\t\treturn value, true\n\t\t}\n\t\tif it.rate <= 0 {\n\t\t\treturn 0, false\n\t\t}\n\t\twait := time.Duration((1 - it.tokens) / it.rate * float64(time.Second))\n\t\tif wait <= 0 {\n\t\t\twait = time.Nanosecond\n\t\t}\n\t\ttime.Sleep(wait)\n\t}\n}\n',
        notes: [
          {
            match: 'return &rateLimiterIterator{',
            note: 'build the dispenser',
            tone: 'blue',
            role: 'result',
            why: 'All the limiter needs is the candies, the drip rate, the jar size and a clock reading.',
          },
          {
            match: 'source:   source,',
            note: 'the candies: 10 20 30 40 50',
            tone: 'blue',
            role: 'setup',
            why: 'The limiter hands these out in order, only slower.',
          },
          {
            match: 'rate:     ratePerSec,',
            note: 'drip: 1 token a second',
            tone: 'teal',
            role: 'setup',
            why: 'The rate turns time passed into tokens, and tells the wait sum how long one token takes.',
          },
          {
            match: 'burst:    burst,',
            note: 'the jar holds 2',
            tone: 'purple',
            role: 'setup',
            why: 'The cap stops a long rest from saving up an unlimited rush of candies.',
          },
          {
            match: 'tokens:   burst,',
            note: 'the jar starts full',
            tone: 'purple',
            role: 'setup',
            why: 'A full jar lets the first 2 calls (10 and 20) go out at once with no wait.',
          },
          {
            match: 'lastTime: time.Now(),',
            note: 'remember when we last looked',
            tone: 'teal',
            role: 'setup',
            why: 'Drips are counted from this moment, so the jar refills by elapsed time, not by ticks.',
          },
          {
            match: 'return it.index < len(it.source)',
            note: 'hasNext: any candies left?',
            tone: 'green',
            role: 'result',
            why: 'hasNext never waits — it only asks if a candy remains, even when the jar is empty.',
          },
          {
            match: 'if !it.hasNext()',
            note: 'all candies given?',
            tone: 'red',
            role: 'guard',
            why: 'With nothing left there is no point waiting for a token.',
          },
          {
            match: 'return 0, false',
            note: 'nothing left: (0, false)',
            tone: 'red',
            role: 'result',
            why: 'The false tells the caller the 0 is not a real candy.',
          },
          {
            match: 'now := time.Now()',
            note: 'look at the clock',
            tone: 'teal',
            role: 'setup',
            why: 'Each look measures how long since the last one, which is how much has dripped.',
          },
          {
            match: 'it.tokens += now.Sub(it.lastTime).Seconds() * it.rate',
            note: 'drip: time passed × rate',
            tone: 'teal',
            role: 'update',
            why: 'Tokens are worked out from elapsed time, so a 5 s rest adds 5 tokens in one sum.',
          },
          {
            match: 'if it.tokens > it.burst',
            note: 'over full? spill down to burst',
            tone: 'purple',
            role: 'compare',
            why: 'The jar can only hold 2, so the 5 s rest leaves 2 tokens, not 5.',
          },
          {
            match: 'it.tokens = it.burst',
            note: 'the jar is full, no more',
            tone: 'purple',
            role: 'update',
            why: 'Capping keeps the burst limit true after any long pause.',
          },
          {
            match: 'it.lastTime = now',
            note: 'this look is the new "last"',
            tone: 'teal',
            role: 'update',
            why: 'Moving the mark means the same seconds are never counted twice.',
          },
          {
            match: 'if it.tokens >= 1',
            note: 'a whole token? spend it, give the candy',
            tone: 'green',
            role: 'branch',
            why: 'One candy costs one whole token; a part token is not enough.',
          },
          {
            match: 'it.tokens--',
            note: 'spend one token',
            tone: 'purple',
            role: 'update',
            why: 'Paying first keeps the rate honest — two quick calls empty the jar from 2 to 0.',
          },
          {
            match: 'value := it.source[it.index]',
            note: 'pick up the next candy',
            tone: 'blue',
            role: 'lookup',
            why: 'Candies come out in order, so the index says which one is next.',
          },
          {
            match: 'it.index++',
            note: 'move to the following candy',
            tone: 'blue',
            role: 'move',
            why: 'The next call (and hasNext) now looks one candy further.',
          },
          {
            match: 'return value, true',
            note: 'give it out',
            tone: 'green',
            role: 'result',
            why: 'true marks a real candy, like 30 after the one-second sleep.',
          },
          {
            match: 'if it.rate <= 0',
            note: 'no drip at all: give up, (0, false)',
            tone: 'red',
            role: 'guard',
            why: 'With rate 0 the jar never refills, so waiting would be forever; the wait sum would divide by 0.',
          },
          {
            match: 'return 0, false',
            note: 'no candy, ever',
            tone: 'red',
            role: 'result',
            why: 'hasNext stays true, but next cannot pay, so it says false instead of hanging.',
          },
          {
            match: 'wait := time.Duration((1 - it.tokens) / it.rate',
            note: 'the sum: missing token ÷ rate',
            tone: 'orange',
            role: 'setup',
            why: 'Instead of napping 10 ms again and again, this method works out the exact wait: 0 tokens → 1 s.',
          },
          {
            match: 'if wait <= 0',
            note: 'never sleep zero: at least 1 ns',
            tone: 'orange',
            role: 'guard',
            why: 'Rounding can make the wait 0; a tiny sleep still lets the clock move forward.',
          },
          {
            match: 'wait = time.Nanosecond',
            note: 'the smallest real sleep',
            tone: 'orange',
            role: 'update',
            why: 'One nanosecond is enough to avoid a busy spin with a zero sleep.',
          },
          {
            match: 'time.Sleep(wait)',
            note: 'sleep once, then loop and refill',
            tone: 'orange',
            role: 'loop',
            why: 'One sleep is all it takes: the call that gives 30 looks at the clock 2 times, not 101.',
          },
          {
            match: 'for {',
            note: 'look, refill, sleep, repeat',
            tone: 'orange',
            role: 'loop',
            why: 'Usually one or two rounds: the press that gives 30 sleeps once, then loops back to find a whole token.',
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
