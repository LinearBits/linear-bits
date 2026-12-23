import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-trees-nary-tree-monarchy-succession/stepsPart2';

/*
 * Example: lines = ["King Andy Bob Cara", "Andy Matt Alex", "Bob Asha", "Cara Gwen"]
 *   → [King Andy Matt Alex Bob Asha Cara Gwen].
 * buildMonarchyMap: King → (Andy, Bob, Cara), Andy → (Matt, Alex), Bob → (Asha), Cara → (Gwen);
 * king = King (first name of the first line).
 * Instrumented catalog solution, preorder with a stack (successors pushed in reverse):
 *   stack [King]
 *   pop King  push Cara Bob Andy → [Cara Bob Andy]        res King
 *   pop Andy  push Alex Matt     → [Cara Bob Alex Matt]   res + Andy
 *   pop Matt                     → [Cara Bob Alex]        res + Matt
 *   pop Alex                     → [Cara Bob]             res + Alex
 *   pop Bob   push Asha          → [Cara Asha]            res + Bob
 *   pop Asha                     → [Cara]                 res + Asha
 *   pop Cara  push Gwen          → [Gwen]                 res + Cara
 *   pop Gwen                     → []                     res + Gwen
 */

const family: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'King', x: 50, y: 6 },
    { id: 'Andy', x: 20, y: 42 },
    { id: 'Bob', x: 54, y: 42 },
    { id: 'Cara', x: 86, y: 42 },
    { id: 'Matt', x: 8, y: 84 },
    { id: 'Alex', x: 32, y: 84 },
    { id: 'Asha', x: 54, y: 84 },
    { id: 'Gwen', x: 86, y: 84 },
  ],
  edges: [
    { from: 'King', to: 'Andy' },
    { from: 'King', to: 'Bob' },
    { from: 'King', to: 'Cara' },
    { from: 'Andy', to: 'Matt' },
    { from: 'Andy', to: 'Alex' },
    { from: 'Bob', to: 'Asha' },
    { from: 'Cara', to: 'Gwen' },
  ],
};

const ORDER: Record<string, string> = {
  King: '1st',
  Andy: '2nd',
  Matt: '3rd',
  Alex: '4th',
  Bob: '5th',
  Asha: '6th',
  Cara: '7th',
  Gwen: '8th',
};

