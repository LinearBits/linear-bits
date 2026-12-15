/**
 * Learner/guest sync — imported only when a product route enables sync so the
 * landing splash does not pay for persistence engines / guest migration.
 * Appearance/cloud theme sync lives in AppearanceSyncHooks (always mounted).
 */
import { useLearningSync } from '@/surfaces/learning/sync/useLearningSync';
import { useGuestDataSync } from '@/surfaces/learning/sync/useGuestDataSync';

export function ProductSyncHooks({ enabled }: { enabled: boolean }) {
  useLearningSync({ enabled });
  useGuestDataSync({ enabled });
  return null;
}
