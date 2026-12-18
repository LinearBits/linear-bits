/**
 * The lesson book: what turns a course lesson into the same two-page notebook
 * book a Linear Pad problem opens in. The left page is the lesson's text, the
 * right page its code; the masthead carries the study row a problem has
 * (Animate, Memory Room, Games, Similar, Doodles, Quiz), each shown only when
 * the lesson supplies it.
 *
 * Doodle types mirror Linear Pad's doodle explainer engine. Linear Pad checks
 * at build time that they stay identical, so a scene that type-checks here
 * renders there. Caption text (`DoodleRichText`) supports `[[tone|words]]`
 * highlights and `**words**` emphasis, nothing else.
 */

export type DoodleTone =
  | 'pink'
  | 'blue'
  | 'orange'
  | 'green'
  | 'purple'
  | 'teal'
  | 'yellow'
  | 'red';
export type DoodleInk = DoodleTone | 'ink' | 'faint';
export type DoodleRichText = string;
/** A box value: a number or a very short string (≤ 4 characters). */
export type DoodleCell = number | string;

export type DoodleIcon =
  | 'person'
  | 'robot'
  | 'house'
  | 'building'
  | 'door'
  | 'key'
  | 'lock'
  | 'coin'
  | 'gem'
  | 'gift'
  | 'box'
  | 'backpack'
  | 'book'
  | 'clock'
  | 'flag'
  | 'map'
  | 'tree'
  | 'mountain'
  | 'island'
  | 'water'
  | 'rocket'
  | 'car'
  | 'stairs'
  | 'chart'
  | 'magnifier'
  | 'bulb'
  | 'ticket'
  | 'puzzle'
  | 'letters'
  | 'bomb'
  | 'crown'
  | 'bottle'
  | 'cards'
  | 'shelf'
  | 'phone'
  | 'trophy'
  | 'calendar'
  | 'dice'
  | 'server'
  | 'folder'
  | 'camera'
  | 'roller'
  | 'chain'
  | 'scroll'
  | 'plates'
  | 'scale'
  | 'envelope'
  | 'tictactoe';

/** A short boxed fact under the drawing: label ≤ 12, value ≤ 20. */
export interface DoodleBoardChip {
  label: string;
  value: string;
  tone?: DoodleTone;
}

/** Queue / stack / list under the drawing: label ≤ 8, ≤ 8 items of ≤ 4 chars. */
export interface DoodleStrip {
  label: string;
  items: string[];
}

/** One handwritten line at the bottom of the drawing (≤ 64). */
export interface DoodleSay {
  text: string;
  tone?: DoodleInk;
}

export interface DoodleStoryScene {
  kind: 'story';
  headline?: string;
  props: {
    icon: DoodleIcon;
    label: string;
    sub?: string;
    tone: DoodleTone;
    badge?: string;
  }[];
  arrows?: { from: number; to: number; label?: string; tone?: DoodleInk; dashed?: boolean }[];
  footer?: string;
}

export interface DoodleCardsScene {
  kind: 'cards';
  headline?: string;
  cards: {
    title: string;
    lines: string[];
    value?: string;
    tone: DoodleTone;
    icon?: DoodleIcon;
    wins?: boolean;
  }[];
  footer?: string;
}

export interface DoodleGrowthScene {
  kind: 'growth';
  headline?: string;
  rows: { left: string; right: string }[];
  icon?: DoodleIcon;
  mood?: 'happy' | 'worried' | 'dizzy';
  footer?: string;
}

export interface DoodleArrayFrame {
  hint: string;
  values?: DoodleCell[][];
  fresh?: boolean;
  pointers?: { row?: number; at: number; label: string; tone: DoodleTone }[];
  marks?: {
    row?: number;
    from: number;
    to?: number;
    tone: DoodleInk;
    style?: 'fill' | 'ring' | 'cross' | 'bracket' | 'done' | 'water';
    level?: number;
  }[];
  hops?: {
    row?: number;
    from: number;
    to: number;
    tone: DoodleTone;
    label?: string;
    both?: boolean;
  }[];
  links?: { from: [number, number]; to: [number, number]; tone: DoodleTone; label?: string }[];
  strip?: DoodleStrip;
  board?: DoodleBoardChip[];
  say?: DoodleSay;
}

