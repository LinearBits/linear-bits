import { useEffect, useRef } from 'react';
import {
  formatKeyEvent,
  isEditableTarget,
  isInteractiveTarget,
  isModifierOnlyKey,
} from '@/lib/utils/keyboard';
import { isForeignModalKey } from '@/surfaces/learning/dojo/ui/dojoModalKeyboard';
import { useVimGame, useVimPlay } from '../VimGameProvider';

const ACTION_KEYS = new Set([
  'Escape',
  'Enter',
  'r',
  '?',
  'h',
  'j',
  'k',
  'l',
  'w',
  'b',
  'e',
  '0',
  'g',
  // The controller's gg cap sends the motion whole, as the touch pad's did.
  'gg',
  'G',
  '$',
  '^',
  'f',
  'F',
  't',
  'T',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function isActionKey(key: string): boolean {
  return ACTION_KEYS.has(key) || (key.length === 1 && key >= '0' && key <= '9');
}

/**
 * Caps Lock flips a letter without Shift: `g` arrived as `G` (a jump to the
 * last line), f/t as the backward F/T, and h/j/k/l/w/b/e as dead keys. The dojo
 * games undo it too, but here case is a motion, so only a real Caps Lock is
 * undone — a controller cap sends `G` on purpose.
 */
function vimKey(e: KeyboardEvent): string {
  if (e.key.length !== 1 || !e.getModifierState?.('CapsLock')) return e.key;
  const lower = e.key.toLowerCase();
  return e.key === lower ? e.key.toUpperCase() : lower;
}

export function useVimKeyboard() {
  const { handleKey, recordKeyPress } = useVimGame();
  const { inputMachine } = useVimPlay();

  // After f/F/t/T the engine needs the NEXT character verbatim — the find
  // target is whatever sits in the maze ('x', 'a', …), not an action key. The
  // allowlist must step aside for exactly that beat or the taught fx/fa
  // motions are dead on physical keyboards and the machine sticks pending.
  const pendingFind =
    inputMachine.pending != null && ['f', 'F', 't', 'T'].includes(inputMachine.pending);

  // Read through a ref so the window listener is registered once, not per key.
  const pendingFindRef = useRef(pendingFind);
  pendingFindRef.current = pendingFind;
  const pendingInputRef = useRef(inputMachine.pending != null);
  pendingInputRef.current = inputMachine.pending != null;

  // The dialog's focus trap answers Escape on `document` and closes the whole
  // Dojo, so a half-typed f/F/t/T/g never reached the engine — the key the
  // controller names to cancel the find closed the game instead. Capture runs
  // ahead of the trap; with nothing pending, Escape still closes the dialog.
  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !pendingInputRef.current) return;
      if (isEditableTarget(e.target) || isForeignModalKey(e)) return;
      e.preventDefault();
      e.stopPropagation();
      recordKeyPress(formatKeyEvent(e));
      handleKey('Escape');
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [handleKey, recordKeyPress]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A dialog opened over the dojo (settings, shortcuts help) keeps its keys.
      if (isEditableTarget(e.target) || isForeignModalKey(e)) return;
      // Enter on a focused button/link activates that control, not the dojo.
      if (e.key === 'Enter' && isInteractiveTarget(e.target)) return;
      if (isModifierOnlyKey(e.key)) return;

      recordKeyPress(formatKeyEvent(e));

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = vimKey(e);
      const findTarget = pendingFindRef.current && key.length === 1 && key !== ' ';
      if (!isActionKey(key) && !findTarget) return;

      e.preventDefault();
      handleKey(key);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey, recordKeyPress]);
}
