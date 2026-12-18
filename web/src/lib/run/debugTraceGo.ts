import {
  DBG_CAP_SENTINEL,
  DBG_PREFIX,
  DEBUG_STEP_CAP,
  type DebugInstrumentResult,
  type Scope,
  blankStrings,
  endsMidStatement,
  inQuiet,
  leadingWhitespace,
  parseCommaNames,
  signatureParams,
  stripLineComment,
  topLevelParams,
  visibleNames,
  withoutLabel,
} from './debugTraceShared';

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

export function instrumentGo(code: string, entrypoint: string): DebugInstrumentResult {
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
