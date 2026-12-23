import type { ArrayFrame, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-stock-price-fluctuation/stepsPart2';

/*
 * Example: update(1,10) update(2,5) update(3,8) current() maximum() update(1,3) maximum()
 *   minimum() update(1,9) minimum() current() → 8, 10, 8, 3, 5, 8.
 * From the catalog solution:
 *   maximum() #1: top 1:10 agrees with the notebook → 10.
 *   maximum() #2: top 1:10 is stale (notebook 1 → 3) → thrown; next top 3:8 agrees → 8.
 *   minimum() #1: top 1:3 agrees → 3.
 *   minimum() #2: top 1:3 is stale (notebook 1 → 9) → thrown; next top 2:5 agrees → 5.
 *   current() is 8 both times: the latest time stays 3.
 * Tickets are time:price. The pile rows list tickets in the order they arrived;
 * the "top" arrow marks each pile's top, and a thrown ticket leaves an empty box.
 */

const _ = '';

type Rows = [SpecCell[], SpecCell[], SpecCell[]];

const tops = (max: number, min: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 1, at: max, label: 'top', tone: 'orange' },
  { row: 2, at: min, label: 'top', tone: 'blue' },
];

const latest = { row: 0, at: 2, label: 'latest', tone: 'teal' } as const;

const call = (value: string) => ({ label: 'call', value, tone: 'purple' as const });

const rows = (notebook: SpecCell[], max: SpecCell[], min: SpecCell[]): Rows => [notebook, max, min];

const afterThree = rows(
  ['1:10', '2:5', '3:8'],
  ['1:10', '2:5', '3:8', _, _],
  ['1:10', '2:5', '3:8', _, _],
);

