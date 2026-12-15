/**
 * Type-along SESSION store — the shared runtime state for one type-along run,
 * keyed by an opaque `sessionId`.
 *
 * The studio renders type-along as a *canvas of flat sibling nodes* (a code
 * surface, section labels, a live explanation, a concept brief, a stats strip).
 * Flat React-Flow siblings cannot share a React context, so the engine state
 * they all read from lives here, in a module store, addressed by session id.
 *
 * This module owns the *pure* half of the tutor — the typing transition, the
 * cumulative run accumulator, and the one-shot finalize/scoring (guarded so a
 * finished run is never scored twice). Timing-and-feel side effects (sound,
 * combo flash, caret scroll, shake, confetti) stay in the React components that
 * render a session; {@link dispatchKey} returns a {@link KeyOutcome} telling the
 * caller which cues to fire. Global preferences (sound / blind / zen / rail)
 * are shared across sessions and sync to Pro account settings.
 *
 * See {@link typeAlongEngine} for the typing rules the transition obeys.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createKeyedStore } from '@/store/createKeyedStore';
import { getPrefs, patchPrefs } from '@/store/persistence/typeAlongPrefs';
import { clearEchoSelection, disposeEchoSelection } from '@/store/patterns/echoSession';
import {
  applyKey,
  countMeaningful,
  createState,
  lineIndexAt,
  meaningfulLength,
  normalizeSource,
  spanForLines,
  splitUnits,
  typeableLines,
  type TypeAlongState,
} from '@linearbits/typealong/typeAlongEngine';
import { buildCommentMask } from '@linearbits/typealong/typeAlongComments';
import { runMeaningfulTotals } from '@linearbits/typealong/typeAlongUnitProgress';
import { completionPercent } from '@/lib/utils/completionPercent';
import { computeAchievements, type Achievement } from '@linearbits/typealong/typeAlongAchievements';
import {
  loadHistory,
  mergeCharMissTotals,
  pushHistory,
  recordBest,
  resetStats,
  type TypeAlongRun,
} from '@/store/typealong/typeAlongStats';
import {
  loadPractice,
  practiceCoverage,
  resetPractice,
  savePracticeChange,
  sourceFingerprint,
  withLinesTyped,
  withRunFinished,
  type TypeAlongPractice,
} from '@/store/typealong/typeAlongPractice';
import {
  flushTypeAlongProgress,
  recordTypeAlongProgress,
  registerTypeAlongRequired,
} from '@/store/persistence/typeAlongProgress';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageText,
} from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/** How the learner steps through the solution (Phase 5 wires `stepped`). */
export type TaFlowMode = 'continuous' | 'stepped';

/** The lines a drill types: 0-based and inclusive, in the normalized reference. */
export interface TaRange {
  from: number;
  to: number;
}

/** The line picker: the line a pick started on and the line it is on now. */
interface TaPick {
  anchor: number;
  head: number;
}

/** The key a session's best / history are stored under. */
export function typeAlongStatsKey(
  inputs: Pick<TaSessionInputs, 'langIdx' | 'variantKey'>,
): string | number {
  return inputs.variantKey ?? inputs.langIdx;
}

/** Problem content a session types against — supplied by the mounting owner. */
export interface TaSessionInputs {
  /** The reference solution source the learner types. */
  reference: string;
  /** Display language for syntax colouring, if known. */
  lang: string | undefined;
  /** Studio item id — keys persisted best / history. */
  itemId: string;
  /**
   * Curriculum item id for course-completion progress (defaults from itemId /
   * lesson-* prefix). Distinct from snippet persistence keys.
   */
  curriculumItemId?: string;
  /** Active language variant index. */
  langIdx: number;
  /**
   * Variant identity (`language:method`) that keys persisted best / history.
   * The list index shifts when solutions are added or dropped, which showed
   * one language's best run on another; the index is the fallback only.
   */
  variantKey?: string | undefined;
  /** Authored concept tags, folded into the algorithm brief. */
  tags: string[] | undefined;
  timeLabel: string | undefined;
  spaceLabel: string | undefined;
  /** Problem difficulty, shown on the concepts node. */
  difficulty: string | undefined;
  savePersonalization?: boolean;
}

function sessionCurriculumId(inputs: TaSessionInputs): string {
  return curriculumItemIdForTypeAlong(inputs.itemId, inputs.curriculumItemId);
}

/**
 * Whole-reference progress across stepped units, in [0,1]. Recorded on every
 * keystroke, so the per-unit lengths come from the shared per-units-array cache
 * rather than re-masking the whole reference each key.
 */
