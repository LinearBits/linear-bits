import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: l1 = 2 → 4 → 9 (942), l2 = 5 → 6 (65) → answer 7 → 0 → 0 → 1 (1007).
 * Instrumented catalog solution, one line per loop turn:
 *   carry 0 + 2 + 5 = 7  → write 7, carry 0
 *   carry 0 + 4 + 6 = 10 → write 0, carry 1   (l2 is now nil)
 *   carry 1 + 9     = 10 → write 0, carry 1   (l1 is now nil)
 *   carry 1         = 1  → write 1, carry 0   (only the carry keeps the loop going)
 *
 * Three rows of beads, one column per place (ones, tens, hundreds, thousands):
 * a* = l1, b* = l2, s* = the answer, hung off the dummy bead d. aN / bN are the
 * nil ends. Answer beads are hidden until the loop turn that makes them.
 */

const board: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'a0', x: 20, y: 4 },
    { id: 'a1', x: 38, y: 4 },
    { id: 'a2', x: 56, y: 4 },
    { id: 'aN', x: 74, y: 4 },
    { id: 'b0', x: 20, y: 48 },
    { id: 'b1', x: 38, y: 48 },
    { id: 'bN', x: 56, y: 48 },
    { id: 'd', x: 2, y: 92 },
    { id: 's0', x: 20, y: 92 },
    { id: 's1', x: 38, y: 92 },
    { id: 's2', x: 56, y: 92 },
    { id: 's3', x: 74, y: 92 },
  ],
  edges: [
    { from: 'a0', to: 'a1' },
    { from: 'a1', to: 'a2' },
    { from: 'a2', to: 'aN' },
    { from: 'b0', to: 'b1' },
    { from: 'b1', to: 'bN' },
    { from: 'd', to: 's0' },
    { from: 's0', to: 's1' },
    { from: 's1', to: 's2' },
    { from: 's2', to: 's3' },
  ],
};

const beads = { a0: '2', a1: '4', a2: '9', aN: 'nil', b0: '5', b1: '6', bN: 'nil', d: '·' };
const made = ['7', '0', '0', '1'];
/** Labels with the first `n` answer beads written in. */
const labels = (n: number): Record<string, string> => {
  const out: Record<string, string> = { ...beads };
  made.slice(0, n).forEach((digit, i) => {
    out[`s${i}`] = digit;
  });
  return out;
};
/** The answer beads not made yet. */
const unmade = (n: number) => ['s0', 's1', 's2', 's3'].slice(n);

type Edge = NonNullable<GraphFrame['edges']>[number];
const hook = (from: string, to: string): Edge => ({ from, to, tone: 'pink' });

