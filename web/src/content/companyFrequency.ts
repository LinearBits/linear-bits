import {
  getProblemCompanyEvidence,
  INTERVIEW_COMPANIES,
  type ProblemCompanyEvidence,
} from './companyInterviews';

export type CompanyFrequencyTier = 'high' | 'medium' | 'low' | 'none';
export type CompanyRecencyBucket = 'recent' | 'classic' | 'none';

export interface ProblemCompanyFrequency {
  /** Number of tracked top tech companies reporting this problem (0..14). */
  readonly companyCount: number;
  /** Total tracked companies in the catalog (currently 14). */
  readonly maxCompanies: number;
  /** Normalized 0..100 frequency/breadth signal (company coverage + direct report weight). */
  readonly score: number;
  /** High (7+ companies or recent direct report + >=5), Medium (3..6), Low (1..2), None (0). */
  readonly tier: CompanyFrequencyTier;
  /** Number of explicit community interview reports referencing this problem. */
  readonly reportCount: number;
  /** Most recent explicit report year/month string if present (e.g. '2025-11-07'). */
  readonly latestReportedAt: string | null;
  /** Whether a recent (2024+) community report backs this problem. */
  readonly recency: CompanyRecencyBucket;
  readonly evidence: readonly ProblemCompanyEvidence[];
}

type ProblemIdentity = string | { id: string; pluginId?: string; source?: { url: string } };

const MAX_COMPANIES = Math.max(1, INTERVIEW_COMPANIES.length);

function extractYear(raw: string | undefined): number {
  if (!raw) return 0;
  const match = /^(\d{4})/.exec(raw.trim());
  return match ? Number(match[1]) : 0;
}

/**
 * Derive transparent company breadth, report signal, and recency metadata from
 * the catalog's existing company-interview evidence without inventing numbers.
 */
export function getProblemCompanyFrequency(problem: ProblemIdentity): ProblemCompanyFrequency {
  const evidence = getProblemCompanyEvidence(problem);
  const companyCount = evidence.length;
  if (companyCount === 0) {
    return {
      companyCount: 0,
      maxCompanies: MAX_COMPANIES,
      score: 0,
      tier: 'none',
      reportCount: 0,
      latestReportedAt: null,
      recency: 'none',
      evidence,
    };
  }

  let reportCount = 0;
  let latestReportedAt: string | null = null;
  let latestYear = 0;

  for (const entry of evidence) {
    for (const src of entry.evidence) {
      if (src.kind === 'community-report') {
        reportCount += 1;
        const yr = extractYear(src.reportedAt);
        if (
          yr > latestYear ||
          (yr === latestYear &&
            src.reportedAt &&
            (!latestReportedAt || src.reportedAt > latestReportedAt))
        ) {
          latestYear = yr;
          latestReportedAt = src.reportedAt ?? null;
        }
      }
    }
  }

  // Breadth covers up to 90 points across the 14 companies; verified interview
  // reports add up to +10 signal (capped at 100).
  const breadthPct = (companyCount / MAX_COMPANIES) * 90;
  const reportBonus = Math.min(10, reportCount * 4);
  const score = Math.min(100, Math.max(8, Math.round(breadthPct + reportBonus)));

  const tier: CompanyFrequencyTier =
    companyCount >= 7 || (companyCount >= 5 && reportCount > 0)
      ? 'high'
      : companyCount >= 3
        ? 'medium'
        : 'low';

  const recency: CompanyRecencyBucket = latestYear >= 2024 ? 'recent' : 'classic';

  return {
    companyCount,
    maxCompanies: MAX_COMPANIES,
    score,
    tier,
    reportCount,
    latestReportedAt,
    recency,
    evidence,
  };
}