function sessionProgressFraction(session: {
  state: TypeAlongState;
  units: string[];
  unitIndex: number;
  inputs: TaSessionInputs;
}): number {
  const { done, total } = runMeaningfulTotals(
    session.units,
    session.unitIndex,
    session.inputs.lang,
  );
  if (total === 0) return 1;
  const cur = countMeaningful(
    session.state.source,
    session.state.cursor,
    session.state.commentMask,
  );
  return Math.min(1, (done + cur) / total);
}

/** Cumulative stats across one pass over the solution. */
interface RunAcc {
  typedChars: number;
  strokes: number;
  mistakes: number;
  maxCombo: number;
  jumped: number;
  charMiss: Record<string, number>;
  startedAt: number | null;
  resets: number;
  /** Recent inter-keystroke gaps (ms), capped — powers the consistency dial. */
  intervals: number[];
  /** Timestamp of the last advancing keystroke, for the next interval. */
  lastStrokeAt: number | null;
  /** Practice coverage (%) when the run's first key landed, for the "+N%" it adds. */
  coverageAtStart: number | null;
}

/** How many recent keystroke gaps to keep for the consistency measure. */
const INTERVAL_WINDOW = 160;

/** The completion summary shown when a run finishes. */
interface Summary {
  wpm: number;
  accuracy: number;
  seconds: number;
  mistakes: number;
  achievements: Achievement[];
  records: { wpm: boolean; accuracy: boolean; time: boolean };
  worstChar: string | null;
  worstCount: number;
  history: TypeAlongRun[];
  /** The lines this run drilled, or null for a whole pass. */
  range: TaRange | null;
  /** Which whole pass (or drill, for a range) this was. */
  runNumber: number;
  /** Share of the code typed at least once after this run, and what the run added. */
  coverage: { pct: number; gained: number } | null;
}

/**
 * One type-along session snapshot. Immutable: every mutation replaces the whole
 * object, so a component subscribing to session A never re-renders when session
 * B changes (its snapshot reference is unchanged).
 */
export interface TaSession {
  id: string;
  inputs: TaSessionInputs;
  flowMode: TaFlowMode;
  /**
   * The typed units for the current flow: one whole-solution unit in
   * `continuous`, one per brace-complete section in `stepped`.
   */
  units: string[];
  /** Which unit the learner is currently typing. */
  unitIndex: number;
  /** The normalized text the engine currently targets (= units[unitIndex]). */
  target: string;
  state: TypeAlongState;
  runAcc: RunAcc;
  /** True once the current pass has been scored (guards double-finalize). */
  scored: boolean;
  summary: Summary | null;
  /** `performance.now()` stamp at completion (for a frozen final WPM). */
  endedAt: number | null;
  /** Blind-mode transient reveal. */
  peek: boolean;
  /** Bumped when persisted best / history is cleared, to invalidate reads. */
  statsVersion: number;
  /** The lines this run types when it starts part-way or drills a span; null for a whole pass. */
  range: TaRange | null;
  /** Choosing where to start; null when not picking. */
  pick: TaPick | null;
  /** Per line of the normalized reference: whether it holds anything to type. */
  lineTypeable: boolean[];
  /** Fingerprint of the normalized reference — the practice record's line counts belong to it. */
  sourceKey: string;
  /** How often this solution was typed, and which lines; null when records are not saved. */
  practice: TypeAlongPractice | null;
  /** The practice panel (record + where to start) is open. */
  practiceOpen: boolean;
}

/** What a single key produced — the caller fires the matching feel cues. */
export interface KeyOutcome {
  /** The caret advanced or a mistake registered (a no-op key is `false`). */
  changed: boolean;
  mistake: boolean;
  /** The caret crossed into a new line (drives the line-done cue). */
  lineChanged: boolean;
  /** Combo value when it just crossed a ×10 milestone, else `null`. */
  comboMilestone: number | null;
  /** The whole solution just completed on this key (fire finish / confetti). */
  justCompleted: boolean;
  /** A stepped section just completed and advanced to the next one. */
  unitAdvanced: boolean;
}

function freshRun(): RunAcc {
  return {
    typedChars: 0,
    strokes: 0,
    mistakes: 0,
    maxCombo: 0,
    jumped: 0,
    charMiss: {},
    startedAt: null,
    resets: 0,
    intervals: [],
    lastStrokeAt: null,
    coverageAtStart: null,
  };
}

