/**
 * Memoize a stylesheet import, but evict the cached promise when it rejects.
 *
 * `promise ??= import(...)` caches the REJECTION too: one failed chunk fetch (a
 * flaky network, or a stale hashed asset after a deploy) left the surface
 * permanently unstyled, because every later call replayed the same rejected
 * promise instead of retrying. Callers also `void` the result, so that rejection
 * surfaced as an unhandled rejection on every attempt; the `.catch` here keeps
 * the eviction quiet while callers that do await still see the original failure.
 */
export function memoizeCssImport(load: () => Promise<unknown>): () => Promise<unknown> {
  let promise: Promise<unknown> | null = null;
  return () => {
    if (!promise) {
      promise = load();
      promise.catch(() => {
        promise = null;
      });
    }
    return promise;
  };
}
