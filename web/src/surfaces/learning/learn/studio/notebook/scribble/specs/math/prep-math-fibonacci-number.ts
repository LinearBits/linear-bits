import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 7 → 13.
 * Trace from the catalog solution: prev, cur = 0, 1;
 *   i=2 → (1, 1); i=3 → (1, 2); i=4 → (2, 3); i=5 → (3, 5); i=6 → (5, 8); i=7 → (8, 13) → 13.
 * Naive recursion call counts (run): F(4) 9, F(5) 15, F(10) 177, F(20) 21891, F(30) 2692537.
 * Limits run: F(92) = 7540113804746346429 fits int64; F(93) = 12200160415121876738 does not.
 */

const tree = {
  a: 'F(4)',
  b: 'F(3)',
  c: 'F(2)',
  d: 'F(2)',
  e: 'F(1)',
  f: 'F(1)',
  g: 'F(0)',
  h: 'F(1)',
  i: 'F(0)',
};

const spec: ScribbleSpec = {
  itemId: 'prep-math-fibonacci-number',
  title: 'How Fibonacci works',
  kicker: 'A number chain where each link is the sum of the two before it',
  steps: [
    {
      id: 'story',
      label: 'The number chain',
      title: 'Each number adds the two before it',
      tone: 'teal',
      body: [
        'A chain of numbers starts with **0** and **1**. Every new link is the two links before it added together: 0, 1, 1, 2, 3, 5, 8 …',
        'This is the Fibonacci chain. Pinecones and sunflowers grow their spirals in these numbers. What is link number 7, [[green|F(7)]]?',
      ],
      note: 'Links are counted from 0: F(0) = 0, F(1) = 1, F(2) = 1, F(3) = 2.',
      scene: {
        kind: 'story',
        headline: 'F(n) = F(n − 1) + F(n − 2)',
        props: [
          { icon: 'chain', label: 'First links', sub: '0 and 1', tone: 'blue' },
          { icon: 'scroll', label: 'The rule', sub: 'add the last two', tone: 'orange' },
          { icon: 'tree', label: 'Link 7', sub: 'F(7) = ?', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'repeat', tone: 'faint', dashed: true },
        ],
        footer: 'n goes up to 92, so the answer can get huge.',
      },
    },
    {
      id: 'tree',
      label: 'Ask the rule',
      title: 'Following the rule backwards repeats work',
      tone: 'red',
      body: [
        'The rule says F(4) = F(3) + F(2). So ask for F(3) and F(2). F(3) asks for F(2) and F(1) … Every question splits in two.',
        'Look closely: [[orange|F(2)]] is worked out twice, and F(1) three times. The same small answers get rebuilt again and again.',
      ],
      scene: {
        kind: 'graph',
        headline: 'All the questions F(4) asks',
        directed: true,
        nodes: [
          { id: 'a', x: 50, y: 8 },
          { id: 'b', x: 28, y: 34 },
          { id: 'c', x: 74, y: 34 },
          { id: 'd', x: 14, y: 60 },
          { id: 'e', x: 42, y: 60 },
          { id: 'f', x: 64, y: 60 },
          { id: 'g', x: 86, y: 60 },
          { id: 'h', x: 6, y: 88 },
          { id: 'i', x: 24, y: 88 },
        ],
        edges: [
          { from: 'a', to: 'b' },
          { from: 'a', to: 'c' },
          { from: 'b', to: 'd' },
          { from: 'b', to: 'e' },
          { from: 'c', to: 'f' },
          { from: 'c', to: 'g' },
          { from: 'd', to: 'h' },
          { from: 'd', to: 'i' },
        ],
        frames: [
          {
            hint: 'F(4) asks two questions. Each one asks two more, down to F(1) and F(0).',
            labels: tree,
            nodes: { a: 'current' },
            board: [{ label: 'calls', value: '9' }],
          },
          {
            hint: 'F(2) appears twice. The whole F(2) branch is built two times.',
            labels: tree,
            tones: { c: 'orange', d: 'orange' },
            nodes: { c: 'frontier', d: 'frontier' },
            board: [{ label: 'calls', value: '9' }],
          },
          {
            hint: 'Answers flow back up: F(2) = 1, F(3) = 2, F(4) = 3.',
            labels: tree,
            tags: { a: '3', b: '2', c: '1', d: '1', e: '1', f: '1', g: '0', h: '1', i: '0' },
            nodes: { a: 'done', b: 'done', c: 'done', d: 'done' },
            board: [
              { label: 'F(4)', value: '3', tone: 'green' },
              { label: 'calls', value: '9', tone: 'red' },
            ],
            say: { text: '9 calls for a 3: lots of repeated work', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'growth',
      label: 'It explodes',
      title: 'The questions pile up fast',
      tone: 'orange',
      body: [
        'Each extra link makes the work about 1.6 times bigger. F(30) asks over [[red|2.6 million]] questions.',
        'But to build the chain forward, F(30) needs only 29 additions: one per new link.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Questions asked by the backwards rule',
        icon: 'chain',
        mood: 'dizzy',
        rows: [
          { left: 'F(5)', right: '15 calls' },
          { left: 'F(10)', right: '177 calls' },
          { left: 'F(20)', right: '21,891 calls' },
          { left: 'F(30)', right: '2,692,537 calls' },
        ],
        footer: 'Building forward: F(30) takes just 29 steps.',
      },
    },
    {
      id: 'two-numbers',
      label: 'Keep just two',
      title: 'You only need the last two links',
      tone: 'purple',
      body: [
        'Build the chain forward instead. And notice: a new link only looks at the [[purple|two links]] just before it.',
        'So we never need the whole chain. Two hands are enough: **prev** holds the older link, **cur** the newer one.',
      ],
      scene: {
        kind: 'cards',
        headline: 'How much of the chain to keep?',
        cards: [
          {
            title: 'Whole chain',
            lines: ['write every link down', 'F(92) needs 93 boxes', 'most never used again'],
            value: 'n boxes',
            tone: 'orange',
            icon: 'chain',
          },
          {
            title: 'Two hands',
            lines: ['prev and cur', 'slide them forward', 'drop the old link'],
            value: '2 boxes',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide the pair',
      title: 'Slide prev and cur along the chain',
      tone: 'blue',
      body: [
        'Each step, the pair slides one link forward: the new **prev** is the old **cur**, and the new [[blue|cur]] is prev + cur.',
      ],
      note: 'Go swaps both at once: prev, cur = cur, prev+cur. No helper box needed.',
      scene: {
        kind: 'array',
        headline: 'prev, cur = cur, prev + cur',
        rows: [{ label: 'F', values: [0, 1, '', '', '', '', '', ''] }],
        frames: [
          {
            hint: 'Start: prev = F(0) = 0 and cur = F(1) = 1.',
            pointers: [
              { at: 0, label: 'prev', tone: 'purple' },
              { at: 1, label: 'cur', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'prev', value: '0' },
              { label: 'cur', value: '1' },
            ],
          },
          {
            hint: 'i = 2: new cur = 0 + 1 = 1. prev slides to the old cur.',
            values: [[0, 1, 1, '', '', '', '', '']],
            pointers: [
              { at: 1, label: 'prev', tone: 'purple' },
              { at: 2, label: 'cur', tone: 'blue' },
            ],
            marks: [{ from: 1, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'i', value: '2' },
              { label: 'prev', value: '1' },
              { label: 'cur', value: '0 + 1 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 3: new cur = 1 + 1 = 2.',
            values: [[0, 1, 1, 2, '', '', '', '']],
            pointers: [
              { at: 2, label: 'prev', tone: 'purple' },
              { at: 3, label: 'cur', tone: 'blue' },
            ],
            marks: [{ from: 2, to: 3, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'i', value: '3' },
              { label: 'prev', value: '1' },
              { label: 'cur', value: '1 + 1 = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 4: new cur = 1 + 2 = 3.',
            values: [[0, 1, 1, 2, 3, '', '', '']],
            pointers: [
              { at: 3, label: 'prev', tone: 'purple' },
              { at: 4, label: 'cur', tone: 'blue' },
            ],
            marks: [{ from: 3, to: 4, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'i', value: '4' },
              { label: 'prev', value: '2' },
              { label: 'cur', value: '1 + 2 = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 5: new cur = 2 + 3 = 5.',
            values: [[0, 1, 1, 2, 3, 5, '', '']],
            pointers: [
              { at: 4, label: 'prev', tone: 'purple' },
              { at: 5, label: 'cur', tone: 'blue' },
            ],
            marks: [{ from: 4, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'i', value: '5' },
              { label: 'prev', value: '3' },
              { label: 'cur', value: '2 + 3 = 5', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 6: new cur = 3 + 5 = 8.',
            values: [[0, 1, 1, 2, 3, 5, 8, '']],
            pointers: [
              { at: 5, label: 'prev', tone: 'purple' },
              { at: 6, label: 'cur', tone: 'blue' },
            ],
            marks: [{ from: 5, to: 6, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'i', value: '6' },
              { label: 'prev', value: '5' },
              { label: 'cur', value: '3 + 5 = 8', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 7: new cur = 5 + 8 = 13. i has reached n = 7: stop.',
            values: [[0, 1, 1, 2, 3, 5, 8, 13]],
            pointers: [
              { at: 6, label: 'prev', tone: 'purple' },
              { at: 7, label: 'cur', tone: 'blue' },
            ],
            marks: [
              { from: 6, to: 7, tone: 'blue', style: 'bracket' },
              { from: 7, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'i', value: '7' },
              { label: 'prev', value: '8' },
              { label: 'cur', value: '5 + 8 = 13', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'The ends',
      title: 'The two ends of the range',
      tone: 'yellow',
      body: [
        'For n = 0 or 1 there is nothing to add: the answer is just **n**, so the code returns it before the loop.',
        'At the top, F(92) is the last link that fits in Go’s 64-bit int. F(93) would [[red|burst]] it, so n stops at 92.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Smallest and biggest n',
        cards: [
          {
            title: 'n = 0 or 1',
            lines: ['the chain starts 0, 1', 'return n right away', 'no loop at all'],
            value: 'n',
            tone: 'yellow',
          },
          {
            title: 'n = 92',
            lines: ['7540113804746346429', '19 digits, still fits', 'F(93) would not'],
            value: 'biggest',
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Link 7 is 13',
      tone: 'green',
      body: [
        'The two hands slid six times, from (0, 1) to (8, 13). So [[green|F(7) = 13]], after just six additions.',
      ],
      scene: {
        kind: 'array',
        headline: 'The chain up to F(7)',
        rows: [{ label: 'F', values: [0, 1, 1, 2, 3, 5, 8, 13] }],
        frames: [
          {
            hint: 'Each box is the sum of the two before it. The last box is F(7).',
            marks: [{ from: 7, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '13', tone: 'green' }],
            say: { text: 'two hands, six additions, no repeats ✓', tone: 'green' },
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
        'prev and cur are the two hands. Each turn of the loop slides them one link along the chain.',
      ],
      scene: {
        kind: 'code',
        code: 'func fibonacciNumber(n int) int {\n\tif n <= 1 {\n\t\treturn n\n\t}\n\tprev, cur := 0, 1\n\tfor i := 2; i <= n; i++ {\n\t\tprev, cur = cur, prev+cur\n\t}\n\treturn cur\n}\n',
        notes: [
          {
            match: 'if n <= 1',
            note: 'F(0) = 0, F(1) = 1: answer is n',
            tone: 'yellow',
            role: 'guard',
            why: 'The first two links have nothing before them to add, and each one simply equals n.',
          },
          {
            match: 'return n',
            note: 'the link is n itself',
            tone: 'yellow',
            role: 'result',
            why: 'F(0) is 0 and F(1) is 1, so n is already the answer.',
          },
          {
            match: 'prev, cur := 0, 1',
            note: 'the two hands start on 0 and 1',
            tone: 'purple',
            role: 'setup',
            why: 'A new link only needs the two before it, so two hands replace the whole chain.',
          },
          {
            match: 'for i := 2; i <= n; i++',
            note: 'one step per new link',
            tone: 'blue',
            role: 'loop',
            why: 'Links 2 to n each need one addition: six turns for F(7), not millions of repeated questions.',
          },
          {
            match: 'prev, cur = cur, prev+cur',
            note: 'slide the pair one link on',
            tone: 'blue',
            role: 'move',
            why: 'Both sides are worked out first, so the old cur becomes prev while the new cur is their sum: (5, 8) → (8, 13).',
          },
          {
            match: 'return cur',
            note: 'cur now holds F(n)',
            tone: 'green',
            role: 'result',
            why: 'After the last slide the newer hand rests on link n: [[green|F(7) = 13]].',
          },
        ],
        cost: {
          time: 'one addition per link → O(n)',
          space: 'just two hands, prev and cur → O(1)',
        },
      },
    },
  ],
};

export default spec;
