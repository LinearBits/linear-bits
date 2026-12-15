import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: values 7 → 13 → 11 → 10, random = [2, 0, ∅, 1]
 *   (7 → 11, 13 → 7, 11 → nil, 10 → 13).
 * Instrumented identity-map solution:
 *   pass 1: clones[7] = 7' · clones[13] = 13' · clones[11] = 11' · clones[10] = 10'
 *           (bare copies: a number, no arrows; the map has 4 lines)
 *   pass 2: at 7:  7'.next  = clones[13] = 13' · 7'.random  = clones[11]  = 11'
 *           at 13: 13'.next = clones[11] = 11' · 13'.random = clones[7]   = 7'
 *           at 11: 11'.next = clones[10] = 10' · 11'.random = clones[nil] = nil
 *           at 10: 10'.next = clones[nil] = nil · 10'.random = clones[13] = 13'
 *   return clones[7] = 7' → 13' → 11' → 10', randoms 11' 7' nil 13';
 *   no copy points at an old note, and the old notes are never changed.
 *
 * Layout: originals zig-zag on top, copies zig-zag below. Solid arrows are
 * next, dashed ones random; an orange line X → X' is a line of the map (old
 * note → its copy). Every arrow is hidden and drawn per frame.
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
/** A line of the map: old note → its copy. */
const book = (id: string): Edge => ({ from: id, to: `${id}'`, tone: 'orange' });

