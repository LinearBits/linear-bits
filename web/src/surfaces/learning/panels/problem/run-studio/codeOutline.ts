import { normalizeRunLang } from '@/lib/run/runnerTypes';

/** A jumpable symbol in the draft (slice the code by function/type). */
export interface OutlineSymbol {
  name: string;
  kind: 'func' | 'method' | 'type' | 'class';
  /** 1-based line of the declaration. */
  line: number;
  detail?: string;
}

export interface CodeStats {
  lines: number;
  codeLines: number;
  functions: number;
  loops: number;
  branches: number;
  returns: number;
}

const JAVA_TYPE_RE =
  /^\s*(?:(?:public|private|protected|abstract|final|static|sealed)\s+)*(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/;
/** A signature: modifiers, optional generics, a return type, a name, params, then `{` or nothing. */
const JAVA_METHOD_RE =
  /^\s*(?:(?:public|private|protected|static|final|synchronized|abstract|default|native)\s+)*(?:<[^>]+>\s+)?[\w<>[\],.?]+(?:\s*\[\])*\s+([A-Za-z_$][\w$]*)\s*\([^;]*\)\s*(?:throws\s+[\w.,\s]+)?\{?\s*$/;
const JAVA_NON_METHODS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'synchronized',
  'return',
]);

export function outlineSymbols(code: string, lang?: string): OutlineSymbol[] {
  const normalized = normalizeRunLang(lang);
  const symbols: OutlineSymbol[] = [];
  const lines = code.split('\n');
  let currentJavaType = '';

  lines.forEach((line, index) => {
    const at = index + 1;
    if (normalized === 'go') {
      // `(?:\[[^\]]*\])?` admits a type-parameter list: generic code
      // (`type Stack[T any]`, `func (s *Stack[T]) Push`, `func Max[T ...]`)
      // used to leave the outline empty.
      const method = line.match(
        /^func\s+\(\s*\w+\s+\*?(\w+)(?:\[[^\]]*\])?\s*\)\s*(\w+)\s*(?:\[[^\]]*\])?\s*\(/,
      );
      if (method) {
        symbols.push({
          name: method[2] ?? '',
          kind: 'method',
          line: at,
          detail: method[1] ?? '',
        });
        return;
      }
      const func = line.match(/^func\s+(\w+)\s*(?:\[[^\]]*\])?\s*\(/);
      if (func) {
        symbols.push({ name: func[1] ?? '', kind: 'func', line: at });
        return;
      }
      const type = line.match(/^type\s+(\w+)(?:\[[^\]]*\])?\s+(struct|interface)\b/);
      if (type) {
        symbols.push({ name: type[1] ?? '', kind: 'type', line: at, detail: type[2] ?? '' });
      }
      return;
    }
    if (normalized === 'python') {
      const cls = line.match(/^class\s+(\w+)/);
      if (cls) {
        symbols.push({ name: cls[1] ?? '', kind: 'class', line: at });
        return;
      }
      const def = line.match(/^(\s*)(?:async\s+)?def\s+(\w+)\s*\(/);
      if (def) {
        const indented = (def[1] ?? '').length > 0;
        symbols.push({ name: def[2] ?? '', kind: indented ? 'method' : 'func', line: at });
      }
      return;
    }
    if (normalized === 'java') {
      // Java used to fall through to the JavaScript patterns below, which match
      // neither `public class` nor a typed method signature.
      const type = line.match(JAVA_TYPE_RE);
      if (type) {
        currentJavaType = type[1] ?? '';
        symbols.push({ name: currentJavaType, kind: 'class', line: at });
        return;
      }
      const method = line.match(JAVA_METHOD_RE);
      const name = method?.[1];
      if (name && !JAVA_NON_METHODS.has(name) && !/^\s*(?:return|new|throw|else)\b/.test(line)) {
        symbols.push({
          name,
          kind: 'method',
          line: at,
          ...(currentJavaType ? { detail: currentJavaType } : {}),
        });
      }
      return;
    }
    // javascript / typescript
    const func = line.match(/^\s*(?:export\s+)?(?:async\s+)?function\s+([\w$]+)\s*\(/);
    if (func) {
      symbols.push({ name: func[1] ?? '', kind: 'func', line: at });
      return;
    }
    const arrow = line.match(
      /^\s*(?:export\s+)?(?:const|let)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*(?::[^=]+)?=>/,
    );
    if (arrow) {
      symbols.push({ name: arrow[1] ?? '', kind: 'func', line: at });
      return;
    }
    const cls = line.match(/^\s*(?:export\s+)?class\s+([\w$]+)/);
    if (cls) symbols.push({ name: cls[1] ?? '', kind: 'class', line: at });
  });

  return symbols;
}

/** Pass `symbols` when the caller already ran `outlineSymbols(code, lang)` to skip a second pass. */
export function codeStats(
  code: string,
  lang?: string,
  symbols: readonly OutlineSymbol[] = outlineSymbols(code, lang),
): CodeStats {
  const normalized = normalizeRunLang(lang);
  const lines = code.split('\n');
  const commentMarker = normalized === 'python' ? '#' : '//';
  let codeLines = 0;
  let loops = 0;
  let branches = 0;
  let returns = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(commentMarker)) continue;
    codeLines += 1;
    if (/^(for|while)\b/.test(trimmed) || /\bfor\s*\(/.test(trimmed)) loops += 1;
    if (/^(if|elif|else if|switch|case)\b/.test(trimmed) || /\belse\s+if\b/.test(trimmed)) {
      branches += 1;
    }
    if (/^return\b/.test(trimmed)) returns += 1;
  }
  return {
    lines: lines.length,
    codeLines,
    functions: symbols.filter((symbol) => symbol.kind === 'func' || symbol.kind === 'method')
      .length,
    loops,
    branches,
    returns,
  };
}
