import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Main example (the classic one): circle 3 → 4 → 1 → (back to 3), head = 3,
 * insertVal = 2 → 3 → 4 → 1 → 2 → (3).
 * Instrumented catalog solution:
 *   prev 3 cur 4: no gap, no seam → move
 *   prev 4 cur 1: no gap; seam (4 > 1) but 2 is not ≥ 4 and not ≤ 1 → move
 *   prev 1 cur 3: 1 ≤ 2 ≤ 3 → stop; insert between 1 and 3
 * Seam case: same circle, insertVal = 5:
 *   prev 3 cur 4: move · prev 4 cur 1: seam and 5 ≥ 4 → stop; insert between 4 and 1 → 3 4 5 1
 * Full loop: circle 3 → 3 → 3, insertVal = 0:
 *   prev a cur b: move · prev b cur c: move · prev c cur a: move → prev is head again → stop;
 *   insert between a and b → 3 0 3 3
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

const flatRing: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'a', x: 20, y: 34 },
    { id: 'new', x: 50, y: 6 },
    { id: 'b', x: 80, y: 34 },
    { id: 'c', x: 50, y: 92 },
  ],
  edges: [
    { from: 'b', to: 'c' },
    { from: 'c', to: 'a' },
    { from: 'a', to: 'b', hidden: true },
    { from: 'a', to: 'new', hidden: true },
    { from: 'new', to: 'b', hidden: true },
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

/** prev (blue) and cur (orange) on the ring, the new card waiting in green. */
function pair(
  labels: Record<string, string>,
  prev: string,
  cur: string,
): Pick<GraphFrame, 'labels' | 'tones' | 'tags'> {
  return {
    labels,
    tones: { [prev]: 'blue', [cur]: 'orange', new: 'green' },
    tags: { [prev]: 'prev', [cur]: 'cur' },
  };
}

const MAIN = { h3: '3', n4: '4', n1: '1', new: '2' };
const SEAM = { h3: '3', n4: '4', n1: '1', new: '5' };
const FLAT = { a: '3', b: '3', c: '3', new: '0' };

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
  title: 'How Insert into a Sorted Circle works',
  kicker: 'A round table of number cards, and three ways to find a seat for a new one',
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
        footer: 'Hand back the seat you were shown.',
      },
    },
    {
      id: 'map',
      label: 'The circle',
      title: 'A list that bites its own tail',
      tone: 'blue',
      body: [
        'Each card is a node, and the last card’s next points back to the first: 3 → 4 → 1 → 3 → …',
        'The one place the numbers go **down** is the [[red|seam]]: 4 → 1, from the biggest to the smallest.',
      ],
      scene: fit({
        ...ring,
        headline: 'Red = the seam, biggest → smallest',
        frames: [
          {
            hint: 'Head is 3. Going round: 3 → 4 → 1, and 1 points back to 3.',
            labels: MAIN,
            nodes: { h3: 'current', new: 'dim' },
            tags: { h3: 'head' },
            edges: [seamEdge('n4', 'n1'), plain('n1', 'h3')],
          },
        ],
      }),
    },
    {
      id: 'cases',
      label: 'Three good spots',
      title: 'Three ways a spot can be right',
      tone: 'pink',
      body: [
        'Walk round with two fingers: [[blue|prev]] and [[orange|cur]], side by side. Stop at the first pair where the new card fits.',
        'It fits in a **normal gap** (prev ≤ new ≤ cur), or at the **seam** when it is a new biggest or a new smallest. If we come all the way round, every card is equal, so [[green|any spot]] works.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Stop at the first spot that fits',
        cards: [
          {
            title: 'Normal gap',
            lines: ['prev ≤ new ≤ cur', 'e.g. 1 ≤ 2 ≤ 3'],
            value: 'gap',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'At the seam',
            lines: ['prev > cur, and', 'new ≥ prev or', 'new ≤ cur'],
            value: 'seam',
            tone: 'red',
            icon: 'scale',
          },
          {
            title: 'Full lap',
            lines: ['back at the head', 'all cards equal', 'any spot is fine'],
            value: 'lap',
            tone: 'green',
            icon: 'clock',
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Seat the 2',
      title: 'Walk round until the 2 fits',
      tone: 'green',
      body: [
        'prev starts on the head, cur on the next card. Each move checks the gap between them, then both slide one seat clockwise.',
      ],
      note: 'The 2 fits between 1 and 3: 1 ≤ 2 ≤ 3.',
      scene: {
        ...ring,
        headline: 'Blue = prev, orange = cur, green = new',
        frames: [
          {
            hint: 'prev 3, cur 4: is 3 ≤ 2 ≤ 4? No. Is 3 > 4 (a seam)? No. Slide on.',
            ...pair(MAIN, 'h3', 'n4'),
            edges: [look('h3', 'n4'), plain('n1', 'h3')],
            board: [
              { label: 'gap?', value: '3 ≤ 2 ≤ 4: no', tone: 'blue' },
              { label: 'seam?', value: '3 > 4: no', tone: 'red' },
            ],
          },
          {
            hint: 'prev 4, cur 1: 4 > 1, the seam! But 2 is not ≥ 4 and not ≤ 1. Slide on.',
            ...pair(MAIN, 'n4', 'n1'),
            edges: [seamEdge('n4', 'n1'), plain('n1', 'h3')],
            board: [
              { label: 'gap?', value: '4 ≤ 2 ≤ 1: no', tone: 'blue' },
              { label: 'seam?', value: '4 > 1, fits? no', tone: 'red' },
            ],
          },
          {
            hint: 'prev 1, cur 3: is 1 ≤ 2 ≤ 3? Yes! A normal gap — stop here.',
            ...pair(MAIN, 'n1', 'h3'),
            edges: [look('n1', 'h3')],
            board: [{ label: 'gap?', value: '1 ≤ 2 ≤ 3: yes', tone: 'green' }],
          },
          {
            hint: 'Hook it in: 1’s next becomes the 2, and the 2’s next is the 3.',
            labels: MAIN,
            nodes: { new: 'current' },
            tones: { new: 'green' },
            edges: [cut('n1', 'h3'), hook('n1', 'new'), hook('new', 'h3')],
            board: [{ label: 'circle', value: '3 4 1 2', tone: 'green' }],
            say: { text: 'prev.Next = node, node.Next = cur', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'seam',
      label: 'A new biggest',
      title: 'Seat a 5: across the seam',
      tone: 'red',
      body: [
        'Now seat a [[green|5]] in the same circle 3 → 4 → 1. No normal gap fits: 5 is bigger than everyone.',
        'A new biggest (or a new smallest) belongs at the [[red|seam]], between the old biggest and the smallest.',
      ],
      note: 'A 0 would also stop at the seam (0 ≤ 1) and give 3 4 0 1.',
      scene: {
        ...seamRing,
        headline: 'Seating a 5',
        frames: [
          {
            hint: 'prev 3, cur 4: is 3 ≤ 5 ≤ 4? No. Is 3 > 4? No. Slide on.',
            ...pair(SEAM, 'h3', 'n4'),
            edges: [look('h3', 'n4'), plain('n4', 'n1')],
            board: [
              { label: 'gap?', value: '3 ≤ 5 ≤ 4: no', tone: 'blue' },
              { label: 'seam?', value: '3 > 4: no', tone: 'red' },
            ],
          },
          {
            hint: 'prev 4, cur 1: 4 > 1, the seam. Is 5 ≥ 4? Yes — stop here.',
            ...pair(SEAM, 'n4', 'n1'),
            edges: [seamEdge('n4', 'n1')],
            board: [
              { label: 'gap?', value: '4 ≤ 5 ≤ 1: no', tone: 'blue' },
              { label: 'seam?', value: '5 ≥ 4: yes', tone: 'green' },
            ],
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
      },
    },
    {
      id: 'lap',
      label: 'A full lap',
      title: 'All cards the same: 3, 3, 3',
      tone: 'yellow',
      body: [
        'A table where every card is 3, and we seat a [[green|0]]. No gap fits (3 ≤ 0 is false) and there is no seam (3 > 3 is false).',
        'So prev walks the whole way round. When prev is back on the head, the code stops and seats the card **right there**.',
      ],
      scene: {
        ...flatRing,
        headline: 'Seating a 0 among 3, 3, 3',
        frames: [
          {
            hint: 'prev on the head, cur next: 3 ≤ 0? No. 3 > 3? No. Slide on.',
            ...pair(FLAT, 'a', 'b'),
            edges: [look('a', 'b')],
            board: [{ label: 'checks', value: 'no gap, no seam', tone: 'purple' }],
          },
          {
            hint: 'prev and cur slide on: still no gap and no seam. Slide on.',
            ...pair(FLAT, 'b', 'c'),
            edges: [plain('a', 'b'), look('b', 'c')],
            board: [{ label: 'checks', value: 'no gap, no seam', tone: 'purple' }],
          },
          {
            hint: 'Last pair: no again. Slide on — and prev lands back on the head.',
            ...pair(FLAT, 'c', 'a'),
            edges: [plain('a', 'b'), look('c', 'a')],
            board: [{ label: 'checks', value: 'no gap, no seam', tone: 'purple' }],
          },
          {
            hint: 'prev is the head again: a full lap. Seat the 0 between the head and its next.',
            labels: FLAT,
            nodes: { new: 'current' },
            tones: { a: 'blue', b: 'orange', new: 'green' },
            tags: { a: 'prev', b: 'cur' },
            edges: [cut('a', 'b'), hook('a', 'new'), hook('new', 'b')],
            board: [{ label: 'circle', value: '3 0 3 3', tone: 'green' }],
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
        'The for loop is the walk round the table. Its three breaks are the three good spots: a normal gap, the seam, and a full lap back to the head.',
      ],
      note: 'At most one lap round the circle.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal  int\n\tNext *Node\n}\n\nfunc insert(head *Node, insertVal int) *Node {\n\tnode := &Node{Val: insertVal}\n\tif head == nil {\n\t\tnode.Next = node\n\t\treturn node\n\t}\n\tprev, cur := head, head.Next\n\tfor {\n\t\tif prev.Val <= insertVal && insertVal <= cur.Val {\n\t\t\tbreak\n\t\t}\n\t\tif prev.Val > cur.Val {\n\t\t\tif insertVal >= prev.Val || insertVal <= cur.Val {\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tprev, cur = cur, cur.Next\n\t\tif prev == head {\n\t\t\tbreak\n\t\t}\n\t}\n\tprev.Next = node\n\tnode.Next = cur\n\treturn head\n}\n',
        notes: [
          {
            match: 'node := &Node{Val: insertVal}',
            note: 'the new card',
            tone: 'green',
            role: 'setup',
            why: 'Made first, because every path below, even the empty table, seats this same card.',
          },
          {
            match: 'if head == nil {',
            note: 'no cards at the table?',
            tone: 'yellow',
            role: 'guard',
            why: 'With no cards there are no fingers to walk, so the new card makes the circle by itself.',
          },
          {
            match: 'node.Next = node',
            note: 'empty table: it points at itself',
            tone: 'yellow',
            role: 'move',
            why: 'A circle of one card: its next is itself, so the list still loops.',
          },
          {
            match: 'return node',
            note: 'the new card is the head',
            tone: 'yellow',
            role: 'result',
            why: 'It is the only card, so it is the seat we hand back.',
          },
          {
            match: 'prev, cur := head, head.Next',
            note: 'two fingers, side by side',
            tone: 'blue',
            role: 'setup',
            why: 'The new card goes between prev and cur, so we check the gap between two neighbours each move.',
          },
          {
            match: 'for {',
            note: 'walk round until a spot fits',
            tone: 'purple',
            role: 'loop',
            why: 'No end to test on a circle: the loop stops only at one of its three breaks.',
          },
          {
            match: 'if prev.Val <= insertVal && insertVal <= cur.Val {',
            note: 'a normal gap: 1 ≤ 2 ≤ 3',
            tone: 'blue',
            role: 'compare',
            why: 'The new card sits between a smaller and a bigger neighbour, so the order still climbs.',
          },
          {
            match: 'break',
            note: 'found the gap: stop',
            tone: 'blue',
            role: 'guard',
            why: 'prev and cur now mark the seat: between 1 and 3.',
          },
          {
            match: 'if prev.Val > cur.Val {',
            note: 'the seam: biggest → smallest',
            tone: 'red',
            role: 'compare',
            why: '4 → 1 is the one place the numbers go down.',
          },
          {
            match: 'if insertVal >= prev.Val || insertVal <= cur.Val {',
            note: 'a new biggest or smallest',
            tone: 'red',
            role: 'compare',
            why: 'A 5 is bigger than everyone, so it belongs after the old biggest 4, right at the seam.',
          },
          {
            match: 'break',
            note: 'seat it at the seam',
            tone: 'red',
            role: 'guard',
            why: 'prev = 4 and cur = 1 mark the seat.',
          },
          {
            match: 'prev, cur = cur, cur.Next',
            note: 'slide one seat clockwise',
            tone: 'purple',
            role: 'move',
            why: 'Both fingers move together, so they always stay neighbours.',
          },
          {
            match: 'if prev == head {',
            note: 'a full lap: seat it anywhere',
            tone: 'yellow',
            role: 'guard',
            why: 'All 3s with a 0: no gap and no seam, so without this check the walk would go round forever.',
          },
          {
            match: 'break',
            note: 'stop after one lap',
            tone: 'yellow',
            role: 'guard',
            why: 'Any seat keeps the order when every card is the same.',
          },
          {
            match: 'prev.Next = node',
            note: 'prev → new…',
            tone: 'green',
            role: 'move',
            why: 'The card before the seat now points at the new card: 1 → 2.',
          },
          {
            match: 'node.Next = cur',
            note: '…→ cur',
            tone: 'green',
            role: 'move',
            why: 'The new card points on to cur, so the circle is closed again: 2 → 3.',
          },
          {
            match: 'return head',
            note: 'hand back the same head, 3',
            tone: 'pink',
            role: 'result',
            why: 'The circle reads 3, 4, 1, 2 from the head we were given.',
          },
        ],
        cost: {
          time: 'at most one lap round the circle → O(n)',
          space: 'one new node and two fingers → O(1)',
        },
      },
    },
  ],
};

export default spec;
