import { getTrackById, type TrackId } from '@/content/browse';
import { getLiveCatalog } from '@/content/catalogStore';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { parseMobileHash, isMobileHash } from '@/lib/navigation';

export interface BrowseNavigationState {
  trackId: TrackId | null;
  categoryId: string | null;
  topicId: string | null;
}

/**
 * Hydrate browse flags from `/learn/mobile#...` only when that route is active.
 * Shared `?item=` links must not leave stale browse state on the canvas workspace.
 */
export function initialBrowseFromHash(
  hash: string,
  sharedItem?: string | null,
  pathname?: string,
  runtime: AppRuntime = currentAppRuntime(),
): BrowseNavigationState {
  const itemId = sharedItem?.trim();
  if (itemId && getLiveCatalog(runtime).getItem(itemId)) {
    return { trackId: null, categoryId: null, topicId: null };
  }
  if (!isMobileHash(hash, pathname)) {
    return { trackId: null, categoryId: null, topicId: null };
  }
  const parsed = parseMobileHash(hash, pathname);
  const trackId = parsed?.trackId && getTrackById(parsed.trackId, runtime) ? parsed.trackId : null;
  return {
    trackId,
    categoryId: parsed?.categoryId ?? null,
    topicId: parsed?.topicId ?? null,
  };
}