/**
 * Typing consistency as a percentage (100 = perfectly even rhythm), from the
 * coefficient of variation of the recent inter-keystroke gaps. Null until there
 * are enough samples to be meaningful.
 */
export function consistencyPct(intervals: number[]): number | null {
  if (intervals.length < 8) return null;
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  if (mean <= 0) return null;
  const variance = intervals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / intervals.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.round(100 * (1 - Math.min(1, cv)));
}

/** Monotonic clock — high-resolution when available, else wall clock. */
export function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** Net WPM from a *typed*-char count and elapsed seconds (capped to a sane max). */
export function wpmOf(typedChars: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.min(400, Math.round((typedChars / 5 / seconds) * 60));
}

/**
 * Whether the caret changed line moving from `a` to `b` — i.e. `source` holds a
 * newline between them. Same answer as comparing the line numbers at both
 * positions, but scans only the step instead of everything before the caret.
 */
function crossesLine(source: string, a: number, b: number): boolean {
  const lo = Math.max(0, Math.min(a, b));
  const hi = Math.min(Math.max(a, b), source.length);
  for (let i = lo; i < hi; i++) if (source[i] === '\n') return true;
  return false;
}

/**
 * The typed units for a flow mode. `continuous` is one whole-solution unit;
 * `stepped` is one brace-complete section per unit (never mid-body sliced —
 * see {@link splitUnits}). Always at least one unit so the engine has a target.
 */
function computeUnits(reference: string, flowMode: TaFlowMode, lang?: string): string[] {
  // Drop units with no typeable glyphs — an all-skippable unit is `done` the
  // moment it is created, so advancing into one would stall the run forever.
  const units = splitUnits(reference, flowMode === 'stepped' ? 'chunk' : 'full').filter(
    (u) => meaningfulLength(u, lang) > 0,
  );
  return units.length > 0 ? units : [''];
}

/**
 * A fresh flow at unit 0 for the given content + mode. A range always types the
 * whole reference as one unit — stepped sections are rebuilt text whose lines
 * no longer match the reference — with the span set to the range's lines.
 */
function initFlow(
  reference: string,
  flowMode: TaFlowMode,
  lang?: string,
  range?: TaRange | null,
): { units: string[]; unitIndex: number; target: string; state: TypeAlongState } {
  if (range) {
    const target = normalizeSource(reference);
    const span = spanForLines(target, range.from, range.to);
    return { units: [target], unitIndex: 0, target, state: createState(target, lang, span) };
  }
  const units = computeUnits(reference, flowMode, lang);
  const target = units[0] ?? '';
  return { units, unitIndex: 0, target, state: createState(target, lang) };
}

/** Line facts for the reference: which lines hold code, and its fingerprint. */
function referenceLines(
  reference: string,
  lang: string | undefined,
): { lineTypeable: boolean[]; sourceKey: string } {
  const normalized = normalizeSource(reference);
  return {
    lineTypeable: typeableLines(normalized, buildCommentMask(normalized, lang)),
    sourceKey: sourceFingerprint(normalized),
  };
}

const VARIANT_RECORD_KEYS = [
  STORAGE_KEYS.TYPEALONG_BEST,
  STORAGE_KEYS.TYPEALONG_HISTORY,
  STORAGE_KEYS.TYPEALONG_PRACTICE,
];

/**
 * Best / history / practice saved before variant keys sit under the language
 * index. Move them onto the variant key once, while it has no records of its
 * own — unless an index-keyed practice record was typed against other source,
 * which means the index now names a different solution.
 */
function adoptIndexKeyedRecords(inputs: TaSessionInputs, sourceKey: string): void {
  const { itemId, langIdx, variantKey } = inputs;
  if (variantKey == null) return;
  if (VARIANT_RECORD_KEYS.some((key) => readStorageText(key(itemId, variantKey)) != null)) return;
  const practice = readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_PRACTICE(itemId, langIdx), null);
  if (practice && typeof practice === 'object' && 'source' in practice) {
    if (practice.source !== sourceKey) return;
  }
  for (const key of VARIANT_RECORD_KEYS) {
    const raw = readStorageText(key(itemId, langIdx));
    if (raw == null) continue;
    writeStorageText(key(itemId, variantKey), raw);
    removeStorageValue(key(itemId, langIdx));
  }
}

function practiceFor(
  inputs: TaSessionInputs,
  lines: { lineTypeable: boolean[]; sourceKey: string },
): TypeAlongPractice | null {
  if (inputs.savePersonalization === false) return null;
  adoptIndexKeyedRecords(inputs, lines.sourceKey);
  return loadPractice(
    inputs.itemId,
    typeAlongStatsKey(inputs),
    lines.sourceKey,
    lines.lineTypeable.length,
  );
}

