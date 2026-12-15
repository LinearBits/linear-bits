import { splitTopLevel } from './harness/callables';
import { normalizeRunLang } from './runnerTypes';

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
  { ok: true; instrumented: DebugInstrumentation } | { ok: false; error: string };

/** Runtime cap on recorded steps — keeps hot loops from flooding stdout. */
export const DEBUG_STEP_CAP = 400;

const DBG_PREFIX = '__DBG__';
const DBG_CAP_SENTINEL = '__DBGCAP__';

export function debugTraceSupported(lang?: string): boolean {
  const normalized = normalizeRunLang(lang);
  return (
    normalized === 'go' ||
    normalized === 'javascript' ||
    normalized === 'typescript' ||
    normalized === 'python' ||
    normalized === 'java'
  );
}

/** Human reason shown when the Debug toggle is unavailable for a language. */
export function debugUnsupportedReason(lang?: string): string {
  return `Step tracing isn't available for ${normalizeRunLang(lang) || 'this language'} yet.`;
}

/** Replace string literal contents with spaces so brace/paren scanning ignores them. */
function blankStrings(line: string): string {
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

function stripLineComment(line: string, marker: string): string {
  const index = line.indexOf(marker);
  return index >= 0 ? line.slice(0, index) : line;
}

/** Text between the signature's first `(` and its depth-matched `)`, or null. */
function signatureParams(header: string): string | null {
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
function endsMidStatement(trimmed: string): boolean {
  if (/(?:\+\+|--)$/.test(trimmed)) return false;
  return /(?:&&|\|\||=>|[+\-*/%<>=!&|^,.?])$/.test(trimmed);
}

/**
 * Strip a leading `label:` prefix so classification sees the real statement. A colon
 * followed by `=` or `:` is Go's `x:= 5` or a method reference, not a label.
 */
function withoutLabel(trimmed: string): string {
  return trimmed.replace(/^[A-Za-z_$][\w$]*:(?![=:])\s*(?=\S)/, '');
}

function leadingWhitespace(line: string): string {
  return line.match(/^[ \t]*/)?.[0] ?? '';
}

interface Scope {
  quiet: boolean;
  names: string[];
}

function visibleNames(scopes: Scope[]): string[] {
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

function inQuiet(scopes: Scope[]): boolean {
  return scopes.some((scope) => scope.quiet);
}

function parseCommaNames(raw: string): string[] {
  return raw
    .split(',')
    .map((name) => name.trim())
    .filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
}

/** Predeclared Go type names — never variables, so never snapshot captures. */
const GO_PREDECLARED = new Set([
  'any',
  'bool',
  'byte',
  'comparable',
  'complex64',
  'complex128',
  'error',
  'float32',
  'float64',
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'rune',
  'string',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'uintptr',
]);

/** Param names from a Go signature chunk list (`a, b int, c string` → a, b, c). */
function goParamNames(raw: string): string[] {
  const names: string[] = [];
  // Depth-aware: `less func(a, b int) bool` must not yield a phantom `b`.
  for (const chunk of topLevelParams(raw)) {
    const token = chunk.trim().split(/\s+/)[0] ?? '';
    if (/^[A-Za-z_]\w*$/.test(token) && !GO_PREDECLARED.has(token)) names.push(token);
  }
  return names;
}

const GO_SNAPSHOT_CALL = '__runnerDbg';

function goSnapshot(line: number, names: string[]): string {
  const pairs = names.map((name) => `${JSON.stringify(name)}, ${name}`).join(', ');
  return `${GO_SNAPSHOT_CALL}(${line}${pairs ? `, ${pairs}` : ''})`;
}

const GO_HELPER = `
var __runnerDbgN int

// encoding/json writes []byte as base64 ("MTEw" for a grid row) and drops
// unexported struct fields ({} for a learner's own pair{val, idx}). Bytes are
// shown as characters; a value that marshals to an empty object while %+v
// names fields falls back to the %+v text.
func __runnerDbgBytes(row []byte) []string {
	out := make([]string, len(row))
	for j, c := range row {
		out[j] = string(rune(c))
	}
	return out
}

func __runnerDbgHas(text string, part string) bool {
	for i := 0; i+len(part) <= len(text); i++ {
		if text[i:i+len(part)] == part {
			return true
		}
	}
	return false
}

func __runnerDbgValue(v interface{}) []byte {
	switch b := v.(type) {
	case []byte:
		v = __runnerDbgBytes(b)
	case [][]byte:
		rows := make([][]string, len(b))
		for r, row := range b {
			rows[r] = __runnerDbgBytes(row)
		}
		v = rows
	}
	value, err := __runner_json.Marshal(v)
	if err != nil {
		value, _ = __runner_json.Marshal(__runner_fmt.Sprint(v))
		return value
	}
	if __runnerDbgHas(string(value), "{}") {
		if text := __runner_fmt.Sprintf("%+v", v); __runnerDbgHas(text, ":") {
			value, _ = __runner_json.Marshal(text)
		}
	}
	return value
}

func __runnerDbg(line int, kv ...interface{}) {
	__runnerDbgN++
	if __runnerDbgN > ${DEBUG_STEP_CAP} {
		if __runnerDbgN == ${DEBUG_STEP_CAP + 1} {
			__runner_fmt.Println("${DBG_CAP_SENTINEL}")
		}
		return
	}
	out := "${DBG_PREFIX}{\\"l\\":" + __runner_fmt.Sprint(line) + ",\\"v\\":{"
	for i := 0; i+1 < len(kv); i += 2 {
		name, ok := kv[i].(string)
		if !ok {
			continue
		}
		encodedName, _ := __runner_json.Marshal(name)
		value := __runnerDbgValue(kv[i+1])
		if i > 0 {
			out += ","
		}
		out += string(encodedName) + ":" + string(value)
	}
	__runner_fmt.Println(out + "}}")
}
`;

function instrumentGo(code: string, entrypoint: string): DebugInstrumentResult {
  if (!/^[A-Za-z_]\w*$/.test(entrypoint) || entrypoint === 'main') {
    return {
      ok: false,
      error: 'Step tracing needs a plain solution function (not func main) as the entrypoint.',
    };
  }
  const lines = code.split('\n');
  const headerPattern = new RegExp(`^\\s*func\\s+${entrypoint}\\s*\\(`);
  const headerIndex = lines.findIndex((line) => headerPattern.test(line));
  if (headerIndex < 0) {
    return { ok: false, error: `Could not find func ${entrypoint} to trace.` };
  }
  const header = lines[headerIndex] as string;
  if (!header.trimEnd().endsWith('{')) {
    return { ok: false, error: 'Step tracing needs the function signature on a single line.' };
  }
  const paramsRaw = signatureParams(header);
  if (paramsRaw === null) {
    return { ok: false, error: `Could not read the parameters of func ${entrypoint}.` };
  }
  const scopes: Scope[] = [{ quiet: false, names: goParamNames(paramsRaw) }];

  const out: string[] = lines.slice(0, headerIndex + 1);
  out.push(`${leadingWhitespace(header)}\t${goSnapshot(headerIndex + 1, visibleNames(scopes))}`);
  let inserted = 1;
  let parenBalance = 0;
  let bodyEnd = -1;
  // True while the previous line ended mid-statement (trailing operator/comma/dot) —
  // inserting anything at that boundary would splice a call into the expression.
  let midStatement = false;

  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    const raw = lines[index] as string;
    const stripped = stripLineComment(blankStrings(raw), '//');
    if (stripped.includes('`') || stripped.includes('/*')) {
      return {
        ok: false,
        error: 'Step tracing does not support raw strings or block comments yet.',
      };
    }
    if (/\bgoto\b/.test(stripped)) {
      return { ok: false, error: 'Step tracing does not support goto statements.' };
    }
    const trimmed = stripped.trim();
    const statement = withoutLabel(trimmed);
    const origLine = index + 1;
    const opens = (stripped.match(/\{/g) ?? []).length;
    const closes = (stripped.match(/\}/g) ?? []).length;
    const quietIn = inQuiet(scopes);
    const isControlHeader = /^(for\b|if\b|else\b|\}\s*else\b)/.test(statement);
    const isQuietHeader =
      /^(switch\b|select\b)/.test(statement) ||
      /\bfunc\s*\(/.test(stripped) ||
      /=>\s*\{/.test(stripped);
    const beforeParen = parenBalance;
    parenBalance += (stripped.match(/[([]/g) ?? []).length;
    parenBalance -= (stripped.match(/[)\]]/g) ?? []).length;
    if (parenBalance < 0) parenBalance = 0;
    const enteredMid = midStatement;
    midStatement = endsMidStatement(trimmed) || parenBalance > 0;

    if (!quietIn && isControlHeader) {
      // Headers must open their body brace on the same line, with nothing clever inline —
      // a condition continued on the next line or a composite literal in the header would
      // otherwise get a snapshot spliced into it.
      const firstBrace = stripped.indexOf('{');
      if (firstBrace < 0 && (midStatement || enteredMid)) {
        return {
          ok: false,
          error: 'Step tracing needs each for/if header on a single line.',
        };
      }
      if (firstBrace > 0 && !/\s/.test(stripped[firstBrace - 1] as string)) {
        return {
          ok: false,
          error: 'Step tracing does not support composite literals inside for/if headers yet.',
        };
      }
    }

    // Header-declared names (for i := …; for i, v := range …; if v, ok := …) go into the
    // scope the header opens, not the enclosing one.
    let pendingHeaderNames: string[] = [];
    const headerDecl = statement.match(
      /^(?:for|if|\}\s*else\s+if)\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*:=/,
    );
    if (headerDecl) pendingHeaderNames = parseCommaNames(headerDecl[1] ?? '');
    else if (beforeParen === 0 && !enteredMid) {
      // Plain declarations bind in the scope that exists before any brace this line opens
      // (`out := []int{` declares out outside the literal's block).
      const decl =
        statement.match(/^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*:=/) ??
        statement.match(/^var\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)/);
      if (decl) {
        const top = scopes[scopes.length - 1] as Scope;
        top.names.push(...parseCommaNames(decl[1] ?? ''));
      }
    }

    // Walk the braces in order so `} else {` closes then reopens correctly.
    let functionClosed = false;
    let sawOpen = false;
    for (const char of stripped) {
      if (char === '{') {
        sawOpen = true;
        scopes.push({
          quiet: isQuietHeader || (!isControlHeader && opens > closes),
          names: pendingHeaderNames,
        });
        pendingHeaderNames = [];
      } else if (char === '}') {
        if (scopes.length === 1) {
          functionClosed = true;
          break;
        }
        scopes.pop();
      }
    }
    out.push(raw);
    if (functionClosed) {
      bodyEnd = index;
      break;
    }

    if (quietIn || inQuiet(scopes)) continue;
    if (beforeParen > 0 || parenBalance > 0 || enteredMid || midStatement) continue;

    const indent = leadingWhitespace(raw);
    if (sawOpen && isControlHeader && opens >= closes) {
      // First statement inside a loop/branch body: capture each entry into the block.
      out.push(`${indent}\t${goSnapshot(origLine, visibleNames(scopes))}`);
      inserted += 1;
      continue;
    }
    if (/^(?:return\b|panic\s*\()/.test(statement) && opens === closes) {
      // Snapshot the state the function returns with, just before it leaves. A trailing
      // panic(...) is a terminating statement too: a snapshot after it means "missing return".
      out.splice(out.length - 1, 0, `${indent}${goSnapshot(origLine, visibleNames(scopes))}`);
      inserted += 1;
      continue;
    }
    if (opens > 0 || closes > 0) continue;
    if (!trimmed || /^[A-Za-z_]\w*:$/.test(trimmed)) continue;
    if (/^(break|continue|fallthrough|case\b|default:)/.test(statement)) continue;

    out.push(`${indent}${goSnapshot(origLine, visibleNames(scopes))}`);
    inserted += 1;
  }

  if (bodyEnd < 0) {
    return { ok: false, error: `Could not read the body of func ${entrypoint}.` };
  }
  if (inserted < 2) {
    return { ok: false, error: 'Nothing to trace in this function yet.' };
  }
  out.push(...lines.slice(bodyEnd + 1));
  return {
    ok: true,
    instrumented: { code: `${out.join('\n')}\n${GO_HELPER}`, lineOffset: 0 },
  };
}

function scriptSnapshot(line: number, names: string[]): string {
  return `__runnerDbg(${line}, { ${names.join(', ')} });`;
}

function scriptHelper(lang: 'javascript' | 'typescript'): string {
  const sig =
    lang === 'typescript' ? '(line: number, vars: Record<string, unknown>): void' : '(line, vars)';
  const safeDecl =
    lang === 'typescript' ? 'const safe: Record<string, unknown> = {};' : 'const safe = {};';
  // JSON.stringify writes a Map or Set as {} and throws on a nested BigInt, so a
  // learner's \`new Map()\` read as empty in every step.
  const replacerSig = lang === 'typescript' ? '(_key: string, v: unknown): unknown' : '(_key, v)';
  const objectType = lang === 'typescript' ? ': Record<string, unknown>' : '';
  const arrayType = lang === 'typescript' ? ': unknown[]' : '';
  return `
let __runnerDbgN = 0;
function __runnerDbgPlain${replacerSig} {
  // forEach rather than spread / Object.fromEntries: the helper must compile
  // under whatever target the TypeScript runner uses, ES5 included.
  if (v instanceof Map) {
    const entries${objectType} = {};
    v.forEach((item, k) => {
      entries[String(k)] = item;
    });
    return entries;
  }
  if (v instanceof Set) {
    const items${arrayType} = [];
    v.forEach((item) => {
      items.push(item);
    });
    return items;
  }
  if (typeof v === 'bigint') return String(v);
  return v;
}

function __runnerDbg${sig} {
  __runnerDbgN += 1;
  if (__runnerDbgN > ${DEBUG_STEP_CAP}) {
    if (__runnerDbgN === ${DEBUG_STEP_CAP + 1}) console.log('${DBG_CAP_SENTINEL}');
    return;
  }
  ${safeDecl}
  for (const key of Object.keys(vars)) {
    const value = vars[key];
    if (value === undefined) {
      safe[key] = 'undefined';
      continue;
    }
    try {
      safe[key] = JSON.parse(JSON.stringify(value, __runnerDbgPlain));
    } catch {
      safe[key] = String(value);
    }
  }
  try {
    console.log('${DBG_PREFIX}' + JSON.stringify({ l: line, v: safe }));
  } catch {
    /* unserializable snapshot — skip */
  }
}
`;
}

/**
 * Blank string/regex literal contents and cut `//` comments for one JS/TS line, so brace
 * and paren scanning ignores them. Regex-vs-division is decided by the preceding
 * meaningful token. Returns null when the line can't be scanned safely (unterminated
 * regex, template literal, block comment).
 */
function blankScriptLine(line: string): string | null {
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
    if (char === '`') return null;
    if (char === '"' || char === "'") {
      quote = char;
      out += char;
      continue;
    }
    if (char === '/') {
      const next = line[index + 1];
      if (next === '/') return out;
      if (next === '*') return null;
      const before = out.trimEnd();
      const regexContext =
        before === '' ||
        /[=([{,;!&|?:+\-*%<>~^]$/.test(before) ||
        /\b(?:return|typeof|case|in|of|new|delete|void|do|else|yield|await)$/.test(before);
      if (regexContext) {
        // Blank the regex literal body; a slash inside [...] does not terminate it.
        out += '/';
        let inClass = false;
        let closed = false;
        for (index += 1; index < line.length; index += 1) {
          const regexChar = line[index] as string;
          if (regexChar === '\\') {
            out += '  ';
            index += 1;
            continue;
          }
          if (regexChar === '[') inClass = true;
          else if (regexChar === ']') inClass = false;
          else if (regexChar === '/' && !inClass) {
            out += '/';
            closed = true;
            break;
          }
          out += ' ';
        }
        if (!closed) return null;
        continue;
      }
    }
    out += char;
  }
  return quote === null ? out : null;
}

/** Identifier names bound by one `const`/`let`/`var` declarator list, or null when too clever. */
function scriptDeclNames(trimmed: string): string[] | null {
  const decl = trimmed.match(/^(?:const|let|var)\s+(.+)$/);
  if (!decl) return null;
  const body = decl[1] ?? '';
  const names: string[] = [];
  // Destructuring: take target identifiers (`{ a, b: c }` binds a and c; `[x, y]` binds x, y).
  const destructure = body.match(/^([[{])([^\]}]*)[\]}]/);
  if (destructure) {
    if (/[[{]/.test(destructure[2] ?? '')) return null;
    for (const segment of (destructure[2] ?? '').split(',')) {
      const renamed = segment.includes(':') ? segment.split(':')[1] : segment;
      const name = (renamed ?? '')
        .replace(/=.*$/, '')
        .replace(/^\.\.\./, '')
        .trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name)) names.push(name);
      else if (name) return null;
    }
    return names;
  }
  // Plain declarator list: `let a = 1, b = 2;` — take the leading identifier of each declarator.
  let depth = 0;
  let start = 0;
  const segments: string[] = [];
  for (let index = 0; index <= body.length; index += 1) {
    const char = body[index];
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    else if ((char === ',' && depth === 0) || index === body.length) {
      segments.push(body.slice(start, index));
      start = index + 1;
    }
  }
  for (const segment of segments) {
    const name = segment.trim().match(/^([A-Za-z_$][\w$]*)/)?.[1];
    if (name) names.push(name);
  }
  return names;
}

/** Split a parameter list at depth-0 commas, so `Map<string, number>` or `func(a, b int)` stays one. */
function topLevelParams(params: string): string[] {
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

function instrumentScript(
  code: string,
  entrypoint: string,
  lang: 'javascript' | 'typescript',
): DebugInstrumentResult {
  if (!/^[A-Za-z_$][\w$]*$/.test(entrypoint)) {
    return { ok: false, error: 'Step tracing needs a plain named function as the entrypoint.' };
  }
  const lines = code.split('\n');
  const headerPattern = new RegExp(`^\\s*(?:async\\s+)?function\\s+${entrypoint}\\s*\\(`);
  const headerIndex = lines.findIndex((line) => headerPattern.test(line));
  if (headerIndex < 0) {
    return { ok: false, error: `Could not find function ${entrypoint} to trace.` };
  }
  const header = lines[headerIndex] as string;
  if (!header.trimEnd().endsWith('{')) {
    return { ok: false, error: 'Step tracing needs the function signature on a single line.' };
  }
  const paramsRaw = signatureParams(header);
  const segments = paramsRaw === null ? null : topLevelParams(paramsRaw);
  // Only a parameter that *starts* with `[` or `{` destructures. Checking the
  // whole list refused every TypeScript signature with `nums: number[]`.
  if (segments === null || segments.some((segment) => /^(?:\.\.\.)?\s*[[{]/.test(segment))) {
    return { ok: false, error: 'Step tracing does not support destructured parameters yet.' };
  }
  const params = segments
    .map((chunk) =>
      chunk
        .replace(/[?:=].*$/, '')
        .replace(/^\.\.\./, '')
        .trim(),
    )
    .filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
  const scopes: Scope[] = [{ quiet: false, names: params }];

  const out: string[] = lines.slice(0, headerIndex + 1);
  out.push(
    `${leadingWhitespace(header)}  ${scriptSnapshot(headerIndex + 1, visibleNames(scopes))}`,
  );
  let inserted = 1;
  let parenBalance = 0;
  let bodyEnd = -1;
  let midStatement = false;
  // Set by a brace-less `if (…)` / `else` header: the next statement line IS the body, so
  // inserting a snapshot before or after it would change what the conditional guards.
  let braceLessBody = false;

  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    const raw = lines[index] as string;
    const stripped = blankScriptLine(raw);
    if (stripped === null) {
      return {
        ok: false,
        error:
          'Step tracing does not support template literals, block comments, or multi-line strings yet.',
      };
    }
    const trimmed = stripped.trim();
    const statement = withoutLabel(trimmed);
    const origLine = index + 1;
    const opens = (stripped.match(/\{/g) ?? []).length;
    const closes = (stripped.match(/\}/g) ?? []).length;
    const quietIn = inQuiet(scopes);
    const isControlHeader = /^(for\b|if\b|while\b|else\b|do\b|\}\s*else\b)/.test(statement);
    const isQuietHeader =
      /^(switch\b|class\b|try\b|catch\b|finally\b|\}\s*catch\b|\}\s*finally\b)/.test(statement) ||
      /\bfunction\b/.test(stripped) ||
      /=>/.test(stripped);
    const beforeParen = parenBalance;
    parenBalance += (stripped.match(/[([]/g) ?? []).length;
    parenBalance -= (stripped.match(/[)\]]/g) ?? []).length;
    if (parenBalance < 0) parenBalance = 0;
    const enteredMid = midStatement;
    midStatement = endsMidStatement(trimmed) || parenBalance > 0;
    const enteredBraceLess = braceLessBody;
    braceLessBody = false;

    if (!quietIn && isControlHeader && !stripped.includes('{')) {
      if (midStatement || enteredMid) {
        return {
          ok: false,
          error: 'Step tracing needs each control-flow header on a single line.',
        };
      }
      // `if (cond)` with the body on the next line, or a lone `else`.
      braceLessBody = true;
    }
    if (!quietIn && isControlHeader && opens > closes && !trimmed.endsWith('{')) {
      return {
        ok: false,
        error: 'Step tracing does not support multi-line literals inside headers yet.',
      };
    }

    let pendingHeaderNames: string[] = [];
    let skipSnapshot = false;
    const headerDecl = statement.match(
      /^(?:for|while|if)\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/,
    );
    if (headerDecl) pendingHeaderNames = parseCommaNames(headerDecl[1] ?? '');
    else if (beforeParen === 0 && !enteredMid) {
      const declNames = scriptDeclNames(statement);
      if (declNames === null && /^(?:const|let|var)\b/.test(statement)) skipSnapshot = true;
      if (declNames) {
        const top = scopes[scopes.length - 1] as Scope;
        top.names.push(...declNames);
      }
    }

    let functionClosed = false;
    let sawOpen = false;
    for (const char of stripped) {
      if (char === '{') {
        sawOpen = true;
        scopes.push({
          quiet: isQuietHeader || (!isControlHeader && opens > closes),
          names: pendingHeaderNames,
        });
        pendingHeaderNames = [];
      } else if (char === '}') {
        if (scopes.length === 1) {
          functionClosed = true;
          break;
        }
        scopes.pop();
      }
    }
    out.push(raw);
    if (functionClosed) {
      bodyEnd = index;
      break;
    }

    if (quietIn || inQuiet(scopes)) continue;
    if (beforeParen > 0 || parenBalance > 0 || enteredMid || midStatement) continue;
    if (enteredBraceLess || braceLessBody) continue;
    // A statement whose continuation begins on the next line (`.then(…)`, `? a : b`).
    const nextTrimmed = (lines[index + 1] ?? '').trim();
    if (/^[.?:+\-*/%<>=&|,)\]]/.test(nextTrimmed) && !/^\/\//.test(nextTrimmed)) continue;

    const indent = leadingWhitespace(raw);
    if (sawOpen && isControlHeader && opens >= closes) {
      out.push(`${indent}  ${scriptSnapshot(origLine, visibleNames(scopes))}`);
      inserted += 1;
      continue;
    }
    if (/^return\b/.test(statement) && opens === closes) {
      out.splice(out.length - 1, 0, `${indent}${scriptSnapshot(origLine, visibleNames(scopes))}`);
      inserted += 1;
      continue;
    }
    if (opens > 0 || closes > 0) continue;
    if (!trimmed || /^[A-Za-z_$][\w$]*:$/.test(trimmed)) continue;
    if (/^(break|continue|case\b|default:)/.test(statement)) continue;

    if (skipSnapshot) continue;
    out.push(`${indent}${scriptSnapshot(origLine, visibleNames(scopes))}`);
    inserted += 1;
  }

  if (bodyEnd < 0) {
    return { ok: false, error: `Could not read the body of function ${entrypoint}.` };
  }
  if (inserted < 2) {
    return { ok: false, error: 'Nothing to trace in this function yet.' };
  }
  out.push(...lines.slice(bodyEnd + 1));
  return {
    ok: true,
    instrumented: { code: `${out.join('\n')}\n${scriptHelper(lang)}`, lineOffset: 0 },
  };
}

