import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: values 7 → 13 → 11 → 10, random = [2, 0, ∅, 1]
 *   (7 → 11, 13 → 7, 11 → nil, 10 → 13).
 * Instrumented catalog solution (clone follows Next first, then Random):
 *   clone(7)  new 7'                       seen 7
 *   clone(13) via 7.next  → new 13'        seen 7 13
 *   clone(11) via 13.next → new 11'        seen 7 13 11
 *   clone(10) via 11.next → new 10'        seen 7 13 11 10
 *   clone(nil) via 10.next → nil           10'.next = nil
 *   clone(13) via 10.random → seen         10'.random = 13'   · return 10'
 *   11'.next = 10' · clone(nil) via 11.random → 11'.random = nil · return 11'
 *   13'.next = 11' · clone(7) via 13.random → seen → 13'.random = 7' · return 13'
 *   7'.next = 13'  · clone(11) via 7.random → seen → 7'.random = 11' · return 7'
 * Without seen (copy on sight): 10.random → 13 → 11 → 10 → 13 … never ends
 *   (13 copied again on every lap; 13.random is never even reached).
 * Every Random call finds its node in seen: the Next calls reach the end of
 * the chain first, so all four copies exist before any Random is followed.
 *
 * Layout: originals zig-zag on top, copies zig-zag below. Solid arrows are
 * next, dashed ones random. Every arrow is hidden and drawn per frame.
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

const original: Edges = [
  next('7', '13'),
  next('13', '11'),
  next('11', '10'),
  rand('7', '11'),
  rand('13', '7'),
  rand('10', '13'),
];
/** The original arrows with the one being followed in orange. */
const following = (from: string, to: string): Edges =>
  original.map((e) => (e.from === from && e.to === to ? { ...e, tone: 'orange' } : e));

