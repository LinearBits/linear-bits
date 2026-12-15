import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 1 ⇄ 2 ⇄ 3 ⇄ 4 ⇄ 5 ⇄ 6 ⇄ 7, k = 3 → 1 ⇄ 2 ⇄ 4 ⇄ 5 ⇄ 7.
 * Instrumented catalog solution:
 *   count pass: 7 nodes, k = 3 ≤ 7 → go on
 *   at 1 step 1 · at 2 step 2 · at 3 step 3 → delete 3, link 2 ⇄ 4, step 0, cur = 4
 *   at 4 step 1 · at 5 step 2 · at 6 step 3 → delete 6, link 5 ⇄ 7, step 0, cur = 7
 *   at 7 step 1 · cur = nil → done
 *   forward 1 2 4 5 7 · backward 7 5 4 2 1
 * Edge cases (same list): k = 1 → [] (every node, head moves each time),
 * k = 7 → 1..6, k = 8 or k = 0 → unchanged.
 *
 * Every pair of neighbours has two arrows: next (→) and prev (←), drawn as a
 * bent pair. Deleted nodes are hidden; the bridging arrows 2 ⇄ 4 and 5 ⇄ 7
 * are hidden edges drawn once the bridge exists.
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

/** The untouched line, without the bridges that only exist after a removal. */
const plain: Omit<GraphScene, 'frames' | 'headline'> = {
  ...line,
  edges: line.edges.filter((edge) => !edge.hidden),
};

type Edges = NonNullable<GraphFrame['edges']>;
const bridge = (a: string, b: string, tone: 'pink' | 'ink' = 'ink'): Edges => [
  { from: a, to: b, tone },
  { from: b, to: a, tone },
];

