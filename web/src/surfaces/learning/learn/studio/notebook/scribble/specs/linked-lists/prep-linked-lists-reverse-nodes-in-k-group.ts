import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → 5, k = 2 → 2 → 1 → 4 → 3 → 5.
 * Instrumented trace (D is the dummy hook):
 *   group 1  gp D, kth 2, groupNext 3, prev 3, cur 1
 *            1.Next = 3                 (D→1 1→3 2→3 3→4 4→5)
 *            2.Next = 1, cur = 3 = next (D→1 1→3 2→1 3→4 4→5)
 *            D.Next = 2, gp = 1         (D→2 1→3 2→1 3→4 4→5)
 *   group 2  gp 1, kth 4, groupNext 5, prev 5, cur 3
 *            3.Next = 5                 (… 1→3 3→5 4→5)
 *            4.Next = 3                 (… 1→3 3→5 4→3)
 *            1.Next = 4, gp = 3         (D→2 1→4 2→1 3→5 4→3)
 *   group 3  kth steps 5, then nil → return D.Next = 2 → 1 → 4 → 3 → 5
 * The nodes sit in a zigzag so the skip arrows (1 → 3, 3 → 5, 1 → 4) miss the nodes between.
 */

const zig: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'D', x: 2, y: 40 },
    { id: '1', x: 20, y: 12 },
    { id: '2', x: 38, y: 68 },
    { id: '3', x: 56, y: 12 },
    { id: '4', x: 74, y: 68 },
    { id: '5', x: 92, y: 12 },
  ],
  edges: [
    { from: 'D', to: '1', hidden: true },
    { from: '1', to: '2', hidden: true },
    { from: '2', to: '3', hidden: true },
    { from: '3', to: '4', hidden: true },
    { from: '4', to: '5', hidden: true },
    { from: '1', to: '3', hidden: true },
    { from: '2', to: '1', hidden: true },
    { from: 'D', to: '2', hidden: true },
    { from: '3', to: '5', hidden: true },
    { from: '4', to: '3', hidden: true },
    { from: '1', to: '4', hidden: true },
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
/** An arrow not touched yet. */
const old = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'ink',
  style: 'dashed',
});
/** An arrow already set by an earlier move. */
const kept = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** The arrow set in this move. */
const set = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
/** The arrow this move overwrites. */
const gone = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'red',
  style: 'cross',
});

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-reverse-nodes-in-k-group',
  title: 'How Reverse Nodes in k-Group works',
  kicker: 'Kids turn around in groups of k — and a short group at the end stays put',
  steps: [
    {
      id: 'story',
      label: 'Groups turn around',
      title: 'Turn around in groups of two',
      tone: 'teal',
      body: [
        'Five kids stand in a line, each pointing at the next: [[blue|1 → 2 → 3 → 4 → 5]]. The teacher calls out **k = 2**.',
        'Every full group of two turns around: (1 2) becomes 2 1, (3 4) becomes 4 3. Kid 5 has no partner, so [[orange|5 stays as it is]].',
      ],
      note: 'Kids are nodes and pointing arms are Next arrows. The numbers never change hands — only the arrows move.',
      scene: {
        kind: 'story',
        headline: 'k = 2: flip each full pair',
        props: [
          { icon: 'person', label: 'Five kids', sub: '1 2 3 4 5', tone: 'blue', badge: '5' },
          {
            icon: 'box',
            label: 'Groups of 2',
            sub: '(1 2) (3 4) (5)',
            tone: 'orange',
            badge: 'k=2',
          },
          { icon: 'flag', label: 'New line', sub: '2 1 4 3 5', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A group shorter than k keeps its order.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Swap numbers, or turn arrows?',
      tone: 'pink',
      body: [
        'The tempting shortcut: leave the arrows alone and just swap the numbers inside each group. The rules [[red|forbid it]] — values must stay in their nodes.',
        'So we really turn the arrows: reverse each group like a tiny list, then hook it back to its **neighbours** on both sides.',
      ],
      note: 'Reversing a group is the reverse-a-list loop, run on k nodes only.',
      scene: {
        kind: 'cards',
        headline: 'Values stay put, arrows move',
        cards: [
          {
            title: 'Swap numbers',
            lines: ['write 2 into node 1…', 'arrows never move', 'breaks the rules'],
            value: 'not allowed',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Relink groups',
            lines: [
              'reverse arrows in a group',
              'hook it to both neighbours',
              'short tail: leave it',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Hooks on both sides',
      title: 'A group has a hook on each side',
      tone: 'orange',
      body: [
        'Put a [[purple|hook D]] in front of kid 1, so the first group has something before it too. The node just before a group is **groupPrev** (gp).',
        'Count k steps from gp to find the group’s last kid, [[blue|kth]]. The kid after it is [[orange|groupNext]] — where the flipped group must point.',
      ],
      note: 'After a flip, the group’s old first kid is its new last kid — so it becomes gp for the next group.',
      scene: pick({
        ...zig,
        headline: 'Blue group first, orange group next',
        frames: [
          {
            hint: 'Groups: (1 2) and (3 4) are full. (5) is short, so it will stay.',
            nodes: { D: 'current', '5': 'dim' },
            tones: { '1': 'blue', '2': 'blue', '3': 'orange', '4': 'orange' },
            tags: { D: 'gp' },
            edges: [old('D', '1'), old('1', '2'), old('2', '3'), old('3', '4'), old('4', '5')],
            board: [
              { label: 'k', value: '2', tone: 'teal' },
              { label: 'gp', value: 'D (hook)', tone: 'purple' },
            ],
          },
        ],
      }),
    },
    {
      id: 'group-one',
      label: 'Flip group 1',
      title: 'Flip (1 2), then hook it in',
      tone: 'blue',
      body: [
        'Inside the group, turn one arrow at a time. The trick: [[purple|prev]] starts at groupNext (3), **not** nil — so node 1 lands pointing straight at the next group.',
        'When cur reaches groupNext, the group is flipped. Then D is hooked to the new front, kth.',
      ],
      note: 'Pink = the arrow set in this move. Crossed = the arrow it replaced.',
      scene: pick({
        ...zig,
        headline: 'Group (1 2): gp = D, groupNext = 3',
        frames: [
          {
            hint: 'Count 2 steps from D: 1, then 2. kth = 2, groupNext = 3.',
            nodes: { D: 'current', '1': 'frontier', '2': 'frontier' },
            tones: { '1': 'blue', '2': 'blue' },
            tags: { D: 'gp', '2': 'kth', '3': 'next' },
            edges: [old('D', '1'), old('1', '2'), old('2', '3'), old('3', '4'), old('4', '5')],
            board: [
              { label: 'kth', value: '2', tone: 'blue' },
              { label: 'groupNext', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'prev = 3, cur = 1. Turn 1’s arrow to prev: 1 → 3. Now prev = 1, cur = 2.',
            nodes: { '1': 'visited', '2': 'current' },
            tones: { '1': 'blue', '2': 'blue' },
            tags: { D: 'gp', '1': 'prev', '2': 'cur', '3': 'next' },
            edges: [
              old('D', '1'),
              set('1', '3'),
              gone('1', '2'),
              old('2', '3'),
              old('3', '4'),
              old('4', '5'),
            ],
            board: [
              { label: 'set', value: '1 → 3', tone: 'pink' },
              { label: 'prev', value: '1', tone: 'purple' },
              { label: 'cur', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Turn 2’s arrow to prev: 2 → 1. Now cur = 3 = groupNext, so the flip stops.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { '1': 'blue', '2': 'blue' },
            tags: { D: 'gp', '2': 'prev', '3': 'cur' },
            edges: [
              old('D', '1'),
              kept('1', '3'),
              set('2', '1'),
              gone('2', '3'),
              old('3', '4'),
              old('4', '5'),
            ],
            board: [
              { label: 'set', value: '2 → 1', tone: 'pink' },
              { label: 'cur', value: '3 = next', tone: 'blue' },
            ],
          },
          {
            hint: 'Hook D to kth: D → 2. The old front, 1, is now the group’s end: it becomes gp.',
            nodes: { '1': 'current', '2': 'done' },
            tones: { '1': 'blue', '2': 'blue' },
            tags: { '1': 'gp' },
            edges: [
              set('D', '2'),
              gone('D', '1'),
              kept('2', '1'),
              kept('1', '3'),
              old('3', '4'),
              old('4', '5'),
            ],
            board: [
              { label: 'set', value: 'D → 2', tone: 'pink' },
              { label: 'gp', value: '1', tone: 'purple' },
              { label: 'line', value: '2 1 3 4 5', tone: 'green' },
            ],
          },
        ],
      }),
    },
    {
      id: 'group-two',
      label: 'Flip group 2',
      title: 'Same moves for (3 4)',
      tone: 'green',
      body: [
        'Now gp is node 1. Count two steps: 3, then 4. kth = [[blue|4]] and groupNext = [[orange|5]].',
        'Flip the two arrows with prev starting at 5, then hook gp (node 1) to the new front, 4.',
      ],
      note: 'Node 1’s arrow changes twice: first to 3 (inside group 1), then to 4 (the hook-up).',
      scene: pick({
        ...zig,
        headline: 'Group (3 4): gp = 1, groupNext = 5',
        frames: [
          {
            hint: 'Count 2 steps from node 1: 3, then 4. kth = 4, groupNext = 5.',
            nodes: { '1': 'current', '3': 'frontier', '4': 'frontier' },
            tones: { '3': 'orange', '4': 'orange' },
            tags: { '1': 'gp', '4': 'kth', '5': 'next' },
            edges: [kept('D', '2'), kept('2', '1'), kept('1', '3'), old('3', '4'), old('4', '5')],
            board: [
              { label: 'kth', value: '4', tone: 'blue' },
              { label: 'groupNext', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: 'prev = 5, cur = 3. Turn 3’s arrow: 3 → 5. Now prev = 3, cur = 4.',
            nodes: { '3': 'visited', '4': 'current' },
            tones: { '3': 'orange', '4': 'orange' },
            tags: { '1': 'gp', '3': 'prev', '4': 'cur', '5': 'next' },
            edges: [
              kept('D', '2'),
              kept('2', '1'),
              kept('1', '3'),
              set('3', '5'),
              gone('3', '4'),
              old('4', '5'),
            ],
            board: [
              { label: 'set', value: '3 → 5', tone: 'pink' },
              { label: 'prev', value: '3', tone: 'purple' },
              { label: 'cur', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'Turn 4’s arrow: 4 → 3. cur = 5 = groupNext, so this flip stops.',
            nodes: { '3': 'visited', '4': 'visited', '5': 'current' },
            tones: { '3': 'orange', '4': 'orange' },
            tags: { '1': 'gp', '4': 'prev', '5': 'cur' },
            edges: [
              kept('D', '2'),
              kept('2', '1'),
              kept('1', '3'),
              kept('3', '5'),
              set('4', '3'),
              gone('4', '5'),
            ],
            board: [
              { label: 'set', value: '4 → 3', tone: 'pink' },
              { label: 'cur', value: '5 = next', tone: 'blue' },
            ],
          },
          {
            hint: 'Hook gp to kth: 1 → 4 (no longer 1 → 3). Old front 3 becomes the new gp.',
            nodes: { '3': 'current', '4': 'done' },
            tones: { '3': 'orange', '4': 'orange' },
            tags: { '3': 'gp' },
            edges: [
              kept('D', '2'),
              kept('2', '1'),
              set('1', '4'),
              gone('1', '3'),
              kept('4', '3'),
              kept('3', '5'),
            ],
            board: [
              { label: 'set', value: '1 → 4', tone: 'pink' },
              { label: 'gp', value: '3', tone: 'purple' },
              { label: 'line', value: '2 1 4 3 5', tone: 'green' },
            ],
          },
        ],
      }),
    },
    {
      id: 'short-tail',
      label: 'The short tail',
      title: 'Too few left? Stop.',
      tone: 'purple',
      body: [
        'gp is node 3. Count two steps: the first step lands on 5, the second runs off the end into [[red|nil]].',
        'Fewer than k kids are left, so nothing is flipped. The loop returns right away, and 5 keeps its place.',
      ],
      note: 'The count happens before any arrow turns, so a short tail is never touched.',
      scene: pick({
        ...zig,
        headline: 'Count from 3: 5, then nil',
        frames: [
          {
            hint: 'kth steps to 5, then to nil — only 1 kid left, not 2. Return D.Next.',
            nodes: { '3': 'current', '5': 'frontier' },
            tags: { '3': 'gp', '5': 'kth?' },
            edges: [kept('D', '2'), kept('2', '1'), kept('1', '4'), kept('4', '3'), kept('3', '5')],
            board: [
              { label: 'step 1', value: '5', tone: 'orange' },
              { label: 'step 2', value: 'nil', tone: 'red' },
              { label: 'return', value: 'D.Next = 2', tone: 'pink' },
            ],
            say: { text: 'short group: leave it exactly as it is', tone: 'purple' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the line from the hook',
      tone: 'pink',
      body: [
        'Start after the hook D and follow the arrows: [[pink|2 → 1 → 4 → 3 → 5]].',
        'Both full pairs turned around, the lonely 5 stayed last, and every node kept its own number.',
      ],
      note: 'Answer: 2 → 1 → 4 → 3 → 5.',
      scene: pick({
        ...zig,
        headline: 'D → 2 → 1 → 4 → 3 → 5',
        frames: [
          {
            hint: 'The zigzag of green arrows is the new line.',
            nodes: { D: 'dim', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { '1': 'blue', '2': 'blue', '3': 'orange', '4': 'orange' },
            tags: { '2': 'head' },
            edges: [kept('D', '2'), kept('2', '1'), kept('1', '4'), kept('4', '3'), kept('3', '5')],
            board: [
              { label: 'return', value: 'D.Next = 2', tone: 'pink' },
              { label: 'line', value: '2 1 4 3 5', tone: 'green' },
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
        'Each pass of the outer loop is one group: count k steps, flip the arrows with prev starting at groupNext, then hook groupPrev to kth.',
      ],
      note: 'Every node is counted once and flipped at most once.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc reverseKGroup(head *ListNode, k int) *ListNode {\n\tdummy := &ListNode{Next: head}\n\tgroupPrev := dummy\n\tfor {\n\t\tkth := groupPrev\n\t\tfor i := 0; i < k; i++ {\n\t\t\tkth = kth.Next\n\t\t\tif kth == nil {\n\t\t\t\treturn dummy.Next\n\t\t\t}\n\t\t}\n\t\tgroupNext := kth.Next\n\t\tprev, cur := groupNext, groupPrev.Next\n\t\tfor cur != groupNext {\n\t\t\ttmp := cur.Next\n\t\t\tcur.Next = prev\n\t\t\tprev = cur\n\t\t\tcur = tmp\n\t\t}\n\t\ttmp := groupPrev.Next\n\t\tgroupPrev.Next = kth\n\t\tgroupPrev = tmp\n\t}\n}\n',
        notes: [
          {
            match: 'dummy := &ListNode{Next: head}',
            note: 'the hook D in front of node 1',
            tone: 'purple',
            role: 'setup',
            why: 'The first group then has a node before it too, so every group is hooked in the same way.',
          },
          {
            match: 'groupPrev := dummy',
            note: 'gp: the node just before a group',
            tone: 'purple',
            role: 'setup',
            why: 'After a group flips, gp is the node that must point at its new front.',
          },
          {
            match: 'for {',
            note: 'one pass per group',
            tone: 'purple',
            role: 'loop',
            why: 'No end test here: the loop stops only when fewer than k nodes are left.',
          },
          {
            match: 'kth := groupPrev',
            note: 'start counting from gp',
            tone: 'blue',
            role: 'setup',
            why: "k steps from gp land on the group's last node.",
          },
          {
            match: 'for i := 0; i < k; i++ {',
            note: 'step k times',
            tone: 'blue',
            role: 'loop',
            why: 'Checks that a full group exists before anything is flipped.',
          },
          {
            match: 'kth = kth.Next',
            note: 'count k steps to the group’s last',
            tone: 'blue',
            role: 'move',
            why: 'For k = 2: 1, then 2.',
          },
          {
            match: 'if kth == nil {',
            note: 'fewer than k left: stop untouched',
            tone: 'red',
            role: 'guard',
            why: 'Kid 5 has no partner, so the short group keeps its order.',
          },
          {
            match: 'return dummy.Next',
            note: 'hand back 2 → 1 → 4 → 3 → 5',
            tone: 'pink',
            role: 'result',
            why: 'The dummy was only a hook; the new line starts after it, at node 2.',
          },
          {
            match: 'groupNext := kth.Next',
            note: 'first node after the group',
            tone: 'orange',
            role: 'lookup',
            why: 'The flipped group must point here at its end.',
          },
          {
            match: 'prev, cur := groupNext, groupPrev.Next',
            note: 'prev starts at groupNext, not nil',
            tone: 'orange',
            role: 'setup',
            why: "So the group's old first node, 1, lands pointing straight at the next group, 3.",
          },
          {
            match: 'for cur != groupNext {',
            note: 'flip until the group ends',
            tone: 'pink',
            role: 'loop',
            why: 'Reaching groupNext means every arrow inside the group is turned.',
          },
          {
            match: 'tmp := cur.Next',
            note: 'save the way forward',
            tone: 'orange',
            role: 'setup',
            why: "cur's arrow is about to turn, so remember where the rest is.",
          },
          {
            match: 'cur.Next = prev',
            note: 'turn one arrow inside the group',
            tone: 'pink',
            role: 'move',
            why: '2 now points back at 1, just like reversing a tiny list.',
          },
          {
            match: 'prev = cur',
            note: 'prev steps forward',
            tone: 'purple',
            role: 'move',
            why: 'This node is the front of the flipped part.',
          },
          {
            match: 'cur = tmp',
            note: 'cur steps on via the saved link',
            tone: 'blue',
            role: 'move',
            why: 'The saved arrow is the only way forward.',
          },
          {
            match: 'tmp := groupPrev.Next',
            note: 'remember the old front (node 1)',
            tone: 'green',
            role: 'setup',
            why: "After the flip it is the group's last node, which is gp for the next group.",
          },
          {
            match: 'groupPrev.Next = kth',
            note: 'hook gp to the new front',
            tone: 'pink',
            role: 'move',
            why: 'D now points at 2, so the line reads 2 → 1 → 3 …',
          },
          {
            match: 'groupPrev = tmp',
            note: 'the old front becomes the next gp',
            tone: 'green',
            role: 'move',
            why: 'Node 1 sits just before group (3 4).',
          },
        ],
        cost: {
          time: 'each node counted once and flipped once → O(n)',
          space: 'a hook and a few pointers → O(1)',
        },
      },
    },
  ],
};

export default spec;