/** Crowned-in-line names done (tag = place in line), names on the stack frontier, the popped one orange. */
function line(
  placed: string[],
  stacked: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of placed) {
    nodes[id] = 'done';
    tones[id] = 'pink';
    const tag = ORDER[id];
    if (tag) tags[id] = tag;
  }
  for (const id of stacked) nodes[id] = 'frontier';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
    const tag = ORDER[now];
    if (tag) tags[now] = tag;
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-monarchy-succession',
  title: 'How Monarchy Succession works',
  kicker: 'Who wears the crown next? The eldest child’s whole family line comes first',
  steps: [
    {
      id: 'story',
      label: 'The royal scroll',
      title: 'Who is next in line for the crown?',
      tone: 'teal',
      body: [
        'A royal scroll has one line per parent: the parent’s name, then their children, oldest first. The very first name on the scroll is the [[teal|King]].',
        'The line of succession is: the King, then his oldest child and **all** of that child’s family, then the next child and their family, and so on.',
      ],
      note: 'Every person except the King appears as somebody’s child exactly once.',
      scene: {
        kind: 'story',
        headline: '“King Andy Bob Cara” · “Andy Matt Alex” · …',
        props: [
          { icon: 'scroll', label: 'Royal scroll', sub: '4 lines', tone: 'teal', badge: '4' },
          { icon: 'crown', label: 'The King', sub: 'first name read', tone: 'orange' },
          { icon: 'book', label: 'Line of heirs', sub: 'who comes next', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'names', tone: 'faint' },
          { from: 1, to: 2, label: 'orders', tone: 'faint', dashed: true },
        ],
        footer: 'Lines: Bob Asha · Cara Gwen complete the scroll.',
      },
    },
    {
      id: 'build',
      label: 'Build the tree',
      title: 'Turn the scroll into a family tree',
      tone: 'blue',
      body: [
        'Read the scroll line by line. Split each line into names. The first name is the parent; every name after it is added to that parent’s list of children, in order.',
        'A map from name to person makes sure each name becomes **one** person, even when it shows up on two lines.',
      ],
      note: 'The first parent ever read becomes the King.',
      scene: {
        ...family,
        headline: 'The tree grows one scroll line at a time',
        frames: [
          {
            hint: 'Line 1 “King Andy Bob Cara”: the first parent read is the King. His kids: Andy, Bob, Cara.',
            hide: ['Matt', 'Alex', 'Asha', 'Gwen'],
            nodes: { King: 'current', Andy: 'frontier', Bob: 'frontier', Cara: 'frontier' },
            tones: { King: 'orange' },
            board: [
              { label: 'line', value: '1 of 4' },
              { label: 'king', value: 'King', tone: 'orange' },
            ],
          },
          {
            hint: 'Line 2 “Andy Matt Alex”: Andy is already in the map. Add Matt, then Alex, as his kids.',
            hide: ['Asha', 'Gwen'],
            nodes: { Andy: 'current', Matt: 'frontier', Alex: 'frontier' },
            tones: { Andy: 'orange' },
            board: [
              { label: 'line', value: '2 of 4' },
              { label: 'Andy kids', value: 'Matt, Alex' },
            ],
          },
          {
            hint: 'Line 3 “Bob Asha”: Bob gets one child, Asha.',
            hide: ['Gwen'],
            nodes: { Bob: 'current', Asha: 'frontier' },
            tones: { Bob: 'orange' },
            board: [
              { label: 'line', value: '3 of 4' },
              { label: 'Bob kids', value: 'Asha' },
            ],
          },
          {
            hint: 'Line 4 “Cara Gwen”: Cara gets Gwen. The family tree is complete: 8 people.',
            nodes: { Cara: 'current', Gwen: 'frontier' },
            tones: { Cara: 'orange' },
            board: [
              { label: 'line', value: '4 of 4' },
              { label: 'people', value: '8' },
            ],
          },
        ],
      },
    },
    {
      id: 'by-generation',
      label: 'By generation?',
      title: 'All the children before any grandchild?',
      tone: 'pink',
      body: [
        'Tempting: list the family generation by generation: King, Andy, Bob, Cara, then Matt, Alex, Asha, Gwen.',
        'But the crown passes **down** Andy’s family first. If Andy is gone, his son [[green|Matt]] is next, before his uncle Bob.',
      ],
      note: 'An oldest child’s family always outranks a younger sibling.',
      scene: {
        kind: 'cards',
        headline: 'Who comes right after Andy?',
        cards: [
          {
            title: 'By generation',
            lines: ['King, Andy, Bob, Cara…', 'then Matt, Alex…', 'Bob before Matt: wrong'],
            value: 'Bob',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Families first',
            lines: ['King, Andy, then', 'Andy’s kids Matt, Alex', 'only then Bob'],
            value: 'Matt',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
        footer: 'The second order is a preorder walk of the tree.',
      },
    },
    {
      id: 'preorder',
      label: 'Preorder',
      title: 'Me, then each child’s whole family',
      tone: 'orange',
      body: [
        'The rule is a **preorder** walk: write yourself, then walk your oldest child’s whole family, then the next child’s, and so on.',
        'The tags show the place each person gets in the line of succession.',
      ],
      note: 'Andy’s branch (2nd–4th) is finished before Bob (5th) even starts.',
      scene: {
        ...family,
        headline: 'Tags = place in the line of succession',
        frames: [
          {
            hint: 'King 1st; Andy’s branch 2nd–4th; Bob’s branch 5th–6th; Cara’s branch 7th–8th.',
            nodes: {
              King: 'done',
              Andy: 'done',
              Matt: 'done',
              Alex: 'done',
              Bob: 'done',
              Asha: 'done',
              Cara: 'done',
              Gwen: 'done',
            },
            tones: {
              King: 'orange',
              Andy: 'blue',
              Matt: 'blue',
              Alex: 'blue',
              Bob: 'green',
              Asha: 'green',
              Cara: 'purple',
              Gwen: 'purple',
            },
            tags: ORDER,
          },
        ],
      },
    },
    {
      id: 'stack',
      label: 'Stack walk',
      title: 'A stack keeps the eldest on top',
      tone: 'green',
      body: [
        'Use a stack. Pop the top person and write them down. Then push their children **youngest first**, so the oldest child lands on top and is popped next.',
      ],
      note: 'Dashed = waiting on the stack. Pink = already in the line. The stack’s top is its last item.',
      scene: {
        ...family,
        headline: 'Tags = place in the line of succession',
        frames: [
          {
            hint: 'Start: the stack holds only the King.',
            ...line([], ['King'], null),
            strip: { label: 'stack', items: ['King'] },
            board: [{ label: 'res', value: '(empty)' }],
          },
          {
            hint: 'Pop King, write him 1st. Push Cara, Bob, Andy: youngest first, so Andy is on top.',
            ...line([], ['Andy', 'Bob', 'Cara'], 'King'),
            strip: { label: 'stack', items: ['Cara', 'Bob', 'Andy'] },
            board: [
              { label: 'pop', value: 'King' },
              { label: 'push', value: 'Cara, Bob, Andy' },
            ],
          },
          {
            hint: 'Pop Andy, 2nd. Push Alex, then Matt: Matt goes on top, above his uncle Bob.',
            ...line(['King'], ['Bob', 'Cara', 'Matt', 'Alex'], 'Andy'),
            strip: { label: 'stack', items: ['Cara', 'Bob', 'Alex', 'Matt'] },
            board: [
              { label: 'pop', value: 'Andy' },
              { label: 'push', value: 'Alex, Matt' },
            ],
          },
          {
            hint: 'Pop Matt, 3rd. He has no kids, nothing to push.',
            ...line(['King', 'Andy'], ['Bob', 'Cara', 'Alex'], 'Matt'),
            strip: { label: 'stack', items: ['Cara', 'Bob', 'Alex'] },
            board: [
              { label: 'pop', value: 'Matt' },
              { label: 'push', value: '(none)' },
            ],
          },
          {
            hint: 'Pop Alex, 4th. No kids. Andy’s whole family is now in line.',
            ...line(['King', 'Andy', 'Matt'], ['Bob', 'Cara'], 'Alex'),
            strip: { label: 'stack', items: ['Cara', 'Bob'] },
            board: [
              { label: 'pop', value: 'Alex' },
              { label: 'push', value: '(none)' },
            ],
          },
          {
            hint: 'Pop Bob, 5th. Push his one child, Asha.',
            ...line(['King', 'Andy', 'Matt', 'Alex'], ['Cara', 'Asha'], 'Bob'),
            strip: { label: 'stack', items: ['Cara', 'Asha'] },
            board: [
              { label: 'pop', value: 'Bob' },
              { label: 'push', value: 'Asha' },
            ],
          },
          {
            hint: 'Pop Asha, 6th. No kids.',
            ...line(['King', 'Andy', 'Matt', 'Alex', 'Bob'], ['Cara'], 'Asha'),
            strip: { label: 'stack', items: ['Cara'] },
            board: [
              { label: 'pop', value: 'Asha' },
              { label: 'push', value: '(none)' },
            ],
          },
          {
            hint: 'Pop Cara, 7th. Push her child, Gwen.',
            ...line(['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha'], ['Gwen'], 'Cara'),
            strip: { label: 'stack', items: ['Gwen'] },
            board: [
              { label: 'pop', value: 'Cara' },
              { label: 'push', value: 'Gwen' },
            ],
          },
          {
            hint: 'Pop Gwen, 8th. The stack is empty: everyone is in line.',
            ...line(['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara'], [], 'Gwen'),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'pop', value: 'Gwen' },
              { label: 'res', value: '8 names', tone: 'pink' },
            ],
            say: { text: 'stack empty → the line is complete', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The line of succession',
      tone: 'pink',
      body: [
        'In order: [[orange|King]], then Andy’s family [[blue|Andy, Matt, Alex]], then Bob’s [[green|Bob, Asha]], then Cara’s [[purple|Cara, Gwen]].',
        'Each family branch sits together in one unbroken run.',
      ],
      note: 'monarchySuccessionOrder(lines) → King, Andy, Matt, Alex, Bob, Asha, Cara, Gwen.',
      scene: {
        kind: 'array',
        headline: 'res, first in line on the left',
        rows: [
          { label: 'res', values: ['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara', 'Gwen'] },
        ],
        frames: [
          {
            hint: 'Brackets mark each child’s whole family: 3 people, 2 people, 2 people.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
              { from: 6, to: 7, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'people', value: '8' },
              { label: 'first heir', value: 'Andy' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
