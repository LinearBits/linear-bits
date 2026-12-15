/*
 * Scribble explainer specs — the data contract for doodle explainers.
 *
 * One file per problem under `../specs/<course>/<itemId>.ts`, default-exporting
 * a `ScribbleSpec`. The file name IS the registry key (the problem's item id);
 * nothing else needs registering. `scribbleSpecs.test.ts` enforces every limit
 * below, so a spec that passes the test fits its doodles.
 *
 * Every other solution a problem ships (its Go `variants/<name>.go` rows) gets
 * its own explainer at `../specs/<course>/<itemId>/<approachId>.ts`, with a
 * `solution` block naming it. It teaches THAT method on the same example as the
 * reference explainer, says early how it differs from the main way, and ends on
 * the alternate's Go source verbatim. The dialog lists the methods side by side.
 *
 * Voice: clear enough for a curious 10-year-old, never boring for a 15-year-old.
 * Tell the problem as a tiny story with real objects, use one small concrete
 * example all the way through (the problem's own test case when it is small),
 * and keep every number in the frames true to what the reference solution
 * actually does on that example.
 *
 * Design problems (a class with methods) are a machine with buttons: the story
 * shows the machine and its buttons, and each frame of a walk is one button
 * press, its first board chips reading `call: get(2)` and `gives: 1`.
 *
 * Shape of a good explainer (7–12 steps):
 *   1. story   — the problem as a picture (props + a question)
 *   2. cards / growth — the obvious idea and why it is slow or wrong
 *   3. the key idea, drawn once
 *   4–n. array / grid / graph walks with frames — the algorithm running on the
 *        example, one frame per meaningful move, each with a one-line hint
 *   n+1. the answer, read off the drawing
 *   last. code — the reference solution, lines matched to the doodles
 *
 * Caption markup (`RichText`): `[[tone|words]]` highlights words in a colour,
 * `**words**` emphasises, and backticks mark inline code. Nothing else is parsed.
 *
 * Frames: every frame describes its overlays from scratch (pointers, marks,
 * hops, board, say…). Only `values` carries forward: a frame without `values`
 * shows the previous frame's numbers, and a cell whose value changed since the
 * previous frame is drawn with the old number crossed out.
 */

export type SpecTone = 'pink' | 'blue' | 'orange' | 'green' | 'purple' | 'teal' | 'yellow' | 'red';
type SpecInk = SpecTone | 'ink' | 'faint';

/** Caption text with `[[tone|highlight]]`, `**emphasis**` and backtick code spans. */
export type RichText = string;

/** A box value: a number or a very short string (≤ 4 characters). */
export type SpecCell = number | string;

export const ICON_NAMES = [
  'person',
  'robot',
  'house',
  'building',
  'door',
  'key',
  'lock',
  'coin',
  'gem',
  'gift',
  'box',
  'backpack',
  'book',
  'clock',
  'flag',
  'map',
  'tree',
  'mountain',
  'island',
  'water',
  'rocket',
  'car',
  'stairs',
  'chart',
  'magnifier',
  'bulb',
  'ticket',
  'puzzle',
  'letters',
  'bomb',
  'crown',
  'bottle',
  'cards',
  'shelf',
  'phone',
  'trophy',
  'calendar',
  'dice',
  'server',
  'folder',
  'camera',
  'roller',
  'chain',
  'scroll',
  'plates',
  'scale',
  'envelope',
  'tictactoe',
] as const;

export type SpecIcon = (typeof ICON_NAMES)[number];

/** A short boxed fact under the drawing: `label: value`. */
export interface SpecBoardChip {
  label: string; // ≤ 12
  value: string; // ≤ 20 (all chips together must still fit the sheet)
  tone?: SpecTone;
}

/**
 * Queue / stack / heap / list contents in order: label ≤ 8, ≤ 8 items of ≤ 4
 * chars. The label decides which item is shaded as "served next": "stack" →
 * the last (top); "queue", "heap", "to do" → the first; any other label (memo,
 * path, notebook…) is a plain list with nothing shaded.
 */
export interface SpecStrip {
  label: string;
  items: string[];
}

/** One handwritten line at the bottom of the drawing. */
export interface SpecSay {
  text: string; // ≤ 64
  tone?: SpecInk;
}

