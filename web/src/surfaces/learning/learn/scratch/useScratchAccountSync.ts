import { useEffect } from 'react';
import { useAuthOptional } from '@/platform/session/authContext';
import { setMultiScratchScope, useMultiScratchScope } from '@/store/persistence/multiScratchStore';

/** True when a signed-in, reachable account is there to sync scratch notes to. */
export function useScratchAccountSyncReady(): boolean {
  const auth = useAuthOptional();
  return !!auth && auth.configured && !auth.loading && !auth.authUnavailable && !auth.isAnonymous;
}

export function useScratchScopeReady(): string | null {
  const auth = useAuthOptional();
  const accountId = auth && !auth.loading && !auth.isAnonymous ? auth.userId : null;
  const loading = auth?.loading === true;
  const scope = useMultiScratchScope();
  const expectedScope = accountId ? `account-${accountId}` : 'guest';
  useEffect(() => {
    if (!loading) setMultiScratchScope(accountId);
  }, [accountId, loading]);
  return !loading && scope === expectedScope ? scope : null;
}
