import {
  DBG_CAP_SENTINEL,
  DBG_PREFIX,
  DEBUG_STEP_CAP,
  type DebugInstrumentResult,
  type Scope,
  endsMidStatement,
  inQuiet,
  leadingWhitespace,
  parseCommaNames,
  signatureParams,
  topLevelParams,
  visibleNames,
  withoutLabel,
} from './debugTraceShared';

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

export function instrumentScript(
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

export function instrumentPython(code: string, entrypoint: string): DebugInstrumentResult {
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
