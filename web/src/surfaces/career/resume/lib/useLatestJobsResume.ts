import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import type { JobsResumeForLearn } from './jobsResumes';

/**
 * One read per account per tab: the dashboard remounts often and the résumé
 * rarely changes. A failed read is an error, not "no résumé", so the next
 * mount asks again.
 *
 * The Jobs résumé client (API reads, the Jobs-to-Learn mapping) loads on
 * demand, so the dashboard that shows this badge does not carry it in its
 * static closure (`check:bundle-budget`) for viewers Jobs is closed to.
 */
const latestJobsResumeQuery = accountQuery(
  ['career', 'latest-jobs-resume'],
  async () => (await import('./jobsResumes')).readLatestJobsResume(),
  { staleTime: Infinity },
);

/**
 * The strength of the viewer's most recently updated Jobs résumé, for Learn
 * surfaces that badge it. Null until it loads, when `accountId` is null (no
 * Jobs access, signed out), when there is no résumé, or when the read failed.
 */
export function useLatestJobsResume(accountId: string | null): JobsResumeForLearn | null {
  const { data } = useAccountQuery(accountId ? latestJobsResumeQuery : null);
  return (accountId && data) || null;
}
