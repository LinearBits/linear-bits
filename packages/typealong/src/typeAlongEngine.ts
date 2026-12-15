/**
 * Type-along engine — a keyboard-typing tutor for source code.
 *
 * The learner types the reference solution one character at a time. A wrong key
 * does not advance ("you don't move"); the caret only moves when the next
 * typeable character is correct.
 *
 * Formatting is elastic. Whitespace (spaces, tabs, newlines), comments
 * (line `//`, block comments, and language-gated `#`), and non-ASCII / special
 * glyphs (`→`, `—`, smart quotes, …) are auto-skipped so the learner only ever
 * types printable ASCII programming characters. That makes `n := len(nums)`,
 * `n:=len(nums)` and `n :=len(nums)` equivalent, lets you flow straight across
 * line breaks and comment runs, and never traps the caret on a character that
 * is awkward or impossible to produce from a normal keyboard.
 *
 * Function names can be jumped: language keywords (`func`, `for`, `if`, …) must
 * be typed in full, but an ordinary identifier immediately followed by `(` is
 * auto-filled the moment you type `(` — so `binarySearch(` can be entered as
 * just `(`.
 *
 * The module is pure and framework-free so it can be unit-tested in isolation;
 * {@link TypeAlongPane} owns the React/keyboard glue and all timing.
 */

import { buildCommentMask } from './typeAlongComments';

export interface TypeAlongState {
  /** The target text for the active section (normalized: LF, no edge blanks). */
  source: string;
  /**
   * Per-index comment mask for {@link source} (same length). Comment glyphs are
   * auto-skipped like whitespace; rebuilt when the source / language changes.
   */
  commentMask: boolean[];
  /** Language used to build {@link commentMask} (affects `#` comments). */
  lang: string | undefined;
  /** Index of the next typeable (printable ASCII) character to produce. */
  cursor: number;
  /**
   * The span being typed, `[start, end)` into {@link source}. A whole pass is
   * `0..source.length`; a run started part-way (or a drill over a few lines)
   * leaves the code outside the span on screen but never asks for it.
   */
  start: number;
  end: number;
  /** Wrong keystrokes so far. */
  mistakes: number;
  /** Advancing keystrokes so far (drives accuracy + a coarse WPM). */
  strokes: number;
  /** Characters the learner skipped by jumping a function name via `(`. */
  jumped: number;
  /** Current run of consecutive correct keystrokes (0 right after a mistake). */
  combo: number;
  /** Best combo reached this run. */
  maxCombo: number;
  /** Per-source-index miss counts, for the end-of-run mistake heatmap. */
  mistakeIndex: Record<number, number>;
  /** Bumped on every mistake so the view can retrigger a shake animation. */
  errorTick: number;
  /** The span auto-filled by the most recent jump, for a transient highlight. */
  lastJump: { from: number; to: number } | null;
  /** True once the caret reaches the end (ignoring trailing skippable runs). */
  done: boolean;
}

/**
 * Language keywords across the languages the studio ships (Python / JS-TS / Go /
 * Java / C-family). Keywords are typed in full; everything else is a jumpable
 * identifier. Deliberately excludes library calls like `print`/`len`/`require`
 * so those can be jumped with `(`.
 */
const TYPEALONG_KEYWORDS: ReadonlySet<string> = new Set([
  'if',
  'elif',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'break',
  'continue',
  'return',
  'yield',
  'pass',
  'goto',
  'func',
  'function',
  'def',
  'fn',
  'lambda',
  'return',
  'class',
  'struct',
  'interface',
  'enum',
  'trait',
  'impl',
  'record',
  'union',
  'const',
  'let',
  'var',
  'val',
  'mut',
  'static',
  'final',
  'auto',
  'new',
  'delete',
  'try',
  'catch',
  'except',
  'finally',
  'throw',
  'throws',
  'raise',
  'defer',
  'import',
  'from',
  'export',
  'package',
  'namespace',
  'using',
  'module',
  'public',
  'private',
  'protected',
  'internal',
  'abstract',
  'virtual',
  'override',
  'void',
  'int',
  'long',
  'short',
  'float',
  'double',
  'bool',
  'boolean',
  'char',
  'byte',
  'string',
  'str',
  'number',
  'unsigned',
  'signed',
  'size_t',
  'true',
  'false',
  'null',
  'nil',
  'none',
  'undefined',
  'this',
  'self',
  'super',
  'in',
  'is',
  'of',
  'as',
  'and',
  'or',
  'not',
  'with',
  'await',
  'async',
  'go',
  'chan',
  'map',
  'range',
  'type',
  'typeof',
  'instanceof',
  'sizeof',
  'typename',
  'template',
  'extends',
  'implements',
  'synchronized',
  'volatile',
  'constexpr',
]);

