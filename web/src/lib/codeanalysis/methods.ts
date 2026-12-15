/**
 * Detailed static inspection of a code snippet or editor draft: declared
 * functions/methods, called standard-library and receiver methods, detected
 * data structures, and runtime/complexity drivers.
 *
 * Pure, synchronous, and framework-free so it can pair with Pad ML insights
 * inside the Analyze popover or stand on its own when ML tools are offline.
 */
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { escapeRegExp } from '@/lib/utils/escapeRegExp';
import { classifyApproach, type ApproachSummary } from './approach';
import { estimateComplexity, type SolutionComplexity } from './complexity';
import { analyzeStructure, type CodeStructure } from './structure';
import {
  COPY_OPS,
  HEAP_USE_RE,
  looksLikeBinarySearch,
  opApplies,
  SORT_CALL_RE,
  STACK_RE,
} from './tokens';

interface DeclaredCodeSymbol {
  name: string;
  kind: 'func' | 'method' | 'type' | 'class';
  /** 1-based line number of the declaration. */
  line: number;
  /** Receiver type (Go) or enclosing class/type (Java/Python). */
  detail?: string;
  /** True when the function or method calls itself (directly or transitively). */
  recursive: boolean;
}

interface CalledCodeMethod {
  /** Display label such as `sort.Ints()`, `.containsKey()`, or `make()`. */
  label: string;
  kind: 'stdlib' | 'method' | 'builtin' | 'helper';
  /** 1-based line of the first call site. */
  line: number;
  /** Total call sites across the snippet. */
  count: number;
}

interface RuntimeDrivers {
  loops: number;
  linearLoops: number;
  logLoops: number;
  constantLoops: number;
  maxLoopDepth: number;
  recursion: boolean;
  recursiveFunctions: string[];
  sorts: boolean;
  halving: boolean;
  /** Concise human-readable badges, e.g. `["2 loops (depth 2)", "sorting"]`. */
  chips: string[];
}

interface StaticCodeSnapshotAnalysis {
  empty: boolean;
  approach: ApproachSummary;
  timeComplexity: SolutionComplexity;
  /** Static Big-O space estimate when structure supports one. */
  spaceComplexity: string | null;
  declaredSymbols: DeclaredCodeSymbol[];
  /** Functions and methods only (excludes class/type headers). */
  declaredFunctions: DeclaredCodeSymbol[];
  calledMethods: CalledCodeMethod[];
  structures: string[];
  drivers: RuntimeDrivers;
}

