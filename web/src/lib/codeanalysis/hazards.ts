/**
 * Constructs where counting loop nesting *overstates* the real cost.
 *
 * A BFS whose inner loop walks `adj[u]` visits every edge once across the whole
 * outer loop, not once per node; a monotonic stack's inner `while` pops each
 * element at most once ever; a sliding window's left pointer never rewinds.
 * Multiplying those inner loops by their outer one produces a confident O(n²)
 * verdict on textbook-optimal code — measured at ~24% of the catalog's own
 * reference solutions before this guard existed.
 *
 * The reader cannot prove the amortized bound, so it does the honest thing:
 * when a hazard is present it declines to publish a complexity number at all.
 */
import { growingLoopsAround, type CodeStructure, type LoopSite } from './structure';

type HazardKind = 'adjacency-iteration' | 'drain-loop' | 'carried-pointer';

export interface AmortizationHazard {
  kind: HazardKind;
  /** 0-based line of the inner loop the hazard applies to. */
  line: number;
}

/** `range adj[u]`, `in graph[node]`, `: adj.get(u)` — an indexed sub-collection. */
const INDEXED_ITERABLE_RE = /(?:range|in|:)\s+[A-Za-z_]\w*\s*(?:\[|\.get\s*\(|\.charAt)/;
/** Anything that removes an element the loop will therefore never revisit. */
const DRAIN_RE =
  /\.pop\s*\(|\.poll\s*\(|\.popleft\s*\(|\.removeFirst\s*\(|\bheap\.Pop\b|\bheapq\.heappop\b|=\s*\w+\[\s*1\s*:\s*\]|=\s*\w+\[\s*:\s*len\(\w+\)\s*-\s*1\s*\]/;
/** A `while`/bare `for` head with no initialiser of its own. */
const CONDITION_ONLY_HEAD_RE = /^(?:while|for)\s*\(?[^;{:]*\)?\s*[{:]?\s*$/;

function loopBody(structure: CodeStructure, loop: LoopSite): string {
  return structure.source.lines
    .slice(loop.line + 1, loop.endLine + 1)
    .map((line) => line.text)
    .join('\n');
}

const RESERVED_HEAD_KEYWORDS = new Set(['while', 'for', 'len', 'and', 'or', 'not']);

/** Identifiers the condition-only head reads, so we can ask where they are set. */
function headIdentifiers(header: string): string[] {
  return [...header.matchAll(/[A-Za-z_]\w*/g)]
    .map((match) => match[0])
    .filter((name) => !RESERVED_HEAD_KEYWORDS.has(name));
}

// Compiled once per identifier: this ran per nested loop per head name on
// every analysis of the same source.
const CARRIED_POINTER_PATTERNS = new Map<string, readonly [RegExp, RegExp]>();

function carriedPointerPatterns(name: string): readonly [RegExp, RegExp] {
  let patterns = CARRIED_POINTER_PATTERNS.get(name);
  if (!patterns) {
    patterns = [new RegExp(`\\b${name}\\b`), new RegExp(`\\b${name}\\s*:?=[^=]`)];
    if (CARRIED_POINTER_PATTERNS.size >= 512) CARRIED_POINTER_PATTERNS.clear();
    CARRIED_POINTER_PATTERNS.set(name, patterns);
  }
  return patterns;
}

export function findAmortizationHazards(structure: CodeStructure): AmortizationHazard[] {
  const hazards: AmortizationHazard[] = [];
  for (const loop of structure.loops) {
    if (loop.growth !== 'linear') continue;
    const outer = growingLoopsAround(structure, loop.line).filter(
      (entry) => entry.growth === 'linear',
    );
    // Only nested loops can be over-counted; a top-level pass is charged once.
    if (outer.length === 0) continue;
    const outermost = outer[outer.length - 1]!;

    if (INDEXED_ITERABLE_RE.test(loop.header)) {
      hazards.push({ kind: 'adjacency-iteration', line: loop.line });
      continue;
    }
    const body = loopBody(structure, loop);
    if (DRAIN_RE.test(body)) {
      hazards.push({ kind: 'drain-loop', line: loop.line });
      continue;
    }
    if (!CONDITION_ONLY_HEAD_RE.test(loop.header)) continue;
    // A window pointer is one the inner head reads but the outer loop never
    // resets — it advances at most n times across the whole run.
    const outerBody = structure.source.lines
      .slice(outermost.line + 1, loop.line)
      .map((line) => line.text)
      .join('\n');
    const outerPrefix = structure.source.lines
      .slice(0, outermost.line)
      .map((line) => line.text)
      .join('\n');
    const carried = headIdentifiers(loop.header).some((name) => {
      const [mention, assignment] = carriedPointerPatterns(name);
      return mention.test(outerPrefix) && !assignment.test(outerBody);
    });
    if (carried) hazards.push({ kind: 'carried-pointer', line: loop.line });
  }
  return hazards;
}
