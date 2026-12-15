import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { isEditableTarget, isInteractiveTarget } from '@/lib/utils/keyboard';

/** The dojo's own surfaces: its dialog, and the arena its overlays sit in. */
const DOJO_SURFACES = '.dojo-dialog, .dojo-arena';

/**
 * Whether a key was typed in a modal dialog that is not the dojo's own — the
 * app's settings or shortcuts help opened over a game. That key is the
 * dialog's, never a move.
 */
export function isForeignModalKey(event: Pick<KeyboardEvent, 'target'>): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const modal = target.closest('[aria-modal="true"]');
  return !!modal && !modal.closest(DOJO_SURFACES);
}

/**
 * Keeps a key with the control that owns it — typing in a field, Enter/Space on
 * a button — so the game underneath never reads it as a move. Tab and Escape
 * always pass (focus trap, close). Returns true when the key was contained.
 */
export function containNativeControlKey(event: ReactKeyboardEvent): boolean {
  if (event.key === 'Tab' || event.key === 'Escape') return false;
  const nativeControlKey =
    isEditableTarget(event.target) ||
    (isInteractiveTarget(event.target) && (event.key === 'Enter' || event.key === ' '));
  if (nativeControlKey) event.stopPropagation();
  return nativeControlKey;
}

export function containDojoModalKey(
  event: ReactKeyboardEvent,
  options?: { allowGameKeys?: readonly string[]; allowAllGameKeys?: boolean },
): void {
  if (event.key === 'Tab' || event.key === 'Escape') return;
  if (containNativeControlKey(event)) return;

  const unmodified = !event.metaKey && !event.ctrlKey && !event.altKey;
  const allowed =
    unmodified &&
    (options?.allowAllGameKeys ||
      options?.allowGameKeys?.some((key) => key.toLowerCase() === event.key.toLowerCase()));
  if (!allowed) event.stopPropagation();
}
