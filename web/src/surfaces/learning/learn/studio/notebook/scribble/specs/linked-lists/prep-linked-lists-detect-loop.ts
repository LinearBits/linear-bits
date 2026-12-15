import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: list 1 → 2 → 3 → 4 → 5 → 6, and 6 links back to 3 (loopAt = 2).
 * Answer: the node holding 3.
 * Instrumented catalog solution (node = its value):
 *   start slow 1 fast 1
 *   move  slow 2 fast 3 · slow 3 fast 5 · slow 4 fast 3 · slow 5 fast 5 → meet at 5
 *   reset slow 1 (fast stays on 5)
 *   lockstep slow 2 fast 6 · slow 3 fast 3 → return 3
 * No-loop check: 1 → 2 → 3 → 4 → 5 → nil: slow 2 fast 3 · slow 3 fast 5,
 * then fast.Next is nil → return nil.
 */

const loop: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 4, y: 50 },
    { id: '2', x: 20, y: 50 },
    { id: '3', x: 38, y: 50 },
    { id: '4', x: 58, y: 10 },
    { id: '5', x: 78, y: 50 },
    { id: '6', x: 58, y: 90 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
    { from: '4', to: '5' },
    { from: '5', to: '6' },
    { from: '6', to: '3' },
  ],
};

const straight: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 4, y: 50 },
    { id: '2', x: 20, y: 50 },
    { id: '3', x: 36, y: 50 },
    { id: '4', x: 52, y: 50 },
    { id: '5', x: 68, y: 50 },
    { id: 'nil', x: 88, y: 50 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
    { from: '4', to: '5' },
    { from: '5', to: 'nil' },
  ],
};

type Edges = NonNullable<GraphFrame['edges']>;
/** Dashed, so a fast step on the same arrow still shows underneath. */
const slowStep = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'blue',
  style: 'dashed',
});
const fastStep = (from: string, to: string): Edges[number] => ({ from, to, tone: 'orange' });

/** Where the two runners stand: tones, tags, and a ring on a shared stone. */
function runners(slow: string, fast: string): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  if (slow === fast) {
    return { nodes: { [slow]: 'current' }, tones: { [slow]: 'pink' }, tags: { [slow]: 'both' } };
  }
  return {
    tones: { [slow]: 'blue', [fast]: 'orange' },
    tags: { [slow]: 'slow', [fast]: 'fast' },
  };
}

