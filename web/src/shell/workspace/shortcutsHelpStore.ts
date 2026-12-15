import { createMemoryStore } from '@/store/createSyncStore';

/**
 * Open/closed state for the shortcuts help overlay, split out of
 * ShortcutsOverlay so cold-boot chrome (nav items, command palette) can
 * trigger the overlay without a static edge to its UI chunk.
 */
const helpOpenStore = createMemoryStore(false);

/** Open the shortcuts overlay from anywhere (e.g. ⌘K command). */
export function openShortcutsHelp(): void {
  helpOpenStore.set(true);
}

export function closeShortcutsHelp(): void {
  helpOpenStore.set(false);
}

export function setShortcutsHelpOpen(next: boolean | ((prev: boolean) => boolean)): void {
  helpOpenStore.set(typeof next === 'function' ? next(helpOpenStore.get()) : next);
}

export function useShortcutsHelpOpen(): boolean {
  return helpOpenStore.use();
}
