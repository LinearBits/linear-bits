/**
 * The authored Memory Room spec — one room sentence per problem, in the shape
 * the v2.0 grammar defines (`docs/memory-room-grammar.md` §2, §10).
 *
 * These are the ENCODING of a room, not a description of a painting: the spec
 * says what the room means, the plate is one render of it. The two can be a
 * grammar generation apart (the v2.0 specs were authored before the v2.0 art
 * was rendered), which is why a room's plate alignment (`aligned` | `legacy` |
 * `unknown`) is a first-class field rather than an assumption.
 *
 * Specs are generated from the asset workstation into a server-owned export.
 * Entitled clients request one canonical room at a time; browser bundles carry
 * only these structural types and the public Memory Language showcase.
 */

import { hasOwn } from '@/lib/runtime/hasOwn';

/** The five emotional registers a room may run in (grammar §8a). */
export const MEMORY_ROOM_REGISTERS = [
  'hushed wonder',
  'quiet suspense',
  'steady craft',
  'comic chaos',
  'warm triumph',
] as const;

/**
 * Worst-case time buckets the climb picture can draw (grammar §7a). The raw
 * complexity strings in the specs are free text (130 distinct values), so
 * anything that groups or filters by complexity must bucket first — see
 * {@link memoryRoomClimbKey}.
 */
export type MemoryRoomClimbKey =
  | 'O(1)'
  | 'O(log n)'
  | 'O(n)'
  | 'O(n log n)'
  | 'O(n²)'
  | 'O(2ⁿ)'
  | 'O(n!)';

/** The staircase each bucket draws in the room's framed climb picture (§7a). */
export const MEMORY_ROOM_CLIMB_RUNS: Readonly<Record<MemoryRoomClimbKey, string>> = {
  'O(1)': 'no-climb',
  'O(log n)': 'short-switchback',
  'O(n)': 'one-straight-run',
  'O(n log n)': 'run-with-switchback-landings',
  'O(n²)': 'run-doubling-back',
  'O(2ⁿ)': 'stairs-splitting-at-every-landing',
  'O(n!)': 'fan-at-every-landing',
};

/** Catalog difficulty; the visible mnemonic is the border stripe count (§7). */
export type MemoryRoomRug = Readonly<{
  color: 'green' | 'amber' | 'red';
  stripes: 1 | 2 | 3;
  difficulty: string;
}>;

type MemoryRoomAnchor = Readonly<{
  /** Owner id (`badger` | `gigabyte` | `buffer` | `mr-null`) when one is bound. */
  owner: string | null;
  /** Beacon id when the technique is carried by an archetype instead. */
  beacon: string | null;
  /** Cast humans performing it — two entries for a co-anchor pair. */
  performers: readonly string[];
  /** The one verb of the room, frozen mid-move. */
  action: string;
  /** Expression cue when the anchor has a face. */
  face: string | null;
}>;

type MemoryRoomSupport = Readonly<{
  owner: string | null;
  beacon: string | null;
  performers: readonly string[];
  doing: string;
  face: string | null;
}>;

/** A beacon-free human carrying the room's reaction (grammar §3.4 rule 6). */
type MemoryRoomWitness = Readonly<{
  human: string;
  doing: string;
  face: string | null;
}>;

type MemoryRoomModifier = Readonly<{
  /** Normalised cue name — `sorting`, `visited or seen`, `running total`… */
  name: string;
  /** Where it is staged on the data or the setting. */
  where: string;
}>;

type MemoryRoomProp = Readonly<{
  /** Implementation-prop id from the asset lexicon. */
  id: string;
  where: string;
}>;

export type MemoryRoomInference = Readonly<{
  id: string;
  evidence: string;
  consequence: string;
  participants: readonly string[];
}>;

type MemoryRoomTone = Readonly<{
  register: string;
  intensity: string;
  light: string;
  /** True when the room's primary light is a deep lamp pool, not the door wash. */
  deepSource: boolean;
}>;

/** The four recall questions a room must answer (grammar §15). */
type MemoryRoomProbe = Readonly<{
  room: string;
  who: string;
  impossible: string;
  means: string;
}>;

