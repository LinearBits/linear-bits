import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: n = 5, coins [1, 2, 5] → 4 handfuls (5; 2+2+1; 2+1+1+1; 1+1+1+1+1). Counting orders instead gives 9. */

const ways: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [{ label: 'handfuls', values: [1, 0, 0, 0, 0, 0] }],
};

const spec: ScribbleSpec = {
  itemId: 'imp-60-coin-change-ii',
  title: 'How Coin Change II works',
  kicker: 'A sticker machine that takes 5, and jars of 1-, 2- and 5-coins',
  steps: [
    {
      id: 'story',
      label: 'The sticker machine',
      title: 'How many different handfuls?',
      tone: 'teal',
      body: [
        'A sticker machine takes exactly [[orange|5 coins’ worth]]. You have jars full of [[teal|1-, 2- and 5-coins]] — as many as you want of each.',
        'You grab a handful and drop it in. How many **different handfuls** add up to exactly 5?',
      ],
      note: 'A handful is a bunch of coins. The order you drop them in doesn’t matter.',
      scene: {
        kind: 'story',
        headline: 'How many handfuls make exactly 5?',
        props: [
          { icon: 'coin', label: 'Coin jars', sub: '1, 2 and 5', tone: 'teal' },
          { icon: 'magnifier', label: 'Handfuls', sub: 'how many kinds?', tone: 'pink' },
          { icon: 'gift', label: 'Sticker', sub: 'costs exactly 5', tone: 'orange', badge: '5' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'grab', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'drop in', tone: 'faint', dashed: true },
        ],
        footer: 'Count handfuls, not the orders you drop them in.',
      },
    },
    {
      id: 'orders',
      label: 'Orders vs handfuls',
      title: 'Don’t count the same handful twice',
      tone: 'pink',
      body: [
        'Dropping in 2, then 2, then 1 is the [[green|same handful]] as 1, then 2, then 2. It is one handful: two 2s and a 1.',
        'If you count every order, you get [[red|9]] for 5. But there are only **4** different handfuls.',
      ],
      note: 'The hard part is counting each handful exactly once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count for 5',
        cards: [
          {
            title: 'Count orders',
            lines: ['2+2+1, 2+1+2 and 1+2+2', 'all count separately', 'too many!'],
            value: '9',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Count handfuls',
            lines: ['two 2s and a 1', 'is one handful,', 'in any order'],
            value: '4',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
        footer: 'We want the 4.',
      },
    },
    {
      id: 'one-jar',
      label: 'One jar at a time',
      title: 'Open the jars one at a time',
      tone: 'orange',
      body: [
        'Here’s the trick: first allow only [[blue|1-coins]]. Then open the [[orange|2-coin]] jar. Then the [[purple|5-coin]] jar.',
        'When the 2-jar opens, handfuls of 4 = the old handfuls (no 2s) **+** handfuls of 2 with one more 2-coin thrown in.',
      ],
      note: 'handfuls[i] += handfuls[i − coin]',
      scene: {
        kind: 'array',
        headline: 'The 2-jar opens: what happens at 4?',
        rows: [{ label: 'handfuls', values: [1, 1, 2, 2, 1, 1] }],
        frames: [
          {
            hint: 'Box 4 had 1 handful (1+1+1+1). Box 2 has 2 (1+1, 2); add a 2 to each.',
            marks: [
              { from: 4, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 2, to: 4, tone: 'orange', label: '+ a 2-coin' }],
            board: [
              { label: 'no 2 yet', value: '1' },
              { label: 'with a 2', value: '2', tone: 'orange' },
              { label: 'box 4', value: '1 + 2 = 3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the boxes',
      title: 'Jar by jar, box by box',
      tone: 'green',
      body: [
        'One box per amount, 0 to 5. Box 0 starts at [[green|1]]: there is exactly one way to make 0 — the empty handful.',
        'For each jar, walk from the coin’s value up to 5, adding the box **one coin back**.',
      ],
      note: 'Walking up lets a box reuse the same coin again: 4 builds on 2, which already has a 2.',
      scene: {
        ...ways,
        headline: 'Each box += the box one coin back',
        frames: [
          {
            hint: 'Start: box 0 = 1 (the empty handful). Everything else is 0 so far.',
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
          },
          {
            hint: '1-jar: every box adds the box 1 back → 1 handful each (all 1-coins).',
            values: [[1, 1, 1, 1, 1, 1]],
            marks: [{ from: 1, to: 5, tone: 'blue', style: 'fill' }],
            hops: [
              { from: 0, to: 1, tone: 'blue', label: '+' },
              { from: 1, to: 2, tone: 'blue', label: '+' },
              { from: 2, to: 3, tone: 'blue', label: '+' },
              { from: 3, to: 4, tone: 'blue', label: '+' },
              { from: 4, to: 5, tone: 'blue', label: '+' },
            ],
            board: [{ label: 'jar', value: '1-coins', tone: 'blue' }],
          },
          {
            hint: '2-jar, box 2: 1 + box 0 (1) = 2. New handful: one 2-coin.',
            values: [[1, 1, 2, 1, 1, 1]],
            pointers: [{ at: 2, label: 'i', tone: 'teal' }],
            marks: [{ from: 2, tone: 'orange', style: 'fill' }],
            hops: [{ from: 0, to: 2, tone: 'orange', label: '+2' }],
            board: [
              { label: 'jar', value: '2-coins', tone: 'orange' },
              { label: 'box 2', value: '1 + 1 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 3: 1 + box 1 (1) = 2. New handful: 2 + 1.',
            values: [[1, 1, 2, 2, 1, 1]],
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [{ from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ from: 1, to: 3, tone: 'orange', label: '+2' }],
            board: [
              { label: 'jar', value: '2-coins', tone: 'orange' },
              { label: 'box 3', value: '1 + 1 = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 4: 1 + box 2 (2) = 3. New: 2 + 1 + 1 and 2 + 2.',
            values: [[1, 1, 2, 2, 3, 1]],
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [{ from: 4, tone: 'orange', style: 'fill' }],
            hops: [{ from: 2, to: 4, tone: 'orange', label: '+2' }],
            board: [
              { label: 'jar', value: '2-coins', tone: 'orange' },
              { label: 'box 4', value: '1 + 2 = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 5: 1 + box 3 (2) = 3. New: 2 + 1 + 1 + 1 and 2 + 2 + 1.',
            values: [[1, 1, 2, 2, 3, 3]],
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            marks: [{ from: 5, tone: 'orange', style: 'fill' }],
            hops: [{ from: 3, to: 5, tone: 'orange', label: '+2' }],
            board: [
              { label: 'jar', value: '2-coins', tone: 'orange' },
              { label: 'box 5', value: '1 + 2 = 3', tone: 'orange' },
            ],
          },
          {
            hint: '5-jar, box 5: 3 + box 0 (1) = 4. New handful: a single 5-coin.',
            values: [[1, 1, 2, 2, 3, 4]],
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            marks: [
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 0, to: 5, tone: 'purple', label: '+5' }],
            board: [
              { label: 'jar', value: '5-coins', tone: 'purple' },
              { label: 'box 5', value: '3 + 1 = 4', tone: 'pink' },
            ],
            say: { text: '4 different handfuls make 5', tone: 'pink' },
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
        'Box 5 says [[pink|4]]. The four handfuls are: **5**, **2 + 2 + 1**, **2 + 1 + 1 + 1** and **1 + 1 + 1 + 1 + 1**.',
        'Each one was counted exactly once — in the step where its biggest coin’s jar opened.',
      ],
      note: 'Answer: 4 handfuls.',
      scene: {
        ...ways,
        headline: 'Box 5 holds the answer',
        frames: [
          {
            hint: 'The finished boxes: 1, 1, 2, 2, 3, 4.',
            values: [[1, 1, 2, 2, 3, 4]],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'pink' }],
            say: { text: '5  ·  2+2+1  ·  2+1+1+1  ·  1+1+1+1+1', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'loop-order',
      label: 'Why jars go outside',
      title: 'Why the jar loop is on the outside',
      tone: 'purple',
      body: [
        'Opening jars one at a time means every handful is built in one fixed order: [[blue|1s]], then [[orange|2s]], then [[purple|5s]]. So it is counted once.',
        'Swap the loops — amounts outside, coins inside — and any coin can be last at any time. Then 2 + 1 and 1 + 2 both get counted, and 5 gives [[red|9]].',
      ],
      note: 'Same two lines of code, swapped, answer a different question: orders instead of handfuls.',
      scene: {
        kind: 'cards',
        headline: 'Same code, loops swapped',
        cards: [
          {
            title: 'Jars outside',
            lines: ['1s, then 2s, then 5s', 'one order per handful', 'counts handfuls'],
            value: '4 ✓',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
          {
            title: 'Amounts outside',
            lines: ['any coin can go last', '2+1 and 1+2 both count', 'counts orders'],
            value: '9 ✗',
            tone: 'red',
            icon: 'cards',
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
        'After three quick edge cases, the whole idea is two loops — jars outside, amounts inside — and one addition.',
      ],
      note: 'Each jar walks the boxes once.',
      scene: {
        kind: 'code',
        code: 'func makeChange(n int, coins []int) int64 {\n\tif n < 0 {\n\t\treturn 0\n\t}\n\tif n == 0 {\n\t\treturn 1\n\t}\n\tif len(coins) == 0 {\n\t\treturn 0\n\t}\n\tdp := make([]int64, n+1)\n\tdp[0] = 1\n\tfor _, coin := range coins {\n\t\tfor i := coin; i <= n; i++ {\n\t\t\tdp[i] += dp[i-coin]\n\t\t}\n\t}\n\treturn dp[n]\n}\n',
        notes: [
          {
            match: 'if n < 0',
            note: 'a negative amount: no handful works',
            tone: 'red',
            role: 'guard',
            why: 'You can’t drop a negative amount of money in the machine, so there are zero handfuls.',
          },
          {
            match: 'return 0',
            note: 'zero handfuls',
            tone: 'red',
            role: 'result',
            why: 'No pile of coins adds up to a negative number.',
          },
          {
            match: 'if n == 0',
            note: 'amount 0: just the empty handful',
            tone: 'green',
            role: 'guard',
            why: 'Paying 0 needs no coins — the empty handful is exactly one way.',
          },
          {
            match: 'return 1',
            note: 'one way: drop in nothing',
            tone: 'green',
            role: 'result',
            why: 'The empty handful counts as one handful, even with no jars.',
          },
          {
            match: 'if len(coins) == 0',
            note: 'no jars at all: nothing works',
            tone: 'red',
            role: 'guard',
            why: 'With no coins at all, a positive amount can never be made.',
          },
          {
            match: 'return 0',
            note: 'zero handfuls',
            tone: 'red',
            role: 'result',
            why: 'Nothing to grab means no handful reaches the amount.',
          },
          {
            match: 'dp := make',
            note: 'one box per amount, 0 to n',
            tone: 'green',
            role: 'setup',
            why: 'Box i will count the different handfuls that make exactly i with the jars opened so far.',
          },
          {
            match: 'dp[0] = 1',
            note: 'box 0: the empty handful',
            tone: 'green',
            role: 'store',
            why: 'Every handful grows from the empty one, so box 0 is the [[green|1]] that all counts build on.',
          },
          {
            match: 'range coins',
            note: 'open one jar at a time (outside!)',
            tone: 'purple',
            role: 'loop',
            why: 'Jars open in a fixed order, so each handful is built only one way and never counted twice.',
          },
          {
            match: 'for i := coin',
            note: 'walk up from the coin’s value',
            tone: 'teal',
            role: 'loop',
            why: 'Amounts smaller than the coin can’t use it, so the walk starts at the coin itself.',
          },
          {
            match: 'dp[i] += dp[i-coin]',
            note: 'add handfuls one coin back',
            tone: 'orange',
            role: 'update',
            why: 'Old handfuls without this coin stay; new ones are the handfuls of i − coin with one more of this coin.',
          },
          {
            match: 'return dp[n]',
            note: 'the last box is the answer',
            tone: 'pink',
            role: 'result',
            why: 'For 5 with coins 1, 2, 5 the box says [[pink|4]] handfuls.',
          },
        ],
        cost: {
          time: 'every jar × every amount → O(amount × coins)',
          space: 'one box per amount → O(amount)',
        },
      },
    },
  ],
};

export default spec;
