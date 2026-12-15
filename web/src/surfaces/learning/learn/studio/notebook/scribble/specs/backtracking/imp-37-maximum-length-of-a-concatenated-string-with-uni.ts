import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: arr = ["un", "iq", "ue", "oo"] → 4 ("uniq" or "ique").
 * Trace from the catalog solution:
 *   masks: un, iq, ue kept; "oo" dropped (o twice inside it).
 *   visit "" (0, best 0) → un (2, best 2) → uniq (4, best 4); uniq + ue clash on u
 *   back: un + ue clash on u · iq (2) → ique (4, best stays 4) · ue (2). Answer 4.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '""', x: 50, y: 0 },
    { id: 'un', x: 15, y: 33 },
    { id: 'iq', x: 55, y: 33 },
    { id: 'ue', x: 90, y: 33 },
    { id: 'uniq', x: 5, y: 66 },
    { id: 'c1', x: 28, y: 66 },
    { id: 'ique', x: 55, y: 66 },
    { id: 'c2', x: 5, y: 100 },
  ],
  edges: [
    { from: '""', to: 'un' },
    { from: '""', to: 'iq' },
    { from: '""', to: 'ue' },
    { from: 'un', to: 'uniq', weight: '+iq' },
    { from: 'un', to: 'c1', weight: '+ue' },
    { from: 'iq', to: 'ique', weight: '+ue' },
    { from: 'uniq', to: 'c2', weight: '+ue' },
  ],
};

type Edge = NonNullable<GraphFrame['edges']>[number];
const go = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });
const clash = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

/** Reveal order: each id appears in the frame its call (or clash) happens. */
const order = ['un', 'uniq', 'c2', 'c1', 'iq', 'ique', 'ue'];
const hideAfter = (k: number) => order.slice(k);
const clashLabels = (k: number) => ({
  ...(k > 2 ? { c2: '✗' } : {}),
  ...(k > 3 ? { c1: '✗' } : {}),
});
const lengths = { '""': '0', un: '2', iq: '2', ue: '2', uniq: '4', ique: '4' };
const tagsFor = (shown: string[]) =>
  Object.fromEntries(Object.entries(lengths).filter(([id]) => shown.includes(id)));

