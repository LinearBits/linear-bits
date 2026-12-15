import { useSyncExternalStore } from 'react';
import { parseCmsPageSlugFromPathname } from '@/lib/navigation/appRoute';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';

/**
 * A readable name for a CMS slug, for the moments before its title loads.
 * `refund-policy` → `Refund policy`. Both the landmark label and the header
 * placeholder used the raw slug, which reads as a URL fragment, not a page.
 */
export function cmsSlugTitle(slug: string): string {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  if (!words) return 'Page';
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

function readSlug(): string | null {
  return typeof location === 'undefined' ? null : parseCmsPageSlugFromPathname(location.pathname);
}

const noSlug = (): string | null => null;

/** Lightweight slug watcher — kept out of PageView so App does not sync-import that route. */
export function useCmsPageSlug(): string | null {
  return useSyncExternalStore(subscribeSharedAppLocation, readSlug, noSlug);
}
