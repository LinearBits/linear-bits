import type { KeyboardEvent } from 'react';

const ITEMS = '[role="menuitem"]:not([disabled])';

/** The first item of a menu, for focusing it when the menu opens. */
export function firstMenuItem(menu: HTMLElement | null): HTMLElement | null {
  return menu?.querySelector<HTMLElement>(ITEMS) ?? null;
}

/**
 * Arrow keys, Home, and End move focus among a menu's items. A text field in
 * the menu keeps Home and End for its caret.
 */
export function onMenuArrowKeys(event: KeyboardEvent<HTMLElement>): void {
  const { key } = event;
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return;
  if ((key === 'Home' || key === 'End') && event.target instanceof HTMLInputElement) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(ITEMS));
  if (items.length === 0) return;
  event.preventDefault();
  const at = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? last
        : key === 'ArrowDown'
          ? at === -1 || at === last
            ? 0
            : at + 1
          : at <= 0
            ? last
            : at - 1;
  items[next]?.focus();
}