const board = (path: string, best: number): NonNullable<GraphFrame['board']> => [
  { label: 'glued', value: path || '(empty)' },
  { label: 'best', value: `${best}`, tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-37-maximum-length-of-a-concatenated-string-with-uni',
  title: 'How Max Unique Concat works',
  kicker: 'Letter tiles glued in a row, and not one letter allowed twice',
  steps: [
    {
      id: 'story',
      label: 'The tiles',
      title: 'Glue tiles, never repeat a letter',
      tone: 'teal',
      body: [
        'You have four letter tiles, in this order: **un**, **iq**, **ue**, **oo**. Pick some of them and glue them together, keeping their order.',
        'The glued string must not use any letter twice. How **long** can it get?',
      ],
      note: 'You may skip any tile. Using no tiles at all gives length 0.',
      scene: {
        kind: 'story',
        headline: 'Longest string with no repeated letter?',
        props: [
          { icon: 'letters', label: 'Four tiles', sub: 'un iq ue oo', tone: 'blue', badge: '4' },
          { icon: 'chain', label: 'Glue in order', sub: 'skip any you like', tone: 'orange' },
          { icon: 'trophy', label: 'Longest', sub: 'no letter twice', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer with the length, not the string.',
      },
    },
    {
      id: 'brute',
      label: 'Every pick?',
      title: 'Every tile is in or out',
      tone: 'pink',
      body: [
        'Each tile is either glued in or left out, so 4 tiles give 2 × 2 × 2 × 2 = **16** picks. Checking each pick letter by letter is slow work.',
        'Two shortcuts: throw out tiles that are broken on their own, and stop growing a pick the moment it clashes.',
      ],
      note: 'A pick that already has a repeat stays broken however many tiles you add, so its whole branch can be skipped.',
      scene: {
        kind: 'cards',
        headline: 'Check every pick, or stop at a clash?',
        cards: [
          {
            title: 'Every pick',
            lines: ['16 picks for 4 tiles', 'count letters in each', 'doubles per tile'],
            value: '16 picks',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'Grow and stop',
            lines: ['add one tile at a time', 'stop at a shared letter', 'skip broken tiles'],
            value: '6 visits',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Here the search visits only 6 picks, the empty one included.',
      },
    },
    {
      id: 'masks',
      label: 'Letter masks',
      title: 'A tick box for every letter',
      tone: 'blue',
      body: [
        'Give each tile a row of tick boxes, one per letter. **un** ticks u and n. This row is a **mask**: the code stores it as one number, 1 bit per letter a to z.',
        'While ticking, if a letter is **already** ticked, the tile repeats a letter by itself. It can never be used.',
      ],
      note: 'The real mask has 26 boxes. Only the 6 letters our tiles use are drawn.',
      scene: {
        kind: 'grid',
        headline: 'One row per tile, one column per letter',
        rowLabels: ['un', 'iq', 'ue', 'oo'],
        colLabels: ['e', 'i', 'n', 'o', 'q', 'u'],
        cells: [
          ['', '', '', '', '', ''],
          ['', '', '', '', '', ''],
          ['', '', '', '', '', ''],
          ['', '', '', '', '', ''],
        ],
        frames: [
          {
            hint: 'Four tiles, six letters. Every box starts empty.',
          },
          {
            hint: 'Tick each tile’s letters: un → n, u. iq → i, q. ue → e, u.',
            values: [
              ['', '', 1, '', '', 1],
              ['', 1, '', '', 1, ''],
              [1, '', '', '', '', 1],
              ['', '', '', '', '', ''],
            ],
            marks: [{ r: 0, c: 0, r2: 2, c2: 5, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'oo: tick o … then o again, already ticked! oo is dropped.',
            values: [
              ['', '', 1, '', '', 1],
              ['', 1, '', '', 1, ''],
              [1, '', '', '', '', 1],
              ['', '', '', 1, '', ''],
            ],
            marks: [
              { r: 3, c: 3, tone: 'red', style: 'ring' },
              { r: 3, c: 0, c2: 5, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'kept', value: 'un, iq, ue', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'clash',
      label: 'The clash test',
      title: 'Two tiles clash if a column has two ticks',
      tone: 'orange',
      body: [
        'Can two tiles go together? Look down each column: a column ticked in **both** rows is a shared letter.',
        'With masks this is one quick step: **AND** the two numbers. 0 means no shared letter. Gluing is just as quick: **OR** the masks.',
      ],
      note: 'This is why masks are fast: no letter-by-letter checking during the search.',
      scene: {
        kind: 'grid',
        headline: 'Shared column = clash',
        rowLabels: ['un', 'iq', 'ue'],
        colLabels: ['e', 'i', 'n', 'o', 'q', 'u'],
        cells: [
          ['', '', 1, '', '', 1],
          ['', 1, '', '', 1, ''],
          [1, '', '', '', '', 1],
        ],
        frames: [
          {
            hint: 'un and iq: no column has two ticks. AND = 0, so they fit.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'un AND iq', value: '0 → fit', tone: 'green' }],
          },
          {
            hint: 'un and ue: column u is ticked twice. AND ≠ 0, a clash.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'faint', style: 'fill' },
              { r: 2, c: 0, c2: 5, tone: 'faint', style: 'fill' },
              { r: 0, c: 5, tone: 'red', style: 'ring' },
              { r: 2, c: 5, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [0, 5], to: [2, 5], tone: 'red', label: 'both u' }],
            board: [{ label: 'un AND ue', value: 'u → clash', tone: 'red' }],
          },
          {
            hint: 'iq and ue: no shared column. They fit, giving ique.',
            marks: [
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 2, c: 0, c2: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'iq AND ue', value: '0 → fit', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Grow the picks',
      title: 'Add tiles, back off at a clash',
      tone: 'green',
      body: [
        'Start with nothing glued. At each pick, write down its length and keep the [[green|best]]. Then try adding each **later** tile, in order.',
        'If the new tile clashes, that branch is crossed out and never explored.',
      ],
      note: 'Only later tiles are tried, so the order is kept and no pick is visited twice.',
      scene: {
        ...tree,
        headline: 'Each node is a pick; the tag is its length',
        frames: [
          {
            hint: 'Start: nothing glued yet. Length 0, best 0.',
            nodes: { '""': 'current' },
            tags: tagsFor(['""']),
            hide: hideAfter(0),
            board: board('', 0),
          },
          {
            hint: 'Add un: 2 letters. Best becomes 2.',
            nodes: { '""': 'visited', un: 'current' },
            tags: tagsFor(['""', 'un']),
            hide: hideAfter(1),
            edges: [go('""', 'un')],
            board: board('un', 2),
          },
          {
            hint: 'un + iq: no shared letter. uniq has 4 letters: best becomes 4.',
            nodes: { '""': 'visited', un: 'visited', uniq: 'current' },
            tags: tagsFor(['""', 'un', 'uniq']),
            hide: hideAfter(2),
            edges: [go('""', 'un'), go('un', 'uniq')],
            board: board('uniq', 4),
          },
          {
            hint: 'uniq + ue: both have a u. Clash! That branch is cut.',
            nodes: { '""': 'visited', un: 'visited', uniq: 'current', c2: 'dim' },
            tones: { c2: 'red' },
            labels: clashLabels(3),
            tags: tagsFor(['""', 'un', 'uniq']),
            hide: hideAfter(3),
            edges: [go('""', 'un'), go('un', 'uniq'), clash('uniq', 'c2')],
            board: board('uniq', 4),
          },
          {
            hint: 'Back to un. un + ue: u again. Clash, cut.',
            nodes: { '""': 'visited', un: 'current', uniq: 'visited', c1: 'dim', c2: 'dim' },
            tones: { c1: 'red', c2: 'red' },
            labels: clashLabels(4),
            tags: tagsFor(['""', 'un', 'uniq']),
            hide: hideAfter(4),
            edges: [go('""', 'un'), clash('un', 'c1')],
            board: board('un', 4),
          },
          {
            hint: 'Back to the start. Add iq instead: 2 letters. 2 < 4, best stays 4.',
            nodes: {
              '""': 'visited',
              un: 'visited',
              uniq: 'visited',
              iq: 'current',
              c1: 'dim',
              c2: 'dim',
            },
            tones: { c1: 'red', c2: 'red' },
            labels: clashLabels(5),
            tags: tagsFor(['""', 'un', 'uniq', 'iq']),
            hide: hideAfter(5),
            edges: [go('""', 'iq')],
            board: board('iq', 4),
          },
          {
            hint: 'iq + ue: no shared letter. ique has 4 letters: a tie, best stays 4.',
            nodes: {
              '""': 'visited',
              un: 'visited',
              uniq: 'visited',
              iq: 'visited',
              ique: 'current',
              c1: 'dim',
              c2: 'dim',
            },
            tones: { c1: 'red', c2: 'red' },
            labels: clashLabels(6),
            tags: tagsFor(['""', 'un', 'uniq', 'iq', 'ique']),
            hide: hideAfter(6),
            edges: [go('""', 'iq'), go('iq', 'ique')],
            board: board('ique', 4),
          },
          {
            hint: 'Back to the start. Add ue alone: 2 letters. No tiles come after it.',
            nodes: {
              '""': 'visited',
              un: 'visited',
              uniq: 'visited',
              iq: 'visited',
              ique: 'visited',
              ue: 'current',
              c1: 'dim',
              c2: 'dim',
            },
            tones: { c1: 'red', c2: 'red' },
            labels: clashLabels(7),
            tags: tagsFor(['""', 'un', 'uniq', 'iq', 'ique', 'ue']),
            edges: [go('""', 'ue')],
            board: board('ue', 4),
          },
          {
            hint: 'Every pick tried: 6 visits, 2 clashes cut. The best length is 4.',
            nodes: {
              '""': 'visited',
              un: 'visited',
              uniq: 'done',
              iq: 'visited',
              ique: 'done',
              ue: 'visited',
              c1: 'dim',
              c2: 'dim',
            },
            tones: { c1: 'red', c2: 'red' },
            labels: clashLabels(7),
            tags: tagsFor(['""', 'un', 'uniq', 'iq', 'ique', 'ue']),
            board: [{ label: 'best', value: '4', tone: 'green' }],
            say: { text: 'longest clash-free string: 4 letters', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The longest is 4 letters',
      tone: 'pink',
      body: [
        'Two picks reach 4 letters: [[pink|uniq]] (un + iq) and [[pink|ique]] (iq + ue). Nothing longer fits without a repeat.',
        'The answer is the length: **4**.',
      ],
      note: 'Adding ue to uniq would make 6, but u would appear twice.',
      scene: {
        kind: 'array',
        headline: 'Two winners, both length 4',
        rows: [
          { label: 'un + iq', values: ['u', 'n', 'i', 'q'] },
          { label: 'iq + ue', values: ['i', 'q', 'u', 'e'] },
        ],
        frames: [
          {
            hint: 'uniq and ique: 4 different letters each.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop builds the tick-box masks and drops broken tiles. btMaxLength is one node of the pick tree: count its letters, then try each later tile that does not clash.',
      ],
      note: 'path is the glued string as a mask; path|masks[i] glues a tile on without touching path itself.',
      scene: {
        kind: 'code',
        code: 'import "math/bits"\n\nfunc maxLength(arr []string) int {\n\tvar masks []uint\n\tfor _, s := range arr {\n\t\tmask := uint(0)\n\t\tdup := false\n\t\tfor i := 0; i < len(s); i++ {\n\t\t\tbit := uint(1) << (s[i] - \'a\')\n\t\t\tif mask&bit > 0 {\n\t\t\t\tdup = true\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tmask |= bit\n\t\t}\n\t\tif !dup {\n\t\t\tmasks = append(masks, mask)\n\t\t}\n\t}\n\tres := 0\n\tbtMaxLength(masks, 0, 0, &res)\n\treturn res\n}\n\nfunc btMaxLength(masks []uint, idx int, path uint, res *int) {\n\tcnt := bits.OnesCount(path)\n\tif cnt > *res {\n\t\t*res = cnt\n\t}\n\tfor i := idx; i < len(masks); i++ {\n\t\tif path&masks[i] == 0 {\n\t\t\tbtMaxLength(masks, i+1, path|masks[i], res)\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'var masks []uint',
            note: 'masks of the clean tiles',
            tone: 'blue',
            role: 'setup',
            why: 'Storing each tile as a number of ticks lets clash checks and gluing take one step each.',
          },
          {
            match: 'for _, s := range arr {',
            note: 'make a mask for each tile',
            tone: 'blue',
            role: 'loop',
            why: 'Every tile gets its tick-box row once, before the search, so the search never looks at letters again.',
          },
          {
            match: 'mask := uint(0)',
            note: 'no boxes ticked yet',
            tone: 'blue',
            role: 'setup',
            why: 'An all-zero number is a row with no letter ticked.',
          },
          {
            match: 'dup := false',
            note: 'no repeat found yet',
            tone: 'red',
            role: 'setup',
            why: 'Remembers if this tile repeats a letter on its own, like oo, so it can be thrown out.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'tick each letter of the tile',
            tone: 'blue',
            role: 'loop',
            why: 'Walks the tile letter by letter, filling in its tick-box row.',
          },
          {
            match: "bit := uint(1) << (s[i] - 'a')",
            note: 'one bit per letter a…z',
            tone: 'blue',
            role: 'setup',
            why: 'Letter a is bit 0, b is bit 1, … z is bit 25, so each letter has its own box.',
          },
          {
            match: 'if mask&bit > 0 {',
            note: 'letter already ticked: oo',
            tone: 'red',
            role: 'compare',
            why: 'A tile that repeats a letter by itself can never be part of any answer.',
          },
          {
            match: 'dup = true',
            note: 'mark the tile broken',
            tone: 'red',
            role: 'update',
            why: 'The outer loop reads this flag to skip the tile.',
          },
          {
            match: 'break',
            note: 'no need to tick the rest',
            tone: 'red',
            role: 'guard',
            why: 'One repeat is enough to throw the tile out.',
          },
          {
            match: 'mask |= bit',
            note: 'tick this letter',
            tone: 'blue',
            role: 'update',
            why: "OR sets the letter's box without touching the others.",
          },
          {
            match: 'if !dup {',
            note: 'was the tile clean?',
            tone: 'green',
            role: 'branch',
            why: 'Only tiles with no repeated letter go into the search: un, iq, ue stay, oo is dropped.',
          },
          {
            match: 'masks = append(masks, mask)',
            note: 'keep only clean tiles',
            tone: 'green',
            role: 'push',
            why: 'Broken tiles are gone before the search starts, so the pick tree is smaller.',
          },
          {
            match: 'res := 0',
            note: 'best length so far: 0',
            tone: 'green',
            role: 'setup',
            why: 'Picking no tiles at all gives length 0, the smallest possible answer.',
          },
          {
            match: 'btMaxLength(masks, 0, 0, &res)',
            note: 'start: nothing glued, from tile 0',
            tone: 'purple',
            role: 'recurse',
            why: 'The root of the pick tree: an empty mask, every tile still allowed. &res lets every pick update the best.',
          },
          {
            match: 'return res',
            note: '4: uniq or ique',
            tone: 'pink',
            role: 'result',
            why: 'After every clash-free pick has been visited, res holds the longest length found.',
          },
          {
            match: 'cnt := bits.OnesCount(path)',
            note: 'length of this pick',
            tone: 'purple',
            role: 'lookup',
            why: "No letter repeats, so the number of ticked boxes equals the glued string's length.",
          },
          {
            match: 'if cnt > *res {',
            note: 'a new best?',
            tone: 'green',
            role: 'compare',
            why: 'Every node of the tree is a valid pick, not just the leaves, so each one is checked against the best.',
          },
          {
            match: '*res = cnt',
            note: 'keep the longer length',
            tone: 'green',
            role: 'update',
            why: 'uniq raises the best to 4; ique later ties it and changes nothing.',
          },
          {
            match: 'for i := idx; i < len(masks); i++ {',
            note: 'try each later tile, in order',
            tone: 'orange',
            role: 'loop',
            why: 'Only later tiles keep the glued order, and each pick is reached exactly once.',
          },
          {
            match: 'if path&masks[i] == 0 {',
            note: 'AND = 0: no shared letter',
            tone: 'orange',
            role: 'compare',
            why: 'A clash like uniq + ue (both have u) crosses that branch out without exploring below it.',
          },
          {
            match: 'btMaxLength(masks, i+1, path|masks[i], res)',
            note: 'OR to glue it, then go on',
            tone: 'green',
            role: 'recurse',
            why: "OR ticks every letter of both, which is exactly the glued string's mask; i+1 keeps later tiles only.",
          },
        ],
        cost: {
          time: 'up to 2ᵐ picks of the m clean tiles, O(1) each',
          space: 'O(m) for the masks and the call depth',
        },
      },
    },
  ],
};

export default spec;
