import { clamp } from '@/lib/utils/clamp';

export interface CanonicalReadinessInput {
  /** Fraction of scoped catalog problems/items completed (0..1). */
  coverage: number;
  /** Accuracy across recorded attempts (0..1), or null when no attempts yet. */
  accuracy: number | null;
  /** Weekly goal completion fraction (0..1+). */
  cadence: number;
}

export interface CanonicalReadinessResult {
  score: number;
  label: string;
}

/** Thresholds shared across Learn Dashboard, Analytics, and reports. */
export function readinessLabel(score: number): string {
  if (score >= 80) return 'Interview ready';
  if (score >= 60) return 'Building momentum';
  if (score >= 35) return 'Foundation in progress';
  return 'Start your signal';
}

/**
 * Single canonical readiness formula used across Dashboard, Analytics, and
 * exported readiness reports. Weighted toward real catalog coverage (45%) and
 * attempt accuracy (35%), with weekly cadence contributing up to 20%.
 */
export function computeCanonicalReadiness({
  coverage,
  accuracy,
  cadence,
}: CanonicalReadinessInput): CanonicalReadinessResult {
  const safeCoverage = clamp(coverage, 0, 1);
  const safeAccuracy = accuracy == null ? 0 : clamp(accuracy, 0, 1);
  const safeCadence = clamp(cadence, 0, 1);
  const score = clamp(Math.round(safeCoverage * 45 + safeAccuracy * 35 + safeCadence * 20), 0, 100);
  return { score, label: readinessLabel(score) };
}
