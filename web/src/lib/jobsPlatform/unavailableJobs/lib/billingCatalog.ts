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
const jobsApplyDescription = '';
export function isJobOffer(offer: BillingOffer) {
  return offer.grant_key === 'job_applies';
}
export const jobsPricing = {
  orderedFeatures: ['auto_apply'],
  paidCards: ['auto_apply'],
  legacyPaidGrants: ['auto_apply'],
  labels: { auto_apply: 'Managed AI Apply' },
  descriptions: { auto_apply: jobsApplyDescription },
  visibleFeatures: ['auto_apply'],
  appliesMeter: 'job_applies',
  resumesMeter: 'resume_slots',
};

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