function pythonWrapper(entrypoint: string): string {
  return `

def __runner_debug_wrap(fn):
    import sys
    import json as __dbg_json

    # Decorated callables (functools.lru_cache etc.) hide __code__; fall back to the
    # wrapped function's code object, or run untraced rather than crash.
    target = getattr(fn, '__code__', None)
    if target is None:
        target = getattr(getattr(fn, '__wrapped__', None), '__code__', None)
    state = {'count': 0, 'active': False}

    def __wrapped(*args, **kwargs):
        # Recursive calls re-enter through this wrapper; only the outermost call may
        # install/uninstall the tracer or nested returns would silently stop tracing.
        if target is None or state['active']:
            return fn(*args, **kwargs)

        def __tracer(frame, event, arg):
            if frame.f_code is not target:
                return None
            if event in ('line', 'return'):
                state['count'] += 1
                if state['count'] > ${DEBUG_STEP_CAP}:
                    if state['count'] == ${DEBUG_STEP_CAP + 1}:
                        print('${DBG_CAP_SENTINEL}')
                    return __tracer
                safe = {}
                for key, value in list(frame.f_locals.items()):
                    try:
                        # allow_nan=False: json.dumps writes inf as a bare
                        # Infinity token, which JSON.parse rejects; raising
                        # here sends it down the repr path ('inf') instead.
                        __dbg_json.dumps(value, allow_nan=False)
                    except Exception:
                        value = repr(value)
                    safe[key] = value
                print('${DBG_PREFIX}' + __dbg_json.dumps({'l': frame.f_lineno, 'v': safe}, allow_nan=False))
            return __tracer

        state['active'] = True
        sys.settrace(__tracer)
        try:
            return fn(*args, **kwargs)
        finally:
            sys.settrace(None)
            state['active'] = False

    return __wrapped


${entrypoint} = __runner_debug_wrap(${entrypoint})
`;
}

