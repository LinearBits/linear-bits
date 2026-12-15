import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 1 → 2 → 3 → 4 → 5 → nil  →  5 → 4 → 3 → 2 → 1 → nil (same as the reference).
 * Instrumented trace of the recursive tail reversal:
 *   down:  reverseList(1) › (2) › (3) › (4) › (5); 5.Next is nil → return note 5
 *   back in (4): 5.Next = 4, 4.Next = nil   → 1→2 2→3 3→4 4→nil 5→4
 *   back in (3): 4.Next = 3, 3.Next = nil   → 1→2 2→3 3→nil 4→3 5→4
 *   back in (2): 3.Next = 2, 2.Next = nil   → 1→2 2→nil 3→2 4→3 5→4
 *   back in (1): 2.Next = 1, 1.Next = nil   → 1→nil 2→1 3→2 4→3 5→4 → return 5
 * Without head.Next = nil the same run ends with 1→2 and 2→1: reading from 5 gives
 * 5 4 3 2 1 2 1 2 … forever (checked by running that variant too).
 * A rubbed-out arrow (head.Next = nil) is drawn crossed out, with no new arrow.
 */

const row: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 4, y: 45 },
    { id: '2', x: 22, y: 45 },
    { id: '3', x: 40, y: 45 },
    { id: '4', x: 58, y: 45 },
    { id: '5', x: 76, y: 45 },
    { id: 'R', x: 94, y: 45 },
  ],
  edges: [
    { from: '1', to: '2', hidden: true },
    { from: '2', to: '3', hidden: true },
    { from: '3', to: '4', hidden: true },
    { from: '4', to: '5', hidden: true },
    { from: '5', to: 'R', hidden: true },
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
type Edge = Edges[number];

const nils = { R: 'nil' };
/** An arrow still pointing onward. */
const ahead = (from: string, to: string): Edge => ({ from, to, tone: 'ink' });
/** An arrow followed on the way down. */
const asked = (from: string, to: string): Edge => ({ from, to, tone: 'orange' });
/** An arrow already rewritten to point back. */
const flipped = (from: string, to: string): Edge => ({ from, to, tone: 'green' });
/** The arrow rewritten in this call. */
const fresh = (from: string, to: string): Edge => ({ from, to, tone: 'pink' });
/** The arrow this call rubs out or overwrites. */
const broken = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

const spec: ScribbleSpec = {
  itemId: 'reverse-linked-list',
  solution: {
    approachId: 'recursive-tail-reversal',
    label: 'Recursive tail reversal',
    file: 'variants/recursive-tail-reversal.go',
  },
  title: 'Reverse Linked List, tail first',
  kicker: 'Follow the clues to the last note, then rewrite each arrow on the way back',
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
        footer: 'This time: run to note 5 first, then fix arrows coming back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One pencil walk, or a relay of calls?',
      tone: 'blue',
      body: [
        'The main way keeps three fingers — prev, curr and next — and flips one arrow per step while walking from note 1 to note 5.',
        'This way is a relay: each note asks the next one to reverse **everything after it**, all the way to note 5. Then, as the answers come back, each note gets the note after it to [[green|point back]] at it.',
      ],
      note: 'Same five arrows rewritten, same O(n) time. But the relay keeps one call waiting per note: O(n) memory instead of O(1).',
      scene: {
        kind: 'cards',
        headline: 'Same flips, different bookkeeping',
        cards: [
          {
            title: 'Three fingers',
            lines: ['save next, flip, step', 'walk from note 1 to 5', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Relay of calls',
            lines: ['ask down to note 5', 'flip arrows coming back', 'one waiting call per note'],
            value: 'O(n) stack',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the relay.',
      },
    },
    {
      id: 'idea',
      label: 'The note after me',
      title: 'The note after me is the new end',
      tone: 'orange',
      body: [
        'Note 1 asks: “reverse notes 2 to 5.” When that comes back, the hunt reads [[green|5 → 4 → 3 → 2]] and stops at note 2. And note 1’s arrow **still** points at note 2.',
        'So note 1 writes on note 2: “next is note 1” (head.Next.Next = head), then rubs out its own arrow (head.Next = nil). The reversed hunt is one note longer.',
      ],
      note: 'Every call does exactly this, from note 4 back to note 1.',
      scene: pick({
        ...row,
        headline: 'Notes 2–5 are already reversed',
        frames: [
          {
            hint: 'After reverseList(2): 5 → 4 → 3 → 2, and note 1 still points at note 2.',
            labels: nils,
            nodes: { '1': 'current', R: 'dim' },
            tags: { '1': 'head', '5': 'new' },
            edges: [flipped('5', '4'), flipped('4', '3'), flipped('3', '2'), asked('1', '2')],
            board: [
              { label: 'head', value: 'note 1', tone: 'orange' },
              { label: 'head.Next', value: 'note 2', tone: 'blue' },
            ],
          },
          {
            hint: 'head.Next.Next = head: note 2 now points at note 1. Then note 1 rubs out its arrow.',
            labels: nils,
            nodes: { '1': 'current', R: 'dim' },
            tags: { '1': 'head', '5': 'new' },
            edges: [
              flipped('5', '4'),
              flipped('4', '3'),
              flipped('3', '2'),
              fresh('2', '1'),
              broken('1', '2'),
            ],
            board: [
              { label: 'set', value: '2.Next = 1', tone: 'pink' },
              { label: 'rub out', value: '1.Next = nil', tone: 'red' },
            ],
            say: { text: 'one note longer, still ending in nil', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'dive',
      label: 'Run to the end',
      title: 'Ask, ask, ask… until note 5',
      tone: 'blue',
      body: [
        'reverseList(1) cannot finish until reverseList(2) answers, and so on. The [[purple|stack]] holds the calls still waiting, newest on the right.',
        'Note 5 points at nil, so reverseList(5) answers at once: note 5 itself is the new start.',
      ],
      note: 'Orange arrows were followed to make each call. Nothing is rewritten on the way down.',
      scene: pick({
        ...row,
        headline: 'Each call waits for the next note',
        frames: [
          {
            hint: 'reverseList(1): note 1 has a next note, so it asks reverseList(2) and waits.',
            labels: nils,
            nodes: { '1': 'current' },
            tags: { '1': 'head' },
            edges: [
              asked('1', '2'),
              ahead('2', '3'),
              ahead('3', '4'),
              ahead('4', '5'),
              ahead('5', 'R'),
            ],
            strip: { label: 'stack', items: ['1'] },
          },
          {
            hint: 'reverseList(2) has a next note too: it asks reverseList(3).',
            labels: nils,
            nodes: { '1': 'visited', '2': 'current' },
            tags: { '2': 'head' },
            edges: [
              asked('1', '2'),
              asked('2', '3'),
              ahead('3', '4'),
              ahead('4', '5'),
              ahead('5', 'R'),
            ],
            strip: { label: 'stack', items: ['1', '2'] },
          },
          {
            hint: 'reverseList(3) asks reverseList(4).',
            labels: nils,
            nodes: { '1': 'visited', '2': 'visited', '3': 'current' },
            tags: { '3': 'head' },
            edges: [
              asked('1', '2'),
              asked('2', '3'),
              asked('3', '4'),
              ahead('4', '5'),
              ahead('5', 'R'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3'] },
          },
          {
            hint: 'reverseList(4) asks reverseList(5).',
            labels: nils,
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'current' },
            tags: { '4': 'head' },
            edges: [
              asked('1', '2'),
              asked('2', '3'),
              asked('3', '4'),
              asked('4', '5'),
              ahead('5', 'R'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
          },
          {
            hint: 'reverseList(5): its next is nil, so note 5 is the tail. It returns itself.',
            labels: nils,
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
              ahead('5', 'R'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4', '5'] },
            board: [{ label: 'returns', value: 'note 5', tone: 'pink' }],
            say: { text: 'five calls waiting, no arrow rewritten', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'unwind',
      label: 'Fix arrows coming back',
      title: 'Each call rewrites one arrow',
      tone: 'green',
      body: [
        'The calls finish newest first. Each one makes the note after it [[pink|point back]] at its own note, then rubs out its own arrow.',
        'And each passes the same answer, note 5, back to the call before it.',
      ],
      note: 'Pink = rewritten in this call. Crossed = rubbed out or replaced.',
      scene: pick({
        ...row,
        headline: 'Reversed on the right, onward on the left',
        frames: [
          {
            hint: 'Back in reverseList(4): 5.Next = 4, then 4.Next = nil. Pass note 5 back.',
            labels: nils,
            nodes: { '4': 'current', '5': 'done', R: 'dim' },
            tags: { '4': 'head', '5': 'new' },
            edges: [
              ahead('1', '2'),
              ahead('2', '3'),
              ahead('3', '4'),
              broken('4', '5'),
              fresh('5', '4'),
              broken('5', 'R'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3', '4'] },
            board: [
              { label: 'set', value: '5 → 4', tone: 'pink' },
              { label: 'rub out', value: '4 → nil', tone: 'red' },
              { label: 'returns', value: 'note 5', tone: 'green' },
            ],
          },
          {
            hint: 'Back in reverseList(3): 4.Next = 3, then 3.Next = nil.',
            labels: nils,
            nodes: { '3': 'current', '4': 'done', '5': 'done', R: 'dim' },
            tags: { '3': 'head', '5': 'new' },
            edges: [
              ahead('1', '2'),
              ahead('2', '3'),
              broken('3', '4'),
              fresh('4', '3'),
              flipped('5', '4'),
            ],
            strip: { label: 'stack', items: ['1', '2', '3'] },
            board: [
              { label: 'set', value: '4 → 3', tone: 'pink' },
              { label: 'rub out', value: '3 → nil', tone: 'red' },
              { label: 'returns', value: 'note 5', tone: 'green' },
            ],
          },
          {
            hint: 'Back in reverseList(2): 3.Next = 2, then 2.Next = nil.',
            labels: nils,
            nodes: { '2': 'current', '3': 'done', '4': 'done', '5': 'done', R: 'dim' },
            tags: { '2': 'head', '5': 'new' },
            edges: [
              ahead('1', '2'),
              broken('2', '3'),
              fresh('3', '2'),
              flipped('4', '3'),
              flipped('5', '4'),
            ],
            strip: { label: 'stack', items: ['1', '2'] },
            board: [
              { label: 'set', value: '3 → 2', tone: 'pink' },
              { label: 'rub out', value: '2 → nil', tone: 'red' },
              { label: 'returns', value: 'note 5', tone: 'green' },
            ],
          },
          {
            hint: 'Back in reverseList(1): 2.Next = 1, then 1.Next = nil. Note 1 is the new end.',
            labels: nils,
            nodes: { '1': 'current', '2': 'done', '3': 'done', '4': 'done', '5': 'done', R: 'dim' },
            tags: { '1': 'head', '5': 'new' },
            edges: [
              broken('1', '2'),
              fresh('2', '1'),
              flipped('3', '2'),
              flipped('4', '3'),
              flipped('5', '4'),
            ],
            strip: { label: 'stack', items: ['1'] },
            board: [
              { label: 'set', value: '2 → 1', tone: 'pink' },
              { label: 'rub out', value: '1 → nil', tone: 'red' },
              { label: 'returns', value: 'note 5', tone: 'green' },
            ],
            say: { text: 'the first call is the last to finish', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'why-rub-out',
      label: 'Why rub it out?',
      title: 'Skip the rub-out and the hunt loops',
      tone: 'red',
      body: [
        'head.Next = nil looks like wasted work: for notes 2 to 4, the very next call back rewrites that arrow anyway.',
        'But note 1 has no call before it. Skip the rub-out and note 1 keeps pointing at note 2 while note 2 points at note 1 — the hunt [[red|goes round forever]]: 5, 4, 3, 2, 1, 2, 1, 2…',
      ],
      note: 'The rub-out on note 1 is the one that sticks: it makes the old first note the new end.',
      scene: pick({
        ...row,
        headline: 'The last arrow note 1 holds',
        frames: [
          {
            hint: 'Without head.Next = nil: 2 → 1 and 1 → 2. The hunt bounces between them.',
            labels: nils,
            nodes: { '1': 'current', '2': 'current', R: 'dim' },
            edges: [
              { from: '1', to: '2', tone: 'red', style: 'bold' },
              { from: '2', to: '1', tone: 'red', style: 'bold' },
              flipped('3', '2'),
              flipped('4', '3'),
              flipped('5', '4'),
            ],
            board: [{ label: 'reads', value: '5 4 3 2 1 2 1 2 …', tone: 'red' }],
            say: { text: 'a loop: the hunt never ends', tone: 'red' },
          },
          {
            hint: 'With it: note 1’s arrow is rubbed out, so the hunt stops at note 1.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', R: 'dim' },
            edges: [
              broken('1', '2'),
              flipped('2', '1'),
              flipped('3', '2'),
              flipped('4', '3'),
              flipped('5', '4'),
            ],
            board: [{ label: 'reads', value: '5 4 3 2 1, end', tone: 'green' }],
            say: { text: 'note 1 now says “the end”', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Note 5 comes back as the start',
      tone: 'pink',
      body: [
        'The first call hands back what every call passed up: [[purple|note 5]], the old last note. Follow the arrows from there: 5, 4, 3, 2, 1, then nil.',
        'Same five notes, every arrow turned around — and no loop.',
      ],
      note: 'An empty list, or a list of one note, is handed back as it is by the first if.',
      scene: pick({
        ...row,
        headline: 'Read the hunt from the new start',
        frames: [
          {
            hint: 'From 5: 5 → 4 → 3 → 2 → 1 → nil.',
            labels: nils,
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'current', R: 'dim' },
            tags: { '5': 'head' },
            edges: [flipped('2', '1'), flipped('3', '2'), flipped('4', '3'), flipped('5', '4')],
            board: [
              { label: 'return', value: 'newHead = 5', tone: 'pink' },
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
        'The if is note 5 answering at once. The call on head.Next is the run to the end; the two lines after it rewrite one arrow and rub out another on the way back.',
      ],
      note: 'Each call rewrites one arrow and rubs out one, but all n calls are waiting at the deepest point.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc reverseList(head *ListNode) *ListNode {\n\tif head == nil || head.Next == nil {\n\t\treturn head\n\t}\n\tnewHead := reverseList(head.Next)\n\thead.Next.Next = head\n\thead.Next = nil\n\treturn newHead\n}',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'each note knows only the next one',
            tone: 'teal',
            role: 'setup',
            why: 'Each note only knows the next, so turning arrows must happen on the way back from the end.',
          },
          {
            match: 'if head == nil || head.Next == nil',
            note: 'no note, or the last note: as it is',
            tone: 'red',
            role: 'guard',
            why: 'One note or none is already reversed, and note 5 stops the calls going deeper.',
          },
          {
            match: 'return head',
            note: 'the tail is the new start',
            tone: 'green',
            role: 'result',
            why: 'Note 5 starts the reversed list.',
          },
          {
            match: 'newHead := reverseList(head.Next)',
            note: 'reverse everything after me first',
            tone: 'purple',
            role: 'recurse',
            why: 'Each waiting call sits on the call stack, using memory the loop way doesn’t need.',
          },
          {
            match: 'head.Next.Next = head',
            note: 'the note after me points back at me',
            tone: 'pink',
            role: 'move',
            why: 'After the call, 4 → 3 is set through head.Next, which still points at note 4.',
          },
          {
            match: 'head.Next = nil',
            note: 'rub out my arrow: no loop',
            tone: 'red',
            role: 'move',
            why: 'Without this, notes 1 and 2 would point at each other forever.',
          },
          {
            match: 'return newHead',
            note: 'pass the new start back up',
            tone: 'green',
            role: 'result',
            why: 'Every call passes note 5 back up.',
          },
        ],
        cost: {
          time: 'one rewrite per note → O(n)',
          space: 'one waiting call per note → O(n) stack',
        },
      },
    },
  ],
};

export default spec;
