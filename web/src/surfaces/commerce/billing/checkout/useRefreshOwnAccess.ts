import { useCallback } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAuth } from '@/shell/auth';
import { refreshTokens } from '@/store/billing/tokensStore';

/** Re-reads this person's own plan after something that can grant or end it. */
export function useRefreshOwnAccess(): () => Promise<void> {
  const runtime = useAppRuntime();
  const { refreshProfile } = useAuth();
  const refreshEntitlements = useOptionalEntitlements()?.refresh;
  return useCallback(async () => {
    await Promise.allSettled([
      refreshProfile(),
      refreshEntitlements?.(),
      refreshTokens(undefined, runtime),
    ]);
  }, [refreshEntitlements, refreshProfile, runtime]);
}