export interface DoodleArrayScene {
  kind: 'array';
  headline?: string;
  display?: 'cells' | 'bars';
  rows: { label?: string; values: DoodleCell[]; showIndex?: boolean }[];
  showIndex?: boolean;
  frames: DoodleArrayFrame[];
}

export interface DoodleGridFrame {
  hint: string;
  values?: DoodleCell[][];
  fresh?: boolean;
  marks?: {
    r: number;
    c: number;
    r2?: number;
    c2?: number;
    tone: DoodleInk;
    style?: 'fill' | 'ring' | 'cross' | 'done';
  }[];
  arrows?: { from: [number, number]; to: [number, number]; tone: DoodleTone; label?: string }[];
  path?: { cells: [number, number][]; tone: DoodleTone };
  strip?: DoodleStrip;
  board?: DoodleBoardChip[];
  say?: DoodleSay;
}

export interface DoodleGridScene {
  kind: 'grid';
  headline?: string;
  rowLabels?: string[];
  colLabels?: string[];
  cells: DoodleCell[][];
  gaps?: { cols?: number[]; rows?: number[] };
  frames: DoodleGridFrame[];
}

export interface DoodleGraphFrame {
  hint: string;
  nodes?: Record<string, 'current' | 'visited' | 'frontier' | 'done' | 'dim'>;
  tones?: Record<string, DoodleTone>;
  tags?: Record<string, string>;
  labels?: Record<string, string>;
  halos?: Record<string, number>;
  hide?: string[];
  edges?: { from: string; to: string; tone: DoodleInk; style?: 'bold' | 'dashed' | 'cross' }[];
  strip?: DoodleStrip;
  board?: DoodleBoardChip[];
  say?: DoodleSay;
}

export interface DoodleGraphScene {
  kind: 'graph';
  headline?: string;
  directed?: boolean;
  nodes: { id: string; x: number; y: number }[];
  edges: {
    from: string;
    to: string;
    weight?: number | string;
    hidden?: boolean;
    directed?: boolean;
  }[];
  frames: DoodleGraphFrame[];
}

/** One curve of a plot, already sampled: 2–240 [x, y] points in drawing order. */
export interface DoodlePlotCurve {
  points: [number, number][];
  tone: DoodleTone;
  /** ≤ 14, written beside the curve's last point. */
  label?: string;
  dashed?: boolean;
}

/**
 * One frame of a plot. Like every doodle frame it describes its overlays from
 * scratch; the curves stay put.
 */
export interface DoodlePlotFrame {
  hint: string;
  /** Curves (by index) drawn in this frame. Default: all of them. */
  show?: number[];
  /** Dots; `open` draws a hollow dot (a hole in the graph). label ≤ 12 */
  points?: { x: number; y: number; tone: DoodleTone; label?: string; open?: boolean }[];
  /** Straight lines: a secant, a tangent, a guide down to an axis. label ≤ 12 */
  segments?: {
    from: [number, number];
    to: [number, number];
    tone: DoodleInk;
    label?: string;
    dashed?: boolean;
  }[];
  /** Upright boxes standing on y = 0 (Riemann rectangles); ≤ 48. */
  bars?: { x: number; width: number; height: number; tone: DoodleTone }[];
  /** Shades the area between a curve and y = 0 from x = from to x = to. */
  shade?: { curve: number; from: number; to: number; tone: DoodleTone };
  board?: DoodleBoardChip[];
  say?: DoodleSay;
}

/** A function graph on labelled axes: limits, slopes, areas, extrema. */
export interface DoodlePlotScene {
  kind: 'plot';
  headline?: string;
  /** Axis ranges in plot units; labels ≤ 6. */
  x: { min: number; max: number; label?: string };
  y: { min: number; max: number; label?: string };
  curves: DoodlePlotCurve[];
  frames: DoodlePlotFrame[];
}

export type DoodleCodeRole =
  | 'setup'
  | 'guard'
  | 'loop'
  | 'branch'
  | 'lookup'
  | 'store'
  | 'update'
  | 'move'
  | 'compare'
  | 'sort'
  | 'recurse'
  | 'push'
  | 'pop'
  | 'result';