const spec: ScribbleSpec = {
  itemId: 'prep-design-stock-price-fluctuation',
  title: 'How Stock Price Fluctuation works',
  kicker: 'A price reporter, a notebook, two piles of tickets, and a bin for stale ones',
  steps: [
    {
      id: 'story',
      label: 'The price reporter',
      title: 'Prices that sometimes get fixed',
      tone: 'teal',
      body: [
        'A reporter calls out the price of a **share** (a tiny piece of a company), each with a time: “time 1: [[teal|10 coins]]”. Reports can come out of order.',
        'Sometimes a price was wrong. Then she calls the **same time** again with the right price. That is a fix, not a new price — the old one no longer counts.',
      ],
      note: 'Questions you must answer: the price at the latest time, and the highest and lowest prices that still count.',
      scene: {
        kind: 'story',
        headline: 'Same time again = a fix',
        props: [
          { icon: 'person', label: 'Reporter', sub: 'time + price', tone: 'pink' },
          { icon: 'scroll', label: 'Notebook', sub: 'one price per time', tone: 'teal' },
          { icon: 'chart', label: 'Questions', sub: 'latest? max? min?', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'write or fix', tone: 'faint' },
          { from: 1, to: 2, label: 'answer', tone: 'faint', dashed: true },
        ],
        footer: 'time 1 → 10, then time 1 → 3: the 10 is gone for good.',
      },
    },
    {
      id: 'buttons',
      label: 'Four buttons',
      title: 'The price machine has four buttons',
      tone: 'blue',
      body: [
        '[[green|update(t, p)]] writes price p for time t, or fixes it if time t is already written.',
        '[[teal|current()]] gives the price at the latest time. [[orange|maximum()]] and [[blue|minimum()]] give the highest and lowest prices still in the notebook.',
      ],
      note: '“Latest time” means the biggest time seen, not the last button pressed.',
      scene: {
        kind: 'cards',
        headline: 'One writes, three answer',
        cards: [
          {
            title: 'update(t, p)',
            lines: ['write price p', 'for time t', 'same t? fix it'],
            tone: 'green',
            icon: 'scroll',
          },
          {
            title: 'current()',
            lines: ['the price at', 'the latest time', '(biggest t seen)'],
            tone: 'teal',
            icon: 'clock',
          },
          {
            title: 'maximum()',
            lines: ['highest price in', 'the notebook;', 'minimum(): lowest'],
            tone: 'orange',
            icon: 'chart',
          },
        ],
        footer: 'current() is easy: remember the latest time.',
      },
    },
    {
      id: 'tempting',
      label: 'Tempting ideas',
      title: 'Why not remember the biggest?',
      tone: 'red',
      body: [
        'Tempting idea 1: keep a running “biggest so far”. After update(1, 10) it says 10. Then the fix update(1, 3) arrives — and it still says 10. **Wrong**: that 10 no longer counts.',
        'Idea 2: read every price in the notebook on every question. Right, but slow with thousands of times.',
      ],
      note: 'A fix can take away the biggest price. A plain “biggest so far” can never go back down.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to answer maximum()',
        cards: [
          {
            title: 'Running max',
            lines: ['remember max = 10', 'fix time 1 to 3', 'still says 10 ✗'],
            value: 'wrong',
            tone: 'red',
            icon: 'bulb',
          },
          {
            title: 'Scan it all',
            lines: ['read every price', 'on every question', 'big book = slow'],
            value: 'slow',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Two piles',
            lines: ['biggest on top', 'smallest on top', 'check vs notebook'],
            value: 'fast',
            tone: 'green',
            icon: 'plates',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'piles',
      label: 'Two piles',
      title: 'Two piles of price tickets',
      tone: 'green',
      body: [
        'A **heap** is a pile where the biggest one is always on top (or the smallest, if you flip the rule). Adding a ticket or taking the top needs only a few swaps.',
        'Every update writes a **ticket** like 1:10 (time 1, price 10) and drops a copy on both piles. The [[orange|max pile]] keeps the biggest price on top, the [[blue|min pile]] the smallest.',
      ],
      note: 'The notebook keeps one price per time. The piles keep every ticket ever written — even wrong ones.',
      scene: {
        kind: 'cards',
        headline: 'Each update drops a ticket on both piles',
        cards: [
          {
            title: 'Max pile',
            lines: ['every ticket', 'biggest price on top', 'answers maximum()'],
            tone: 'orange',
            icon: 'plates',
          },
          {
            title: 'Min pile',
            lines: ['every ticket', 'smallest price on top', 'answers minimum()'],
            tone: 'blue',
            icon: 'plates',
          },
        ],
        footer: 'But a fixed price leaves an old ticket behind…',
      },
    },
    {
      id: 'stale',
      label: 'Stale tickets',
      title: 'Ignore stale tickets at the top',
      tone: 'orange',
      body: [
        'After a fix, the old ticket is still buried somewhere in the piles. Digging it out would be slow, so leave it there.',
        'When a question comes, check the **top** ticket against the [[teal|notebook]]. Does the notebook still say that price for that time? If not, the ticket is [[red|stale]]: throw it in the bin and check the new top.',
      ],
      note: 'Stale tickets buried deep in a pile never bother anyone. We only throw one away when it reaches the top.',
      scene: {
        kind: 'story',
        headline: 'Does the notebook agree with the top?',
        props: [
          { icon: 'plates', label: 'Top ticket', sub: 'says 1:10', tone: 'orange' },
          { icon: 'scroll', label: 'Notebook', sub: 'says time 1 → 3', tone: 'teal' },
          { icon: 'box', label: 'Bin', sub: 'stale tickets', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'check', tone: 'faint' },
          { from: 0, to: 2, label: 'disagree?', tone: 'red', dashed: true },
        ],
        footer: 'Agree → that is the answer. Disagree → bin it, try again.',
      },
    },
    {
      id: 'walk-1',
      label: 'Normal day',
      title: 'Three prices, then questions',
      tone: 'green',
      body: [
        'Three rows: the [[teal|notebook]] (one box per time), then the [[orange|max pile]] and the [[blue|min pile]], with tickets in the order they arrived. Each arrow marks a pile’s top.',
        'Each frame is one button press.',
      ],
      note: 'No fixes yet, so every top agrees with the notebook.',
      scene: {
        kind: 'array',
        headline: 'Tickets are time:price',
        showIndex: false,
        rows: [
          { label: 'notebook', values: [_, _, _] },
          { label: 'max pile', values: [_, _, _, _, _] },
          { label: 'min pile', values: [_, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'update(1, 10): write 10 for time 1. A 1:10 ticket goes on both piles.',
            values: rows(['1:10', _, _], ['1:10', _, _, _, _], ['1:10', _, _, _, _]),
            pointers: tops(0, 0),
            board: [call('update(1, 10)')],
          },
          {
            hint: 'update(2, 5): ticket 2:5. It is the min pile’s new top: 5 is less than 10.',
            values: rows(['1:10', '2:5', _], ['1:10', '2:5', _, _, _], ['1:10', '2:5', _, _, _]),
            pointers: tops(0, 1),
            board: [call('update(2, 5)')],
          },
          {
            hint: 'update(3, 8): ticket 3:8. Neither top changes: 8 is not above 10 or below 5.',
            values: afterThree,
            pointers: tops(0, 1),
            board: [call('update(3, 8)')],
          },
          {
            hint: 'current(): the latest time is 3, and the notebook says 8.',
            pointers: [latest, ...tops(0, 1)],
            marks: [{ row: 0, from: 2, tone: 'teal', style: 'fill' }],
            board: [call('current()'), { label: 'gives', value: '8', tone: 'teal' }],
          },
          {
            hint: 'maximum(): the top is 1:10, and the notebook agrees (time 1 → 10). Answer 10.',
            pointers: tops(0, 1),
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [call('maximum()'), { label: 'gives', value: '10', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Fixes, stale tickets',
      title: 'Two fixes and two stale tickets',
      tone: 'purple',
      body: [
        'Now time 1 gets fixed twice: 10 → 3, then 3 → 9. Each fix changes the notebook and drops new tickets, but the old ones stay in the piles.',
        'Watch the questions throw [[red|stale]] tickets in the bin only when they reach the top.',
      ],
      note: 'After a throw, the empty box is where the stale ticket used to be.',
      scene: {
        kind: 'array',
        headline: 'Fixing time 1, twice',
        showIndex: false,
        rows: [
          { label: 'notebook', values: afterThree[0] },
          { label: 'max pile', values: afterThree[1] },
          { label: 'min pile', values: afterThree[2] },
        ],
        frames: [
          {
            hint: 'Where we left off: three tickets. The tops are 1:10 (max pile) and 2:5 (min pile).',
            pointers: tops(0, 1),
            board: [{ label: 'so far', value: '3 updates' }],
          },
          {
            hint: 'update(1, 3): a fix! The notebook now says 3 for time 1. Ticket 1:3 joins both piles.',
            values: rows(
              ['1:3', '2:5', '3:8'],
              ['1:10', '2:5', '3:8', '1:3', _],
              ['1:10', '2:5', '3:8', '1:3', _],
            ),
            pointers: tops(0, 3),
            board: [call('update(1, 3)'), { label: 'fixed', value: 'time 1: 10 → 3' }],
            say: { text: 'the old 1:10 is still the max pile’s top…', tone: 'red' },
          },
          {
            hint: 'maximum(): the top is 1:10, but the notebook says time 1 → 3. They disagree: stale!',
            pointers: tops(0, 3),
            marks: [
              { row: 1, from: 0, tone: 'red', style: 'ring' },
              { row: 0, from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              call('maximum()'),
              { label: 'top says', value: '1:10', tone: 'orange' },
              { label: 'notebook', value: 'time 1 → 3', tone: 'teal' },
            ],
          },
          {
            hint: 'Bin 1:10! The new top is 3:8, and the notebook agrees (time 3 → 8). Answer 8.',
            values: rows(
              ['1:3', '2:5', '3:8'],
              [_, '2:5', '3:8', '1:3', _],
              ['1:10', '2:5', '3:8', '1:3', _],
            ),
            pointers: tops(2, 3),
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              call('maximum()'),
              { label: 'thrown', value: '1:10', tone: 'red' },
              { label: 'gives', value: '8', tone: 'orange' },
            ],
          },
          {
            hint: 'minimum(): the top is 1:3, and the notebook agrees (time 1 → 3). Answer 3.',
            pointers: tops(2, 3),
            marks: [
              { row: 2, from: 3, tone: 'green', style: 'ring' },
              { row: 0, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [call('minimum()'), { label: 'gives', value: '3', tone: 'blue' }],
          },
          {
            hint: 'update(1, 9): another fix. Ticket 1:9 joins both piles and tops the max pile: 9 > 8.',
            values: rows(
              ['1:9', '2:5', '3:8'],
              [_, '2:5', '3:8', '1:3', '1:9'],
              ['1:10', '2:5', '3:8', '1:3', '1:9'],
            ),
            pointers: tops(4, 3),
            board: [call('update(1, 9)'), { label: 'fixed', value: 'time 1: 3 → 9' }],
            say: { text: 'the old 1:3 is still the min pile’s top…', tone: 'red' },
          },
          {
            hint: 'minimum(): the top is 1:3, but the notebook says time 1 → 9. Stale again!',
            pointers: tops(4, 3),
            marks: [
              { row: 2, from: 3, tone: 'red', style: 'ring' },
              { row: 0, from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              call('minimum()'),
              { label: 'top says', value: '1:3', tone: 'blue' },
              { label: 'notebook', value: 'time 1 → 9', tone: 'teal' },
            ],
          },
          {
            hint: 'Bin 1:3! The new top is 2:5, and the notebook agrees (time 2 → 5). Answer 5.',
            values: rows(
              ['1:9', '2:5', '3:8'],
              [_, '2:5', '3:8', '1:3', '1:9'],
              ['1:10', '2:5', '3:8', _, '1:9'],
            ),
            pointers: tops(4, 1),
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              call('minimum()'),
              { label: 'thrown', value: '1:3', tone: 'red' },
              { label: 'gives', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'current(): the latest time is still 3 — fixing time 1 didn’t change it. Answer 8.',
            pointers: [latest, ...tops(4, 1)],
            marks: [{ row: 0, from: 2, tone: 'teal', style: 'fill' }],
            board: [call('current()'), { label: 'gives', value: '8', tone: 'teal' }],
            say: { text: 'stale 1:10 still sits in the min pile — harmless', tone: 'faint' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