function coveragePct(s: Pick<TaSession, 'practice' | 'lineTypeable'>): number | null {
  return s.practice ? practiceCoverage(s.practice, s.lineTypeable).pct : null;
}

/**
 * Snap a requested range onto lines that hold code. Null when it covers the
 * whole solution (a plain pass) or no code at all.
 */
function fitRange(range: TaRange | null, typeable: readonly boolean[]): TaRange | null {
  if (!range) return null;
  const first = typeable.indexOf(true);
  const last = typeable.lastIndexOf(true);
  if (first < 0) return null;
  // Clamped into the code first: a pick on a trailing comment means the last
  // line of code, not "nothing left", which read as a whole pass from the top.
  const clamp = (line: number) => Math.min(last, Math.max(first, line));
  let from = clamp(Math.min(range.from, range.to));
  let to = clamp(Math.max(range.from, range.to));
  while (from <= to && !typeable[from]) from++;
  while (to >= from && !typeable[to]) to--;
  if (from > to) return null;
  return from === first && to === last ? null : { from, to };
}

/**
 * Whether the typed text is the reference itself, so its lines are the
 * reference's lines (a stepped pass types rebuilt sections instead).
 */
export function linesTracked(s: Pick<TaSession, 'range' | 'flowMode'>): boolean {
  return s.range !== null || s.flowMode === 'continuous';
}

/**
 * Whether the run types through the solution's last line of code. Only such a
 * run owns the resume point: "Resume" starts from there to the end, so a drill
 * over a span in the middle must not move it, or clear it when it finishes.
 */
function runsToEnd(s: Pick<TaSession, 'range' | 'lineTypeable'>): boolean {
  return s.range === null || s.range.to >= s.lineTypeable.lastIndexOf(true);
}

/** The nearest line holding code at or after `line` (else before it). */
function typeableLineNear(typeable: readonly boolean[], line: number): number {
  const n = typeable.length;
  const at = Math.min(Math.max(0, line), Math.max(0, n - 1));
  for (let i = at; i < n; i++) if (typeable[i]) return i;
  for (let i = at - 1; i >= 0; i--) if (typeable[i]) return i;
  return at;
}

// ── Session table ────────────────────────────────────────────────────────────
/**
 * Subscriptions are per-session and notification is deferred to a microtask;
 * see {@link createKeyedStore} for why both matter here.
 */
const sessions = createKeyedStore<TaSession>();

/** Read a session snapshot without subscribing (safe outside React). */
export function getSession(id: string): TaSession | null {
  return sessions.get(id);
}

/**
 * Create the session if absent, else refresh its content. The mounting owner
 * calls this; sibling nodes only read. Idempotent — supplying unchanged inputs
 * neither replaces the snapshot nor notifies.
 */
export function ensureSession(id: string, inputs: TaSessionInputs, flowMode?: TaFlowMode): void {
  const existing = sessions.get(id);
  if (existing) {
    syncContent(id, inputs);
    return;
  }
  // A new session adopts the learner's sticky flow preference unless the caller
  // pins one explicitly.
  const mode = flowMode ?? getPrefs(inputs.savePersonalization !== false).flow;
  const lines = referenceLines(inputs.reference, inputs.lang);
  sessions.set(id, {
    id,
    inputs,
    flowMode: mode,
    ...initFlow(inputs.reference, mode, inputs.lang),
    runAcc: freshRun(),
    scored: false,
    summary: null,
    endedAt: null,
    peek: false,
    statsVersion: 0,
    range: null,
    pick: null,
    ...lines,
    practice: practiceFor(inputs, lines),
    practiceOpen: false,
  });
}

/** Whether two input records differ in any field that affects the session. */
function inputsChanged(a: TaSessionInputs, b: TaSessionInputs): boolean {
  return (
    a.reference !== b.reference ||
    a.lang !== b.lang ||
    a.itemId !== b.itemId ||
    a.curriculumItemId !== b.curriculumItemId ||
    a.langIdx !== b.langIdx ||
    a.variantKey !== b.variantKey ||
    a.tags !== b.tags ||
    a.timeLabel !== b.timeLabel ||
    a.spaceLabel !== b.spaceLabel ||
    a.difficulty !== b.difficulty ||
    a.savePersonalization !== b.savePersonalization
  );
}

