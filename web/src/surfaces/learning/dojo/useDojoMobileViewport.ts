import { useMediaQuery } from '@/lib/utils/useMediaQuery';

/**
 * Phone/tablet layouts and touch-first devices; hardware-keyboard desktops stay
 * full-catalog.
 *
 * `(any-pointer: coarse)` used to be in here, and it broke exactly the promise
 * above: it matches when ANY available pointer is coarse, so every touchscreen
 * laptop — mouse, trackpad, hardware keyboard and all — was treated as a phone
 * and lost the keyboard-only dojos (Vim among them). `(pointer: coarse)` asks
 * about the PRIMARY pointer, which is the actual question.
 */
export const DOJO_MOBILE_VIEWPORT_QUERY = '(max-width: 959px), (pointer: coarse)';

/**
 * The levels rail is a 220px column. Keep it collapsed until the window is wide
 * enough for that column to sit beside the board. Wider than the phone/tablet
 * query on purpose: a 1024–1279px window is still a small screen for the dialog.
 */
export const DOJO_COMPACT_LEVELS_QUERY = '(max-width: 1279px), (pointer: coarse)';

export function useDojoMobileViewport(): boolean {
  return useMediaQuery(DOJO_MOBILE_VIEWPORT_QUERY);
}

export function useDojoCompactLevels(): boolean {
  return useMediaQuery(DOJO_COMPACT_LEVELS_QUERY);
}
