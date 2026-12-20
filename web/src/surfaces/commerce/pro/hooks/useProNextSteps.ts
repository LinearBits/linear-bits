import { useMemo } from 'react';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import { countLabel } from '@/lib/utils/plural';
import { useBillingValueSummary } from '@/platform/api/queries/billingValueQueries';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  PERSONALIZATION,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';

export interface ProNextStep {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

/** What is waiting for this account now, from the billing value summary. */
export function useProNextSteps(): readonly ProNextStep[] {
  const auth = useAuthOptional();
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const metrics = useBillingValueSummary(signedIn)?.metrics;
  const jobsAccess = useJobsAccess();
  const jobsReleased = useFeatureFlag('jobs');
  const jobsOpen = jobsAccess && jobsReleased;
  const { allowed: savesToAccount } = usePremiumFeature(PERSONALIZATION);

  return useMemo(() => {
    if (!metrics) return [];
    const learn = pagePath('learn');
    const pipeline = `${pagePath('jobs')}/pipeline`;
    return [
      {
        id: 'reviews',
        count: savesToAccount ? metrics.dueReviews : 0,
        label: `${countLabel(metrics.dueReviews, 'review')} due`,
        href: learn,
      },
      {
        id: 'mistakes',
        count: savesToAccount ? metrics.mistakeJournalCount : 0,
        label: `${countLabel(metrics.mistakeJournalCount, 'open mistake')} in your journal`,
        href: learn,
      },
      {
        id: 'interviews',
        count: jobsOpen ? metrics.interviewingCount : 0,
        label: `${countLabel(metrics.interviewingCount, 'application')} at interview`,
        href: pipeline,
      },
      {
        id: 'offers',
        count: jobsOpen ? metrics.offersCount : 0,
        label: `${countLabel(metrics.offersCount, 'offer')} to answer`,
        href: pipeline,
      },
    ].flatMap(({ count, ...step }) => (count > 0 ? [step] : []));
  }, [jobsOpen, metrics, savesToAccount]);
}