export interface DoodleCodeScene {
  kind: 'code';
  /** One of the lesson's `code` blocks, verbatim. */
  code: string;
  notes: {
    match: string;
    note: string;
    tone: DoodleTone;
    role?: DoodleCodeRole;
    why?: DoodleRichText;
  }[];
  cost: { time: string; space: string };
}

export type DoodleScene =
  | DoodleStoryScene
  | DoodleCardsScene
  | DoodleGrowthScene
  | DoodleArrayScene
  | DoodleGridScene
  | DoodleGraphScene
  | DoodlePlotScene
  | DoodleCodeScene;

/** Scenes that play frame by frame; an animation uses one of these. */
export type DoodleFramedScene =
  | DoodleArrayScene
  | DoodleGridScene
  | DoodleGraphScene
  | DoodlePlotScene;

export interface DoodleStep {
  /** kebab-case, unique in its explainer. */
  id: string;
  /** Trail name, ≤ 22. */
  label: string;
  /** ≤ 42. */
  title: string;
  tone: DoodleTone;
  /** 1–3 paragraphs, each ≤ 280 characters. */
  body: DoodleRichText[];
  /** Sticky note, ≤ 160. */
  note?: DoodleRichText;
  scene: DoodleScene;
}

/** A two-character comic: the first panel is speaker `a`, the second `b`. */
export interface PackLessonComicPanel {
  speaker: 'a' | 'b';
  mood: 'happy' | 'smug' | 'worried';
  code: string;
  output: string;
  bubble: string;
}

export interface PackLessonQuizQuestion {
  prompt: string;
  /** 2–4 choices. */
  choices: readonly string[];
  answerIndex: number;
  explanation: string;
}

export type PackLessonNotebookTone = 'pink' | 'blue' | 'orange' | 'green' | 'purple';

export interface PackLessonAnatomyLine {
  code: string;
  note?: string;
  tone?: PackLessonNotebookTone;
}

export interface PackLessonAnatomy {
  title: string;
  lines: readonly PackLessonAnatomyLine[];
  caption: string;
}

export interface PackLessonNestedCircles {
  title: string;
  outer: string;
  chain: readonly string[];
  aside: string;
  caption: string;
}

export interface PackLessonVerbFlowEntry {
  verb: string;
  value: string;
  render: string;
  tone: PackLessonNotebookTone;
}

export interface PackLessonVerbFlow {
  title: string;
  format: string;
  verbs: readonly PackLessonVerbFlowEntry[];
  output: string;
  caption: string;
}

/**
 * Optional study material a lesson brings to its book. Text and code stay in
 * `blocks`; everything here is extra and appears only when supplied.
 */
export interface PackLessonBook {
  /** Definition box around the lesson's first paragraph: the bold keyword and 1–4 short examples (≤ 32 chars). */
  definition?: { keyword: string; examples: readonly string[] };
  /** Annotated code anatomy diagram rendered above the lesson's syntax cheat-sheet table. */
  anatomy?: PackLessonAnatomy;
  /** Nested-circles call/evaluation chain diagram rendered beside the anatomy figure. */
  nestedCircles?: PackLessonNestedCircles;
  /** Format-verb flow diagram rendered beneath the lesson's primary runnable code block. */
  verbFlow?: PackLessonVerbFlow;
  /** Two-panel comic drawn over the lesson's first `warn` callout. */
  comic?: { title: string; panels: readonly [PackLessonComicPanel, PackLessonComicPanel] };
  /** "Check your knowledge" quiz on the masthead: 3–6 questions. */
  quiz?: readonly PackLessonQuizQuestion[];
  /** Animate: one framed doodle scene (2–16 frames) the learner plays like a problem's animation. */
  animation?: DoodleStep;
  /** Doodles: a 5–12 step doodle explainer ending on one of the lesson's code blocks. */
  doodles?: { title: string; kicker: string; steps: readonly DoodleStep[] };
  /** Games: a Linear Pad Dojo game id that drills the lesson's idea. */
  game?: string;
  /** Similar: 1–6 item ids, in this pack or Linear Pad's catalog, that teach a related idea. */
  similar?: readonly string[];
}
