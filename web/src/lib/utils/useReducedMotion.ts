/**
 * `prefers-reduced-motion`, read live.
 *
 * Live, not sampled: flipping the OS setting mid-session must stop the motion
 * it governs — a looping room video, a narration that walks itself forward —
 * rather than wait for an unrelated re-render to notice.
 *
 * Shared because more than one surface now answers to it, and a second copy of
 * this snapshot is a second answer waiting to disagree with the first.
 */
import { useSyncExternalStore } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface ReducedMotionQuery {
  matchMedia: typeof window.matchMedia | null;
  list: MediaQueryList | null;
}

const REDUCED_MOTION_TOKEN = createRuntimeToken<ReducedMotionQuery>('lib/utils/reducedMotion');

// One MediaQueryList per tab: `getSnapshot` runs on every render of every
// consumer. Keyed on the matchMedia function itself so a replaced
// implementation (tests stub one per case) gets a fresh list.
function mediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  const cached = currentAppRuntime().get(REDUCED_MOTION_TOKEN, (): ReducedMotionQuery => ({
    matchMedia: null,
    list: null,
  }));
  if (!cached.list || cached.matchMedia !== window.matchMedia) {
    cached.matchMedia = window.matchMedia;
    cached.list = window.matchMedia(REDUCED_MOTION_QUERY);
  }
  return cached.list;
}

function subscribeReducedMotion(listener: () => void): () => void {
  const query = mediaQuery();
  if (!query || typeof query.addEventListener !== 'function') return () => {};
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

/** One-off read for imperative code (a scroll, a view transition); components use the hook. */
export function readReducedMotion(): boolean {
  return mediaQuery()?.matches ?? false;
}

/**
 * Off the browser there is no setting to read, so the server snapshot claims
 * the quiet answer: markup that arrives still and starts moving once hydration
 * proves motion is welcome, never the reverse.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => true);
}