/** The delimiter that triggers a function-name jump when typed. */
const JUMP_DELIMITER = '(';

export function isWordChar(ch: string): boolean {
  return ch >= 'a' && ch <= 'z'
    ? true
    : ch >= 'A' && ch <= 'Z'
      ? true
      : ch >= '0' && ch <= '9'
        ? true
        : ch === '_' || ch === '$';
}

export function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

export function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

/**
 * Printable ASCII programming glyphs (`!`…`~`). Letters, digits, and the usual
 * operator/punctuation set that every keyboard can produce without compose keys.
 */
export function isTypeable(ch: string): boolean {
  if (ch.length === 0) return false;
  const code = ch.codePointAt(0)!;
  return code >= 0x21 && code <= 0x7e;
}

/**
 * Elastic characters the caret auto-skips: whitespace plus anything outside
 * printable ASCII (Unicode arrows, em-dashes, smart quotes, NBSP, …).
 * Comments are position-based — see {@link isAutoSkipped}.
 */
export function isSkippable(ch: string): boolean {
  return !isTypeable(ch);
}

/** True when index `pos` is whitespace/special or inside a comment span. */
function isAutoSkipped(src: string, pos: number, commentMask?: readonly boolean[]): boolean {
  if (pos < 0 || pos >= src.length) return false;
  return isSkippable(src[pos]!) || !!commentMask?.[pos];
}

export function isKeyword(word: string): boolean {
  return TYPEALONG_KEYWORDS.has(word);
}

/** First index >= pos that the learner must actually type (clamped to length). */
export function skipSkippable(src: string, pos: number, commentMask?: readonly boolean[]): number {
  let p = pos;
  while (p < src.length && isAutoSkipped(src, p, commentMask)) p++;
  return p;
}

/** Bounds of the identifier/keyword token covering `pos`, or null if none. */
export function wordBoundsAround(src: string, pos: number): { start: number; end: number } | null {
  if (pos < 0 || pos >= src.length || !isWordChar(src[pos]!)) return null;
  let start = pos;
  while (start > 0 && isWordChar(src[start - 1]!)) start--;
  let end = pos;
  while (end < src.length && isWordChar(src[end]!)) end++;
  return { start, end };
}

/** Drop a trailing whitespace tail so completion fires on the last real glyph. */
export function trimTrailing(text: string): string {
  return text.replace(/[\s]+$/u, '');
}

/**
 * Canonical form fed to the engine: CRLF/CR → LF, no leading blank lines (the
 * first line's own indentation is preserved), no trailing whitespace.
 */
export function normalizeSource(text: string): string {
  const lf = text.replace(/\r\n?/gu, '\n');
  const noLeadBlankLines = lf.replace(/^(?:[ \t]*\n)+/u, '');
  return trimTrailing(noLeadBlankLines);
}

/** `[start, end)` offsets into a normalized source. */
export interface TypeSpan {
  start: number;
  end: number;
}

export function createState(source: string, lang?: string, span?: TypeSpan): TypeAlongState {
  const normalized = normalizeSource(source);
  const commentMask = buildCommentMask(normalized, lang);
  const end = Math.min(normalized.length, Math.max(0, span?.end ?? normalized.length));
  const start = Math.min(end, Math.max(0, span?.start ?? 0));
  const first = skipSkippable(normalized, start, commentMask);
  const done = first >= end;
  return {
    source: normalized,
    commentMask,
    lang,
    cursor: done ? end : first,
    start,
    end,
    mistakes: 0,
    strokes: 0,
    jumped: 0,
    combo: 0,
    maxCombo: 0,
    mistakeIndex: {},
    errorTick: 0,
    lastJump: null,
    done,
  };
}

function advanceTo(
  state: TypeAlongState,
  next: number,
  opts: { keepJump?: boolean } = {},
): TypeAlongState {
  const skipped = skipSkippable(state.source, next, state.commentMask);
  const done = skipped >= state.end;
  const combo = state.combo + 1;
  return {
    ...state,
    cursor: done ? state.end : skipped,
    strokes: state.strokes + 1,
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    done,
    lastJump: opts.keepJump ? state.lastJump : null,
  };
}

