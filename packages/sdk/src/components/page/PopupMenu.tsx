import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { chromeText, cn, focusRing, RADIUS_CTRL } from './base';
import { firstControl, useFocusRescue } from './focusRescue';

/**
 * A small popover anchored to a toolbar button (columns, export options).
 * Escape, or `close()` after an action, closes it and returns focus to the
 * button; a click outside, or focus moving out of it, closes it and leaves
 * focus where it went. An item that removes itself (a deleted saved view)
 * hands focus to the item now in its place. Page keys (`usePageKeys`) stand
 * still while it is open.
 */
export function PopupMenu({
  label,
  icon,
  text,
  children,
  align = 'end',
}: {
  /** Accessible name of the trigger. */
  readonly label: string;
  readonly icon: ReactNode;
  /** Visible trigger text; icon-only when omitted. */
  readonly text?: string | undefined;
  readonly children: (close: () => void) => ReactNode;
  readonly align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ offset: 0, maxHeight: 'none', above: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);
  const panelId = useId();
  useFocusRescue(panelRef, {
    rows: 'li',
    fallback: () => (panelRef.current ? firstControl(panelRef.current) : null) ?? buttonRef.current,
  });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const trigger = buttonRef.current;
    if (!panel || !trigger) return;
    if (focusOnOpen.current) {
      focusOnOpen.current = false;
      firstControl(panel)?.focus();
    }
    const measure = () => {
      const button = trigger.getBoundingClientRect();
      const width = panel.getBoundingClientRect().width;
      const end = button.right - width;
      const viewport = document.documentElement.clientWidth || window.innerWidth;
      const last = Math.max(8, viewport - width - 8);
      const preferred = align === 'start' ? button.left : end;
      const alternate = align === 'start' ? end : button.left;
      const left = preferred >= 8 && preferred <= last ? preferred : alternate;
      const height = window.visualViewport?.height ?? window.innerHeight;
      const top = window.visualViewport?.offsetTop ?? 0;
      const below = height + top - button.bottom - 12;
      const above = button.top - top - 12;
      const opensAbove = below < panel.scrollHeight && above > below;
      const maxHeight = `${Math.max(0, opensAbove ? above : below)}px`;
      const offset = Math.max(8, Math.min(left, last)) - button.left;
      setPosition((previous) =>
        previous.offset === offset &&
        previous.above === opensAbove &&
        previous.maxHeight === maxHeight
          ? previous
          : { offset, above: opensAbove, maxHeight },
      );
    };
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(panel);
    resize?.observe(trigger);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      resize?.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [open, align]);

  // The panel is about to go: focus inside it (or already lost) returns to the trigger.
  const close = () => {
    const active = document.activeElement;
    if (!active || active === document.body || panelRef.current?.contains(active)) {
      buttonRef.current?.focus();
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const active = document.activeElement;
      if (active && active !== document.body && !rootRef.current?.contains(active)) {
        setOpen(false);
        return;
      }
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (open && next instanceof Node && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        aria-label={text ? undefined : label}
        title={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          const panel = panelRef.current;
          if (panel) {
            firstControl(panel)?.focus();
            return;
          }
          focusOnOpen.current = true;
          setOpen(true);
        }}
        className={cn(
          chromeText.xs,
          focusRing,
          RADIUS_CTRL,
          'inline-flex h-8 max-w-40 items-center gap-1.5 border border-edge bg-panel px-2 font-medium text-ink2 hover:border-edge2 hover:text-ink [&>svg]:shrink-0',
          open && 'border-[var(--eh-line)] bg-[var(--eh-soft)] text-ink',
        )}
      >
        {icon}
        {text && <span className="truncate">{text}</span>}
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="group"
          aria-label={label}
          data-erp-popup=""
          className={cn(
            'absolute z-30 w-max min-w-[min(13rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-[var(--radius)] border border-edge bg-panel p-1.5 shadow-xl',
            position.above ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
          style={{ left: position.offset, maxHeight: position.maxHeight }}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}