function instrumentPython(code: string, entrypoint: string): DebugInstrumentResult {
  if (!/^[A-Za-z_]\w*$/.test(entrypoint)) {
    return {
      ok: false,
      error: 'Step tracing needs a plain top-level function (not a class method) to trace.',
    };
  }
  const definition = new RegExp(`^def\\s+${entrypoint}\\s*\\(`, 'm');
  if (!definition.test(code)) {
    return { ok: false, error: `Could not find def ${entrypoint} to trace.` };
  }
  // buildPythonProgram composes the runnable source with the draft trimmed, so runtime line
  // numbers are offset by however many blank lines the draft opens with.
  const leading = code.match(/^\s*/)?.[0] ?? '';
  const lineOffset = (leading.match(/\n/g) ?? []).length;
  return {
    ok: true,
    instrumented: { code: `${code}${pythonWrapper(entrypoint)}`, lineOffset },
  };
}

const JAVA_SNAPSHOT_CALL = '__RunnerDbg.snap';

function javaSnapshot(line: number, names: string[]): string {
  const pairs = names.map((name) => `${JSON.stringify(name)}, ${name}`).join(', ');
  return `${JAVA_SNAPSHOT_CALL}(${line}${pairs ? `, ${pairs}` : ''});`;
}

/** Keywords that can open a statement but are never a local-variable type. */
const JAVA_STATEMENT_KEYWORDS = new Set([
  'assert',
  'break',
  'case',
  'catch',
  'continue',
  'default',
  'do',
  'else',
  'finally',
  'for',
  'if',
  'import',
  'instanceof',
  'new',
  'package',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'try',
  'void',
  'while',
  'yield',
]);