function registerMistake(state: TypeAlongState, atIndex: number): TypeAlongState {
  return {
    ...state,
    mistakes: state.mistakes + 1,
    errorTick: state.errorTick + 1,
    combo: 0,
    lastJump: null,
    mistakeIndex: { ...state.mistakeIndex, [atIndex]: (state.mistakeIndex[atIndex] ?? 0) + 1 },
  };
}

/**
 * Apply a single normalized key. Callers pass a one-character string, or the
 * sentinels `'\n'` (Enter) and `'\t'` (Tab). Modifier chords are filtered out
 * before they reach here.
 */
export function applyKey(state: TypeAlongState, key: string): TypeAlongState {
  if (state.done) return state;
  const src = state.source;
  if (state.cursor >= state.end) return { ...state, done: true };

  // Skippable keys (whitespace, Unicode) never advance and never count as a mistake.
  if (isSkippable(key)) return state;

  // The cursor already sits on a typeable glyph, but re-skip defensively.
  const j = skipSkippable(src, state.cursor, state.commentMask);
  if (j >= state.end) return { ...state, done: true };
  const expected = src[j]!;

  // Exact match — the common path.
  if (key === expected) {
    return advanceTo(state, j + 1);
  }

  // Jump — typing `(` auto-fills a function name: an identifier (contains a
  // letter/_/$, so not a pure number), not a keyword, immediately followed by
  // `(` (allowing elastic skippable runs between the name and the paren).
  if (key === JUMP_DELIMITER) {
    const wb = wordBoundsAround(src, j);
    if (wb) {
      const afterWord = skipSkippable(src, wb.end, state.commentMask);
      const token = src.slice(wb.start, wb.end);
      if (src[afterWord] === JUMP_DELIMITER && !isKeyword(token) && /[A-Za-z_$]/u.test(token)) {
        const jumped: TypeAlongState = {
          ...state,
          cursor: wb.end,
          jumped: state.jumped + (wb.end - j),
          lastJump: { from: j, to: wb.end },
        };
        return advanceTo(jumped, afterWord + 1, { keepJump: true });
      }
    }
  }

  return registerMistake(state, j);
}

/** Accuracy in [0,1]; 1 when nothing has been typed yet. */
export function accuracy(state: TypeAlongState): number {
  const total = state.strokes + state.mistakes;
  return total === 0 ? 1 : state.strokes / total;
}

function scanMeaningful(
  src: string,
  lo: number,
  hi: number,
  commentMask: readonly boolean[] | undefined,
): number {
  let n = 0;
  for (let i = lo; i < hi; i++) {
    if (isTypeable(src[i]!) && !commentMask?.[i]) n++;
  }
  return n;
}

/**
 * `prefix[i]` = meaningful glyphs in `src[0..i)`, keyed on the comment mask. A
 * session's mask keeps its identity across keystrokes (states are spread, the
 * mask is only rebuilt with a new source), and the HUD reads counts several
 * times per key, so each (mask, source) pair is scanned once.
 */
const meaningfulPrefixCache = new WeakMap<
  readonly boolean[],
  { source: string; prefix: Uint32Array }
>();

function meaningfulPrefix(src: string, commentMask: readonly boolean[]): Uint32Array {
  const hit = meaningfulPrefixCache.get(commentMask);
  if (hit && hit.source === src) return hit.prefix;
  const prefix = new Uint32Array(src.length + 1);
  for (let i = 0; i < src.length; i++) {
    prefix[i + 1] = prefix[i]! + (isTypeable(src[i]!) && !commentMask[i] ? 1 : 0);
  }
  meaningfulPrefixCache.set(commentMask, { source: src, prefix });
  return prefix;
}

/**
 * Count of typeable glyphs the learner must produce in `src[start..end)`.
 * Comments (via mask) and non-typeable glyphs are excluded.
 */
export function countMeaningful(
  src: string,
  end: number,
  commentMask?: readonly boolean[],
  start = 0,
): number {
  const lo = Math.max(0, start);
  const hi = Math.min(end, src.length);
  if (hi <= lo) return 0;
  if (!commentMask) return scanMeaningful(src, lo, hi, undefined);
  const prefix = meaningfulPrefix(src, commentMask);
  return prefix[hi]! - prefix[lo]!;
}

const MEANINGFUL_LENGTH_CACHE_MAX = 128;
/** text -> count for the language it was measured in; insertion order is the eviction order. */
const meaningfulLengthCache = new Map<string, { lang: string | undefined; count: number }>();

