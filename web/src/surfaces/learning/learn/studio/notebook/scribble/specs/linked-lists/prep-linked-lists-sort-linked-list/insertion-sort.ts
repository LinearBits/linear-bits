import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 4 → 2 → 1 → 3 → returns 1 → 2 → 3 → 4 (same as the reference).
 * Instrumented trace of the insertion sort (D = dummy hook, "peek" = previous.Next.Val < current.Val):
 *   take 4 (next 2): D.Next is nil → no peek, insert after D      sorted 4        peeks 0
 *   take 2 (next 1): peek 4 < 2 no → stop on D, insert after D    sorted 2 4      peeks 1
 *   take 1 (next 3): peek 2 < 1 no → stop on D, insert after D    sorted 1 2 4    peeks 2
 *   take 3 (next nil): peek 1 < 3 yes → prev 1; 2 < 3 yes → prev 2; 4 < 3 no → stop on 2
 *                     insert after 2                               sorted 1 2 3 4  peeks 5
 *   Also run: already sorted 1 2 3 4 → 6 peeks (n(n−1)/2); reversed 4 3 2 1 → 3 peeks.
 * Drawing: top row = the input links still to take (i*); bottom = the sorted chain under
 * the hook D (s*), each link on its own peg by value. A link leaves the top row when it is
 * hooked into the bottom one.
 */

const labels = { i4: '4', i2: '2', i1: '1', i3: '3', s1: '1', s2: '2', s3: '3', s4: '4' };

const board: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'i4', x: 30, y: 10 },
    { id: 'i2', x: 48, y: 10 },
    { id: 'i1', x: 66, y: 10 },
    { id: 'i3', x: 84, y: 10 },
    { id: 'D', x: 4, y: 62 },
    { id: 's1', x: 26, y: 90 },
    { id: 's2', x: 48, y: 40 },
    { id: 's3', x: 70, y: 90 },
    { id: 's4', x: 92, y: 62 },
  ],
  edges: [
    { from: 'i4', to: 'i2', hidden: true },
    { from: 'i2', to: 'i1', hidden: true },
    { from: 'i1', to: 'i3', hidden: true },
    { from: 'D', to: 's4', hidden: true },
    { from: 'D', to: 's2', hidden: true },
    { from: 's2', to: 's4', hidden: true },
    { from: 'D', to: 's1', hidden: true },
    { from: 's1', to: 's2', hidden: true },
    { from: 's2', to: 's3', hidden: true },
    { from: 's3', to: 's4', hidden: true },
  ],
};

/**
 * Keep only the hidden edges this scene's frames actually draw, and give each
 * frame the value labels of just the links it shows.
 */
const pick = (scene: GraphScene): GraphScene => {
  const used = new Set(
    scene.frames.flatMap((f) => (f.edges ?? []).map((e) => `${e.from}>${e.to}`)),
  );
  const frames = scene.frames.map((frame) => {
    const hidden = new Set(frame.hide ?? []);
    const shown = Object.entries(labels).filter(([id]) => !hidden.has(id));
    return { ...frame, labels: Object.fromEntries(shown) };
  });
  return {
    ...scene,
    frames,
    edges: scene.edges.filter((e) => !e.hidden || used.has(`${e.from}>${e.to}`)),
  };
};

