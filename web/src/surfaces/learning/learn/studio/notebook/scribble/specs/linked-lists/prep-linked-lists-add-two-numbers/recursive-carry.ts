import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: l1 = 2 → 4 → 9 (942), l2 = 5 → 6 (65) → answer 7 → 0 → 0 → 1 (1007).
 * Instrumented recursive-carry solution (each call makes its bead first, and
 * sets the bead's Next only when the next call returns):
 *   call 1 (2, 5, carry 0):     0 + 2 + 5 = 7  → bead 7, pass carry 0
 *   call 2 (4, 6, carry 0):     0 + 4 + 6 = 10 → bead 0, pass carry 1
 *   call 3 (9, nil, carry 1):   1 + 9     = 10 → bead 0, pass carry 1
 *   call 4 (nil, nil, carry 1): 1         = 1  → bead 1, pass carry 0
 *   call 5 (nil, nil, carry 0): nothing left → return nil
 *   back up: bead 1.Next = nil · 0.Next = 1 · 0.Next = 0 · 7.Next = 0 → return 7
 *
 * Three rows of beads, one column per place: a* = l1, b* = l2, s* = the
 * answer; aN / bN / sN are nil ends. Answer beads stay hidden until the call
 * that makes them, and their hooks (hidden edges) appear on the way back up.
 */

const nodes: GraphScene['nodes'] = [
  { id: 'a0', x: 4, y: 4 },
  { id: 'a1', x: 26, y: 4 },
  { id: 'a2', x: 48, y: 4 },
  { id: 'aN', x: 70, y: 4 },
  { id: 'b0', x: 4, y: 48 },
  { id: 'b1', x: 26, y: 48 },
  { id: 'bN', x: 48, y: 48 },
  { id: 's0', x: 4, y: 92 },
  { id: 's1', x: 26, y: 92 },
  { id: 's2', x: 48, y: 92 },
  { id: 's3', x: 70, y: 92 },
  { id: 'sN', x: 92, y: 92 },
];

const chains: GraphScene['edges'] = [
  { from: 'a0', to: 'a1' },
  { from: 'a1', to: 'a2' },
  { from: 'a2', to: 'aN' },
  { from: 'b0', to: 'b1' },
  { from: 'b1', to: 'bN' },
];

/** The two input chains; the answer beads have no hooks yet. */
const loose: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes,
  edges: chains,
};

/** The same board with the answer hooks, drawn only once a call sets them. */
const hooked: Omit<GraphScene, 'frames' | 'headline'> = {
  ...loose,
  edges: [
    ...chains,
    { from: 's0', to: 's1', hidden: true },
    { from: 's1', to: 's2', hidden: true },
    { from: 's2', to: 's3', hidden: true },
    { from: 's3', to: 'sN', hidden: true },
  ],
};

const beads: Record<string, string> = {
  a0: '2',
  a1: '4',
  a2: '9',
  aN: 'nil',
  b0: '5',
  b1: '6',
  bN: 'nil',
};
const made = ['7', '0', '0', '1'];
/** Labels with the first `n` answer beads written in (and the answer's nil end). */
const labels = (n: number, end = false): Record<string, string> => {
  const out: Record<string, string> = { ...beads };
  made.slice(0, n).forEach((digit, i) => {
    out[`s${i}`] = digit;
  });
  if (end) out.sN = 'nil';
  return out;
};
/** Which call made each answer bead. */
const owners = (n: number): Record<string, string> => {
  const out: Record<string, string> = {};
  for (let i = 0; i < n; i += 1) out[`s${i}`] = `#${i + 1}`;
  return out;
};
const inputsDim = {
  a0: 'dim',
  a1: 'dim',
  a2: 'dim',
  aN: 'dim',
  b0: 'dim',
  b1: 'dim',
  bN: 'dim',
} as const;

type Edge = NonNullable<GraphFrame['edges']>[number];
const rest = (from: string, to: string): Edge => ({ from, to, tone: 'orange' });
const hook = (from: string, to: string, tone: Edge['tone'] = 'ink'): Edge => ({ from, to, tone });

