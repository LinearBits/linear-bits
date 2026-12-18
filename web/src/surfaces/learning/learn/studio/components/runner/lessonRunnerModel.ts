/**
 * Pure model behind the lesson "Edit & Run" dialog — output normalization, the
 * expected-vs-actual line diff, output search, run history, and draft snapshots.
 * Kept free of React so every rule here is unit-testable on its own.
 */

import type { RunResult } from '@/lib/run';
// Imported from the leaf modules, not the '@/lib/run' barrel, so the debug helpers stay
// available to callers that stub the barrel.
import { instrumentDebugSource } from '@/lib/run/debugTrace';
import { normalizeRunLang } from '@/lib/run/runnerTypes';
import { normalizeLessonRunOutput } from '@/lib/run/runnerOutputMatch';
import { isLearnerCausedRunError } from '@/lib/run/runVerdict';

export const RUN_HISTORY_LIMIT = 8;
export const SNAPSHOT_LIMIT = 3;
export const EDITOR_FONT_MIN = 10;
export const EDITOR_FONT_MAX = 20;
export const EDITOR_FONT_DEFAULT = 12;
/** Longest draft body kept in persisted history/snapshots — keeps localStorage bounded. */
const STORED_CODE_LIMIT = 6000;
const MAX_DIFF_LINES = 400;
const MAX_SEARCH_ROWS = 300;

export type RunOutcome = 'pass' | 'fail' | 'crash' | 'error' | 'stopped';

export interface RunHistoryEntry {
  id: string;
  outcome: RunOutcome;
  timeMs: number;
  engine: string;
  exitCode: number | null;
  at: number;
  code: string;
  stdin: string;
  stdout: string;
  stderr: string;
  error?: string;
  /** The output the run was checked against, so a replay judges it the same way. */
  expectedStdout?: string;
  /**
   * Whether the run was checked against an expected output at all — kept even
   * when `expectedStdout` is too long to store. Entries saved before this
   * field existed leave it unset.
   */
  checked?: boolean;
}

export interface DraftSnapshot {
  id: string;
  label: string;
  code: string;
  at: number;
}

export interface LessonRunnerPrefs {
  fontSize: number;
  wrap: boolean;
  fullscreen: boolean;
  /**
   * Stored once for every snippet and language, so it carries over from a free
   * JavaScript snippet to a Go one. Only in-browser languages ever act on it:
   * a sandbox run is a purchase and must start from a click.
   */
  autoRun: boolean;
}

const DEFAULT_RUNNER_PREFS: LessonRunnerPrefs = {
  fontSize: EDITOR_FONT_DEFAULT,
  wrap: true,
  fullscreen: false,
  autoRun: false,
};

export function isRunHistoryEntry(value: unknown): value is RunHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.outcome === 'string' &&
    typeof record.timeMs === 'number' &&
    typeof record.code === 'string'
  );
}

export function isDraftSnapshot(value: unknown): value is DraftSnapshot {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.label === 'string' &&
    typeof record.code === 'string'
  );
}

function isRunnerPrefs(value: unknown): value is Partial<LessonRunnerPrefs> {
  return Boolean(value) && typeof value === 'object';
}

/** Clamps a persisted prefs blob into a complete, in-range preference set. */
export function normalizeRunnerPrefs(value: unknown): LessonRunnerPrefs {
  if (!isRunnerPrefs(value)) return { ...DEFAULT_RUNNER_PREFS };
  const record = value as Partial<LessonRunnerPrefs>;
  const size = typeof record.fontSize === 'number' ? record.fontSize : EDITOR_FONT_DEFAULT;
  return {
    fontSize: clampFontSize(size),
    wrap: typeof record.wrap === 'boolean' ? record.wrap : DEFAULT_RUNNER_PREFS.wrap,
    fullscreen:
      typeof record.fullscreen === 'boolean' ? record.fullscreen : DEFAULT_RUNNER_PREFS.fullscreen,
    autoRun: typeof record.autoRun === 'boolean' ? record.autoRun : DEFAULT_RUNNER_PREFS.autoRun,
  };
}

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return EDITOR_FONT_DEFAULT;
  return Math.min(EDITOR_FONT_MAX, Math.max(EDITOR_FONT_MIN, Math.round(size)));
}

