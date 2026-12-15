import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → 5 → returns 5 → 4 → 3 → 2 → 1 (same as the reference).
 * Instrumented trace of the recursion:
 *   down:  reverse(1) asks reverse(2) asks reverse(3) asks reverse(4) asks reverse(5)
 *          reverse(5): 5.Next is nil → return 5 (newHead)
 *   back in reverse(4): 5.Next = 4, 4.Next = nil   (1→2 2→3 3→4 4→nil 5→4)
 *   back in reverse(3): 4.Next = 3, 3.Next = nil   (1→2 2→3 3→nil 4→3 5→4)
 *   back in reverse(2): 3.Next = 2, 2.Next = nil   (1→2 2→nil 3→2 4→3 5→4)
 *   back in reverse(1): 2.Next = 1, 1.Next = nil   (1→nil 2→1 3→2 4→3 5→4) → return 5
 * A dropped arm (head.Next = nil) is drawn as its crossed-out old arrow, with no new one.
 */

const labels = { n6: 'nil' };

const line: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 6, y: 45 },
    { id: '2', x: 24, y: 45 },
    { id: '3', x: 42, y: 45 },
    { id: '4', x: 60, y: 45 },
    { id: '5', x: 78, y: 45 },
    { id: 'n6', x: 96, y: 45 },
  ],
  edges: [
    { from: '1', to: '2', hidden: true },
    { from: '2', to: '3', hidden: true },
    { from: '3', to: '4', hidden: true },
    { from: '4', to: '5', hidden: true },
    { from: '5', to: 'n6', hidden: true },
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
/** An arm still pointing forward. */
const fwd = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'ink',
  style: 'dashed',
});
/** An arm already followed on the way down. */
const asked = (from: string, to: string): Edges[number] => ({ from, to, tone: 'orange' });
/** An arm already turned back. */
const back = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** The arm turned in this call. */
const flip = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
/** The arm this call drops or overwrites. */
const gone = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'red',
  style: 'cross',
});

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-reverse-linked-list',
  solution: {
    approachId: 'recursive-reversal',
    label: 'Recursive reversal',
    file: 'variants/recursive.go',
  },
  title: 'Reverse Linked List by recursion',
  kicker: 'Ask your way down to the last kid, then turn every arm on the way back',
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
        footer: 'This time: start from the back of the line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk forward, or start from the end?',
      tone: 'pink',
      body: [
        'The main way walks the line once with three fingers — prev, head and next — and turns one arm per step.',
        'This way first **asks** its way down the line until it reaches the last kid, who becomes the new leader. Then, as the answers come back, each kid gets the kid after it to [[green|point back]] at them, and drops its own arm.',
      ],
      note: 'Same five arms turned, same O(n) time. The price: all five calls wait at once, so memory grows with the line.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to turn the arms',
        cards: [
          {
            title: 'Three fingers',
            lines: ['walk the line once', 'turn one arm per step', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'From the end',
            lines: [
              'ask down to the last kid',
              'turn arms on the way back',
              'one waiting call per kid',
            ],
            value: 'O(n) stack',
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
      label: 'Trust the rest',
      title: 'Let the rest turn around first',
      tone: 'orange',
      body: [
        'Kid 1 says: “reverse everyone after me.” Pretend that is already done: [[green|5 → 4 → 3 → 2]]. Kid 1’s arm still points at kid 2 — the new **end** of that line.',
        'So kid 1 needs just two moves: make kid 2 point back at it (head.Next.Next = head), then drop its own arm (head.Next = nil).',
      ],
      note: 'head.Next is still kid 2, so head.Next.Next is kid 2’s arm. That is the whole trick.',
      scene: pick({
        ...line,
        headline: 'Kids 2–5 are already turned around',
        frames: [
          {
            hint: 'Pretend reverse(2) is done: 5 → 4 → 3 → 2. Kid 1 still points at kid 2.',
            labels,
            nodes: { '1': 'current', n6: 'dim' },
            tags: { '1': 'head', '5': 'new' },
            edges: [back('5', '4'), back('4', '3'), back('3', '2'), asked('1', '2')],
            board: [
              { label: 'head', value: '1', tone: 'blue' },
              { label: 'newHead', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'Two moves: kid 2 points back at kid 1, then kid 1 drops its arm.',
            labels,
            nodes: { '1': 'current', n6: 'dim' },
            tags: { '1': 'head', '5': 'new' },
            edges: [back('5', '4'), back('4', '3'), back('3', '2'), flip('2', '1'), gone('1', '2')],
            board: [
              { label: 'set', value: '2.Next = 1', tone: 'pink' },
              { label: 'clear', value: '1.Next = nil', tone: 'red' },
            ],
            say: { text: 'kid 1 is now the end; kid 5 leads', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'dive',
      label: 'Ask down the line',
      title: 'Ask, ask, ask… until the last kid',
      tone: 'blue',
      body: [
        'reverse(1) cannot finish until reverse(2) answers, and so on down the line. The [[purple|stack]] shows the calls still waiting, newest on the right.',
        'Kid 5 has nobody after it, so reverse(5) answers at once: kid 5 itself is the new leader.',
      ],
      note: 'Orange arms were followed to make each call. No arm turns on the way down.',
      scene: pick({
        ...line,
        headline: 'Every call waits for the one after',
        frames: [
          {
            hint: 'reverse(1): kid 1 has a Next, so it asks reverse(2) and waits.',
            labels,
            nodes: { '1': 'current' },
            tags: { '1': 'head' },
            edges: [asked('1', '2'), fwd('2', '3'), fwd('3', '4'), fwd('4', '5'), fwd('5', 'n6')],
            strip: { label: 'stack', items: ['1'] },
          },
          {
            hint: 'reverse(2): kid 2 has a Next too, so it asks reverse(3).',
            labels,
            nodes: { '1': 'visited', '2': 'current' },
            tags: { '2': 'head' },
            edges: [asked('1', '2'), asked('2', '3'), fwd('3', '4'), fwd('4', '5'), fwd('5', 'n6')],
            strip: { label: 'stack', items: ['1', '2'] },
          },
          {
            hint: 'reverse(3) asks reverse(4).',
            labels,
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tags: { '3': 'head' },
            edges: [
              asked('1', '2'),
              asked('2', '3'),
              asked('3', '4'),
              fwd('4', '5'),
              fwd('5', 'n6'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3'] },
          },
          {
            hint: 'reverse(4) asks reverse(5).',
            labels,
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            tags: { '4': 'head' },
            edges: [
              asked('1', '2'),
              asked('2', '3'),
              asked('3', '4'),
              asked('4', '5'),
              fwd('5', 'n6'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
          },
          {
            hint: 'reverse(5): 5.Next is nil, so kid 5 is the last. It returns itself: the new leader.',
            labels,
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'current',
            },
            tags: { '5': 'head' },
            edges: [
              asked('1', '2'),
              asked('2', '3'),
              asked('3', '4'),
              asked('4', '5'),
              fwd('5', 'n6'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4', '5'] },
            board: [{ label: 'returns', value: '5', tone: 'pink' }],
            say: { text: 'five calls open, no arm turned yet', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'unwind',
      label: 'Turn on the way back',
      title: 'Each call turns one arm back',
      tone: 'green',
      body: [
        'Now the calls finish, newest first. Back in reverse(4), head is kid 4 and head.Next is still kid 5. So [[pink|5 points back at 4]], and kid 4 drops its arm.',
        'Every call passes the same answer — kid 5 — back to the call before it.',
      ],
      note: 'Pink = the arm turned in this call. Crossed = an arm that is dropped or replaced.',
      scene: pick({
        ...line,
        headline: 'Turned on the right, forward on the left',
        frames: [
          {
            hint: 'Back in reverse(4): 5.Next = 4, then 4.Next = nil. Kid 4 points at nobody for now.',
            labels,
            nodes: { '4': 'current', '5': 'done', n6: 'dim' },
            tags: { '4': 'head', '5': 'new' },
            edges: [
              fwd('1', '2'),
              fwd('2', '3'),
              fwd('3', '4'),
              gone('4', '5'),
              flip('5', '4'),
              gone('5', 'n6'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
            board: [
              { label: 'set', value: '5 → 4', tone: 'pink' },
              { label: 'clear', value: '4 → nil', tone: 'red' },
              { label: 'returns', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Back in reverse(3): head.Next is still kid 4, so 4.Next = 3. Then 3.Next = nil.',
            labels,
            nodes: { '3': 'current', '4': 'done', '5': 'done', n6: 'dim' },
            tags: { '3': 'head', '5': 'new' },
            edges: [fwd('1', '2'), fwd('2', '3'), gone('3', '4'), flip('4', '3'), back('5', '4')],
            strip: { label: 'stack', items: ['1', '2', '3'] },
            board: [
              { label: 'set', value: '4 → 3', tone: 'pink' },
              { label: 'clear', value: '3 → nil', tone: 'red' },
              { label: 'returns', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Back in reverse(2): 3.Next = 2, then 2.Next = nil.',
            labels,
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'done', n6: 'dim' },
            tags: { '2': 'head', '5': 'new' },
            edges: [fwd('1', '2'), gone('2', '3'), flip('3', '2'), back('4', '3'), back('5', '4')],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [
              { label: 'set', value: '3 → 2', tone: 'pink' },
              { label: 'clear', value: '2 → nil', tone: 'red' },
              { label: 'returns', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Back in reverse(1): 2.Next = 1, then 1.Next = nil. Kid 1 is the new end.',
            labels,
            nodes: {
              '1': 'current',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              n6: 'dim',
            },
            tags: { '1': 'head', '5': 'new' },
            edges: [gone('1', '2'), flip('2', '1'), back('3', '2'), back('4', '3'), back('5', '4')],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'set', value: '2 → 1', tone: 'pink' },
              { label: 'clear', value: '1 → nil', tone: 'red' },
              { label: 'returns', value: '5', tone: 'green' },
            ],
            say: { text: 'the first call is the last to finish', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Kid 5 comes back as the leader',
      tone: 'pink',
      body: [
        'reverse(1) hands back what every call passed up: [[pink|kid 5]], the old last kid, now the new leader.',
        'Read from 5 along the arms: **5 → 4 → 3 → 2 → 1 → nil**. Same five kids, every arm turned.',
      ],
      note: 'Answer: the node holding 5. An empty line, or a line of one kid, comes back as it is.',
      scene: pick({
        ...line,
        headline: 'Start at 5 and follow the arms',
        frames: [
          {
            hint: 'The arms now run 5 → 4 → 3 → 2 → 1, and kid 1 points at nobody.',
            labels,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done', n6: 'dim' },
            tags: { '5': 'head' },
            edges: [back('2', '1'), back('3', '2'), back('4', '3'), back('5', '4')],
            board: [
              { label: 'return', value: 'newHead = 5', tone: 'pink' },
              { label: 'list', value: '5 4 3 2 1', tone: 'green' },
            ],
          },
        ],
      }),
    },
    {
      id: 'cost',
      label: 'How deep',
      title: 'Every kid leaves a call waiting',
      tone: 'purple',
      body: [
        'Both ways turn each arm once, so the time is the same: about n steps.',
        'The difference is memory. At the bottom of the dive, **every** call is waiting at once — one per kid. The three-finger walk only ever holds three pointers.',
      ],
      note: 'For a short line this hardly matters. For a very long one, the loop is the thriftier pick.',
      scene: {
        kind: 'growth',
        headline: 'Calls waiting at the deepest moment',
        rows: [
          { left: '5 kids', right: '5 calls waiting' },
          { left: '1,000 kids', right: '1,000 calls waiting' },
          { left: '1 million kids', right: '1,000,000 calls' },
        ],
        mood: 'worried',
        footer: 'Three fingers: always just three pointers.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The if is the last kid answering at once. The call on head.Next is the dive; the two lines after it are the two moves each call makes on the way back.',
      ],
      note: 'Each call turns one arm back and drops one; the call stack remembers which kid is waiting.',
      scene: {
        kind: 'code',
        code: 'func reverseListRecursive(head *ListNode) *ListNode {\n\tif head == nil || head.Next == nil {\n\t\treturn head\n\t}\n\tnewHead := reverseListRecursive(head.Next)\n\thead.Next.Next = head\n\thead.Next = nil\n\treturn newHead\n}\n',
        notes: [
          {
            match: 'if head == nil || head.Next == nil',
            note: 'no kid, or the last kid: answer as is',
            tone: 'red',
            role: 'guard',
            why: 'A short line is its own reverse, and kid 5 stops the calls going deeper.',
          },
          {
            match: 'return head',
            note: 'the last kid is the new leader',
            tone: 'green',
            role: 'result',
            why: 'Kid 5 is the last kid, so it becomes the leader.',
          },
          {
            match: 'newHead := reverseListRecursive(head.Next)',
            note: 'turn the rest around first',
            tone: 'purple',
            role: 'recurse',
            why: 'Trusts the call to turn 2 → 5 around first; each waiting kid sits on the call stack.',
          },
          {
            match: 'head.Next.Next = head',
            note: 'the kid after me points back at me',
            tone: 'pink',
            role: 'move',
            why: 'After the call, kid 2 still points at kid 3, so 3 → 2 is set through head.Next.',
          },
          {
            match: 'head.Next = nil',
            note: 'drop my own arm',
            tone: 'red',
            role: 'move',
            why: 'Without this, kids 1 and 2 would point at each other forever.',
          },
          {
            match: 'return newHead',
            note: 'pass the new leader back up',
            tone: 'green',
            role: 'result',
            why: 'Every call passes up kid 5 unchanged.',
          },
        ],
        cost: {
          time: 'each arm turned once → O(n)',
          space: 'one waiting call per kid → O(n) stack',
        },
      },
    },
  ],
};

export default spec;
