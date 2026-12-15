import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → 5 → returns 5 → 4 → 3 → 2 → 1.
 * Instrumented trace (state after each loop pass):
 *   start  prev nil, head 1
 *   pass 1 next 2,   1.Next = nil, prev 1, head 2
 *   pass 2 next 3,   2.Next = 1,   prev 2, head 3
 *   pass 3 next 4,   3.Next = 2,   prev 3, head 4
 *   pass 4 next 5,   4.Next = 3,   prev 4, head 5
 *   pass 5 next nil, 5.Next = 4,   prev 5, head nil → return 5
 */

const labels = { n0: 'nil', n6: 'nil' };

const line: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'n0', x: 2, y: 45 },
    { id: '1', x: 18, y: 45 },
    { id: '2', x: 34, y: 45 },
    { id: '3', x: 50, y: 45 },
    { id: '4', x: 66, y: 45 },
    { id: '5', x: 82, y: 45 },
    { id: 'n6', x: 98, y: 45 },
  ],
  edges: [
    { from: '1', to: '2', hidden: true },
    { from: '2', to: '3', hidden: true },
    { from: '3', to: '4', hidden: true },
    { from: '4', to: '5', hidden: true },
    { from: '5', to: 'n6', hidden: true },
    { from: '1', to: 'n0', hidden: true },
    { from: '2', to: '1', hidden: true },
    { from: '3', to: '2', hidden: true },
    { from: '4', to: '3', hidden: true },
    { from: '5', to: '4', hidden: true },
  ],
};

/** Keep only the hidden edges this scene's frames actually draw. */
const pick = (scene: GraphScene): GraphScene => {
  const used = new Set(
    scene.frames.flatMap((f) => (f.edges ?? []).map((e) => `${e.from}>${e.to}`)),
  );
  return { ...scene, edges: scene.edges.filter((e) => !e.hidden || used.has(`${e.from}>${e.to}`)) };
};

