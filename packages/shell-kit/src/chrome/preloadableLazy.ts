import { createElement, lazy, useState, type ComponentType, type ReactElement } from 'react';

export type ChunkLoader<M> = (() => Promise<M>) & { peek?: () => M | undefined };

export function memoizedImport<M>(load: () => Promise<M>): ChunkLoader<M> {
  let pending: Promise<M> | null = null;
  let loaded: M | undefined;
  const request = (() => {
    if (!pending) {
      pending = load().then((mod) => {
        loaded = mod;
        return mod;
      });
    }
    return pending;
  }) as ChunkLoader<M>;
  request.peek = () => loaded;
  return request;
}

export interface PreloadableComponent<P extends object> {
  (props: P): ReactElement;
  preload: () => Promise<unknown>;
}

export function lazyOf<M, P extends object>(
  request: ChunkLoader<M>,
  pick: (module: M) => ComponentType<P>,
): PreloadableComponent<P> {
  const Lazy = lazy(() =>
    request().then((module) => ({ default: pick(module) })),
  ) as unknown as ComponentType<P>;
  function LazyOf(props: P) {
    const [Component] = useState<ComponentType<P>>(() => {
      const module = request.peek?.();
      return module === undefined ? Lazy : pick(module);
    });
    return createElement(Component, props);
  }
  return Object.assign(LazyOf, { preload: request });
}

export function preloadableLazy<P extends object>(
  load: () => Promise<ComponentType<P>>,
): PreloadableComponent<P> {
  return lazyOf(memoizedImport(load), (component) => component);
}
