import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: values 7 → 13 → 11 → 10, random = [2, 0, ∅, 1]
 *   (7 → 11, 13 → 7, 11 → nil, 10 → 13).
 * Instrumented catalog solution:
 *   weave:    7 → 7' → 13 · 13 → 13' → 11 · 11 → 11' → 10 · 10 → 10' → nil
 *             chain 7 7' 13 13' 11 11' 10 10'
 *   randoms:  7'.random = 7.random.next = 11' · 13'.random = 7' · 11 has nil → skip
 *             · 10'.random = 13'
 *   unweave:  tail 7', 7 → 13 · tail 13', 13 → 11 · tail 11', 11 → 10 · tail 10', 10 → nil
 *             (each copy's next is fixed one turn later, when tail.Next = cur.Next)
 *   result:   originals 7 13 11 10 with randoms 11 7 nil 13 (unchanged);
 *             copies 7' → 13' → 11' → 10', randoms 11' 7' nil 13'.
 *
 * Layout: originals zig-zag on top, copies zig-zag below, so no arrow passes
 * through a node. Solid arrows are next, dashed ones are random. Every arrow
 * is hidden and drawn per frame (the `drawn` helper declares a scene's arrows).
 */

const nodes: GraphScene['nodes'] = [
  { id: '7', x: 0, y: 0 },
  { id: '13', x: 28, y: 26 },
  { id: '11', x: 56, y: 0 },
  { id: '10', x: 84, y: 26 },
  { id: "7'", x: 14, y: 62 },
  { id: "13'", x: 42, y: 88 },
  { id: "11'", x: 70, y: 62 },
  { id: "10'", x: 98, y: 88 },
];

/** Every arrow is hidden until a frame draws it, so a scene declares exactly the arrows its frames use. */
function drawn(headline: string, frames: GraphFrame[]): GraphScene {
  const keys = new Set<string>();
  const edges: GraphScene['edges'] = [];
  for (const frame of frames) {
    for (const mark of frame.edges ?? []) {
      const key = `${mark.from}>${mark.to}`;
      if (keys.has(key)) continue;
      keys.add(key);
      edges.push({ from: mark.from, to: mark.to, hidden: true, directed: true });
    }
  }
  return { kind: 'graph', headline, nodes, edges, frames };
}

type Edges = NonNullable<GraphFrame['edges']>;
type Edge = Edges[number];
type Tone = Edge['tone'];

const next = (from: string, to: string, tone: Tone = 'ink'): Edge => ({ from, to, tone });
const rand = (from: string, to: string, tone: Tone = 'purple'): Edge => ({
  from,
  to,
  tone,
  style: 'dashed',
});
const cut = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

const origRandoms: Edges = [rand('7', '11'), rand('13', '7'), rand('10', '13')];
const origNext: Edges = [next('7', '13'), next('13', '11'), next('11', '10')];
const woven: Edges = [
  next('7', "7'"),
  next("7'", '13'),
  next('13', "13'"),
  next("13'", '11'),
  next('11', "11'"),
  next("11'", '10'),
  next('10', "10'"),
];
const copyRandoms: Edges = [rand("7'", "11'"), rand("13'", "7'"), rand("10'", "13'")];
const copies = ["7'", "13'", "11'", "10'"];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-copy-list-with-random-pointer',
  title: 'How Copy List with Random Pointer works',
  kicker: 'Copy notes with secret arrows by tucking each copy behind its original',
  steps: [
    {
      id: 'story',
      label: 'The secret arrows',
      title: 'Copy notes that carry two arrows',
      tone: 'teal',
      body: [
        'Four notes form a chain: 7 → 13 → 11 → 10. Each note also has a **secret arrow** to any note (or to nothing). 7’s secret arrow points at 11, 13’s at 7, 10’s at 13; 11 has none.',
        'Make a [[teal|brand-new set]] of four notes with the same numbers, the same chain and the same secret arrows — and no arrow may point at an old note.',
      ],
      note: 'The chain arrow is next. The secret arrow is random. A copy that shares no old node is a **deep copy**.',
      scene: {
        kind: 'story',
        headline: 'Copy the chain and every secret arrow',
        props: [
          { icon: 'scroll', label: 'Old notes', sub: '7 13 11 10', tone: 'teal', badge: '4' },
          { icon: 'chain', label: 'Chain arrows', sub: 'note → next note', tone: 'blue' },
          { icon: 'key', label: 'Secret arrows', sub: 'note → any note', tone: 'purple' },
          { icon: 'scroll', label: 'New notes', sub: 'same arrows', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 0, to: 2, tone: 'faint' },
          { from: 2, to: 3, label: 'copy', tone: 'pink', dashed: true },
        ],
        footer: 'New notes may only point at new notes.',
      },
    },
    {
      id: 'two-ways',
      label: 'Map or weave?',
      title: 'Where is the copy of note 11?',
      tone: 'blue',
      body: [
        'Copying 7 is easy, but its secret arrow points at 11 — and we need the **copy** of 11. How do we find it?',
        'One way: an address book from each old note to its copy. That book has one line per note. The trick here needs [[green|no book]]: put each copy right **behind** its original, so the copy of X is always X.next.',
      ],
      note: 'The address book is a hash map: O(n) extra memory. Weaving uses only a few fingers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a note’s copy',
        cards: [
          {
            title: 'Address book',
            lines: ['old note → its copy', 'look up the copy of 11', 'one line per note'],
            value: '4 lines',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Weave copies in',
            lines: ['7 → 7′ → 13 → 13′ …', 'copy of X is X.next', 'no book at all'],
            value: '0 lines',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The woven chain',
      title: 'Each copy sits right behind its original',
      tone: 'orange',
      body: [
        'Picture the chain with copies woven in: 7, 7′, 13, 13′, 11, 11′, 10, 10′.',
        'Now 7’s secret arrow leads to 11, and one step **next** from 11 is 11′. So the copy’s secret arrow is [[pink|7.random.next]] — found without any book.',
      ],
      note: 'Three passes: weave the copies in, set their secret arrows, then pull the two chains apart.',
      scene: drawn('Old notes on top, copies below', [
        {
          hint: 'From 7, follow the secret arrow to 11, then one next step to 11′.',
          nodes: { '7': 'current', '11': 'visited', "11'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          edges: [
            ...woven.filter((e) => !(e.from === '11' && e.to === "11'")),
            next('11', "11'", 'orange'),
            rand('7', '11', 'purple'),
            rand('13', '7', 'faint'),
            rand('10', '13', 'faint'),
            rand("7'", "11'", 'pink'),
          ],
          board: [{ label: '7′.random', value: '7.random.next = 11′', tone: 'pink' }],
        },
      ]),
    },
    {
      id: 'weave',
      label: 'Pass 1: weave',
      title: 'Tuck a copy behind every note',
      tone: 'green',
      body: [
        'Walk the old chain. For each note, make its copy pointing at the note’s old next, then point the note at its copy. Jump to the copy’s next and repeat.',
      ],
      note: 'The secret arrows of the old notes (dashed) are not touched in this pass.',
      scene: drawn('Weave each copy in behind its original', [
        {
          hint: 'Start: the old chain 7 → 13 → 11 → 10. cur is on 7.',
          hide: copies,
          nodes: { '7': 'current' },
          tags: { '7': 'cur' },
          edges: [...origNext, ...origRandoms],
        },
        {
          hint: 'Copy 7 as 7′ → 13, then point 7 at 7′. cur jumps to 13.',
          hide: ["13'", "11'", "10'"],
          nodes: { '13': 'current' },
          tones: { "7'": 'pink' },
          tags: { '13': 'cur' },
          edges: [
            cut('7', '13'),
            next('7', "7'", 'pink'),
            next("7'", '13', 'pink'),
            ...origNext.slice(1),
            ...origRandoms,
          ],
        },
        {
          hint: 'Copy 13 as 13′ → 11, then point 13 at 13′. cur jumps to 11.',
          hide: ["11'", "10'"],
          nodes: { '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink' },
          tags: { '11': 'cur' },
          edges: [
            ...woven.slice(0, 2),
            cut('13', '11'),
            next('13', "13'", 'pink'),
            next("13'", '11', 'pink'),
            origNext[2]!,
            ...origRandoms,
          ],
        },
        {
          hint: 'Copy 11 as 11′ → 10, then point 11 at 11′. cur jumps to 10.',
          hide: ["10'"],
          nodes: { '10': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink' },
          tags: { '10': 'cur' },
          edges: [
            ...woven.slice(0, 4),
            cut('11', '10'),
            next('11', "11'", 'pink'),
            next("11'", '10', 'pink'),
            ...origRandoms,
          ],
        },
        {
          hint: 'Copy 10 as 10′ → nil, then point 10 at 10′. cur jumps to nil: woven!',
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { "10'": 'end' },
          edges: [...woven.slice(0, 6), next('10', "10'", 'pink'), ...origRandoms],
          say: { text: 'chain: 7 7′ 13 13′ 11 11′ 10 10′', tone: 'green' },
        },
      ]),
    },
    {
      id: 'randoms',
      label: 'Pass 2: secret arrows',
      title: 'copy.random = cur.random.next',
      tone: 'purple',
      body: [
        'Walk the old notes again, two steps at a time (each copy sits in between). If the note has a secret arrow, follow it, take **one next step** to that note’s copy, and point the copy’s secret arrow there.',
      ],
      note: 'A note with no secret arrow (11) leaves its copy’s secret arrow empty.',
      scene: drawn('Dashed arrows are secret (random) arrows', [
        {
          hint: 'Start: the woven chain. No copy has a secret arrow yet. cur is on 7.',
          nodes: { '7': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '7': 'cur' },
          edges: [...woven, ...origRandoms],
        },
        {
          hint: '7’s secret arrow → 11, and 11.next is 11′. So 7′’s secret arrow → 11′.',
          nodes: { '7': 'current', '11': 'visited', "11'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '7': 'cur' },
          edges: [
            ...woven.filter((e) => e.from !== '11'),
            next('11', "11'", 'orange'),
            rand('7', '11', 'orange'),
            rand('13', '7'),
            rand('10', '13'),
            rand("7'", "11'", 'pink'),
          ],
          board: [{ label: '7′.random', value: '11′', tone: 'pink' }],
        },
        {
          hint: 'cur jumps to 13. Its secret arrow → 7, and 7.next is 7′. So 13′ → 7′.',
          nodes: { '13': 'current', '7': 'visited', "7'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '13': 'cur' },
          edges: [
            ...woven.filter((e) => e.from !== '7'),
            next('7', "7'", 'orange'),
            rand('7', '11'),
            rand('13', '7', 'orange'),
            rand('10', '13'),
            rand("7'", "11'"),
            rand("13'", "7'", 'pink'),
          ],
          board: [{ label: '13′.random', value: '7′', tone: 'pink' }],
        },
        {
          hint: 'cur jumps to 11. It has no secret arrow, so 11′ gets none. Skip.',
          nodes: { '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '11': 'cur' },
          edges: [...woven, ...origRandoms, rand("7'", "11'"), rand("13'", "7'")],
          board: [{ label: '11′.random', value: 'nil' }],
        },
        {
          hint: 'cur jumps to 10. Its secret arrow → 13, and 13.next is 13′. So 10′ → 13′.',
          nodes: { '10': 'current', '13': 'visited', "13'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '10': 'cur' },
          edges: [
            ...woven.filter((e) => e.from !== '13'),
            next('13', "13'", 'orange'),
            rand('7', '11'),
            rand('13', '7'),
            rand('10', '13', 'orange'),
            rand("7'", "11'"),
            rand("13'", "7'"),
            rand("10'", "13'", 'pink'),
          ],
          board: [{ label: '10′.random', value: '13′', tone: 'pink' }],
          say: { text: 'cur jumps past 10′ to nil → pass 2 done', tone: 'purple' },
        },
      ]),
    },
    {
      id: 'unweave',
      label: 'Pass 3: pull apart',
      title: 'Pull the two chains apart',
      tone: 'orange',
      body: [
        'Last walk. A finger called **tail** builds the copy chain, starting from a dummy hook. Each turn: hang cur’s copy on tail, then point cur past its copy to the next old note.',
        'Each copy still points at an old note until the **next** turn hangs the next copy on it.',
      ],
      note: 'This pass repairs the old chain too: when it ends, 7 → 13 → 11 → 10 is exactly as it was.',
      scene: drawn('Green: old chain repaired. Teal: copy chain', [
        {
          hint: 'Start: tail is on the dummy hook, cur is on 7.',
          nodes: { '7': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '7': 'cur' },
          edges: [...woven, ...origRandoms, ...copyRandoms],
          board: [{ label: 'tail', value: 'dummy', tone: 'teal' }],
        },
        {
          hint: 'Hang 7′ on the dummy; tail = 7′. Point 7 back at 13. cur = 13.',
          nodes: { '13': 'current', '7': 'done' },
          tones: { "7'": 'teal', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '13': 'cur', "7'": 'tail' },
          edges: [
            cut('7', "7'"),
            next('7', '13', 'green'),
            ...woven.slice(1),
            ...origRandoms,
            ...copyRandoms,
          ],
          board: [{ label: 'copy chain', value: "7'", tone: 'teal' }],
        },
        {
          hint: 'Hang 13′ on 7′; tail = 13′. Point 13 back at 11. cur = 11.',
          nodes: { '11': 'current', '7': 'done', '13': 'done' },
          tones: { "7'": 'teal', "13'": 'teal', "11'": 'pink', "10'": 'pink' },
          tags: { '11': 'cur', "13'": 'tail' },
          edges: [
            next('7', '13', 'green'),
            cut("7'", '13'),
            next("7'", "13'", 'teal'),
            cut('13', "13'"),
            next('13', '11', 'green'),
            ...woven.slice(3),
            ...origRandoms,
            ...copyRandoms,
          ],
          board: [{ label: 'copy chain', value: "7' 13'", tone: 'teal' }],
        },
        {
          hint: 'Hang 11′ on 13′; tail = 11′. Point 11 back at 10. cur = 10.',
          nodes: { '10': 'current', '7': 'done', '13': 'done', '11': 'done' },
          tones: { "7'": 'teal', "13'": 'teal', "11'": 'teal', "10'": 'pink' },
          tags: { '10': 'cur', "11'": 'tail' },
          edges: [
            next('7', '13', 'green'),
            next("7'", "13'", 'teal'),
            next('13', '11', 'green'),
            cut("13'", '11'),
            next("13'", "11'", 'teal'),
            cut('11', "11'"),
            next('11', '10', 'green'),
            ...woven.slice(5),
            ...origRandoms,
            ...copyRandoms,
          ],
          board: [{ label: 'copy chain', value: "7' 13' 11'", tone: 'teal' }],
        },
        {
          hint: 'Hang 10′ on 11′; tail = 10′. Point 10 at nil. cur = nil: two chains!',
          nodes: { '7': 'done', '13': 'done', '11': 'done', '10': 'done' },
          tones: { "7'": 'teal', "13'": 'teal', "11'": 'teal', "10'": 'teal' },
          tags: { "10'": 'tail' },
          edges: [
            next('7', '13', 'green'),
            next("7'", "13'", 'teal'),
            next('13', '11', 'green'),
            next("13'", "11'", 'teal'),
            next('11', '10', 'green'),
            cut("11'", '10'),
            next("11'", "10'", 'teal'),
            cut('10', "10'"),
            ...origRandoms,
            ...copyRandoms,
          ],
          board: [{ label: 'copy chain', value: "7' 13' 11' 10'", tone: 'teal' }],
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two chains, same shape',
      tone: 'pink',
      body: [
        'Return the note after the dummy: [[pink|7′]]. Its chain is 7′ → 13′ → 11′ → 10′, and the secret arrows are 7′ → 11′, 13′ → 7′, 10′ → 13′, with 11′ empty — the same pattern as the old notes.',
        'No new note points at an old one, and the old chain is back to how it started.',
      ],
      note: 'Answer: values 7 13 11 10, random indexes 2, 0, ∅, 1 — a perfect copy.',
      scene: drawn('Old notes on top, the copy below', [
        {
          hint: 'Old: 7 → 13 → 11 → 10. Copy: 7′ → 13′ → 11′ → 10′, secret arrows matching.',
          nodes: {
            "7'": 'done',
            "13'": 'done',
            "11'": 'done',
            "10'": 'done',
            '7': 'dim',
            '13': 'dim',
            '11': 'dim',
            '10': 'dim',
          },
          tones: { "7'": 'teal', "13'": 'teal', "11'": 'teal', "10'": 'teal' },
          tags: { "7'": 'head' },
          edges: [
            ...origNext.map((e) => ({ ...e, tone: 'faint' as const })),
            ...origRandoms.map((e) => ({ ...e, tone: 'faint' as const })),
            next("7'", "13'", 'teal'),
            next("13'", "11'", 'teal'),
            next("11'", "10'", 'teal'),
            ...copyRandoms.map((e) => ({ ...e, tone: 'pink' as const })),
          ],
          board: [
            { label: 'return', value: "7'", tone: 'pink' },
            { label: 'old shared', value: 'none', tone: 'green' },
          ],
        },
      ]),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Three loops, one per pass: weave the copies in, set their random arrows through cur.Random.Next, then pull the chains apart with a dummy and a tail.',
      ],
      note: 'Each pass walks the chain once, and the only extra notes are the copies themselves.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal    int\n\tNext   *Node\n\tRandom *Node\n}\n\nfunc copyRandomList(head *Node) *Node {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tcur := head\n\tfor cur != nil {\n\t\tclone := &Node{Val: cur.Val, Next: cur.Next}\n\t\tcur.Next = clone\n\t\tcur = clone.Next\n\t}\n\tcur = head\n\tfor cur != nil {\n\t\tif cur.Random != nil {\n\t\t\tcur.Next.Random = cur.Random.Next\n\t\t}\n\t\tcur = cur.Next.Next\n\t}\n\tdummy := &Node{}\n\ttail := dummy\n\tcur = head\n\tfor cur != nil {\n\t\ttail.Next = cur.Next\n\t\ttail = tail.Next\n\t\tcur.Next = cur.Next.Next\n\t\tcur = cur.Next\n\t}\n\treturn dummy.Next\n}\n',
        notes: [
          {
            match: 'Random *Node',
            note: 'the secret arrow',
            tone: 'purple',
            role: 'setup',
            why: "It may point at any note or at nothing, which is why we can't just copy the chain front to back.",
          },
          {
            match: 'if head == nil {',
            note: 'no notes → nothing to copy',
            tone: 'red',
            role: 'guard',
            why: "An empty chain's copy is empty too, and the three walks below assume a first note exists.",
          },
          {
            match: 'return nil',
            note: 'an empty copy',
            tone: 'red',
            role: 'result',
            why: 'Nothing to build.',
          },
          {
            match: 'cur := head',
            note: 'start the weave at 7',
            tone: 'green',
            role: 'setup',
            why: 'The first pass walks the old chain from the front.',
          },
          {
            match: 'for cur != nil {',
            note: 'weave: visit every old note',
            tone: 'green',
            role: 'loop',
            why: 'Every note needs a copy tucked right behind it.',
          },
          {
            match: 'clone := &Node{Val: cur.Val, Next: cur.Next}',
            note: 'copy points at the old next',
            tone: 'pink',
            role: 'setup',
            why: "The copy takes over the note's old next, so the chain stays connected: 7 → 7′ → 13.",
          },
          {
            match: 'cur.Next = clone',
            note: 'tuck the copy behind its note',
            tone: 'pink',
            role: 'move',
            why: 'Now every copy is exactly one next step from its original, which replaces an address book.',
          },
          {
            match: 'cur = clone.Next',
            note: 'jump to the next old note',
            tone: 'green',
            role: 'move',
            why: 'Hops over the copy just made to the next original.',
          },
          {
            match: 'cur = head',
            note: 'back to 7 for the arrows pass',
            tone: 'purple',
            role: 'setup',
            why: 'Second pass: all copies exist now, so their secret arrows can be pointed.',
          },
          {
            match: 'for cur != nil {',
            note: 'randoms: every old note',
            tone: 'purple',
            role: 'loop',
            why: 'Each original tells its copy where its secret arrow should go.',
          },
          {
            match: 'if cur.Random != nil {',
            note: 'no secret arrow? skip',
            tone: 'yellow',
            role: 'guard',
            why: '11 has no secret arrow, and nil has no next to follow.',
          },
          {
            match: 'cur.Next.Random = cur.Random.Next',
            note: 'copy.random = cur.random.next',
            tone: 'purple',
            role: 'store',
            why: "7's arrow goes to 11, and one next step from 11 is 11′, so 7′ points at 11′.",
          },
          {
            match: 'cur = cur.Next.Next',
            note: 'hop over the copy',
            tone: 'green',
            role: 'move',
            why: 'Copies sit in between, so the next original is two steps on.',
          },
          {
            match: 'dummy := &Node{}',
            note: 'the hook the copy chain hangs on',
            tone: 'teal',
            role: 'setup',
            why: 'With a dummy, the first copy is hung like every other one.',
          },
          {
            match: 'tail := dummy',
            note: 'tail: end of the copy chain',
            tone: 'teal',
            role: 'setup',
            why: 'Each copy is hung after tail.',
          },
          {
            match: 'cur = head',
            note: 'back to 7 to unweave',
            tone: 'green',
            role: 'setup',
            why: 'Third pass pulls the two chains apart.',
          },
          {
            match: 'for cur != nil {',
            note: 'unweave: every old note',
            tone: 'orange',
            role: 'loop',
            why: 'Each turn takes one copy out of the mixed chain.',
          },
          {
            match: 'tail.Next = cur.Next',
            note: 'hang cur’s copy on tail',
            tone: 'teal',
            role: 'move',
            why: 'The copy right behind cur joins the copy chain.',
          },
          {
            match: 'tail = tail.Next',
            note: 'tail moves to that copy',
            tone: 'teal',
            role: 'move',
            why: 'Its next is fixed one turn later, when the following copy is hung on it.',
          },
          {
            match: 'cur.Next = cur.Next.Next',
            note: 'repair the old chain',
            tone: 'green',
            role: 'move',
            why: 'The original must point past its copy again, so the old chain is left as it was.',
          },
          {
            match: 'cur = cur.Next',
            note: 'on to the next old note',
            tone: 'green',
            role: 'move',
            why: 'cur.Next is the next original now that the copy is skipped.',
          },
          {
            match: 'return dummy.Next',
            note: 'the head of the copy',
            tone: 'pink',
            role: 'result',
            why: '7′ starts the new chain 7′ → 13′ → 11′ → 10′.',
          },
        ],
        cost: {
          time: 'three walks of the chain → O(n)',
          space: 'no address book: O(1) beyond the copies',
        },
      },
    },
  ],
};

export default spec;