/**
 * Remove balanced `<…>` type-argument spans (`Map<Integer, List<Integer>>` → `Map`) so
 * declaration parsing sees `Type name`. A span is only stripped when it follows an
 * identifier and contains nothing but type-ish characters, so comparisons survive; the
 * output is used solely for extracting declared names, never re-emitted.
 */
function stripJavaGenerics(text: string): string {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const char = text[index] as string;
    if (char === '<' && /[\w$>]/.test(out.trimEnd().slice(-1))) {
      let depth = 0;
      let cursor = index;
      let closed = false;
      for (; cursor < text.length; cursor += 1) {
        const inner = text[cursor] as string;
        if (inner === '<') depth += 1;
        else if (inner === '>') {
          depth -= 1;
          if (depth === 0) {
            closed = true;
            break;
          }
        } else if (!/[\w$.,\s[\]?&]/.test(inner)) break;
      }
      if (closed) {
        index = cursor + 1;
        continue;
      }
    }
    out += char;
    index += 1;
  }
  return out;
}

/**
 * Names bound by one `Type a = …, b = …;` statement, split into initialized names (safe to
 * snapshot immediately) and uninitialized ones (`int x;` — capturing before assignment is a
 * definite-assignment compile error in Java). Null when the statement is not a declaration.
 */