/** Outcome bucket for one finished run, folding in the authored expected-stdout check. */
export function runOutcomeOf(result: RunResult, expectedMatch: boolean | null): RunOutcome {
  // The worker deadline and the output cap arrive on the infra channel but are
  // the learner's own program, so they must not read as "Runner unavailable".
  if (result.error) return isLearnerCausedRunError(result) ? 'crash' : 'error';
  if (!result.ok) return 'crash';
  if (expectedMatch === true) return 'pass';
  if (expectedMatch === false) return 'fail';
  return 'pass';
}

export function outcomeLabel(outcome: RunOutcome, hasExpectation: boolean): string {
  switch (outcome) {
    case 'pass':
      return hasExpectation ? 'Output matched' : 'Run completed';
    case 'fail':
      return 'Output differs';
    case 'crash':
      return 'Needs attention';
    case 'error':
      return 'Runner unavailable';
    case 'stopped':
      return 'Stopped';
  }
}

export function outcomeTone(outcome: RunOutcome): 'good' | 'bad' | 'neutral' {
  if (outcome === 'pass') return 'good';
  if (outcome === 'fail' || outcome === 'crash' || outcome === 'error') return 'bad';
  return 'neutral';
}

export function formatRunDuration(timeMs: number): string {
  if (!Number.isFinite(timeMs) || timeMs < 0) return '0ms';
  const ms = Math.round(timeMs);
  if (ms < 1000) return `${ms}ms`;
  return `${(timeMs / 1000).toFixed(2)}s`;
}

/** Short clock label ("14:05") for a history row; falls back to empty on bad input. */
export function formatRunClock(at: number): string {
  if (!Number.isFinite(at) || at <= 0) return '';
  const date = new Date(at);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

type OutputDiffMark = 'same' | 'actual' | 'expected';

interface OutputDiffRow {
  mark: OutputDiffMark;
  text: string;
  /** 1-based line number in whichever side this row came from. */
  line: number;
}

export interface OutputDiff {
  rows: OutputDiffRow[];
  /** 1-based actual-line number of the first difference, or null when identical. */
  firstMismatch: number | null;
  extraLines: number;
  missingLines: number;
  identical: boolean;
}

/**
 * Exact (whitespace-significant) LCS diff between produced and expected stdout.
 * Output diffs must not trim — a stray space is exactly the bug learners hunt.
 */
export function diffOutputLines(actual: string, expected: string): OutputDiff {
  const a = normalizeLessonRunOutput(actual).split('\n');
  const b = normalizeLessonRunOutput(expected).split('\n');

  if (a.length > MAX_DIFF_LINES || b.length > MAX_DIFF_LINES) {
    return {
      rows: a.map((text, index) => ({ mark: 'same', text, line: index + 1 })),
      firstMismatch: null,
      extraLines: 0,
      missingLines: 0,
      identical: normalizeLessonRunOutput(actual) === normalizeLessonRunOutput(expected),
    };
  }

  const lengths: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] =
        a[i] === b[j]
          ? (lengths[i + 1]![j + 1] ?? 0) + 1
          : Math.max(lengths[i + 1]![j] ?? 0, lengths[i]![j + 1] ?? 0);
    }
  }

  const rows: OutputDiffRow[] = [];
  let extra = 0;
  let missing = 0;
  let firstMismatch: number | null = null;
  let i = 0;
  let j = 0;
  const noteMismatch = (line: number) => {
    if (firstMismatch === null) firstMismatch = line;
  };

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      rows.push({ mark: 'same', text: a[i]!, line: i + 1 });
      i += 1;
      j += 1;
    } else if ((lengths[i + 1]![j] ?? 0) >= (lengths[i]![j + 1] ?? 0)) {
      rows.push({ mark: 'actual', text: a[i]!, line: i + 1 });
      noteMismatch(i + 1);
      extra += 1;
      i += 1;
    } else {
      rows.push({ mark: 'expected', text: b[j]!, line: j + 1 });
      noteMismatch(i + 1);
      missing += 1;
      j += 1;
    }
  }
  for (; i < a.length; i += 1) {
    rows.push({ mark: 'actual', text: a[i]!, line: i + 1 });
    noteMismatch(i + 1);
    extra += 1;
  }
  for (; j < b.length; j += 1) {
    rows.push({ mark: 'expected', text: b[j]!, line: j + 1 });
    noteMismatch(a.length + 1);
    missing += 1;
  }

  return {
    rows,
    firstMismatch,
    extraLines: extra,
    missingLines: missing,
    identical: extra === 0 && missing === 0,
  };
}

