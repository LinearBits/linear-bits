import { splitTopLevel } from './harness/callables';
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
  signatureParams,
  stripLineComment,
  visibleNames,
  withoutLabel,
} from './debugTraceShared';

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

export function instrumentJava(code: string, entrypoint: string): DebugInstrumentResult {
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
