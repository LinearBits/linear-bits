/**
 * Page-local visual assets for the Memory Language page: the framed climb
 * landscapes, rug tints, tone swatches, slot colours, and glyphs for beacons,
 * settings and props. Everything here is keyed by labels that appear in
 * `docs/memory-room-grammar.md`; the text itself always comes from the doc.
 */

interface ClimbArt {
  /** Matches the doc's `O(…)` label (the backticks stripped). */
  o: string;
  hill: string;
  stairs: readonly { d: string; width?: number }[];
}

const CLIMB_ART: readonly ClimbArt[] = [
  {
    o: 'O(1)',
    hill: 'M0,62 Q30,56 60,58 T120,54',
    stairs: [
      { d: 'M8,66 H88 v-8 h14', width: 2.5 },
      { d: 'M104,58 v-12 M112,58 v-12 M102,46 h12', width: 2 },
    ],
  },
  {
    o: 'O(log n)',
    hill: 'M0,66 Q40,60 120,64',
    stairs: [{ d: 'M10,70 L74,58 L34,48 L82,40 L52,33 L84,27 L66,22 L84,18', width: 2.5 }],
  },
  {
    o: 'O(n)',
    hill: 'M0,68 Q40,64 120,66',
    stairs: [
      {
        d: 'M8,72 h12 v-8 h12 v-8 h12 v-8 h12 v-8 h12 v-8 h12 v-8 h12 v-8 h12 v-8 h10',
        width: 2.5,
      },
    ],
  },
  {
    o: 'O(n log n)',
    hill: 'M0,68 Q40,64 120,66',
    stairs: [
      { d: 'M8,72 h10 v-7 h10 v-7 h10', width: 2.5 },
      { d: 'M38,58 l8,-4 l-6,-4 l8,-3', width: 2 },
      { d: 'M48,47 h10 v-7 h10', width: 2.5 },
      { d: 'M68,40 l8,-4 l-6,-4 l8,-3', width: 2 },
      { d: 'M78,29 h10 v-7 h10 v-7 h10', width: 2.5 },
    ],
  },
  {
    o: 'O(n²)',
    hill: 'M0,70 Q40,66 120,68',
    stairs: [{ d: 'M14,72 H106 V12 H26 V58 H92 V26 H42 V44 H74', width: 2.5 }],
  },
  {
    o: 'O(2ⁿ)',
    hill: 'M0,70 Q40,66 120,68',
    stairs: [
      {
        d: 'M60,74 V60 M60,60 L40,48 M60,60 L80,48 M40,48 L28,36 M40,48 L52,36 M80,48 L68,36 M80,48 L94,36 M28,36 L21,26 M28,36 L34,26 M52,36 L46,26 M52,36 L58,26 M68,36 L62,26 M68,36 L74,26 M94,36 L88,26 M94,36 L101,26',
        width: 2.2,
      },
    ],
  },
  {
    o: 'O(n!)',
    hill: 'M0,70 Q40,66 120,68',
    stairs: [
      {
        d: 'M60,74 V62 M60,62 L12,30 M60,62 L30,24 M60,62 L48,18 M60,62 L66,16 M60,62 L84,20 M60,62 L104,28 M60,62 L114,40 M30,24 L22,14 M30,24 L38,12 M48,18 L44,8 M48,18 L56,8 M84,20 L80,10 M84,20 L92,10',
        width: 2,
      },
    ],
  },
];

/** Normalises a doc time label — "`O(n log n)`" → "O(n log n)" — so art can be matched. */
function normalizeComplexity(label: string): string {
  return label.replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
}

export function climbArtFor(label: string): ClimbArt | undefined {
  const key = normalizeComplexity(label);
  return CLIMB_ART.find((c) => c.o === key);
}

interface RugArt {
  difficulty: 'Easy' | 'Medium' | 'Hard';
  fill: string;
  stripe: string;
}

export const RUG_ART: readonly RugArt[] = [
  { difficulty: 'Easy', fill: '#b7ab95', stripe: '#5b5146' },
  { difficulty: 'Medium', fill: '#b7ab95', stripe: '#5b5146' },
  { difficulty: 'Hard', fill: '#b7ab95', stripe: '#5b5146' },
];

