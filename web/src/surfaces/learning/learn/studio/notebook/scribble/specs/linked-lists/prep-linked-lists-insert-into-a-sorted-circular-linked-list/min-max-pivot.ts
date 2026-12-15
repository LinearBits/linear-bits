import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Main example (the reference one): circle 3 → 4 → 1 → (back to 3), head = 3,
 * insertVal = 2 → 3 → 4 → 1 → 2 → (3).
 * Instrumented min/max-pivot solution:
 *   lap: min = max = 3 · at 4 → max = 4 · at 1 → min = 1 · back at head → stop
 *   2 ≤ 1? no · 2 ≥ 4? no → interior: start at min 1; next 3 < 2? no → stop
 *   insert between 1 and 3 → 3 4 1 2
 * Seam case: same circle, insertVal = 5: same lap (min 1, max 4); 5 ≥ 4 → extreme;
 *   max.next is 1 (not 4) → no slide; insert between 4 and 1 → 3 4 5 1
 * Repeated maximum (why the code's slide loop exists): circle 3 → 4 → 4 → 1, insertVal = 5:
 *   lap keeps the FIRST 4 as max (strict >); 5 ≥ 4 → extreme; max.next is 4 → slide to
 *   the second 4; its next is 1 → stop; insert between second 4 and 1 → 3 4 4 5 1
 * All equal (note only): 3 3 3, insertVal = 0: min = max = head, no slide → 3 0 3 3.
 */

const ring: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'h3', x: 50, y: 8 },
    { id: 'n4', x: 82, y: 50 },
    { id: 'n1', x: 50, y: 92 },
    { id: 'new', x: 18, y: 50 },
  ],
  edges: [
    { from: 'h3', to: 'n4' },
    { from: 'n4', to: 'n1' },
    { from: 'n1', to: 'h3', hidden: true },
    { from: 'n1', to: 'new', hidden: true },
    { from: 'new', to: 'h3', hidden: true },
  ],
};

const seamRing: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'h3', x: 50, y: 8 },
    { id: 'n4', x: 82, y: 50 },
    { id: 'new', x: 50, y: 92 },
    { id: 'n1', x: 18, y: 50 },
  ],
  edges: [
    { from: 'h3', to: 'n4' },
    { from: 'n1', to: 'h3' },
    { from: 'n4', to: 'n1', hidden: true },
    { from: 'n4', to: 'new', hidden: true },
    { from: 'new', to: 'n1', hidden: true },
  ],
};

const dupRing: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'h3', x: 50, y: 8 },
    { id: 'n4', x: 90, y: 37 },
    { id: 'm4', x: 75, y: 84 },
    { id: 'new', x: 25, y: 84 },
    { id: 'n1', x: 10, y: 37 },
  ],
  edges: [
    { from: 'h3', to: 'n4' },
    { from: 'n4', to: 'm4' },
    { from: 'n1', to: 'h3' },
    { from: 'm4', to: 'n1', hidden: true },
    { from: 'm4', to: 'new', hidden: true },
    { from: 'new', to: 'n1', hidden: true },
  ],
};

/** Keep the always-drawn links, and only the hidden ones this scene's frames draw. */
function fit(scene: GraphScene): GraphScene {
  const drawn = new Set(
    scene.frames.flatMap((f) => (f.edges ?? []).map((e) => `${e.from}>${e.to}`)),
  );
  return {
    ...scene,
    edges: scene.edges.filter((e) => !e.hidden || drawn.has(`${e.from}>${e.to}`)),
  };
}

type Edge = NonNullable<GraphFrame['edges']>[number];
const plain = (from: string, to: string): Edge => ({ from, to, tone: 'faint' });
const look = (from: string, to: string): Edge => ({ from, to, tone: 'purple' });
const seamEdge = (from: string, to: string): Edge => ({ from, to, tone: 'red' });
const cut = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });
const hook = (from: string, to: string): Edge => ({ from, to, tone: 'green' });