function javaDeclNames(
  statement: string,
): { initialized: string[]; uninitialized: string[] } | null {
  const stripped = stripJavaGenerics(statement);
  const match = stripped.match(
    /^(?:final\s+)?([A-Za-z_$][\w$.]*)(?:\s*\[\s*\])*\s+([A-Za-z_$].*)$/,
  );
  if (!match || JAVA_STATEMENT_KEYWORDS.has(match[1] ?? '')) return null;
  const initialized: string[] = [];
  const uninitialized: string[] = [];
  for (const segment of splitTopLevel(match[2] ?? '')) {
    const name = segment.match(/^([A-Za-z_$][\w$]*)/)?.[1];
    if (!name) return null;
    const rest = segment
      .slice(name.length)
      .replace(/^(?:\s*\[\s*\])*/, '')
      .trimStart();
    if (rest.startsWith('=') && !rest.startsWith('==')) initialized.push(name);
    else uninitialized.push(name);
  }
  return { initialized, uninitialized };
}

/** Param names from a Java signature chunk list (`int[] nums, Map<K, V> map` → nums, map). */
function javaParamNames(raw: string): string[] {
  const names: string[] = [];
  for (const chunk of splitTopLevel(raw)) {
    const cleaned = chunk
      .replace(/@[A-Za-z_$][\w$]*(?:\([^)]*\))?\s*/g, '')
      .replace(/^final\s+/, '')
      .trim();
    if (!cleaned) continue;
    const token = cleaned.split(/\s+/).pop() ?? '';
    const name = token.replace(/(?:\[\s*\])+$/, '').replace(/^\.{3}/, '');
    if (/^[A-Za-z_$][\w$]*$/.test(name)) names.push(name);
  }
  return names;
}

