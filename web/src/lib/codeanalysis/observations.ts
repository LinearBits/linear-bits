/**
 * Concrete, line-anchored notes about a solution.
 *
 * Hard rule: every observation names a construct the reader actually found and
 * points at the line it found it on. There is no "consider edge cases" bucket
 * and no catch-all that fires when the other rules stay quiet — an empty list is
 * a valid, honest result and the surface renders it as such.
 */
import type { CodeStructure } from './structure';
import { growingLoopsAround, hasNestedScanOfSameCollection } from './structure';
import type { SolutionComplexity } from './complexity';
import { growthLabel, growthWeight, type GrowthProfile } from './growth';
import {
  COPY_OPS,
  LOOP_HEAD_RE,
  opApplies,
  SORT_CALL_RE,
  STRING_CONCAT_RE,
  UNCONDITIONAL_LINEAR_OPS,
} from './tokens';

export interface ReviewObservation {
  /** Stable rule id — tests and telemetry key off this, not the prose. */
  id: string;
  severity: 'improve' | 'good';
  title: string;
  detail: string;
  /** 1-based source line, when the rule is anchored to one. */
  line?: number;
}

/** `x.contains(y)` / `y in x` where x is a declared list — a scan, not a probe. */
const MEMBERSHIP_RES = [/\b([A-Za-z_]\w*)\s*\.\s*contains\s*\(/, /\bin\s+([A-Za-z_]\w*)\b/];

function linearProbeReceiver(structure: CodeStructure, text: string): string | null {
  for (const re of MEMBERSHIP_RES) {
    const name = re.exec(text)?.[1];
    if (name && structure.structures.get(name) === 'list') return name;
  }
  return null;
}

function push(list: ReviewObservation[], observation: ReviewObservation): void {
  if (list.some((entry) => entry.id === observation.id)) return;
  list.push(observation);
}

export function collectObservations(
  structure: CodeStructure,
  estimate: SolutionComplexity,
  target: GrowthProfile | null,
  targetLabel: string | null,
): ReviewObservation[] {
  const observations: ReviewObservation[] = [];

  for (const line of structure.source.lines) {
    if (!line.text) continue;
    const loops = growingLoopsAround(structure, line.line);
    const inGrowingLoop = loops.some((loop) => loop.growth === 'linear');
    if (!inGrowingLoop) continue;
    const at = line.line + 1;

    // A loop header's `in` (`for b in result:`) iterates; it is not a probe.
    const receiver = LOOP_HEAD_RE.test(line.text)
      ? null
      : linearProbeReceiver(structure, line.text);
    if (receiver) {
      push(observations, {
        id: 'membership-scan-in-loop',
        severity: 'improve',
        title: `Membership test against the list \`${receiver}\` inside a loop`,
        detail: `Line ${at} scans \`${receiver}\` from the start on every iteration, so the loop costs one full pass per element. A hash set answers the same question in constant time.`,
        line: at,
      });
      continue;
    }

    const linearOp = UNCONDITIONAL_LINEAR_OPS.find(
      (rule) => opApplies(rule, structure.language) && rule.re.test(line.text),
    );
    if (linearOp) {
      push(observations, {
        id: `linear-op-in-loop:${linearOp.id}`,
        severity: 'improve',
        title: `${linearOp.label[0]!.toUpperCase()}${linearOp.label.slice(1)} inside a loop`,
        detail: `Line ${at} runs ${linearOp.label} on every iteration. That is a second full pass nested inside the first — carry the value forward, or precompute it once before the loop.`,
        line: at,
      });
      continue;
    }

    if (SORT_CALL_RE.test(line.text)) {
      push(observations, {
        id: 'sort-in-loop',
        severity: 'improve',
        title: 'Sorting inside a loop',
        detail: `Line ${at} runs a sort on every iteration. That is reasonable when each turn sorts a different, smaller collection — but if it re-sorts the same data to read off the smallest or largest few, a heap holds that answer for one push per element instead of a full sort per turn.`,
        line: at,
      });
      continue;
    }

    const copyOp = COPY_OPS.find(
      (rule) => opApplies(rule, structure.language) && rule.re.test(line.text),
    );
    if (copyOp) {
      push(observations, {
        id: `copy-in-loop:${copyOp.id}`,
        severity: 'improve',
        title: `${copyOp.label[0]!.toUpperCase()}${copyOp.label.slice(1)} inside a loop`,
        detail: `Line ${at} duplicates data on every iteration, so the copies alone add a pass. Indices into the original usually replace the copy outright.`,
        line: at,
      });
      continue;
    }

    if (STRING_CONCAT_RE.test(line.text)) {
      push(observations, {
        id: 'string-concat-in-loop',
        severity: 'improve',
        title: 'Building a string by repeated concatenation',
        detail: `Line ${at} rebuilds the whole string on each append. Collect the pieces and join once at the end (a builder in Go and Java, \`"".join\` in Python).`,
        line: at,
      });
    }
  }

  // A constant or logarithmic published bound is usually a claim about a bounded
  // *value* (digits of an int, a 26-letter alphabet) rather than about a
  // collection, and no reading of loop structure can confirm or deny it.
  const comparable = estimate.profile && target && target.n >= 1 && estimate.confidence !== 'low';
  if (comparable && estimate.profile && target) {
    const gap = growthWeight(estimate.profile) - growthWeight(target);
    // Above-target is the one accusatory claim this feature makes, so it is held
    // to the strictest evidence: either a single-factor overshoot (an added sort
    // or scan) or an explicit nested scan of one collection. Nested loops over
    // *different* collections are frequently amortized and stay silent.
    const groundedOvershoot = estimate.profile.n <= 1 || hasNestedScanOfSameCollection(structure);
    if (gap > 0 && groundedOvershoot) {
      push(observations, {
        id: 'above-target',
        severity: 'improve',
        title: `Reads as ${growthLabel(estimate.profile)} where the published bound is ${targetLabel}`,
        detail: `The published bound for this problem is ${targetLabel}, and the structure here reads as ${growthLabel(estimate.profile)} — ${estimate.basis}. This is a static estimate, so check it against your own reasoning before rewriting.`,
        ...(estimate.dominantLines[0] !== undefined ? { line: estimate.dominantLines[0] + 1 } : {}),
      });
    } else if (gap === 0) {
      push(observations, {
        id: 'meets-target',
        severity: 'good',
        title: `Reads as ${growthLabel(estimate.profile)} — the published bound for this problem`,
        // Hedged exactly as hard as the accusatory note: a structural read that
        // agrees with the target is still a structural read, not a verification.
        detail: `${estimate.basis[0]!.toUpperCase()}${estimate.basis.slice(1)}, which lines up with the target of ${targetLabel}. This is a static estimate of the shape, not a verification that the solution is correct.`,
      });
    }
    // A reading *below* the published bound almost always means the estimate
    // missed work rather than that the learner beat the reference, so it earns
    // no observation at all.
  }

  return observations;
}
