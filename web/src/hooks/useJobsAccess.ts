import { canOpenJobs } from '@/lib/adminAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

/**
 * Whether this viewer may open Jobs (`/jobs`). An impersonating admin is judged
 * as the member they are viewing, never by their own tier.
 */
export function useJobsAccess(): boolean {
  const auth = useAuthOptional();
  const customersEnabled = useFeatureFlag('jobs_customers');
  const profile = auth?.impersonating ? null : (auth?.profile ?? null);
  return canOpenJobs(profile, customersEnabled);
}
