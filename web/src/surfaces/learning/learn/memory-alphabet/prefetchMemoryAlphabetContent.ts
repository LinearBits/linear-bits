/**
 * Warm the Memory alphabet body chunk. A leaf module on purpose: the route
 * warmer (`@/shell/routing/prefetchRouteChunks`) dynamically imports
 * MemoryAlphabetPage, and the page reuses this same promise for its lazy body —
 * importing the warmer from the page closed a prefetch → page → prefetch cycle.
 * The `.catch` eviction is load-bearing: a failed speculative fetch must not
 * poison the later real navigation.
 */
type MemoryAlphabetContentMod = typeof import('./MemoryAlphabetContent');

let contentPromise: Promise<MemoryAlphabetContentMod> | undefined;

export function prefetchMemoryAlphabetContent() {
  if (!contentPromise) {
    contentPromise = import('./MemoryAlphabetContent');
    contentPromise.catch(() => {
      contentPromise = undefined;
    });
  }
  return contentPromise;
}
