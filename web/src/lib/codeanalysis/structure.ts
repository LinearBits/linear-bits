/**
 * Structural read of a solution: where its functions start and end, how deeply
 * its loops nest, which of those loops can actually grow with the input, which
 * variables hold which data structure, and who calls whom.
 *
 * Everything downstream (complexity estimate, approach label, observations) is
 * derived from this one pass, so the rules live here rather than being
 * re-implemented per consumer.
 */
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import { scanSource, type ScannedLine, type ScannedSource } from './scan';
import {
  CALLBACK_LOOP_RE,
  declaresConstantCollection,
  isConstantBoundLoop,
  looksLikeBinarySearch,
  LOOP_HEAD_RE,
  STRUCTURE_DECLARATIONS,
  type StructureKind,
} from './tokens';

/**
 * How a loop's trip count reacts to the input size. `constant` is a fixed sweep
 * (26 letters, four directions); `log` is a provable halving (a binary search,
 * an `n /= 2` walk); `linear` is everything else — the honest default, since an
 * unrecognised loop must never be assumed cheap.
 */
type LoopGrowth = 'constant' | 'log' | 'linear';

export interface LoopSite {
  /** 0-based line of the loop header. */
  line: number;
  /** 0-based last line of the loop body. */
  endLine: number;
  depth: number;
  growth: LoopGrowth;
  header: string;
  /** Collection the header walks, when it names one; null when unclear. */
  subject: string | null;
}

export interface FunctionSite {
  name: string;
  /** 0-based inclusive line range. */
  startLine: number;
  endLine: number;
  depth: number;
}

export interface CodeStructure {
  source: ScannedSource;
  language: ProgrammingLanguage | null;
  functions: FunctionSite[];
  loops: LoopSite[];
  /** Identifier → the structure kind its declaration proves. */
  structures: Map<string, StructureKind>;
  /** Identifiers bound to fixed literal tables. */
  constantCollections: Set<string>;
  /** Caller name → callee names that are also functions in this file. */
  calls: Map<string, Set<string>>;
  /** A function that (transitively) calls itself. */
  recursiveFunctions: Set<string>;
}

/** The optional `[T any]` list keeps generic functions visible to the analysis. */
const GO_FUNC_RE = /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*\(/;
const PY_FUNC_RE = /^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/;
const JAVA_FUNC_RE =
  /^(?:(?:public|private|protected|static|final|synchronized|abstract)\s+)*[\w<>[\],.?\s]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*(?:throws\s+[\w,\s]+)?\{\s*$/;
const CONTROL_WORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'do',
  'else',
  'return',
  'new',
]);

function functionNameAt(line: ScannedLine, language: ProgrammingLanguage | null): string | null {
  const text = line.text;
  if (language === 'python') return PY_FUNC_RE.exec(text)?.[1] ?? null;
  const go = GO_FUNC_RE.exec(text)?.[1];
  if (go) return go;
  if (language === 'java' || language === null) {
    const java = JAVA_FUNC_RE.exec(text)?.[1];
    if (java && !CONTROL_WORDS.has(java)) return java;
  }
  return null;
}

/** Last line still inside a block opened at `startLine` with depth `depth`. */
function blockEnd(lines: readonly ScannedLine[], startLine: number, depth: number): number {
  for (let index = startLine + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line.text && line.depth <= depth) return index - 1;
  }
  return lines.length - 1;
}