export const TONE_SWATCHES: Readonly<Record<string, { inner: string; outer: string }>> = {
  'Steady craft': { inner: '#ffe9c4', outer: '#c98d3f' },
  'Quiet suspense': { inner: '#cfd8e6', outer: '#39424f' },
  'Warm triumph': { inner: '#ffd98e', outer: '#e08b2d' },
  'Comic chaos': { inner: '#ffb3a0', outer: '#c8452e' },
  'Hushed wonder': { inner: '#b8f0d4', outer: '#1e6e57' },
};

/** Big glyphs for beacon ids (§3.2); unknown ids fall back to their family glyph. */
export const BEACON_GLYPHS: Readonly<Record<string, string>> = {
  'big-head': '🧠',
  'rolled-sheet': '📋',
  'greedy-grab': '🍎',
  minions: '👥',
  'minion-basket': '🧺',
  'sad-return': '🚶',
  barrier: '🚧',
  'gear-nest': '⚙️',
  'family-table': '🪑',
  'shortest-rope': '🪢',
  're-link': '⛓️',
  'shelf-rank': '🏆',
  'booking-board': '🏨',
  'tile-march': '🏁',
  'lamp-carrier': '🏮',
  'looping-footprints': '👣',
  'two-walkers': '🏃',
  'sliding-window': '🪟',
  'two-windows': '🪟',
  'long-arms': '🤸',
  'taller-arrival': '📏',
  'height-lineup': '🧍',
  'too-hot-too-cold': '🌡️',
  'split-staircase': '🪜',
  'shuffled-deck': '🃏',
  'chalk-pair': '🧮',
  'byte-switches': '🎚️',
  'magnifying-glass': '🔍',
  'open-machine': '🔧',
  'null-doorway': '🚪',
};

export const FAMILY_GLYPHS: Readonly<Record<string, string>> = {
  Paradigm: '🧭',
  'Structure-transform': '🔩',
  Traversal: '🗺️',
  'Search & order': '🔎',
  'Data cue': '🧍',
  'Substrate & structure-star': '🔬',
  'Validity marker': '🕳️',
};

/** Setting icons keyed by the leading word(s) of the §5 structure cell. */
const SETTING_GLYPHS: readonly { match: RegExp; glyph: string }[] = [
  { match: /^array/i, glyph: '🫙' },
  { match: /^string/i, glyph: '🔤' },
  { match: /^hash/i, glyph: '🗝️' },
  { match: /^stack/i, glyph: '🍽️' },
  { match: /^queue/i, glyph: '🎟️' },
  { match: /^linked/i, glyph: '⛓️' },
  { match: /^tree/i, glyph: '🪜' },
  { match: /^graph/i, glyph: '📌' },
  { match: /^maze/i, glyph: '🌿' },
  { match: /^grid/i, glyph: '🏁' },
  { match: /^heap/i, glyph: '🏆' },
  { match: /^trie/i, glyph: '🗄️' },
  { match: /^interval/i, glyph: '🏨' },
  { match: /^stream/i, glyph: '📦' },
  { match: /^recursion/i, glyph: '⚙️' },
  { match: /^weighted/i, glyph: '🏮' },
  { match: /^range/i, glyph: '🎚️' },
  { match: /^design/i, glyph: '🔧' },
];

export function settingGlyph(structure: string): string {
  const plain = structure.replace(/[*_`]/g, '').trim();
  return SETTING_GLYPHS.find((s) => s.match.test(plain))?.glyph ?? '🚪';
}

export const OWNER_GLYPHS: Readonly<Record<string, string>> = {
  badger: '🦡',
  gigabyte: '🦖',
  buffer: '🐢',
  null: '🕳️',
};

const STATE_EVENT_GLYPHS: readonly { match: RegExp; glyph: string }[] = [
  { match: /success|returned/i, glyph: '🧺' },
  { match: /fail|dead end/i, glyph: '🚶' },
  { match: /comparison/i, glyph: '🌡️' },
  { match: /invalid/i, glyph: '🚪' },
  { match: /yield|popped/i, glyph: '📏' },
  { match: /rememb|cache/i, glyph: '🧠' },
  { match: /wait/i, glyph: '🎟️' },
  { match: /grab|decisive|greedy/i, glyph: '🍎' },
  { match: /barrier|cut/i, glyph: '🚧' },
  { match: /been here|cycle/i, glyph: '👣' },
];

export function stateEventGlyph(event: string): string {
  const plain = event.replace(/[*_`]/g, '');
  return STATE_EVENT_GLYPHS.find((s) => s.match.test(plain))?.glyph ?? '🎭';
}