/** One complete room sentence. */
export type MemoryRoomSpec = Readonly<{
  /** Catalog item or plugin id this room encodes. */
  id: string;
  /** Setting id — the invariant-carrying structure as furniture (§5). */
  setting: string;
  /** Scene kit — the anchor id rooms are grouped and rendered by. */
  kit: string;
  settingLine: string;
  anchor: MemoryRoomAnchor;
  support: readonly MemoryRoomSupport[];
  /** Every human in frame, most prominent first. */
  cast: readonly string[];
  witness: MemoryRoomWitness | null;
  /** Mr. Null's doorway staging, when invalidity is part of the idea. */
  nullMarker: string | null;
  /** The problem's input/target, staged as objects or data-people (§6). */
  data: string;
  modifiers: readonly MemoryRoomModifier[];
  inferences?: readonly MemoryRoomInference[];
  props: readonly MemoryRoomProp[];
  /** The five-word turn — the solution's insight in one breath. */
  turn: string;
  /** The one impossible, anchor-entangled detail (§8). */
  oddity: string;
  tone: MemoryRoomTone;
  /** Worst-case time of the reference solution, as authored. */
  climb: string;
  climbKey: MemoryRoomClimbKey;
  /** The canonical wrong turn, as a boarded door (§8b). */
  trap: string | null;
  rug: MemoryRoomRug;
  probe: MemoryRoomProbe;
}>;

/**
 * The statically-imported half: everything needed to LIST, FILTER, GROUP and
 * COMPARE rooms without loading a sentence. Kept deliberately small — the full
 * spec lives in a per-setting shard.
 */
export type MemoryRoomSpecSummary = Readonly<{
  id: string;
  /** Which lazy shard holds this room's full sentence. */
  shard: string;
  setting: string;
  kit: string;
  turn: string;
  owner: string | null;
  beacon: string | null;
  performers: readonly string[];
  cast: readonly string[];
  register: string;
  intensity: string;
  climbKey: MemoryRoomClimbKey;
  /** Prop ids in play, for the compare view's set difference. */
  props: readonly string[];
  /** Normalised modifier names, same reason. */
  modifiers: readonly string[];
  witness: string | null;
  hasNull: boolean;
  hasTrap: boolean;
  rug: MemoryRoomRug;
}>;

export type MemoryRoomLexiconSetting = Readonly<{
  id: string;
  name: string;
  structure: string;
}>;

export type MemoryRoomLexiconBeacon = Readonly<{
  id: string;
  name: string;
  family: string;
  meaning: string;
  infers?: string;
  guard?: string;
}>;

export type MemoryRoomLexiconProp = Readonly<{
  id: string;
  group: string;
  idea: string;
  infers?: string;
}>;

export type MemoryRoomLexiconCharacter = Readonly<{
  id: string;
  name: string;
  kind: 'owner' | 'human';
}>;

/** Only vocabulary referenced by one paid Memory Room response. */
export type MemoryRoomReferencedLexicon = Readonly<{
  version: string;
  settings: readonly MemoryRoomLexiconSetting[];
  beacons: readonly MemoryRoomLexiconBeacon[];
  props: readonly MemoryRoomLexiconProp[];
  characters: readonly MemoryRoomLexiconCharacter[];
}>;

/** Server-authoritative payload for one canonical paid Memory Room. */
export type MemoryRoomPayload = Readonly<{
  itemId: string;
  spec: MemoryRoomSpec;
  summary: MemoryRoomSpecSummary;
  referencedLexicon: MemoryRoomReferencedLexicon;
}>;

/** Big-O terms in a string, inner text only. Tolerates one level of nesting (`log(max)`). */
const BIG_O_TERM = /o\(((?:[^()]|\([^()]*\))*)\)/g;

/**
 * Climb buckets in ASCENDING cost — a term's rank is its index, and the worst
 * rank in a string wins. The order is the cost order, not the order the shapes
 * happen to be written in: `O(log n)` sits BELOW `O(n)`, so "O(n) build ·
 * O(log n) pick" reports the linear build rather than the logarithmic pick.
 */
const CLIMB_BY_RANK: readonly MemoryRoomClimbKey[] = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n²)',
  'O(2ⁿ)',
  'O(n!)',
];

function climbRank(term: string): number {
  if (/n!|factorial/.test(term)) return 6;
  // Any `^<letter>` is exponential (2^n, 4^n, k^n, 2^active); `n^2` and `n^3`
  // are `^<digit>` and fall through to the quadratic test below.
  if (/\^[a-z]|2ⁿ|ⁿ/.test(term)) return 5;
  if (
    /n\^2|n²|n\^3|n³|n·m|m·n|n\*m|m\*n|^nm$|v\*e|v·e|rows\*cols|r\*c|w\*h|\|[^|]+\|[·*×]\s*\|/.test(
      term,
    )
  ) {
    return 4;
  }
  // A variable immediately before `log`, with or without a separator: n log n,
  // m log m, E log V, t log t, n·log(max).
  if (/[a-z\d)|][·*×]?log/.test(term)) return 3;
  if (/log/.test(term)) return 1;
  if (/^1/.test(term)) return 0;
  return 2;
}

