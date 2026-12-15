import type { GridFrame, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: arr = ["un", "iq", "ue", "oo"] → 4 ("uniq" or "ique").
 * Instrumented trace of the mask-state list (old picks = the ones made before the tile):
 *   start  [""(0)], best 0
 *   un: "" + un → un(2), best 2                       → 2 picks
 *   iq: "" + iq → iq(2) · un + iq → uniq(4), best 4    → 4 picks
 *   ue: "" + ue → ue(2) · un clash on u · iq + ue → ique(4) · uniq clash on u → 6 picks
 *   oo: o twice inside the tile → skipped. Answer 4.
 * Tiles with no shared letters double the list: 1 → 2, 4 → 16, 10 → 1,024, 16 → 65,536 picks.
 */

type Row = SpecCell[];
const blank: Row = ['', '', '', '', '', '', ''];
// columns: pick, e, i, n, q, u, len
const pick0: Row = ['""', '', '', '', '', '', 0];
const un: Row = ['un', '', '', 1, '', 1, 2];
const iq: Row = ['iq', '', 1, '', 1, '', 2];
const uniq: Row = ['uniq', '', 1, 1, 1, 1, 4];
const ue: Row = ['ue', 1, '', '', '', 1, 2];
const ique: Row = ['ique', 1, 1, '', 1, 1, 4];

type Board = NonNullable<GridFrame['board']>;
const chips = (tile: string, old: string, best: number): Board => [
  { label: 'tile', value: tile, tone: 'orange' },
  { label: 'old picks', value: old, tone: 'purple' },
  { label: 'best', value: `${best}`, tone: 'green' },
];
const checking = (r: number): NonNullable<GridFrame['marks']>[number] => ({
  r,
  c: 0,
  c2: 6,
  tone: 'purple',
  style: 'ring',
});
const added = (r: number): NonNullable<GridFrame['marks']>[number] => ({
  r,
  c: 0,
  c2: 6,
  tone: 'green',
  style: 'fill',
});

const listGrid = {
  kind: 'grid' as const,
  rowLabels: ['0', '1', '2', '3', '4', '5'],
  colLabels: ['pick', 'e', 'i', 'n', 'q', 'u', 'len'],
  gaps: { cols: [0, 5] },
};

const spec: ScribbleSpec = {
  itemId: 'imp-37-maximum-length-of-a-concatenated-string-with-uni',
  solution: {
    approachId: 'mask-state-dynamic-programming',
    label: 'Mask-state dynamic programming',
    file: 'variants/mask-state-dynamic-programming.go',
  },
  title: 'Max Unique Concat by keeping every pick',
  kicker: 'A growing list of clash-free picks, and each tile tries to join them',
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
        footer: 'This time: write down every clash-free pick as we go.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Search a tree, or keep a list?',
      tone: 'pink',
      body: [
        'The main way grows one pick at a time, tile by tile, and backs off the moment two tiles share a letter.',
        'This way writes [[green|every clash-free pick]] in a list. Each new tile looks at the picks made before it: if one shares no letter with the tile, a longer copy joins the list.',
      ],
      note: 'No backing up, but the list can get big: it holds every clash-free pick at once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to try the picks',
        cards: [
          {
            title: 'Grow and stop',
            lines: ['add one tile at a time', 'back off at a clash', 'the main way'],
            value: 'O(N) memory',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Keep every pick',
            lines: [
              'a list of clash-free picks',
              'each tile joins old picks',
              'every pick is stored',
            ],
            value: 'O(2ᴺ) memory',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'N = number of tiles. Same answer, 4; we follow the list.',
      },
    },
    {
      id: 'masks',
      label: 'Letter masks',
      title: 'A tick box for every letter',
      tone: 'blue',
      body: [
        'Give each tile a row of tick boxes, one per letter. **un** ticks u and n. This row is a **mask**: the code stores it as one number, 1 bit per letter a to z.',
        'While ticking, if a letter is **already** ticked, the tile repeats a letter by itself. It is skipped before it ever meets the list.',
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
            hint: 'oo: tick o … then o again, already ticked! oo is skipped.',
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
      id: 'join',
      label: 'Old picks stay',
      title: 'Old picks stay; some get a longer copy',
      tone: 'orange',
      body: [
        'A new tile never changes a pick that is already in the list. It only **adds**: for each old pick that shares no letter with it, a copy with the tile glued on.',
        'So after every tile, the list still holds the picks that skip it, plus the new ones that use it.',
      ],
      note: 'Sharing a letter is the same clash test as before: AND the two masks, 0 means no shared letter.',
      scene: {
        kind: 'array',
        headline: 'Tile iq meets the picks "" and un',
        showIndex: false,
        rows: [
          { label: 'old picks', values: ['""', 'un'] },
          { label: '+ iq', values: ['', ''] },
        ],
        frames: [
          {
            hint: 'Before tile iq the list holds two picks: "" (nothing) and un. Both stay.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'purple', style: 'ring' }],
            board: [{ label: 'list', value: '2 picks', tone: 'purple' }],
          },
          {
            hint: 'Neither shares a letter with iq, so each gets a copy: iq and uniq.',
            values: [
              ['""', 'un'],
              ['iq', 'uniq'],
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green', label: '+iq' },
              { from: [0, 1], to: [1, 1], tone: 'green', label: '+iq' },
            ],
            board: [{ label: 'list', value: '4 picks', tone: 'green' }],
            say: { text: 'skip the tile, or use it: both kinds are kept', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-un-iq',
      label: 'Tiles un and iq',
      title: 'The list grows: un, then iq',
      tone: 'green',
      body: [
        'Each row of the list is one pick: its letters as ticks and its length. Each tile checks only the [[purple|old picks]], the ones written before it arrived.',
        'Every new row is a mask OR (tick both sets) and a length sum. If it beats [[green|best]], best goes up.',
      ],
      note: 'A pick never meets a tile twice: the copies made by a tile are not checked against that same tile.',
      scene: {
        ...listGrid,
        headline: 'The pick list: ticks and length',
        cells: [pick0, blank, blank, blank, blank, blank],
        frames: [
          {
            hint: 'Start: one pick, the empty one. No letters, length 0. best = 0.',
            marks: [{ r: 0, c: 0, c2: 6, tone: 'purple', style: 'ring' }],
            board: [{ label: 'best', value: '0', tone: 'green' }],
          },
          {
            hint: 'Tile un (n, u) checks pick 0: nothing shared. Pick 1 = un, length 2. best = 2.',
            values: [pick0, un, blank, blank, blank, blank],
            marks: [checking(0), added(1)],
            board: chips('un (n, u)', 'pick 0', 2),
          },
          {
            hint: 'Tile iq checks the old picks 0 and 1. Pick 0 + iq: pick 2 = iq, length 2.',
            values: [pick0, un, iq, blank, blank, blank],
            marks: [checking(0), added(2)],
            board: chips('iq (i, q)', '0 to 1', 2),
          },
          {
            hint: 'Pick 1 (un) + iq: no shared column. Pick 3 = uniq, length 4. best = 4!',
            values: [pick0, un, iq, uniq, blank, blank],
            marks: [checking(1), added(3), { r: 3, c: 6, tone: 'green', style: 'ring' }],
            board: chips('iq (i, q)', '0 to 1', 4),
          },
        ],
      },
    },
    {
      id: 'walk-ue-oo',
      label: 'Tiles ue and oo',
      title: 'Tile ue: two joins, two clashes',
      tone: 'purple',
      body: [
        'Tile **ue** ticks e and u. It checks the four old picks, 0 to 3, one by one. A pick that already ticks [[red|u]] clashes and is skipped.',
        'Then comes **oo**, which was thrown out at the mask step, so it changes nothing.',
      ],
      note: 'In code, originalStates = 4 is counted before the loop, so the rows added during this tile are not checked.',
      scene: {
        ...listGrid,
        headline: 'Tile ue meets picks 0 to 3',
        cells: [pick0, un, iq, uniq, blank, blank],
        frames: [
          {
            hint: 'Tile ue (e, u). The old picks are rows 0 to 3, so those four get checked.',
            marks: [{ r: 0, c: 0, r2: 3, c2: 6, tone: 'purple', style: 'ring' }],
            board: chips('ue (e, u)', '0 to 3', 4),
          },
          {
            hint: 'Pick 0 + ue: nothing shared. Pick 4 = ue, length 2.',
            values: [pick0, un, iq, uniq, ue, blank],
            marks: [checking(0), added(4)],
            board: chips('ue (e, u)', '0 to 3', 4),
          },
          {
            hint: 'Pick 1 (un) already ticks u, and so does ue. Clash: skip it.',
            marks: [checking(1), { r: 1, c: 5, tone: 'red', style: 'ring' }],
            board: chips('ue (e, u)', '0 to 3', 4),
            say: { text: 'shared u → AND ≠ 0 → skip', tone: 'red' },
          },
          {
            hint: 'Pick 2 (iq) + ue: nothing shared. Pick 5 = ique, length 4. A tie: best stays 4.',
            values: [pick0, un, iq, uniq, ue, ique],
            marks: [checking(2), added(5)],
            board: chips('ue (e, u)', '0 to 3', 4),
          },
          {
            hint: 'Pick 3 (uniq) ticks u too. Clash: skip it.',
            marks: [checking(3), { r: 3, c: 5, tone: 'red', style: 'ring' }],
            board: chips('ue (e, u)', '0 to 3', 4),
            say: { text: 'shared u → skip', tone: 'red' },
          },
          {
            hint: 'Tile oo was skipped at the start (o twice). The list ends with 6 picks; best = 4.',
            marks: [
              { r: 3, c: 6, tone: 'green', style: 'done' },
              { r: 5, c: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'picks', value: '6', tone: 'purple' },
              { label: 'best', value: '4', tone: 'green' },
            ],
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
        'The biggest length in the list is [[pink|4]], reached twice: uniq (un + iq) and ique (iq + ue).',
        'best kept track of it along the way, so the code returns **4**.',
      ],
      note: 'uniq + ue would make 6 letters, but u would appear twice, so that pick never made the list.',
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
      id: 'cost',
      label: 'How big a list?',
      title: 'The list can double with each tile',
      tone: 'red',
      body: [
        'If no two tiles share a letter, every old pick gets a copy, so each tile **doubles** the list. N tiles can mean 2ᴺ picks stored at once.',
        'Our tiles clash a lot, so the list stopped at 6.',
      ],
      note: 'Counted by running the Go code on one-letter tiles a, b, c, …',
      scene: {
        kind: 'growth',
        headline: 'If no two tiles share a letter',
        rows: [
          { left: '1 tile', right: '2 picks kept' },
          { left: '4 tiles', right: '16 picks kept' },
          { left: '10 tiles', right: '1,024 picks kept' },
          { left: '16 tiles', right: '65,536 picks kept' },
        ],
        mood: 'worried',
        footer: 'The tree search visits them too, but never stores them.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'states is the pick list: each state is a mask and a length. For each clean tile, the inner loop runs over the old states only and appends a longer copy wherever the masks do not overlap.',
      ],
      note: 'states[index].mask | mask ticks both sets of letters; the lengths just add up.',
      scene: {
        kind: 'code',
        code: "func maxLength(arr []string) int {\n\ttype state struct {\n\t\tmask   uint\n\t\tlength int\n\t}\n\tstates := []state{{}}\n\tbest := 0\n\tfor _, word := range arr {\n\t\tmask := uint(0)\n\t\tvalid := true\n\t\tfor index := 0; index < len(word); index++ {\n\t\t\tbit := uint(1) << (word[index] - 'a')\n\t\t\tif mask&bit != 0 {\n\t\t\t\tvalid = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tmask |= bit\n\t\t}\n\t\tif !valid {\n\t\t\tcontinue\n\t\t}\n\t\toriginalStates := len(states)\n\t\tfor index := 0; index < originalStates; index++ {\n\t\t\tif states[index].mask&mask != 0 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tnext := state{mask: states[index].mask | mask, length: states[index].length + len(word)}\n\t\t\tstates = append(states, next)\n\t\t\tif next.length > best {\n\t\t\t\tbest = next.length\n\t\t\t}\n\t\t}\n\t}\n\treturn best\n}",
        notes: [
          {
            match: 'states := []state{{}}',
            note: 'the list starts with the empty pick',
            tone: 'purple',
            role: 'setup',
            why: 'Every clash-free pick is kept as letters (a mask) plus a length; the empty pick starts it.',
          },
          {
            match: 'best := 0',
            note: 'longest length so far',
            tone: 'green',
            role: 'setup',
            why: 'The empty pick has length 0, so that is the best to beat.',
          },
          {
            match: 'for _, word := range arr',
            note: 'one round per tile',
            tone: 'orange',
            role: 'loop',
            why: 'Each tile gets one chance to join every pick made before it.',
          },
          {
            match: 'mask := uint(0)',
            note: 'this tile’s letters, as bits',
            tone: 'blue',
            role: 'setup',
            why: '26 on/off bits, one per letter, so a whole tile’s letters fit in one number.',
          },
          {
            match: 'valid := true',
            note: 'assume no letter repeats',
            tone: 'red',
            role: 'setup',
            why: 'Turns false if the tile has a letter twice, like oo.',
          },
          {
            match: 'for index := 0; index < len(word)',
            note: 'check each letter of the tile',
            tone: 'blue',
            role: 'loop',
            why: 'Builds the tile’s mask one letter at a time and catches repeats on the way.',
          },
          {
            match: "bit := uint(1) << (word[index] - 'a')",
            note: 'one bit per letter a…z',
            tone: 'blue',
            role: 'setup',
            why: 'u is letter 20, so its bit is 1 << 20.',
          },
          {
            match: 'if mask&bit != 0',
            note: 'letter already ticked: like oo',
            tone: 'red',
            role: 'compare',
            why: 'The bit is already on, so the letter showed up earlier in this same tile.',
          },
          {
            match: 'valid = false',
            note: 'oo: the tile is broken',
            tone: 'red',
            role: 'update',
            why: 'A tile with a repeat can never be part of any answer.',
          },
          {
            match: 'break',
            note: 'stop checking it',
            tone: 'red',
            role: 'guard',
            why: 'One repeat is enough; the other letters don’t matter.',
          },
          {
            match: 'mask |= bit',
            note: 'tick this letter’s bit',
            tone: 'blue',
            role: 'store',
            why: 'un → the u and n bits are both on.',
          },
          {
            match: 'if !valid',
            note: 'skip a broken tile',
            tone: 'red',
            role: 'guard',
            why: 'A broken tile like oo can’t join anything.',
          },
          {
            match: 'continue',
            note: 'on to the next tile',
            tone: 'red',
            role: 'guard',
            why: 'Skip straight to the next tile.',
          },
          {
            match: 'originalStates := len(states)',
            note: 'only picks made before this tile',
            tone: 'purple',
            role: 'setup',
            why: 'Picks added below already hold this tile, so the loop stops at the count from before it.',
          },
          {
            match: 'for index := 0; index < originalStates',
            note: 'each old pick tries the tile',
            tone: 'purple',
            role: 'loop',
            why: 'Every pick made before this tile gets one chance to add it.',
          },
          {
            match: 'if states[index].mask&mask != 0',
            note: 'shared letter: skip this pick',
            tone: 'red',
            role: 'compare',
            why: 'AND of the masks is not 0, so they share a letter: un and ue both have u.',
          },
          {
            match: 'continue',
            note: 'clash: try the next pick',
            tone: 'red',
            role: 'guard',
            why: 'This pick can’t take the tile, but others still might.',
          },
          {
            match: 'next := state{',
            note: 'OR the masks, add the lengths',
            tone: 'green',
            role: 'update',
            why: 'un + iq → uniq: the letters join with OR, and the lengths add up to 4.',
          },
          {
            match: 'states = append(states, next)',
            note: 'the new pick joins the list',
            tone: 'green',
            role: 'push',
            why: 'The list keeps every pick, so it can double each round; that is this method’s memory cost.',
          },
          {
            match: 'if next.length > best',
            note: 'a new best?',
            tone: 'green',
            role: 'compare',
            why: 'uniq has length 4, beating 2.',
          },
          {
            match: 'best = next.length',
            note: 'remember the new best',
            tone: 'green',
            role: 'update',
            why: 'best only goes up, so it ends as the longest clash-free length.',
          },
          {
            match: 'return best',
            note: 'the longest clash-free length',
            tone: 'pink',
            role: 'result',
            why: 'uniq and ique both have 4 letters, so the answer is 4.',
          },
        ],
        cost: {
          time: 'masks O(L), then up to 2ᴺ picks → O(L + 2ᴺ)',
          space: 'every clash-free pick is kept → O(2ᴺ)',
        },
      },
    },
  ],
};

export default spec;
