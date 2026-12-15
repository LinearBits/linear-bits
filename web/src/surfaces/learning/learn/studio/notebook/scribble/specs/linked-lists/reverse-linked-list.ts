import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → 5 → nil  →  5 → 4 → 3 → 2 → 1 → nil (return node 5).
 * Instrumented catalog solution, one line per loop turn (save next, flip, step):
 *   1: 1.next = nil · prev 1, curr 2
 *   2: 2.next = 1   · prev 2, curr 3
 *   3: 3.next = 2   · prev 3, curr 4
 *   4: 4.next = 3   · prev 4, curr 5
 *   5: 5.next = 4   · prev 5, curr nil → loop ends, return prev = 5
 *
 * Drawn as a row of notes with two "nil" ends: L (where prev starts) and R
 * (where the old tail points). Every arrow is hidden and drawn per frame, so a
 * flipped arrow can replace the old one.
 */

const row: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'L', x: 0, y: 45 },
    { id: '1', x: 16, y: 45 },
    { id: '2', x: 32, y: 45 },
    { id: '3', x: 48, y: 45 },
    { id: '4', x: 64, y: 45 },
    { id: '5', x: 80, y: 45 },
    { id: 'R', x: 96, y: 45 },
  ],
  edges: [],
};

/** Every arrow is hidden until a frame draws it, so a scene declares exactly the arrows its frames use. */
function drawn(scene: GraphScene): GraphScene {
  const keys = new Set<string>();
  const edges: GraphScene['edges'] = [];
  for (const frame of scene.frames) {
    for (const mark of frame.edges ?? []) {
      const key = `${mark.from}>${mark.to}`;
      if (keys.has(key)) continue;
      keys.add(key);
      edges.push({ from: mark.from, to: mark.to, hidden: true, directed: true });
    }
  }
  return { ...scene, edges };
}

type Edges = NonNullable<GraphFrame['edges']>;
type Edge = Edges[number];

const nils = { L: 'nil', R: 'nil' };
const ahead = (from: string, to: string): Edge => ({ from, to, tone: 'ink' });
const flipped = (from: string, to: string): Edge => ({ from, to, tone: 'green' });
const fresh = (from: string, to: string): Edge => ({ from, to, tone: 'pink' });
const broken = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

const forward: Edges = [
  ahead('1', '2'),
  ahead('2', '3'),
  ahead('3', '4'),
  ahead('4', '5'),
  ahead('5', 'R'),
];
const backward: Edges = [
  flipped('1', 'L'),
  flipped('2', '1'),
  flipped('3', '2'),
  flipped('4', '3'),
  flipped('5', '4'),
];

