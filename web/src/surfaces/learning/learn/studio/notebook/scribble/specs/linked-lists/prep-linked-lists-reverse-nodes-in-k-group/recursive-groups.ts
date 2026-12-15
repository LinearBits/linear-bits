import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → 5, k = 2 → 2 → 1 → 4 → 3 → 5 (same as the reference).
 * Instrumented trace of the recursive version (no dummy hook):
 *   call at 1: count → node passes 1, 2 and lands on 3 (full group)
 *              flip: 1.Next = nil (prev 1, cur 2); 2.Next = 1 (prev 2, cur 3); ask call at 3
 *   call at 3: count → node passes 3, 4 and lands on 5 (full group)
 *              flip: 3.Next = nil (prev 3, cur 4); 4.Next = 3 (prev 4, cur 5); ask call at 5
 *   call at 5: count → node passes 5, then is nil before 2 → return 5 untouched
 *   back at 3: 3.Next = 5, return 4        back at 1: 1.Next = 4, return 2
 *   result 2 → 1 → 4 → 3 → 5; three calls open at the deepest point (ceil(5 / 2) = 3).
 * A temporary "points at nil" is drawn as the crossed-out old arrow, with no new arrow.
 */

const zig: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 8, y: 12 },
    { id: '2', x: 27, y: 68 },
    { id: '3', x: 46, y: 12 },
    { id: '4', x: 65, y: 68 },
    { id: '5', x: 84, y: 12 },
  ],
  edges: [
    { from: '1', to: '2', hidden: true },
    { from: '2', to: '3', hidden: true },
    { from: '3', to: '4', hidden: true },
    { from: '4', to: '5', hidden: true },
    { from: '2', to: '1', hidden: true },
    { from: '4', to: '3', hidden: true },
    { from: '3', to: '5', hidden: true },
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

const groupOne = { '1': 'blue', '2': 'blue' } as const;
const groupTwo = { '3': 'orange', '4': 'orange' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-reverse-nodes-in-k-group',
  solution: {
    approachId: 'recursive-groups',
    label: 'Recursive group reversal',
    file: 'variants/recursive-groups.go',
  },
  title: 'Reverse k-Group by recursion',
  kicker: 'Flip the first full group, let a new call handle the rest, then join them up',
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
        footer: 'This time: flip one group, then hand the rest on.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One loop, or one call per group?',
      tone: 'pink',
      body: [
        'The main way puts a hook D in front and loops over the groups: count k, flip with prev starting at groupNext, then hook groupPrev to the new front.',
        'This way has no hook. One call counts k kids, flips **its own** group, and asks a new call to sort out the rest. When the answer comes back, the group’s old front [[green|hooks onto it]].',
      ],
      note: 'Same O(n) work. But every group leaves a call waiting: here 3 calls for 5 kids — two full pairs and the short tail.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to flip the groups',
        cards: [
          {
            title: 'Hook and loop',
            lines: ['hook D in front', 'loop over the groups', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Flip, then ask',
            lines: [
              'count k, flip my group',
              'ask a call for the rest',
              'old front joins the answer',
            ],
            value: 'O(n/k) stack',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the calls.',
      },
    },
    {
      id: 'idea',
      label: 'My group + the rest',
      title: 'Flip my group; the rest is smaller',
      tone: 'orange',
      body: [
        'The first call only worries about kids [[blue|1 and 2]]. It flips them into 2 → 1. Kids 3, 4, 5 are the **same puzzle**, just shorter — so another call can do them.',
        'Whatever comes back, kid 1 — the old front, now the end of its group — points at it.',
      ],
      note: 'A call counts first and flips second, so a group shorter than k is never touched.',
      scene: pick({
        ...zig,
        headline: 'Blue: this call’s group · orange: the rest',
        frames: [
          {
            hint: 'Group (1 2) is this call’s job. 3 4 5 is the rest: the same puzzle, shorter.',
            tones: { ...groupOne, '3': 'orange', '4': 'orange', '5': 'orange' },
            tags: { '1': 'head' },
            edges: [old('1', '2'), old('2', '3'), old('3', '4'), old('4', '5')],
            board: [
              { label: 'k', value: '2', tone: 'teal' },
              { label: 'my group', value: '1 2', tone: 'blue' },
              { label: 'the rest', value: '3 4 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Flip mine to 2 → 1. Pretend the rest comes back as 4 → 3 → 5; then hook 1 onto it.',
            tones: { ...groupOne, '3': 'orange', '4': 'orange', '5': 'orange' },
            tags: { '2': 'front', '1': 'end' },
            edges: [kept('2', '1'), set('1', '4'), kept('4', '3'), kept('3', '5')],
            board: [
              { label: 'mine', value: '2 → 1', tone: 'blue' },
              { label: 'rest gives', value: '4 → 3 → 5', tone: 'orange' },
              { label: 'join', value: '1 → 4', tone: 'pink' },
            ],
            say: { text: 'my flipped group + the rest’s answer', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'call-one',
      label: 'Call at kid 1',
      title: 'Count two, flip two, then ask',
      tone: 'blue',
      body: [
        'First a dry run: the finger [[orange|node]] steps k times from head. It passes 1 and 2 and lands on 3, so the group is full.',
        'Then the flip. previous starts at **nil**, so kid 1 points at nobody for a moment. After two turns, previous is the new front (2) and current is 3.',
      ],
      note: 'Unlike the main way, 1 → nil is only for now: the join on the way back fixes it.',
      scene: pick({
        ...zig,
        headline: 'Call at kid 1: count, then flip',
        frames: [
          {
            hint: 'Count: node passes 1 and 2 and lands on 3. Two kids found — a full group.',
            nodes: { '1': 'frontier', '2': 'frontier' },
            tones: groupOne,
            tags: { '1': 'head', '3': 'node' },
            edges: [old('1', '2'), old('2', '3'), old('3', '4'), old('4', '5')],
            strip: { label: 'stack', items: ['at 1'] },
            board: [
              { label: 'count', value: '2 of 2', tone: 'teal' },
              { label: 'node', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Flip kid 1: previous is nil, so 1.Next = nil. Now previous = 1, current = 2.',
            nodes: { '1': 'visited', '2': 'current' },
            tones: groupOne,
            tags: { '1': 'prev', '2': 'cur', '3': 'node' },
            edges: [gone('1', '2'), old('2', '3'), old('3', '4'), old('4', '5')],
            strip: { label: 'stack', items: ['at 1'] },
            board: [
              { label: 'set', value: '1 → nil', tone: 'pink' },
              { label: 'previous', value: '1', tone: 'purple' },
              { label: 'current', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Flip kid 2: 2.Next = 1. Now previous = 2 (the new front) and current = 3.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tones: groupOne,
            tags: { '2': 'prev', '3': 'cur' },
            edges: [set('2', '1'), gone('2', '3'), old('3', '4'), old('4', '5')],
            strip: { label: 'stack', items: ['at 1'] },
            board: [
              { label: 'set', value: '2 → 1', tone: 'pink' },
              { label: 'previous', value: '2', tone: 'purple' },
              { label: 'current', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Group done: 2 → 1. Kid 1 still needs a Next, so this call asks a call at kid 3.',
            nodes: { '1': 'current', '2': 'done' },
            tones: groupOne,
            tags: { '1': 'head', '2': 'prev', '3': 'node' },
            edges: [kept('2', '1'), old('3', '4'), old('4', '5')],
            strip: { label: 'stack', items: ['at 1', 'at 3'] },
            board: [{ label: 'waits for', value: '1.Next = ?', tone: 'purple' }],
            say: { text: 'the call at kid 1 waits', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'call-two',
      label: 'Call at kid 3',
      title: 'Same moves for kids 3 and 4',
      tone: 'green',
      body: [
        'The new call starts at kid 3. Count: node passes 3 and 4 and lands on [[orange|5]] — another full group.',
        'Flip: 3 points at nobody, then 4 points at 3. previous = 4 is this group’s new front. Then it asks about kid 5.',
      ],
      note: 'The first call is still waiting on the stack, and kid 1 still points at nobody.',
      scene: pick({
        ...zig,
        headline: 'Call at kid 3: count, then flip',
        frames: [
          {
            hint: 'Count from kid 3: node passes 3 and 4 and lands on 5. A full group again.',
            nodes: { '3': 'frontier', '4': 'frontier' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '3': 'head', '5': 'node' },
            edges: [kept('2', '1'), old('3', '4'), old('4', '5')],
            strip: { label: 'stack', items: ['at 1', 'at 3'] },
            board: [
              { label: 'count', value: '2 of 2', tone: 'teal' },
              { label: 'node', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: 'Flip kid 3: 3.Next = nil. Now previous = 3, current = 4.',
            nodes: { '3': 'visited', '4': 'current' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '3': 'prev', '4': 'cur', '5': 'node' },
            edges: [kept('2', '1'), gone('3', '4'), old('4', '5')],
            strip: { label: 'stack', items: ['at 1', 'at 3'] },
            board: [
              { label: 'set', value: '3 → nil', tone: 'pink' },
              { label: 'previous', value: '3', tone: 'purple' },
              { label: 'current', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'Flip kid 4: 4.Next = 3. Now previous = 4, current = 5.',
            nodes: { '3': 'visited', '4': 'visited', '5': 'current' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '4': 'prev', '5': 'cur' },
            edges: [kept('2', '1'), set('4', '3'), gone('4', '5')],
            strip: { label: 'stack', items: ['at 1', 'at 3'] },
            board: [
              { label: 'set', value: '4 → 3', tone: 'pink' },
              { label: 'previous', value: '4', tone: 'purple' },
              { label: 'current', value: '5', tone: 'blue' },
            ],
          },
          {
            hint: 'Group done: 4 → 3. Kid 3 needs a Next too, so this call asks a call at kid 5.',
            nodes: { '3': 'current', '4': 'done' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '3': 'head', '4': 'prev', '5': 'node' },
            edges: [kept('2', '1'), kept('4', '3')],
            strip: { label: 'stack', items: ['at 1', 'at 3', 'at 5'] },
            board: [{ label: 'waits for', value: '3.Next = ?', tone: 'purple' }],
            say: { text: 'two calls wait now', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'joins',
      label: 'Tail, then joins',
      title: 'A short tail, then the joins',
      tone: 'purple',
      body: [
        'The call at kid 5 counts: 5, then nil. Only one kid, not two — so it returns kid 5 [[purple|untouched]].',
        'Now the waiting calls finish, newest first. Each sets head.Next to the answer it got, and hands back its own new front, previous.',
      ],
      note: 'Pink = the join set in this move. Every node is counted once and flipped at most once.',
      scene: pick({
        ...zig,
        headline: 'Answers travel back up the stack',
        frames: [
          {
            hint: 'Call at 5: node passes 5, then hits nil. Fewer than 2 kids: return kid 5 as it is.',
            nodes: { '5': 'current' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '5': 'head' },
            edges: [kept('2', '1'), kept('4', '3')],
            strip: { label: 'stack', items: ['at 1', 'at 3', 'at 5'] },
            board: [
              { label: 'count', value: '1 of 2', tone: 'red' },
              { label: 'returns', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Back at kid 3: 3.Next = 5, the answer. It returns previous, kid 4: its group’s front.',
            nodes: { '3': 'current', '4': 'done', '5': 'done' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '3': 'head', '4': 'prev' },
            edges: [kept('2', '1'), kept('4', '3'), set('3', '5')],
            strip: { label: 'stack', items: ['at 1', 'at 3'] },
            board: [
              { label: 'set', value: '3 → 5', tone: 'pink' },
              { label: 'returns', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'Back at kid 1: 1.Next = 4. It returns previous, kid 2: the front of the whole line.',
            nodes: { '1': 'current', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '1': 'head', '2': 'prev' },
            edges: [kept('2', '1'), set('1', '4'), kept('4', '3'), kept('3', '5')],
            strip: { label: 'stack', items: ['at 1'] },
            board: [
              { label: 'set', value: '1 → 4', tone: 'pink' },
              { label: 'returns', value: '2', tone: 'green' },
            ],
            say: { text: 'every call hands back its new front', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the line from kid 2',
      tone: 'pink',
      body: [
        'The first call hands back kid 2. Follow the arrows: [[pink|2 → 1 → 4 → 3 → 5]].',
        'Both full pairs turned around, the lonely 5 stayed last, every node kept its own number — and no hook was needed.',
      ],
      note: 'Answer: 2 → 1 → 4 → 3 → 5. Three calls were open at the deepest point.',
      scene: pick({
        ...zig,
        headline: '2 → 1 → 4 → 3 → 5',
        frames: [
          {
            hint: 'The zigzag of green arrows is the new line.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tones: { ...groupOne, ...groupTwo },
            tags: { '2': 'head' },
            edges: [kept('2', '1'), kept('1', '4'), kept('4', '3'), kept('3', '5')],
            board: [
              { label: 'return', value: '2', tone: 'pink' },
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
        'Each call is one group: the first loop counts k with node, the second flips the group, and the last two lines join it to the rest’s answer.',
      ],
      note: 'The flip happens on the way down; the joins happen on the way back up.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc reverseKGroup(head *ListNode, k int) *ListNode {\n\tif head == nil || k <= 1 {\n\t\treturn head\n\t}\n\tnode := head\n\tfor count := 0; count < k; count++ {\n\t\tif node == nil {\n\t\t\treturn head\n\t\t}\n\t\tnode = node.Next\n\t}\n\tvar previous *ListNode\n\tcurrent := head\n\tfor count := 0; count < k; count++ {\n\t\tnext := current.Next\n\t\tcurrent.Next = previous\n\t\tprevious = current\n\t\tcurrent = next\n\t}\n\thead.Next = reverseKGroup(node, k)\n\treturn previous\n}',
        notes: [
          {
            match: 'if head == nil || k <= 1',
            note: 'nothing to flip: hand it back',
            tone: 'red',
            role: 'guard',
            why: 'With no list, or groups of 1, nothing changes.',
          },
          {
            match: 'return head',
            note: 'the list as it was',
            tone: 'red',
            role: 'guard',
            why: 'Nothing to flip, so head is the answer; the example has links and k = 2, so it goes on.',
          },
          {
            match: 'node := head',
            note: 'a dry-run finger for counting',
            tone: 'orange',
            role: 'setup',
            why: 'Counts ahead without changing anything, so a short group is left alone.',
          },
          {
            match: 'for count := 0; count < k',
            note: 'step k times',
            tone: 'orange',
            role: 'loop',
            why: 'Checks that k links exist before any arrow turns.',
          },
          {
            match: 'if node == nil',
            note: 'fewer than k left: return untouched',
            tone: 'red',
            role: 'guard',
            why: '5 is alone with k = 2, so it stays as it is.',
          },
          {
            match: 'return head',
            note: 'short group stays as is',
            tone: 'red',
            role: 'guard',
            why: 'The call at 5 hands back 5 unflipped, which becomes 3’s next.',
          },
          {
            match: 'node = node.Next',
            note: 'one link on',
            tone: 'orange',
            role: 'move',
            why: 'After k steps, node is the first link of the next group: 3.',
          },
          {
            match: 'var previous *ListNode',
            note: 'previous starts at nil',
            tone: 'purple',
            role: 'setup',
            why: 'The group’s first link will point at nil for now; the recursion fills in its real next.',
          },
          {
            match: 'current := head',
            note: 'start flipping at the front',
            tone: 'pink',
            role: 'setup',
            why: 'current walks the group, turning each arrow.',
          },
          {
            match: 'for count := 0; count < k',
            note: 'flip k arrows',
            tone: 'pink',
            role: 'loop',
            why: 'Exactly the k links counted above.',
          },
          {
            match: 'next := current.Next',
            note: 'save the next link',
            tone: 'pink',
            role: 'setup',
            why: 'Saved first, because current’s arrow is about to turn.',
          },
          {
            match: 'current.Next = previous',
            note: 'turn one arrow inside the group',
            tone: 'pink',
            role: 'move',
            why: '2 now points back at 1.',
          },
          {
            match: 'previous = current',
            note: 'previous moves up',
            tone: 'pink',
            role: 'move',
            why: 'The link just turned is the new front of the group.',
          },
          {
            match: 'current = next',
            note: 'on to the saved link',
            tone: 'pink',
            role: 'move',
            why: 'Carries on with the group, using the saved arrow.',
          },
          {
            match: 'head.Next = reverseKGroup(node, k)',
            note: 'old front joins the rest’s answer',
            tone: 'green',
            role: 'recurse',
            why: 'The call stack replaces a dummy hook: 1 gets the answer for 3 → 4 → 5, which is 4.',
          },
          {
            match: 'return previous',
            note: 'hand back this group’s new front',
            tone: 'blue',
            role: 'result',
            why: '2 is now this group’s front.',
          },
        ],
        cost: {
          time: 'each node counted once, flipped at most once → O(n)',
          space: 'one waiting call per group → O(n/k) stack',
        },
      },
    },
  ],
};

export default spec;
