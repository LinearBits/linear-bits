import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';

export interface DeclaredCodeSymbol {
  name: string;
  kind: 'func' | 'method' | 'type' | 'class';
  /** 1-based line number of the declaration. */
  line: number;
  /** Receiver type (Go) or enclosing class/type (Java/Python). */
  detail?: string;
  /** True when the function or method calls itself (directly or transitively). */
  recursive: boolean;
}

export const JAVA_TYPE_RE =
  /^\s*(?:(?:public|private|protected|abstract|final|static|sealed)\s+)*(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/;
export const JAVA_METHOD_RE =
  /^\s*(?:(?:public|private|protected|static|final|synchronized|abstract|default|native)\s+)*(?:<[^>]+>\s+)?[\w<>[\],.?]+(?:\s*\[\])*\s+([A-Za-z_$][\w$]*)\s*\([^;]*\)\s*(?:throws\s+[\w.,\s]+)?\{?\s*$/;

export const NON_CALL_WORDS = new Set([
  'if',
  'elif',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'catch',
  'try',
  'finally',
  'except',
  'with',
  'return',
  'yield',
  'throw',
  'throws',
  'new',
  'typeof',
  'instanceof',
  'sizeof',
  'import',
  'from',
  'export',
  'package',
  'var',
  'let',
  'const',
  'type',
  'struct',
  'interface',
  'class',
  'enum',
  'record',
  'func',
  'function',
  'def',
  'lambda',
  'async',
  'await',
  'go',
  'defer',
  'select',
  'chan',
  'assert',
  'raise',
  'pass',
  'break',
  'continue',
  'in',
  'is',
  'not',
  'and',
  'or',
  'synchronized',
  'super',
  'this',
  'self',
]);

/** Go primitive type conversions (`int(x)`, `byte(ch)`) that are casts, not method calls. */
export const GO_TYPE_CASTS = new Set([
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'uintptr',
  'float32',
  'float64',
  'complex64',
  'complex128',
  'byte',
  'rune',
  'bool',
  'string',
  'error',
  'any',
]);

export const BUILTIN_FUNCTIONS = new Set([
  // Go
  'make',
  'len',
  'cap',
  'append',
  'copy',
  'delete',
  'clear',
  'min',
  'max',
  'close',
  'panic',
  'recover',
  'print',
  'println',
  // Python
  'range',
  'enumerate',
  'zip',
  'sorted',
  'reversed',
  'sum',
  'abs',
  'all',
  'any',
  'map',
  'filter',
  'set',
  'dict',
  'list',
  'tuple',
  'deque',
  'defaultdict',
  'Counter',
  'ord',
  'chr',
  'isinstance',
  'issubclass',
  'iter',
  'next',
  'round',
  'pow',
  'divmod',
  'bin',
  'hex',
  'input',
  'open',
  // JS / TS
  'parseInt',
  'parseFloat',
  'isNaN',
  'isFinite',
  'fetch',
  'setTimeout',
  'clearTimeout',
]);

/** Standard library packages / static classes whose qualifier is part of the method's identity. */
export const STDLIB_QUALIFIERS = new Set([
  // Go packages
  'fmt',
  'sort',
  'strings',
  'strconv',
  'math',
  'heap',
  'slices',
  'maps',
  'bytes',
  'bufio',
  'os',
  'io',
  'sync',
  'time',
  'context',
  'unicode',
  'utf8',
  'bits',
  'binary',
  'regexp',
  'reflect',
  'errors',
  'filepath',
  'json',
  'cmp',
  // Java classes
  'Arrays',
  'Collections',
  'Math',
  'Integer',
  'Long',
  'Double',
  'Float',
  'Short',
  'Byte',
  'Character',
  'String',
  'Boolean',
  'Objects',
  'Comparator',
  'Stream',
  'IntStream',
  'LongStream',
  'Collectors',
  'System',
  'List',
  'Map',
  'Set',
  'Optional',
  'Pattern',
  // Python modules
  'heapq',
  'bisect',
  'itertools',
  'functools',
  'collections',
  'operator',
  're',
  'sys',
  'random',
  // JS / TS globals
  'Object',
  'Array',
  'Number',
  'JSON',
  'Promise',
  'Reflect',
  'console',
]);

export type NormalizedLang = 'go' | 'python' | 'java' | 'javascript' | 'typescript' | null;

export function normalizeLang(language?: string): NormalizedLang {
  const raw = language?.trim().toLowerCase() ?? '';
  if (raw === 'go' || raw === 'golang') return 'go';
  if (raw === 'python' || raw === 'py' || raw === 'python3') return 'python';
  if (raw === 'java') return 'java';
  if (raw === 'javascript' || raw === 'js' || raw === 'mjs' || raw === 'cjs') return 'javascript';
  if (raw === 'typescript' || raw === 'ts' || raw === 'tsx' || raw === 'jsx') return 'typescript';
  return normalizeProgrammingLanguage(language);
}

export function extractDeclaredSymbols(
  rawLines: readonly string[],
  lang: NormalizedLang,
): Omit<DeclaredCodeSymbol, 'recursive'>[] {
  const symbols: Omit<DeclaredCodeSymbol, 'recursive'>[] = [];
  let currentClass = '';

  rawLines.forEach((line, index) => {
    const at = index + 1;

    if (lang === 'go') {
      const method = line.match(
        /^\s*func\s+\(\s*(?:\w+\s+)?\*?(\w+)(?:\[[^\]]*\])?\s*\)\s*(\w+)\s*(?:\[[^\]]*\])?\s*\(/,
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
      const func = line.match(/^\s*func\s+(\w+)\s*(?:\[[^\]]*\])?\s*\(/);
      if (func) {
        symbols.push({ name: func[1] ?? '', kind: 'func', line: at });
        return;
      }
      const closure = line.match(/^\s*(?:var\s+)?(\w+)\s*(?::=|=)\s*func\s*\(/);
      if (closure) {
        symbols.push({ name: closure[1] ?? '', kind: 'func', line: at });
        return;
      }
      const type = line.match(/^\s*type\s+(\w+)(?:\[[^\]]*\])?\s+(struct|interface)\b/);
      if (type) {
        symbols.push({ name: type[1] ?? '', kind: 'type', line: at, detail: type[2] ?? '' });
        return;
      }
    } else if (lang === 'python') {
      const cls = line.match(/^\s*class\s+(\w+)/);
      if (cls) {
        currentClass = cls[1] ?? '';
        symbols.push({ name: currentClass, kind: 'class', line: at });
        return;
      }
      const def = line.match(/^(\s*)(?:async\s+)?def\s+(\w+)\s*\(/);
      if (def) {
        const indented = (def[1] ?? '').length > 0;
        symbols.push({
          name: def[2] ?? '',
          kind: indented ? 'method' : 'func',
          line: at,
          ...(indented && currentClass ? { detail: currentClass } : {}),
        });
        return;
      }
    } else if (lang === 'java') {
      const type = line.match(JAVA_TYPE_RE);
      if (type) {
        currentClass = type[1] ?? '';
        symbols.push({ name: currentClass, kind: 'class', line: at });
        return;
      }
      const method = line.match(JAVA_METHOD_RE);
      const name = method?.[1];
      if (
        name &&
        !NON_CALL_WORDS.has(name) &&
        name !== currentClass &&
        !/^\s*(?:return|new|throw|else)\b/.test(line)
      ) {
        symbols.push({
          name,
          kind: 'method',
          line: at,
          ...(currentClass ? { detail: currentClass } : {}),
        });
        return;
      }
    } else if (lang === 'javascript' || lang === 'typescript') {
      const cls = line.match(/^\s*(?:export\s+)?class\s+([\w$]+)/);
      if (cls) {
        currentClass = cls[1] ?? '';
        symbols.push({ name: currentClass, kind: 'class', line: at });
        return;
      }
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
    }

    // Unambiguous fallback when code language and editor setting differ (e.g. Python in Java mode).
    const pyDef = line.match(/^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/);
    if (pyDef) {
      symbols.push({
        name: pyDef[2] ?? '',
        kind: (pyDef[1] ?? '').length > 0 ? 'method' : 'func',
        line: at,
      });
      return;
    }
    const goFunc = line.match(/^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*\(/);
    if (goFunc) {
      symbols.push({ name: goFunc[1] ?? '', kind: 'func', line: at });
    }
  });

  return symbols.filter((symbol) => Boolean(symbol.name));
}

/**
 * Strip the signature portion of a declaration line so any calls on the same
 * line (e.g. `func main() { fmt.Println("hi") }`) are still inspected without
 * mistaking the declared function's own name for a call.
 */
export function stripDeclarationSignature(text: string, declaredName: string | undefined): string {
  if (!declaredName) return text;
  const braceIdx = text.indexOf('{');
  if (braceIdx >= 0) return text.slice(braceIdx + 1);
  const colonIdx = text.indexOf(':');
  if (colonIdx >= 0 && /^\s*(?:async\s+)?def\b/.test(text)) return text.slice(colonIdx + 1);
  return '';
}
