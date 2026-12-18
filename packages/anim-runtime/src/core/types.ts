import type { ComponentType } from 'react';

export type Tone = 'default' | 'good' | 'bad';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export interface Move {
  type: string;
  note: string;
  caption: string;
  team?: number;
  tone?: Tone;
}

export interface Frame<S = unknown> {
  move: Move;
  state: S;
}

export interface SampleInput<I = unknown> {
  id: string;
  label: string;
  value: I;
  /** Plain-language note shown in the problem info popover. */
  hint?: string;
}

export type RunnerJsonValue =
  | null
  | boolean
  | number
  | string
  | RunnerJsonValue[]
  | { [key: string]: RunnerJsonValue };

/**
 * `normalize: 'sort-inner'` sorts each top-level array element that is itself an
 * array (one level deep, canonical-key order) on BOTH sides before comparing —
 * for answers whose inner order is free (subsets, triplets, anagram groups).
 * With `exact` the outer order stays pinned; with `unordered` it is a multiset.
 */
export type RunnerCaseComparator =
  | { kind: 'exact'; expected: RunnerJsonValue; normalize?: 'sort-inner' }
  | { kind: 'unordered'; expected: RunnerJsonValue[]; normalize?: 'sort-inner' }
  | { kind: 'one-of'; options: RunnerJsonValue[] }
  | { kind: 'topological'; nodeCount: number; edges: Array<[number, number]> }
  // `any-json` is the weakest sound shape check: any parseable value passes,
  // for multi-valid answers that can legitimately be null, a bare scalar, or
  // empty (random picks, "no valid split" nulls). Like every predicate it is
  // excluded from completion evidence.
  | { kind: 'predicate'; predicate: 'truthy' | 'falsy' | 'non-empty' | 'any-json' };

/** A verified runner assertion bound to one authored plugin input. */
export interface RunnerCase {
  id: string;
  inputId: string;
  comparator: RunnerCaseComparator;
}

/** Optional board morph style between frames (FlipFrame). */
export type VizTransition = 'flip' | 'fade' | 'scale' | 'instant';

export interface PluginMeta {
  id: string;
  title: string;
  /** Problem number from the manifest, e.g. "1.6". */
  number?: string;
  difficulty: Difficulty;
  tags: string[];
  source?: string;
  summary: string;
  /** Big-O time bound when known (seeded into content SQL). */
  timeComplexity?: string;
  /** Big-O space bound when known (seeded into content SQL). */
  spaceComplexity?: string;
  /**
   * Frame-to-frame board transition. `instant` skips FlipFrame morphing;
   * other values are reserved for future effect styles (flip is the default).
   */
  transition?: VizTransition;
  /**
   * Static plugins render a single frame-independent view (e.g. a design flow
   * diagram) with no meaningful timeline. Transport / playback controls are
   * hidden and autoplay is skipped when this is set.
   */
  static?: boolean;
  /** Design-topic plugin with architecture diagram (hides transport scrubber). */
  designHybrid?: boolean;
  /**
   * When true, frame-delta chips (Δ from previous / Δ key) are rendered by the
   * View inside its board — VizPanelBody skips the outer strip.
   */
  deltaInCanvas?: boolean;
  /**
   * When true, the View owns its own fit (e.g. React Flow fitView). VizPanelBody
   * skips VizFitBox letterboxing and hands the View the full panel.
   */
  selfFitCanvas?: boolean;
}

export interface PluginViewProps<S = unknown> {
  frame: Frame<S>;
  /**
   * Canvas selection, shared with the Inspector. Currently a graph node index;
   * for non-graph problems treat it as any integer "selected element" id. (To
   * fully generalise, parameterise this on a `Sel` type and widen the workspace
   * store from `number | null`.)
   */
  onSelectNode?: (node: number) => void;
  selectedNode?: number | null;
  /** State keys that changed vs the previous timeline frame (empty on frame 0). */
  changedKeys?: readonly string[];
  /**
   * The timeline frame immediately before `frame`. Null on the first frame.
   * Views that rewrite an array use it to show the value this frame replaced.
   */
  previousFrame?: Frame<S> | null;
  /**
   * True when a code panel is on screen beside this board (the problem replay
   * dialog). Views that hand-roll a raw text dump of a container's full
   * contents (a stack, an ops queue, a final "→ answer" line) should skip that
   * dump in compact mode — the code panel's active-line highlight plus the
   * step narration already carry it, so the dump is pure duplication there.
   * The primary visual (ArrayRow, QueueTape, …) and any single-value readouts
   * are unaffected; only omit when the same View also renders standalone
   * (main canvas, overview, step gallery) with no code panel alongside it.
   */
  compact?: boolean;
}

export interface PanelProps {
  theme?: 'dark' | 'light';
  density?: 'compact' | 'spacious';
}

export interface InspectorProps<S = unknown> {
  frame: Frame<S> | null;
  selectedNode: number | null;
}

export interface Verdict {
  ok: boolean;
  label: string;
}

