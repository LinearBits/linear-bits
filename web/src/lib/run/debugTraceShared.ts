/** One recorded execution snapshot: a source line plus the visible variables after it ran. */
export interface DebugStep {
  line: number;
  vars: Record<string, unknown>;
}

export interface DebugTraceExtract {
  steps: DebugStep[];
  /** True when the runtime cap stopped recording before the program finished. */
  truncated: boolean;
  /** Program stdout with trace sentinel lines removed. */
  cleanStdout: string;
}

interface DebugInstrumentation {
  /** Instrumented source to hand to buildRunnableProgram. */
  code: string;
  /** Added to reported line numbers to map them back onto the editor draft. */
  lineOffset: number;
}

export type DebugInstrumentResult =
  | { ok: true; instrumented: DebugInstrumentation }
  | { ok: false; error: string };

/** Runtime cap on recorded steps — keeps hot loops from flooding stdout. */
export const DEBUG_STEP_CAP = 400;

export const DBG_PREFIX = '__DBG__';
export const DBG_CAP_SENTINEL = '__DBGCAP__';

export function blankStrings(line: string): string {
  let out = '';
  let quote: string | null = null;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index] as string;
    if (quote) {
      if (char === '\\') {
        out += '  ';
        index += 1;
        continue;
      }
      if (char === quote) {
        quote = null;
        out += char;
        continue;
      }
      out += ' ';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      out += char;
      continue;
    }
    out += char;
  }
  return out;
}

export function stripLineComment(line: string, marker: string): string {
  const index = line.indexOf(marker);
  return index >= 0 ? line.slice(0, index) : line;
}

/** Text between the signature's first `(` and its depth-matched `)`, or null. */
export function signatureParams(header: string): string | null {
  const start = header.indexOf('(');
  if (start < 0) return null;
  let depth = 0;
  for (let index = start; index < header.length; index += 1) {
    const char = header[index];
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') {
      depth -= 1;
      if (depth === 0) return header.slice(start + 1, index);
    }
  }
  return null;
}

/**
 * True when a (string-blanked, comment-stripped) line ends mid-statement — a trailing
 * binary operator, comma, or dot means the statement continues on the next line, so no
 * snapshot may be inserted at this boundary.
 */
export function endsMidStatement(trimmed: string): boolean {
  if (/(?:\+\+|--)$/.test(trimmed)) return false;
  return /(?:&&|\|\||=>|[+\-*/%<>=!&|^,.?])$/.test(trimmed);
}

/**
 * Strip a leading `label:` prefix so classification sees the real statement. A colon
 * followed by `=` or `:` is Go's `x:= 5` or a method reference, not a label.
 */
export function withoutLabel(trimmed: string): string {
  return trimmed.replace(/^[A-Za-z_$][\w$]*:(?![=:])\s*(?=\S)/, '');
}

export function leadingWhitespace(line: string): string {
  return line.match(/^[ \t]*/)?.[0] ?? '';
}

export interface Scope {
  quiet: boolean;
  names: string[];
}

export function visibleNames(scopes: Scope[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const scope of scopes) {
    for (const name of scope.names) {
      if (name === '_' || seen.has(name)) continue;
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

export function inQuiet(scopes: Scope[]): boolean {
  return scopes.some((scope) => scope.quiet);
}

export function parseCommaNames(raw: string): string[] {
  return raw
    .split(',')
    .map((name) => name.trim())
    .filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
}

/** Split a parameter list at depth-0 commas, so `Map<string, number>` or `func(a, b int)` stays one. */
export function topLevelParams(params: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < params.length; index += 1) {
    const char = params[index];
    // `<` opens a generic; Go's `<-chan` is a channel arrow, not a bracket.
    if (char === '(' || char === '[' || char === '{' || (char === '<' && params[index + 1] !== '-'))
      depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    // `>` closes a generic, but not the arrow in a default (`cmp = (a, b) => a - b`).
    else if (char === '>' && params[index - 1] !== '=') depth -= 1;
    else if (char === ',' && depth === 0) {
      segments.push(params.slice(start, index).trim());
      start = index + 1;
    }
  }
  const last = params.slice(start).trim();
  if (last) segments.push(last);
  return segments;
}
