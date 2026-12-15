import { createElement, lazy, type ComponentType } from 'react';

type Importer<P> = () => Promise<{ default: ComponentType<P> }>;

/** A lazy block renderer whose failed chunk can be loaded again. */
export type LazyBlockRenderer<P extends object> = ComponentType<P> & {
  /** Arm a fresh load after a failed one. False when the last load did not fail. */
  retryLoad(): boolean;
};

const RETRY_DELAY_MS = 1_000;

/** Load failures (as opposed to a renderer throwing), so Reset knows the block's data is fine. */
const loadFailures = new WeakSet<object>();

export function isBlockLoadFailure(error: unknown): boolean {
  return typeof error === 'object' && error !== null && loadFailures.has(error);
}

/**
 * `React.lazy` caches a rejected import for good: one chunk that failed to load
 * (a network blip, a deploy that swapped hashes while the tab was offline) left
 * every block of that type on "failed to render", and Reset re-threw the same
 * cached error. This retries once after a short wait, and `retryLoad` arms a new
 * lazy for the block's Reset to try again.
 */
export function lazyBlockRenderer<P extends object>(
  importer: Importer<P>,
  retryDelayMs = RETRY_DELAY_MS,
): LazyBlockRenderer<P> {
  let failed = false;
  const load = () =>
    importer()
      .catch(
        () =>
          new Promise<void>((resolve) => setTimeout(resolve, retryDelayMs)).then(
            importer,
          ) as Promise<{ default: ComponentType<P> }>,
      )
      .catch((error: unknown) => {
        failed = true;
        const failure =
          typeof error === 'object' && error !== null ? error : new Error(String(error));
        loadFailures.add(failure);
        throw failure;
      });
  let Lazy = lazy(load);

  const Renderer = ((props: P) =>
    createElement(Lazy as unknown as ComponentType<P>, props)) as LazyBlockRenderer<P>;
  Renderer.retryLoad = () => {
    if (!failed) return false;
    failed = false;
    Lazy = lazy(load);
    return true;
  };
  return Renderer;
}