const stack = (n: number) => ({
  label: 'stack',
  items: Array.from({ length: n }, (_, i) => `#${i + 1}`),
});
const turn = (sum: string, bead: string, carry: string) => [
  { label: 'sum', value: sum, tone: 'purple' as const },
  { label: 'bead', value: bead, tone: 'pink' as const },
  { label: 'carry →', value: carry, tone: 'orange' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-add-two-numbers',
  solution: {
    approachId: 'recursive-carry',
    label: 'Recursive carry propagation',
    file: 'variants/recursive-carry.go',
  },
  title: 'Add Two Numbers by passing the carry on',
  kicker: 'Each call adds one column, then hands the carry to the next call',
  steps: [
    {
      id: 'story',
      label: 'The bead chains',
      title: 'Numbers written backwards on beads',
      tone: 'teal',
      body: [
        'Two chains of number beads each hold a number, written **backwards**: the ones digit is the first bead. Chain A is 2 → 4 → 9, which means [[teal|942]]. Chain B is 5 → 6, which means [[blue|65]].',
        'Make a third chain, also backwards, that holds their **sum**.',
      ],
      note: 'Each bead is a list node with one digit 0–9. The chains can have different lengths.',
      scene: {
        kind: 'story',
        headline: 'Add two backwards numbers',
        props: [
          { icon: 'chain', label: 'Chain A', sub: '2 → 4 → 9 is 942', tone: 'teal', badge: '3' },
          { icon: 'chain', label: 'Chain B', sub: '5 → 6 is 65', tone: 'blue', badge: '2' },
          { icon: 'chain', label: 'Sum chain', sub: 'backwards too', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'add', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint' },
        ],
        footer: '942 + 65 = ? This time each column passes its carry on.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A loop, or a chain of calls?',
      tone: 'pink',
      body: [
        'The main way is one loop: a dummy bead to hang on, a finger **cur**, and a carry variable that rides along from column to column.',
        'This way has no loop and no dummy. A call adds [[pink|one column]], makes its bead, and hands the shorter chains plus the [[orange|carry]] to a fresh call of itself.',
      ],
      note: 'Same beads, same answer, same O(max(m, n)) time. The price: calls that wait, one per column.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add bead by bead',
        cards: [
          {
            title: 'Digit carry',
            lines: ['one loop + a dummy bead', 'carry lives in a variable', 'the main way'],
            value: 'O(1) extra',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Recursive carry',
            lines: ['one call per column', 'carry handed to next call', 'calls wait to hook beads'],
            value: 'O(n) calls',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the chain of calls.',
      },
    },
    {
      id: 'idea',
      label: 'One column each',
      title: 'Add one column, pass the rest on',
      tone: 'orange',
      body: [
        'A call looks only at the **first** bead of each chain and the carry it was given. It makes one answer bead from them.',
        'What is left — the rest of both chains and the new carry — is the [[teal|same problem, just shorter]]. So the call hands it to another call of the same function.',
      ],
      note: 'The carry travels as an argument: call 1 starts with carry 0.',
      scene: {
        kind: 'array',
        headline: 'Chain A on top, chain B below',
        rows: [
          { label: 'chain A', values: [2, 4, 9] },
          { label: 'chain B', values: [5, 6, 'nil'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Call 1 only adds the first column: 2 + 5 + carry 0. The rest is not its job.',
            pointers: [{ row: 1, at: 0, label: 'call 1', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 1, to: 2, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'call 1', value: '0 + 2 + 5', tone: 'pink' },
              { label: 'the rest', value: 'next call', tone: 'teal' },
            ],
          },
          {
            hint: 'Call 2 gets the shorter chains 4 → 9 and 6, plus the carry from call 1.',
            pointers: [{ row: 1, at: 1, label: 'call 2', tone: 'pink' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
              { row: 0, from: 2, tone: 'teal', style: 'bracket' },
              { row: 1, from: 2, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'call 2', value: 'carry + 4 + 6', tone: 'pink' },
              { label: 'the rest', value: 'call 3', tone: 'teal' },
            ],
            say: { text: 'same job each time, one column shorter', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'down',
      label: 'Down: make beads',
      title: 'Each call makes a bead and calls again',
      tone: 'green',
      body: [
        'Each call: start the sum at the carry, add the beads that exist, make a bead with sum % 10, then call again with sum / 10 as the carry.',
        'The new beads are [[pink|not hooked]] to anything yet — each call is still waiting for the call after it.',
      ],
      note: 'The stack strip shows the open calls; the shaded one is running. Tags #1… say which call made a bead.',
      scene: {
        ...loose,
        headline: 'Chain A, chain B, then the new beads',
        frames: [
          {
            hint: 'Call 1 gets l1 on 2, l2 on 5 and carry 0. No bead made yet.',
            labels: labels(0),
            hide: ['s0', 's1', 's2', 's3', 'sN'],
            nodes: { a0: 'current', b0: 'current', aN: 'dim', bN: 'dim' },
            tags: { a0: 'l1', b0: 'l2' },
            strip: stack(1),
            board: [{ label: 'carry in', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Call 1: 0 + 2 + 5 = 7. Make bead 7, then call again on 4 and 6 with carry 0.',
            labels: labels(1),
            hide: ['s1', 's2', 's3', 'sN'],
            nodes: { a0: 'current', b0: 'current', s0: 'frontier', aN: 'dim', bN: 'dim' },
            tags: { a0: 'l1', b0: 'l2', ...owners(1) },
            edges: [rest('a0', 'a1'), rest('b0', 'b1')],
            strip: stack(1),
            board: turn('0 + 2 + 5 = 7', '7', '0'),
          },
          {
            hint: 'Call 2: 0 + 4 + 6 = 10. Make bead 0, call again with carry 1.',
            labels: labels(2),
            hide: ['s2', 's3', 'sN'],
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'current',
              b1: 'current',
              s0: 'visited',
              s1: 'frontier',
              aN: 'dim',
              bN: 'dim',
            },
            tags: { a1: 'l1', b1: 'l2', ...owners(2) },
            edges: [rest('a1', 'a2'), rest('b1', 'bN')],
            strip: stack(2),
            board: turn('0 + 4 + 6 = 10', '0', '1'),
          },
          {
            hint: 'Call 3: l2 is nil, so 1 + 9 = 10. Make bead 0, call again with carry 1.',
            labels: labels(3),
            hide: ['s3', 'sN'],
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'visited',
              b1: 'visited',
              a2: 'current',
              bN: 'current',
              s0: 'visited',
              s1: 'visited',
              s2: 'frontier',
              aN: 'dim',
            },
            tags: { a2: 'l1', bN: 'l2', ...owners(3) },
            edges: [rest('a2', 'aN')],
            strip: stack(3),
            board: turn('1 + 9 = 10', '0', '1'),
          },
          {
            hint: 'Call 4: both chains are nil, but carry is 1. Make bead 1, call again with carry 0.',
            labels: labels(4),
            hide: ['sN'],
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'visited',
              b1: 'visited',
              a2: 'visited',
              aN: 'current',
              bN: 'current',
              s0: 'visited',
              s1: 'visited',
              s2: 'visited',
              s3: 'frontier',
            },
            tags: { aN: 'l1', bN: 'l2', ...owners(4) },
            strip: stack(4),
            board: turn('1 = 1', '1', '0'),
          },
          {
            hint: 'Call 5: nil, nil and carry 0 — nothing left. It makes no bead and returns nil.',
            labels: labels(4, true),
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'visited',
              b1: 'visited',
              a2: 'visited',
              aN: 'current',
              bN: 'current',
              s0: 'visited',
              s1: 'visited',
              s2: 'visited',
              s3: 'visited',
              sN: 'current',
            },
            tags: { aN: 'l1', bN: 'l2', ...owners(4), sN: '#5' },
            strip: stack(5),
            board: [
              { label: 'carry in', value: '0', tone: 'orange' },
              { label: 'returns', value: 'nil', tone: 'pink' },
            ],
            say: { text: '5 calls open, 4 beads made, no hooks yet', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'up',
      label: 'Up: hook beads',
      title: 'On the way back, every bead gets hooked',
      tone: 'purple',
      body: [
        'Now the calls finish, **newest first**. Each one sets its bead’s Next to whatever the call after it handed back, then returns its own bead.',
        'So the chain is hooked together from the [[purple|back]]: the 1 first, the 7 last.',
      ],
      note: 'node.Next = addWithCarry(…) runs only after the inner call has finished.',
      scene: {
        ...hooked,
        headline: 'Pink = the hook set in this move',
        frames: [
          {
            hint: 'Start back up: call 5 handed nil to call 4. No bead is hooked yet.',
            labels: labels(4, true),
            nodes: { ...inputsDim, s0: 'visited', s1: 'visited', s2: 'visited', s3: 'current' },
            tags: owners(4),
            strip: stack(4),
            board: [{ label: 'call 4 gets', value: 'nil', tone: 'pink' }],
          },
          {
            hint: 'Call 4 sets bead 1’s Next to nil: it is the last bead. It returns bead 1.',
            labels: labels(4, true),
            nodes: { ...inputsDim, s0: 'visited', s1: 'visited', s2: 'current', s3: 'done' },
            tags: owners(4),
            edges: [hook('s3', 'sN', 'pink')],
            strip: stack(3),
            board: [{ label: 'call 3 gets', value: 'bead 1', tone: 'pink' }],
          },
          {
            hint: 'Call 3 hooks its 0 onto bead 1, then returns its 0 to call 2.',
            labels: labels(4, true),
            nodes: { ...inputsDim, s0: 'visited', s1: 'current', s2: 'done', s3: 'done' },
            tags: owners(4),
            edges: [hook('s2', 's3', 'pink'), hook('s3', 'sN')],
            strip: stack(2),
            board: [{ label: 'call 2 gets', value: '0 → 1', tone: 'pink' }],
          },
          {
            hint: 'Call 2 hooks its 0 onto call 3’s 0, then returns it to call 1.',
            labels: labels(4, true),
            nodes: { ...inputsDim, s0: 'current', s1: 'done', s2: 'done', s3: 'done' },
            tags: owners(4),
            edges: [hook('s1', 's2', 'pink'), hook('s2', 's3'), hook('s3', 'sN')],
            strip: stack(1),
            board: [{ label: 'call 1 gets', value: '0 → 0 → 1', tone: 'pink' }],
          },
          {
            hint: 'Call 1 hooks bead 7 onto the chain and returns bead 7: the head!',
            labels: labels(4, true),
            nodes: { ...inputsDim, s0: 'done', s1: 'done', s2: 'done', s3: 'done' },
            tags: { ...owners(4), s0: 'head' },
            edges: [hook('s0', 's1', 'pink'), hook('s1', 's2'), hook('s2', 's3'), hook('s3', 'sN')],
            strip: stack(0),
            board: [{ label: 'returns', value: '7 → 0 → 0 → 1', tone: 'pink' }],
            say: { text: 'every hook was set on the way back up', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the sum chain',
      tone: 'pink',
      body: [
        'Call 1 hands back the bead it made first: [[pink|7 → 0 → 0 → 1]]. Read backwards, that is **1007**.',
        'Check: 942 + 65 = 1007. The last bead came only from the carry — call 4 ran because the stop test needs **carry == 0** too.',
      ],
      note: 'No dummy needed: the first call’s own bead is the head.',
      scene: {
        ...hooked,
        headline: 'The bead from call 1 is the head',
        frames: [
          {
            hint: 'Follow the hooks from the head: 7, 0, 0, 1, then nil.',
            labels: labels(4, true),
            nodes: { ...inputsDim, s0: 'done', s1: 'done', s2: 'done', s3: 'done', sN: 'dim' },
            tags: { s0: 'head' },
            edges: [
              hook('s0', 's1', 'pink'),
              hook('s1', 's2', 'pink'),
              hook('s2', 's3', 'pink'),
              hook('s3', 'sN', 'faint'),
            ],
            board: [
              { label: 'answer', value: '7 → 0 → 0 → 1', tone: 'pink' },
              { label: 'reads', value: '1007', tone: 'green' },
              { label: 'check', value: '942 + 65', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Calls waiting',
      title: 'Every column keeps a call waiting',
      tone: 'yellow',
      body: [
        'Each call waits until the call after it returns, so at the deepest point **all** of them are open at once: one per answer bead, plus the last call that says nil.',
        'That memory is the price. The loop way keeps only a carry and a few fingers, however long the chains are.',
      ],
      note: 'Both ways still look at each bead once: O(max(m, n)) time.',
      scene: {
        kind: 'growth',
        headline: 'Calls open at the deepest point',
        rows: [
          { left: '942 + 65', right: '5 calls open at once' },
          { left: '100 digits', right: 'up to 102 calls open' },
          { left: '1 million', right: 'about 1 million calls' },
        ],
        mood: 'worried',
        footer: 'The loop way: no waiting calls at all.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'addTwoNumbers starts call 1 with carry 0. addWithCarry is one call: stop if nothing is left, add the column, make the bead, and let the next call fill in node.Next.',
      ],
      note: 'The carry is an argument now, so no variable has to ride along.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc addTwoNumbers(l1, l2 *ListNode) *ListNode {\n\treturn addWithCarry(l1, l2, 0)\n}\n\nfunc addWithCarry(l1, l2 *ListNode, carry int) *ListNode {\n\tif l1 == nil && l2 == nil && carry == 0 {\n\t\treturn nil\n\t}\n\tsum := carry\n\tvar nextL1, nextL2 *ListNode\n\tif l1 != nil {\n\t\tsum += l1.Val\n\t\tnextL1 = l1.Next\n\t}\n\tif l2 != nil {\n\t\tsum += l2.Val\n\t\tnextL2 = l2.Next\n\t}\n\tnode := &ListNode{Val: sum % 10}\n\tnode.Next = addWithCarry(nextL1, nextL2, sum/10)\n\treturn node\n}',
        notes: [
          {
            match: 'return addWithCarry(l1, l2, 0)',
            note: 'call 1: the ones column, carry 0',
            tone: 'orange',
            role: 'recurse',
            why: 'The first call starts at the ones beads of both chains, with nothing carried yet.',
          },
          {
            match: 'if l1 == nil && l2 == nil && carry == 0',
            note: 'nothing left at all → nil',
            tone: 'red',
            role: 'guard',
            why: 'Both chains are used up and no carry is left, so the answer chain ends here.',
          },
          {
            match: 'return nil',
            note: 'the answer chain ends',
            tone: 'red',
            role: 'guard',
            why: 'Call 5 has no beads and no carry, so nil becomes bead 1’s Next and the recursion stops.',
          },
          {
            match: 'sum := carry',
            note: 'start the column at the carry',
            tone: 'orange',
            role: 'setup',
            why: 'A carry from the column before belongs in this column’s sum.',
          },
          {
            match: 'var nextL1, nextL2 *ListNode',
            note: 'where each chain goes next',
            tone: 'orange',
            role: 'setup',
            why: 'Start as nil, so a chain that has run out just stays out.',
          },
          {
            match: 'if l1 != nil',
            note: 'chain A has a bead here?',
            tone: 'teal',
            role: 'guard',
            why: 'Either chain may run out first; here B does, so in call 3 only A’s 9 (plus the carry) is added.',
          },
          {
            match: 'sum += l1.Val',
            note: 'add chain A’s bead, if any',
            tone: 'teal',
            role: 'update',
            why: 'Adds A’s digit to this column.',
          },
          {
            match: 'nextL1 = l1.Next',
            note: 'the rest of chain A',
            tone: 'teal',
            role: 'move',
            why: 'The next call gets the rest of chain A.',
          },
          {
            match: 'if l2 != nil',
            note: 'chain B has a bead here?',
            tone: 'blue',
            role: 'guard',
            why: 'Chain B, 65, runs out after two beads.',
          },
          {
            match: 'sum += l2.Val',
            note: 'add chain B’s bead, if any',
            tone: 'blue',
            role: 'update',
            why: 'Adds B’s digit to this column.',
          },
          {
            match: 'nextL2 = l2.Next',
            note: 'the rest of chain B',
            tone: 'blue',
            role: 'move',
            why: 'The next call gets the rest of chain B.',
          },
          {
            match: 'node := &ListNode{Val: sum % 10}',
            note: 'make this column’s bead',
            tone: 'pink',
            role: 'setup',
            why: '4 + 6 = 10, so this bead holds 0 and the 1 is carried.',
          },
          {
            match: 'node.Next = addWithCarry',
            note: 'next call adds the rest; hook on return',
            tone: 'purple',
            role: 'recurse',
            why: 'The call stack holds the beads in place of a loop and a dummy; it gets as deep as the answer is long.',
          },
          {
            match: 'return node',
            note: 'hand this bead back up',
            tone: 'green',
            role: 'result',
            why: 'Each call hands its bead back, so the first call returns the answer’s head, 7.',
          },
        ],
        cost: {
          time: 'one call per column → O(max(m, n))',
          space: 'answer beads + waiting calls → O(max(m, n))',
        },
      },
    },
  ],
};

export default spec;
