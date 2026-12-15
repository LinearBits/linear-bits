import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { useAnchoredPopover } from '@/lib/hooks/useAnchoredPopover';

export function useHeaderSplitMenu(
  count: number,
  {
    align = 'left',
    panelWidth = 264,
    gap,
  }: {
    align?: 'left' | 'right';
    panelWidth?: number;
    gap?: number;
  } = {},
) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const shellRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLButtonElement>(null);
  const { panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    anchorRef: shellRef,
    align,
    panelWidth,
    ...(gap == null ? {} : { gap }),
  });
  const [focusIndex, setFocusIndex] = useState(0);

  // Opened from the keyboard: land on the requested row once the menu exists.
  // The menu mounts a render after `open` (once it has a position), so keying
  // the effect on `open` alone focused nothing and left focus on the caret.
  // Opening with the mouse must not steal focus off the page.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const mounted = open && !!panelStyle;
  useEffect(() => {
    if (!mounted || !keyboardOpen) return;
    const rows = panelRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    rows?.[focusIndex]?.focus();
  }, [mounted, keyboardOpen, focusIndex, panelRef]);

  const onMenuBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (!open || shellRef.current?.contains(next) || panelRef.current?.contains(next)) return;
    close();
  };

  const openMenu = useCallback((index = 0, fromKeyboard = false) => {
    setFocusIndex(index);
    setKeyboardOpen(fromKeyboard);
    setOpen(true);
  }, []);

  const onMenuKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!count) return;
      const { key } = event;
      if (key === 'ArrowDown') {
        event.preventDefault();
        setKeyboardOpen(true);
        setFocusIndex((prev) => (prev + 1) % count);
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        setKeyboardOpen(true);
        setFocusIndex((prev) => (prev - 1 + count) % count);
      } else if (key === 'Home') {
        event.preventDefault();
        setKeyboardOpen(true);
        setFocusIndex(0);
      } else if (key === 'End') {
        event.preventDefault();
        setKeyboardOpen(true);
        setFocusIndex(count - 1);
      } else if (key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
        caretRef.current?.focus();
      } else if (key === 'Tab') {
        // A menu is a single stop: tabbing out of it dismisses rather than
        // walking the rows behind the header.
        close();
        caretRef.current?.focus();
      }
    },
    [close, count],
  );

  const onCaretKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        openMenu(0, true);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        openMenu(Math.max(0, count - 1), true);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (open) close();
        else openMenu(0, true);
      }
    },
    [close, count, open, openMenu],
  );

  return {
    open,
    close,
    openMenu,
    shellRef,
    caretRef,
    panelRef,
    panelStyle,
    focusIndex,
    onMenuBlur,
    onMenuKeyDown,
    onCaretKeyDown,
  };
}