const JAVA_HELPER = `
class __RunnerDbg {
  static int emitted = 0;
  static void snap(int line, Object... kv) {
    emitted++;
    if (emitted > ${DEBUG_STEP_CAP}) {
      if (emitted == ${DEBUG_STEP_CAP + 1}) System.out.println("${DBG_CAP_SENTINEL}");
      return;
    }
    StringBuilder out = new StringBuilder("${DBG_PREFIX}{\\"l\\":").append(line).append(",\\"v\\":{");
    for (int i = 0; i + 1 < kv.length; i += 2) {
      if (i > 0) out.append(',');
      out.append(quote(String.valueOf(kv[i]))).append(':').append(json(kv[i + 1], 0));
    }
    System.out.println(out.append("}}"));
  }
  static String quote(String value) {
    StringBuilder out = new StringBuilder("\\"");
    for (int i = 0; i < value.length(); i++) {
      char c = value.charAt(i);
      if (c == '"' || c == '\\\\') out.append('\\\\').append(c);
      else if (c == '\\n') out.append("\\\\n");
      else if (c == '\\r') out.append("\\\\r");
      else if (c == '\\t') out.append("\\\\t");
      else if (c < 0x20) out.append(String.format("\\\\u%04x", (int) c));
      else out.append(c);
    }
    return out.append('\\"').toString();
  }
  static String json(Object value, int depth) {
    if (value == null) return "null";
    if (depth > 6) return quote(String.valueOf(value));
    if (value instanceof Boolean || value instanceof Byte || value instanceof Short
        || value instanceof Integer || value instanceof Long) return String.valueOf(value);
    if (value instanceof Float || value instanceof Double) {
      double d = ((Number) value).doubleValue();
      if (Double.isNaN(d) || Double.isInfinite(d)) return quote(String.valueOf(value));
      return String.valueOf(value);
    }
    if (value instanceof CharSequence || value instanceof Character) return quote(String.valueOf(value));
    if (value.getClass().isArray()) {
      int length = java.lang.reflect.Array.getLength(value);
      StringBuilder out = new StringBuilder("[");
      for (int i = 0; i < length; i++) {
        if (i > 0) out.append(',');
        out.append(json(java.lang.reflect.Array.get(value, i), depth + 1));
      }
      return out.append(']').toString();
    }
    if (value instanceof java.util.Map<?, ?>) {
      StringBuilder out = new StringBuilder("{");
      boolean first = true;
      for (java.util.Map.Entry<?, ?> entry : ((java.util.Map<?, ?>) value).entrySet()) {
        if (!first) out.append(',');
        out.append(quote(String.valueOf(entry.getKey()))).append(':').append(json(entry.getValue(), depth + 1));
        first = false;
      }
      return out.append('}').toString();
    }
    if (value instanceof Iterable<?>) {
      StringBuilder out = new StringBuilder("[");
      boolean first = true;
      for (Object item : (Iterable<?>) value) {
        if (!first) out.append(',');
        out.append(json(item, depth + 1));
        first = false;
      }
      return out.append(']').toString();
    }
    return quote(String.valueOf(value));
  }
}
`;

