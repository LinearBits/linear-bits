/**
 * Structural time-complexity estimate.
 *
 * The rule is simple and deliberately shallow: the dominant cost is the deepest
 * stack of input-sized loops, plus whatever the statements at that depth cost on
 * their own (a sort, a linear scan, a call into another function in the file).
 * Anything the reader cannot account for lowers `confidence`, and anything it
 * cannot model at all (recursion, an unknown language) returns no estimate.
 * Silence beats a confident wrong number — see {@link SolutionComplexity}.
 */
import type { GrowthProfile } from './growth';
import { growthLabel, growthPhrase } from './growth';
import { findAmortizationHazards } from './hazards';
import {
  enclosingFunction,
  growingLoopsAround,
  type CodeStructure,
  type FunctionSite,
} from './structure';
import {
  comprehensionPasses,
  EACH_CALL_RE,
  opApplies,
  SORT_CALL_RE,
  UNCONDITIONAL_LINEAR_OPS,
} from './tokens';
import { escapeRegExp } from '@linearbits/shared/escapeRegExp';

export type EstimateBlocker = 'no-code' | 'unknown-language' | 'recursion' | 'amortized-inner-loop';

export interface SolutionComplexity {
  /** Null when the structure does not support an honest assertion. */
  profile: GrowthProfile | null;
  label: string | null;
  /**
   * `moderate` is the ceiling on purpose: this is a structural reading, not a
   * measurement, and the UI must never present it as one.
   */
  confidence: 'low' | 'moderate';
  /** Why there is no estimate, when `profile` is null. */
  blockedBy?: EstimateBlocker;
  /** Plain-English basis for the number we did produce. */
  basis: string;
  /** Lines whose cost drove the estimate — used to anchor observations. */
  dominantLines: number[];
}

interface Contribution {
  n: number;
  log: boolean;
  line: number;
}

const MAX_CALL_DEPTH = 6;

/** Extra factors a single statement adds on top of the loops enclosing it. */
function statementCost(structure: CodeStructure, text: string): { n: number; log: boolean } {
  if (SORT_CALL_RE.test(text)) return { n: 1, log: true };
  for (const rule of UNCONDITIONAL_LINEAR_OPS) {
    if (opApplies(rule, structure.language) && rule.re.test(text)) return { n: 1, log: false };
  }
  if (structure.language === 'python') return { n: comprehensionPasses(text), log: false };
  return { n: EACH_CALL_RE.test(text) ? 1 : 0, log: false };
}

/** Deepest contribution inside one function, following in-file calls. */
function costOfFunction(
  structure: CodeStructure,
  fn: FunctionSite,
  stack: readonly string[],
  memo: Map<string, Contribution>,
): Contribution {
  const cached = memo.get(fn.name);
  if (cached) return cached;
  // Hoisted out of the per-line loop below: a RegExp per callee per line and a
  // linear `functions.find` per match scaled as (lines × callees) per function.
  const calleePatterns = [...(structure.calls.get(fn.name) ?? [])].map((callee) => ({
    callee,
    pattern: new RegExp(`\\b${escapeRegExp(callee)}\\s*\\(`),
  }));
  const functionsByName = new Map(structure.functions.map((entry) => [entry.name, entry]));
  let best: Contribution = { n: 0, log: false, line: fn.startLine };

  for (let index = fn.startLine + 1; index <= fn.endLine; index += 1) {
    const line = structure.source.lines[index];
    if (!line?.text) continue;
    // A nested function's body is charged to that function, not to its host.
    if (enclosingFunction(structure, index) !== fn) continue;

    const loops = growingLoopsAround(structure, index);
    const loopN = loops.filter((loop) => loop.growth === 'linear').length;
    const loopLog = loops.some((loop) => loop.growth === 'log');

    const own = statementCost(structure, line.text);
    let extraN = own.n;
    let extraLog = own.log;

    if (stack.length < MAX_CALL_DEPTH) {
      for (const { callee, pattern } of calleePatterns) {
        if (!pattern.test(line.text)) continue;
        if (stack.includes(callee)) continue;
        const target = functionsByName.get(callee);
        if (!target || target === fn) continue;
        const nested = costOfFunction(structure, target, [...stack, fn.name], memo);
        if (nested.n > extraN || (nested.n === extraN && nested.log && !extraLog)) {
          extraN = Math.max(extraN, nested.n);
          extraLog = extraLog || nested.log;
        }
      }
    }

    const candidate: Contribution = {
      n: loopN + extraN,
      log: loopLog || extraLog,
      line: index,
    };
    if (candidate.n > best.n || (candidate.n === best.n && candidate.log && !best.log)) {
      best = candidate;
    }
  }

  memo.set(fn.name, best);
  return best;
}

/**
 * Cost of statements that sit outside every function declaration — a Python
 * module-level solution has no `def` wrapper to charge them to.
 */
function costOfLooseStatements(structure: CodeStructure): Contribution {
  let best: Contribution = { n: 0, log: false, line: 0 };
  for (const line of structure.source.lines) {
    if (!line.text || enclosingFunction(structure, line.line)) continue;
    const loops = growingLoopsAround(structure, line.line);
    const own = statementCost(structure, line.text);
    const candidate: Contribution = {
      n: loops.filter((loop) => loop.growth === 'linear').length + own.n,
      log: loops.some((loop) => loop.growth === 'log') || own.log,
      line: line.line,
    };
    if (candidate.n > best.n || (candidate.n === best.n && candidate.log && !best.log)) {
      best = candidate;
    }
  }
  return best;
}

export function estimateComplexity(structure: CodeStructure): SolutionComplexity {
  const hasCode = structure.source.lines.some((line) => line.text.length > 0);
  if (!hasCode) {
    return {
      profile: null,
      label: null,
      confidence: 'low',
      blockedBy: 'no-code',
      basis: '',
      dominantLines: [],
    };
  }
  if (structure.language === null) {
    return {
      profile: null,
      label: null,
      confidence: 'low',
      blockedBy: 'unknown-language',
      basis: '',
      dominantLines: [],
    };
  }
  if (structure.recursiveFunctions.size > 0) {
    return {
      profile: null,
      label: null,
      confidence: 'low',
      blockedBy: 'recursion',
      basis: '',
      dominantLines: [],
    };
  }
  const hazards = findAmortizationHazards(structure);
  if (hazards.length > 0) {
    return {
      profile: null,
      label: null,
      confidence: 'low',
      blockedBy: 'amortized-inner-loop',
      basis: '',
      dominantLines: hazards.map((hazard) => hazard.line),
    };
  }

  const memo = new Map<string, Contribution>();
  const contributions: Contribution[] = structure.functions.map((fn) =>
    costOfFunction(structure, fn, [], memo),
  );
  contributions.push(costOfLooseStatements(structure));

  let best = contributions[0] ?? { n: 0, log: false, line: 0 };
  for (const contribution of contributions) {
    if (contribution.n > best.n || (contribution.n === best.n && contribution.log && !best.log)) {
      best = contribution;
    }
  }

  const profile: GrowthProfile = { n: best.n, log: best.log };
  // Unbounded `while` loops and calls into library code the tables do not model
  // are exactly where a structural read goes wrong, so say so rather than
  // presenting the same number with the same certainty.
  const unresolvedWhile = structure.loops.some(
    (loop) => loop.growth === 'linear' && /^while\b/.test(loop.header) && !/[<>]/.test(loop.header),
  );
  return {
    profile,
    label: growthLabel(profile),
    confidence: unresolvedWhile ? 'low' : 'moderate',
    basis: growthPhrase(profile),
    dominantLines: [best.line],
  };
}