const spots = (slow: string, fast: string) => [
  { label: 'slow', value: `on ${slow}`, tone: 'blue' as const },
  { label: 'fast', value: `on ${fast}`, tone: 'orange' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-detect-loop',
  title: 'How Detect Loop works',
  kicker: 'A clue trail that bends back on itself, and two runners who find the bend',
  steps: [
    {
      id: 'story',
      label: 'The clue trail',
      title: 'A treasure hunt that never ends',
      tone: 'teal',
      body: [
        'Each clue card says where the next card is hidden: 1 → 2 → 3 → 4 → 5 → 6. But a prankster made card 6 point back to [[pink|card 3]].',
        'Follow the clues and you go round 3, 4, 5, 6 forever. Which card is the first one you would read **twice**?',
      ],
      note: 'If the trail has no loop, the last card just says “the end”. Then the answer is nothing (nil).',
      scene: {
        kind: 'story',
        headline: 'Find where the trail starts to loop',
        props: [
          { icon: 'envelope', label: 'Clue cards', sub: '1 → 2 → … → 6', tone: 'teal', badge: '6' },
          { icon: 'person', label: 'Prankster', sub: 'card 6 → card 3', tone: 'red' },
          { icon: 'flag', label: 'The loop door', sub: 'first card twice', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'bends it', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Each card only knows the next card — nothing else.',
      },
    },
    {
      id: 'map',
      label: 'The list',
      title: 'Cards as a linked list',
      tone: 'blue',
      body: [
        'Each card is a node, and its arrow is the node’s **next** pointer. Cards 1 and 2 are the path in; 3, 4, 5, 6 make the loop.',
        'We are only handed card 1. We cannot count the cards or look at them all at once — only follow arrows.',
      ],
      note: 'The loop’s entry is the only card with two arrows coming in: from 2 and from 6.',
      scene: {
        ...loop,
        headline: 'Path in: 1, 2 · loop: 3, 4, 5, 6',
        frames: [
          {
            hint: 'Card 3 has two arrows coming in — but from card 1 you cannot see that.',
            nodes: { '1': 'current' },
            tags: { '1': 'head' },
            edges: [
              { from: '2', to: '3', tone: 'pink' },
              { from: '6', to: '3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Notebook or runners',
      title: 'Write down every card?',
      tone: 'pink',
      body: [
        'The obvious plan: carry a notebook and write down every card you read. The first card already in the notebook is the answer.',
        'It works, but the notebook grows with the trail. A million cards → a million notes. Two runners on the trail need [[green|no notebook at all]].',
      ],
      note: 'The runners only remember where they are standing: two pointers, however long the trail.',
      scene: {
        kind: 'cards',
        headline: 'Remember everything, or remember nothing?',
        cards: [
          {
            title: 'Notebook',
            lines: [
              'note every card you read',
              'seen it before? that’s it',
              'notes grow with the trail',
            ],
            value: 'n notes',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'Two runners',
            lines: ['slow takes 1 step', 'fast takes 2 steps', 'they meet inside a loop'],
            value: '2 spots',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'race',
      label: 'The race',
      title: 'Slow takes 1 step, fast takes 2',
      tone: 'orange',
      body: [
        'Both runners start on card 1. Each move, [[blue|slow]] follows one arrow and [[orange|fast]] follows two.',
        'On a straight trail, fast would reach the end. In a loop, fast laps around and catches slow from behind — they land on the **same card**.',
      ],
      note: 'Inside the loop, fast gains one card per move, so it can never jump over slow.',
      scene: {
        ...loop,
        headline: 'Blue dashes = slow, orange = fast’s steps',
        frames: [
          {
            hint: 'Start: both runners stand on card 1.',
            ...runners('1', '1'),
            board: spots('1', '1'),
          },
          {
            hint: 'Move 1: slow 1 → 2. Fast 1 → 2 → 3.',
            ...runners('2', '3'),
            edges: [fastStep('1', '2'), fastStep('2', '3'), slowStep('1', '2')],
            board: spots('2', '3'),
          },
          {
            hint: 'Move 2: slow 2 → 3. Fast 3 → 4 → 5.',
            ...runners('3', '5'),
            edges: [slowStep('2', '3'), fastStep('3', '4'), fastStep('4', '5')],
            board: spots('3', '5'),
          },
          {
            hint: 'Move 3: slow 3 → 4. Fast 5 → 6 → 3 — it went round the loop!',
            ...runners('4', '3'),
            edges: [slowStep('3', '4'), fastStep('5', '6'), fastStep('6', '3')],
            board: spots('4', '3'),
          },
          {
            hint: 'Move 4: slow 4 → 5. Fast 3 → 4 → 5. Same card: they meet on 5!',
            ...runners('5', '5'),
            edges: [fastStep('3', '4'), fastStep('4', '5'), slowStep('4', '5')],
            board: [{ label: 'meet', value: 'card 5', tone: 'pink' }],
            say: { text: 'slow == fast → there IS a loop', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The secret',
      title: 'Same distance to the door',
      tone: 'purple',
      body: [
        'Here is the surprise. From card 1 to the loop door (card 3) is [[blue|2 arrows]]. From the meeting card 5 to the door is also [[orange|2 arrows]]: 5 → 6 → 3.',
        'That is no luck. Fast walked exactly twice as far as slow, and the maths makes these two distances line up (give or take whole laps).',
      ],
      note: 'So: put one runner back on card 1, and walk both **one** step at a time. They meet at the door.',
      scene: {
        ...loop,
        headline: 'Head → door and meeting card → door',
        frames: [
          {
            hint: 'Blue: 1 → 2 → 3 is 2 arrows. Orange: 5 → 6 → 3 is 2 arrows too.',
            nodes: { '3': 'current' },
            tones: { '1': 'blue', '5': 'orange', '3': 'pink' },
            tags: { '1': 'head', '5': 'meet', '3': 'door' },
            edges: [slowStep('1', '2'), slowStep('2', '3'), fastStep('5', '6'), fastStep('6', '3')],
            board: [
              { label: 'head → door', value: '2 steps', tone: 'blue' },
              { label: 'meet → door', value: '2 steps', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'lockstep',
      label: 'Walk to the door',
      title: 'Back to the start, then side by side',
      tone: 'green',
      body: [
        'slow jumps back to card 1. fast stays on card 5. Now **both** take one step per move.',
        'The first card where they stand together is the loop door — the answer.',
      ],
      scene: {
        ...loop,
        headline: 'Both runners now take one step',
        frames: [
          {
            hint: 'slow goes back to card 1. fast stays on card 5, where they met.',
            ...runners('1', '5'),
            board: spots('1', '5'),
          },
          {
            hint: 'Step: slow 1 → 2, fast 5 → 6. Different cards — keep going.',
            ...runners('2', '6'),
            edges: [slowStep('1', '2'), fastStep('5', '6')],
            board: spots('2', '6'),
          },
          {
            hint: 'Step: slow 2 → 3, fast 6 → 3. Together on card 3: that is the door!',
            ...runners('3', '3'),
            edges: [slowStep('2', '3'), fastStep('6', '3')],
            board: [{ label: 'return', value: 'card 3', tone: 'pink' }],
            say: { text: 'the loop starts at 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'no-loop',
      label: 'No loop',
      title: 'When the trail just ends',
      tone: 'yellow',
      body: [
        'Now a fair trail: 1 → 2 → 3 → 4 → 5, and card 5 says “the end” (nil).',
        'fast runs ahead. As soon as fast cannot take two more steps, the trail has an end — and a trail with an end has [[red|no loop]].',
      ],
      scene: {
        ...straight,
        headline: 'A trail that ends in nil',
        frames: [
          {
            hint: 'Start: both runners on card 1.',
            ...runners('1', '1'),
            board: spots('1', '1'),
          },
          {
            hint: 'Move 1: slow 1 → 2. Fast 1 → 2 → 3.',
            ...runners('2', '3'),
            edges: [fastStep('1', '2'), fastStep('2', '3'), slowStep('1', '2')],
            board: spots('2', '3'),
          },
          {
            hint: 'Move 2: slow 2 → 3. Fast 3 → 4 → 5.',
            ...runners('3', '5'),
            edges: [slowStep('2', '3'), fastStep('3', '4'), fastStep('4', '5')],
            board: spots('3', '5'),
          },
          {
            hint: 'Fast is on 5, and 5’s next is nil: fast can’t take two steps. Stop.',
            ...runners('3', '5'),
            nodes: { nil: 'current' },
            edges: [{ from: '5', to: 'nil', tone: 'red' }],
            board: [{ label: 'return', value: 'nil', tone: 'red' }],
            say: { text: 'the trail ends → no loop', tone: 'red' },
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
        'For our trail the function returns the node holding [[pink|3]] — the first card you would read twice.',
        'Two runners, no notebook: phase one finds out **whether** there is a loop, phase two finds **where** it starts.',
      ],
      note: 'Answer: node 3 (loopAt = 2). The fair trail 1 → … → 5 gives nil.',
      scene: {
        ...loop,
        headline: 'The loop door is card 3',
        frames: [
          {
            hint: 'Card 3: reached from 2 on the way in, and again from 6 after every lap.',
            nodes: { '3': 'done', '1': 'visited', '2': 'visited' },
            tones: { '3': 'pink' },
            tags: { '3': 'door' },
            edges: [
              { from: '3', to: '4', tone: 'pink' },
              { from: '4', to: '5', tone: 'pink' },
              { from: '5', to: '6', tone: 'pink' },
              { from: '6', to: '3', tone: 'pink' },
            ],
            board: [
              { label: 'loop', value: '3 4 5 6', tone: 'pink' },
              { label: 'answer', value: 'node 3', tone: 'green' },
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
        'The outer loop is the race; the inner loop is the side-by-side walk to the door. If fast ever runs out of trail, the function returns nil.',
      ],
      note: 'Only two pointers, however long the list.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc detectLoop(head *ListNode) *ListNode {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tslow, fast := head, head\n\tfor fast != nil && fast.Next != nil {\n\t\tslow = slow.Next\n\t\tfast = fast.Next.Next\n\t\tif slow == fast {\n\t\t\tslow = head\n\t\t\tfor slow != fast {\n\t\t\t\tslow = slow.Next\n\t\t\t\tfast = fast.Next\n\t\t\t}\n\t\t\treturn slow\n\t\t}\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'a clue card’s arrow to the next card',
            tone: 'blue',
            role: 'setup',
            why: "We can only follow arrows forward, one card at a time; we can't see the whole trail.",
          },
          {
            match: 'if head == nil {',
            note: 'no cards → no loop',
            tone: 'red',
            role: 'guard',
            why: 'An empty trail has nothing to loop.',
          },
          {
            match: 'return nil',
            note: 'no loop door',
            tone: 'red',
            role: 'result',
            why: 'nil means there is no loop.',
          },
          {
            match: 'slow, fast := head, head',
            note: 'both runners start on card 1',
            tone: 'teal',
            role: 'setup',
            why: 'Two runners instead of a notebook: no memory grows, however long the trail.',
          },
          {
            match: 'for fast != nil && fast.Next != nil {',
            note: 'fast can still take two steps',
            tone: 'red',
            role: 'loop',
            why: 'If fast runs out of trail, the trail has an end, and a trail with an end has no loop.',
          },
          {
            match: 'slow = slow.Next',
            note: 'slow: one arrow',
            tone: 'blue',
            role: 'move',
            why: 'Slow walks 1, 2, 3, 4, 5.',
          },
          {
            match: 'fast = fast.Next.Next',
            note: 'fast: two arrows',
            tone: 'orange',
            role: 'move',
            why: 'Inside the loop fast gains one card per move, so it catches slow from behind.',
          },
          {
            match: 'if slow == fast {',
            note: 'they met on card 5 → a loop',
            tone: 'pink',
            role: 'compare',
            why: 'Phase one is over: meeting proves there is a loop. Phase two finds where it starts.',
          },
          {
            match: 'slow = head',
            note: 'slow back to card 1',
            tone: 'green',
            role: 'move',
            why: 'From card 1 to the door is 2 arrows, the same as from the meeting card 5 to the door.',
          },
          {
            match: 'for slow != fast {',
            note: 'walk side by side to the door',
            tone: 'green',
            role: 'loop',
            why: 'Equal distances mean the first card they share is the loop door.',
          },
          {
            match: 'slow = slow.Next',
            note: 'slow: one step',
            tone: 'blue',
            role: 'move',
            why: '1 → 2 → 3.',
          },
          {
            match: 'fast = fast.Next',
            note: 'now fast takes one step too',
            tone: 'green',
            role: 'move',
            why: 'Same speed now: 5 → 6 → 3, so both arrive at card 3 together.',
          },
          {
            match: 'return slow',
            note: 'together on the door: card 3',
            tone: 'pink',
            role: 'result',
            why: 'The first card you would read twice.',
          },
          {
            match: 'return nil',
            note: 'the trail ended: no loop',
            tone: 'red',
            role: 'result',
            why: 'fast reached nil, so there is no loop door to hand back.',
          },
        ],
        cost: {
          time: 'each runner walks the list a few times → O(n)',
          space: 'two pointers, no notebook → O(1)',
        },
      },
    },
  ],
};

export default spec;
