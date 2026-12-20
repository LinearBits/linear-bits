import type {
  CompanyFrequencyItem,
  CompanyFrequencyPayload,
} from '@/lib/utils/companyFrequencyTypes';
import {
  getProblemCompanyEvidence,
  INTERVIEW_COMPANIES,
  resolveProblemEntry,
  type ProblemIdentity,
} from './companyInterviews';

export interface ProblemCompanyBreadth {
  /** Number of tracked top tech companies reporting this problem (0..14). */
  readonly companyCount: number;
  /** Total tracked companies in the catalog (currently 14). */
  readonly maxCompanies: number;
  readonly tier: 'high' | 'medium' | 'low' | 'none';
}

const MAX_COMPANIES = Math.max(1, INTERVIEW_COMPANIES.length);

/** The free signal: how many tracked companies report the problem. */
export function getProblemCompanyBreadth(problem: ProblemIdentity): ProblemCompanyBreadth {
  const companyCount = getProblemCompanyEvidence(problem).length;
  return {
    companyCount,
    maxCompanies: MAX_COMPANIES,
    tier:
      companyCount >= 7 ? 'high' : companyCount >= 3 ? 'medium' : companyCount > 0 ? 'low' : 'none',
  };
}

/** The Pro signal, from the server's company frequency payload. */
export function exactCompanyFrequency(
  data: CompanyFrequencyPayload | undefined,
  problem: ProblemIdentity,
): CompanyFrequencyItem | undefined {
  return data?.available ? resolveProblemEntry(problem, data.aliases, data.items) : undefined;
}

/** Sort value for "most asked": the exact score when known, else company breadth. */
export function companyAskedRank(
  problem: ProblemIdentity,
  data: CompanyFrequencyPayload | undefined,
): number {
  const exact = exactCompanyFrequency(data, problem);
  const breadth = getProblemCompanyBreadth(problem);
  const companyCount = exact?.companyCount ?? breadth.companyCount;
  const score = exact?.score ?? Math.round((companyCount / breadth.maxCompanies) * 90);
  return score * 100 + companyCount;
}