const CALL_RE = /([A-Za-z_]\w*)\s*\(/g;
/**
 * The loop variable shrinks by a constant factor each turn — `n /= 10` walking a
 * number's digits, `x >>= 1` walking its bits, `x &= x - 1` clearing one set bit,
 * `hi = mid - 1` halving a search range. All of these run O(log n) times, and
 * charging them a full linear factor is what made every digit-manipulation
 * solution read as O(n) against an O(log n) target.
 */
const SHRINKING_RES: readonly RegExp[] = [
  /\b([A-Za-z_]\w*)\s*(?:\/\/?=|>>=)\s*\d+\b/g, // n /= 10, n //= 10, x >>= 1
  /\b([A-Za-z_]\w*)\s*=\s*\1\s*(?:\/\/?|>>)\s*\d+\b/g, // n = n / 2, x = x >> 1
  /\b([A-Za-z_]\w*)\s*&=\s*\1\s*-\s*1\b/g, // x &= x - 1
];

/**
 * True when a line of the loop's own body shrinks a variable its header reads.
 * Dividing some other value (`total += v / 2`) or a nested loop's variable
 * (an inner digit walk) used to mark a plain pass as O(log n).
 */
function shrinksLoopVariable(header: string, ownBody: string): boolean {
  const headerWords = new Set(header.match(/[A-Za-z_]\w*/g) ?? []);
  for (const re of SHRINKING_RES) {
    for (const match of ownBody.matchAll(re)) {
      const name = match[1]!;
      if (headerWords.has(name)) return true;
    }
  }
  return false;
}
function isLoopHead(text: string): boolean {
  return LOOP_HEAD_RE.test(text) || CALLBACK_LOOP_RE.test(text);
}

const BISECT_RE = /=\s*mid\s*(?:[+-]\s*1)?\b/;

function loopGrowth(
  header: string,
  ownBody: string,
  constantCollections: ReadonlySet<string>,
): LoopGrowth {
  if (isConstantBoundLoop(header, constantCollections)) return 'constant';
  if (shrinksLoopVariable(header, ownBody)) return 'log';
  if (BISECT_RE.test(ownBody) && looksLikeBinarySearch(`${header}\n${ownBody}`)) return 'log';
  return 'linear';
}

const SUBJECT_RES: readonly RegExp[] = [
  /\brange\s+(?:\w+\s*,\s*\w+\s*:?=\s*)?([A-Za-z_]\w*)\s*$/, // Go: for i, v := range nums
  /\brange\s*\(\s*len\s*\(\s*([A-Za-z_]\w*)\s*\)/, // Python: for i in range(len(nums))
  /\bin\s+([A-Za-z_]\w*)\s*:?\s*$/, // Python: for v in nums:
  /<\s*len\s*\(\s*([A-Za-z_]\w*)\s*\)/, // Go: i < len(nums)
  /<\s*([A-Za-z_]\w*)\.(?:length|size\s*\(\s*\))/, // Java: i < nums.length
  /:\s*([A-Za-z_]\w*)\s*\)\s*\{?\s*$/, // Java: for (int v : nums)
];

/** The collection a loop walks, when the header names one unambiguously. */
function loopSubject(header: string): string | null {
  for (const re of SUBJECT_RES) {
    const name = re.exec(header)?.[1];
    if (name) return name;
  }
  return null;
}

export function analyzeStructure(code: string, language?: string | undefined): CodeStructure {
  const source = scanSource(code, language);
  const { lines } = source;
  const structures = new Map<string, StructureKind>();
  const constantCollections = new Set<string>();
  const functions: FunctionSite[] = [];
  const loops: LoopSite[] = [];

  for (const line of lines) {
    if (!line.text) continue;
    for (const rule of STRUCTURE_DECLARATIONS) {
      const name = rule.re.exec(line.text)?.[1];
      // First declaration wins: a later reassignment of the same name is far
      // rarer than a `for` header incidentally re-matching the pattern.
      if (name && !structures.has(name)) structures.set(name, rule.kind);
    }
    const constant = declaresConstantCollection(line.text);
    if (constant) constantCollections.add(constant);
  }

  for (const line of lines) {
    if (!line.text) continue;
    const name = functionNameAt(line, source.language);
    if (name) {
      functions.push({
        name,
        startLine: line.line,
        endLine: blockEnd(lines, line.line, line.depth),
        depth: line.depth,
      });
      continue;
    }
    if (isLoopHead(line.text)) {
      const endLine = blockEnd(lines, line.line, line.depth);
      // The header plus the lines directly in this loop: a nested loop's body
      // describes that loop's trip count, not this one's.
      const own: string[] = [];
      for (let index = line.line; index <= endLine; index += 1) {
        const entry = lines[index];
        if (!entry) continue;
        own.push(entry.text);
        if (index > line.line && entry.text && isLoopHead(entry.text)) {
          index = blockEnd(lines, entry.line, entry.depth);
        }
      }
      const ownBody = own.join('\n');
      loops.push({
        line: line.line,
        endLine,
        depth: line.depth,
        growth: loopGrowth(line.text, ownBody, constantCollections),
        header: line.text,
        subject: loopSubject(line.text),
      });
    }
  }

  const byName = new Map(functions.map((fn) => [fn.name, fn]));
  const calls = new Map<string, Set<string>>();
  for (const fn of functions) {
    const callees = new Set<string>();
    // Start past the header: the declaration line names the function but is not
    // a call site, and counting it would make every function look recursive.
    for (let index = fn.startLine + 1; index <= fn.endLine; index += 1) {
      const text = lines[index]?.text;
      if (!text) continue;
      for (const match of text.matchAll(CALL_RE)) {
        const callee = match[1]!;
        if (byName.has(callee)) callees.add(callee);
      }
    }
    calls.set(fn.name, callees);
  }

  return {
    source,
    language: source.language,
    functions,
    loops,
    structures,
    constantCollections,
    calls,
    recursiveFunctions: findRecursive(calls),
  };
}

function findRecursive(calls: ReadonlyMap<string, ReadonlySet<string>>): Set<string> {
  const recursive = new Set<string>();
  for (const name of calls.keys()) {
    const seen = new Set<string>();
    const stack = [...(calls.get(name) ?? [])];
    while (stack.length > 0) {
      const next = stack.pop()!;
      if (next === name) {
        recursive.add(name);
        break;
      }
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(calls.get(next) ?? []));
    }
  }
  return recursive;
}

/** Loops enclosing `line` (excluding fixed-trip sweeps), innermost first. */
export function growingLoopsAround(structure: CodeStructure, line: number): LoopSite[] {
  return structure.loops
    .filter((loop) => loop.growth !== 'constant' && loop.line < line && line <= loop.endLine)
    .reverse();
}

/**
 * True when two input-sized loops walk the *same* collection, one inside the
 * other — the falsifiable signature of a brute-force pair-scan, and the only
 * shape the review will call out as slower than a published bound.
 */
export function hasNestedScanOfSameCollection(structure: CodeStructure): boolean {
  return structure.loops.some((inner) => {
    if (inner.growth !== 'linear' || !inner.subject) return false;
    return growingLoopsAround(structure, inner.line).some(
      (outer) => outer.growth === 'linear' && outer.subject === inner.subject,
    );
  });
}

/** The function whose body contains `line`, innermost first. */
export function enclosingFunction(structure: CodeStructure, line: number): FunctionSite | null {
  let best: FunctionSite | null = null;
  for (const fn of structure.functions) {
    if (line < fn.startLine || line > fn.endLine) continue;
    if (!best || fn.depth > best.depth) best = fn;
  }
  return best;
}
