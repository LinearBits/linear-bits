import { useCallback, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  isGuestMigrationRetryPending,
  subscribeGuestMigrationRetry,
} from '@/hooks/guestMigrationGate';

/**
 * Stays visible while guest→account product migration is retrying, unlike the
 * toast that auto-dismisses.
 */
export function GuestMigrationRetryBanner() {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeGuestMigrationRetry(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => isGuestMigrationRetryPending(runtime), [runtime]);
  const pending = useSyncExternalStore(subscribe, getSnapshot, () => false);
  if (!pending) return null;
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center border-b border-border-warning bg-warnbg px-4 py-1.5 text-xs text-warn"
    >
      Some guest data could not be saved to your account yet. We will keep retrying.
    </div>
  );
}
