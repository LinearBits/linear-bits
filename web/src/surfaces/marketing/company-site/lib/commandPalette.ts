/**
 * Name of the window event that opens the command palette. Lives in its own
 * tiny module so the header can dispatch it without importing (and eagerly
 * bundling) the lazy-loaded CommandPalette component.
 */
export const OPEN_PALETTE_EVENT = 'company:open-command-palette';

/** Fire-and-forget helper to open the palette from anywhere. */
export function openCommandPalette(): void {
  window.dispatchEvent(new CustomEvent(OPEN_PALETTE_EVENT));
}
