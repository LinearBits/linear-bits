import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference one): list 6 → 2 → 9 → 4 → 9 → 1, val = 9 → the node at
 * index 2, which reads on 9 → 4 → 9 → 1.
 * Instrumented recursive solution (depth = calls on the stack):
 *   depth 1 at 6 (no) → call · depth 2 at 2 (no) → call · depth 3 at 9 (yes) → return it
 *   depth 2 passes back the 9 · depth 1 passes back the 9 → index 2
 * Miss: val = 5 → depths 1–6 at 6, 2, 9, 4, 9, 1 (all no), depth 7 gets nil → returns nil,
 *   passed back by depths 6, 5, 4, 3, 2, 1 → return nil.
 */

const VALUES: Record<string, string> = {
  n0: '6',
  n1: '2',
  n2: '9',
  n3: '4',
  n4: '9',
  n5: '1',
};

const train: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'n0', x: 4, y: 50 },
    { id: 'n1', x: 19, y: 50 },
    { id: 'n2', x: 34, y: 50 },
    { id: 'n3', x: 49, y: 50 },
    { id: 'n4', x: 64, y: 50 },
    { id: 'n5', x: 79, y: 50 },
    { id: 'nil', x: 94, y: 50 },
  ],
  edges: [
    { from: 'n0', to: 'n1' },
    { from: 'n1', to: 'n2' },
    { from: 'n2', to: 'n3' },
    { from: 'n3', to: 'n4' },
    { from: 'n4', to: 'n5' },
    { from: 'n5', to: 'nil' },
  ],
};

const ORDER = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'nil'];

type Edge = NonNullable<GraphFrame['edges']>[number];
const ask = (from: string, to: string): Edge => ({ from, to, tone: 'blue' });

/**
 * The call looking at `at` (ringed), the calls still waiting on it (purple),
 * and the call stack as a strip — one item per waiting call, newest on top.
 */
function calls(
  at: string,
  tone: 'blue' | 'pink' | 'red' = 'blue',
): Pick<GraphFrame, 'labels' | 'nodes' | 'tones' | 'tags' | 'strip'> {
  const waiting = ORDER.slice(0, ORDER.indexOf(at));
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of waiting) {
    nodes[id] = 'visited';
    tones[id] = 'purple';
  }
  nodes[at] = 'current';
  tones[at] = tone;
  return {
    labels: VALUES,
    nodes,
    tones,
    tags: { [at]: 'head' },
    strip: { label: 'stack', items: [...waiting, at].map((id) => VALUES[id] ?? 'nil') },
  };
}

/** After a call returned: the calls still waiting, the found car in pink. */
function passing(
  waiting: string[],
  found: string | null,
): Pick<GraphFrame, 'labels' | 'nodes' | 'tones' | 'tags' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: Record<string, string> = {};
  for (const id of waiting) {
    nodes[id] = 'visited';
    tones[id] = 'purple';
  }
  const top = waiting.at(-1);
  if (top) {
    nodes[top] = 'current';
    tags[top] = 'gets';
  }
  if (found) {
    tones[found] = 'pink';
    tags[found] = 'ret';
  }
  return {
    labels: VALUES,
    nodes,
    tones,
    tags,
    strip: { label: 'stack', items: waiting.map((id) => VALUES[id] ?? 'nil') },
  };
}