const MAIN = { h3: '3', n4: '4', n1: '1', new: '2' };
const SEAM = { h3: '3', n4: '4', n1: '1', new: '5' };
const DUP = { h3: '3', n4: '4', m4: '4', n1: '1', new: '5' };

const mins = (min: string, max: string) => [
  { label: 'min', value: min, tone: 'blue' as const },
  { label: 'max', value: max, tone: 'red' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
  solution: {
    approachId: 'min-max-pivot',
    label: 'Min/max pivot insertion',
    file: 'variants/min-max-pivot.go',
  },
  title: 'Seat a card from the min and max',
  kicker: 'Find the smallest and biggest cards first, then the new card’s seat is easy',
  steps: [
    {
      id: 'story',
      label: 'The round table',
      title: 'Seat the new card in order',
      tone: 'teal',
      body: [
        'Number cards sit around a round table, in order going clockwise — like a clock face, the numbers climb and then jump from the [[red|biggest back to the smallest]].',
        'You are shown one seat, the 3, and the cards read 3, 4, 1 from there. Seat a new card [[green|2]] so the circle stays in order.',
      ],
      note: 'The seat you are shown need not be the smallest card. And if the table is empty, the new card sits alone, pointing at itself.',
      scene: {
        kind: 'story',
        headline: 'Where does the 2 sit?',
        props: [
          { icon: 'plates', label: 'Round table', sub: '3 → 4 → 1 → 3', tone: 'teal', badge: '3' },
          { icon: 'ticket', label: 'New card', sub: 'the number 2', tone: 'green' },
          { icon: 'clock', label: 'Still in order', sub: 'going clockwise', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'seat it', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: find the smallest and biggest cards first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check every gap, or find the ends?',
      tone: 'pink',
      body: [
        'The main way walks two fingers round the table once and stops at the first spot that fits: a normal gap, the seam, or a full lap.',
        'This way first walks one lap just to find the [[blue|smallest]] and the [[red|biggest]] card. Then the seat is easy to choose: a new smallest or biggest goes [[red|after the biggest]]; anything else is found by walking up [[blue|from the smallest]].',
      ],
      note: 'Fewer cases to think about, but it can walk round the table twice.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the seat',
        cards: [
          {
            title: 'Three cases',
            lines: ['two fingers walk round', 'gap, seam or full lap', 'the main way'],
            value: 'one lap',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Min/max pivot',
            lines: [
              'one lap: find min and max',
              'extreme → after the max',
              'else walk on from min',
            ],
            value: 'up to 2 laps',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Both are O(n) time and O(1) extra room.',
      },
    },
    {
      id: 'idea',
      label: 'The two ends',
      title: 'The seam sits between max and min',
      tone: 'orange',
      body: [
        'A sorted circle climbs from its [[blue|smallest]] card up to its [[red|biggest]], then jumps back down. That jump, max → min, is the **seam**.',
        'A card smaller than everyone or bigger than everyone belongs right at the seam. Any other card fits somewhere on the climb, after the smallest.',
      ],
      note: 'Here min = 1 and max = 4. The 2 is in between, so it goes on the climb.',
      scene: fit({
        ...ring,
        headline: 'Red = max and the seam, blue = min',
        frames: [
          {
            hint: 'Max is 4, min is 1, and the seam is the link 4 → 1.',
            labels: MAIN,
            nodes: { new: 'dim' },
            tones: { n4: 'red', n1: 'blue' },
            tags: { n4: 'max', n1: 'min' },
            edges: [plain('h3', 'n4'), seamEdge('n4', 'n1'), plain('n1', 'h3')],
            board: [
              { label: '≤ min, ≥ max', value: 'after the last max', tone: 'red' },
              { label: 'in between', value: 'walk on from min', tone: 'blue' },
            ],
          },
        ],
      }),
    },
    {
      id: 'lap',
      label: 'Find min and max',
      title: 'One lap to find the ends',
      tone: 'blue',
      body: [
        'min and max both start on the head. Then [[orange|current]] walks once round the table: a smaller card becomes min, a bigger card becomes max.',
        'The lap ends when current is back on the head.',
      ],
      note: '“Bigger” means strictly bigger, so with two equal biggest cards, max stays on the first one.',
      scene: fit({
        ...ring,
        headline: 'Blue = min, red = max, ring = current',
        frames: [
          {
            hint: 'Start: min and max both on the head, 3 (purple = both). The lap starts at the next card.',
            labels: MAIN,
            nodes: { n4: 'current', new: 'dim' },
            tones: { h3: 'purple', n4: 'orange' },
            tags: { h3: 'both', n4: 'cur' },
            edges: [plain('h3', 'n4'), plain('n4', 'n1'), plain('n1', 'h3')],
            board: mins('3', '3'),
          },
          {
            hint: 'Card 4: smaller than min 3? No. Bigger than max 3? Yes → max = 4.',
            labels: MAIN,
            nodes: { n4: 'current', new: 'dim' },
            tones: { h3: 'blue', n4: 'red' },
            tags: { h3: 'min', n4: 'max' },
            edges: [look('h3', 'n4'), plain('n4', 'n1'), plain('n1', 'h3')],
            board: mins('3', '4'),
          },
          {
            hint: 'Card 1: smaller than min 3? Yes → min = 1. Bigger than max 4? No.',
            labels: MAIN,
            nodes: { n1: 'current', new: 'dim' },
            tones: { n1: 'blue', n4: 'red' },
            tags: { n1: 'min', n4: 'max' },
            edges: [plain('h3', 'n4'), look('n4', 'n1'), plain('n1', 'h3')],
            board: mins('1', '4'),
          },
          {
            hint: 'Next is the head again: the lap is done. The seam runs max → min: 4 → 1.',
            labels: MAIN,
            nodes: { h3: 'current', new: 'dim' },
            tones: { n1: 'blue', n4: 'red', h3: 'orange' },
            tags: { n1: 'min', n4: 'max', h3: 'cur' },
            edges: [plain('h3', 'n4'), seamEdge('n4', 'n1'), look('n1', 'h3')],
            board: mins('1', '4'),
            say: { text: 'current == head → stop the lap', tone: 'purple' },
          },
        ],
      }),
    },
    {
      id: 'seat-2',
      label: 'Seat the 2',
      title: 'In between: walk up from the min',
      tone: 'green',
      body: [
        'Is 2 a new smallest (2 ≤ 1) or a new biggest (2 ≥ 4)? Neither — so it fits on the climb.',
        'Start at the [[blue|min]] and step on while the next card is still smaller than 2. Stop at the first next card that is **not** smaller, and seat the 2 just before it.',
      ],
      scene: fit({
        ...ring,
        headline: 'Seating the 2',
        frames: [
          {
            hint: 'Is 2 ≤ min 1? No. Is 2 ≥ max 4? No. So the 2 belongs on the climb.',
            labels: MAIN,
            tones: { n1: 'blue', n4: 'red', new: 'green' },
            tags: { n1: 'min', n4: 'max', new: 'new' },
            edges: [plain('h3', 'n4'), seamEdge('n4', 'n1'), plain('n1', 'h3')],
            board: [{ label: 'extreme?', value: '2 ≤ 1 or 2 ≥ 4: no', tone: 'purple' }],
          },
          {
            hint: 'current starts on min, the 1. Its next is 3: is 3 < 2? No → stop right here.',
            labels: MAIN,
            nodes: { n1: 'current' },
            tones: { n1: 'orange', new: 'green' },
            tags: { n1: 'cur', new: 'new' },
            edges: [plain('h3', 'n4'), plain('n4', 'n1'), look('n1', 'h3')],
            board: [{ label: 'next < 2?', value: '3 < 2: no → stop', tone: 'orange' }],
          },
          {
            hint: 'Hook it in: the 2’s next is the 3, and 1’s next becomes the 2.',
            labels: MAIN,
            nodes: { new: 'current' },
            tones: { new: 'green' },
            edges: [
              plain('h3', 'n4'),
              plain('n4', 'n1'),
              cut('n1', 'h3'),
              hook('n1', 'new'),
              hook('new', 'h3'),
            ],
            board: [{ label: 'circle', value: '3 4 1 2', tone: 'green' }],
            say: { text: 'node.Next = current.Next, current.Next = node', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'seat-5',
      label: 'A new biggest',
      title: 'Seat a 5: right after the max',
      tone: 'red',
      body: [
        'Now seat a [[green|5]] in the same circle 3 → 4 → 1. The lap finds the same min 1 and max 4.',
        '5 ≥ 4, so it is a new biggest: it goes at the [[red|seam]], right after the max and before the min.',
      ],
      note: 'A 0 would take the same branch (0 ≤ 1) and land in the same spot: 3 4 0 1.',
      scene: fit({
        ...seamRing,
        headline: 'Seating a 5',
        frames: [
          {
            hint: 'min 1, max 4. Is 5 ≥ max 4? Yes → it goes at the seam, after the max.',
            labels: SEAM,
            tones: { n1: 'blue', n4: 'red', new: 'green' },
            tags: { n1: 'min', n4: 'max', new: 'new' },
            edges: [seamEdge('n4', 'n1')],
            board: [{ label: 'extreme?', value: '5 ≥ 4: yes', tone: 'red' }],
          },
          {
            hint: 'Is max’s next a 4 too? No, it is the 1 — so this 4 is the last biggest.',
            labels: SEAM,
            nodes: { n4: 'current' },
            tones: { n1: 'blue', n4: 'red', new: 'green' },
            tags: { n1: 'min', n4: 'max', new: 'new' },
            edges: [look('n4', 'n1')],
            board: [{ label: 'max.next', value: '1, not 4 → stay', tone: 'red' }],
          },
          {
            hint: 'Hook it in between 4 and 1. Reading from the head: 3, 4, 5, 1.',
            labels: SEAM,
            nodes: { new: 'current' },
            tones: { new: 'green' },
            edges: [cut('n4', 'n1'), hook('n4', 'new'), hook('new', 'n1')],
            board: [{ label: 'circle', value: '3 4 5 1', tone: 'green' }],
          },
        ],
      }),
    },
    {
      id: 'two-maxes',
      label: 'Two biggest cards',
      title: 'Two 4s: slide to the last one',
      tone: 'purple',
      body: [
        'Why does the code slide max along? Try the circle 3 → 4 → 4 → 1 and seat a 5. The lap keeps max on the [[red|first]] 4, because the second 4 is not bigger.',
        'Seating the 5 after the first 4 would give 3, 4, 5, 4, 1 — out of order. So max slides on while its next card is also a 4.',
      ],
      note: 'All cards equal, like 3 3 3? Then min = max, the slide is skipped (it would circle forever), and a 0 lands after the head: 3 0 3 3.',
      scene: fit({
        ...dupRing,
        headline: 'Seating a 5 among 3, 4, 4, 1',
        frames: [
          {
            hint: 'The lap found min 1 and max = the first 4. 5 ≥ 4, so it goes after the max.',
            labels: DUP,
            tones: { n1: 'blue', n4: 'red', new: 'green' },
            tags: { n1: 'min', n4: 'max', new: 'new' },
            edges: [plain('h3', 'n4'), plain('n4', 'm4'), plain('m4', 'n1'), plain('n1', 'h3')],
            board: [{ label: 'max', value: 'the first 4', tone: 'red' }],
          },
          {
            hint: 'max’s next is a 4 too → slide max on. (After the first 4: 3 4 5 4 1 ✗)',
            labels: DUP,
            nodes: { m4: 'current' },
            tones: { n1: 'blue', m4: 'red', new: 'green' },
            tags: { n1: 'min', m4: 'max', new: 'new' },
            edges: [plain('h3', 'n4'), look('n4', 'm4'), plain('m4', 'n1'), plain('n1', 'h3')],
            board: [{ label: 'max.next', value: '4 → slide on', tone: 'red' }],
          },
          {
            hint: 'Now max’s next is the 1, not a 4: stop. Hook the 5 in between them.',
            labels: DUP,
            nodes: { new: 'current' },
            tones: { new: 'green' },
            edges: [
              plain('h3', 'n4'),
              plain('n4', 'm4'),
              cut('m4', 'n1'),
              hook('m4', 'new'),
              hook('new', 'n1'),
              plain('n1', 'h3'),
            ],
            board: [{ label: 'circle', value: '3 4 4 5 1', tone: 'green' }],
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'For our table the 2 sits between 1 and 3. Reading clockwise from the head: [[pink|3, 4, 1, 2]] — and then back to 3.',
        'The function hands back the head we were given, the 3.',
      ],
      note: 'Answer: 3 → 4 → 1 → 2 → (3). The order still climbs, with one seam: 4 → 1.',
      scene: fit({
        ...ring,
        headline: 'The circle after seating the 2',
        frames: [
          {
            hint: 'Every step climbs except the seam 4 → 1. The 2 sits between 1 and 3.',
            labels: MAIN,
            nodes: { h3: 'done', new: 'done' },
            tones: { new: 'green' },
            tags: { h3: 'head' },
            edges: [seamEdge('n4', 'n1'), hook('n1', 'new'), hook('new', 'h3')],
            board: [{ label: 'circle', value: '3 4 1 2', tone: 'pink' }],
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
        'The first loop is the lap that finds min and max. Then one if picks the branch: a new smallest or biggest goes after the (last) max; anything else walks up from min.',
      ],
      note: 'At most one lap, plus at most one more walk round.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal  int\n\tNext *Node\n}\n\nfunc insert(head *Node, insertVal int) *Node {\n\tnode := &Node{Val: insertVal}\n\tif head == nil {\n\t\tnode.Next = node\n\t\treturn node\n\t}\n\tminimum, maximum := head, head\n\tfor current := head.Next; current != head; current = current.Next {\n\t\tif current.Val < minimum.Val {\n\t\t\tminimum = current\n\t\t}\n\t\tif current.Val > maximum.Val {\n\t\t\tmaximum = current\n\t\t}\n\t}\n\tif insertVal <= minimum.Val || insertVal >= maximum.Val {\n\t\t// The wrap edge leaves the LAST node of a repeated maximum.\n\t\tfor maximum.Val != minimum.Val && maximum.Next.Val == maximum.Val {\n\t\t\tmaximum = maximum.Next\n\t\t}\n\t\tnode.Next = maximum.Next\n\t\tmaximum.Next = node\n\t\treturn head\n\t}\n\tcurrent := minimum\n\tfor current.Next != minimum && current.Next.Val < insertVal {\n\t\tcurrent = current.Next\n\t}\n\tnode.Next = current.Next\n\tcurrent.Next = node\n\treturn head\n}',
        notes: [
          {
            match: 'node := &Node{Val: insertVal}',
            note: 'the new card',
            tone: 'green',
            role: 'setup',
            why: 'Made first, because every path below needs to seat it.',
          },
          {
            match: 'if head == nil',
            note: 'no cards on the table?',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty table has no seat to find.',
          },
          {
            match: 'node.Next = node',
            note: 'empty table: it points at itself',
            tone: 'yellow',
            role: 'move',
            why: 'A one-card circle: the card points back to itself.',
          },
          {
            match: 'return node',
            note: 'the new card is the circle',
            tone: 'yellow',
            role: 'result',
            why: 'With no head to keep, the lone card is the new head; the example table has 3 cards, so this is skipped.',
          },
          {
            match: 'minimum, maximum := head, head',
            note: 'min and max start on the head',
            tone: 'purple',
            role: 'setup',
            why: 'Both start on card 3; the lap will find the true smallest and biggest.',
          },
          {
            match: 'for current := head.Next;',
            note: 'one lap round the table',
            tone: 'orange',
            role: 'loop',
            why: 'One lap, stopping back at the head: 4, then 1.',
          },
          {
            match: 'if current.Val < minimum.Val',
            note: 'a smaller card: new min',
            tone: 'blue',
            role: 'compare',
            why: '1 is smaller than 3, so 1 becomes the min.',
          },
          {
            match: 'minimum = current',
            note: 'move min here',
            tone: 'blue',
            role: 'update',
            why: 'The min is where the circle wraps from big back to small.',
          },
          {
            match: 'if current.Val > maximum.Val',
            note: 'strictly bigger: max stays on the first',
            tone: 'red',
            role: 'compare',
            why: 'Strict >: with two 4s the max stays on the first, which the slide below fixes.',
          },
          {
            match: 'maximum = current',
            note: 'move max here',
            tone: 'red',
            role: 'update',
            why: '4 is bigger than 3, so max moves to 4.',
          },
          {
            match: 'if insertVal <= minimum.Val ||',
            note: 'a new smallest or a new biggest?',
            tone: 'red',
            role: 'branch',
            why: 'A new smallest or biggest card goes at the seam, between max and min: 5 ≥ 4.',
          },
          {
            match: 'for maximum.Val != minimum.Val',
            note: 'slide to the last of the equal maxes',
            tone: 'red',
            role: 'loop',
            why: 'With 3 4 4 1 the max is the first 4; the seam is after the last one.',
          },
          {
            match: 'maximum = maximum.Next',
            note: 'step to the next equal max',
            tone: 'red',
            role: 'move',
            why: 'Keeps sliding along the 4s.',
          },
          {
            match: 'node.Next = maximum.Next',
            note: 'the new card points at the min',
            tone: 'green',
            role: 'move',
            why: 'Done before the max’s arrow changes, or the rest of the circle would be lost.',
          },
          {
            match: 'maximum.Next = node',
            note: 'seat it after the max, at the seam',
            tone: 'green',
            role: 'move',
            why: 'The max now points at the new card: 3 4 5 1.',
          },
          {
            match: 'return head',
            note: 'seated at the seam: same head',
            tone: 'green',
            role: 'result',
            why: 'The seam case is done, so the in-between walk is skipped; for 5 the circle is 3 4 5 1, still from head 3.',
          },
          {
            match: 'current := minimum',
            note: 'in between: start at the min',
            tone: 'blue',
            role: 'setup',
            why: 'Between min and max, the cards rise from the min, so start there.',
          },
          {
            match: 'for current.Next != minimum',
            note: 'step on while the next is smaller',
            tone: 'orange',
            role: 'loop',
            why: '1’s next is 3, not smaller than 2, so stop at 1.',
          },
          {
            match: 'current = current.Next',
            note: 'one card on',
            tone: 'orange',
            role: 'move',
            why: 'Moves along the rising run.',
          },
          {
            match: 'node.Next = current.Next',
            note: 'the new card points at 3',
            tone: 'green',
            role: 'move',
            why: 'Set first, so the arrow from 1 can change safely.',
          },
          {
            match: 'current.Next = node',
            note: 'seat it after current',
            tone: 'green',
            role: 'move',
            why: '1 now points at 2: 3 4 1 2.',
          },
          {
            match: 'return head',
            note: 'seated in between: same head',
            tone: 'green',
            role: 'result',
            why: 'Inserting never moves the head: 3 → 4 → 1 → 2, back to 3.',
          },
        ],
        cost: {
          time: 'a lap for min/max, then one more walk at most → O(n)',
          space: 'one new node and a few pointers → O(1)',
        },
      },
    },
  ],
};

export default spec;