/**
 * Point an existing session at (possibly) new content. When the typed target
 * changes the pass resets to a fresh state — mirroring the pane's old
 * "fresh pass when the solution source changes" effect.
 */
function syncContent(id: string, inputs: TaSessionInputs): void {
  const s = sessions.get(id);
  if (!s) return;
  if (!inputsChanged(s.inputs, inputs)) return;
  // Reference or language changes the typed target (lang gates `#` comments);
  // other inputs (tags/labels) feed the concept brief and can update without
  // resetting the pass.
  if (inputs.reference !== s.inputs.reference || inputs.lang !== s.inputs.lang) {
    const lines = referenceLines(inputs.reference, inputs.lang);
    sessions.set(id, {
      ...s,
      inputs,
      ...initFlow(inputs.reference, s.flowMode, inputs.lang),
      runAcc: freshRun(),
      scored: false,
      summary: null,
      endedAt: null,
      range: null,
      pick: null,
      ...lines,
      practice: practiceFor(inputs, lines),
    });
    // Section indexes belong to the old source.
    clearEchoSelection(id);
  } else {
    // The record is keyed by item + variant, so a new key reads a new record.
    sessions.set(id, { ...s, inputs, practice: practiceFor(inputs, s) });
  }
}

/** Drop a session (call on unmount of its owner). */
export function disposeSession(id: string): void {
  if (sessions.get(id)) flushTypeAlongProgress();
  sessions.remove(id);
  disposeEchoSelection(id);
}

/** Add one completed unit's tallies into the cumulative run accumulator. */
function foldUnit(acc: RunAcc, final: TypeAlongState): RunAcc {
  const next: RunAcc = { ...acc, charMiss: { ...acc.charMiss } };
  next.typedChars += Math.max(
    0,
    countMeaningful(final.source, final.end, final.commentMask, final.start) - final.jumped,
  );
  next.strokes += final.strokes;
  next.mistakes += final.mistakes;
  next.jumped += final.jumped;
  next.maxCombo = Math.max(next.maxCombo, final.maxCombo);
  for (const [idxS, count] of Object.entries(final.mistakeIndex)) {
    const ch = final.source[Number(idxS)] ?? '';
    next.charMiss[ch] = (next.charMiss[ch] ?? 0) + count;
  }
  return next;
}

/**
 * Score the whole run exactly once from the accumulated tallies: persist the
 * best / history and build the completion summary. `acc` already includes every
 * unit (folded via {@link foldUnit}), so this never re-adds a unit's stats.
 */
function summarizeFromAcc(s: TaSession, acc: RunAcc): TaSession {
  if (s.scored) return s;
  const ended = now();
  const seconds = acc.startedAt != null ? Math.max(0.001, (ended - acc.startedAt) / 1000) : 0;
  const wpm = wpmOf(acc.typedChars, seconds);
  const total = acc.strokes + acc.mistakes;
  const accPct = total === 0 ? 100 : completionPercent(acc.strokes, total);
  const run: TypeAlongRun = {
    wpm,
    accuracy: accPct,
    mistakes: acc.mistakes,
    // Tenths, not whole seconds: a sub-second snippet rounded to 0 locked an unbeatable best.
    seconds: seconds > 0 ? Math.max(0.1, Math.round(seconds * 10) / 10) : 0,
    at: Date.now(),
  };
  const savePersonalization = s.inputs.savePersonalization !== false;
  // A drill types part of the code, so its time and pace say nothing about the
  // whole solution: it never sets a best and stays out of the run history.
  const whole = s.range === null;
  const statsKey = typeAlongStatsKey(s.inputs);
  const { records } =
    savePersonalization && whole
      ? recordBest(s.inputs.itemId, statsKey, run)
      : { records: { wpm: false, accuracy: false, time: false } };
  const history = !savePersonalization
    ? [run]
    : whole
      ? pushHistory(s.inputs.itemId, statsKey, run)
      : loadHistory(s.inputs.itemId, statsKey);
  const newRecord = records.wpm || records.accuracy || records.time;
  const totalLines = s.range
    ? s.range.to - s.range.from + 1
    : normalizeSource(s.inputs.reference).split('\n').length;
  const practice = s.practice
    ? withRunFinished(s.practice, { whole, seconds, toEnd: runsToEnd(s) }, Date.now())
    : null;
  const coverageNow = practice ? practiceCoverage(practice, s.lineTypeable).pct : null;
  const achievements = computeAchievements({
    mistakes: acc.mistakes,
    accuracy: accPct,
    wpm,
    maxCombo: acc.maxCombo,
    jumped: acc.jumped,
    resets: acc.resets,
    lines: totalLines,
    newRecord,
  });
  let worstChar: string | null = null;
  let worstCount = 0;
  for (const [ch, count] of Object.entries(acc.charMiss)) {
    if (count > worstCount) {
      worstCount = count;
      worstChar = ch;
    }
  }
  const summary: Summary = {
    wpm,
    accuracy: accPct,
    seconds: run.seconds,
    mistakes: acc.mistakes,
    achievements,
    records,
    worstChar,
    worstCount,
    history,
    range: s.range,
    // Without a saved record there is no count: `[run]` alone read as "#1" every time.
    runNumber: practice ? (whole ? practice.runs : practice.drills) : 0,
    coverage:
      coverageNow == null
        ? null
        : {
            pct: coverageNow,
            gained: Math.max(0, coverageNow - (acc.coverageAtStart ?? coverageNow)),
          },
  };
  // Fold this run's per-character misses into the global weak-key tally that the
  // Weak-Key coach reads. Cheap + local; the coach only surfaces it when enabled.
  if (savePersonalization) mergeCharMissTotals(acc.charMiss);
  return { ...s, runAcc: acc, scored: true, summary, endedAt: ended, practice };
}