interface OutputSearchRow {
  line: number;
  text: string;
}

export interface OutputSearchResult {
  rows: OutputSearchRow[];
  matches: number;
  truncated: boolean;
}

/** Case-insensitive line filter over one output stream; empty query matches nothing. */
export function searchOutput(text: string, query: string): OutputSearchResult {
  const needle = query.trim().toLowerCase();
  if (!needle) return { rows: [], matches: 0, truncated: false };
  const rows: OutputSearchRow[] = [];
  let matches = 0;
  const lines = normalizeLessonRunOutput(text).split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index]!.toLowerCase().includes(needle)) continue;
    matches += 1;
    if (rows.length < MAX_SEARCH_ROWS) rows.push({ line: index + 1, text: lines[index]! });
  }
  return { rows, matches, truncated: matches > rows.length };
}

/** Splits one line into alternating plain/match segments for search highlighting. */
export function highlightSegments(text: string, query: string): { text: string; match: boolean }[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [{ text, match: false }];
  const segments: { text: string; match: boolean }[] = [];
  const lowered = text.toLowerCase();
  let cursor = 0;
  for (;;) {
    const at = lowered.indexOf(needle, cursor);
    if (at === -1) break;
    if (at > cursor) segments.push({ text: text.slice(cursor, at), match: false });
    segments.push({ text: text.slice(at, at + needle.length), match: true });
    cursor = at + needle.length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments.length ? segments : [{ text, match: false }];
}

function trimStored(code: string): string {
  return code.length > STORED_CODE_LIMIT ? code.slice(0, STORED_CODE_LIMIT) : code;
}

/**
 * Newest-first history, capped at RUN_HISTORY_LIMIT, with bodies bounded for
 * storage. A trimmed expectation would no longer match its run, so one over the
 * limit is dropped instead.
 */
export function appendRunHistory(
  history: readonly RunHistoryEntry[],
  entry: RunHistoryEntry,
): RunHistoryEntry[] {
  const { expectedStdout, ...rest } = entry;
  const bounded: RunHistoryEntry = {
    ...rest,
    code: trimStored(rest.code),
    stdout: trimStored(rest.stdout),
    stderr: trimStored(rest.stderr),
    ...(expectedStdout !== undefined && expectedStdout.length <= STORED_CODE_LIMIT
      ? { expectedStdout }
      : {}),
  };
  return [bounded, ...history].slice(0, RUN_HISTORY_LIMIT);
}

/** Newest-first snapshots, capped at SNAPSHOT_LIMIT. */
export function addSnapshot(
  snapshots: readonly DraftSnapshot[],
  snapshot: DraftSnapshot,
): DraftSnapshot[] {
  return [{ ...snapshot, code: trimStored(snapshot.code) }, ...snapshots].slice(0, SNAPSHOT_LIMIT);
}

export interface DraftStats {
  lines: number;
  chars: number;
  modified: boolean;
}

export function draftStats(draft: string, source: string): DraftStats {
  return {
    lines: draft === '' ? 0 : draft.split('\n').length,
    chars: draft.length,
    modified: draft !== source,
  };
}

/* ── Step tracing ─────────────────────────────────────────────────────── */

/**
 * Functions in the draft that the step tracer can instrument. Lesson snippets are whole
 * programs, so the tracer follows a named helper the entrypoint calls — Go's tracer
 * refuses `main` outright, and every language needs the signature on one line.
 */
export function traceableFunctions(code: string, lang?: string): string[] {
  const normalized = normalizeRunLang(lang);
  const names: string[] = [];
  const add = (name: string | undefined, line: string) => {
    if (!name || names.includes(name)) return;
    if (!line.trimEnd().endsWith('{') && normalized !== 'python') return;
    names.push(name);
  };

  for (const line of code.split('\n')) {
    if (normalized === 'go') {
      const func = /^func\s+(\w+)\s*\(/.exec(line);
      // `main` is the program shell, not a traceable step — the Go tracer rejects it.
      if (func && func[1] !== 'main' && func[1] !== 'init') add(func[1], line);
      continue;
    }
    if (normalized === 'python') {
      const def = /^def\s+(\w+)\s*\(/.exec(line);
      if (def) add(def[1], line);
      continue;
    }
    if (normalized === 'javascript' || normalized === 'typescript') {
      const func = /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(/.exec(line);
      if (func) add(func[1], line);
      continue;
    }
    if (normalized === 'java') {
      const method =
        /^\s*(?:(?:public|protected|private|static|final|synchronized)\s+)+[\w$.<>[\]]+\s+(\w+)\s*\(/.exec(
          line,
        );
      if (method && method[1] !== 'main') add(method[1], line);
    }
  }
  return names;
}

export type DebugSourceResult =
  | { ok: true; code: string; entrypoint: string }
  | { ok: false; error: string };

const GO_DEBUG_IMPORTS = 'import __runner_fmt "fmt"\nimport __runner_json "encoding/json"';

/**
 * Instrument one function of a complete lesson program so a normal run emits step
 * sentinels. Go's emitted helper reaches for aliased imports the problem-solving harness
 * normally supplies, so a standalone snippet has to declare them itself. Reported line
 * numbers are baked in before this injection, so they still index the learner's draft.
 */
export function prepareDebugSource(
  code: string,
  lang: string,
  entrypoint: string,
): DebugSourceResult {
  const instrumented = instrumentDebugSource(code, lang, entrypoint);
  if (!instrumented.ok) return { ok: false, error: instrumented.error };

  if (normalizeRunLang(lang) !== 'go') {
    return { ok: true, code: instrumented.instrumented.code, entrypoint };
  }

  const lines = instrumented.instrumented.code.split('\n');
  const packageAt = lines.findIndex((line) => /^package\s+\w+/.test(line));
  if (packageAt < 0) {
    return { ok: false, error: 'Step tracing needs a package clause in this Go snippet.' };
  }
  lines.splice(packageAt + 1, 0, '', GO_DEBUG_IMPORTS);
  return { ok: true, code: lines.join('\n'), entrypoint };
}

/** Compact, readable rendering of one traced variable. */
export function formatDebugValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  try {
    const json = JSON.stringify(value);
    if (json === undefined) return String(value);
    return json.length > 120 ? `${json.slice(0, 120)}…` : json;
  } catch {
    return String(value);
  }
}

/** Variable names whose value changed from the previous step — drives the change highlight. */
export function changedVars(
  current: Record<string, unknown>,
  previous: Record<string, unknown> | undefined,
): Set<string> {
  const changed = new Set<string>();
  for (const [name, value] of Object.entries(current)) {
    if (!previous || formatDebugValue(previous[name]) !== formatDebugValue(value)) {
      changed.add(name);
    }
  }
  return changed;
}
