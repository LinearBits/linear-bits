import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: prices = [5, 2, 8, 4, 1, 3] → 6 (buy at 2 on day 1, sell at 8 on day 2).
   Falling prices [6, 4, 3, 1] → 0. */

const prices = [5, 2, 8, 4, 1, 3];
const falling = [6, 4, 3, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-profit-selling-stocks',
  title: 'How Max profit selling stocks works',
  kicker: 'A rare trading card, six days of prices, and no time machine',
  steps: [
    {
      id: 'story',
      label: 'The trading card',
      title: 'Buy low, sell high — in order',
      tone: 'teal',
      body: [
        'A rare [[teal|trading card]] changes price every day. This week: 5, 2, 8, 4, 1, 3 coins.',
        'You may buy it on one day and sell it on a **later** day, once. What is the [[pink|biggest profit]]? If every trade would lose money, the answer is 0 — just don’t trade.',
      ],
      note: 'Profit = sell price − buy price, and the sell day must come after the buy day.',
      scene: {
        kind: 'story',
        headline: 'Buy one day, sell a later day',
        props: [
          { icon: 'cards', label: 'Rare card', sub: 'price moves daily', tone: 'teal' },
          { icon: 'chart', label: 'Six days', sub: '5 2 8 4 1 3', tone: 'orange' },
          { icon: 'coin', label: 'Best profit', sub: 'or 0 if none', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'buy → sell', tone: 'faint', dashed: true },
        ],
        footer: 'One buy, one sell, and selling comes second.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Lowest and highest?',
      tone: 'pink',
      body: [
        'Buy at the lowest, sell at the highest? The lowest price (1) is on day 4, but the highest (8) is on day 2 — that trade needs a [[red|time machine]].',
        'Trying every buy/sell pair works but gets slow. The smart way remembers just one thing: the [[green|cheapest day so far]].',
      ],
      note: 'Six days → 15 pairs. A year of prices → over 66,000 pairs.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to trade',
        cards: [
          {
            title: 'Low → high',
            lines: ['lowest is day 4', 'highest is day 2', 'needs time travel'],
            value: 'wrong',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Every pair',
            lines: ['6 days: 15 pairs', 'n days: ~n²/2', 'too slow'],
            value: 'slow',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Cheapest yet',
            lines: ['walk the days', 'remember cheapest', 'day behind you'],
            value: '1 walk',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Cheapest behind you',
      title: 'Selling today? Look behind you',
      tone: 'orange',
      body: [
        'Pretend you sell today. The best day to have bought is the [[green|cheapest day before today]] — nothing else matters.',
        'So walk the days once and carry one number: the cheapest price so far. Today’s best profit is today’s price minus it.',
      ],
      note: 'profit today = price today − cheapest so far',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Selling on day 2 (price 8)',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Sell on day 2 at 8. The cheapest day before it is day 1, at 2.',
            pointers: [{ at: 2, label: 'sell', tone: 'pink' }],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 0, to: 1, tone: 'green', style: 'bracket' },
            ],
            hops: [{ from: 1, to: 2, tone: 'pink', label: '+6' }],
            board: [
              { label: 'cheapest', value: '2', tone: 'green' },
              { label: 'profit', value: '8 − 2 = 6', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the week',
      title: 'Walk the week once',
      tone: 'green',
      body: [
        'Each day, two questions: is today a new [[green|cheapest]] day? And would selling today beat the [[pink|best profit]] so far?',
        'Watch day 4: a new cheapest price shows up, but it doesn’t erase the record — the best profit stays.',
      ],
      note: 'A new low only helps if a high comes after it.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Green = cheapest so far',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Day 0: 5 is the cheapest so far. Selling today makes 5 − 5 = 0.',
            pointers: [{ at: 0, label: 'day', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '5', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 1: 2 is a new cheapest. Profit today: 0.',
            pointers: [{ at: 1, label: 'day', tone: 'blue' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '2', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 2: 8 − 2 = 6. A new best profit!',
            pointers: [{ at: 2, label: 'day', tone: 'blue' }],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'pink', label: '+6' }],
            board: [
              { label: 'cheapest', value: '2', tone: 'green' },
              { label: 'today', value: '8 − 2 = 6', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 3: 4 − 2 = 2. Not better than 6.',
            pointers: [{ at: 3, label: 'day', tone: 'blue' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            hops: [{ from: 1, to: 3, tone: 'blue', label: '+2' }],
            board: [
              { label: 'cheapest', value: '2', tone: 'green' },
              { label: 'today', value: '4 − 2 = 2', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 4: 1 is a new cheapest! Selling today makes 0, so best stays 6.',
            pointers: [{ at: 4, label: 'day', tone: 'blue' }],
            marks: [{ from: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '1', tone: 'green' },
              { label: 'today', value: '1 − 1 = 0', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 5: 3 − 1 = 2. Not better. The week is over: best profit 6.',
            pointers: [{ at: 5, label: 'day', tone: 'blue' }],
            marks: [{ from: 4, tone: 'green', style: 'fill' }],
            hops: [{ from: 4, to: 5, tone: 'blue', label: '+2' }],
            board: [
              { label: 'cheapest', value: '1', tone: 'green' },
              { label: 'today', value: '3 − 1 = 2', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'return 6', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'falling',
      label: 'When prices fall',
      title: 'A week where every day is worse',
      tone: 'purple',
      body: [
        'If the price only falls — 6, 4, 3, 1 — every day is a new cheapest, and selling the same day makes 0.',
        'No trade ever beats 0, so the answer is [[pink|0]]: keep your coins.',
      ],
      note: 'best starts at 0, so a losing trade is never chosen.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Prices only fall',
        rows: [{ values: falling }],
        frames: [
          {
            hint: 'Day 0: cheapest 6, profit 0.',
            pointers: [{ at: 0, label: 'day', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '6', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 1: 4 is a new cheapest. Profit 0.',
            pointers: [{ at: 1, label: 'day', tone: 'blue' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '4', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 2: 3 is a new cheapest. Profit 0.',
            pointers: [{ at: 2, label: 'day', tone: 'blue' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '3', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Day 3: 1 is a new cheapest. No profit all week — the answer is 0.',
            pointers: [{ at: 3, label: 'day', tone: 'blue' }],
            marks: [{ from: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'cheapest', value: '1', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
            say: { text: 'return 0', tone: 'pink' },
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
        'For 5, 2, 8, 4, 1, 3: buy on day 1 at 2, sell on day 2 at 8, for a profit of [[pink|6]].',
        'The cheapest price of the week (1) never got used — nothing good came after it.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Buy at 2, sell at 8',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Buy day 1 (2), sell day 2 (8): profit 6.',
            pointers: [
              { at: 1, label: 'buy', tone: 'green' },
              { at: 2, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 1, to: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'pink', label: '+6' }],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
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
        'Two numbers walk through the week: minP, the cheapest price so far, and best, the biggest profit so far.',
      ],
      note: 'One pass, no pairs. ^uint(0)>>1 is just the biggest int Go has.',
      scene: {
        kind: 'code',
        code: 'func maxProfitSellingStocks(prices []int) int {\n\tminP, best := int(^uint(0)>>1), 0\n\tfor _, p := range prices {\n\t\tif p < minP {\n\t\t\tminP = p\n\t\t}\n\t\tif p-minP > best {\n\t\t\tbest = p - minP\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'minP, best :=',
            note: 'cheapest starts sky-high, best profit 0',
            tone: 'green',
            role: 'setup',
            why: 'Any real price beats sky-high, and a profit of 0 means “don’t trade” if every day falls.',
          },
          {
            match: 'for _, p := range prices',
            note: 'walk the days once',
            tone: 'blue',
            role: 'loop',
            why: 'Selling today only needs the cheapest day **before** today, so one walk forward is enough.',
          },
          {
            match: 'if p < minP',
            note: 'a new cheapest day?',
            tone: 'green',
            role: 'compare',
            why: 'A lower price is a better day to have bought for every later sale.',
          },
          {
            match: 'minP = p',
            note: 'remember it as the buy day',
            tone: 'green',
            role: 'update',
            why: 'Day 4’s price of 1 becomes the cheapest, but nothing good comes after it.',
          },
          {
            match: 'if p-minP > best',
            note: 'would selling today beat the record?',
            tone: 'pink',
            role: 'compare',
            why: 'Pretend to sell today at the cheapest earlier price — no time machine needed.',
          },
          {
            match: 'best = p - minP',
            note: 'new best profit',
            tone: 'pink',
            role: 'update',
            why: 'Day 2: 8 − 2 = 6, and the record stays 6.',
          },
          {
            match: 'return best',
            note: 'the biggest profit',
            tone: 'pink',
            role: 'result',
            why: 'Buy at 2, sell at 8: profit 6.',
          },
        ],
        cost: { time: 'one walk over n days → O(n)', space: 'two numbers: minP and best → O(1)' },
      },
    },
  ],
};

export default spec;
