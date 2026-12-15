import { useFeatureGate } from '@/shell/config/FeatureGate';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';

/**
 * AI provider keys serve both AI Coach and Jobs AI Apply. Export storage
 * follows Jobs access.
 */
export function useIntegrationsAvailable(): { ai: boolean; storage: boolean } {
  const ai = useAiCoachAvailable();
  const gate = useFeatureGate();
  const jobsAccess = useJobsAccess();
  const jobs = gate(['jobs']) && jobsAccess;
  return { ai: ai || jobs, storage: jobs };
}
