import { useEffect, type RefObject } from 'react';

/**
 * Closes a popover on any pointer press outside `ref` (capture phase) and,
 * unless the host layers its own Escape handling (`escape: false`), on Escape.
 * Targets matching `ignoreSelector` never dismiss — for controls that retarget
 * an open popover instead of closing it.
 */
export function useDismissOnOutside(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  close: () => void,
  { escape = true, ignoreSelector }: { escape?: boolean; ignoreSelector?: string } = {},
) {
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (ignoreSelector && target?.closest?.(ignoreSelector)) return;
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onDown, true);
    if (escape) document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      if (escape) document.removeEventListener('keydown', onKey);
    };
  }, [close, escape, ignoreSelector, open, ref]);
}