const NO_OP: KeyOutcome = {
  changed: false,
  mistake: false,
  lineChanged: false,
  comboMilestone: null,
  justCompleted: false,
  unitAdvanced: false,
};

/**
 * Apply one normalized key to a session's typing state. Returns which feel cues
 * the caller should fire, or `null` if the session is unknown. The finalize /
 * scoring guard lives here, so exactly one input surface can own the keyboard
 * without ever double-scoring a run.
 */
export function dispatchKey(id: string, key: string): KeyOutcome | null {
  const s = sessions.get(id);
  if (!s) return null;
  const prev = s.state;
  if (prev.done) return NO_OP;

  const next = applyKey(prev, key);
  if (next === prev) return NO_OP; // whitespace / special-char no-op

  const mistake = next.mistakes > prev.mistakes;
  const lineChanged = !next.done && crossesLine(prev.source, prev.cursor, next.cursor);
  const comboMilestone =
    !mistake && next.combo > 0 && next.combo % 10 === 0 && next.combo !== prev.combo
      ? next.combo
      : null;

  // On an advancing key, stamp the start time (first stroke) and record the gap
  // since the previous keystroke for the consistency measure.
  let runAcc = s.runAcc;
  if (next.strokes > prev.strokes) {
    const t = now();
    const intervals =
      runAcc.lastStrokeAt != null
        ? [...runAcc.intervals, t - runAcc.lastStrokeAt].slice(-INTERVAL_WINDOW)
        : runAcc.intervals;
    runAcc = {
      ...runAcc,
      startedAt: runAcc.startedAt ?? t,
      lastStrokeAt: t,
      intervals,
      coverageAtStart: runAcc.startedAt == null ? coveragePct(s) : runAcc.coverageAtStart,
    };
  }

  // Credit the line the caret just finished, and remember where to resume. A
  // stepped pass types rebuilt sections, so it credits every line on finishing.
  let practice = s.practice;
  const finishedUnit = next.done && !prev.done;
  if (practice && (lineChanged || finishedUnit)) {
    const at = Date.now();
    if (linesTracked(s)) {
      const line = lineIndexAt(prev.source, prev.cursor);
      const resume = !runsToEnd(s)
        ? practice.resumeLine
        : next.done
          ? null
          : lineIndexAt(next.source, next.cursor);
      practice = withLinesTyped(practice, s.lineTypeable[line] ? [line] : [], resume, at);
    } else if (finishedUnit && s.unitIndex === s.units.length - 1) {
      const all = s.lineTypeable.flatMap((typeable, line) => (typeable ? [line] : []));
      practice = withLinesTyped(practice, all, null, at);
    }
  }

  let session: TaSession = { ...s, state: next, runAcc, practice };
  let justCompleted = false;
  let unitAdvanced = false;
  if (next.done && !prev.done) {
    const folded = foldUnit(runAcc, next);
    if (s.unitIndex < s.units.length - 1) {
      // A stepped section finished — fold its tally and open the next section.
      // Drop lastStrokeAt so the reading pause before the next section's first
      // keystroke isn't recorded as one giant interval (matching freshRun/restart,
      // which likewise don't count the pre-first-keystroke "thinking" gap).
      const unitIndex = s.unitIndex + 1;
      const target = s.units[unitIndex] ?? '';
      session = {
        ...s,
        unitIndex,
        target,
        state: createState(target, s.inputs.lang),
        runAcc: { ...folded, lastStrokeAt: null },
        practice,
      };
      unitAdvanced = true;
      // A pinned echo block referenced the section the learner just left; drop it
      // so the guide follows the caret into the new unit instead of reinterpreting
      // a stale section index against the new unit's sectionization.
      clearEchoSelection(id);
    } else {
      // The final (or only) unit finished — score the whole run.
      session = summarizeFromAcc({ ...s, state: next, runAcc: folded, practice }, folded);
      justCompleted = true;
    }
  }

  if (session.practice && s.practice && session.practice !== s.practice) {
    const practice = savePracticeChange(
      session.inputs.itemId,
      typeAlongStatsKey(session.inputs),
      session.sourceKey,
      s.practice,
      session.practice,
    );
    session = { ...session, practice };
  }
  sessions.set(id, session);
  // Monotonic course-completion evidence — throttle writes inside the store.
  const curriculumId = sessionCurriculumId(session.inputs);
  // Typing is what makes the item required — mounting the snippet to READ the
  // reference must not, or opening a page revokes an already-earned completion.
  // The store's own guard keeps this a single map lookup per keystroke.
  if (session.inputs.savePersonalization !== false) {
    // Only a run from the top is evidence: a drill that starts part-way would
    // bank code nobody typed, and only a whole pass banks completion.
    const fromTop = !session.range || session.range.from === session.lineTypeable.indexOf(true);
    if (fromTop) {
      // Registered only where progress can be earned: a mid-solution drill or
      // resume made the item require type-along progress it could never record,
      // revoking a completion the learner had already earned.
      registerTypeAlongRequired(curriculumId);
      recordTypeAlongProgress(
        curriculumId,
        justCompleted && !session.range ? 1 : sessionProgressFraction(session),
      );
    }
    if (unitAdvanced || justCompleted) flushTypeAlongProgress();
  }
  return { changed: true, mistake, lineChanged, comboMilestone, justCompleted, unitAdvanced };
}

