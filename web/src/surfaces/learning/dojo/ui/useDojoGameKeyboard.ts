import { useEffect, useRef } from 'react';
import { isEditableTarget, isInteractiveTarget } from '@/lib/utils/keyboard';
import { isForeignModalKey } from './dojoModalKeyboard';

/**
 * The window-level key handling every dojo game shares: typing into a field is
 * never a move, browser/OS chords are left alone, Enter and Space on a focused
 * control stay that control's activation, and a key the game claims is
 * prevented so the page never scrolls out from under the board.
 *
 * Each game passes its provider's `handleKey`, which returns true when it
 * consumed the key. It is read through a ref, so the one listener outlives
 * every per-action identity the provider gives it.
 */
export function useDojoGameKeyboard(handleKey: (key: string) => boolean): void {
  const handleKeyRef = useRef(handleKey);
  handleKeyRef.current = handleKey;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || isForeignModalKey(e)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isInteractiveTarget(e.target) && (e.key === 'Enter' || e.key === ' ')) return;
      // An unshifted capital is Caps Lock, not a different move: the games bind
      // lowercase letters, so every letter key went dead while the cap still lit.
      const key = !e.shiftKey && /^[A-Z]$/.test(e.key) ? e.key.toLowerCase() : e.key;
      if (handleKeyRef.current(key)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
