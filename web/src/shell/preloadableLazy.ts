import { createElement, lazy, useState, type ComponentType, type ReactElement } from 'react';
import { memoizedImport } from './memoizedImport';

/** A chunk request that can say whether its module is already here (`memoizedImport`). */
type ChunkRequest<M> = (() => Promise<M>) & { peek?: () => M | undefined };

interface PreloadableComponent<P extends object> {
  (props: P): ReactElement;
  /** Fetch the chunk now. Once it resolves, the next mount renders without suspending. */
  preload: () => Promise<unknown>;
}

/**
 * `React.lazy` over a shared chunk request. A plain lazy component suspends on
 * its first render even when its chunk is already in memory, and React keeps the
 * fallback up for at least 300ms (FALLBACK_THROTTLE_MS) — once per nested lazy.
 * When anything has warmed `request` beforehand (hover, idle, boot), this renders
 * the component itself instead.
 */
export function lazyOf<M, P extends object>(
  request: ChunkRequest<M>,
  pick: (module: M) => ComponentType<P>,
): PreloadableComponent<P> {
  const Lazy = lazy(() =>
    request().then((module) => ({ default: pick(module) })),
  ) as unknown as ComponentType<P>;
  function LazyOf(props: P) {
    // Pinned per mount: swapping Lazy for the loaded component would remount it.
    const [Component] = useState<ComponentType<P>>(() => {
      const module = request.peek?.();
      return module === undefined ? Lazy : pick(module);
    });
    return createElement(Component, props);
  }
  return Object.assign(LazyOf, { preload: request });
}

/** {@link lazyOf} for a component whose chunk nothing else requests. */
export function preloadableLazy<P extends object>(
  load: () => Promise<ComponentType<P>>,
): PreloadableComponent<P> {
  return lazyOf(memoizedImport(load), (component) => component);
}
