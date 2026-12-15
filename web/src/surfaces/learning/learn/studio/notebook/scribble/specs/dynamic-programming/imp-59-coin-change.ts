import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: coins [1, 3, 4], amount 6 → 2 coins (3 + 3). Side case: coins [2], amount 3 → −1. */

const inf = '∞';
const empty = '';

const chart: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'fewest', values: [0, inf, inf, inf, inf, inf, inf] }],
};

const spec: ScribbleSpec = {
  itemId: 'imp-59-coin-change',
  title: 'How Coin Change works',
  kicker: 'Coins of 1, 3 and 4, a bus fare of 6, and a very small pocket',
  steps: [
    {
      id: 'story',
      label: 'The bus fare',
      title: 'Pay the fare with fewest coins',
      tone: 'teal',
      body: [
        'In Coinland the coins are worth [[teal|1, 3 and 4]], and you can use as many of each as you like.',
        'The bus costs exactly [[orange|6]] and the driver gives no change. Your pocket is tiny, so: what is the **fewest coins** that make exactly 6?',
      ],
      note: 'If no mix of coins makes the amount, the answer is −1.',
      scene: {
        kind: 'story',
        headline: 'Fewest coins that make exactly 6?',
        props: [
          { icon: 'coin', label: 'Coins', sub: 'worth 1, 3, 4', tone: 'teal' },
          { icon: 'ticket', label: 'Bus fare', sub: 'exactly 6', tone: 'orange', badge: '6' },
          { icon: 'backpack', label: 'Tiny pocket', sub: 'fewest coins', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pay', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Any coin can be used again and again.',
      },
    },
    {
      id: 'greedy',
      label: 'Biggest coin first?',
      title: 'The biggest-coin trap',
      tone: 'pink',
      body: [
        'The obvious move: grab the [[red|biggest coin]] that fits, again and again. 4 fits, then 1, then 1. That is 3 coins.',
        'But [[green|3 + 3]] also makes 6 — with only **2 coins**. Grabbing big first can paint you into a corner.',
      ],
      note: 'This “grab the biggest” plan is called greedy, and it can lose. So we check every coin, every time.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pay 6',
        cards: [
          {
            title: 'Biggest first',
            lines: ['take 4, 2 left', 'then 1, then 1', '4 + 1 + 1 = 6'],
            value: '3 coins',
            tone: 'red',
            icon: 'coin',
          },
          {
            title: 'Two threes',
            lines: ['skip the 4', '3 + 3 = 6'],
            value: '2 coins',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'So how do we find the best mix without guessing?',
      },
    },
    {
      id: 'last-coin',
      label: 'The last coin',
      title: 'Think about the last coin',
      tone: 'orange',
      body: [
        'Whatever the best way to pay 6 is, it ends with **one last coin**: a [[blue|1]], a [[orange|3]] or a [[purple|4]].',
        'Before that coin you had paid 5, 3 or 2. So fewest(6) = 1 + the smallest of fewest(5), fewest(3) and fewest(2).',
      ],
      note: 'fewest(a) = 1 + smallest fewest(a − coin), over every coin that fits.',
      scene: {
        kind: 'array',
        headline: 'The last coin into 6 came from 5, 3 or 2',
        rows: [{ label: 'fewest', values: [empty, empty, empty, empty, empty, empty, '?'] }],
        frames: [
          {
            hint: 'Add a 1-coin to 5, a 3-coin to 3, or a 4-coin to 2 — all land on 6.',
            marks: [{ from: 6, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 5, to: 6, tone: 'blue', label: '+1' },
              { from: 3, to: 6, tone: 'orange', label: '+3' },
              { from: 2, to: 6, tone: 'purple', label: '+4' },
            ],
            say: { text: 'fewest(6) = 1 + smallest of the three', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the chart',
      title: 'Fill the chart from 0 up to 6',
      tone: 'green',
      body: [
        'Make one box per amount. Paying 0 takes [[green|0 coins]]; every other box starts at [[red|∞]], meaning “no way found yet”.',
        'Then go up from 1 to 6. In each box, try every coin as the last coin and **keep the smallest** count.',
      ],
      note: 'Each box only looks left, at amounts already solved.',
      scene: {
        ...chart,
        headline: 'Each box = 1 + best box one coin back',
        frames: [
          {
            hint: 'Start: paying 0 needs 0 coins. Every other amount is ∞ for now.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 6, tone: 'red', style: 'fill' },
            ],
          },
          {
            hint: 'Pay 1: only the 1-coin fits. Box 0 + 1 coin = 1.',
            values: [[0, 1, inf, inf, inf, inf, inf]],
            pointers: [{ at: 1, label: 'a', tone: 'teal' }],
            marks: [{ from: 1, tone: 'orange', style: 'fill' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '+1' }],
            board: [
              { label: 'coin 1', value: '0 + 1 = 1', tone: 'blue' },
              { label: 'coin 3', value: 'too big' },
              { label: 'coin 4', value: 'too big' },
            ],
          },
          {
            hint: 'Pay 2: again only the 1-coin fits. Box 1 + 1 coin = 2.',
            values: [[0, 1, 2, inf, inf, inf, inf]],
            pointers: [{ at: 2, label: 'a', tone: 'teal' }],
            marks: [{ from: 2, tone: 'orange', style: 'fill' }],
            hops: [{ from: 1, to: 2, tone: 'blue', label: '+1' }],
            board: [
              { label: 'coin 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'coin 3', value: 'too big' },
              { label: 'coin 4', value: 'too big' },
            ],
          },
          {
            hint: 'Pay 3: the 1-coin gives 2 + 1 = 3, but one 3-coin alone does it. Keep 1.',
            values: [[0, 1, 2, 1, inf, inf, inf]],
            pointers: [{ at: 3, label: 'a', tone: 'teal' }],
            marks: [{ from: 3, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 2, to: 3, tone: 'blue', label: '+1' },
              { from: 0, to: 3, tone: 'orange', label: '+3' },
            ],
            board: [
              { label: 'coin 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'coin 3', value: '0 + 1 = 1', tone: 'orange' },
              { label: 'coin 4', value: 'too big' },
            ],
          },
          {
            hint: 'Pay 4: coin 1 gives 2, coin 3 gives 2, one 4-coin gives 1. Keep 1.',
            values: [[0, 1, 2, 1, 1, inf, inf]],
            pointers: [{ at: 4, label: 'a', tone: 'teal' }],
            marks: [{ from: 4, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 3, to: 4, tone: 'blue', label: '+1' },
              { from: 1, to: 4, tone: 'orange', label: '+3' },
              { from: 0, to: 4, tone: 'purple', label: '+4' },
            ],
            board: [
              { label: 'coin 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'coin 3', value: '1 + 1 = 2', tone: 'orange' },
              { label: 'coin 4', value: '0 + 1 = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Pay 5: coin 1 gives 2, coin 3 gives 3, coin 4 gives 2. Keep 2.',
            values: [[0, 1, 2, 1, 1, 2, inf]],
            pointers: [{ at: 5, label: 'a', tone: 'teal' }],
            marks: [{ from: 5, tone: 'orange', style: 'fill' }],
            hops: [
              { from: 4, to: 5, tone: 'blue', label: '+1' },
              { from: 2, to: 5, tone: 'orange', label: '+3' },
              { from: 1, to: 5, tone: 'purple', label: '+4' },
            ],
            board: [
              { label: 'coin 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'coin 3', value: '2 + 1 = 3', tone: 'orange' },
              { label: 'coin 4', value: '1 + 1 = 2', tone: 'purple' },
            ],
          },
          {
            hint: 'Pay 6: coin 1 gives 3, coin 3 gives 1 + 1 = 2, coin 4 gives 3. Keep 2!',
            values: [[0, 1, 2, 1, 1, 2, 2]],
            pointers: [{ at: 6, label: 'a', tone: 'teal' }],
            marks: [
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 5, to: 6, tone: 'blue', label: '+1' },
              { from: 3, to: 6, tone: 'orange', label: '+3' },
              { from: 2, to: 6, tone: 'purple', label: '+4' },
            ],
            board: [
              { label: 'coin 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'coin 3', value: '1 + 1 = 2', tone: 'orange' },
              { label: 'coin 4', value: '2 + 1 = 3', tone: 'purple' },
            ],
            say: { text: 'The fare of 6 needs just 2 coins', tone: 'pink' },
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
        'Box 6 says [[pink|2]]. Follow where it came from: a 3-coin on top of box 3, and box 3 was a 3-coin on top of box 0.',
        'So the 2 coins are **3 + 3**. The biggest coin, 4, is not even used.',
      ],
      note: 'Answer: 2 coins (3 + 3).',
      scene: {
        ...chart,
        headline: 'Follow the hops back from 6',
        frames: [
          {
            hint: '0 → 3 with a 3-coin, then 3 → 6 with another 3-coin.',
            values: [[0, 1, 2, 1, 1, 2, 2]],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 3, tone: 'orange', label: '+3' },
              { from: 3, to: 6, tone: 'orange', label: '+3' },
            ],
            board: [
              { label: 'answer', value: '2 coins', tone: 'pink' },
              { label: 'coins', value: '3 + 3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'impossible',
      label: 'When it can’t be done',
      title: 'When no mix works',
      tone: 'red',
      body: [
        'Now imagine only [[orange|2-coins]] exist and the fare is 3. No pile of 2s ever makes 3.',
        'The chart notices by itself: box 3 can only build on box 1, which is still [[red|∞]]. And ∞ + 1 is no better than ∞.',
      ],
      note: 'A box still at ∞ at the end means “impossible”, so the code returns −1.',
      scene: {
        kind: 'array',
        headline: 'Coins [2], fare 3',
        rows: [{ label: 'fewest', values: [0, inf, inf, inf] }],
        frames: [
          {
            hint: 'Start: box 0 is 0 coins, the rest are ∞.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, to: 3, tone: 'red', style: 'fill' },
            ],
          },
          {
            hint: 'Pay 1: a 2-coin is too big. Box 1 stays ∞.',
            pointers: [{ at: 1, label: 'a', tone: 'teal' }],
            marks: [{ from: 1, tone: 'red', style: 'cross' }],
            board: [{ label: 'coin 2', value: 'too big' }],
          },
          {
            hint: 'Pay 2: one 2-coin on top of box 0 → 1 coin.',
            values: [[0, inf, 1, inf]],
            pointers: [{ at: 2, label: 'a', tone: 'teal' }],
            marks: [{ from: 2, tone: 'orange', style: 'fill' }],
            hops: [{ from: 0, to: 2, tone: 'orange', label: '+2' }],
            board: [{ label: 'coin 2', value: '0 + 1 = 1', tone: 'orange' }],
          },
          {
            hint: 'Pay 3: a 2-coin builds on box 1, which is ∞. Box 3 stays ∞ → return −1.',
            pointers: [{ at: 3, label: 'a', tone: 'teal' }],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 1, to: 3, tone: 'red', label: '∞ + 1' }],
            board: [{ label: 'answer', value: '−1', tone: 'red' }],
            say: { text: 'Still ∞ at the end → no mix works → −1', tone: 'red' },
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
        'The chart is a slice called dp. ∞ is just a huge number, so “∞ + 1” is never smaller than ∞.',
      ],
      note: 'Every amount tries every coin once — no guessing, no greedy trap.',
      scene: {
        kind: 'code',
        code: 'func coinChange(coins []int, amount int) int {\n\tconst inf = 1 << 30\n\tdp := make([]int, amount+1)\n\tfor i := 1; i <= amount; i++ {\n\t\tdp[i] = inf\n\t}\n\tfor a := 1; a <= amount; a++ {\n\t\tfor _, c := range coins {\n\t\t\tif c <= a && dp[a-c]+1 < dp[a] {\n\t\t\t\tdp[a] = dp[a-c] + 1\n\t\t\t}\n\t\t}\n\t}\n\tif dp[amount] == inf {\n\t\treturn -1\n\t}\n\treturn dp[amount]\n}\n',
        notes: [
          {
            match: 'const inf',
            note: '∞: a huge number for “no way yet”',
            tone: 'red',
            role: 'setup',
            why: 'A box nobody can reach must lose every “smaller?” test, so it starts bigger than any real coin count.',
          },
          {
            match: 'dp := make',
            note: 'the chart: one box per amount, dp[0] = 0',
            tone: 'green',
            role: 'setup',
            why: 'Box 0 stays at [[green|0]]: paying nothing takes no coins, and every other amount builds on it.',
          },
          {
            match: 'for i := 1; i <= amount; i++ {',
            note: 'boxes 1 to 6…',
            tone: 'red',
            role: 'loop',
            why: 'Every amount except 0 has to start as “no way found yet” before the real filling begins.',
          },
          {
            match: 'dp[i] = inf',
            note: 'every other box starts at ∞',
            tone: 'red',
            role: 'store',
            why: 'Starting at [[red|∞]] means the first coin that truly fits will always win.',
          },
          {
            match: 'for a := 1',
            note: 'fill amounts from small to big',
            tone: 'teal',
            role: 'loop',
            why: 'fewest(6) needs fewest(5), fewest(3) and fewest(2), so smaller amounts must be filled first.',
          },
          {
            match: 'range coins',
            note: 'try each coin as the last coin',
            tone: 'blue',
            role: 'loop',
            why: 'The best way to pay ends with one last coin — a 1, a 3 or a 4 — so every one gets a try.',
          },
          {
            match: 'dp[a-c]+1 < dp[a]',
            note: 'fits, and beats what the box holds?',
            tone: 'orange',
            role: 'compare',
            why: 'The coin must not be bigger than the amount, and its pile (one coin on top of box a − c) must be smaller.',
          },
          {
            match: 'dp[a] = dp[a-c] + 1',
            note: 'keep the smaller count',
            tone: 'orange',
            role: 'store',
            why: 'Box 6 gets 1 + box 3 = [[pink|2]]: a 3-coin on top of the best way to pay 3.',
          },
          {
            match: 'if dp[amount] == inf',
            note: 'still ∞: no mix works → −1',
            tone: 'red',
            role: 'guard',
            why: 'With only 2-coins, box 3 never gets out of [[red|∞]] — that is the sign that no pile pays the fare.',
          },
          {
            match: 'return -1',
            note: 'the fare can’t be paid exactly',
            tone: 'red',
            role: 'result',
            why: 'The problem asks for −1 when no mix of coins adds up to the amount.',
          },
          {
            match: 'return dp[amount]',
            note: 'the last box is the answer',
            tone: 'pink',
            role: 'result',
            why: 'For a fare of 6 with coins 1, 3, 4 the box says [[pink|2]]: 3 + 3.',
          },
        ],
        cost: {
          time: 'each amount tries each coin → O(amount × coins)',
          space: 'one box per amount → O(amount)',
        },
      },
    },
  ],
};

export default spec;