const JAVA_TYPE_RE =
  /^\s*(?:(?:public|private|protected|abstract|final|static|sealed)\s+)*(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/;
const JAVA_METHOD_RE =
  /^\s*(?:(?:public|private|protected|static|final|synchronized|abstract|default|native)\s+)*(?:<[^>]+>\s+)?[\w<>[\],.?]+(?:\s*\[\])*\s+([A-Za-z_$][\w$]*)\s*\([^;]*\)\s*(?:throws\s+[\w.,\s]+)?\{?\s*$/;

const NON_CALL_WORDS = new Set([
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
const GO_TYPE_CASTS = new Set([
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

const BUILTIN_FUNCTIONS = new Set([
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
const STDLIB_QUALIFIERS = new Set([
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

type NormalizedLang = 'go' | 'python' | 'java' | 'javascript' | 'typescript' | null;

function normalizeLang(language?: string): NormalizedLang {
  const raw = language?.trim().toLowerCase() ?? '';
  if (raw === 'go' || raw === 'golang') return 'go';
  if (raw === 'python' || raw === 'py' || raw === 'python3') return 'python';
  if (raw === 'java') return 'java';
  if (raw === 'javascript' || raw === 'js' || raw === 'mjs' || raw === 'cjs') return 'javascript';
  if (raw === 'typescript' || raw === 'ts' || raw === 'tsx' || raw === 'jsx') return 'typescript';
  return normalizeProgrammingLanguage(language);
}

function extractDeclaredSymbols(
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
function stripDeclarationSignature(text: string, declaredName: string | undefined): string {
  if (!declaredName) return text;
  const braceIdx = text.indexOf('{');
  if (braceIdx >= 0) return text.slice(braceIdx + 1);
  const colonIdx = text.indexOf(':');
  if (colonIdx >= 0 && /^\s*(?:async\s+)?def\b/.test(text)) return text.slice(colonIdx + 1);
  return '';
}

const QUALIFIED_CALL_RE =
  /\b(?:(System\.(?:out|err))|([A-Za-z_$][\w$]*))\s*\.\s*([A-Za-z_$][\w$]*)\s*(?:<[^>(){};]*>)?\s*\(/g;
const CHAINED_METHOD_CALL_RE = /[)\]]\s*\.\s*([A-Za-z_$][\w$]*)\s*(?:<[^>(){};]*>)?\s*\(/g;
const BARE_CALL_RE = /(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g;

function extractCalledMethods(
  structure: CodeStructure,
  lang: NormalizedLang,
  declaredSymbols: readonly Omit<DeclaredCodeSymbol, 'recursive'>[],
): CalledCodeMethod[] {
  const byLineDecl = new Map<number, string>();
  const declaredFuncNames = new Set<string>();
  const declaredClassNames = new Set<string>();
  for (const sym of declaredSymbols) {
    byLineDecl.set(sym.line, sym.name);
    if (sym.kind === 'func' || sym.kind === 'method') declaredFuncNames.add(sym.name);
    else declaredClassNames.add(sym.name);
  }

  const map = new Map<string, CalledCodeMethod>();
  const record = (label: string, kind: CalledCodeMethod['kind'], line: number) => {
    const existing = map.get(label);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(label, { label, kind, line, count: 1 });
    }
  };

  for (const scanned of structure.source.lines) {
    if (!scanned.text) continue;
    const lineNo = scanned.line + 1;
    const text = stripDeclarationSignature(scanned.text, byLineDecl.get(lineNo));
    if (!text) continue;

    // 1. Qualified calls: `pkg.Func(`, `Class.method(`, `System.out.println(`, or `receiver.method(`.
    const qualifiedSpans: Array<[number, number]> = [];
    for (const match of text.matchAll(QUALIFIED_CALL_RE)) {
      const sysQualifier = match[1];
      const receiver = match[2];
      const method = match[3]!;
      const start = match.index ?? 0;
      qualifiedSpans.push([start, start + match[0].length]);

      if (sysQualifier) {
        record(`${sysQualifier}.${method}()`, 'stdlib', lineNo);
        continue;
      }
      if (!receiver) continue;
      if (receiver === 'self' || receiver === 'this' || receiver === 'super') {
        if (declaredFuncNames.has(method)) {
          record(`${method}()`, 'helper', lineNo);
        } else {
          record(`.${method}()`, 'method', lineNo);
        }
        continue;
      }
      if (STDLIB_QUALIFIERS.has(receiver)) {
        record(`${receiver}.${method}()`, 'stdlib', lineNo);
      } else {
        record(`.${method}()`, 'method', lineNo);
      }
    }

    // 2. Chained method calls after `)` or `]`, e.g. `s.trim().split(...)` or `nums[i].append(...)`.
    for (const match of text.matchAll(CHAINED_METHOD_CALL_RE)) {
      const method = match[1]!;
      const start = match.index ?? 0;
      qualifiedSpans.push([start, start + match[0].length]);
      record(`.${method}()`, 'method', lineNo);
    }

    // 3. Bare function calls: `make(`, `len(`, `sorted(`, or in-file helper calls.
    for (const match of text.matchAll(BARE_CALL_RE)) {
      const prefix = match[1] ?? '';
      const name = match[2]!;
      const nameStart = (match.index ?? 0) + prefix.length;
      if (qualifiedSpans.some(([s, e]) => nameStart >= s && nameStart < e)) continue;
      if (NON_CALL_WORDS.has(name)) continue;
      if (declaredClassNames.has(name)) continue;

      // Skip `new Foo(...)` constructor invocations and Go method receiver `(s *Type) Foo(`.
      const before = text.slice(0, nameStart).trimEnd();
      if (/\bnew(?:\s+<[^>]+>)?$/.test(before)) continue;
      if (lang === 'go' && before.endsWith(')') && /^\s*func\b/.test(scanned.text)) continue;

      if (BUILTIN_FUNCTIONS.has(name)) {
        record(`${name}()`, 'builtin', lineNo);
        continue;
      }
      if (lang === 'go' && GO_TYPE_CASTS.has(name)) continue;
      if (declaredFuncNames.has(name)) {
        record(`${name}()`, 'helper', lineNo);
        continue;
      }
      // Unqualified helper / imported symbol call (exclude capitalized Java/JS constructors).
      if (
        (lang === 'java' || lang === 'javascript' || lang === 'typescript') &&
        /^[A-Z]/.test(name)
      ) {
        continue;
      }
      record(`${name}()`, 'helper', lineNo);
    }
  }

  return [...map.values()];
}

function computeMaxLoopDepth(structure: CodeStructure): number {
  let maxDepth = 0;
  for (const loop of structure.loops) {
    const nesting = structure.loops.filter(
      (outer) => outer.line <= loop.line && loop.line <= outer.endLine,
    ).length;
    if (nesting > maxDepth) maxDepth = nesting;
  }
  return maxDepth;
}

function estimateSpaceComplexity(
  structure: CodeStructure,
  structures: readonly string[],
  recursiveFunctions: readonly string[],
  hasCode: boolean,
): string | null {
  if (!hasCode) return null;
  if (structures.length > 0) return 'O(n)';
  for (const line of structure.source.lines) {
    if (!line.text) continue;
    for (const rule of COPY_OPS) {
      if (opApplies(rule, structure.language) && rule.re.test(line.text)) return 'O(n)';
    }
  }
  if (recursiveFunctions.length > 0) return 'O(h)';
  if (structure.language !== null) return 'O(1)';
  return null;
}

export function analyzeCodeDetails(
  code: string,
  language?: string | undefined,
): StaticCodeSnapshotAnalysis {
  const normLang = normalizeLang(language);
  const rawLines = code.split('\n');
  const rawSymbols = extractDeclaredSymbols(rawLines, normLang);

  // If the caller's language is unknown/JS/TS or mismatched with an obvious Python `def`,
  // choose the structural scanner language that matches the code so loops & complexity work.
  const inferredStructuralLang = (() => {
    const direct = normalizeProgrammingLanguage(language);
    if (direct) {
      if (
        direct !== 'python' &&
        rawLines.some((line) => /^\s*(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(/.test(line))
      ) {
        return 'python';
      }
      return direct;
    }
    if (normLang === 'javascript' || normLang === 'typescript') return 'java';
    if (rawLines.some((line) => /^\s*(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(/.test(line))) {
      return 'python';
    }
    if (rawLines.some((line) => /^\s*func\s+/.test(line))) return 'go';
    return undefined;
  })();

  const structure = analyzeStructure(code, inferredStructuralLang);
  const hasCode = structure.source.lines.some((line) => line.text.length > 0);
  const joinedText = structure.source.lines.map((line) => line.text).join('\n');

  // Detect recursion both from structure's call graph and from each declared function's body span.
  const recursiveSet = new Set<string>(structure.recursiveFunctions);
  const funcSymbols = rawSymbols.filter((s) => s.kind === 'func' || s.kind === 'method');
  funcSymbols.forEach((sym, idx) => {
    if (recursiveSet.has(sym.name)) return;
    const nextLine = funcSymbols[idx + 1]?.line ?? rawLines.length + 1;
    const decl = structure.source.lines[sym.line - 1];
    const declDepth = decl?.depth ?? 0;
    const declIndent = decl?.indent ?? 0;
    const callPattern = new RegExp(`\\b${escapeRegExp(sym.name)}\\s*\\(`);
    let enteredBody = false;
    for (
      let lineIdx = sym.line;
      lineIdx < nextLine - 1 && lineIdx < structure.source.lines.length;
      lineIdx += 1
    ) {
      const scanned = structure.source.lines[lineIdx];
      const text = scanned?.text;
      if (!scanned || !text) continue;
      // The body ends where the depth returns to the declaration's: a driver
      // call after the function (`print(f(x))`) is not the function calling itself.
      // Signature continuations (`int b) {`, `):`, an Allman `{`) sit at the
      // declaration's depth before the body opens, so they do not end it.
      if (scanned.depth > declDepth) enteredBody = true;
      else if (!/^[)\]{]/.test(text) && (enteredBody || scanned.indent <= declIndent)) break;
      if (callPattern.test(text)) {
        recursiveSet.add(sym.name);
        break;
      }
    }
  });

  const declaredSymbols: DeclaredCodeSymbol[] = rawSymbols.map((sym) => ({
    ...sym,
    recursive: (sym.kind === 'func' || sym.kind === 'method') && recursiveSet.has(sym.name),
  }));
  const declaredFunctions = declaredSymbols.filter(
    (sym) => sym.kind === 'func' || sym.kind === 'method',
  );

  const calledMethods = extractCalledMethods(structure, normLang, rawSymbols);
  const rawApproach = classifyApproach(structure);
  const rawTimeComplexity = estimateComplexity(structure);
  const approach: ApproachSummary =
    rawApproach.kind === 'unclassified' && recursiveSet.size > 0
      ? {
          kind: 'traversal',
          label: 'Recursive',
          structures: rawApproach.structures,
        }
      : rawApproach;
  const timeComplexity: SolutionComplexity =
    recursiveSet.size > 0 &&
    rawTimeComplexity.blockedBy === undefined &&
    rawTimeComplexity.label === 'O(1)'
      ? {
          profile: null,
          label: null,
          confidence: 'low',
          blockedBy: 'recursion',
          basis: '',
          dominantLines: [],
        }
      : rawTimeComplexity;

  const structureSet = new Set<string>(approach.structures);
  if (HEAP_USE_RE.test(joinedText)) structureSet.add('heap');
  if (STACK_RE.test(joinedText)) structureSet.add('stack');
  if (/\bnew\s+Map\s*(?:<[^>]*>)?\s*\(/.test(joinedText)) structureSet.add('hash map');
  if (/\bnew\s+Set\s*(?:<[^>]*>)?\s*\(/.test(joinedText)) structureSet.add('hash set');
  const structures = [...structureSet].sort();

  const loops = structure.loops.length;
  const linearLoops = structure.loops.filter((l) => l.growth === 'linear').length;
  const logLoops = structure.loops.filter((l) => l.growth === 'log').length;
  const constantLoops = structure.loops.filter((l) => l.growth === 'constant').length;
  const maxLoopDepth = computeMaxLoopDepth(structure);
  const recursiveFunctions = [...recursiveSet];
  const recursion = recursiveFunctions.length > 0;
  const sorts = SORT_CALL_RE.test(joinedText);
  const halving = logLoops > 0 || looksLikeBinarySearch(joinedText);

  const chips: string[] = [];
  if (loops > 0) {
    if (maxLoopDepth >= 2) {
      chips.push(`${loops} loops (depth ${maxLoopDepth})`);
    } else if (loops === 1) {
      chips.push(logLoops === 1 ? '1 halving loop' : '1 loop');
    } else {
      chips.push(`${loops} loops`);
    }
  }
  if (halving && !(loops === 1 && logLoops === 1)) {
    chips.push('halving');
  }
  if (sorts) {
    chips.push('sorting');
  }
  if (recursion) {
    chips.push(`recursion (${recursiveFunctions.join(', ')})`);
  }

  const spaceComplexity = estimateSpaceComplexity(
    structure,
    structures,
    recursiveFunctions,
    hasCode,
  );

  const empty =
    !hasCode ||
    (approach.kind === 'unclassified' &&
      declaredSymbols.length === 0 &&
      calledMethods.length === 0 &&
      structures.length === 0 &&
      chips.length === 0);

  return {
    empty,
    approach,
    timeComplexity,
    spaceComplexity,
    declaredSymbols,
    declaredFunctions,
    calledMethods,
    structures,
    drivers: {
      loops,
      linearLoops,
      logLoops,
      constantLoops,
      maxLoopDepth,
      recursion,
      recursiveFunctions,
      sorts,
      halving,
      chips,
    },
  };
}