const original: Edges = [
  next('7', '13'),
  next('13', '11'),
  next('11', '10'),
  rand('7', '11'),
  rand('13', '7'),
  rand('10', '13'),
];
const pink = { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' } as const;
const map = (...ids: string[]) => ({ label: 'map', items: ids });
const full = map('7', '13', '11', '10');

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-copy-list-with-random-pointer',
  solution: {
    approachId: 'identity-map-clone',
    label: 'Identity-map clone',
    file: 'variants/identity-map-clone.go',
  },
  title: 'Copy Random List with an address book',
  kicker: 'Make every copy first, then wire each arrow by looking its copy up',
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
        footer: 'This time: keep an address book of old note → copy.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Weave the copies in, or keep a book?',
      tone: 'pink',
      body: [
        'The main way tucks each copy right behind its original, so the copy of X is X.next — three walks and no book at all.',
        'This way is simpler to picture: keep an [[orange|address book]] from each old note to its copy. Need the copy of 11? Look 11 up.',
      ],
      note: 'Both take O(n) time. The book costs one line per note: O(n) extra memory that the weave never needs.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a note’s copy',
        cards: [
          {
            title: 'Weave copies in',
            lines: ['copy of X is X.next', 'three walks, no book', 'the main way'],
            value: 'O(1) extra',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Address book',
            lines: ['old note → its copy', 'look up the copy of 11', 'one line per note'],
            value: 'O(n) extra',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the address book.',
      },
    },
    {
      id: 'idea',
      label: 'Look it up',
      title: 'The book knows every copy',
      tone: 'orange',
      body: [
        '7’s secret arrow points at 11, so 7′’s secret arrow must point at **11’s copy**. Open the book at 11: it says [[orange|11′]].',
        'Every arrow gets copied the same way: follow the old arrow, then look the note it reaches up in the book.',
      ],
      note: 'The book is keyed by the note itself, not by its number — two notes may hold the same number.',
      scene: drawn('Orange line = a line in the book', [
        {
          hint: '7’s secret arrow → 11. The book says 11 → 11′, so 7′’s secret arrow → 11′.',
          nodes: { '7': 'current', '11': 'visited', "11'": 'frontier' },
          tones: pink,
          edges: [
            ...original.filter((e) => !(e.from === '7' && e.to === '11')),
            rand('7', '11', 'blue'),
            book('11'),
            rand("7'", "11'", 'pink'),
          ],
          strip: full,
          board: [{ label: '7′.random', value: 'book[11] = 11′', tone: 'pink' }],
        },
      ]),
    },
    {
      id: 'why-two',
      label: 'Why two passes',
      title: 'Why not wire arrows while copying?',
      tone: 'red',
      body: [
        'Copy 7 and wire it straight away? Its secret arrow needs 11′ — but 11 has not been copied yet, so the book has no line for it.',
        'So the work is split in two walks: [[green|make every copy first]], then wire the arrows. By then every lookup finds its copy.',
      ],
      note: 'In Go, looking up a missing note in the map just gives nil — a silent mistake, not a crash.',
      scene: {
        kind: 'cards',
        headline: 'At note 7, is 11′ in the book yet?',
        cards: [
          {
            title: 'Wire as you go',
            lines: ['at 7: need copy of 11', '11′ is not made yet', 'book[11] gives nil'],
            value: 'broken',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Make all first',
            lines: ['walk 1: make 4 copies', 'walk 2: wire the arrows', 'every lookup finds one'],
            value: 'works',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'pass-1',
      label: 'Pass 1: make copies',
      title: 'Make a bare copy of every note',
      tone: 'green',
      body: [
        'Walk the old chain. For each note, make a new note with the **same number and no arrows**, and write a line in the book: old note → its copy.',
      ],
      note: 'The old notes are not changed at all in this method.',
      scene: drawn('Old notes on top, copies appear below', [
        {
          hint: 'Start: four old notes, no copies, and an empty book. cur is on 7.',
          hide: ["7'", "13'", "11'", "10'"],
          nodes: { '7': 'current' },
          tags: { '7': 'cur' },
          edges: original,
          strip: map(),
        },
        {
          hint: 'Make 7′ (just the number 7) and write 7 → 7′ in the book.',
          hide: ["13'", "11'", "10'"],
          nodes: { '7': 'current' },
          tones: { "7'": 'pink' },
          tags: { '7': 'cur' },
          edges: [...original, book('7')],
          strip: map('7'),
        },
        {
          hint: 'cur moves to 13. Make 13′ and write 13 → 13′.',
          hide: ["11'", "10'"],
          nodes: { '7': 'visited', '13': 'current' },
          tones: { "7'": 'pink', "13'": 'pink' },
          tags: { '13': 'cur' },
          edges: [...original, book('7'), book('13')],
          strip: map('7', '13'),
        },
        {
          hint: 'cur moves to 11. Make 11′ and write 11 → 11′.',
          hide: ["10'"],
          nodes: { '7': 'visited', '13': 'visited', '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink' },
          tags: { '11': 'cur' },
          edges: [...original, book('7'), book('13'), book('11')],
          strip: map('7', '13', '11'),
        },
        {
          hint: 'cur moves to 10. Make 10′ and write 10 → 10′. Then cur = nil: pass 1 done.',
          nodes: { '7': 'visited', '13': 'visited', '11': 'visited', '10': 'current' },
          tones: pink,
          tags: { '10': 'cur' },
          edges: [...original, book('7'), book('13'), book('11'), book('10')],
          strip: full,
          say: { text: 'four copies, four lines, no copy arrows yet', tone: 'green' },
        },
      ]),
    },
    {
      id: 'pass-2',
      label: 'Pass 2: wire arrows',
      title: 'Wire each copy through the book',
      tone: 'purple',
      body: [
        'Walk the old chain again. At each note: look up its copy, then set the copy’s next to the **copy of the old next** and its random to the **copy of the old random**.',
        'Orange lines are this move’s lookups. [[pink|Pink]] arrows are set in this move.',
      ],
      note: 'Looking up nil gives nil: 10 has no next and 11 has no secret arrow, so their copies get none either.',
      scene: drawn('Each move: three lookups, two arrows', [
        {
          hint: 'Start pass 2: cur back on 7. Every copy exists; none has an arrow yet.',
          nodes: { '7': 'current' },
          tones: pink,
          tags: { '7': 'cur' },
          edges: original,
          strip: full,
        },
        {
          hint: 'At 7: next is 13 → book says 13′; random is 11 → book says 11′.',
          nodes: { '7': 'current', '13': 'visited', '11': 'visited' },
          tones: pink,
          tags: { '7': 'cur' },
          edges: [
            ...original,
            book('7'),
            book('13'),
            book('11'),
            next("7'", "13'", 'pink'),
            rand("7'", "11'", 'pink'),
          ],
          strip: full,
          board: [
            { label: '7′.next', value: 'book[13] = 13′', tone: 'pink' },
            { label: '7′.random', value: 'book[11] = 11′', tone: 'pink' },
          ],
        },
        {
          hint: 'At 13: next is 11 → 11′; random is 7 → 7′.',
          nodes: { '13': 'current', '11': 'visited', '7': 'visited' },
          tones: pink,
          tags: { '13': 'cur' },
          edges: [
            ...original,
            book('13'),
            book('11'),
            book('7'),
            next("7'", "13'", 'teal'),
            rand("7'", "11'"),
            next("13'", "11'", 'pink'),
            rand("13'", "7'", 'pink'),
          ],
          strip: full,
          board: [
            { label: '13′.next', value: 'book[11] = 11′', tone: 'pink' },
            { label: '13′.random', value: 'book[7] = 7′', tone: 'pink' },
          ],
        },
        {
          hint: 'At 11: next is 10 → 10′. No secret arrow, and book[nil] is nil.',
          nodes: { '11': 'current', '10': 'visited' },
          tones: pink,
          tags: { '11': 'cur' },
          edges: [
            ...original,
            book('11'),
            book('10'),
            next("7'", "13'", 'teal'),
            rand("7'", "11'"),
            next("13'", "11'", 'teal'),
            rand("13'", "7'"),
            next("11'", "10'", 'pink'),
          ],
          strip: full,
          board: [
            { label: '11′.next', value: 'book[10] = 10′', tone: 'pink' },
            { label: '11′.random', value: 'book[nil] = nil' },
          ],
        },
        {
          hint: 'At 10: no next, so book[nil] = nil. Random is 13 → 13′.',
          nodes: { '10': 'current', '13': 'visited' },
          tones: pink,
          tags: { '10': 'cur' },
          edges: [
            ...original,
            book('10'),
            book('13'),
            next("7'", "13'", 'teal'),
            rand("7'", "11'"),
            next("13'", "11'", 'teal'),
            rand("13'", "7'"),
            next("11'", "10'", 'teal'),
            rand("10'", "13'", 'pink'),
          ],
          strip: full,
          board: [
            { label: '10′.next', value: 'book[nil] = nil' },
            { label: '10′.random', value: 'book[13] = 13′', tone: 'pink' },
          ],
          say: { text: 'cur = nil → every copy is wired', tone: 'purple' },
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two chains, same shape',
      tone: 'pink',
      body: [
        'Return what the book says for the head: [[pink|7′]]. Its chain is 7′ → 13′ → 11′ → 10′, and the secret arrows are 7′ → 11′, 13′ → 7′, 10′ → 13′, with 11′ empty — the same pattern as the old notes.',
        'Every copy arrow came out of the book, so none of them points at an old note.',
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
            ...original.map((e) => ({ ...e, tone: 'faint' as const })),
            next("7'", "13'", 'teal'),
            next("13'", "11'", 'teal'),
            next("11'", "10'", 'teal'),
            rand("7'", "11'", 'pink'),
            rand("13'", "7'", 'pink'),
            rand("10'", "13'", 'pink'),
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
        'clones is the address book, a Go map from an old node to its copy. The first loop makes bare copies; the second wires next and random through the map.',
      ],
      note: 'Two walks of the chain, plus one map line per note.',
      scene: {
        kind: 'code',
        code: 'type Node struct {\n\tVal    int\n\tNext   *Node\n\tRandom *Node\n}\n\nfunc copyRandomList(head *Node) *Node {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tclones := make(map[*Node]*Node)\n\tfor current := head; current != nil; current = current.Next {\n\t\tclones[current] = &Node{Val: current.Val}\n\t}\n\tfor current := head; current != nil; current = current.Next {\n\t\tclone := clones[current]\n\t\tclone.Next = clones[current.Next]\n\t\tclone.Random = clones[current.Random]\n\t}\n\treturn clones[head]\n}\n',
        notes: [
          {
            match: 'Random *Node',
            note: 'the secret arrow',
            tone: 'purple',
            role: 'setup',
            why: 'A random arrow can point anywhere, even backwards, which is why copies need looking up.',
          },
          {
            match: 'if head == nil',
            note: 'no notes → nothing to copy',
            tone: 'red',
            role: 'guard',
            why: 'An empty list copies to an empty list.',
          },
          {
            match: 'return nil',
            note: 'the empty copy',
            tone: 'red',
            role: 'guard',
            why: 'No notes, so no copies to make or arrows to wire; the four notes of the example skip it.',
          },
          {
            match: 'clones := make',
            note: 'the address book: old → copy',
            tone: 'orange',
            role: 'setup',
            why: 'Maps each old note to its copy, so any arrow can be turned into the matching copy arrow.',
          },
          {
            match: 'for current := head',
            note: 'pass 1: walk the old notes',
            tone: 'green',
            role: 'loop',
            why: 'First every copy must exist, so later arrows have something to point at.',
          },
          {
            match: 'clones[current] = &Node{Val: current.Val}',
            note: 'a bare copy, written in the book',
            tone: 'pink',
            role: 'store',
            why: '7, 13, 11 and 10 each get a bare copy; the book then has 4 lines.',
          },
          {
            match: 'for current := head',
            note: 'pass 2: walk them again',
            tone: 'purple',
            role: 'loop',
            why: 'Now every copy exists, so all arrows can be wired.',
          },
          {
            match: 'clone := clones[current]',
            note: 'look up this note’s copy',
            tone: 'orange',
            role: 'lookup',
            why: 'Finds the copy that belongs to this old note.',
          },
          {
            match: 'clone.Next = clones[current.Next]',
            note: 'next: the copy of the old next',
            tone: 'teal',
            role: 'lookup',
            why: '7’s next is 13, so 7′ points to 13′. clones[nil] gives nil, which ends the copy.',
          },
          {
            match: 'clone.Random = clones[current.Random]',
            note: 'random: the copy of the old random',
            tone: 'pink',
            role: 'lookup',
            why: '13’s random is 7, so 13′’s random is 7′. The map costs extra memory but keeps the old list untouched.',
          },
          {
            match: 'return clones[head]',
            note: 'the copy of the head',
            tone: 'pink',
            role: 'result',
            why: '7′ starts a whole new list that never points back at an old note.',
          },
        ],
        cost: {
          time: 'two walks of the chain → O(n)',
          space: 'the copies plus a map line per note → O(n)',
        },
      },
    },
  ],
};

export default spec;
