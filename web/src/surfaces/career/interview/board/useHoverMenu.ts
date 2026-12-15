/**
 * Hover-to-open for toolbar flyouts. A mouse opens a menu after a short dwell
 * and closes it a beat after leaving the trigger or the menu itself, so the
 * gap between them never drops it; a click pins the menu open until the next
 * click, Escape or an outside press. Touch and pen only use clicks.
 */
import {
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type PointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react';

const HOVER_OPEN_MS = 140;
const HOVER_CLOSE_MS = 260;

export interface HoverMenu<T extends string> {
  /** Click handler for a trigger: opens, or closes a click-pinned menu. */
  toggle: (id: T) => void;
  /** Close whatever is open (outside press, Escape, an item was picked). */
  close: () => void;
  /**
   * Keep a menu open as if it had been clicked open: one someone is typing
   * into must not close when the pointer drifts off it.
   */
  pin: (id: T) => void;
  /** Spread on the trigger and on the menu element itself. */
  hover: (
    id: T,
    enabled?: boolean,
  ) => {
    onPointerEnter: (event: PointerEvent) => void;
    onPointerLeave: (event: PointerEvent) => void;
  };
}

export function useHoverMenu<T extends string>(
  setOpen: Dispatch<SetStateAction<T | null>>,
): HoverMenu<T> {
  const openedBy = useRef<'hover' | 'click' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);

  return useMemo<HoverMenu<T>>(
    () => ({
      toggle: (id) => {
        clear();
        setOpen((open) => {
          if (open === id && openedBy.current === 'click') {
            openedBy.current = null;
            return null;
          }
          openedBy.current = 'click';
          return id;
        });
      },
      close: () => {
        clear();
        openedBy.current = null;
        setOpen(null);
      },
      pin: (id) => {
        clear();
        setOpen((open) => {
          if (open === id) openedBy.current = 'click';
          return open;
        });
      },
      hover: (id, enabled = true) => ({
        onPointerEnter: (event) => {
          if (!enabled || event.pointerType !== 'mouse') return;
          clear();
          timer.current = setTimeout(() => {
            setOpen((open) => {
              if (open === id) return open;
              openedBy.current = 'hover';
              return id;
            });
          }, HOVER_OPEN_MS);
        },
        onPointerLeave: (event) => {
          if (event.pointerType !== 'mouse') return;
          clear();
          timer.current = setTimeout(() => {
            setOpen((open) => {
              if (open !== id || openedBy.current === 'click') return open;
              openedBy.current = null;
              return null;
            });
          }, HOVER_CLOSE_MS);
        },
      }),
    }),
    [setOpen],
  );
}

/**
 * While a toolbar flyout is open, a press outside `root` or Escape closes it
 * (the Escape stops there, so it never also clears the board's selection).
 */
export function useHoverMenuDismiss(
  open: boolean,
  root: RefObject<HTMLElement | null>,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) return;
    const press = (event: globalThis.PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open, root, close]);
}