/**
 * Count of typeable glyphs the learner must produce (skippable runs + comments
 * excluded). Pass `lang` so `#` comments are recognized for hash-comment
 * languages; pass a precomputed `commentMask` when counting a prefix of a
 * larger source (slice-then-scan would lose block-comment context).
 */
export function meaningfulLength(text: string, langOrMask?: string | readonly boolean[]): number {
  if (typeof langOrMask === 'object') return countMeaningful(text, text.length, langOrMask);
  const hit = meaningfulLengthCache.get(text);
  if (hit && hit.lang === langOrMask) return hit.count;
  const count = scanMeaningful(text, 0, text.length, buildCommentMask(text, langOrMask));
  meaningfulLengthCache.delete(text);
  meaningfulLengthCache.set(text, { lang: langOrMask, count });
  if (meaningfulLengthCache.size > MEANINGFUL_LENGTH_CACHE_MAX) {
    meaningfulLengthCache.delete(meaningfulLengthCache.keys().next().value!);
  }
  return count;
}

/** Typeable glyphs the caret has passed in the span (jumped names included). */
export function typedCount(state: TypeAlongState): number {
  return countMeaningful(state.source, state.cursor, state.commentMask, state.start);
}

/** Typeable glyphs the span asks for. */
export function spanCount(state: TypeAlongState): number {
  return countMeaningful(state.source, state.end, state.commentMask, state.start);
}

/**
 * Fraction of the span completed, in [0,1] — measured in typeable glyphs
 * (whitespace, comments, and special characters are auto-skipped and must not
 * inflate the meter), so it starts at 0 and advances one real character at a time.
 */
export function progress(state: TypeAlongState): number {
  const total = spanCount(state);
  if (total === 0) return 1;
  return Math.min(1, typedCount(state) / total);
}

/** 0-based line of offset `pos` in `source`. */
export function lineIndexAt(source: string, pos: number): number {
  let line = 0;
  const hi = Math.min(pos, source.length);
  for (let i = 0; i < hi; i++) if (source[i] === '\n') line++;
  return line;
}

/**
 * The span covering lines `from..to` (0-based, inclusive) of a normalized
 * source: from the first column of `from` to the end of `to`, newline excluded.
 */
export function spanForLines(source: string, from: number, to: number): TypeSpan {
  const lines = source.split('\n');
  const last = lines.length - 1;
  const a = Math.min(last, Math.max(0, from));
  const b = Math.min(last, Math.max(a, to));
  let start = 0;
  for (let i = 0; i < a; i++) start += lines[i]!.length + 1;
  let end = start;
  for (let i = a; i <= b; i++) end += lines[i]!.length + (i < b ? 1 : 0);
  return { start, end };
}

/** Per line of `source`: whether it holds anything the learner must type. */
export function typeableLines(source: string, commentMask?: readonly boolean[]): boolean[] {
  const out: boolean[] = [];
  let start = 0;
  for (const text of source.split('\n')) {
    const end = start + text.length;
    out.push(countMeaningful(source, end, commentMask, start) > 0);
    start = end + 1;
  }
  return out;
}

/**
 * Split source into typed-in-sequence sections at blank-line boundaries. Each
 * section keeps its own indentation; blank-only input yields no sections.
 */
export function splitSections(source: string): string[] {
  const lf = source.replace(/\r\n?/gu, '\n');
  const sections = lf
    .split(/\n(?:[ \t]*\n)+/u)
    .map((s) => normalizeSource(s))
    .filter((s) => s.length > 0);
  if (sections.length > 0) return sections;
  const whole = normalizeSource(lf);
  return whole.length > 0 ? [whole] : [];
}

/** How much of the solution the learner types before advancing. */
export type Granularity = 'line' | 'chunk' | 'full';

/**
 * Control / branch headers that open a brace-complete chunk unit.
 * `func` is intentionally excluded so a function body can still yield
 * separate if/for/else units.
 */
function isControlBlockHeader(line: string): boolean {
  const t = line.trim();
  if (t.length === 0) return false;
  if (/^else\b/.test(t)) return true;
  return /^(if|for|switch|select|while|try|catch|finally)\b/.test(t);
}

/** Split `} else …` / `} else if …` onto two lines so if and else are separate units. */
function expandElseJoints(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const m = line.match(/^(\s*)\}(\s*)(else\b.*)$/u);
    if (m) {
      out.push(`${m[1]}}`);
      out.push(`${m[1]}${m[3]}`);
    } else {
      out.push(line);
    }
  }
  return out;
}

