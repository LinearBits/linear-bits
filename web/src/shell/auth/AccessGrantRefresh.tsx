import { useEffect } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { subscribeAccessGranted } from './accessGrantSignal';

/**
 * Re-reads profile, plan and wallet after {@link announceAccessGranted}. Mounted
 * inside the entitlements provider, so it reaches the provider's own refresh.
 */
export function AccessGrantRefresh({ refreshProfile }: { refreshProfile: () => Promise<void> }) {
  const runtime = useAppRuntime();
  const refreshEntitlements = useOptionalEntitlements()?.refresh;
  useEffect(
    () =>
      subscribeAccessGranted(() => {
        void Promise.allSettled([
          refreshProfile(),
          refreshEntitlements?.(),
          import('@/store/billing/tokensStore').then((m) => m.refreshTokens(undefined, runtime)),
        ]);
      }),
    [refreshEntitlements, refreshProfile, runtime],
  );
  return null;
}
