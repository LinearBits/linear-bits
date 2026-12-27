import { useCallback, useEffect, useRef } from 'react';
import type { Item } from '@/content/types';
import { prefetchStudioHoverItem, prefetchStudioItem } from '@/store/learn/prefetchStudioBodies';

/** How long a pointer must rest on a target before it is worth a prefetch. */
const HOVER_PREFETCH_MS = 150;

/**
 * Hover-intent prefetching for any surface that lists studio items. The delay
 * is the whole point: a pointer sweeping a dense list crosses many rows, and
 * prefetching each one it passes over costs far more than it ever saves.
 * Clicks and keyboard focus are deliberate, so those warm the item at once.
 */
export function useStudioItemPrefetch(item: Item, locked: boolean) {
  const timer = useRef<number | null>(null);

  const cancel = useCallback(() => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  /**
   * Walled content strips bodies server-side — prefetching would only warm a
   * stub and load a premium plugin chunk.
   */
  const prefetchNow = useCallback(() => {
    cancel();
    if (!locked) prefetchStudioItem(item);
  }, [cancel, item, locked]);

  const prefetchOnHover = useCallback(() => {
    cancel();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (!locked) prefetchStudioHoverItem(item);
    }, HOVER_PREFETCH_MS);
  }, [cancel, item, locked]);

  useEffect(() => cancel, [cancel]);

  return { cancel, prefetchNow, prefetchOnHover };
}