/** Top-level canvas modes shown in the HUD. */
export const CANVAS_MODES = ['play', 'learn', 'visualize'] as const;
export type CanvasMode = (typeof CANVAS_MODES)[number];

export type PluginTabMode = CanvasMode | 'practice';
export type CanvasModeParam = CanvasMode | 'code' | string | undefined;

/** Normalize share URL mode strings to a canvas mode. */
export function normalizeCanvasMode(m?: CanvasModeParam): CanvasMode {
  const mode = m?.trim().toLowerCase();
  if (mode === 'learn' || mode === 'code') return 'learn';
  return isCanvasMode(mode) ? mode : 'play';
}

export function isCanvasMode(value: unknown): value is CanvasMode {
  return typeof value === 'string' && (CANVAS_MODES as readonly string[]).includes(value);
}

export interface PluginTab {
  id: string;
  label: string;
  Panel: ComponentType<PanelProps>;
  mode?: PluginTabMode;
  /** Render in the right-side dock for its mode instead of as a canvas node. */
  side?: boolean;
}

export interface PluginCode {
  text: string;
  lang?: string;
  file?: string;
  /** Stable algorithm/strategy identity shared by language ports of one solution method. */
  approachId?: string;
  /** Learner-facing name such as "Hash map" or "Bottom-up DP". */
  approachLabel?: string;
  /** Support files are retained for the build but never offered as runnable methods. */
  role?: 'primary' | 'alternative' | 'support';
}

export interface CodePiece {
  id: string;
  code: string;
  role: string;
}

export interface QuizChoice {
  label: string;
  correct?: boolean;
  /** Multi-line code sample shown as the choice body. */
  code?: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  choices: QuizChoice[];
  explain: string;
  /**
   * When true, the learner may select multiple choices (checkboxes) and submit.
   * Correctness requires selecting every `correct: true` choice and no others.
   */
  multiSelect?: boolean;
  /**
   * Question shape. Default/`mcq` uses choices; `true-false` renders two buttons
   * (choices may be omitted — True/False are synthesized); `fill-blank` uses a
   * text input matched against the single correct choice label.
   */
  kind?: 'mcq' | 'true-false' | 'fill-blank';
  /** Conceptual ladder tier for problem practice quizzes. */
  difficulty?: Difficulty;
  /** Code block shown under the prompt (legacy code-first questions). */
  promptCode?: string;
  /** Optional language tag for prompt/choice code blocks (e.g. `go`). */
  language?: string;
}

export type PluginWire = [sourceId: string, targetId: string, label?: string];

/** Edge wiring between panels per mode. `practice` aliases `learn`. */
export type PluginWires = Partial<Record<CanvasMode | 'practice', PluginWire[]>>;

/**
 * A top-level field of the input value the student may edit to run the algorithm
 * on their own data. `key` indexes into the input object; the Input editor panel
 * renders a control per field and rebuilds the value.
 */
export interface EditableField {
  key: string;
  label: string;
  type: 'numberArray' | 'number' | 'string';
  /** Clamp for `number`/array length and for array element bounds. */
  min?: number;
  max?: number;
}

export interface ProblemPlugin<I = unknown, S = unknown> {
  meta: PluginMeta;
  inputs: SampleInput<I>[];
  /** Verified assertions keyed to `inputs`; display verdicts must never be promoted here. */
  runnerCases?: RunnerCase[] | undefined;
  record: (input: I) => Frame<S>[];
  View: ComponentType<PluginViewProps<S>>;
  verdict?: ((frames: Frame<S>[]) => Verdict) | undefined;
  tabs?: PluginTab[] | undefined;
  Inspector?: ComponentType<InspectorProps<S>> | undefined;
  /** Raw solution source — the Code mode mounts an editable editor + a copy node from this. */
  code?: PluginCode | undefined;
  /** Additional language ports of the solution; the Code/Copy panels show one tab per language (#71). */
  extraCode?: PluginCode[] | undefined;
  /** Curated ordered blocks for Code Studio reassemble phase; auto-split from `code` when omitted. */
  codePieces?: CodePiece[] | undefined;
  /**
   * Conceptual multiple-choice questions. The Code Studio runs these as its first
   * phase (Quiz → Structure → Recall) and the Learn-mode Quiz tab reuses the same
   * data. Omit to skip the quiz phase for this problem.
   */
  quiz?: QuizQuestion[] | undefined;
  /**
   * Extra edges between this plugin's tab nodes (and shell built-ins) per mode.
   * The shell already wires the built-in panels; declare tab connections here so
   * a plugin's nodes aren't left unwired. Only edges whose endpoints both exist render.
   */
  wires?: PluginWires | undefined;
  /** Fields the student can edit to run the algorithm on custom input (Input editor panel). */
  editable?: EditableField[] | undefined;
  /** Optional visual input builders (pad grid, beat machine, etc.). */
  inputBuilders?: ('pad' | 'beat' | 'arpeggiator' | 'polyrhythm' | 'custom')[] | undefined;
}

export function definePlugin<I, S>(plugin: ProblemPlugin<I, S>): ProblemPlugin<I, S> {
  return plugin;
}
