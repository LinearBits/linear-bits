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

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function mediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(REDUCED_MOTION_QUERY);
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