/* ---- story: the problem as a picture ---- */

interface StoryProp {
  icon: SpecIcon;
  label: string; // ≤ 16
  sub?: string; // ≤ 18
  tone: SpecTone;
  /** Tiny tag on the doodle's corner, e.g. "3 kg". ≤ 6 */
  badge?: string;
}

export interface StoryScene {
  kind: 'story';
  headline?: string; // ≤ 48
  props: StoryProp[]; // 1–5
  /** Arrows between props, by index. */
  arrows?: { from: number; to: number; label?: string; tone?: SpecInk; dashed?: boolean }[];
  footer?: string; // ≤ 60
}

/* ---- cards: two or three options side by side ---- */

/** The test also checks every card's text fits its width: with three cards,
    keep titles ≤ 13, lines ≤ 17 and values ≤ 8 characters. */
interface SpecCard {
  title: string; // ≤ 16
  lines: string[]; // ≤ 3 lines, each ≤ 30
  value?: string; // ≤ 12, written big
  tone: SpecTone;
  icon?: SpecIcon;
  /** Circled with a tick; the others fade. */
  wins?: boolean;
}

export interface CardsScene {
  kind: 'cards';
  headline?: string; // ≤ 48
  cards: SpecCard[]; // 2–3
  footer?: string; // ≤ 60
}

/* ---- growth: why trying everything explodes ---- */

export interface GrowthScene {
  kind: 'growth';
  headline?: string; // ≤ 48
  rows: { left: string; right: string }[]; // 2–5; left ≤ 14, right ≤ 22
  icon?: SpecIcon;
  mood?: 'happy' | 'worried' | 'dizzy';
  footer?: string; // ≤ 60
}

/* ---- array: one to three rows of boxes (or bars) ---- */

export interface ArrayFrame {
  hint: string; // ≤ 90, the narration for this frame
  /** Full replacement for every row; carries forward when omitted. */
  values?: SpecCell[][];
  /** A new picture, not an edit: changed boxes are not drawn crossed out. */
  fresh?: boolean;
  /**
   * Arrows under a box: i, j, left, right… label ≤ 6. `at` may be -1 or the
   * row's length — one slot past either end, drawn as a dashed ghost box (a
   * reach that ran off the end, an `i = -1` that fell off the front).
   */
  pointers?: { row?: number; at: number; label: string; tone: SpecTone }[];
  /**
   * fill = coloured-pencil shading, ring = circled, cross = crossed out,
   * bracket = a bracket over the range (a window), done = settled (light
   * green with a tick), water = bars only: fill from the bar top up to `level`.
   * On bars, `fill` with a `level` shades one block from the floor up to that
   * height across the whole range (a rectangle's area, a container's water).
   */
  marks?: {
    row?: number;
    from: number;
    to?: number;
    tone: SpecInk;
    style?: 'fill' | 'ring' | 'cross' | 'bracket' | 'done' | 'water';
    level?: number;
  }[];
  /** Curved arrow over the row from one box to another; `both` for a swap. */
  hops?: {
    row?: number;
    from: number;
    to: number;
    tone: SpecTone;
    label?: string;
    both?: boolean;
  }[];
  /** Arrow from a box in one row to a box in another: [row, index] → [row, index]. label ≤ 10 */
  links?: { from: [number, number]; to: [number, number]; tone: SpecTone; label?: string }[];
  /** Queue / stack / to-do pile under the boxes (scenes with ≤ 2 rows). */
  strip?: SpecStrip;
  board?: SpecBoardChip[]; // ≤ 4, or ≤ 3 with a strip
  say?: SpecSay;
}

export interface ArrayScene {
  kind: 'array';
  headline?: string; // ≤ 48
  /** bars draws numbers as heights (one row of non-negative numbers). */
  display?: 'cells' | 'bars';
  /** 1–3 rows; 1–14 boxes in one row, 1–12 with more; label ≤ 10. A row's
      `showIndex` overrides the scene's (a notebook row under a numbered shelf). */
  rows: { label?: string; values: SpecCell[]; showIndex?: boolean }[];
  /** Index numbers under the boxes (default true). */
  showIndex?: boolean;
  frames: ArrayFrame[]; // 1–16
}

/* ---- grid: DP tables and matrices ---- */