function instrumentJava(code: string, entrypoint: string): DebugInstrumentResult {
  if (!/^[A-Za-z_$][\w$]*$/.test(entrypoint)) {
    return { ok: false, error: 'Step tracing needs a plain named method as the entrypoint.' };
  }
  const lines = code.split('\n');
  const headerPattern = new RegExp(
    `^\\s*(?:(?:public|protected|private|static|final|synchronized|abstract|strictfp|native|default)\\s+)*` +
      `(?!return\\b|throw\\b|new\\b|else\\b|case\\b|yield\\b)` +
      `[A-Za-z_$][\\w$.]*(?:\\s*<[^(]*>)?(?:\\s*\\[\\s*\\])*\\s+${entrypoint}\\s*\\(`,
  );
  const headerIndex = lines.findIndex((line) => headerPattern.test(line));
  if (headerIndex < 0) {
    return { ok: false, error: `Could not find method ${entrypoint} to trace.` };
  }
  const header = lines[headerIndex] as string;
  if (!header.trimEnd().endsWith('{')) {
    return { ok: false, error: 'Step tracing needs the method signature on a single line.' };
  }
  const paramsRaw = signatureParams(header);
  if (paramsRaw === null) {
    return { ok: false, error: `Could not read the parameters of ${entrypoint}.` };
  }
  const scopes: Scope[] = [{ quiet: false, names: javaParamNames(paramsRaw) }];
  // Declared-but-uninitialized locals; promoted into scope by their first plain assignment
  // so a snapshot never references a not-definitely-assigned variable (compile error).
  const deferred = new Set<string>();

  const out: string[] = lines.slice(0, headerIndex + 1);
  out.push(`${leadingWhitespace(header)}  ${javaSnapshot(headerIndex + 1, visibleNames(scopes))}`);
  let inserted = 1;
  let parenBalance = 0;
  let bodyEnd = -1;
  let midStatement = false;
  let braceLessBody = false;
  // True while the current statement began with return/throw — a snapshot inserted after
  // its final line would be an unreachable statement, which Java rejects at compile time.
  let headAbrupt = false;

  for (let index = headerIndex + 1; index < lines.length; index += 1) {
    const raw = lines[index] as string;
    if (raw.includes('"""')) {
      return { ok: false, error: 'Step tracing does not support text blocks yet.' };
    }
    const stripped = stripLineComment(blankStrings(raw), '//');
    if (stripped.includes('/*')) {
      return { ok: false, error: 'Step tracing does not support block comments yet.' };
    }
    const trimmed = stripped.trim();
    const statement = withoutLabel(trimmed);
    const origLine = index + 1;
    const opens = (stripped.match(/\{/g) ?? []).length;
    const closes = (stripped.match(/\}/g) ?? []).length;
    const quietIn = inQuiet(scopes);
    const isControlHeader = /^(for\b|if\b|while\b|do\b|else\b|\}\s*else\b)/.test(statement);
    const isQuietHeader =
      /^(switch\b|try\b|catch\b|finally\b|\}\s*catch\b|\}\s*finally\b|class\b|interface\b|enum\b|synchronized\b)/.test(
        statement,
      ) || /->\s*\{/.test(stripped);
    const beforeParen = parenBalance;
    parenBalance += (stripped.match(/[([]/g) ?? []).length;
    parenBalance -= (stripped.match(/[)\]]/g) ?? []).length;
    if (parenBalance < 0) parenBalance = 0;
    const enteredMid = midStatement;
    midStatement = endsMidStatement(trimmed) || parenBalance > 0;
    // A line opening with `.`/`?`/`:`/operator continues the previous statement even when
    // the previous line's ending gave no hint (method chains, multi-line ternaries).
    const startsMid = /^[.?:+\-*/%<>=&|,)\]]/.test(trimmed);
    const enteredBraceLess = braceLessBody;
    braceLessBody = false;
    if (!enteredMid && !startsMid) headAbrupt = /^(?:return\b|throw\b)/.test(statement);

    if (!quietIn && isControlHeader && !stripped.includes('{')) {
      if (midStatement || enteredMid) {
        return {
          ok: false,
          error: 'Step tracing needs each control-flow header on a single line.',
        };
      }
      // `if (cond)` with the body on the next line, or a lone `else`.
      braceLessBody = true;
    }
    if (!quietIn && isControlHeader && opens > closes && !trimmed.endsWith('{')) {
      return {
        ok: false,
        error: 'Step tracing does not support multi-line literals inside headers yet.',
      };
    }

    let pendingHeaderNames: string[] = [];
    const headerDecl = stripJavaGenerics(statement).match(
      /^for\s*\(\s*(?:final\s+)?(?:[A-Za-z_$][\w$.]*(?:\s*\[\s*\])*\s+)?([A-Za-z_$][\w$]*)(?:\s*\[\s*\])*\s*[:=](?!=)/,
    );
    if (headerDecl) pendingHeaderNames = [headerDecl[1] as string];
    else if (!isControlHeader && beforeParen === 0 && !enteredMid && !startsMid) {
      const decl = javaDeclNames(statement);
      if (decl) {
        const top = scopes[scopes.length - 1] as Scope;
        for (const name of decl.initialized) {
          if (!top.names.includes(name)) top.names.push(name);
        }
        for (const name of decl.uninitialized) deferred.add(name);
      } else {
        const assign = statement.match(/^([A-Za-z_$][\w$]*)\s*=(?!=)/);
        // A brace-less if/else body assigns only conditionally; promoting there would let
        // the next snapshot read a not-definitely-assigned local.
        if (assign && deferred.has(assign[1] as string) && !enteredBraceLess) {
          const top = scopes[scopes.length - 1] as Scope;
          if (!top.names.includes(assign[1] as string)) top.names.push(assign[1] as string);
        }
      }
    }

    let functionClosed = false;
    let sawOpen = false;
    for (const char of stripped) {
      if (char === '{') {
        sawOpen = true;
        scopes.push({
          // An Allman-style `{` after a brace-less control header opens the control body,
          // not an anonymous class/lambda — keep tracing it.
          quiet: isQuietHeader || (!isControlHeader && !enteredBraceLess && opens > closes),
          names: pendingHeaderNames,
        });
        pendingHeaderNames = [];
      } else if (char === '}') {
        if (scopes.length === 1) {
          functionClosed = true;
          break;
        }
        scopes.pop();
      }
    }
    out.push(raw);
    if (functionClosed) {
      bodyEnd = index;
      break;
    }

    if (quietIn || inQuiet(scopes)) continue;
    if (beforeParen > 0 || parenBalance > 0 || enteredMid || midStatement) continue;
    if (enteredBraceLess || braceLessBody) continue;

    const indent = leadingWhitespace(raw);
    if (sawOpen && isControlHeader && opens >= closes) {
      out.push(`${indent}  ${javaSnapshot(origLine, visibleNames(scopes))}`);
      inserted += 1;
      continue;
    }
    if (/^(?:return\b|throw\b)/.test(statement) && opens === closes && /;$/.test(trimmed)) {
      out.splice(out.length - 1, 0, `${indent}${javaSnapshot(origLine, visibleNames(scopes))}`);
      inserted += 1;
      continue;
    }
    if (opens > 0 || closes > 0) continue;
    if (!trimmed || /^[A-Za-z_$][\w$]*:$/.test(trimmed)) continue;
    if (/^(?:break\b|continue\b|case\b|default\b|yield\b)/.test(statement)) continue;
    if (!/;$/.test(trimmed) || headAbrupt) continue;

    out.push(`${indent}${javaSnapshot(origLine, visibleNames(scopes))}`);
    inserted += 1;
  }

  if (bodyEnd < 0) {
    return { ok: false, error: `Could not read the body of ${entrypoint}.` };
  }
  if (inserted < 2) {
    return { ok: false, error: 'Nothing to trace in this method yet.' };
  }
  out.push(...lines.slice(bodyEnd + 1));
  return {
    ok: true,
    instrumented: { code: `${out.join('\n')}\n${JAVA_HELPER}`, lineOffset: 0 },
  };
}

