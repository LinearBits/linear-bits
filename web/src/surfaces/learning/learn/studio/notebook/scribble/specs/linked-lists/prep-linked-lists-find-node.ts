import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: list 6 → 2 → 9 → 4 → 9 → 1, val = 9 → the node at index 2,
 * which reads on 9 → 4 → 9 → 1.
 * Instrumented catalog solution:
 *   check 6 (no) → move · check 2 (no) → move · check 9 (yes) → return index 2
 * Miss: val = 5 → checks 6, 2, 9, 4, 9, 1 (all no), head becomes nil → return nil.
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

/** The finger (head) on `at`; every car before it already checked. */
function finger(at: string, hit = false): Pick<GraphFrame, 'labels' | 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of ORDER.slice(0, ORDER.indexOf(at))) nodes[id] = 'visited';
  nodes[at] = 'current';
  tones[at] = hit ? 'pink' : 'blue';
  return { labels: VALUES, nodes, tones, tags: { [at]: 'head' } };
}

const ask = (car: string, val: number, yes: boolean) => [
  { label: 'check', value: `${car} == ${val}?`, tone: 'purple' as const },
  {
    label: 'answer',
    value: yes ? 'yes!' : 'no',
    tone: yes ? ('green' as const) : ('red' as const),
  },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-find-node',
  title: 'How Find Node works',
  kicker: 'A toy train, a number on every car, and a finger that walks from the front',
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
        footer: 'Two cars say 9 — we want the one nearer the front.',
      },
    },
    {
      id: 'map',
      label: 'The list',
      title: 'Cars as a linked list',
      tone: 'blue',
      body: [
        'Each car is a node: its painted number is **Val**, and its hook to the car behind is **Next**. The last car’s hook holds nothing: nil.',
        'We are only given the front car, called the [[blue|head]].',
      ],
      scene: {
        ...train,
        headline: 'Each car hooks onto the next one',
        frames: [
          {
            hint: 'The head is the 6. Two cars are painted 9: the third and the fifth.',
            labels: VALUES,
            nodes: { n0: 'current' },
            tones: { n0: 'blue', n2: 'yellow', n4: 'yellow' },
            tags: { n0: 'head' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Jump or walk?',
      title: 'Can we jump to a car?',
      tone: 'pink',
      body: [
        'In an array you could jump straight to box 2. A train has no seat numbers: a car only knows the car hooked behind it.',
        'So the only way is to [[green|walk from the front]], one hook at a time, checking each car’s number.',
      ],
      note: 'Walking is fine here: each car gets looked at once at most.',
      scene: {
        kind: 'cards',
        headline: 'Jump to a car, or walk to it?',
        cards: [
          {
            title: 'Jump there',
            lines: ['“go to car number 2”', 'cars have no numbers', 'a list cannot do this'],
            value: 'can’t',
            tone: 'red',
            icon: 'rocket',
          },
          {
            title: 'Walk the hooks',
            lines: ['start at the front car', 'is it 9? no → next car', 'stop at the first 9'],
            value: '3 checks',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Your finger',
      title: 'Move your finger, not the train',
      tone: 'orange',
      body: [
        'Put your finger on the head car. If its number is not 9, slide the finger along the hook to the next car.',
        'The code reuses the name **head** for the finger. Moving it does not change the train — it only changes which car you are [[blue|pointing at]].',
      ],
      scene: {
        ...train,
        headline: 'head = head.Next slides the finger',
        frames: [
          {
            hint: 'The finger is on the 6. Not 9 → slide it along the hook to the 2.',
            ...finger('n0'),
            edges: [{ from: 'n0', to: 'n1', tone: 'blue' }],
            board: ask('6', 9, false),
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Find the 9',
      title: 'Check, then slide',
      tone: 'green',
      body: [
        'Each move: is this car’s number 9? Yes → hand back this car. No → slide to the next car.',
      ],
      note: 'Green = checked, not a match. The ring is where the finger is now.',
      scene: {
        ...train,
        headline: 'Looking for 9',
        frames: [
          {
            hint: 'Finger on the 6. Is it 9? No → slide to the next car.',
            ...finger('n0'),
            board: ask('6', 9, false),
          },
          {
            hint: 'Finger on the 2. Is it 9? No → slide again.',
            ...finger('n1'),
            edges: [{ from: 'n0', to: 'n1', tone: 'blue' }],
            board: ask('2', 9, false),
          },
          {
            hint: 'Finger on the 9. Is it 9? Yes! Hand back this car — stop walking.',
            ...finger('n2', true),
            edges: [{ from: 'n1', to: 'n2', tone: 'blue' }],
            board: ask('9', 9, true),
            say: { text: 'the second 9 is never even looked at', tone: 'pink' },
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
        'Now look for a 5. The finger checks all six cars: 6, 2, 9, 4, 9, 1 — no 5 anywhere.',
        'After the last car the finger slides onto nil. The loop ends, and the answer is [[red|nil]].',
      ],
      scene: {
        ...train,
        headline: 'Looking for 5',
        frames: [
          {
            hint: 'Start: the finger on the 6. Not 5 → slide.',
            ...finger('n0'),
            board: ask('6', 5, false),
          },
          {
            hint: '2, 9, 4 and 9 are not 5 either. Now the finger is on the 1: not 5.',
            ...finger('n5'),
            board: ask('1', 5, false),
          },
          {
            hint: 'Slide again: the finger lands on nil. No car is left, so the walk stops.',
            ...finger('nil'),
            tones: { nil: 'red' },
            edges: [{ from: 'n5', to: 'nil', tone: 'red' }],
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'head is the finger. The loop checks one car per pass and slides the finger along the hook; reaching nil means the number is not on the train.',
      ],
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc findNode(head *ListNode, val int) *ListNode {\n\tfor head != nil {\n\t\tif head.Val == val {\n\t\t\treturn head\n\t\t}\n\t\thead = head.Next\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'Val  int',
            note: 'the number painted on the car',
            tone: 'teal',
            role: 'setup',
            why: 'This is what we compare with 9.',
          },
          {
            match: 'Next *ListNode',
            note: 'the hook to the next car',
            tone: 'blue',
            role: 'setup',
            why: 'A car only knows the car behind it, so we must walk from the front.',
          },
          {
            match: 'for head != nil {',
            note: 'still on a car, not past the end',
            tone: 'purple',
            role: 'loop',
            why: 'After the last car the finger slides onto nil, which ends the search.',
          },
          {
            match: 'if head.Val == val {',
            note: 'is this car the 9?',
            tone: 'purple',
            role: 'compare',
            why: 'Checks cars front to back, so the first 9 wins, not the second one.',
          },
          {
            match: 'return head',
            note: 'yes → hand back this car',
            tone: 'pink',
            role: 'result',
            why: 'The car is still hooked on, so the train reads on 9 → 4 → 9 → 1.',
          },
          {
            match: 'head = head.Next',
            note: 'no → slide the finger along',
            tone: 'blue',
            role: 'move',
            why: 'head is only our finger; moving it does not change the train.',
          },
          {
            match: 'return nil',
            note: 'walked off the end: not found',
            tone: 'red',
            role: 'result',
            why: 'Looking for 5, all six cars said no.',
          },
        ],
        cost: {
          time: 'each car checked at most once → O(n)',
          space: 'just the finger → O(1)',
        },
      },
    },
  ],
};

export default spec;