type Edges = NonNullable<GraphFrame['edges']>;
/** An arrow still pointing forward. */
const fwd = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'ink',
  style: 'dashed',
});
/** An arrow already flipped. */
const back = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** The arrow flipped in this pass. */
const flip = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
/** The forward arrow this pass overwrites. */
const gone = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'red',
  style: 'cross',
});

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-reverse-linked-list',
  title: 'How Reverse Linked List works',
  kicker: 'Five kids point forward; make every one point back without losing anyone',
  steps: [
    {
      id: 'story',
      label: 'Point the other way',
      title: 'Turn the whole line around',
      tone: 'teal',
      body: [
        'Five kids stand in a line. Each one points at the kid after them: [[blue|1 → 2 → 3 → 4 → 5]]. Kid 5 points at nobody.',
        'Make everyone point **backwards** instead, so the line reads 5 → 4 → 3 → 2 → 1 — and nobody gets lost on the way.',
      ],
      note: 'The kids are list nodes and the pointing arms are Next arrows. Nobody moves; only arms turn.',
      scene: {
        kind: 'story',
        headline: 'Every arm must point the other way',
        props: [
          {
            icon: 'person',
            label: 'Five kids',
            sub: '1 → 2 → 3 → 4 → 5',
            tone: 'blue',
            badge: '5',
          },
          { icon: 'flag', label: 'Turn around', sub: 'arms point back', tone: 'orange' },
          { icon: 'crown', label: 'New leader', sub: 'kid 5 goes first', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Kid 1 ends up pointing at nobody (nil).',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Build a new line, or turn arms?',
      tone: 'pink',
      body: [
        'The obvious way: read the numbers, then build a [[red|brand-new line]] of five new kids in the opposite order. That doubles the kids.',
        'The smart way: walk down the line once and turn **one arm** at a time. Nobody new joins.',
      ],
      note: 'Turning arms in place needs only three fingers to keep track: prev, head and next.',
      scene: {
        kind: 'cards',
        headline: 'Copy the line, or flip it in place?',
        cards: [
          {
            title: 'New line',
            lines: ['read 1, 2, 3, 4, 5', 'make 5 new kids', 'link them 5 → … → 1'],
            value: '+5 nodes',
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Flip in place',
            lines: ['walk the line once', 'turn one arm per step', 'three fingers, no copies'],
            value: '+0 nodes',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'The lost-line trap',
      title: 'Turn an arm too early…',
      tone: 'red',
      body: [
        'Kid 1’s arm is the **only** thing that knows where kid 2 is. Turn it to point at nil right away, and kids 2 to 5 drift off — [[red|nobody can reach them]].',
      ],
      note: 'A singly linked list has no way back. Lose the arrow, lose the rest.',
      scene: pick({
        ...line,
        headline: 'Turn kid 1’s arm without saving 2',
        frames: [
          {
            hint: 'Start: head is kid 1. Every arm points forward.',
            labels,
            nodes: { '1': 'current' },
            tags: { '1': 'head' },
            edges: [fwd('1', '2'), fwd('2', '3'), fwd('3', '4'), fwd('4', '5'), fwd('5', 'n6')],
          },
          {
            hint: '1.Next = nil first… and now no arrow leads to kid 2. Kids 2–5 are lost.',
            labels,
            nodes: { '1': 'current', '2': 'dim', '3': 'dim', '4': 'dim', '5': 'dim', n6: 'dim' },
            tags: { '1': 'head' },
            edges: [
              flip('1', 'n0'),
              gone('1', '2'),
              fwd('2', '3'),
              fwd('3', '4'),
              fwd('4', '5'),
              fwd('5', 'n6'),
            ],
            say: { text: 'where is kid 2 now? nobody knows', tone: 'red' },
          },
        ],
      }),
    },
    {
      id: 'fingers',
      label: 'Three fingers',
      title: 'Save the way forward first',
      tone: 'orange',
      body: [
        'Keep three fingers. [[purple|prev]] is the kid behind (nil at the start). [[blue|head]] is the kid whose arm we turn. [[orange|next]] holds on to the kid ahead **before** the arm turns.',
        'Then: turn head’s arm to prev, move prev up to head, move head on to next.',
      ],
      note: 'Order matters: save next → turn the arm → step prev → step head.',
      scene: pick({
        ...line,
        headline: 'next holds on to kid 2 before the turn',
        frames: [
          {
            hint: 'next := head.Next — the finger next grabs kid 2, so the rest stays reachable.',
            labels,
            nodes: { '1': 'current', '2': 'frontier' },
            tags: { n0: 'prev', '1': 'head', '2': 'next' },
            edges: [
              { from: '1', to: '2', tone: 'orange' },
              fwd('2', '3'),
              fwd('3', '4'),
              fwd('4', '5'),
              fwd('5', 'n6'),
            ],
            board: [
              { label: 'prev', value: 'nil', tone: 'purple' },
              { label: 'head', value: '1', tone: 'blue' },
              { label: 'next', value: '2', tone: 'orange' },
            ],
          },
        ],
      }),
    },
    {
      id: 'walk',
      label: 'Flip, step, repeat',
      title: 'One arm per pass',
      tone: 'green',
      body: [
        'Each pass turns exactly one arm to point back at [[purple|prev]], then both fingers step one kid forward.',
        'The [[green|green]] part on the left is already reversed; the dashed part on the right still points forward.',
      ],
      note: 'Pink = the arm turned in this pass. The crossed arrow is the forward arm it replaced.',
      scene: pick({
        ...line,
        headline: 'Reversed on the left, forward on the right',
        frames: [
          {
            hint: 'Start: prev = nil, head = 1. Nothing is flipped yet.',
            labels,
            nodes: { '1': 'current' },
            tags: { n0: 'prev', '1': 'head' },
            edges: [fwd('1', '2'), fwd('2', '3'), fwd('3', '4'), fwd('4', '5'), fwd('5', 'n6')],
            board: [
              { label: 'prev', value: 'nil', tone: 'purple' },
              { label: 'head', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Pass 1: save next = 2, turn 1 → nil. prev = 1, head = 2.',
            labels,
            nodes: { '1': 'visited', '2': 'current' },
            tags: { '1': 'prev', '2': 'head' },
            edges: [
              flip('1', 'n0'),
              gone('1', '2'),
              fwd('2', '3'),
              fwd('3', '4'),
              fwd('4', '5'),
              fwd('5', 'n6'),
            ],
            board: [
              { label: 'next', value: '2', tone: 'orange' },
              { label: 'turned', value: '1 → nil', tone: 'pink' },
            ],
          },
          {
            hint: 'Pass 2: save next = 3, turn 2 → 1. prev = 2, head = 3.',
            labels,
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tags: { '2': 'prev', '3': 'head' },
            edges: [
              back('1', 'n0'),
              flip('2', '1'),
              gone('2', '3'),
              fwd('3', '4'),
              fwd('4', '5'),
              fwd('5', 'n6'),
            ],
            board: [
              { label: 'next', value: '3', tone: 'orange' },
              { label: 'turned', value: '2 → 1', tone: 'pink' },
            ],
          },
          {
            hint: 'Pass 3: save next = 4, turn 3 → 2. prev = 3, head = 4.',
            labels,
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            tags: { '3': 'prev', '4': 'head' },
            edges: [
              back('1', 'n0'),
              back('2', '1'),
              flip('3', '2'),
              gone('3', '4'),
              fwd('4', '5'),
              fwd('5', 'n6'),
            ],
            board: [
              { label: 'next', value: '4', tone: 'orange' },
              { label: 'turned', value: '3 → 2', tone: 'pink' },
            ],
          },
          {
            hint: 'Pass 4: save next = 5, turn 4 → 3. prev = 4, head = 5.',
            labels,
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'current',
            },
            tags: { '4': 'prev', '5': 'head' },
            edges: [
              back('1', 'n0'),
              back('2', '1'),
              back('3', '2'),
              flip('4', '3'),
              gone('4', '5'),
              fwd('5', 'n6'),
            ],
            board: [
              { label: 'next', value: '5', tone: 'orange' },
              { label: 'turned', value: '4 → 3', tone: 'pink' },
            ],
          },
          {
            hint: 'Pass 5: save next = nil, turn 5 → 4. prev = 5, head = nil — the loop ends.',
            labels,
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
            },
            tags: { '5': 'prev', n6: 'head' },
            edges: [
              back('1', 'n0'),
              back('2', '1'),
              back('3', '2'),
              back('4', '3'),
              flip('5', '4'),
              gone('5', 'n6'),
            ],
            board: [
              { label: 'next', value: 'nil', tone: 'orange' },
              { label: 'turned', value: '5 → 4', tone: 'pink' },
              { label: 'head', value: 'nil', tone: 'blue' },
            ],
            say: { text: 'head fell off the end: every arm is turned', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'prev is the new front',
      tone: 'pink',
      body: [
        'When head runs off the end, [[purple|prev]] is standing on kid 5 — the old last kid. That is the new head.',
        'Read from 5 along the arms: **5 → 4 → 3 → 2 → 1 → nil**. Same five kids, every arm turned.',
      ],
      note: 'Answer: return prev, the node holding 5.',
      scene: pick({
        ...line,
        headline: 'Start at 5 and follow the arms',
        frames: [
          {
            hint: 'The arms now run 5 → 4 → 3 → 2 → 1 → nil.',
            labels,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done', n6: 'dim' },
            tags: { '5': 'head' },
            edges: [
              back('1', 'n0'),
              back('2', '1'),
              back('3', '2'),
              back('4', '3'),
              back('5', '4'),
            ],
            board: [
              { label: 'return', value: 'prev = 5', tone: 'pink' },
              { label: 'list', value: '5 4 3 2 1', tone: 'green' },
            ],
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
        'The loop body is the four moves you watched, in the same order: save next, turn the arm, step prev, step head.',
      ],
      note: 'Each arm is turned exactly once, and only three fingers are ever kept.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc reverseLinkedList(head *ListNode) *ListNode {\n\tvar prev *ListNode\n\tfor head != nil {\n\t\tnext := head.Next\n\t\thead.Next = prev\n\t\tprev = head\n\t\thead = next\n\t}\n\treturn prev\n}\n',
        notes: [
          {
            match: 'var prev *ListNode',
            note: 'prev starts at nil: the new end',
            tone: 'purple',
            role: 'setup',
            why: 'Kid 1 will be last after the turn, so its arm must end up pointing at nobody.',
          },
          {
            match: 'for head != nil {',
            note: 'until head walks off the end',
            tone: 'green',
            role: 'loop',
            why: 'One pass per kid: five passes turn five arms.',
          },
          {
            match: 'next := head.Next',
            note: 'save the way forward first',
            tone: 'orange',
            role: 'setup',
            why: "Head's arm is the only thing that knows where the rest of the line is; turning it first would lose kids 2 to 5.",
          },
          {
            match: 'head.Next = prev',
            note: 'turn the arm: point back at prev',
            tone: 'pink',
            role: 'move',
            why: 'Arms are turned in place, so no new kids and no extra memory: on pass 1, kid 1’s arm points at nil.',
          },
          {
            match: 'prev = head',
            note: 'prev steps up to head',
            tone: 'purple',
            role: 'move',
            why: 'This kid is now the front of the reversed part.',
          },
          {
            match: 'head = next',
            note: 'head steps on via the saved link',
            tone: 'blue',
            role: 'move',
            why: 'The saved next is the only way forward now that the arm points back.',
          },
          {
            match: 'return prev',
            note: 'the old last node is the new head',
            tone: 'green',
            role: 'result',
            why: 'head ran off the end, so prev stands on kid 5: 5 → 4 → 3 → 2 → 1.',
          },
        ],
        cost: {
          time: 'one pass, one arm turned per node → O(n)',
          space: 'three pointers, no new nodes → O(1)',
        },
      },
    },
  ],
};

export default spec;