/**
 * Restart typing. Mid-run keeps the timer and counts a reset; after a scored
 * finish, starts a fresh pass so stats are never double-counted.
 */
export function restartSession(id: string): void {
  const s = sessions.get(id);
  if (!s) return;
  // Mid-run restart keeps the timer + reset count but must DROP any tallies
  // already folded from completed stepped units — otherwise replaying those
  // units folds them a second time and the final score is double-counted.
  const runAcc = s.scored
    ? freshRun()
    : {
        ...freshRun(),
        startedAt: s.runAcc.startedAt,
        resets: s.runAcc.resets + 1,
        coverageAtStart: s.runAcc.coverageAtStart,
      };
  // A drill restarts as the same drill — the loop for practising a span.
  sessions.set(id, {
    ...s,
    ...initFlow(s.inputs.reference, s.flowMode, s.inputs.lang, s.range),
    runAcc,
    scored: false,
    summary: null,
    endedAt: null,
    pick: null,
  });
  // The caret is back at the start; a leftover echo pin would strand the guide on
  // a block the learner is no longer typing (continuous restart keeps `target`, so
  // the guide never remounts to reset it on its own).
  clearEchoSelection(id);
}

/**
 * Start a fresh run over `range` — from its first line through its last — or a
 * whole pass from the top when `range` is null or spans the whole solution.
 */
export function startSessionAt(id: string, range: TaRange | null): void {
  const s = sessions.get(id);
  if (!s) return;
  const fitted = fitRange(range, s.lineTypeable);
  sessions.set(id, {
    ...s,
    range: fitted,
    pick: null,
    ...initFlow(s.inputs.reference, s.flowMode, s.inputs.lang, fitted),
    runAcc: freshRun(),
    scored: false,
    summary: null,
    endedAt: null,
  });
  // The caret moved to a new place; a pinned echo block belongs to the old one.
  clearEchoSelection(id);
}

/** Start from `line` through the end of the solution. */
export function startSessionAtLine(id: string, line: number): void {
  const s = sessions.get(id);
  if (!s) return;
  startSessionAt(id, { from: line, to: s.lineTypeable.length - 1 });
}

/** The reference line under the caret, or the run's first line when lines are not tracked. */
function caretLine(s: TaSession): number {
  if (linesTracked(s)) return lineIndexAt(s.state.source, s.state.cursor);
  return s.range?.from ?? s.lineTypeable.indexOf(true);
}

