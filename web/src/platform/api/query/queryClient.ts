/**
 * The web app's one server-state cache (docs/ARCHITECTURE.md, "Server state").
 *
 * Every key starts with the account identity (`accountQuery.ts`), and the
 * cache is emptied inside `publishAccountSession`, before any subscriber sees
 * the next identity, so a sign-out or an account switch never paints the last
 * account's data. A change that keeps the identity (a new cookie for the same
 * account, a plan or role change) refetches instead, through
 * `refreshAccountSession`, so auth never has to load this module.
 */
import { QueryClient } from '@tanstack/react-query';
import {
  registerAccountSessionRefresh,
  registerAccountSessionReset,
} from '@/lib/session/accountSession';
import { OFFLINE_READS } from './runtimeQueries';

/** How long a read stays fresh before a remount or a focus refetches it. */
const DEFAULT_STALE_TIME_MS = 30_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: DEFAULT_STALE_TIME_MS,
      gcTime: 5 * 60_000,
      // platformClient already retries a failed GET once; stacking a second
      // retry loop here would triple a dead backend's load.
      retry: false,
      refetchOnWindowFocus: false,
      ...OFFLINE_READS,
    },
    mutations: { retry: false, networkMode: 'always' },
  },
});

function dropAccountState(): void {
  void queryClient.cancelQueries();
  queryClient.clear();
}

function refreshAccountState(): void {
  void queryClient.invalidateQueries();
}

registerAccountSessionReset(dropAccountState);
registerAccountSessionRefresh(refreshAccountState);