/** Net brace delta for a line (left-to-right; strings/comments not special-cased). */
function braceDelta(line: string): number {
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  return depth;
}

/**
 * Take a control header through its matching closing brace (nested blocks included).
 * If the header never opens a brace, the single header line is the unit.
 */
function takeBraceBlock(lines: string[], start: number): { unit: string; next: number } {
  const header = lines[start]!;
  if (!header.includes('{')) {
    const end = header.trimEnd();
    // `if (!root) return 0;` is complete on its own line; pulling on until a
    // `{` swallowed the rest of the function into the guard's unit. Open parens
    // mean a wrapped header (`for (let i = 0;`), which still runs to its brace.
    const openParens = (header.match(/\(/g)?.length ?? 0) - (header.match(/\)/g)?.length ?? 0);
    if (end.endsWith(';') && openParens === 0) {
      return { unit: trimTrailing(header), next: start + 1 };
    }
    // A Python-style `if x:` block is its header and the lines indented under it.
    if (end.endsWith(':')) {
      const indent = header.length - header.trimStart().length;
      let i = start + 1;
      let next = start + 1;
      while (i < lines.length) {
        const line = lines[i]!;
        i++;
        if (line.trim().length === 0) continue;
        if (line.length - line.trimStart().length <= indent) break;
        next = i;
      }
      return { unit: trimTrailing(lines.slice(start, next).join('\n')), next };
    }
  }
  const buf: string[] = [];
  let depth = 0;
  let seenOpen = false;
  let i = start;

  while (i < lines.length) {
    const line = lines[i]!;
    buf.push(line);
    const delta = braceDelta(line);
    depth += delta;
    if (delta > 0 || line.includes('{')) seenOpen = true;
    i++;
    if (seenOpen && depth <= 0) break;
    // Header with no `{` on the first line: keep pulling until one appears, then
    // close; if the section ends first, the gathered lines are the unit.
    if (!seenOpen && i < lines.length && isControlBlockHeader(lines[i]!) && buf.length > 0) {
      break;
    }
  }

  return { unit: trimTrailing(buf.join('\n')), next: i };
}

/**
 * Chunk granularity: brace-complete if/else/for (etc.) bodies, plus blank-line
 * groups of non-control lines. Never mid-body slices.
 */
function splitChunkUnits(norm: string): string[] {
  const lines = expandElseJoints(norm.split('\n'));
  const units: string[] = [];
  let i = 0;

  while (i < lines.length) {
    if ((lines[i] ?? '').trim().length === 0) {
      i++;
      continue;
    }

    if (isControlBlockHeader(lines[i]!)) {
      const { unit, next } = takeBraceBlock(lines, i);
      if (unit.length > 0) units.push(unit);
      i = next;
      continue;
    }

    // Non-control run: consecutive lines until a blank line or control header.
    const start = i;
    while (i < lines.length) {
      const t = (lines[i] ?? '').trim();
      if (t.length === 0) break;
      if (i > start && isControlBlockHeader(lines[i]!)) break;
      i++;
    }
    const group = trimTrailing(lines.slice(start, i).join('\n'));
    if (group.length > 0) units.push(group);
  }

  return units;
}

/**
 * Split source into the units the learner steps through, per granularity:
 *  - `line`  — one non-blank line at a time.
 *  - `chunk` — brace-complete if/else/for (etc.) blocks, and blank-line groups
 *    of other lines — never a mid-body N-line slice.
 *  - `full`  — the whole solution as one unit.
 * Each unit keeps its own indentation; blank-only input yields no units.
 */
export function splitUnits(source: string, granularity: Granularity): string[] {
  const norm = normalizeSource(source);
  if (norm.length === 0) return [];
  if (granularity === 'full') return [norm];
  if (granularity === 'chunk') {
    const units = splitChunkUnits(norm);
    return units.length > 0 ? units : [norm];
  }

  const blocks = norm
    .split(/\n(?:[ \t]*\n)+/u)
    .map((b) => trimTrailing(b))
    .filter((b) => b.trim().length > 0);

  const units: string[] = [];
  for (const block of blocks) {
    for (const ln of block.split('\n')) {
      if (ln.trim().length > 0) units.push(ln);
    }
  }
  return units.length > 0 ? units : [norm];
}