export interface GridFrame {
  hint: string; // ≤ 90
  values?: SpecCell[][]; // full replacement, carries forward when omitted
  /** A new picture, not an edit: changed cells are not drawn crossed out. */
  fresh?: boolean;
  /** Rectangle r..r2 × c..c2 (single cell when r2/c2 omitted). */
  marks?: {
    r: number;
    c: number;
    r2?: number;
    c2?: number;
    tone: SpecInk;
    style?: 'fill' | 'ring' | 'cross' | 'done';
  }[];
  /** Curved arrow between two cells ([row, col]). */
  arrows?: { from: [number, number]; to: [number, number]; tone: SpecTone; label?: string }[];
  /** A route drawn through cell centres. */
  path?: { cells: [number, number][]; tone: SpecTone };
  /** Queue / stack / heap under the grid (the grid shrinks a little to make room). */
  strip?: SpecStrip;
  board?: SpecBoardChip[]; // ≤ 4, or ≤ 3 with a strip
  say?: SpecSay;
}

export interface GridScene {
  kind: 'grid';
  headline?: string; // ≤ 48
  rowLabels?: string[]; // ≤ 4 chars each
  colLabels?: string[]; // ≤ 4 chars each
  cells: SpecCell[][]; // 1–9 rows × 1–10 cols
  /**
   * Split the grid into panels: a gap after each listed column / row index
   * (two maps side by side, or stacked). Cells keep their [row, col] numbers.
   */
  gaps?: { cols?: number[]; rows?: number[] };
  frames: GridFrame[]; // 1–16
}

/* ---- graph: nodes, edges, and a queue/stack strip ---- */

type SpecNodeState = 'current' | 'visited' | 'frontier' | 'done' | 'dim';

export interface GraphFrame {
  hint: string; // ≤ 90
  nodes?: Record<string, SpecNodeState>;
  /** Colour a node (2-colouring, components, groups). */
  tones?: Record<string, SpecTone>;
  /** Little tag by a node: a distance, an in-degree… ≤ 5 */
  tags?: Record<string, string>;
  /** Text written inside a node for this frame instead of its id (a heap slot's value). ≤ 4 */
  labels?: Record<string, string>;
  /** Dashed ring of this radius (same 0–100 units as positions) around a node: a reach. */
  halos?: Record<string, number>;
  /**
   * Nodes not on the page in this frame, with every edge that touches them: a
   * trie branch not built yet, a list node already thrown away.
   */
  hide?: string[];
  edges?: { from: string; to: string; tone: SpecInk; style?: 'bold' | 'dashed' | 'cross' }[];
  strip?: SpecStrip;
  board?: SpecBoardChip[]; // ≤ 3 when a strip is shown, else ≤ 4
  say?: SpecSay;
}

export interface GraphScene {
  kind: 'graph';
  headline?: string; // ≤ 48
  directed?: boolean;
  /** Positions on a 0–100 square; keep nodes ≥ 12 units apart. id ≤ 4 chars. */
  nodes: { id: string; x: number; y: number }[]; // 2–12
  /**
   * `hidden` edges are not drawn until a frame marks them (a copy's links, a
   * union-find parent pointer). `directed` gives one edge an arrowhead in an
   * otherwise undirected graph. When a directed edge runs b → a and another
   * edge a → b exists, that other edge bends aside so both stay visible; a
   * frame mark picks the edge drawn exactly from → to first.
   */
  edges: {
    from: string;
    to: string;
    weight?: number | string;
    hidden?: boolean;
    directed?: boolean;
  }[];
  frames: GraphFrame[]; // 1–16
}

/* ---- plot: a function graph on axes (limits, slopes, areas) ---- */

/** One curve, already sampled: 2–240 [x, y] points in drawing order. */
export interface PlotCurve {
  points: [number, number][];
  tone: SpecTone;
  /** ≤ 14, written beside the curve's last point. */
  label?: string;
  dashed?: boolean;
}

