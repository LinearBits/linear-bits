/**
 * Shared `prefers-reduced-motion` probe for primitives that animate from JS
 * (rAF tweens, stroke drawing). CSS-only motion should use `motion-safe:` /
 * `motion-reduce:` variants instead. SSR-safe: returns false without a window.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
