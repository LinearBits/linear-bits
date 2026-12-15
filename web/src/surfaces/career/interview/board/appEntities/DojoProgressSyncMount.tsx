import { useDojoProgressSync } from '@/hooks/useDojoProgressSync';

/**
 * Pulls the account's synced Dojo levels while a board shows a game card.
 * Loaded lazily so the sync (and the Dojo registry it reads) stays out of the
 * board chunk.
 */
export default function DojoProgressSyncMount(): null {
  useDojoProgressSync();
  return null;
}