const pink = { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' } as const;
const seen = (...ids: string[]) => ({ label: 'seen', items: ids });
const calls = (value: string) => ({ label: 'calls', value, tone: 'orange' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-deep-copy-random-pointers',
  title: 'How Deep Copy Random Pointers works',
  kicker: 'Copy notes with secret arrows, keeping a list of who already has a copy',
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
        footer: 'New notes may only point at new notes.',
      },
    },
    {
      id: 'two-ways',
      label: 'The double copy',
      title: 'Copy every note you reach?',
      tone: 'red',
      body: [
        'Obvious plan: copy a note, then copy whatever its two arrows reach. But note 13 is reached **twice** — by 7’s chain arrow and by 10’s secret arrow.',
        'Copy on sight and 10′’s secret arrow gets a second 13′, not the one in the new chain. Worse, that second 13 copies 11 and 10 again, and 10’s secret arrow leads back to 13 — the copying [[red|loops forever]].',
      ],
      note: 'The fix: a list called **seen** — old note → its copy. Reached a seen note? Reuse its copy.',
      scene: {
        kind: 'cards',
        headline: 'Two arrows can lead to the same note',
        cards: [
          {
            title: 'Copy on sight',
            lines: [
              '13 via 7’s chain arrow',
              '13 again via 10’s secret',
              'then 11, 10, 13… forever',
            ],
            value: 'loops',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Keep a seen list',
            lines: ['old note → its copy', 'seen already? reuse it', 'each note copied once'],
            value: '4 copies',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Seen first',
      title: 'Write it down before following arrows',
      tone: 'orange',
      body: [
        'clone(note) checks [[yellow|seen]] first. Not there? Make a copy and write it in seen **straight away**, then clone the note’s next and its random.',
        'Because the copy is in seen before its arrows are followed, any arrow that leads back finds the copy waiting.',
      ],
      note: 'Here 10’s secret arrow leads to 13. 13 is in seen, so 10′ simply points at 13′.',
      scene: drawn('10’s secret arrow finds 13 in seen', [
        {
          hint: 'clone(13) via 10’s secret arrow: 13 is in seen → hand back 13′. No new copy.',
          nodes: { '10': 'current', '13': 'visited' },
          tones: pink,
          edges: [...following('10', '13'), rand("10'", "13'", 'pink')],
          strip: seen('7', '13', '11', '10'),
        },
      ]),
    },
    {
      id: 'down',
      label: 'Down the chain',
      title: 'Follow next first, copying as you go',
      tone: 'green',
      body: [
        'clone(7) makes 7′, writes it in seen, then calls clone on 7’s **next** before anything else. That call does the same for 13, then 11, then 10.',
        'The board shows the open calls — the newest is on the right.',
      ],
      note: 'No copy has any arrows yet: each one is filled in when its calls come back.',
      scene: drawn('Old notes on top, copies appear below', [
        {
          hint: 'Start: four old notes, no copies, seen is empty.',
          hide: ["7'", "13'", "11'", "10'"],
          nodes: { '7': 'current' },
          edges: original,
          strip: seen(),
        },
        {
          hint: 'clone(7): 7 isn’t in seen. Make 7′ and write 7 → 7′ in seen.',
          hide: ["13'", "11'", "10'"],
          nodes: { '7': 'current' },
          tones: { "7'": 'pink' },
          edges: original,
          strip: seen('7'),
          board: [calls('7')],
        },
        {
          hint: '7’s next is 13: clone(13). Not in seen → make 13′, write 13 → 13′.',
          hide: ["11'", "10'"],
          nodes: { '7': 'visited', '13': 'current' },
          tones: { "7'": 'pink', "13'": 'pink' },
          edges: following('7', '13'),
          strip: seen('7', '13'),
          board: [calls('7 › 13')],
        },
        {
          hint: '13’s next is 11: clone(11). Not in seen → make 11′, write 11 → 11′.',
          hide: ["10'"],
          nodes: { '7': 'visited', '13': 'visited', '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink' },
          edges: following('13', '11'),
          strip: seen('7', '13', '11'),
          board: [calls('7 › 13 › 11')],
        },
        {
          hint: '11’s next is 10: clone(10). Not in seen → make 10′, write 10 → 10′.',
          nodes: { '7': 'visited', '13': 'visited', '11': 'visited', '10': 'current' },
          tones: pink,
          edges: following('11', '10'),
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13 › 11 › 10')],
        },
      ]),
    },
    {
      id: 'back',
      label: 'Back up the chain',
      title: 'Fill in the arrows on the way back',
      tone: 'purple',
      body: [
        'Each call sets its copy’s **next** from the call it made, then follows the old note’s **random** — and every random note is already in seen.',
        'Pink is the arrow set in this move. Teal next arrows and purple secret arrows are already set on the copies.',
      ],
      note: 'clone(nil) hands back nil: 10 has no next and 11 has no secret arrow.',
      scene: drawn('Copies get their arrows as calls return', [
        {
          hint: 'Start: all four copies exist, none has an arrow yet. We are inside clone(10).',
          nodes: { '10': 'current' },
          tones: pink,
          edges: original,
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13 › 11 › 10')],
        },
        {
          hint: '10’s next is nil, so clone(nil) gives nil: 10′.next = nil.',
          nodes: { '10': 'current' },
          tones: pink,
          edges: original,
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13 › 11 › 10'), { label: "10'.next", value: 'nil', tone: 'pink' }],
        },
        {
          hint: '10’s random is 13 — in seen! So 10′.random = 13′. clone(10) returns 10′.',
          nodes: { '10': 'current', '13': 'visited', "10'": 'done' },
          tones: pink,
          edges: [...following('10', '13'), rand("10'", "13'", 'pink')],
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13 › 11 › 10')],
        },
        {
          hint: 'Back in clone(11): 11′.next = 10′. 11’s random is nil → 11′.random = nil.',
          nodes: { '11': 'current', "10'": 'done', "11'": 'done' },
          tones: pink,
          edges: [...original, rand("10'", "13'"), next("11'", "10'", 'pink')],
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13 › 11'), { label: "11'.random", value: 'nil', tone: 'pink' }],
        },
        {
          hint: 'Back in clone(13): 13′.next = 11′.',
          nodes: { '13': 'current', "10'": 'done', "11'": 'done' },
          tones: pink,
          edges: [
            ...original,
            rand("10'", "13'"),
            next("11'", "10'", 'teal'),
            next("13'", "11'", 'pink'),
          ],
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13')],
        },
        {
          hint: '13’s random is 7 — in seen! So 13′.random = 7′. clone(13) returns 13′.',
          nodes: { '13': 'current', '7': 'visited', "10'": 'done', "11'": 'done', "13'": 'done' },
          tones: pink,
          edges: [
            ...following('13', '7'),
            rand("10'", "13'"),
            next("11'", "10'", 'teal'),
            next("13'", "11'", 'teal'),
            rand("13'", "7'", 'pink'),
          ],
          strip: seen('7', '13', '11', '10'),
          board: [calls('7 › 13')],
        },
        {
          hint: 'Back in clone(7): 7′.next = 13′.',
          nodes: { '7': 'current', "10'": 'done', "11'": 'done', "13'": 'done' },
          tones: pink,
          edges: [
            ...original,
            rand("10'", "13'"),
            next("11'", "10'", 'teal'),
            next("13'", "11'", 'teal'),
            rand("13'", "7'"),
            next("7'", "13'", 'pink'),
          ],
          strip: seen('7', '13', '11', '10'),
          board: [calls('7')],
        },
        {
          hint: '7’s random is 11 — in seen! So 7′.random = 11′. clone(7) returns 7′.',
          nodes: {
            '7': 'current',
            '11': 'visited',
            "7'": 'done',
            "10'": 'done',
            "11'": 'done',
            "13'": 'done',
          },
          tones: pink,
          edges: [
            ...following('7', '11'),
            rand("10'", "13'"),
            next("11'", "10'", 'teal'),
            next("13'", "11'", 'teal'),
            rand("13'", "7'"),
            next("7'", "13'", 'teal'),
            rand("7'", "11'", 'pink'),
          ],
          strip: seen('7', '13', '11', '10'),
          board: [calls('7')],
          say: { text: 'return 7′ — the head of the new chain', tone: 'pink' },
        },
      ]),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'A perfect copy, each note made once',
      tone: 'pink',
      body: [
        'The answer is [[pink|7′]]: 7′ → 13′ → 11′ → 10′, with secret arrows 7′ → 11′, 13′ → 7′, 10′ → 13′ and none on 11′ — the same pattern as the old notes.',
        'Four notes, four copies. Every secret arrow was answered from seen, so no note was ever copied twice.',
      ],
      note: 'Following next first means the chain is fully copied before any secret arrow is followed.',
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
            { label: 'return', value: "7'", tone: 'pink' },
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
        'seen is a Go map from an old node to its copy. clone is the call you just watched: check seen, make the copy, write it in seen, then clone Next and Random.',
      ],
      note: 'Each note is copied once and each of its two arrows is followed once.',
      scene: {
        kind: 'code',
        code: 'type RandomNode struct {\n\tVal    int\n\tNext   *RandomNode\n\tRandom *RandomNode\n}\n\nfunc deepCopyRandomPointers(head *RandomNode) *RandomNode {\n\tif head == nil {\n\t\treturn nil\n\t}\n\tseen := map[*RandomNode]*RandomNode{}\n\tvar clone func(n *RandomNode) *RandomNode\n\tclone = func(n *RandomNode) *RandomNode {\n\t\tif n == nil {\n\t\t\treturn nil\n\t\t}\n\t\tif c, ok := seen[n]; ok {\n\t\t\treturn c\n\t\t}\n\t\tc := &RandomNode{Val: n.Val}\n\t\tseen[n] = c\n\t\tc.Next = clone(n.Next)\n\t\tc.Random = clone(n.Random)\n\t\treturn c\n\t}\n\treturn clone(head)\n}\n',
        notes: [
          {
            match: 'Random *RandomNode',
            note: 'the secret arrow',
            tone: 'purple',
            role: 'setup',
            why: 'Any note may be reached twice, by a next and by a secret arrow, so copies must be shared.',
          },
          {
            match: 'if head == nil {',
            note: 'no notes → nothing to copy',
            tone: 'red',
            role: 'guard',
            why: "An empty chain's copy is empty.",
          },
          {
            match: 'return nil',
            note: 'an empty copy',
            tone: 'red',
            role: 'result',
            why: 'Nothing to build.',
          },
          {
            match: 'seen := map[*RandomNode]*RandomNode{}',
            note: 'seen: old note → its copy',
            tone: 'yellow',
            role: 'setup',
            why: "13 is reached twice (7's next and 10's secret arrow); seen makes both arrows land on the same 13′.",
          },
          {
            match: 'var clone func(n *RandomNode) *RandomNode',
            note: 'declared first, so it can call itself',
            tone: 'green',
            role: 'setup',
            why: 'A Go closure can only call itself if its name exists before it is assigned.',
          },
          {
            match: 'clone = func(n *RandomNode) *RandomNode {',
            note: 'clone: copy one note',
            tone: 'green',
            role: 'setup',
            why: "Hands back the copy of n, making it only if it doesn't exist yet.",
          },
          {
            match: 'if n == nil {',
            note: 'no note → nil',
            tone: 'red',
            role: 'guard',
            why: "10's next and 11's secret arrow point at nothing, so their copies point at nothing too.",
          },
          {
            match: 'return nil',
            note: 'no copy needed',
            tone: 'red',
            role: 'result',
            why: 'nil copies to nil.',
          },
          {
            match: 'if c, ok := seen[n]; ok {',
            note: 'seen already? reuse the copy',
            tone: 'yellow',
            role: 'lookup',
            why: 'Without this, 10.random → 13 → 11 → 10 → 13 … would copy forever.',
          },
          {
            match: 'return c',
            note: 'the copy made earlier',
            tone: 'yellow',
            role: 'result',
            why: 'All three real secret arrows (10 → 13, 13 → 7, 7 → 11) land here: the Next calls already copied every note.',
          },
          {
            match: 'c := &RandomNode{Val: n.Val}',
            note: 'a brand-new note, same number',
            tone: 'pink',
            role: 'setup',
            why: 'Arrows are left empty for now; they are filled in after the calls below return.',
          },
          {
            match: 'seen[n] = c',
            note: 'write it in seen before any arrow',
            tone: 'orange',
            role: 'store',
            why: 'Written before following arrows, so an arrow that loops back here finds this copy instead of making another.',
          },
          {
            match: 'c.Next = clone(n.Next)',
            note: 'next first: down the chain',
            tone: 'green',
            role: 'recurse',
            why: 'Next calls reach the end first, so all four copies exist before any secret arrow is followed.',
          },
          {
            match: 'c.Random = clone(n.Random)',
            note: 'then the secret arrow',
            tone: 'purple',
            role: 'recurse',
            why: 'The target is already in seen, so this just looks up its copy: 10′ → 13′.',
          },
          {
            match: 'return c',
            note: 'hand the copy back up',
            tone: 'pink',
            role: 'result',
            why: 'The caller hooks it in as its own next or secret arrow.',
          },
          {
            match: 'return clone(head)',
            note: 'the copy of the head',
            tone: 'pink',
            role: 'recurse',
            why: 'Copying 7 copies everything reachable from it, so this one call builds the whole new chain.',
          },
        ],
        cost: {
          time: 'each note copied once → O(n)',
          space: 'seen plus the chain of open calls → O(n)',
        },
      },
    },
  ],
};

export default spec;
