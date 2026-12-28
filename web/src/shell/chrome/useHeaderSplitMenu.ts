import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';

const HOVER_OPEN_DELAY_MS = 80;
const HOVER_CLOSE_DELAY_MS = 150;
const HEADER_SPLIT_MENU_OPEN_EVENT = 'linearbits:header-split-menu-open';

export function useHeaderSplitMenu(
  count: number,
  {
    align = 'left',
    panelWidth = 264,
    gap,
    expandOnHover = true,
  }: {
    align?: 'left' | 'right';
    panelWidth?: number;
    gap?: number;
    expandOnHover?: boolean;
  } = {},
) {
  const [open, setOpen] = useState(false);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const close = useCallback(() => {
    clearTimers();
    openedByHoverRef.current = false;
    setOpen(false);
  }, [clearTimers]);

  // Closes any other header menu on screen; a menu opens sooner than a hovered-off one closes.
  useLayoutEffect(() => {
    if (!open) return undefined;
    window.dispatchEvent(new CustomEvent(HEADER_SPLIT_MENU_OPEN_EVENT, { detail: close }));
    const handleOtherOpen = (event: Event) => {
      if ((event as CustomEvent<() => void>).detail !== close) close();
    };
    window.addEventListener(HEADER_SPLIT_MENU_OPEN_EVENT, handleOtherOpen);
    return () => {
      window.removeEventListener(HEADER_SPLIT_MENU_OPEN_EVENT, handleOtherOpen);
    };
  }, [close, open]);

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

  const openMenu = useCallback(
    (index = 0, fromKeyboard = false) => {
      clearTimers();
      openedByHoverRef.current = false;
      setFocusIndex(index);
      setKeyboardOpen(fromKeyboard);
      setOpen(true);
    },
    [clearTimers],
  );

  const onCaretClick = useCallback(() => {
    clearTimers();
    if (open) {
      if (openedByHoverRef.current) {
        openedByHoverRef.current = false;
        return;
      }
      close();
      return;
    }
    openMenu(0, false);
  }, [clearTimers, close, open, openMenu]);

  const onHoverEnter = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (!expandOnHover || !count || event.pointerType === 'touch') return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (open || openTimerRef.current !== null) return;
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        openedByHoverRef.current = true;
        setFocusIndex(0);
        setKeyboardOpen(false);
        setOpen(true);
      }, HOVER_OPEN_DELAY_MS);
    },
    [count, expandOnHover, open],
  );

  const onHoverLeave = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (!expandOnHover || event.pointerType === 'touch') return;
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (!openedByHoverRef.current) return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        openedByHoverRef.current = false;
        setOpen(false);
      }, HOVER_CLOSE_DELAY_MS);
    },
    [expandOnHover],
  );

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
    onCaretClick,
    onHoverEnter,
    onHoverLeave,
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