const spec: ScribbleSpec = {
  itemId: 'reverse-linked-list',
  title: 'How Reverse Linked List works',
  kicker: 'Five clue notes, each pointing onward, and one pencil that turns them all around',
  steps: [
    {
      id: 'story',
      label: 'The clue notes',
      title: 'Turn the treasure hunt around',
      tone: 'teal',
      body: [
        'Five clue notes lie in a row. Each note says only one thing: **where the next note is**. Note 1 points to 2, 2 points to 3… and note 5 says “the end”.',
        'Your job: rewrite the notes so the hunt runs [[teal|backwards]] — start at 5, end at 1 — and hand back the new first note.',
      ],
      note: 'A chain of notes where each one knows only the next is called a **linked list**. The “the end” mark is called **nil**.',
      scene: {
        kind: 'story',
        headline: 'Each note knows only the next one',
        props: [
          { icon: 'scroll', label: 'Note 1', sub: 'start here', tone: 'teal', badge: '1' },
          { icon: 'scroll', label: 'Notes 2–4', sub: 'each → the next', tone: 'blue' },
          { icon: 'scroll', label: 'Note 5', sub: 'says “the end”', tone: 'purple', badge: '5' },
          { icon: 'flag', label: 'New start', sub: 'note 5', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 1, to: 2, tone: 'faint' },
          { from: 2, to: 3, label: 'flip it all', tone: 'pink', dashed: true },
        ],
        footer: '1 → 2 → 3 → 4 → 5 must become 5 → 4 → 3 → 2 → 1.',
      },
    },
    {
      id: 'two-ways',
      label: 'Copy or flip?',
      title: 'Write new notes, or fix the old ones?',
      tone: 'blue',
      body: [
        'One idea: walk the notes and write a **fresh** set in reverse. That works, but it needs a second pile of five new notes.',
        'Better: keep the same five notes and just [[green|rewrite each arrow]] to point at the note before it. No new notes at all.',
      ],
      note: 'Fixing the notes where they lie is called working **in place**.',
      scene: {
        kind: 'cards',
        headline: 'Same answer, very different piles',
        cards: [
          {
            title: 'New notes',
            lines: ['read 1, 2, 3, 4, 5', 'write 5, 4, 3, 2, 1 fresh', 'a second pile of notes'],
            value: '5 new',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Flip arrows',
            lines: ['keep the same 5 notes', 'each arrow → the one before', 'one walk, one pencil'],
            value: '0 new',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'The trap',
      title: 'Flip too early and the hunt is lost',
      tone: 'red',
      body: [
        'Suppose we rewrite note 1 first: “point at nil”. Its old arrow to note 2 is rubbed out.',
        'Now **nothing** we hold says where note 2 is. Notes 2–5 are [[red|lost]], and the flip is stuck after one note.',
      ],
      note: 'Each note is the only thing that knows where the next one is. Rub that out and the rest of the chain is gone.',
      scene: drawn({
        ...row,
        headline: 'Rewrite note 1 before reading it',
        frames: [
          {
            hint: 'Start: curr on note 1. Only 1’s arrow knows where note 2 is.',
            labels: nils,
            nodes: { '1': 'current' },
            tags: { '1': 'curr' },
            edges: forward,
          },
          {
            hint: '1 now points at nil. Its arrow to 2 is gone, and nobody else knows where 2 is.',
            labels: nils,
            nodes: { '1': 'current', '2': 'dim', '3': 'dim', '4': 'dim', '5': 'dim', R: 'dim' },
            edges: [
              fresh('1', 'L'),
              broken('1', '2'),
              ahead('2', '3'),
              ahead('3', '4'),
              ahead('4', '5'),
              ahead('5', 'R'),
            ],
            say: { text: 'where was note 2?', tone: 'red' },
          },
        ],
      }),
    },
    {
      id: 'idea',
      label: 'Three fingers',
      title: 'Read first, then flip, then step',
      tone: 'orange',
      body: [
        'Keep three fingers on the notes: [[purple|prev]] (the part already flipped), [[orange|curr]] (the note we fix now) and [[blue|next]] (a bookmark for the rest).',
        'Each turn: **save** next, **flip** curr to point at prev, then **step** both fingers one note to the right.',
      ],
      note: 'prev starts on nil: the old first note becomes the new last note, so it must point at nil.',
      scene: drawn({
        ...row,
        headline: 'One turn, in three moves',
        frames: [
          {
            hint: 'Start: prev on nil, curr on note 1.',
            labels: nils,
            nodes: { '1': 'current' },
            tags: { L: 'prev', '1': 'curr' },
            edges: forward,
            board: [
              { label: 'prev', value: 'nil', tone: 'purple' },
              { label: 'curr', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Save: next = 2. Now we can safely rub out 1’s arrow.',
            labels: nils,
            nodes: { '1': 'current', '2': 'frontier' },
            tags: { L: 'prev', '1': 'curr', '2': 'next' },
            edges: [{ from: '1', to: '2', tone: 'blue' }, ...forward.slice(1)],
            board: [
              { label: 'prev', value: 'nil', tone: 'purple' },
              { label: 'curr', value: '1', tone: 'orange' },
              { label: 'next', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Flip: 1 now points at prev (nil). The bookmark still finds note 2.',
            labels: nils,
            nodes: { '1': 'current', '2': 'frontier' },
            tags: { L: 'prev', '1': 'curr', '2': 'next' },
            edges: [fresh('1', 'L'), broken('1', '2'), ...forward.slice(1)],
            board: [
              { label: 'prev', value: 'nil', tone: 'purple' },
              { label: 'curr', value: '1', tone: 'orange' },
              { label: 'next', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Step: prev = 1, curr = 2. Note 1 is done.',
            labels: nils,
            nodes: { '1': 'done', '2': 'current' },
            tags: { '1': 'prev', '2': 'curr' },
            edges: [flipped('1', 'L'), ...forward.slice(1)],
            board: [
              { label: 'prev', value: '1', tone: 'purple' },
              { label: 'curr', value: '2', tone: 'orange' },
            ],
          },
        ],
      }),
    },
    {
      id: 'walk',
      label: 'Flip them all',
      title: 'Five turns, five flipped arrows',
      tone: 'green',
      body: [
        'Now the same three moves, once per note. Green arrows are already flipped; the [[pink|pink]] one was flipped this turn and the [[red|crossed]] one is the arrow it replaced.',
      ],
      note: 'The loop stops when curr walks off the end onto nil. Then prev sits on the old last note.',
      scene: drawn({
        ...row,
        headline: 'Save next, flip curr, step',
        frames: [
          {
            hint: 'Start: prev = nil, curr = 1. Every arrow still points right.',
            labels: nils,
            nodes: { '1': 'current' },
            tags: { L: 'prev', '1': 'curr' },
            edges: forward,
            board: [
              { label: 'prev', value: 'nil', tone: 'purple' },
              { label: 'curr', value: '1', tone: 'orange' },
              { label: 'flipped', value: '0 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'Turn 1: save next = 2, point 1 at nil, step → prev 1, curr 2.',
            labels: nils,
            nodes: { '1': 'done', '2': 'current' },
            tags: { '1': 'prev', '2': 'curr' },
            edges: [fresh('1', 'L'), broken('1', '2'), ...forward.slice(1)],
            board: [
              { label: 'prev', value: '1', tone: 'purple' },
              { label: 'curr', value: '2', tone: 'orange' },
              { label: 'flipped', value: '1 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'Turn 2: save next = 3, point 2 at 1, step → prev 2, curr 3.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', '3': 'current' },
            tags: { '2': 'prev', '3': 'curr' },
            edges: [backward[0]!, fresh('2', '1'), broken('2', '3'), ...forward.slice(2)],
            board: [
              { label: 'prev', value: '2', tone: 'purple' },
              { label: 'curr', value: '3', tone: 'orange' },
              { label: 'flipped', value: '2 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'Turn 3: save next = 4, point 3 at 2, step → prev 3, curr 4.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'current' },
            tags: { '3': 'prev', '4': 'curr' },
            edges: [
              ...backward.slice(0, 2),
              fresh('3', '2'),
              broken('3', '4'),
              ...forward.slice(3),
            ],
            board: [
              { label: 'prev', value: '3', tone: 'purple' },
              { label: 'curr', value: '4', tone: 'orange' },
              { label: 'flipped', value: '3 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'Turn 4: save next = 5, point 4 at 3, step → prev 4, curr 5.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'current' },
            tags: { '4': 'prev', '5': 'curr' },
            edges: [...backward.slice(0, 3), fresh('4', '3'), broken('4', '5'), ahead('5', 'R')],
            board: [
              { label: 'prev', value: '4', tone: 'purple' },
              { label: 'curr', value: '5', tone: 'orange' },
              { label: 'flipped', value: '4 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'Turn 5: save next = nil, point 5 at 4, step → prev 5, curr nil. Loop ends.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tags: { '5': 'prev', R: 'curr' },
            edges: [...backward.slice(0, 4), fresh('5', '4'), broken('5', 'R')],
            board: [
              { label: 'prev', value: '5', tone: 'purple' },
              { label: 'curr', value: 'nil', tone: 'orange' },
              { label: 'flipped', value: '5 of 5', tone: 'green' },
            ],
            say: { text: 'curr fell off the end → stop', tone: 'orange' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'prev is the new first note',
      tone: 'pink',
      body: [
        'When the loop stops, [[purple|prev]] is on note 5 — the old last note. Follow the arrows from there: 5, 4, 3, 2, 1, then nil.',
        'So the function returns note 5 as the new head. Same five notes, every arrow turned around.',
      ],
      note: 'An empty list never enters the loop, so prev is still nil — exactly the right answer.',
      scene: drawn({
        ...row,
        headline: 'Read the hunt from the new start',
        frames: [
          {
            hint: 'From 5: 5 → 4 → 3 → 2 → 1 → nil.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'current', R: 'dim' },
            tags: { '5': 'head' },
            edges: backward,
            board: [
              { label: 'return', value: 'prev = 5', tone: 'pink' },
              { label: 'list', value: '5 4 3 2 1', tone: 'green' },
            ],
            say: { text: 'no new notes — just five rewritten arrows', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'prev, curr and next are the three fingers. The four lines inside the loop are save, flip, step, step.',
      ],
      note: 'Each note is visited once and only three fingers are kept, however long the list is.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc reverseList(head *ListNode) *ListNode {\n\tvar prev *ListNode\n\tcurr := head\n\tfor curr != nil {\n\t\tnext := curr.Next\n\t\tcurr.Next = prev\n\t\tprev = curr\n\t\tcurr = next\n\t}\n\treturn prev\n}\n',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'each note knows only the next one',
            tone: 'teal',
            role: 'setup',
            why: 'Rubbing out an arrow loses the notes after it, which is why we save next before flipping.',
          },
          {
            match: 'var prev *ListNode',
            note: 'prev starts on nil',
            tone: 'purple',
            role: 'setup',
            why: 'Note 1 becomes the last note, so its flipped arrow must point at nil.',
          },
          {
            match: 'curr := head',
            note: 'curr starts on note 1',
            tone: 'orange',
            role: 'setup',
            why: 'We fix the notes front to back, one per turn.',
          },
          {
            match: 'for curr != nil {',
            note: 'until curr falls off the end',
            tone: 'orange',
            role: 'loop',
            why: 'Five notes, five turns, five flipped arrows.',
          },
          {
            match: 'next := curr.Next',
            note: 'save the bookmark first',
            tone: 'blue',
            role: 'setup',
            why: "Once curr's arrow flips, this bookmark is the only way to reach notes 2–5.",
          },
          {
            match: 'curr.Next = prev',
            note: 'flip: point back at prev',
            tone: 'pink',
            role: 'move',
            why: 'Same five notes, just rewritten: no second pile needed.',
          },
          {
            match: 'prev = curr',
            note: 'step prev …',
            tone: 'purple',
            role: 'move',
            why: 'curr is now the front of the flipped part.',
          },
          {
            match: 'curr = next',
            note: '… and curr, one note right',
            tone: 'orange',
            role: 'move',
            why: 'Uses the bookmark to reach the next note to fix.',
          },
          {
            match: 'return prev',
            note: 'the old last note is the new head',
            tone: 'green',
            role: 'result',
            why: 'curr fell off the end, so prev is on note 5: 5, 4, 3, 2, 1, nil.',
          },
        ],
        cost: {
          time: 'one flip per note → O(n)',
          space: 'three fingers, no new notes → O(1)',
        },
      },
    },
  ],
};

export default spec;
