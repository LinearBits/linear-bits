import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAccountSession } from './accountSession';

/**
 * Runs `clear` when an account leaves this tab, not when a visitor becomes a
 * guest, a guest signs in, or a cold load finds its session: those keep what the
 * visitor has open and has typed. State read from an account belongs on
 * `runtime.onAccountReset`, which fires for all of them.
 */
export function onAccountDeparture(runtime: AppRuntime, clear: () => void): () => void {
  let last = currentAccountSession();
  return runtime.onAccountReset(() => {
    const next = currentAccountSession();
    const arrivedOnly =
      next.identityEpoch !== last.identityEpoch && next.departureCount === last.departureCount;
    last = next;
    if (!arrivedOnly) clear();
  });
}
