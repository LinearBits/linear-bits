import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: prices = [5, 2, 8, 4, 1, 3] → 6 (buy day 1 at 2, sell day 2 at 8).
 * Every buy day tries every later sell day (15 pairs); best only grows:
 *   buy 0 (5): sell 1 −3, sell 2 +3 → best 3, sell 3 −1, sell 4 −4, sell 5 −2
 *   buy 1 (2): sell 2 +6 → best 6, sell 3 +2, sell 4 −1, sell 5 +1
 *   buy 2 (8): −4, −7, −5 · buy 3 (4): −3, −1 · buy 4 (1): +2 · buy 5: no later day → 6
 */

const prices = [5, 2, 8, 4, 1, 3];
const goCode =
  'func maxProfitSellingStocks(prices []int) int {\n\tbest := 0\n\tfor buy := 0; buy < len(prices); buy++ {\n\t\tfor sell := buy + 1; sell < len(prices); sell++ {\n\t\t\tif prices[sell]-prices[buy] > best {\n\t\t\t\tbest = prices[sell] - prices[buy]\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}\n';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-max-profit-selling-stocks',
  solution: {
    approachId: 'brute-force-pairs',
    label: 'Brute-force buy/sell pairs',
    file: 'variants/brute-force.go',
  },
  title: 'Max profit by trying every pair',
  kicker: 'A rare trading card, six days of prices, and every buy/sell pair tested',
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
        footer: 'This time: test every buy day with every later sell day.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Cheapest so far, or every pair?',
      tone: 'pink',
      body: [
        'The main way walks the week once, carrying the [[green|cheapest price so far]]: if you sell today, that is the best day to have bought.',
        'This way doesn’t try to be clever. It [[orange|tests every pair]]: each buy day with each later sell day, keeping the biggest profit. Easy to trust, but the pairs pile up fast.',
      ],
      note: 'Both need almost no memory. The difference is time: n days make about n²/2 pairs.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best trade',
        cards: [
          {
            title: 'Cheapest yet',
            lines: ['walk the days once', 'remember the cheapest', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'Every pair',
            lines: ['each buy day…', '…with each later day', 'keep the biggest profit'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow every pair.',
      },
    },
    {
      id: 'pairs',
      label: 'Pairs in order',
      title: 'A buy day, then a later sell day',
      tone: 'orange',
      body: [
        'Put one finger on a [[green|buy day]]. The sell day must come **after** it, so only the days to its right count.',
        'Day 0 has 5 later days to pair with, day 1 has 4, then 3, 2, 1. The last day has none. That makes [[orange|15 pairs]] in all.',
      ],
      note: 'profit of a pair = sell price − buy price',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Only later days can be sell days',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Buy on day 0 (price 5): the sell day can be any of days 1 to 5.',
            pointers: [{ at: 0, label: 'buy', tone: 'green' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 5, tone: 'pink', style: 'bracket' },
            ],
            board: [{ label: 'sell days', value: '1 to 5: 5 pairs', tone: 'pink' }],
          },
          {
            hint: 'Buy on day 1 (price 2): days 2 to 5 are left — 4 pairs.',
            pointers: [{ at: 1, label: 'buy', tone: 'green' }],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, to: 5, tone: 'pink', style: 'bracket' },
            ],
            board: [{ label: 'sell days', value: '2 to 5: 4 pairs', tone: 'pink' }],
          },
          {
            hint: 'Buy on day 4 (price 1): only day 5 comes after it — 1 pair.',
            pointers: [{ at: 4, label: 'buy', tone: 'green' }],
            marks: [
              { from: 4, tone: 'green', style: 'fill' },
              { from: 5, tone: 'pink', style: 'bracket' },
            ],
            board: [
              { label: 'sell days', value: '5: 1 pair', tone: 'pink' },
              { label: 'all pairs', value: '5+4+3+2+1 = 15', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'buy-day-0',
      label: 'Buy on day 0',
      title: 'Buy on day 0, try every sell day',
      tone: 'green',
      body: [
        'Hold the buy finger on [[green|day 0]] (price 5) and move the [[pink|sell]] finger across every later day. Each pair’s profit is sell − buy.',
        'best starts at 0 and only changes when a pair beats it — so a [[red|loss]] is never kept.',
      ],
      note: 'A loss is a negative profit. It never beats 0, so the answer is never below 0.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Buying at 5 on day 0',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Buy on day 0 at 5. best starts at 0.',
            pointers: [{ at: 0, label: 'buy', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'buy', value: '5', tone: 'green' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 1 at 2: 2 − 5 = −3. A loss — best stays 0.',
            pointers: [
              { at: 0, label: 'buy', tone: 'green' },
              { at: 1, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 0, to: 1, tone: 'red', label: '−3' }],
            board: [
              { label: 'profit', value: '2 − 5 = −3', tone: 'red' },
              { label: 'best', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 2 at 8: 8 − 5 = 3. That beats 0 — best is now 3!',
            pointers: [
              { at: 0, label: 'buy', tone: 'green' },
              { at: 2, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 0, to: 2, tone: 'pink', label: '+3' }],
            board: [
              { label: 'profit', value: '8 − 5 = 3', tone: 'pink' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 3 at 4: 4 − 5 = −1. best stays 3.',
            pointers: [
              { at: 0, label: 'buy', tone: 'green' },
              { at: 3, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 0, to: 3, tone: 'red', label: '−1' }],
            board: [
              { label: 'profit', value: '4 − 5 = −1', tone: 'red' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 4 at 1: 1 − 5 = −4. best stays 3.',
            pointers: [
              { at: 0, label: 'buy', tone: 'green' },
              { at: 4, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 0, to: 4, tone: 'red', label: '−4' }],
            board: [
              { label: 'profit', value: '1 − 5 = −4', tone: 'red' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 5 at 3: 3 − 5 = −2. Day 0 is done: its best pair made 3.',
            pointers: [
              { at: 0, label: 'buy', tone: 'green' },
              { at: 5, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 0, to: 5, tone: 'red', label: '−2' }],
            board: [
              { label: 'profit', value: '3 − 5 = −2', tone: 'red' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'buy-day-1',
      label: 'Buy on day 1',
      title: 'Buy on day 1: the winning pair',
      tone: 'blue',
      body: [
        'Move the buy finger to [[green|day 1]] (price 2) and sweep the sell finger again, starting at day 2.',
        'The very first pair, 2 → 8, makes [[pink|6]] — the best of the whole week, though the loops can’t know that yet.',
      ],
      note: 'The code keeps checking: some later pair might still beat 6.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Buying at 2 on day 1',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Buy on day 1 at 2. best is 3, from day 0.',
            pointers: [{ at: 1, label: 'buy', tone: 'green' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'buy', value: '2', tone: 'green' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 2 at 8: 8 − 2 = 6. That beats 3 — best is now 6!',
            pointers: [
              { at: 1, label: 'buy', tone: 'green' },
              { at: 2, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'pink', label: '+6' }],
            board: [
              { label: 'profit', value: '8 − 2 = 6', tone: 'pink' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 3 at 4: 4 − 2 = 2. A profit, but best stays 6.',
            pointers: [
              { at: 1, label: 'buy', tone: 'green' },
              { at: 3, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            hops: [{ from: 1, to: 3, tone: 'blue', label: '+2' }],
            board: [
              { label: 'profit', value: '4 − 2 = 2', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 4 at 1: 1 − 2 = −1. A loss — best stays 6.',
            pointers: [
              { at: 1, label: 'buy', tone: 'green' },
              { at: 4, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 1, to: 4, tone: 'red', label: '−1' }],
            board: [
              { label: 'profit', value: '1 − 2 = −1', tone: 'red' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 5 at 3: 3 − 2 = 1. best stays 6.',
            pointers: [
              { at: 1, label: 'buy', tone: 'green' },
              { at: 5, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 5, tone: 'blue', style: 'ring' },
            ],
            hops: [{ from: 1, to: 5, tone: 'blue', label: '+1' }],
            board: [
              { label: 'profit', value: '3 − 2 = 1', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'other-buy-days',
      label: 'The other buy days',
      title: 'Buy days 2, 3, 4 and 5',
      tone: 'purple',
      body: [
        'Buying at 8 on day 2 only loses money. Buying at 4 on day 3 loses too.',
        'Day 4 buys at 1 and sells at 3 for [[blue|2]] — a profit, but nowhere near 6. Day 5 has no later day, so its sell loop never runs.',
      ],
      note: 'Every one of the 15 pairs got checked, even the hopeless ones.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'The last six pairs',
        rows: [{ values: prices }],
        frames: [
          {
            hint: 'Buy on day 2 at 8, sell on day 3 at 4: 4 − 8 = −4.',
            pointers: [
              { at: 2, label: 'buy', tone: 'green' },
              { at: 3, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 2, to: 3, tone: 'red', label: '−4' }],
            board: [
              { label: 'profit', value: '4 − 8 = −4', tone: 'red' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 4 at 1: 1 − 8 = −7.',
            pointers: [
              { at: 2, label: 'buy', tone: 'green' },
              { at: 4, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 2, to: 4, tone: 'red', label: '−7' }],
            board: [
              { label: 'profit', value: '1 − 8 = −7', tone: 'red' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 5 at 3: 3 − 8 = −5. Buying at the week’s top never pays.',
            pointers: [
              { at: 2, label: 'buy', tone: 'green' },
              { at: 5, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 2, to: 5, tone: 'red', label: '−5' }],
            board: [
              { label: 'profit', value: '3 − 8 = −5', tone: 'red' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Buy on day 3 at 4, sell on day 4 at 1: 1 − 4 = −3.',
            pointers: [
              { at: 3, label: 'buy', tone: 'green' },
              { at: 4, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 3, tone: 'green', style: 'fill' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 3, to: 4, tone: 'red', label: '−3' }],
            board: [
              { label: 'profit', value: '1 − 4 = −3', tone: 'red' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Sell on day 5 at 3: 3 − 4 = −1.',
            pointers: [
              { at: 3, label: 'buy', tone: 'green' },
              { at: 5, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 3, tone: 'green', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 3, to: 5, tone: 'red', label: '−1' }],
            board: [
              { label: 'profit', value: '3 − 4 = −1', tone: 'red' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Buy on day 4 at 1, sell on day 5 at 3: 3 − 1 = 2. Not better than 6.',
            pointers: [
              { at: 4, label: 'buy', tone: 'green' },
              { at: 5, label: 'sell', tone: 'pink' },
            ],
            marks: [
              { from: 4, tone: 'green', style: 'fill' },
              { from: 5, tone: 'blue', style: 'ring' },
            ],
            hops: [{ from: 4, to: 5, tone: 'blue', label: '+2' }],
            board: [
              { label: 'profit', value: '3 − 1 = 2', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: 'Buy on day 5: no day comes after it, so there is nothing to try.',
            pointers: [{ at: 5, label: 'buy', tone: 'green' }],
            marks: [{ from: 5, tone: 'green', style: 'fill' }],
            board: [
              { label: 'pairs tried', value: '15', tone: 'orange' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'return 6', tone: 'pink' },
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
        'Write every pair’s profit in a table: one row per buy day, one column per sell day. Only the top-right half fills in — selling must come later.',
        'The biggest number in it is [[pink|6]]: buy on day 1 at 2, sell on day 2 at 8.',
      ],
      note: 'Answer: 6. Only 5 of the 15 pairs made any profit at all.',
      scene: {
        kind: 'grid',
        headline: 'Row = buy day, column = sell day',
        rowLabels: ['b0', 'b1', 'b2', 'b3', 'b4'],
        colLabels: ['s1', 's2', 's3', 's4', 's5'],
        cells: [
          [-3, 3, -1, -4, -2],
          ['', 6, 2, -1, 1],
          ['', '', -4, -7, -5],
          ['', '', '', -3, -1],
          ['', '', '', '', 2],
        ],
        frames: [
          {
            hint: 'All 15 profits the loops worked out, one row per buy day.',
            marks: [{ r: 0, c: 0, r2: 0, c2: 4, tone: 'green', style: 'ring' }],
            say: { text: 'row b0 = the day-0 sweep', tone: 'green' },
          },
          {
            hint: 'The biggest number is 6: buy on day 1 at 2, sell on day 2 at 8.',
            marks: [
              { r: 1, c: 1, tone: 'pink', style: 'fill' },
              { r: 1, c: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '6', tone: 'pink' },
              { label: 'trade', value: 'buy 2 → sell 8', tone: 'pink' },
            ],
            say: { text: 'the best pair ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many pairs',
      title: 'Pairs pile up fast',
      tone: 'red',
      body: [
        'n days make n × (n − 1) ÷ 2 pairs, so twice as many days means about [[red|four times]] the work.',
        'For one week that doesn’t matter. For years of prices, the one-walk main way wins easily.',
      ],
      note: 'The main way looks at each day just once.',
      scene: {
        kind: 'growth',
        headline: 'Pairs to test, one by one',
        rows: [
          { left: '6 days', right: '15 pairs' },
          { left: '365 days', right: '66,430 pairs' },
          { left: '10,000 days', right: '~50 million pairs' },
        ],
        mood: 'worried',
        footer: 'The main way: just 6, 365 or 10,000 steps.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop is the buy finger; the inner loop is the sell finger, starting one day after buy. best keeps the biggest profit seen.',
      ],
      note: 'sell := buy + 1 is the “sell on a later day” rule.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'best := 0',
            note: 'best profit so far: 0, no trade',
            tone: 'pink',
            role: 'setup',
            why: 'Starting at 0 means a losing trade is never kept — not trading is always allowed.',
          },
          {
            match: 'buy := 0; buy < len(prices)',
            note: 'the buy finger: every day',
            tone: 'green',
            role: 'loop',
            why: 'Instead of tracking the cheapest day so far, this method simply tries **every** day as the buy day.',
          },
          {
            match: 'sell := buy + 1; sell < len(prices)',
            note: 'the sell finger: every later day',
            tone: 'blue',
            role: 'loop',
            why: 'Selling must come after buying, so the sell finger starts one day later — 15 pairs for 6 days.',
          },
          {
            match: 'if prices[sell]-prices[buy] > best',
            note: 'does this pair beat the record?',
            tone: 'orange',
            role: 'compare',
            why: 'Each pair’s profit is sell − buy; only one bigger than the record is worth keeping.',
          },
          {
            match: 'best = prices[sell] - prices[buy]',
            note: 'new best profit',
            tone: 'pink',
            role: 'update',
            why: 'Buying at 2 on day 1 and selling at 8 on day 2 sets the record of 6.',
          },
          {
            match: 'return best',
            note: 'never below 0',
            tone: 'pink',
            role: 'result',
            why: 'After all pairs are tried, best is the biggest profit — or 0 if every trade loses.',
          },
        ],
        cost: {
          time: 'every buy day × every later day → O(n²)',
          space: 'just buy, sell and best → O(1)',
        },
      },
    },
  ],
};

export default spec;