interface PlotFrame {
  hint: string; // ≤ 90
  /** Curves (by index) drawn in this frame. Default: all of them. */
  show?: number[];
  /** Dots; `open` draws a hollow dot (a hole in the graph). label ≤ 12 */
  points?: { x: number; y: number; tone: SpecTone; label?: string; open?: boolean }[];
  /** Straight lines: a secant, a tangent, a guide down to an axis. label ≤ 12 */
  segments?: {
    from: [number, number];
    to: [number, number];
    tone: SpecInk;
    label?: string;
    dashed?: boolean;
  }[];
  /** Upright boxes standing on y = 0 (Riemann rectangles); ≤ 48. */
  bars?: { x: number; width: number; height: number; tone: SpecTone }[];
  /** Shades the area between a curve and y = 0 from x = from to x = to. */
  shade?: { curve: number; from: number; to: number; tone: SpecTone };
  board?: SpecBoardChip[]; // ≤ 4
  say?: SpecSay;
}

export interface PlotScene {
  kind: 'plot';
  headline?: string; // ≤ 48
  /** Axis ranges in plot units; labels ≤ 6. Curves are clipped top and bottom. */
  x: { min: number; max: number; label?: string };
  y: { min: number; max: number; label?: string };
  curves: PlotCurve[]; // 1–4
  frames: PlotFrame[]; // 1–16
}

/* ---- code: the reference solution, matched to the doodles ---- */

/** What a code line does. Type-along and the line explainer draw each role as a
    small glyph (CodeRoleGlyph.tsx) beside the line's note. */
export const CODE_ROLES = [
  'setup', // declare or initialise state
  'guard', // edge case or early exit
  'loop', // walk a range, a list, or until a condition
  'branch', // decide between paths
  'lookup', // read a map, set, table, or array slot
  'store', // write a map, set, table, or array slot
  'update', // change a counter, total, or best-so-far
  'move', // advance or swap pointers, rewire links
  'compare', // test one value against another
  'sort', // put things in order
  'recurse', // call itself, or hand off to a helper
  'push', // add to a stack, queue, heap, or result list
  'pop', // take from a stack, queue, or heap
  'result', // hand the answer back
] as const;

export type CodeRole = (typeof CODE_ROLES)[number];

/** One annotated line of a code scene. */
export interface CodeNote {
  /** A substring of the line the note belongs to (first free match wins). */
  match: string;
  note: string; // ≤ 48 — the doodle's words, shown beside the line
  tone: SpecTone;
  /** What the line does (drawn as a glyph). Set on every note of a spec, or none. */
  role?: CodeRole;
  /** Why this line exists in THIS solution, for the line explainer (RichText, ≤ 160). */
  why?: RichText;
}

export interface CodeScene {
  kind: 'code';
  /** The Go reference solution, verbatim (checked against the catalog) — or,
      in an alternate method's spec, that solution's Go source (checked against
      backend/db/seeds/content_seed.sql). */
  code: string;
  notes: CodeNote[];
  cost: { time: string; space: string }; // each ≤ 60
}

export type SpecScene =
  | StoryScene
  | CardsScene
  | GrowthScene
  | ArrayScene
  | GridScene
  | GraphScene
  | PlotScene
  | CodeScene;

export interface SpecStep {
  id: string; // kebab-case, unique in the spec
  label: string; // trail name, ≤ 22
  title: string; // ≤ 42
  tone: SpecTone;
  body: RichText[]; // 1–3 paragraphs, each ≤ 280 characters
  note?: RichText; // sticky note, ≤ 160
  scene: SpecScene;
}

/** The alternate solution an explainer teaches, as its content row names it. */
interface SpecSolution {
  /** The row's approach id; also the spec's file name. */
  approachId: string;
  /** The row's approach label, verbatim (the method picker shows it). */
  label: string;
  /** The row's Go file, `variants/<name>.go`. */
  file: string;
}

/** One entry in the dialog's method picker; the reference has no approachId. */
export interface SpecMethod {
  approachId?: string;
  label: string;
}

export interface ScribbleSpec {
  itemId: string;
  /** Only on an alternate method's explainer. */
  solution?: SpecSolution;
  /**
   * Written by `npm run export-scribble-specs` onto a reference spec whose
   * problem has alternate explainers (reference first). Never authored.
   */
  methods?: SpecMethod[];
  /** Banner, e.g. "How Two Sum works". ≤ 40 */
  title: string;
  /** One-line story hook under the banner. ≤ 80 */
  kicker: string;
  steps: SpecStep[]; // 7–12, exactly one code step, and it is the last
}