const turn = (sum: string, write: string, carry: string) => [
  { label: 'sum', value: sum, tone: 'purple' as const },
  { label: 'write', value: write, tone: 'pink' as const },
  { label: 'carry', value: carry, tone: 'orange' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-add-two-numbers',
  title: 'How Add Two Numbers works',
  kicker: 'Two bead chains hold numbers backwards, and a carry rides along as we add',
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
        footer: '942 + 65 = ? Build it bead by bead, ones first.',
      },
    },
    {
      id: 'two-ways',
      label: 'Number or beads?',
      title: 'Turn the chains into numbers?',
      tone: 'blue',
      body: [
        'Tempting: read chain A as 942, chain B as 65, add them, then chop the answer back into beads.',
        'But chains can be 100 beads long. A 100-digit number does not fit in any normal number box — it [[red|overflows]]. Adding **bead by bead** works for any length.',
      ],
      note: 'A Go int holds about 19 digits. A chain has no such limit.',
      scene: {
        kind: 'cards',
        headline: 'Fine for 942, broken for 100 digits',
        cards: [
          {
            title: 'Make numbers',
            lines: ['read 942 and 65', 'add, then chop into beads', '100 digits? overflow!'],
            value: 'too big',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Bead by bead',
            lines: ['add one column at a time', 'keep a small carry', 'any length works'],
            value: 'carry',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Ones come first',
      title: 'Backwards is the school order',
      tone: 'orange',
      body: [
        'At school you add from the **right**: ones, then tens, then hundreds, passing a carry left. The chain already lists the digits in exactly that order — the first bead is the ones.',
        'So walk both chains together and add the beads you are on, plus the [[orange|carry]]. Keep the last digit; carry the rest (0 or 1) to the next bead.',
      ],
      note: 'Sum 10 or more? Write sum % 10 and carry sum / 10. 4 + 6 = 10 → write 0, carry 1.',
      scene: {
        kind: 'array',
        headline: '942 written the normal way, then as beads',
        rows: [
          { label: 'number', values: [9, 4, 2] },
          { label: 'chain A', values: [2, 4, 9] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'The first bead is the ones digit, the next is tens, then hundreds.',
            links: [
              { from: [1, 0], to: [0, 2], tone: 'pink', label: 'ones' },
              { from: [1, 1], to: [0, 1], tone: 'orange', label: 'tens' },
              { from: [1, 2], to: [0, 0], tone: 'purple', label: 'hundreds' },
            ],
            say: { text: 'the chain walks the columns in school order', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dummy',
      label: 'A hook to hang on',
      title: 'Start the answer on a dummy bead',
      tone: 'purple',
      body: [
        'The answer chain starts empty. Where does the first new bead go? To keep every turn the same, we begin with a [[purple|dummy bead]] that is not part of the answer.',
        'A finger called **cur** sits on the last bead of the answer. Each turn hangs a new bead on cur, then moves cur onto it.',
      ],
      note: 'At the end we skip the dummy and return the bead after it.',
      scene: {
        ...board,
        headline: 'Chain A on top, chain B, then the answer',
        frames: [
          {
            hint: 'l1 on the 2, l2 on the 5, cur on the dummy. Carry starts at 0.',
            labels: labels(0),
            hide: unmade(0),
            nodes: { a0: 'current', b0: 'current', d: 'frontier', aN: 'dim', bN: 'dim' },
            tags: { a0: 'l1', b0: 'l2', d: 'cur' },
            board: [{ label: 'carry', value: '0', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Add bead by bead',
      title: 'One column per turn',
      tone: 'green',
      body: [
        'Each turn: start the sum at the carry, add l1’s bead and l2’s bead **if they exist**, hang a bead with sum % 10, and keep sum / 10 as the new carry.',
        'The loop keeps going while l1, l2 **or the carry** still has something left.',
      ],
      note: 'A chain that has run out (nil) just adds nothing.',
      scene: {
        ...board,
        headline: 'Columns: ones, tens, hundreds, thousands',
        frames: [
          {
            hint: 'Start: l1 on 2, l2 on 5, cur on the dummy, carry 0.',
            labels: labels(0),
            hide: unmade(0),
            nodes: { a0: 'current', b0: 'current', d: 'frontier', aN: 'dim', bN: 'dim' },
            tags: { a0: 'l1', b0: 'l2', d: 'cur' },
            board: [{ label: 'carry', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ones: 0 + 2 + 5 = 7. Hang a 7, carry 0. l1 and l2 step on.',
            labels: labels(1),
            hide: unmade(1),
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'current',
              b1: 'current',
              s0: 'frontier',
              aN: 'dim',
              bN: 'dim',
            },
            tags: { a1: 'l1', b1: 'l2', s0: 'cur' },
            edges: [hook('d', 's0')],
            board: turn('0 + 2 + 5 = 7', '7', '0'),
          },
          {
            hint: 'Tens: 0 + 4 + 6 = 10. Hang a 0, carry 1. Chain B has run out.',
            labels: labels(2),
            hide: unmade(2),
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'visited',
              b1: 'visited',
              a2: 'current',
              s1: 'frontier',
              aN: 'dim',
              bN: 'current',
            },
            tags: { a2: 'l1', bN: 'l2', s1: 'cur' },
            edges: [hook('s0', 's1')],
            board: turn('0 + 4 + 6 = 10', '0', '1'),
          },
          {
            hint: 'Hundreds: carry 1 + 9 = 10 (l2 is nil, adds nothing). Hang a 0, carry 1.',
            labels: labels(3),
            hide: unmade(3),
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'visited',
              b1: 'visited',
              a2: 'visited',
              s2: 'frontier',
              aN: 'current',
              bN: 'current',
            },
            tags: { aN: 'l1', bN: 'l2', s2: 'cur' },
            edges: [hook('s1', 's2')],
            board: turn('1 + 9 = 10', '0', '1'),
          },
          {
            hint: 'Both chains are nil, but carry is 1 — one more turn. Hang a 1, carry 0.',
            labels: labels(4),
            nodes: {
              a0: 'visited',
              b0: 'visited',
              a1: 'visited',
              b1: 'visited',
              a2: 'visited',
              s3: 'frontier',
              aN: 'current',
              bN: 'current',
            },
            tags: { aN: 'l1', bN: 'l2', s3: 'cur' },
            edges: [hook('s2', 's3')],
            board: turn('1 = 1', '1', '0'),
            say: { text: 'nil, nil and carry 0 → the loop stops', tone: 'green' },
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
        'Skip the dummy: the answer chain is [[pink|7 → 0 → 0 → 1]]. Read backwards, that is **1007**.',
        'Check: 942 + 65 = 1007. The last bead came only from the carry — without the **carry > 0** test it would be lost.',
      ],
      note: 'The answer can be one bead longer than the longer chain, but never more.',
      scene: {
        ...board,
        headline: 'Return the bead after the dummy',
        frames: [
          {
            hint: 'dummy.Next is the 7. Follow it: 7, 0, 0, 1.',
            labels: labels(4),
            nodes: {
              d: 'dim',
              s0: 'done',
              s1: 'done',
              s2: 'done',
              s3: 'done',
              aN: 'dim',
              bN: 'dim',
            },
            tags: { s0: 'head' },
            edges: [hook('s0', 's1'), hook('s1', 's2'), hook('s2', 's3')],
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'dummy and cur build the answer chain. Inside the loop, sum starts at the carry and picks up a bead from each chain that has one left.',
      ],
      note: 'One turn per column, and the carry is always just 0 or 1.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc addTwoNumbers(l1, l2 *ListNode) *ListNode {\n\tdummy := &ListNode{}\n\tcur := dummy\n\tcarry := 0\n\tfor l1 != nil || l2 != nil || carry > 0 {\n\t\tsum := carry\n\t\tif l1 != nil {\n\t\t\tsum += l1.Val\n\t\t\tl1 = l1.Next\n\t\t}\n\t\tif l2 != nil {\n\t\t\tsum += l2.Val\n\t\t\tl2 = l2.Next\n\t\t}\n\t\tcur.Next = &ListNode{Val: sum % 10}\n\t\tcur = cur.Next\n\t\tcarry = sum / 10\n\t}\n\treturn dummy.Next\n}\n',
        notes: [
          {
            match: 'dummy := &ListNode{}',
            note: 'the dummy bead: a hook to hang on',
            tone: 'purple',
            role: 'setup',
            why: 'With a dummy, the first answer bead is hung just like every other one, so no special case is needed.',
          },
          {
            match: 'cur := dummy',
            note: 'cur: the last bead of the answer',
            tone: 'purple',
            role: 'setup',
            why: 'New beads always go after cur, so we never walk the answer chain to find its end.',
          },
          {
            match: 'carry := 0',
            note: 'no carry before the ones column',
            tone: 'orange',
            role: 'setup',
            why: 'Like school adding: nothing is carried into the very first column.',
          },
          {
            match: 'for l1 != nil || l2 != nil || carry > 0 {',
            note: 'a bead or a carry left? keep going',
            tone: 'green',
            role: 'loop',
            why: 'Chains can be different lengths, and the last carry needs its own bead: 942 + 65 ends with a 1 from the carry alone.',
          },
          {
            match: 'sum := carry',
            note: 'start the column at the carry',
            tone: 'orange',
            role: 'setup',
            why: 'Whatever rode over from the last column counts in this one.',
          },
          {
            match: 'if l1 != nil {',
            note: 'chain A still has a bead?',
            tone: 'teal',
            role: 'guard',
            why: 'Chain A may run out first; a missing bead counts as 0.',
          },
          {
            match: 'sum += l1.Val',
            note: 'add chain A’s bead, if any',
            tone: 'teal',
            role: 'update',
            why: "Adds this column's digit of 942: 2, then 4, then 9.",
          },
          {
            match: 'l1 = l1.Next',
            note: 'step A to its next column',
            tone: 'teal',
            role: 'move',
            why: 'The next bead is the next place: ones, tens, hundreds.',
          },
          {
            match: 'if l2 != nil {',
            note: 'chain B still has a bead?',
            tone: 'blue',
            role: 'guard',
            why: 'Chain B (65) runs out after two columns.',
          },
          {
            match: 'sum += l2.Val',
            note: 'add chain B’s bead, if any',
            tone: 'blue',
            role: 'update',
            why: "Adds this column's digit of 65: 5, then 6.",
          },
          {
            match: 'l2 = l2.Next',
            note: 'step B to its next column',
            tone: 'blue',
            role: 'move',
            why: 'Moves B along in step with A.',
          },
          {
            match: 'cur.Next = &ListNode{Val: sum % 10}',
            note: 'hang the last digit on cur',
            tone: 'pink',
            role: 'push',
            why: 'Only one digit fits in a bead: 10 % 10 = 0 is written, the 1 is carried.',
          },
          {
            match: 'cur = cur.Next',
            note: 'cur moves to the new bead',
            tone: 'pink',
            role: 'move',
            why: 'The new bead is now the end of the answer chain.',
          },
          {
            match: 'carry = sum / 10',
            note: 'the rest rides to the next column',
            tone: 'orange',
            role: 'update',
            why: 'A sum of 10 sends 1 to the next column, just like school adding.',
          },
          {
            match: 'return dummy.Next',
            note: 'skip the dummy',
            tone: 'purple',
            role: 'result',
            why: 'The dummy was only a hook; the real answer 7 → 0 → 0 → 1 starts after it.',
          },
        ],
        cost: {
          time: 'one turn per column of the longer chain → O(max(m, n))',
          space: 'the answer chain: max(m, n) + 1 beads at most',
        },
      },
    },
  ],
};

export default spec;
