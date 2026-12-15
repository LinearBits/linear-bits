/**
 * Structured form of `docs/memory-room-grammar.md` — the Memory Room Grammar.
 *
 * The doc is the single source of truth; `scripts/build-memory-room-grammar.mts`
 * parses it into this shape so the Memory Language page renders the grammar
 * instead of re-typing it. Inline text keeps its markdown (`**bold**`,
 * `_italic_`, `` `code` ``, `[text](url)`, `§3.2` references) and is rendered
 * by the page's inline renderer.
 */

export type GrammarListItem = {
  /** Inline markdown. */
  text: string;
  /** `- [ ]` / `- [x]` checklist items; absent for plain bullets. */
  checked?: boolean;
  /** Nested blocks (a nested list, rarely a paragraph). */
  children?: GrammarBlock[];
};

export type GrammarBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: GrammarListItem[] }
  | { kind: 'table'; header: string[]; rows: string[][] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'heading'; level: 4 | 5 | 6; text: string }
  | { kind: 'rule' };

export type GrammarSection = {
  /** Stable anchor id: `1`, `3-1`, `3a`, `5-implementation-props`, `amendment-log`. */
  id: string;
  /** The doc's own number — `1`, `3.1`, `3a` — or null for unnumbered subsections. */
  number: string | null;
  /** Inline markdown title, without the number. */
  title: string;
  /** `##` = 2, `###` = 3. */
  level: 2 | 3;
  blocks: GrammarBlock[];
};

export type MemoryRoomGrammar = {
  /** e.g. `v2.0`, from the `# … — vX.Y` header. */
  version: string;
  /** The doc's `# ` title. */
  title: string;
  /** Blocks before the first `##`. */
  intro: GrammarBlock[];
  /** Every `##` and `###` section, in document order (flat; nest by `level`). */
  sections: GrammarSection[];
  /** Repo-relative source path, for the page footer. */
  sourcePath: string;
  sourceLines: number;
};

/* ------------------------------------------------------------ showcase */

/**
 * The lightweight, plain-text manifest the public Memory Language showcase
 * renders (guests and signed-in learners). Derived from the same doc by the
 * generator so it never drifts from the grammar, but a few KB instead of the
 * whole spec — markdown stripped, section references removed.
 */
type ShowcaseCharacter = {
  /** Character registry key (portrait lookup), `null` for Mr. Null. */
  key: string;
  name: string;
  emoji: string;
  /** Owners: the technique kept, plainly. Humans: the emotional home range. */
  role: string;
  /** "Recognize at a glance" / canonical look — how to spot them. */
  look: string;
};

type ShowcaseBeacon = {
  id: string;
  name: string;
  family: string;
  meaning: string;
};

type ShowcaseSetting = {
  structure: string;
  room: string;
  /** The room's built-in furniture, first clause — the card's one line. */
  detail: string;
};

type ShowcaseProp = {
  id: string;
  idea: string;
  rooms: string;
};

type ShowcaseState = {
  event: string;
  meaning: string;
  /** The whole face-and-body recipe, plain. */
  cue: string;
  /** Every carrier, plain — not just the first. */
  carriedBy: string;
};

type ShowcaseModifier = {
  name: string;
  cue: string;
  /** What the student infers in code. */
  infers: string;
  /** Confusable with → the guard. */
  guard: string;
};

export type ShowcaseInference = {
  id: string;
  name: string;
  meaning: string;
  observation: string;
  inference: string;
  hops: 1 | 2;
  code: string;
  when: string;
  guard: string;
  budget: string;
  prompt: string;
  question: string;
  hint: string;
  nearMiss: string;
  nearMissRequires: string;
};

type ShowcaseDifficulty = {
  difficulty: string;
  color: string;
  stripes: string;
};

type ShowcaseClimb = {
  complexity: string;
  cue: string;
};

export type MemoryLanguageShowcase = {
  version: string;
  owners: ShowcaseCharacter[];
  humans: ShowcaseCharacter[];
  beacons: ShowcaseBeacon[];
  modifiers: ShowcaseModifier[];
  inferences: ShowcaseInference[];
  settings: ShowcaseSetting[];
  props: ShowcaseProp[];
  states: ShowcaseState[];
  tones: { register: string; feels: string }[];
  difficulties: ShowcaseDifficulty[];
  climbs: ShowcaseClimb[];
  counts: {
    sections: number;
    examples: number;
    climbs: number;
  };
};
