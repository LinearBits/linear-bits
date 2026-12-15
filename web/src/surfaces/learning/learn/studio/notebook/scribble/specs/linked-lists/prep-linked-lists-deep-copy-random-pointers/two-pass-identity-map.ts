import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: values 7 → 13 → 11 → 10, random = [2, 0, ∅, 1]
 *   (7 → 11, 13 → 7, 11 → nil, 10 → 13).
 * Instrumented two-pass solution:
 *   loop 1: clones[7] = 7' · clones[13] = 13' · clones[11] = 11' · clones[10] = 10'
 *           (bare copies: a number, no arrows)
 *   loop 2: at 7:  7'.next  = clones[13] = 13' · 7'.random  = clones[11]  = 11'
 *           at 13: 13'.next = clones[11] = 11' · 13'.random = clones[7]   = 7'
 *           at 11: 11'.next = clones[10] = 10' · 11'.random = clones[nil] = nil
 *           at 10: 10'.next = clones[nil] = nil · 10'.random = clones[13] = 13'
 *   return clones[7] = 7' → 13' → 11' → 10', randoms 11' 7' nil 13'.
 * Wiring during loop 1 would fail on forward arrows: at 7, clones[11] is still
 * missing (nil); a backward arrow like 10 → 13 would already find 13'.
 *
 * Layout: originals zig-zag on top, copies zig-zag below. Solid arrows are
 * next, dashed ones random; an orange line X → X' is the map entry for X.
 * Every arrow is hidden and drawn per frame.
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
/** The map entry for an old note: old note → its copy. */
const entry = (id: string): Edge => ({ from: id, to: `${id}'`, tone: 'orange' });

const original: Edges = [
  next('7', '13'),
  next('13', '11'),
  next('11', '10'),
  rand('7', '11'),
  rand('13', '7'),
  rand('10', '13'),
];
/** The original arrows with the one being followed in blue. */
const following = (from: string, to: string): Edges =>
  original.map((e) => (e.from === from && e.to === to ? { ...e, tone: 'blue' } : e));

