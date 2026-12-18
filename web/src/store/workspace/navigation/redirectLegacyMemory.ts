import { PUBLIC_PROBLEM_PREVIEWS } from '@/content/publicProblemPreviews';
import { itemIdForPublicProblemSlug } from '@/content/publicProblemSlugs';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { legacyMemoryRedirectTarget } from '@/lib/navigation/memoryHubRoute';

function hasPublicProblemRoom(itemId: string): boolean {
  return PUBLIC_PROBLEM_PREVIEWS.some((entry) => entry.itemId === itemId && entry.room !== null);
}

/**
 * Redirects retired Memory & Visual Learning URLs (including `/learn/problems/:slug`)
 * to the consolidated `/learn/memory/*` hub or Studio problem focus via `history.replaceState`.
 */
export function redirectLegacyMemoryPathname(): boolean {
  if (typeof location === 'undefined' || typeof history === 'undefined') return false;
  const target = legacyMemoryRedirectTarget(
    location.pathname,
    location.search,
    location.hash,
    (slug) => {
      const itemId = itemIdForPublicProblemSlug(slug);
      if (!itemId) return undefined;
      return { itemId, hasRoom: hasPublicProblemRoom(itemId) };
    },
  );
  if (!target) return false;
  replaceAppUrl(target);
  return true;
}