/** Open the line picker on `line` (default: the caret's line). */
export function beginPick(id: string, line?: number): void {
  const s = sessions.get(id);
  if (!s) return;
  const at = typeableLineNear(s.lineTypeable, line ?? caretLine(s));
  sessions.set(id, { ...s, pick: { anchor: at, head: at } });
}

/** Move the picker to `line`; `extend` keeps the anchor to pick a span. */
export function movePick(id: string, line: number, extend: boolean): void {
  const s = sessions.get(id);
  if (!s?.pick) return;
  const head = Math.min(Math.max(0, line), s.lineTypeable.length - 1);
  const anchor = extend ? s.pick.anchor : head;
  if (s.pick.head === head && s.pick.anchor === anchor) return;
  sessions.set(id, { ...s, pick: { anchor, head } });
}

export function cancelPick(id: string): void {
  const s = sessions.get(id);
  if (!s?.pick) return;
  sessions.set(id, { ...s, pick: null });
}

/**
 * Start from the pick: one line types from there to the end; a span of lines
 * drills just that span.
 */
export function commitPick(id: string): void {
  const s = sessions.get(id);
  if (!s?.pick) return;
  const { anchor, head } = s.pick;
  if (anchor === head) startSessionAtLine(id, head);
  else startSessionAt(id, { from: Math.min(anchor, head), to: Math.max(anchor, head) });
}

export function setPracticeOpen(id: string, open: boolean): void {
  const s = sessions.get(id);
  if (!s || s.practiceOpen === open) return;
  sessions.set(id, { ...s, practiceOpen: open });
}

/** Forget how often this solution was typed (counts, line marks, resume point). */
export function resetPracticeForSession(id: string): void {
  const s = sessions.get(id);
  if (!s?.practice) return;
  resetPractice(s.inputs.itemId, typeAlongStatsKey(s.inputs));
  sessions.set(id, { ...s, practice: practiceFor(s.inputs, s) });
}

/** Clear the persisted best + history for this session's problem. */
export function resetStatsForSession(id: string): void {
  const s = sessions.get(id);
  if (!s) return;
  if (s.inputs.savePersonalization !== false)
    resetStats(s.inputs.itemId, typeAlongStatsKey(s.inputs));
  const summary = s.summary
    ? { ...s.summary, records: { wpm: false, accuracy: false, time: false }, history: [] }
    : s.summary;
  sessions.set(id, { ...s, statsVersion: s.statsVersion + 1, summary });
}

/** Briefly reveal upcoming code in blind mode. */
export function setPeek(id: string, peek: boolean): void {
  const s = sessions.get(id);
  if (!s || s.peek === peek) return;
  sessions.set(id, { ...s, peek });
}

/** Switch the flow mode, resetting the pass to the new target (Phase 5). */
export function setFlowMode(id: string, flowMode: TaFlowMode): void {
  const s = sessions.get(id);
  if (!s || s.flowMode === flowMode) return;
  // Persist so the choice sticks across problems.
  patchPrefs({ flow: flowMode }, s.inputs.savePersonalization !== false);
  sessions.set(id, {
    ...s,
    flowMode,
    ...initFlow(s.inputs.reference, flowMode, s.inputs.lang),
    runAcc: freshRun(),
    scored: false,
    summary: null,
    endedAt: null,
    range: null,
    pick: null,
  });
  // Switching flow rebuilds the units, so any pinned section index is stale.
  clearEchoSelection(id);
}

/** Subscribe to one session (React). Returns `null` until the owner creates it. */
export function useTypeAlongSession(id: string): TaSession | null {
  const subscribe = useCallback((listener: () => void) => sessions.subscribe(id, listener), [id]);
  return useSyncExternalStore(
    subscribe,
    () => sessions.get(id),
    () => sessions.get(id),
  );
}

/**
 * One primitive slice of a session. {@link useTypeAlongSession} hands back a new
 * snapshot on every key; a reader that needs only `peek` or the caret's line
 * re-renders only when that value changes. Primitive-only so the snapshot is
 * stable, and `select` runs on every read so it never sees a stale closure.
 */
export function useTypeAlongSessionSelector<S extends string | number | boolean | null | undefined>(
  id: string,
  select: (session: TaSession | null) => S,
): S {
  const subscribe = useCallback((listener: () => void) => sessions.subscribe(id, listener), [id]);
  const read = () => select(sessions.get(id));
  return useSyncExternalStore(subscribe, read, read);
}

export { getPrefs, patchPrefs, useTypeAlongPrefs } from '@/store/persistence/typeAlongPrefs';
