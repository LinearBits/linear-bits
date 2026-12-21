const arrivals = new EventTarget();

/** Runs `listener` just after any memoized import lands and `React.lazy` has settled on it. */
export function onChunkArrival(listener: () => void): () => void {
  arrivals.addEventListener('arrival', listener);
  return () => arrivals.removeEventListener('arrival', listener);
}

export interface MemoizedImport<T> {
  (): Promise<T>;
  /** What the import resolved to, or undefined while it is unrequested or in flight. */
  peek: () => T | undefined;
}

/**
 * Memoize a dynamic import, but drop the cached promise if the import rejects —
 * otherwise a transient failure during a speculative (hover) prefetch would pin a
 * rejected promise that poisons the later real navigation, which would otherwise
 * run a fresh, succeeding import. The cleanup `.catch` also keeps the
 * fire-and-forget `void prefetch*()` calls from surfacing as unhandled
 * rejections; lazy()/callers still see the original promise's rejection.
 */
export function memoizedImport<T>(load: () => Promise<T>): MemoizedImport<T> {
  let promise: Promise<T> | undefined;
  let value: T | undefined;
  const request = () => {
    if (!promise) {
      promise = load();
      promise.then(
        (loaded) => {
          value = loaded;
          setTimeout(() => arrivals.dispatchEvent(new Event('arrival')), 0);
        },
        () => {
          promise = undefined;
        },
      );
    }
    return promise;
  };
  return Object.assign(request, { peek: () => value });
}