/**
 * Instrument a draft so running it emits `__DBG__{json}` step lines. The caller builds the
 * runnable program from the instrumented code and must verify the entrypoint is unchanged.
 */
export function instrumentDebugSource(
  code: string,
  lang: string | undefined,
  entrypoint: string,
): DebugInstrumentResult {
  const normalized = normalizeRunLang(lang);
  if (normalized === 'go') return instrumentGo(code, entrypoint);
  if (normalized === 'javascript' || normalized === 'typescript') {
    return instrumentScript(code, entrypoint, normalized);
  }
  if (normalized === 'python') return instrumentPython(code, entrypoint);
  if (normalized === 'java') return instrumentJava(code, entrypoint);
  return { ok: false, error: debugUnsupportedReason(lang) };
}

/** Split a debug run's stdout into trace steps and the program's own output. */
/** A bare non-finite token where a JSON value belongs: `: Infinity,`, `[-Infinity]`. */
const NON_FINITE_TOKEN_RE = /([:[,]\s*)(-?Infinity|NaN)(?=\s*[,\]}])/g;

/**
 * JSON.parse, retried once with bare Infinity / NaN quoted. Some emitters
 * (Python's json.dumps by default) write them unquoted, and one such local
 * made every step unparseable, so the raw lines fell into the learner's output.
 */
function parseTracePayload(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const quoted = text.replace(NON_FINITE_TOKEN_RE, '$1"$2"');
    if (quoted === text) throw error;
    return JSON.parse(quoted);
  }
}

export function extractDebugTrace(stdout: string, lineOffset = 0): DebugTraceExtract {
  const steps: DebugStep[] = [];
  const rest: string[] = [];
  let truncated = false;
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === DBG_CAP_SENTINEL) {
      truncated = true;
      continue;
    }
    if (trimmed.startsWith(DBG_PREFIX)) {
      try {
        const payload = parseTracePayload(trimmed.slice(DBG_PREFIX.length)) as {
          l?: unknown;
          v?: unknown;
        };
        const line = Number(payload.l);
        if (Number.isFinite(line)) {
          steps.push({
            line: line + lineOffset,
            vars:
              payload.v && typeof payload.v === 'object' && !Array.isArray(payload.v)
                ? (payload.v as Record<string, unknown>)
                : {},
          });
          continue;
        }
      } catch {
        // Malformed sentinel line — treat as program output.
      }
    }
    rest.push(line);
  }
  return { steps, truncated, cleanStdout: rest.join('\n').trim() };
}
