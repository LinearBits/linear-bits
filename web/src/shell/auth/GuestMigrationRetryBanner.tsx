import { useSyncExternalStore } from 'react';
import {
  isGuestMigrationRetryPending,
  subscribeGuestMigrationRetry,
} from '@/hooks/guestMigrationGate';

function subscribe(listener: () => void): () => void {
  return subscribeGuestMigrationRetry(listener);
}

/**
 * Stays visible while guest→account product migration is retrying, unlike the
 * toast that auto-dismisses.
 */
export function GuestMigrationRetryBanner() {
  const pending = useSyncExternalStore(
    subscribe,
    isGuestMigrationRetryPending,
    isGuestMigrationRetryPending,
  );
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
