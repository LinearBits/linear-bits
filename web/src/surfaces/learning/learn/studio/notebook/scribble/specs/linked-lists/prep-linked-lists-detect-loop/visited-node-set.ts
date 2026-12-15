import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: list 1 → 2 → 3 → 4 → 5 → 6, and 6 links back to 3 (loopAt = 2).
 * Answer: the node holding 3.
 * Instrumented visited-set solution (node = its value):
 *   at 1 new (seen 1) · at 2 new · at 3 new · at 4 new · at 5 new · at 6 new (seen 6)
 *   6.next → 3: already in seen → return 3
 * No-loop check: 1 → 2 → 3 → 4 → 5 → nil: cards 1..5 all new (seen 5),
 * then current = nil → return nil.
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

type Edge = NonNullable<GraphFrame['edges']>[number];
const step = (from: string, to: string): Edge => ({ from, to, tone: 'orange' });

const book = (...ids: string[]) => ({ label: 'notebook', items: ids });
/** Cards already written down are visited; `at` is where current stands. */
function reading(at: string, written: string[]): Pick<GraphFrame, 'nodes' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  for (const id of written) nodes[id] = 'visited';
  nodes[at] = 'current';
  return { nodes, tags: { [at]: 'cur' } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-detect-loop',
  solution: {
    approachId: 'visited-node-set',
    label: 'Visited node set',
    file: 'variants/visited-set.go',
  },
  title: 'Detect Loop with a notebook',
  kicker: 'Write down every clue card you read; the first one you meet again is the door',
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
        footer: 'This time: carry a notebook and write down every card.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two runners, or a notebook?',
      tone: 'pink',
      body: [
        'The main way sends two runners, one twice as fast. They meet inside the loop, and a second walk finds the door — with no notes at all.',
        'This way is the plain one: [[blue|write down every card]] you read. The first card that is already in the notebook is the answer.',
      ],
      note: 'Both take O(n) steps. The notebook grows with the trail: O(n) memory instead of two spots.',
      scene: {
        kind: 'cards',
        headline: 'Remember nothing, or remember everything?',
        cards: [
          {
            title: 'Two runners',
            lines: ['slow takes 1, fast takes 2', 'meet, then walk to door', 'the main way'],
            value: '2 spots',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Notebook',
            lines: [
              'note every card you read',
              'seen it before? that’s it',
              'notes grow with the trail',
            ],
            value: 'n notes',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the notebook.',
      },
    },
    {
      id: 'idea',
      label: 'Read twice',
      title: 'The door is the first card you meet again',
      tone: 'orange',
      body: [
        'Walking the trail, every card before the door is read **once**. The door, card 3, is reached first from card 2 and again from card 6.',
        'So the first card that is [[orange|already written down]] when you reach it must be the door. A trail with no loop never repeats a card, and just ends.',
      ],
      note: 'The notebook stores the card itself, not its number: two different cards may carry the same number.',
      scene: {
        ...loop,
        headline: 'Card 3 is reached from 2 and from 6',
        frames: [
          {
            hint: 'Two arrows come into card 3. The second one brings you back to a card you know.',
            nodes: { '3': 'current' },
            tones: { '3': 'pink' },
            tags: { '1': 'head', '3': 'door' },
            edges: [
              { from: '2', to: '3', tone: 'blue' },
              { from: '6', to: '3', tone: 'pink' },
            ],
            board: [
              { label: 'first visit', value: 'from card 2', tone: 'blue' },
              { label: 'second', value: 'from card 6', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Write it down',
      title: 'Check the notebook, then write',
      tone: 'green',
      body: [
        'At each card: is it in the notebook? No — write it down and follow its arrow. [[pink|Yes]] — stop: that card is the answer.',
      ],
      note: 'The notebook is a Go map used as a set: only the keys matter.',
      scene: {
        ...loop,
        headline: 'Orange arrow = the step just taken',
        frames: [
          {
            hint: 'Start: current on card 1. The notebook is empty.',
            ...reading('1', []),
            strip: book(),
          },
          {
            hint: 'Card 1 is not in the notebook: write it down, then follow its arrow.',
            ...reading('1', []),
            strip: book('1'),
            board: [{ label: 'in book?', value: 'no → write 1', tone: 'blue' }],
          },
          {
            hint: 'Card 2: not in the notebook. Write it down.',
            ...reading('2', ['1']),
            edges: [step('1', '2')],
            strip: book('1', '2'),
            board: [{ label: 'in book?', value: 'no → write 2', tone: 'blue' }],
          },
          {
            hint: 'Card 3: not in the notebook yet. Write it down.',
            ...reading('3', ['1', '2']),
            edges: [step('2', '3')],
            strip: book('1', '2', '3'),
            board: [{ label: 'in book?', value: 'no → write 3', tone: 'blue' }],
          },
          {
            hint: 'Card 4: new. Write it down.',
            ...reading('4', ['1', '2', '3']),
            edges: [step('3', '4')],
            strip: book('1', '2', '3', '4'),
            board: [{ label: 'in book?', value: 'no → write 4', tone: 'blue' }],
          },
          {
            hint: 'Card 5: new. Write it down.',
            ...reading('5', ['1', '2', '3', '4']),
            edges: [step('4', '5')],
            strip: book('1', '2', '3', '4', '5'),
            board: [{ label: 'in book?', value: 'no → write 5', tone: 'blue' }],
          },
          {
            hint: 'Card 6: new. Write it down. Its arrow points back to card 3.',
            ...reading('6', ['1', '2', '3', '4', '5']),
            edges: [step('5', '6')],
            strip: book('1', '2', '3', '4', '5', '6'),
            board: [{ label: 'in book?', value: 'no → write 6', tone: 'blue' }],
          },
          {
            hint: 'Back on card 3 — and 3 is already in the notebook! Return card 3.',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'current',
              '4': 'visited',
              '5': 'visited',
              '6': 'visited',
            },
            tones: { '3': 'pink' },
            tags: { '3': 'cur' },
            edges: [{ from: '6', to: '3', tone: 'pink' }],
            strip: book('1', '2', '3', '4', '5', '6'),
            board: [{ label: 'in book?', value: 'yes → return 3', tone: 'pink' }],
            say: { text: 'the first card read twice is the door', tone: 'pink' },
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
        'Every card is new, so each one is written down. Then the next card is nil, the walk stops, and the answer is [[red|nil: no loop]].',
      ],
      scene: {
        ...straight,
        headline: 'A trail that ends in nil',
        frames: [
          {
            hint: 'Start: current on card 1, the notebook is empty.',
            ...reading('1', []),
            strip: book(),
          },
          {
            hint: 'Cards 1, 2 and 3 are all new: write each one down.',
            ...reading('3', ['1', '2']),
            edges: [step('1', '2'), step('2', '3')],
            strip: book('1', '2', '3'),
          },
          {
            hint: 'Cards 4 and 5 are new too. Write them down.',
            ...reading('5', ['1', '2', '3', '4']),
            edges: [step('3', '4'), step('4', '5')],
            strip: book('1', '2', '3', '4', '5'),
          },
          {
            hint: 'Card 5’s arrow leads to nil. No card was read twice: return nil.',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
              nil: 'current',
            },
            edges: [{ from: '5', to: 'nil', tone: 'red' }],
            strip: book('1', '2', '3', '4', '5'),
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
        'It took seven card visits: six new cards written down, then one card found in the notebook.',
      ],
      note: 'Answer: node 3 (loopAt = 2). The fair trail 1 → … → 5 gives nil.',
      scene: {
        ...loop,
        headline: 'The loop door is card 3',
        frames: [
          {
            hint: 'Card 3: reached from 2 on the way in, and again from 6 after the loop.',
            nodes: { '3': 'done', '1': 'visited', '2': 'visited' },
            tones: { '3': 'pink' },
            tags: { '3': 'door' },
            edges: [
              { from: '3', to: '4', tone: 'pink' },
              { from: '4', to: '5', tone: 'pink' },
              { from: '5', to: '6', tone: 'pink' },
              { from: '6', to: '3', tone: 'pink' },
            ],
            strip: book('1', '2', '3', '4', '5', '6'),
            board: [
              { label: 'loop', value: '3 4 5 6', tone: 'pink' },
              { label: 'answer', value: 'node 3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Notebook size',
      title: 'The notebook grows with the trail',
      tone: 'purple',
      body: [
        'Every card before the answer gets a line in the notebook, so a trail of n cards can need **n** lines.',
        'That is quick to check — one look per card — but the two runners do the same job remembering only [[green|two spots]].',
      ],
      note: 'Fine for most trails; the runners win when memory is tight.',
      scene: {
        kind: 'growth',
        headline: 'Lines in the notebook at most',
        rows: [
          { left: '6 cards', right: '6 lines' },
          { left: '1,000 cards', right: '1,000 lines' },
          { left: '1 million', right: '1 million lines' },
        ],
        mood: 'worried',
        footer: 'Two runners: 2 spots, however long the trail.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'seen is the notebook. The loop follows the arrows from the head: a card already in seen is returned, otherwise it is written down. Reaching nil means no loop.',
      ],
      note: 'One loop, one look in the notebook per card.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc detectLoop(head *ListNode) *ListNode {\n\tseen := make(map[*ListNode]struct{})\n\tfor current := head; current != nil; current = current.Next {\n\t\tif _, exists := seen[current]; exists {\n\t\t\treturn current\n\t\t}\n\t\tseen[current] = struct{}{}\n\t}\n\treturn nil\n}',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'a clue card’s arrow to the next card',
            tone: 'blue',
            role: 'setup',
            why: 'Each card knows only the next one, so a loop never reaches nil on its own.',
          },
          {
            match: 'seen := make',
            note: 'the notebook of cards already read',
            tone: 'yellow',
            role: 'setup',
            why: 'Keyed by the card itself, not its number: memory for every card, but no pointer tricks.',
          },
          {
            match: 'for current := head',
            note: 'follow the arrows from card 1',
            tone: 'teal',
            role: 'loop',
            why: 'Follows the arrows one card at a time; with no loop it ends at nil.',
          },
          {
            match: 'if _, exists := seen[current]; exists',
            note: 'read this card before?',
            tone: 'pink',
            role: 'lookup',
            why: 'One look in the notebook tells if this card was read before.',
          },
          {
            match: 'return current',
            note: 'yes: the door, card 3',
            tone: 'pink',
            role: 'result',
            why: 'The first card met twice is where the loop starts: 6 led back to card 3.',
          },
          {
            match: 'seen[current] = struct{}{}',
            note: 'no: write it down',
            tone: 'green',
            role: 'store',
            why: 'Writes the card down so a second visit will be noticed.',
          },
          {
            match: 'return nil',
            note: 'the trail ended: no loop',
            tone: 'red',
            role: 'result',
            why: 'The trail reached nil, so nothing loops.',
          },
        ],
        cost: {
          time: 'one look in the notebook per card → O(n)',
          space: 'one notebook line per card → O(n)',
        },
      },
    },
  ],
};

export default spec;
