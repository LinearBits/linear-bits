import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useAuthOptional } from '@/platform/session/authContext';

/**
 * Where this learner's Dojo progress lives, for copy that promises sync.
 * `useDojoProgressSync` only syncs a signed-in account whose learning saves to
 * the account (Pro, not "keep on this device"); everyone else keeps their
 * progress in this browser.
 */
export function useDojoProgressHome(): 'account' | 'device' | 'chosen' {
  const auth = useAuthOptional();
  const { canMark, savesToAccount, pending } = usePersonalizationAccess({
    source: 'dojo-progress',
  });
  const signedIn = Boolean(auth && !auth.loading && auth.userId && !auth.isAnonymous);
  if (!signedIn || pending) return 'device';
  if (savesToAccount) return 'account';
  // Pro, but the learner keeps learning on this device: never upsell them.
  return canMark ? 'chosen' : 'device';
}
