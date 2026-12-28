/**
 * Detailed static inspection of a code snippet or editor draft: declared
 * functions/methods, called standard-library and receiver methods, detected
 * data structures, and runtime/complexity drivers.
 *
 * Pure, synchronous, and framework-free so it can pair with Pad ML insights
 * inside the Analyze popover or stand on its own when ML tools are offline.
 */
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import { classifyApproach, type ApproachSummary } from './approach';
import { estimateComplexity, type SolutionComplexity } from './complexity';
import { analyzeStructure, type CodeStructure } from './structure';
import {
  allocatesByInput,
  COPY_OPS,
  HEAP_USE_RE,
  looksLikeBinarySearch,
  opApplies,
  SORT_CALL_RE,
  STACK_RE,
} from './tokens';
import {
  BUILTIN_FUNCTIONS,
  extractDeclaredSymbols,
  GO_TYPE_CASTS,
  NON_CALL_WORDS,
  normalizeLang,
  STDLIB_QUALIFIERS,
  stripDeclarationSignature,
  type DeclaredCodeSymbol,
  type NormalizedLang,
} from './methodsCatalog';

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
    if (allocatesByInput(line.text, structure.language)) return 'O(n)';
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
