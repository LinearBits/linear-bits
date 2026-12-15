import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5 ⇄ 6 ⇄ 7, k = 3 → 1 ⇄ 2 ⇄ 4 ⇄ 5 ⇄ 7.
 * Instrumented single-pass solution (index = original position, never reset):
 *   at 1 index 1 (1 % 3 = 1) · at 2 index 2 (2 % 3 = 2)
 *   at 3 index 3 (3 % 3 = 0) → 2.next = 4, 4.prev = 2
 *   at 4 index 4 (1) · at 5 index 5 (2)
 *   at 6 index 6 (0) → 5.next = 7, 7.prev = 5
 *   at 7 index 7 (1) · current = nil → return head (kid 1)
 *   forward 1 2 4 5 7 · backward 7 5 4 2 1
 * Other k on the same line: k = 1 → every index % 1 = 0, head moves each time → [];
 * k = 8 → the walk visits all 7 kids, no index % 8 is 0 → unchanged;
 * k = 0 → the guard returns at once (index % 0 would panic).
 *
 * Every pair of neighbours has two arrows: next (→) and prev (←), drawn as a
 * bent pair. Removed kids are hidden; the bridging arrows 2 ⇄ 4 and 5 ⇄ 7 are
 * hidden edges drawn once the bridge exists.
 */

const ids = ['1', '2', '3', '4', '5', '6', '7'];

const line: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: ids.map((id, i) => ({ id, x: 2 + i * 16, y: 45 })),
  edges: [
    ...ids.slice(1).flatMap((id, i) => [
      { from: ids[i]!, to: id },
      { from: id, to: ids[i]! },
    ]),
    { from: '2', to: '4', hidden: true },
    { from: '4', to: '2', hidden: true },
    { from: '5', to: '7', hidden: true },
    { from: '7', to: '5', hidden: true },
  ],
};

type Edges = NonNullable<GraphFrame['edges']>;
const bridge = (a: string, b: string, tone: 'pink' | 'ink' = 'ink'): Edges => [
  { from: a, to: b, tone },
  { from: b, to: a, tone },
];