const pink = { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' } as const;
const clones = (...ids: string[]) => ({ label: 'clones', items: ids });
const all = clones('7', '13', '11', '10');

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-deep-copy-random-pointers',
  solution: {
    approachId: 'two-pass-identity-map',
    label: 'Two-pass identity map',
    file: 'variants/two-pass-map.go',
  },
  title: 'Deep Copy in two passes with a map',
  kicker: 'First make every copy, then wire every arrow by looking it up',
  steps: [
    {
      id: 'story',
      label: 'The secret arrows',
      title: 'Copy notes that carry two arrows',
      tone: 'teal',
      body: [
        'Four notes form a chain: 7 → 13 → 11 → 10. Each note also has a **secret arrow**: 7’s points at 11, 13’s at 7, 10’s at 13, and 11 has none.',
        'Make a [[teal|brand-new set]] of notes with the same numbers, the same chain and the same secret arrows. No new note may point at an old one.',
      ],
      note: 'The chain arrow is next, the secret arrow is random. A copy that shares no old node is a **deep copy**.',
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
        footer: 'This time: two plain walks, and no function calling itself.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Copy on demand, or all up front?',
      tone: 'pink',
      body: [
        'The main way is a clone function that calls itself: it copies a note the first time an arrow reaches it, and keeps a **seen** map so nothing is copied twice.',
        'This way uses the same kind of map but [[green|no calls at all]]: one walk makes every copy, a second walk wires every arrow by looking it up.',
      ],
      note: 'Both are O(n) time and O(n) memory. The main way also keeps about n calls open at once; two loops keep none.',
      scene: {
        kind: 'cards',
        headline: 'Same map, two ways to fill in arrows',
        cards: [
          {
            title: 'Hash map clone',
            lines: ['clone() calls itself', 'copy a note when reached', 'the main way'],
            value: 'n calls deep',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Two-pass map',
            lines: ['walk 1: copy every note', 'walk 2: wire every arrow', 'no calls waiting'],
            value: '2 walks',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the two walks.',
      },
    },
    {
      id: 'idea',
      label: 'Look it up',
      title: 'The map turns an old note into its copy',
      tone: 'orange',
      body: [
        'The map, called **clones**, has one entry per old note: old note → its copy.',
        'To copy an arrow, follow the old arrow, then ask the map for the copy of the note it reaches. 10’s secret arrow reaches 13, and the map says [[orange|13′]].',
      ],
      note: 'The map is keyed by the note itself (its address), not by the number written on it.',
      scene: drawn('Orange line = the map entry for a note', [
        {
          hint: '10’s secret arrow → 13. The map says 13 → 13′, so 10′’s secret arrow → 13′.',
          nodes: { '10': 'current', '13': 'visited', "13'": 'frontier' },
          tones: pink,
          edges: [...following('10', '13'), entry('13'), rand("10'", "13'", 'pink')],
          strip: all,
          board: [{ label: '10′.random', value: 'clones[13] = 13′', tone: 'pink' }],
        },
      ]),
    },
    {
      id: 'why-first',
      label: 'Copies come first',
      title: 'Why not wire arrows in the first walk?',
      tone: 'red',
      body: [
        'Arrows can point **forward**. At note 7, its secret arrow reaches 11 — but the first walk has not copied 11 yet, so the map has no 11′ to give.',
        'An arrow pointing back, like 10 → 13, would be fine. To be safe for every arrow, [[green|all copies are made first]].',
      ],
      note: 'Asking a Go map for a missing note gives nil, so the mistake would be silent.',
      scene: {
        kind: 'cards',
        headline: 'Wiring during walk 1, at notes 7 and 10',
        cards: [
          {
            title: 'Forward arrow',
            lines: ['7’s secret arrow → 11', '11′ not made yet', 'map gives nil'],
            value: 'wrong',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Backward arrow',
            lines: ['10’s secret arrow → 13', '13′ made earlier', 'map gives 13′'],
            value: 'fine',
            tone: 'teal',
            icon: 'book',
          },
        ],
        footer: 'So walk 1 only makes copies. Walk 2 wires them.',
      },
    },
    {
      id: 'walk-1',
      label: 'Walk 1: copies',
      title: 'Make a bare copy of every note',
      tone: 'green',
      body: [
        'Walk the old chain. For each note, make a new note with the **same number and no arrows**, and add it to the map.',
      ],
      note: 'The old notes are only read, never changed.',
      scene: drawn('Old notes on top, copies appear below', [
        {
          hint: 'Start: four old notes, no copies, and an empty map. current is on 7.',
          hide: ["7'", "13'", "11'", "10'"],
          nodes: { '7': 'current' },
          tags: { '7': 'cur' },
          edges: original,
          strip: clones(),
        },
        {
          hint: 'Make 7′ (just the number 7) and store clones[7] = 7′.',
          hide: ["13'", "11'", "10'"],
          nodes: { '7': 'current' },
          tones: { "7'": 'pink' },
          tags: { '7': 'cur' },
          edges: [...original, entry('7')],
          strip: clones('7'),
        },
        {
          hint: 'Move to 13. Make 13′ and store clones[13] = 13′.',
          hide: ["11'", "10'"],
          nodes: { '7': 'visited', '13': 'current' },
          tones: { "7'": 'pink', "13'": 'pink' },
          tags: { '13': 'cur' },
          edges: [...original, entry('7'), entry('13')],
          strip: clones('7', '13'),
        },
        {
          hint: 'Move to 11. Make 11′ and store clones[11] = 11′.',
          hide: ["10'"],
          nodes: { '7': 'visited', '13': 'visited', '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink' },
          tags: { '11': 'cur' },
          edges: [...original, entry('7'), entry('13'), entry('11')],
          strip: clones('7', '13', '11'),
        },
        {
          hint: 'Move to 10. Make 10′ and store clones[10] = 10′. Next is nil: walk 1 done.',
          nodes: { '7': 'visited', '13': 'visited', '11': 'visited', '10': 'current' },
          tones: pink,
          tags: { '10': 'cur' },
          edges: [...original, entry('7'), entry('13'), entry('11'), entry('10')],
          strip: all,
          say: { text: 'four copies in the map, no copy arrows yet', tone: 'green' },
        },
      ]),
    },
    {
      id: 'walk-2',
      label: 'Walk 2: arrows',
      title: 'Wire next and random by lookup',
      tone: 'purple',
      body: [
        'Walk the old chain again. At each note, take its copy from the map, then set the copy’s next to **clones[old next]** and its random to **clones[old random]**.',
        'Orange lines are this move’s lookups; [[pink|pink]] arrows are set in this move.',
      ],
      note: 'clones[nil] is nil: 10 has no next and 11 has no secret arrow, so their copies get none.',
      scene: drawn('Each move: look up, then set two arrows', [
        {
          hint: 'Start walk 2: back on 7. All four copies exist; none has an arrow yet.',
          nodes: { '7': 'current' },
          tones: pink,
          tags: { '7': 'cur' },
          edges: original,
          strip: all,
        },
        {
          hint: 'At 7: clones[13] = 13′ is its next, clones[11] = 11′ its random.',
          nodes: { '7': 'current', '13': 'visited', '11': 'visited' },
          tones: pink,
          tags: { '7': 'cur' },
          edges: [
            ...original,
            entry('7'),
            entry('13'),
            entry('11'),
            next("7'", "13'", 'pink'),
            rand("7'", "11'", 'pink'),
          ],
          strip: all,
          board: [
            { label: '7′.next', value: '13′', tone: 'pink' },
            { label: '7′.random', value: '11′', tone: 'pink' },
          ],
        },
        {
          hint: 'At 13: clones[11] = 11′ is its next, clones[7] = 7′ its random.',
          nodes: { '13': 'current', '11': 'visited', '7': 'visited' },
          tones: pink,
          tags: { '13': 'cur' },
          edges: [
            ...original,
            entry('13'),
            entry('11'),
            entry('7'),
            next("7'", "13'", 'teal'),
            rand("7'", "11'"),
            next("13'", "11'", 'pink'),
            rand("13'", "7'", 'pink'),
          ],
          strip: all,
          board: [
            { label: '13′.next', value: '11′', tone: 'pink' },
            { label: '13′.random', value: '7′', tone: 'pink' },
          ],
        },
        {
          hint: 'At 11: clones[10] = 10′ is its next. Its random is nil, and clones[nil] = nil.',
          nodes: { '11': 'current', '10': 'visited' },
          tones: pink,
          tags: { '11': 'cur' },
          edges: [
            ...original,
            entry('11'),
            entry('10'),
            next("7'", "13'", 'teal'),
            rand("7'", "11'"),
            next("13'", "11'", 'teal'),
            rand("13'", "7'"),
            next("11'", "10'", 'pink'),
          ],
          strip: all,
          board: [
            { label: '11′.next', value: '10′', tone: 'pink' },
            { label: '11′.random', value: 'nil' },
          ],
        },
        {
          hint: 'At 10: its next is nil, so 10′.next = nil. clones[13] = 13′ is its random.',
          nodes: { '10': 'current', '13': 'visited' },
          tones: pink,
          tags: { '10': 'cur' },
          edges: [
            ...original,
            entry('10'),
            entry('13'),
            next("7'", "13'", 'teal'),
            rand("7'", "11'"),
            next("13'", "11'", 'teal'),
            rand("13'", "7'"),
            next("11'", "10'", 'teal'),
            rand("10'", "13'", 'pink'),
          ],
          strip: all,
          board: [
            { label: '10′.next', value: 'nil' },
            { label: '10′.random', value: '13′', tone: 'pink' },
          ],
          say: { text: 'current = nil → every copy is wired', tone: 'purple' },
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'A perfect copy from two walks',
      tone: 'pink',
      body: [
        'Return the copy of the head: [[pink|7′]]. 7′ → 13′ → 11′ → 10′, with secret arrows 7′ → 11′, 13′ → 7′, 10′ → 13′ and none on 11′ — the same pattern as the old notes.',
        'Each note was copied once in walk 1, and each of its two arrows was looked up once in walk 2.',
      ],
      note: 'Every copy arrow came out of the map, so no new note points at an old one.',
      scene: drawn('Old notes faded, the copy in front', [
        {
          hint: 'Copy: 7′ → 13′ → 11′ → 10′, secret arrows matching the old ones.',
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
            { label: 'return', value: 'clones[7] = 7′', tone: 'pink' },
            { label: 'copies made', value: '4', tone: 'green' },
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
        'clones is the map from an old node to its copy. The first loop fills it with bare copies; the second loop wires Next and Random through it.',
      ],
      note: 'No recursion: two loops, each walking the chain once.',
      scene: {
        kind: 'code',
        code: 'type RandomNode struct {\n\tVal    int\n\tNext   *RandomNode\n\tRandom *RandomNode\n}\n\nfunc deepCopyRandomPointers(head *RandomNode) *RandomNode {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tclones := map[*RandomNode]*RandomNode{}\n\tfor current := head; current != nil; current = current.Next {\n\t\tclones[current] = &RandomNode{Val: current.Val}\n\t}\n\tfor current := head; current != nil; current = current.Next {\n\t\tclone := clones[current]\n\t\tclone.Next = clones[current.Next]\n\t\tclone.Random = clones[current.Random]\n\t}\n\treturn clones[head]\n}',
        notes: [
          {
            match: 'Random *RandomNode',
            note: 'the secret arrow',
            tone: 'purple',
            role: 'setup',
            why: 'A random arrow can point forward, backward, or to nil, so copies must be looked up.',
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
            why: 'No notes, so neither walk has anything to do; the four notes of the example skip it.',
          },
          {
            match: 'clones := map',
            note: 'clones: old note → its copy',
            tone: 'orange',
            role: 'setup',
            why: 'Maps each old note to its copy; extra memory, but the old list is never changed.',
          },
          {
            match: 'for current := head',
            note: 'walk 1: make the copies',
            tone: 'green',
            role: 'loop',
            why: 'Making every copy first means forward arrows like 7 → 11 can find their copy later.',
          },
          {
            match: 'clones[current] = &RandomNode{Val: current.Val}',
            note: 'same number, no arrows yet',
            tone: 'pink',
            role: 'store',
            why: 'A bare copy: the number only. Its arrows are wired in walk 2.',
          },
          {
            match: 'for current := head',
            note: 'walk 2: wire the arrows',
            tone: 'purple',
            role: 'loop',
            why: 'Every copy exists now, so each arrow has its copy to point to.',
          },
          {
            match: 'clone := clones[current]',
            note: 'this note’s copy',
            tone: 'orange',
            role: 'lookup',
            why: 'Finds the copy that belongs to this old note.',
          },
          {
            match: 'clone.Next = clones[current.Next]',
            note: 'copy of the old next (nil stays nil)',
            tone: 'teal',
            role: 'lookup',
            why: '7’s next is 13, so 7′ points to 13′; at 10, clones[nil] is nil.',
          },
          {
            match: 'clone.Random = clones[current.Random]',
            note: 'copy of the old random',
            tone: 'pink',
            role: 'lookup',
            why: '7’s random is 11, so 7′’s random is 11′, which exists thanks to walk 1.',
          },
          {
            match: 'return clones[head]',
            note: 'the copy of the head',
            tone: 'pink',
            role: 'result',
            why: '7′ → 13′ → 11′ → 10′, with randoms 11′, 7′, nil and 13′.',
          },
        ],
        cost: {
          time: 'two walks of the chain → O(n)',
          space: 'the copies plus one map entry per note → O(n)',
        },
      },
    },
  ],
};

export default spec;
