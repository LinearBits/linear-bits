/**
 * Memoize a dynamic import, but drop the cached promise if the import rejects —
 * otherwise a transient failure during a speculative (hover) prefetch would pin a
 * rejected promise that poisons the later real navigation, which would otherwise
 * run a fresh, succeeding import. The cleanup `.catch` also keeps the
 * fire-and-forget `void prefetch*()` calls from surfacing as unhandled
 * rejections; lazy()/callers still see the original promise's rejection.
 */
export function memoizedImport<T>(load: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | undefined;
  return () => {
    if (!promise) {
      promise = load();
      promise.catch(() => {
        promise = undefined;
      });
    }
    return promise;
  };
}