const walk = (step: string, cur: string) => [
  { label: 'cur', value: cur, tone: 'orange' as const },
  { label: 'step', value: step, tone: 'blue' as const },
  { label: 'k', value: '3' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-delete-every-kth-node-in-dll',
  title: 'How Delete Every Kth Node in DLL works',
  kicker: 'Seven kids hold hands both ways, and every third one steps out of the line',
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
        footer: '1 2 3 4 5 6 7 should become 1 2 4 5 7.',
      },
    },
    {
      id: 'two-hands',
      label: 'Both hands',
      title: 'Fixing one hand is not enough',
      tone: 'red',
      body: [
        'When kid 3 leaves, kid 2’s right hand must take kid 4. Easy to stop there — but kid 4’s **left** hand still holds kid 3, who is gone.',
        'Walk the line backwards from 7 and you would bump into kid 3 again. Both neighbours must re-grip: [[pink|2 → 4]] and [[pink|4 → 2]].',
      ],
      note: 'In code: prev.Next = next and next.Prev = prev. Missing either one leaves a broken line.',
      scene: {
        kind: 'cards',
        headline: 'Kid 3 leaves: what do the neighbours do?',
        cards: [
          {
            title: 'Fix next only',
            lines: ['2’s right hand → 4', '4’s left hand → 3 still', 'backwards walk finds 3'],
            value: 'broken',
            tone: 'red',
            icon: 'chain',
          },
          {
            title: 'Fix both hands',
            lines: ['2’s right hand → 4', '4’s left hand → 2', 'both directions agree'],
            value: 'fixed',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'count',
      label: 'Count first',
      title: 'Is k even inside the line?',
      tone: 'blue',
      body: [
        'Before anyone moves, the code walks the whole line once just to **count** the kids. If k is bigger than the count (or k ≤ 0), nobody steps out: return the line unchanged.',
        'Here there are [[blue|7 kids]] and k = 3, so the deleting walk goes ahead.',
      ],
      note: 'With k = 8 the answer would be the same 7 kids. With k = 1 every kid steps out and the answer is empty.',
      scene: {
        ...plain,
        headline: 'Count the line once',
        frames: [
          {
            hint: 'Start: the line 1 ⇄ 2 ⇄ … ⇄ 7, head on kid 1.',
            nodes: { '1': 'current' },
            tags: { '1': 'head' },
          },
          {
            hint: 'Counted 7 kids. k = 3 is between 1 and 7, so we will delete.',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
              '6': 'visited',
              '7': 'visited',
            },
            tags: { '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7' },
            board: [
              { label: 'count', value: '7', tone: 'blue' },
              { label: 'k', value: '3' },
              { label: 'k ≤ count', value: 'go on', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count and unhook',
      title: 'Count 1, 2, 3 — unhook — start again',
      tone: 'green',
      body: [
        'Walk the line with a counter **step**. When step reaches k, re-grip both neighbours around cur, reset step to 0 and jump cur to the next kid.',
        'The [[red|red]] kid is the one whose count hit 3. [[pink|Pink]] arrows are the new grips.',
      ],
      note: 'Counting restarts after each removal, so kids 3 and 6 go: positions 3 and 6 of the original line.',
      scene: {
        ...line,
        headline: 'Arrow pairs: next → and ← prev',
        frames: [
          {
            hint: 'Start: cur on kid 1, step 0.',
            nodes: { '1': 'current' },
            tags: { '1': 'cur' },
            board: walk('0', '1'),
          },
          {
            hint: 'Kid 1: step = 1. Not 3, move on.',
            nodes: { '1': 'current' },
            tags: { '1': 'cur' },
            board: walk('1', '1'),
          },
          {
            hint: 'Kid 2: step = 2. Not 3, move on.',
            nodes: { '1': 'visited', '2': 'current' },
            tags: { '2': 'cur' },
            board: walk('2', '2'),
          },
          {
            hint: 'Kid 3: step = 3 = k. Kid 3 steps out: 2’s next and 4’s prev must let go.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { '3': 'red' },
            tags: { '3': 'cur' },
            edges: [
              { from: '2', to: '3', tone: 'red', style: 'cross' },
              { from: '4', to: '3', tone: 'red', style: 'cross' },
            ],
            board: walk('3', '3'),
          },
          {
            hint: '2.next = 4 and 4.prev = 2. Reset step to 0, cur jumps to kid 4.',
            hide: ['3'],
            nodes: { '1': 'visited', '2': 'visited', '4': 'current' },
            tags: { '4': 'cur' },
            edges: bridge('2', '4', 'pink'),
            board: walk('0', '4'),
          },
          {
            hint: 'Kid 4: step = 1. Counting started again.',
            hide: ['3'],
            nodes: { '1': 'visited', '2': 'visited', '4': 'current' },
            tags: { '4': 'cur' },
            edges: bridge('2', '4'),
            board: walk('1', '4'),
          },
          {
            hint: 'Kid 5: step = 2. Move on.',
            hide: ['3'],
            nodes: { '1': 'visited', '2': 'visited', '4': 'visited', '5': 'current' },
            tags: { '5': 'cur' },
            edges: bridge('2', '4'),
            board: walk('2', '5'),
          },
          {
            hint: 'Kid 6: step = 3 = k. Kid 6 steps out: 5’s next and 7’s prev must let go.',
            hide: ['3'],
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '4': 'visited',
              '5': 'visited',
              '6': 'current',
            },
            tones: { '6': 'red' },
            tags: { '6': 'cur' },
            edges: [
              ...bridge('2', '4'),
              { from: '5', to: '6', tone: 'red', style: 'cross' },
              { from: '7', to: '6', tone: 'red', style: 'cross' },
            ],
            board: walk('3', '6'),
          },
          {
            hint: '5.next = 7 and 7.prev = 5. Reset step to 0, cur jumps to kid 7.',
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
            board: walk('0', '7'),
          },
          {
            hint: 'Kid 7: step = 1. Its next is nil, so the walk ends.',
            hide: ['3', '6'],
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '4': 'visited',
              '5': 'visited',
              '7': 'current',
            },
            tags: { '7': 'cur' },
            edges: [...bridge('2', '4'), ...bridge('5', '7')],
            board: walk('1', '7'),
            say: { text: 'cur = nil → return head (still kid 1)', tone: 'green' },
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
        'Kid 1 never stepped out, so the head is unchanged.',
      ],
      note: 'If the head itself is deleted (only when k = 1), there is no prev to fix, so the code moves head to next instead.',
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
        'The same seven kids with other k values. k = 1 removes every kid, so the head moves each time and the answer is [[purple|empty]].',
        'k = 7 removes only the last kid (no next to fix). k = 8 is longer than the line, so the count check returns it unchanged.',
      ],
      note: 'k ≤ 0 also returns the line unchanged: there is no 0th kid to count to.',
      scene: {
        kind: 'cards',
        headline: 'Same line, three other k values',
        cards: [
          {
            title: 'k = 1',
            lines: ['all kids step out', 'head moves on', 'answer: empty'],
            value: '[ ]',
            tone: 'purple',
            icon: 'person',
          },
          {
            title: 'k = 7',
            lines: ['only kid 7 goes', 'nothing after it', 'answer: 1 to 6'],
            value: '6 kids',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'k = 8',
            lines: ['8 > 7 kids', 'count check: stop', 'answer: unchanged'],
            value: '7 kids',
            tone: 'teal',
            icon: 'person',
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
        'The first loop counts the kids. The second walks with step; when step hits k it re-grips both neighbours, resets step and jumps to next.',
      ],
      note: 'Two walks of the line and a few fingers, whatever k is.',
      scene: {
        kind: 'code',
        code: 'type DLLNode struct {\n\tVal        int\n\tPrev, Next *DLLNode\n}\n\nfunc deleteEveryKthNodeInDll(head *DLLNode, k int) *DLLNode {\n\tif head == nil || k <= 0 {\n\t\treturn head\n\t}\n\tcount := 0\n\tcur := head\n\tfor cur != nil {\n\t\tcount++\n\t\tcur = cur.Next\n\t}\n\tif k > count {\n\t\treturn head\n\t}\n\tcur = head\n\tstep := 0\n\tfor cur != nil {\n\t\tstep++\n\t\tif step == k {\n\t\t\tprev, next := cur.Prev, cur.Next\n\t\t\tif prev != nil {\n\t\t\t\tprev.Next = next\n\t\t\t} else {\n\t\t\t\thead = next\n\t\t\t}\n\t\t\tif next != nil {\n\t\t\t\tnext.Prev = prev\n\t\t\t}\n\t\t\tstep = 0\n\t\t\tcur = next\n\t\t\tcontinue\n\t\t}\n\t\tcur = cur.Next\n\t}\n\treturn head\n}\n',
        notes: [
          {
            match: 'Prev, Next *DLLNode',
            note: 'two hands: previous and next',
            tone: 'teal',
            role: 'setup',
            why: 'Both hands must be fixed when a kid leaves, or walking backwards would bump into the gone kid.',
          },
          {
            match: 'if head == nil || k <= 0 {',
            note: 'nothing to do → unchanged',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty line has nobody to remove, and k ≤ 0 never counts up to a kid.',
          },
          {
            match: 'return head',
            note: 'hand the line back as is',
            tone: 'yellow',
            role: 'result',
            why: 'Nothing changes.',
          },
          {
            match: 'count := 0',
            note: 'start counting the kids',
            tone: 'blue',
            role: 'setup',
            why: 'We first need to know if k even fits inside the line.',
          },
          {
            match: 'cur := head',
            note: 'start at kid 1',
            tone: 'blue',
            role: 'setup',
            why: 'The counting walk goes from the head to the end.',
          },
          {
            match: 'for cur != nil {',
            note: 'walk the whole line once',
            tone: 'blue',
            role: 'loop',
            why: 'Visits every kid to count them: 7 here.',
          },
          {
            match: 'count++',
            note: 'count the kids',
            tone: 'blue',
            role: 'update',
            why: 'One more kid in the line.',
          },
          {
            match: 'cur = cur.Next',
            note: 'to the next kid',
            tone: 'blue',
            role: 'move',
            why: 'Follows the right hand.',
          },
          {
            match: 'if k > count {',
            note: 'k past the end → unchanged',
            tone: 'blue',
            role: 'guard',
            why: 'k = 8 on 7 kids: the count never reaches k, so nobody steps out.',
          },
          {
            match: 'return head',
            note: 'nobody steps out',
            tone: 'blue',
            role: 'result',
            why: 'The line comes back as it was.',
          },
          {
            match: 'cur = head',
            note: 'back to kid 1',
            tone: 'green',
            role: 'setup',
            why: 'The second walk does the real removing.',
          },
          {
            match: 'step := 0',
            note: 'the counter starts at 0',
            tone: 'blue',
            role: 'setup',
            why: 'Counts 1, 2, 3 along the line, starting again after each removal.',
          },
          {
            match: 'for cur != nil {',
            note: 'walk the line again',
            tone: 'green',
            role: 'loop',
            why: 'Every kid gets a count; every third one steps out.',
          },
          {
            match: 'step++',
            note: 'count 1, 2, 3…',
            tone: 'blue',
            role: 'update',
            why: 'Each kid says the next number.',
          },
          {
            match: 'if step == k {',
            note: 'this kid steps out',
            tone: 'red',
            role: 'compare',
            why: 'Kids 3 and 6 hit the count k = 3.',
          },
          {
            match: 'prev, next := cur.Prev, cur.Next',
            note: 'who stands on each side',
            tone: 'red',
            role: 'lookup',
            why: 'Both neighbours need new grips around the leaving kid.',
          },
          {
            match: 'if prev != nil {',
            note: 'is there a kid on the left?',
            tone: 'pink',
            role: 'branch',
            why: 'Only the head has no left neighbour.',
          },
          {
            match: 'prev.Next = next',
            note: 'left neighbour grips the next kid',
            tone: 'pink',
            role: 'move',
            why: "Kid 2's right hand now takes kid 4.",
          },
          {
            match: 'head = next',
            note: 'deleting the head? move head on',
            tone: 'purple',
            role: 'move',
            why: 'With k = 1 the first kid leaves, so the line starts at the next one.',
          },
          {
            match: 'if next != nil {',
            note: 'is there a kid on the right?',
            tone: 'pink',
            role: 'guard',
            why: 'The last kid has nobody on the right to fix.',
          },
          {
            match: 'next.Prev = prev',
            note: 'right neighbour grips back',
            tone: 'pink',
            role: 'move',
            why: "Kid 4's left hand now takes kid 2, so the line reads the same backwards.",
          },
          {
            match: 'step = 0',
            note: 'start counting again',
            tone: 'green',
            role: 'update',
            why: 'After a removal the count starts over from the next kid.',
          },
          {
            match: 'cur = next',
            note: 'jump past the removed kid',
            tone: 'orange',
            role: 'move',
            why: 'cur.Next still points from the removed kid, so we use the saved next.',
          },
          {
            match: 'continue',
            note: 'skip the normal step',
            tone: 'orange',
            role: 'guard',
            why: 'cur already moved; stepping again would skip a kid.',
          },
          {
            match: 'cur = cur.Next',
            note: 'no removal: next kid',
            tone: 'green',
            role: 'move',
            why: 'Kids who are not on k just pass the count along.',
          },
          {
            match: 'return head',
            note: '1 ⇄ 2 ⇄ 4 ⇄ 5 ⇄ 7',
            tone: 'pink',
            role: 'result',
            why: 'Kid 1 never left, so the head is unchanged here.',
          },
        ],
        cost: {
          time: 'one counting walk + one deleting walk → O(n)',
          space: 'a counter and a few fingers → O(1)',
        },
      },
    },
  ],
};

export default spec;
