/**
 * Memoizes a pure derivation that no account can change: a date formatter, a
 * timezone check, an index built over an immutable catalog object, a browser
 * feature probe. The cache lives in a closure, so nothing outside can read or
 * seed it.
 *
 * Account data never goes here: it belongs to the query layer
 * (`platform/api/query`), which keys every entry by the account identity and
 * empties itself on sign-out.
 */

/** Caches `derive(key)` by primitive key, evicting the oldest past `max`. */
export function memoizePure<K extends string | number | boolean, V>(
  derive: (key: K) => V,
  max = 256,
): (key: K) => V {
  const results = new Map<K, V>();
  return (key) => {
    if (results.has(key)) return results.get(key) as V;
    const value = derive(key);
    if (results.size >= max) {
      const oldest = results.keys().next();
      if (!oldest.done) results.delete(oldest.value);
    }
    results.set(key, value);
    return value;
  };
}

/** Caches `derive(key)` for as long as the key object lives. */
export function memoizeByObject<K extends object, V>(derive: (key: K) => V): (key: K) => V {
  const results = new WeakMap<K, V>();
  return (key) => {
    if (results.has(key)) return results.get(key) as V;
    const value = derive(key);
    results.set(key, value);
    return value;
  };
}

/** Runs `derive` on the first call and returns that value from then on. */
export function once<V>(derive: () => V): () => V {
  let state: { value: V } | null = null;
  return () => {
    state ??= { value: derive() };
    return state.value;
  };
}
