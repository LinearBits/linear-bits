import { isAdminTier } from '@linearbits/shared/permissions';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

export function useAiCoachAvailable(): boolean {
  const auth = useAuthOptional();
  const coachEnabled = useFeatureFlag('ai_coach');
  const customersEnabled = useFeatureFlag('ai_coach_customers');
  return coachEnabled && (isAdminTier(auth?.profile) || customersEnabled);
}
