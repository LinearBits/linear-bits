import { useCallback, type PointerEvent } from 'react';

/**
 * Pointer-tracked border glow, after the Supabase marketing Panel. Writes the
 * pointer position into `--mx` / `--my` on the card itself, so the effect is
 * pure CSS and costs nothing while the pointer is elsewhere — no window
 * listener, no React state, no re-render.
 */
export function useArcadeGlow() {
  return useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }, []);
}