const check = (car: string, val: number, yes: boolean) => ({
  label: 'check',
  value: `${car} == ${val}? ${yes ? 'yes' : 'no'}`,
  tone: yes ? ('green' as const) : ('red' as const),
});

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-find-node',
  solution: {
    approachId: 'recursive-node-search',
    label: 'Recursive node search',
    file: 'variants/recursive-node-search.go',
  },
  title: 'Find Node by asking down the train',
  kicker: 'Each car checks its own number, then asks the rest of the train',
  steps: [
    {
      id: 'story',
      label: 'The toy train',
      title: 'Find the first car painted 9',
      tone: 'teal',
      body: [
        'Your toy train has six cars hooked one behind the other, painted [[teal|6, 2, 9, 4, 9, 1]]. Find the **first** car painted 9.',
        'Hand back that car itself — and since it is still hooked to the cars behind it, the rest of the train comes along.',
      ],
      note: 'If no car has the number, hand back nothing (nil).',
      scene: {
        kind: 'story',
        headline: 'Which car is the first 9?',
        props: [
          { icon: 'car', label: 'Toy train', sub: '6 2 9 4 9 1', tone: 'teal', badge: '6' },
          { icon: 'magnifier', label: 'Look for', sub: 'the number 9', tone: 'purple' },
          { icon: 'gift', label: 'Hand back', sub: 'car + the rest', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: each car asks the cars behind it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Slide a finger, or pass the question?',
      tone: 'pink',
      body: [
        'The main way slides one finger from car to car in a loop, checking each number.',
        'This way, each car checks [[purple|only its own number]]. If it is not the 9, it [[blue|asks the train behind it]] the very same question, and passes back whatever answer comes. The function calls itself: that is **recursion**.',
      ],
      note: 'Same cars checked, same answer. The cost: every asking car waits until the answer comes back.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the first 9',
        cards: [
          {
            title: 'Linear scan',
            lines: ['one finger on the train', 'check, then slide along', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'car',
          },
          {
            title: 'Ask the rest',
            lines: ['check my own car', 'not it? ask the rest', 'pass the answer back'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'phone',
            wins: true,
          },
        ],
        footer: 'Both check each car at most once: O(n) time.',
      },
    },
    {
      id: 'idea',
      label: 'One car, one question',
      title: 'Answer now, or ask the rest',
      tone: 'orange',
      body: [
        'A call to findNode looks at **one** car, the head. Two cases answer at once: there is no car (nil), or the car is the 9. Either way, hand back head.',
        'Otherwise the answer is somewhere behind — so ask [[blue|findNode(head.Next, 9)]]: the same question about a train one car shorter.',
      ],
      note: 'Every call makes the train shorter, so the asking must stop: at the 9, or at nil.',
      scene: {
        ...train,
        headline: 'The head car, and the rest of the train',
        frames: [
          {
            hint: 'This call only looks at the head, the 6. Is it nil or the 9? Neither.',
            labels: VALUES,
            nodes: { n0: 'current' },
            tones: { n0: 'blue' },
            tags: { n0: 'head' },
            board: [check('6', 9, false)],
          },
          {
            hint: 'So it asks the train that starts at the 2 — the rest of the train.',
            labels: VALUES,
            nodes: {
              n0: 'visited',
              n1: 'frontier',
              n2: 'frontier',
              n3: 'frontier',
              n4: 'frontier',
              n5: 'frontier',
            },
            tones: { n0: 'purple', n1: 'blue', n2: 'blue', n3: 'blue', n4: 'blue', n5: 'blue' },
            tags: { n0: 'waits', n1: 'rest' },
            edges: [ask('n0', 'n1')],
            board: [{ label: 'asks', value: 'findNode(head.Next)', tone: 'blue' }],
            say: { text: 'the same question, one car shorter', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'ask-down',
      label: 'Ask down the train',
      title: 'Each call asks the next one',
      tone: 'green',
      body: [
        'Watch the [[orange|stack]] of calls grow. Each car that is not the 9 stays on the stack, **waiting** for its answer, while the next call checks the next car.',
      ],
      note: 'Purple = a call that asked and is now waiting. The ring is the call checking right now.',
      scene: {
        ...train,
        headline: 'Looking for 9: calls pile up',
        frames: [
          {
            hint: 'Call 1 looks at the 6. Not 9 → it asks the train behind it, and waits.',
            ...calls('n0'),
            board: [check('6', 9, false), { label: 'depth', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Call 2 looks at the 2. Not 9 → it asks too, and waits.',
            ...calls('n1'),
            edges: [ask('n0', 'n1')],
            board: [check('2', 9, false), { label: 'depth', value: '2', tone: 'orange' }],
          },
          {
            hint: 'Call 3 looks at the 9. Yes! It answers at once: return this car.',
            ...calls('n2', 'pink'),
            edges: [ask('n1', 'n2')],
            board: [check('9', 9, true), { label: 'depth', value: '3', tone: 'orange' }],
            say: { text: 'the second 9 is never even looked at', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'pass-back',
      label: 'Pass it back',
      title: 'The answer travels back up',
      tone: 'purple',
      body: [
        'Call 3 hands the 9-car to call 2, the one that asked it. Call 2 does nothing but **pass it back** to call 1, which passes it back to whoever called first.',
        'Each pass pops one call off the stack.',
      ],
      scene: {
        ...train,
        headline: 'Pink = the car being handed back',
        frames: [
          {
            hint: 'Call 3 is done. Call 2 (at the 2) gets the 9-car back.',
            ...passing(['n0', 'n1'], 'n2'),
            board: [{ label: 'gets', value: 'the 9-car', tone: 'pink' }],
          },
          {
            hint: 'Call 2 returns that same car. Call 1 (at the 6) gets it.',
            ...passing(['n0'], 'n2'),
            board: [{ label: 'gets', value: 'the 9-car', tone: 'pink' }],
          },
          {
            hint: 'Call 1 returns it too. The stack is empty: the answer is the car at index 2.',
            ...passing([], 'n2'),
            board: [{ label: 'return', value: 'index 2 → 9 4 9 1', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'miss',
      label: 'Not on the train',
      title: 'Looking for a 5',
      tone: 'yellow',
      body: [
        'Now look for a 5. No car says 5, so every call asks the next one: six calls pile up, one per car.',
        'The 7th call gets [[red|nil]] — no car at all. It answers nil, and that nil is passed back through all six waiting calls.',
      ],
      note: 'A miss on 6 cars means 7 calls deep: one per car, plus one for nil.',
      scene: {
        ...train,
        headline: 'Looking for 5',
        frames: [
          {
            hint: 'Call 1 at the 6: not 5 → ask on.',
            ...calls('n0'),
            board: [check('6', 5, false), { label: 'depth', value: '1', tone: 'orange' }],
          },
          {
            hint: 'The 2, 9, 4 and 9 say no too. Call 6, at the 1: not 5 → ask on.',
            ...calls('n5'),
            board: [check('1', 5, false), { label: 'depth', value: '6', tone: 'orange' }],
          },
          {
            hint: 'Call 7 gets nil: no car left. head == nil, so it returns nil.',
            ...calls('nil', 'red'),
            edges: [ask('n5', 'nil')],
            board: [
              { label: 'head', value: 'nil', tone: 'red' },
              { label: 'depth', value: '7', tone: 'orange' },
            ],
          },
          {
            hint: 'Each waiting call passes the nil back. All six pop off: return nil.',
            ...passing([], null),
            tones: { nil: 'red' },
            board: [{ label: 'return', value: 'nil', tone: 'red' }],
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
        'Looking for 9, the function returns the [[pink|third car]] — and through its hooks, the train reads on 9 → 4 → 9 → 1.',
        'Looking for 5, it returns nil.',
      ],
      note: 'Answer for 9: the node at index 2, reading on 9, 4, 9, 1.',
      scene: {
        ...train,
        headline: 'The car you hand back, and what follows it',
        frames: [
          {
            hint: 'The returned node is the first 9; the cars behind it come along.',
            labels: VALUES,
            nodes: { n0: 'dim', n1: 'dim', n2: 'done' },
            tones: { n2: 'pink' },
            tags: { n2: 'ret' },
            edges: [
              { from: 'n2', to: 'n3', tone: 'pink' },
              { from: 'n3', to: 'n4', tone: 'pink' },
              { from: 'n4', to: 'n5', tone: 'pink' },
            ],
            board: [{ label: 'reads on', value: '9 4 9 1', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The waiting pile',
      title: 'Every asking car waits',
      tone: 'orange',
      body: [
        'The checks are the same as the loop: one per car. But each call that asks stays [[orange|on the stack]] until its answer comes back.',
        'So a long train builds a tall pile of waiting calls, where the loop only ever needed one finger.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Most calls waiting at once (a miss)',
        rows: [
          { left: '6 cars', right: '7 calls deep' },
          { left: '1,000 cars', right: '1,001 calls deep' },
          { left: 'the loop', right: 'one finger, always' },
        ],
        mood: 'worried',
        footer: 'Same speed as the loop — just more memory.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'One call checks one car. The if is the two ways to answer at once; the last line asks the rest of the train and passes its answer straight back.',
      ],
      note: 'No loop and no finger: the call stack does the walking.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc findNode(head *ListNode, val int) *ListNode {\n\tif head == nil || head.Val == val {\n\t\treturn head\n\t}\n\treturn findNode(head.Next, val)\n}\n',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'the hook to the next car',
            tone: 'blue',
            role: 'setup',
            why: 'Each car only knows the next one, so the search has to go car by car.',
          },
          {
            match: 'func findNode(',
            note: 'one call looks at one car: head',
            tone: 'teal',
            role: 'recurse',
            why: 'Each call looks at one car and trusts a smaller call with the rest of the train.',
          },
          {
            match: 'if head == nil || head.Val == val',
            note: 'no car left, or it is the 9?',
            tone: 'purple',
            role: 'guard',
            why: 'Two ways to stop: the train ran out, or this car holds 9.',
          },
          {
            match: 'return head',
            note: 'answer now: this car (or nil)',
            tone: 'pink',
            role: 'result',
            why: 'Hands back the 9 car, or nil when the train ran out.',
          },
          {
            match: 'return findNode(head.Next, val)',
            note: 'ask the rest, pass the answer back',
            tone: 'blue',
            role: 'recurse',
            why: 'The answer is passed back up unchanged; each car waiting on the call stack costs memory.',
          },
        ],
        cost: {
          time: 'each car checked at most once → O(n)',
          space: 'one waiting call per car → O(n) call stack',
        },
      },
    },
  ],
};

export default spec;