const walk = (cur: string, index: number) => [
  { label: 'current', value: cur, tone: 'orange' as const },
  { label: 'index', value: String(index), tone: 'blue' as const },
  {
    label: 'index % 3',
    value: String(index % 3),
    tone: index % 3 === 0 ? ('red' as const) : ('green' as const),
  },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-delete-every-kth-node-in-dll',
  solution: {
    approachId: 'single-pass-index',
    label: 'Single-pass indexed deletion',
    file: 'variants/single-pass.go',
  },
  title: 'Delete Every Kth by position numbers',
  kicker: 'Number the kids once as you walk; every multiple of k steps out',
  steps: [
    {
      id: 'story',
      label: 'The hand chain',
      title: 'Every third kid steps out',
      tone: 'teal',
      body: [
        'Seven kids stand in a line, numbered 1–7. Each holds the **next** kid with the right hand and the **previous** kid with the left.',
        'Count along the line: 1, 2, **3** — kid 3 steps out. Start counting again: 1, 2, **3** — kid 6 steps out. The kids next to a gap must [[teal|join both hands]].',
      ],
      note: 'A list where every node knows its next and its previous node is a **doubly linked list** (DLL).',
      scene: {
        kind: 'story',
        headline: 'Remove kids number k, 2k, 3k… (k = 3)',
        props: [
          { icon: 'person', label: '7 kids', sub: 'two hands each', tone: 'teal', badge: '7' },
          { icon: 'flag', label: 'Every 3rd', sub: 'steps out', tone: 'red', badge: 'k=3' },
          { icon: 'person', label: 'Neighbours', sub: 'join both hands', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count 1 2 3', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: one walk, numbering each kid’s spot.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count first, or just walk?',
      tone: 'pink',
      body: [
        'The main way walks the line **twice**: once to count the kids (is k inside the line?), then again with a counter that restarts after every removal.',
        'This way walks [[green|once]]. Each kid gets its original position number, and a kid whose number is a multiple of k steps out. If k is too big, no number ever matches.',
      ],
      note: 'Both are O(n) time and O(1) space. This one simply skips the counting walk.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find kids 3 and 6',
        cards: [
          {
            title: 'DLL walk delete',
            lines: ['walk 1: count the kids', 'walk 2: step 1, 2, 3, reset', 'the main way'],
            value: '2 walks',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Position numbers',
            lines: ['number every kid 1, 2, 3…', 'index % k == 0 → out', 'k too big? none match'],
            value: '1 walk',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow the single walk.',
      },
    },
    {
      id: 'idea',
      label: 'Multiples of k',
      title: 'Spots 3, 6, 9… are the multiples of 3',
      tone: 'orange',
      body: [
        'Kids k, 2k, 3k… are exactly the spots that divide by k with **nothing left over**. The leftover is index % k.',
        'So nobody needs to restart a counter: keep the [[blue|original position]] and step out when index % 3 is [[red|0]].',
      ],
      note: 'The position counts the original line, so removing kid 3 does not renumber kids 4 to 7.',
      scene: {
        kind: 'array',
        headline: 'Each kid’s spot and its leftover',
        rows: [
          { label: 'kid', values: [1, 2, 3, 4, 5, 6, 7] },
          { label: 'index % 3', values: [1, 2, 0, 1, 2, 0, 1] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Leftover 0 at spots 3 and 6: those two kids step out.',
            marks: [
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 5, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'red', style: 'fill' },
              { row: 0, from: 5, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'k', value: '3' },
              { label: 'step out', value: 'kids 3 and 6', tone: 'red' },
            ],
            say: { text: 'leftover 1, 2, 0, 1, 2, 0, 1 — a repeating beat', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'One walk',
      title: 'Walk once, unhook every multiple of 3',
      tone: 'green',
      body: [
        'Before touching anything, remember the kid after current (**next**). If index % k is 0, both neighbours re-grip around current. Then step to next and add 1 to index.',
        'The [[red|red]] kid is the one stepping out. [[pink|Pink]] arrows are the new grips.',
      ],
      note: 'index is never reset: it counts spots in the original line.',
      scene: {
        ...line,
        headline: 'Arrow pairs: next → and ← prev',
        frames: [
          {
            hint: 'Start: current on kid 1, index 1. 1 % 3 = 1, so kid 1 stays.',
            nodes: { '1': 'current' },
            tags: { '1': 'cur' },
            board: walk('1', 1),
          },
          {
            hint: 'Kid 2: index 2, 2 % 3 = 2. Stays.',
            nodes: { '1': 'visited', '2': 'current' },
            tags: { '2': 'cur' },
            board: walk('2', 2),
          },
          {
            hint: 'Kid 3: index 3, 3 % 3 = 0. Kid 3 steps out: 2’s next and 4’s prev let go.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { '3': 'red' },
            tags: { '3': 'cur', '4': 'next' },
            edges: [
              { from: '2', to: '3', tone: 'red', style: 'cross' },
              { from: '4', to: '3', tone: 'red', style: 'cross' },
            ],
            board: walk('3', 3),
          },
          {
            hint: '2.next = 4 and 4.prev = 2. Step to the saved next: kid 4, index 4 → stays.',
            hide: ['3'],
            nodes: { '1': 'visited', '2': 'visited', '4': 'current' },
            tags: { '4': 'cur' },
            edges: bridge('2', '4', 'pink'),
            board: walk('4', 4),
          },
          {
            hint: 'Kid 5: index 5, 5 % 3 = 2. Stays.',
            hide: ['3'],
            nodes: { '1': 'visited', '2': 'visited', '4': 'visited', '5': 'current' },
            tags: { '5': 'cur' },
            edges: bridge('2', '4'),
            board: walk('5', 5),
          },
          {
            hint: 'Kid 6: index 6, 6 % 3 = 0. Kid 6 steps out: 5’s next and 7’s prev let go.',
            hide: ['3'],
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '4': 'visited',
              '5': 'visited',
              '6': 'current',
            },
            tones: { '6': 'red' },
            tags: { '6': 'cur', '7': 'next' },
            edges: [
              ...bridge('2', '4'),
              { from: '5', to: '6', tone: 'red', style: 'cross' },
              { from: '7', to: '6', tone: 'red', style: 'cross' },
            ],
            board: walk('6', 6),
          },
          {
            hint: '5.next = 7 and 7.prev = 5. Step to kid 7, index 7: 7 % 3 = 1 → stays.',
            hide: ['3', '6'],
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '4': 'visited',
              '5': 'visited',
              '7': 'current',
            },
            tags: { '7': 'cur' },
            edges: [...bridge('2', '4'), ...bridge('5', '7', 'pink')],
            board: walk('7', 7),
          },
          {
            hint: 'Kid 7’s next is nil, so current becomes nil and the walk ends.',
            hide: ['3', '6'],
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '4': 'visited',
              '5': 'visited',
              '7': 'visited',
            },
            tags: { '1': 'head' },
            edges: [...bridge('2', '4'), ...bridge('5', '7')],
            board: [
              { label: 'current', value: 'nil', tone: 'orange' },
              { label: 'index', value: '8', tone: 'blue' },
            ],
            say: { text: 'return head (still kid 1)', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Five kids, every grip in both directions',
      tone: 'pink',
      body: [
        'The line is now [[pink|1 ⇄ 2 ⇄ 4 ⇄ 5 ⇄ 7]]. Forwards it reads 1 2 4 5 7; backwards from 7 it reads 7 5 4 2 1 — the two directions agree.',
        'Kid 1 never stepped out, so the head is unchanged. One walk, seven kids visited.',
      ],
      note: 'If the head itself is removed (only when k = 1), it has no prev to fix, so the code moves head to the next kid.',
      scene: {
        ...line,
        headline: 'Kids 3 and 6 are gone',
        frames: [
          {
            hint: 'Forwards: 1 2 4 5 7. Backwards: 7 5 4 2 1.',
            hide: ['3', '6'],
            nodes: { '1': 'done', '2': 'done', '4': 'done', '5': 'done', '7': 'done' },
            tags: { '1': 'head' },
            edges: [...bridge('2', '4'), ...bridge('5', '7')],
            board: [
              { label: 'forwards', value: '1 2 4 5 7', tone: 'pink' },
              { label: 'backwards', value: '7 5 4 2 1', tone: 'purple' },
              { label: 'removed', value: '3, 6', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Other k values',
      title: 'What other k values do',
      tone: 'purple',
      body: [
        'k = 1: every number divides by 1, so every kid steps out, the head moves each time, and the answer is [[purple|empty]].',
        'k = 8: the walk visits all seven kids, but no spot 1–7 divides by 8 — the line comes back unchanged without any counting walk. k = 0 must be stopped first: index % 0 would crash.',
      ],
      note: 'That is why the code starts with: if head == nil || k <= 0, return head.',
      scene: {
        kind: 'cards',
        headline: 'Same line, three other k values',
        cards: [
          {
            title: 'k = 1',
            lines: ['n % 1 is always 0', 'head moves on', 'answer: empty'],
            value: '[ ]',
            tone: 'purple',
            icon: 'person',
          },
          {
            title: 'k = 8',
            lines: ['spots 1 to 7 only', 'no spot % 8 is 0', 'answer: unchanged'],
            value: '7 kids',
            tone: 'teal',
            icon: 'person',
          },
          {
            title: 'k = 0',
            lines: ['index % 0 crashes', 'the guard returns', 'answer: unchanged'],
            value: 'guarded',
            tone: 'red',
            icon: 'lock',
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
        'One loop. next is saved first; when index % k is 0 both neighbours re-grip (or the head moves on). Then current steps to next and index counts the next spot.',
      ],
      note: 'One walk of the line and a few fingers, whatever k is.',
      scene: {
        kind: 'code',
        code: 'type DLLNode struct {\n\tVal        int\n\tPrev, Next *DLLNode\n}\n\nfunc deleteEveryKthNodeInDll(head *DLLNode, k int) *DLLNode {\n\tif head == nil || k <= 0 {\n\t\treturn head\n\t}\n\tindex := 1\n\tfor current := head; current != nil; {\n\t\tnext := current.Next\n\t\tif index%k == 0 {\n\t\t\tif current.Prev != nil {\n\t\t\t\tcurrent.Prev.Next = current.Next\n\t\t\t} else {\n\t\t\t\thead = current.Next\n\t\t\t}\n\t\t\tif current.Next != nil {\n\t\t\t\tcurrent.Next.Prev = current.Prev\n\t\t\t}\n\t\t}\n\t\tcurrent = next\n\t\tindex++\n\t}\n\treturn head\n}',
        notes: [
          {
            match: 'Prev, Next *DLLNode',
            note: 'two hands: previous and next',
            tone: 'teal',
            role: 'setup',
            why: 'Each kid holds both neighbours, so removing one means fixing two arrows.',
          },
          {
            match: 'if head == nil || k <= 0',
            note: 'no kids, or k ≤ 0 (% 0 would crash)',
            tone: 'yellow',
            role: 'guard',
            why: 'No line, or k of 0 or less: there is nothing to remove, and index % 0 would crash.',
          },
          {
            match: 'return head',
            note: 'hand the line back untouched',
            tone: 'yellow',
            role: 'result',
            why: 'The line comes back exactly as it was given.',
          },
          {
            match: 'index := 1',
            note: 'kid 1 is spot 1',
            tone: 'blue',
            role: 'setup',
            why: 'Numbers kids by their first places, so every multiple of k steps out in one walk.',
          },
          {
            match: 'for current := head; current != nil; {',
            note: 'walk every kid once',
            tone: 'orange',
            role: 'loop',
            why: 'The step is done inside the body, because current may be cut out of the line.',
          },
          {
            match: 'next := current.Next',
            note: 'remember who comes next',
            tone: 'orange',
            role: 'setup',
            why: 'Saved first: once this kid steps out, its arrows no longer lead along the line.',
          },
          {
            match: 'if index%k == 0',
            note: 'spot 3, 6, 9… steps out',
            tone: 'red',
            role: 'compare',
            why: '3 % 3 = 0 and 6 % 3 = 0, so kids 3 and 6 step out.',
          },
          {
            match: 'if current.Prev != nil',
            note: 'someone on the left?',
            tone: 'pink',
            role: 'branch',
            why: 'The head has no left neighbour, so it needs the head moved instead.',
          },
          {
            match: 'current.Prev.Next = current.Next',
            note: 'left neighbour grips the next kid',
            tone: 'pink',
            role: 'move',
            why: 'Kid 2 now grips kid 4, skipping 3.',
          },
          {
            match: 'head = current.Next',
            note: 'removing the head? move head on',
            tone: 'purple',
            role: 'move',
            why: 'Only when kid 1 leaves (k = 1) does the line get a new front.',
          },
          {
            match: 'if current.Next != nil',
            note: 'someone on the right?',
            tone: 'pink',
            role: 'guard',
            why: 'The last kid has no right neighbour to fix.',
          },
          {
            match: 'current.Next.Prev = current.Prev',
            note: 'right neighbour grips back',
            tone: 'pink',
            role: 'move',
            why: 'Kid 4 grips back to kid 2, so the line reads right both ways.',
          },
          {
            match: 'current = next',
            note: 'step to the remembered kid',
            tone: 'orange',
            role: 'move',
            why: 'Uses the saved next, so the walk carries on even after a removal.',
          },
          {
            match: 'index++',
            note: 'the next original spot',
            tone: 'blue',
            role: 'update',
            why: 'index never resets, so it always means the kid’s first place in line.',
          },
          {
            match: 'return head',
            note: 'the head (moved only if k = 1)',
            tone: 'green',
            role: 'result',
            why: '1 ⇄ 2 ⇄ 4 ⇄ 5 ⇄ 7, still led by kid 1.',
          },
        ],
        cost: {
          time: 'one walk of the line → O(n)',
          space: 'an index and a few fingers → O(1)',
        },
      },
    },
  ],
};

export default spec;
