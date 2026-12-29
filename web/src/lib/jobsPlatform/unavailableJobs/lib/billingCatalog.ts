import type { BillingOffer, PlanAllowance } from '@linearbits/shared/billing/types';

export const jobsPlanAllowances: Readonly<Record<string, Record<string, PlanAllowance>>> = {};
export const jobsUsageKeys = [
  'resumes',
  'jobtrace',
  'ai_resume',
  'job_applies',
  'resume_slots',
  'resume_exports',
  'semantic_matches',
  'saved_searches',
  'tracked_jobs',
];
export const jobsServiceIds = ['jobs', 'resumes', 'autoapply'];
export const jobsApplyDescription = '';
export function isJobOffer(offer: BillingOffer) {
  return offer.grant_key === 'job_applies';
}
export function jobsComparisonHint(
  _free: number | null,
  _paid: number | null,
  _name: string,
  _monthly: number | null,
) {
  return '';
}
export function jobsUpgradeBenefits(_applies: number | null, _slots: number | null): string[] {
  return [];
}
