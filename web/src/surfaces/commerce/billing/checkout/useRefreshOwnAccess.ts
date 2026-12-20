import { useCallback } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAuth } from '@/shell/auth';
import { refreshTokens } from '@/store/billing/tokensStore';

/** Re-reads this person's own plan after something that can grant or end it. */
export function useRefreshOwnAccess(): () => Promise<void> {
  const { refreshProfile } = useAuth();
  const refreshEntitlements = useOptionalEntitlements()?.refresh;
  return useCallback(async () => {
    await Promise.allSettled([refreshProfile(), refreshEntitlements?.(), refreshTokens()]);
  }, [refreshEntitlements, refreshProfile]);
}
