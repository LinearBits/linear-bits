import { createElement, lazy, useState, type ComponentType, type ReactElement } from 'react';
import { memoizedImport } from './memoizedImport';

interface PreloadableComponent<P extends object> {
  (props: P): ReactElement;
  /** Fetch the chunk now. Once it resolves, the next mount renders without suspending. */
  preload: () => Promise<unknown>;
}

/**
 * `React.lazy` for UI that opens on a click. A plain lazy component suspends on
 * its first render even when its chunk is already in memory, and React keeps the
 * fallback up for at least 300ms (FALLBACK_THROTTLE_MS) — once per nested lazy.
 * After `preload()` settles, this renders the component itself instead.
 */
export function preloadableLazy<P extends object>(
  load: () => Promise<ComponentType<P>>,
): PreloadableComponent<P> {
  let loaded: ComponentType<P> | null = null;
  const preload = memoizedImport(async () => {
    loaded = await load();
    return { default: loaded };
  });
  const Lazy = lazy(preload) as unknown as ComponentType<P>;
  function Preloadable(props: P) {
    // Pinned per mount: swapping Lazy for the loaded component would remount it.
    const [Component] = useState(() => loaded ?? Lazy);
    return createElement(Component, props);
  }
  Preloadable.preload = preload;
  return Preloadable;
}
