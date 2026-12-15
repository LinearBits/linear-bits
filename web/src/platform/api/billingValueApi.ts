import { platformFetchResult, type PlatformResult } from './platformClient';

interface BillingValueMetrics {
  trackedApplications: number;
  interviewingCount: number;
  offersCount: number;
  resumesCount: number;
  solvedProblems: number;
  masteredProblems: number;
  dueReviews: number;
  bestStreakDays: number;
  activeDays30: number;
  mistakeJournalCount: number;
}

interface BillingPlanComparison {
  currency: string;
  monthlyCents: number;
  annualCents: number;
  annualSavingsCents: number;
  savingsPct: number;
  breakEvenMonths: number;
}

export interface BillingValueSummary {
  planId: string;
  metrics: BillingValueMetrics;
  pricing: BillingPlanComparison;
  highlights: string[];
}

export async function getBillingValueSummary(): Promise<PlatformResult<BillingValueSummary>> {
  return platformFetchResult<BillingValueSummary>('/api/billing/value-summary');
}
