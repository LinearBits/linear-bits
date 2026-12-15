import type { CSSProperties } from 'react';

/**
 * The accent tokens a dojo dialog re-points at the open game's palette, so
 * every themed control inside the sheet picks up the game's colour.
 */
export function dojoToneStyle(c1: string, c2: string): CSSProperties {
  const soft = `color-mix(in srgb, ${c1} 16%, transparent)`;
  return {
    '--dojo-c1': c1,
    '--dojo-c2': c2,
    '--accent': c1,
    '--accent-contrast': '#fff',
    '--dojo-on-accent': '#fff',
    '--accent-bg': soft,
    '--accentbg': soft,
    '--ring': c1,
    '--edge-active': c1,
  } as CSSProperties;
}