/**
 * Bucket a free-text complexity into one of the seven climb pictures (§7a).
 *
 * **Worst term wins.** §7a says the climb frame draws the reference solution's
 * WORST case, and the authored strings routinely name more than one — "O(n²)
 * worst; O(n log n) average", "O(n), O(1) per lookup", "O(1) lookup · O(n log n)
 * per suggest". So every big-O term in the string is ranked and the worst one
 * decides; reading left-to-right and stopping at the first hit gets several of
 * them backwards.
 *
 * This is a corrected transcription of `climbKey()` in the asset workstation's
 * `tools/lib.mjs`, which tested the logarithmic cases first and enumerated
 * variable pairs by hand. That mis-bucketed rooms in both directions: `O(n³)`
 * as `O(n)`, `O(n² log n)` and `O(m log n)` as `O(log n)`, quick-sort's "O(n²)
 * worst; O(n log n) average" as `O(n log n)` — the exact averaging §7a forbids —
 * and "O(n), O(1) per lookup" as `O(1)`. The panel rendered the raw string
 * beside a staircase contradicting it. **If the workstation's copy is fixed,
 * re-compare the two**: they are meant to agree.
 *
 * Anything unrecognised reads as `O(n)`, not `O(1)`: an unfamiliar complexity is
 * far more likely to be linear than free.
 */
export function memoryRoomClimbKey(complexity: string | null | undefined): MemoryRoomClimbKey {
  const text = String(complexity ?? '')
    .replace(/\s+/g, '')
    .toLowerCase();
  if (!text) return 'O(n)';

  let worst = -1;
  for (const match of text.matchAll(BIG_O_TERM)) {
    worst = Math.max(worst, climbRank(match[1] ?? ''));
  }
  // A string that never spells `O(...)` is still a complexity — rank it whole.
  if (worst < 0) worst = climbRank(text);
  return CLIMB_BY_RANK[worst] ?? 'O(n)';
}

const RUG_BY_DIFFICULTY: Readonly<Record<string, Omit<MemoryRoomRug, 'difficulty'>>> = {
  easy: { color: 'green', stripes: 1 },
  medium: { color: 'amber', stripes: 2 },
  hard: { color: 'red', stripes: 3 },
};

/** The rug is read off catalog difficulty, never authored in the spec (§7). */
export function memoryRoomRug(difficulty: string | null | undefined): MemoryRoomRug {
  const key = (difficulty ?? '').trim().toLowerCase();
  const tint =
    (hasOwn(RUG_BY_DIFFICULTY, key) ? RUG_BY_DIFFICULTY[key] : undefined) ??
    RUG_BY_DIFFICULTY.medium!;
  return { ...tint, difficulty: difficulty?.trim() || 'Medium' };
}

export function memoryRoomRugLabel(rug: MemoryRoomRug): string {
  return `${rug.difficulty} · ${rug.stripes} border stripe${rug.stripes === 1 ? '' : 's'}`;
}

/**
 * Split a spec's `performer` field into cast ids.
 *
 * A co-anchor pair is authored as one comma string (`"leo, bruno"`), so a
 * naive `cast.includes(performer)` misses those rooms entirely.
 */
export function memoryRoomPerformers(performer: string | null | undefined): readonly string[] {
  if (!performer) return [];
  return performer
    .split(/[,+]/)
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length > 0 && name !== 'none');
}

/**
 * The seven helper cues §3.3 defines, and every spelling the corpus uses for
 * them. Two families drifted into three names each — `visited` / `visited or
 * seen` / `Visited or seen`, and `running total` / `prefix accumulation` /
 * `running total or prefix accumulation` — so a facet built from the raw names
 * shows the same cue two or three times and a comparison reports two rooms as
 * differing when they run the identical helper.
 */
const MODIFIER_ALIASES: Readonly<Record<string, string>> = {
  'visited or seen': 'visited',
  'prefix accumulation': 'running total',
  'running total or prefix accumulation': 'running total',
  'duplicate detection': 'duplicates',
  'frequency counting': 'counting',
};

/**
 * Fold an authored modifier name onto one spelling.
 *
 * `modifiers[].name` is free text in the workstation and has drifted in case
 * and in wording; it can only be used as a facet after this runs. Anything
 * unrecognised passes through lower-cased rather than being dropped — the
 * corpus has one freeform staging phrase in this field, and showing it is
 * better than silently losing a cue the room genuinely stages.
 */
export function normalizeMemoryRoomModifier(name: string): string {
  const text = name.trim().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
  // Own keys only: a free-text `constructor` must not resolve to Object.prototype's.
  return (hasOwn(MODIFIER_ALIASES, text) ? MODIFIER_ALIASES[text] : undefined) ?? text;
}
