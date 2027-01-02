/**
 * Static post-accept review of a learner's own solution — pure, offline, and
 * framework-free.
 *
 * It reads structure only: no runtime measurement, no model call, no network.
 * That ceiling is the point. Everything it reports is either a construct it can
 * point at by line number or a comparison between two numbers it derived the
 * same way, and every path that cannot support such a claim returns nothing.
 */
import { classifyApproach, type ApproachSummary } from './approach';
import { estimateComplexity, type SolutionComplexity } from './complexity';
import { growthLabel, growthWeight, parseGrowth, type GrowthProfile } from './growth';
import { analyzeCodeDetails } from './methods';
import { collectObservations, type ReviewObservation } from './observations';
import { analyzeStructure } from './structure';

export type { ApproachKind } from './approach';
export type { EstimateBlocker } from './complexity';
export { analyzeCodeDetails };

interface SolutionReviewInput {
  code: string;
  language?: string | undefined;
  /** The catalog's published time bound for the problem, e.g. `O(n log n)`. */
  targetTime?: string | undefined;
  /** Reference solution source, when the problem ships one. */
  reference?: string | undefined;
  /** Authored name for the reference approach, e.g. "Hash map". */
  referenceApproachLabel?: string | undefined;
}

interface TargetComparison {
  /** The catalog string exactly as published. */
  raw: string;
  profile: GrowthProfile;
  /** `unknown` when there is no estimate to compare — never silently "matches". */
  verdict: 'matches' | 'above' | 'below' | 'unknown';
}

export interface SolutionReview {
  complexity: SolutionComplexity;
  /** Static auxiliary space estimate when structure supports one (e.g. `O(1)`, `O(n)`). */
  spaceComplexity: string | null;
  approach: ApproachSummary;
  /** How the reference solution reads under the same classifier, when present. */
  referenceApproach: ApproachSummary | null;
  /** Authored label for the reference approach, when the catalog carries one. */
  referenceApproachLabel: string | null;
  target: TargetComparison | null;
  observations: ReviewObservation[];
  /** True when there is nothing honest to say — the surface renders this state. */
  empty: boolean;
}

export function reviewSolution(input: SolutionReviewInput): SolutionReview {
  const structure = analyzeStructure(input.code, input.language);
  const complexity = estimateComplexity(structure);
  const approach = classifyApproach(structure);
  const spaceComplexity = analyzeCodeDetails(input.code, input.language).spaceComplexity;

  const targetProfile = parseGrowth(input.targetTime);
  const targetLabel = targetProfile ? growthLabel(targetProfile) : null;
  const target: TargetComparison | null =
    targetProfile && input.targetTime
      ? {
          raw: input.targetTime,
          profile: targetProfile,
          verdict: verdictFor(complexity, targetProfile),
        }
      : null;

  const referenceApproach = input.reference?.trim()
    ? classifyApproach(analyzeStructure(input.reference, input.language))
    : null;

  const observations = collectObservations(structure, complexity, targetProfile, targetLabel);

  return {
    complexity,
    spaceComplexity,
    approach,
    referenceApproach,
    referenceApproachLabel: input.referenceApproachLabel?.trim() || null,
    target,
    observations,
    empty:
      observations.length === 0 && complexity.profile === null && approach.kind === 'unclassified',
  };
}

function verdictFor(
  complexity: SolutionComplexity,
  target: GrowthProfile,
): TargetComparison['verdict'] {
  if (!complexity.profile) return 'unknown';
  const gap = growthWeight(complexity.profile) - growthWeight(target);
  return gap > 0 ? 'above' : gap < 0 ? 'below' : 'matches';
}

/**
 * True when the learner's approach and the reference's differ enough to be worth
 * naming. Same-kind pairs (both hash lookups) say nothing useful, and an
 * unclassified side is not evidence of a difference.
 */
export function approachesDiffer(
  learner: ApproachSummary,
  reference: ApproachSummary | null,
): boolean {
  if (!reference) return false;
  if (learner.kind === 'unclassified' || reference.kind === 'unclassified') return false;
  return learner.kind !== reference.kind;
}