type Edges = NonNullable<GraphFrame['edges']>;
/** A link of the input, not taken yet. */
const own = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'faint',
  style: 'dashed',
});
/** A link already in the sorted chain. */
const chain = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** A link set in this move. */
const set = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
/** The link this move replaces. */
const gone = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'red',
  style: 'cross',
});

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-sort-linked-list',
  solution: {
    approachId: 'insertion-sort',
    label: 'Insertion sort',
    file: 'variants/insertion-sort.go',
  },
  title: 'Sort Linked List by insertion',
  kicker: 'Take the links one by one and slide each into its spot on a sorted chain',
  steps: [
    {
      id: 'story',
      label: 'The jumbled chain',
      title: 'Put the chain in order',
      tone: 'teal',
      body: [
        'A paper chain has four numbered links in a jumble: [[orange|4 → 2 → 1 → 3]]. Re-hook the links so they read **1 → 2 → 3 → 4**.',
        'The catch: you can only walk the chain from the front, one link at a time. There is no “jump to link 3”.',
      ],
      note: 'The links are list nodes. We re-hook Next arrows; no link gets a new number.',
      scene: {
        kind: 'story',
        headline: 'Re-hook the links into order',
        props: [
          {
            icon: 'chain',
            label: 'Jumbled chain',
            sub: '4 → 2 → 1 → 3',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'scale', label: 'Sort it', sub: 'small to big', tone: 'purple' },
          { icon: 'chain', label: 'Sorted chain', sub: '1 → 2 → 3 → 4', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: hang the links in order, one at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Split and zip, or one at a time?',
      tone: 'pink',
      body: [
        'The main way cuts the chain in half with slow and fast, sorts each half the same way, and zips the sorted halves together.',
        'This way is simpler: hang a hook D, then take the links **one at a time** and slide each into its spot on the chain under D. The catch: every new link walks the sorted chain from its start, so a long chain takes about [[red|n × n]] steps.',
      ],
      note: 'Its plus: no calls and no halves — just a hook and two fingers, O(1) extra room.',
      scene: {
        kind: 'cards',
        headline: 'Fast and clever, or slow and simple',
        cards: [
          {
            title: 'Split and zip',
            lines: ['cut in half, sort halves', 'zip the halves together', 'the main way'],
            value: 'n log n',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'One at a time',
            lines: ['take the next link', 'walk the sorted chain', 'hook it into its spot'],
            value: 'n × n',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Slower on long chains, but simple. We follow it here.',
      },
    },
    {
      id: 'idea',
      label: 'Two chains',
      title: 'Move links from the jumble to a hook',
      tone: 'orange',
      body: [
        'Keep two chains. On top: the links [[orange|still to place]]. Below: a [[purple|hook D]] with a chain that is always sorted.',
        'Each round takes the first top link and hooks it in at its spot below. When the top is empty, the chain under D is the answer.',
      ],
      note: 'Each link below sits on its own peg, small to big, so you can watch the chain fill in.',
      scene: pick({
        ...board,
        headline: 'Top: still to place · below: sorted, under D',
        frames: [
          {
            hint: 'Start: all four links wait on top. The hook D holds nothing yet.',
            hide: ['s1', 's2', 's3', 's4'],
            nodes: { i4: 'current' },
            tags: { i4: 'cur' },
            edges: [own('i4', 'i2'), own('i2', 'i1'), own('i1', 'i3')],
            board: [{ label: 'sorted', value: 'empty', tone: 'green' }],
          },
          {
            hint: 'After three rounds: 1 → 2 → 4 hangs under D, and only 3 still waits on top.',
            hide: ['i4', 'i2', 'i1', 's3'],
            nodes: { i3: 'current' },
            tags: { i3: 'cur' },
            edges: [chain('D', 's1'), chain('s1', 's2'), chain('s2', 's4')],
            board: [{ label: 'sorted', value: '1 2 4', tone: 'green' }],
            say: { text: 'one link moves down each round', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'front-three',
      label: 'First three links',
      title: '4, 2 and 1 each stop at the hook',
      tone: 'blue',
      body: [
        'Take the first top link and save the one after it (next). [[purple|previous]] starts on the hook D and peeks ahead: while previous.Next is **smaller** than the new link, step on.',
        'Then hook the link in after previous: it points at previous.Next, and previous points at it. Here 4, 2 and 1 each stop on D straight away.',
      ],
      note: 'Peek, do not step: previous must stand one link **before** the spot, because only its arrow can change.',
      scene: pick({
        ...board,
        headline: 'Each new link is the smallest so far',
        frames: [
          {
            hint: 'Start: current is 4, the first link on top. The hook D holds nothing.',
            hide: ['s1', 's2', 's3', 's4'],
            nodes: { i4: 'current' },
            tags: { i4: 'cur' },
            edges: [own('i4', 'i2'), own('i2', 'i1'), own('i1', 'i3')],
            board: [
              { label: 'sorted', value: 'empty', tone: 'green' },
              { label: 'peeks', value: '0', tone: 'teal' },
            ],
          },
          {
            hint: 'Take 4 (next = 2). D.Next is nil, so there is nothing to peek at: 4 hooks on after D.',
            hide: ['i4', 's1', 's2', 's3'],
            nodes: { s4: 'current' },
            tags: { D: 'prev', s4: 'cur', i2: 'next' },
            edges: [set('D', 's4'), own('i2', 'i1'), own('i1', 'i3')],
            board: [
              { label: 'sorted', value: '4', tone: 'green' },
              { label: 'peeks', value: '0', tone: 'teal' },
            ],
          },
          {
            hint: 'Take 2 (next = 1). previous = D peeks: is 4 < 2? No — so previous stays on D.',
            hide: ['i4', 's1', 's2', 's3'],
            nodes: { i2: 'current', s4: 'visited' },
            tags: { D: 'prev', i2: 'cur', i1: 'next' },
            edges: [chain('D', 's4'), own('i2', 'i1'), own('i1', 'i3')],
            board: [
              { label: 'peek', value: '4 < 2? no', tone: 'purple' },
              { label: 'peeks', value: '1', tone: 'teal' },
            ],
          },
          {
            hint: 'Hook 2 in after D: 2.Next = 4, then D.Next = 2. Sorted: 2 → 4.',
            hide: ['i4', 'i2', 's1', 's3'],
            nodes: { s2: 'current' },
            tags: { D: 'prev', s2: 'cur', i1: 'next' },
            edges: [set('D', 's2'), set('s2', 's4'), gone('D', 's4'), own('i1', 'i3')],
            board: [
              { label: 'sorted', value: '2 4', tone: 'green' },
              { label: 'peeks', value: '1', tone: 'teal' },
            ],
          },
          {
            hint: 'Take 1 (next = 3). previous = D peeks: is 2 < 1? No — previous stays on D again.',
            hide: ['i4', 'i2', 's1', 's3'],
            nodes: { i1: 'current', s2: 'visited' },
            tags: { D: 'prev', i1: 'cur', i3: 'next' },
            edges: [chain('D', 's2'), chain('s2', 's4'), own('i1', 'i3')],
            board: [
              { label: 'peek', value: '2 < 1? no', tone: 'purple' },
              { label: 'peeks', value: '2', tone: 'teal' },
            ],
          },
          {
            hint: 'Hook 1 in after D: 1.Next = 2, then D.Next = 1. Sorted: 1 → 2 → 4.',
            hide: ['i4', 'i2', 'i1', 's3'],
            nodes: { s1: 'current' },
            tags: { D: 'prev', s1: 'cur', i3: 'next' },
            edges: [set('D', 's1'), set('s1', 's2'), gone('D', 's2'), chain('s2', 's4')],
            board: [
              { label: 'sorted', value: '1 2 4', tone: 'green' },
              { label: 'peeks', value: '2', tone: 'teal' },
            ],
          },
        ],
      }),
    },
    {
      id: 'last-link',
      label: 'The 3 walks in',
      title: '3 has to walk past 1 and 2',
      tone: 'green',
      body: [
        'The last link, [[orange|3]], is bigger than the front of the sorted chain. So previous has to walk: past 1, past 2, until the link ahead (4) is no longer smaller.',
        'That walk is where the time goes: a link that belongs near the end peeks at every link before its spot.',
      ],
      note: 'Five peeks in all for this chain: none for 4, one each for 2 and 1, and three for the 3.',
      scene: pick({
        ...board,
        headline: 'previous walks while the next link is smaller',
        frames: [
          {
            hint: 'Take 3 (next = nil: it is the last link). previous starts on the hook D again.',
            hide: ['i4', 'i2', 'i1', 's3'],
            nodes: { i3: 'current' },
            tags: { D: 'prev', i3: 'cur' },
            edges: [chain('D', 's1'), chain('s1', 's2'), chain('s2', 's4')],
            board: [
              { label: 'sorted', value: '1 2 4', tone: 'green' },
              { label: 'peeks', value: '2', tone: 'teal' },
            ],
          },
          {
            hint: 'Peek: is D.Next (1) < 3? Yes — previous steps onto 1.',
            hide: ['i4', 'i2', 'i1', 's3'],
            nodes: { i3: 'current', s1: 'visited' },
            tags: { s1: 'prev', i3: 'cur' },
            edges: [chain('D', 's1'), chain('s1', 's2'), chain('s2', 's4')],
            board: [
              { label: 'peek', value: '1 < 3? yes', tone: 'purple' },
              { label: 'peeks', value: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Peek: is 1.Next (2) < 3? Yes — previous steps onto 2.',
            hide: ['i4', 'i2', 'i1', 's3'],
            nodes: { i3: 'current', s1: 'visited', s2: 'visited' },
            tags: { s2: 'prev', i3: 'cur' },
            edges: [chain('D', 's1'), chain('s1', 's2'), chain('s2', 's4')],
            board: [
              { label: 'peek', value: '2 < 3? yes', tone: 'purple' },
              { label: 'peeks', value: '4', tone: 'teal' },
            ],
          },
          {
            hint: 'Peek: is 2.Next (4) < 3? No — stop on 2. The 3 belongs between 2 and 4.',
            hide: ['i4', 'i2', 'i1', 's3'],
            nodes: { i3: 'current', s1: 'visited', s2: 'visited', s4: 'frontier' },
            tags: { s2: 'prev', i3: 'cur' },
            edges: [chain('D', 's1'), chain('s1', 's2'), chain('s2', 's4')],
            board: [
              { label: 'peek', value: '4 < 3? no', tone: 'purple' },
              { label: 'peeks', value: '5', tone: 'teal' },
            ],
          },
          {
            hint: 'Hook 3 in: 3.Next = 4, then 2.Next = 3. current = next = nil: nothing left on top.',
            hide: ['i4', 'i2', 'i1', 'i3'],
            nodes: { s3: 'current' },
            tags: { s2: 'prev', s3: 'cur' },
            edges: [
              chain('D', 's1'),
              chain('s1', 's2'),
              set('s2', 's3'),
              set('s3', 's4'),
              gone('s2', 's4'),
            ],
            board: [
              { label: 'sorted', value: '1 2 3 4', tone: 'green' },
              { label: 'peeks', value: '5', tone: 'teal' },
            ],
            say: { text: 'the top is empty: every link is placed', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Skip the hook, read the chain',
      tone: 'pink',
      body: [
        'Skip the hook and read the chain: [[green|1 → 2 → 3 → 4]]. The function returns dummy.Next, the link holding 1.',
        'The same four links, re-hooked — no copies and no new numbers.',
      ],
      note: 'Answer: 1 → 2 → 3 → 4, after 5 peeks.',
      scene: pick({
        ...board,
        headline: 'D → 1 → 2 → 3 → 4',
        frames: [
          {
            hint: 'Four links, sorted, hanging from the hook. The hook itself is not part of the answer.',
            hide: ['i4', 'i2', 'i1', 'i3'],
            nodes: { D: 'dim', s1: 'done', s2: 'done', s3: 'done', s4: 'done' },
            tags: { s1: 'head' },
            edges: [chain('D', 's1'), chain('s1', 's2'), chain('s2', 's3'), chain('s3', 's4')],
            board: [
              { label: 'return', value: 'dummy.Next = 1', tone: 'pink' },
              { label: 'chain', value: '1 2 3 4', tone: 'green' },
            ],
          },
        ],
      }),
    },
    {
      id: 'cost',
      label: 'How many peeks',
      title: 'A sorted chain is the worst case',
      tone: 'purple',
      body: [
        'Each new link may walk the whole sorted chain. The worst case is a chain that is **already sorted**: every new link is the biggest so far and walks to the very end — about n × n / 2 peeks.',
        'A chain sorted backwards is the best case: every new link stops on the hook after at most one peek.',
      ],
      note: 'Room stays tiny the whole time: the hook D and two fingers, previous and current.',
      scene: {
        kind: 'growth',
        headline: 'Most peeks one-at-a-time can need',
        rows: [
          { left: '4 links', right: 'up to 6 peeks' },
          { left: '1,000 links', right: 'up to 499,500 peeks' },
          { left: '1 million', right: '~500 billion peeks' },
        ],
        mood: 'dizzy',
        footer: 'Split and zip: about 20 million steps for a million.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'dummy is the hook. The outer loop takes each input link; the inner loop is previous peeking ahead; the two lines after it hook the link in.',
      ],
      note: 'Save next first: once current is hooked in, its old arrow to the rest of the input is gone.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc sortLinkedList(head *ListNode) *ListNode {\n\tdummy := &ListNode{}\n\tfor current := head; current != nil; {\n\t\tnext := current.Next\n\t\tprevious := dummy\n\t\tfor previous.Next != nil && previous.Next.Val < current.Val {\n\t\t\tprevious = previous.Next\n\t\t}\n\t\tcurrent.Next = previous.Next\n\t\tprevious.Next = current\n\t\tcurrent = next\n\t}\n\treturn dummy.Next\n}',
        notes: [
          {
            match: 'dummy := &ListNode{}',
            note: 'the hook D: the sorted chain hangs here',
            tone: 'purple',
            role: 'setup',
            why: 'A fake first link, so inserting before the smallest needs no special case.',
          },
          {
            match: 'for current := head; current != nil;',
            note: 'take the input links one at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Each input link is taken once: 4, 2, 1, 3.',
          },
          {
            match: 'next := current.Next',
            note: 'save the rest of the input',
            tone: 'blue',
            role: 'setup',
            why: 'Saved, because current gets rehooked into the sorted chain.',
          },
          {
            match: 'previous := dummy',
            note: 'every walk starts at the hook',
            tone: 'purple',
            role: 'setup',
            why: 'The sorted chain is only reachable from its front, so every walk starts at D.',
          },
          {
            match: 'for previous.Next != nil && previous.Next.Val < current.Val',
            note: 'peek: is the link ahead smaller?',
            tone: 'teal',
            role: 'loop',
            why: 'Already-sorted input means walking to the end each time: n(n−1)/2 peeks, so O(n²).',
          },
          {
            match: 'previous = previous.Next',
            note: 'yes: step on',
            tone: 'teal',
            role: 'move',
            why: '3 steps past 1 and 2, then stops before 4.',
          },
          {
            match: 'current.Next = previous.Next',
            note: 'the new link points at the link ahead',
            tone: 'pink',
            role: 'move',
            why: 'Hook the new link to the rest first, so nothing is lost.',
          },
          {
            match: 'previous.Next = current',
            note: 'previous points at the new link',
            tone: 'pink',
            role: 'move',
            why: 'Then the link before points at it: 1 2 3 4.',
          },
          {
            match: 'current = next',
            note: 'move on to the saved next link',
            tone: 'orange',
            role: 'move',
            why: 'On to the saved link from the input.',
          },
          {
            match: 'return dummy.Next',
            note: 'skip the hook: the real head',
            tone: 'green',
            role: 'result',
            why: 'Skips the fake link D.',
          },
        ],
        cost: {
          time: 'each link may walk the sorted chain → O(n²)',
          space: 'a hook and two fingers, no copies → O(1)',
        },
      },
    },
  ],
};

export default spec;
