import {
  useCallback,
  useEffect,
  useId,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { useAnchoredPopover, type AnchoredPopoverAlign } from './useAnchoredPopover';

const MENU_ITEMS = '[role^="menuitem"]:not([disabled])';
const TAB_STOPS = 'input:not([disabled]), button:not([disabled]), a[href]';

/**
 * Open state for a trigger and its panel: outside press and Escape close it, and
 * every close that came from the keyboard or a choice puts focus back on the trigger.
 */
export function usePopoverMenu({
  align = 'left',
  width,
}: {
  readonly align?: AnchoredPopoverAlign | undefined;
  readonly width: number;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const dismiss = useCallback(() => setOpen(false), []);
  const { anchorRef, panelRef, panelStyle } = useAnchoredPopover(open, dismiss, align, width);
  const close = useCallback(() => {
    setOpen(false);
    anchorRef.current?.focus();
  }, [anchorRef]);
  return {
    open,
    close,
    toggle: () => setOpen((value) => !value),
    anchorRef,
    panelRef,
    panelId,
    panelStyle,
  };
}

type PopoverMenuState = ReturnType<typeof usePopoverMenu>;

/**
 * The portalled surface of `usePopoverMenu`; `role="menu"` adds arrow-key movement.
 * It sits at the end of the body, so tabbing out closes it and continues from the trigger.
 */
export function PopoverMenuPanel({
  menu,
  role,
  className,
  children,
  ...props
}: Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'id' | 'style'> & {
  readonly menu: PopoverMenuState;
  readonly role: 'menu' | 'dialog';
  readonly children: ReactNode;
}) {
  const { open, panelRef, panelStyle, panelId, close } = menu;
  const placed = open && panelStyle !== undefined;
  useFocusOnOpen(panelRef, placed, role === 'menu' ? MENU_ITEMS : 'input, button');
  if (!placed) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'Tab') {
      const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(TAB_STOPS)];
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (role === 'menu' || document.activeElement === edge) {
        // Forward Tab goes on from the trigger; Shift+Tab lands on it.
        if (event.shiftKey) event.preventDefault();
        close();
      }
      return;
    }
    if (role !== 'menu') return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(MENU_ITEMS)];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'ArrowDown'
        ? (at + 1) % items.length
        : event.key === 'ArrowUp'
          ? (at - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : -1;
    if (next < 0 || !items.length) return;
    event.preventDefault();
    items[next]?.focus();
  };

  return createPortal(
    <div
      {...props}
      ref={panelRef}
      id={panelId}
      role={role}
      tabIndex={-1}
      style={panelStyle}
      onKeyDown={onKeyDown}
      className={cn(
        'fixed z-[var(--z-popover,400)] flex flex-col overflow-y-auto rounded-[var(--card-radius,var(--radius))] bg-overlay text-ink shadow-floating-panel outline-none',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}

function useFocusOnOpen(
  panelRef: RefObject<HTMLDivElement | null>,
  placed: boolean,
  selector: string,
) {
  useEffect(() => {
    if (!placed) return;
    const panel = panelRef.current;
    const first =
      panel?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      panel?.querySelector<HTMLElement>(selector);
    first?.focus({ preventScroll: true });
  }, [placed, panelRef, selector]);
}

export const popoverMenuItemClass = (active = false) =>
  cn(
    'flex min-h-8 w-full items-center gap-2 rounded-[max(0px,calc(var(--radius)-2px))] px-2.5 py-1 text-start text-xs text-ink2 outline-none transition-colors hover:bg-surface-200 hover:text-ink focus-visible:bg-surface-200 focus-visible:text-ink motion-reduce:transition-none pointer-coarse:min-h-11',
    active && 'bg-surface-200 font-medium text-ink',
  );
