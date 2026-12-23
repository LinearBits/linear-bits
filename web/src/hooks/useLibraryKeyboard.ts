import { useEffect, useRef, type RefObject } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { isDojoDialogOpen } from '@/store/dojo/dojoDialogStore';

const ROW_SELECTOR = '[data-library-row]';
const ROW_LINK_SELECTOR = '[data-library-row-link]';

/** One row of the table's keyboard map, in the order the legend lists them. */
export const LIBRARY_SHORTCUTS: readonly { keys: readonly string[]; label: string }[] = [
  { keys: ['j', 'k'], label: 'Next / previous row' },
  { keys: ['↵'], label: 'Open the row' },
  { keys: ['g'], label: 'Play its Game Dojo' },
  { keys: ['s'], label: 'Save or unsave' },
  { keys: ['n', 'p'], label: 'Next / previous page' },
  { keys: ['r'], label: 'Pick a random problem' },
  { keys: ['/'], label: 'Search' },
];

export interface LibraryKeyboardActions {
  /** Move one page; false when there is no page that way. */
  onPageStep: (delta: 1 | -1) => boolean;
  onPickRandom: () => void;
}

function rowsIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(ROW_SELECTOR)];
}

function focusRow(row: HTMLElement | undefined): boolean {
  const link = row?.querySelector<HTMLElement>(ROW_LINK_SELECTOR);
  if (!row || !link) return false;
  link.focus({ preventScroll: true });
  row.scrollIntoView?.({ block: 'nearest' });
  return true;
}

/**
 * Surfaces that own their own letter and arrow keys while open. A dialog marked
 * `aria-modal="false"` (the cookie banner, mounted until answered) does not: it
 * owns only the keys pressed inside it.
 */
export const LIBRARY_OVERLAY_SELECTOR =
  '[role="dialog"]:not([aria-modal="false"]), [aria-modal="true"], [role="menu"]';
/** Composite widgets whose focused item handles its own keys (typeahead, roving focus). */
const COMPOSITE_SELECTOR =
  '[role="menu"], [role="menubar"], [role="listbox"], [role="tablist"], [role="tree"], [role="grid"], [role="radiogroup"]';

export function overlayOpen(
  target: EventTarget | null,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  // The dojo store answers before its lazy dialog has mounted any DOM.
  return (
    isDojoDialogOpen(runtime) ||
    document.querySelector(LIBRARY_OVERLAY_SELECTOR) !== null ||
    (target instanceof Element && target.closest('[role="dialog"]') !== null)
  );
}

function insideComposite(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(COMPOSITE_SELECTOR) !== null;
}

/**
 * Row-by-row keyboard control for the library table. Focus rides on each
 * row's title link, so the ring, the hover preview and Enter all come from
 * the link itself; everything here only decides WHICH row holds it.
 *
 * Keys fire only when nothing editable has focus and no dialog is open —
 * a Game Dojo opened from a row owns the keyboard until it closes.
 */
export function useLibraryKeyboard(
  rootRef: RefObject<HTMLElement | null>,
  actions: LibraryKeyboardActions,
  pageKey: string,
): void {
  const runtime = useAppRuntime();
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const pendingEdge = useRef<'first' | 'last' | null>(null);

  // A page step re-renders the rows; land on the new page's matching edge.
  useEffect(() => {
    const edge = pendingEdge.current;
    pendingEdge.current = null;
    const root = rootRef.current;
    if (!edge || !root) return;
    const rows = rowsIn(root);
    focusRow(edge === 'first' ? rows[0] : rows[rows.length - 1]);
  }, [pageKey, rootRef]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target) || insideComposite(event.target)) return;
      const root = rootRef.current;
      if (!root || overlayOpen(event.target, runtime)) return;
      const focused = document.activeElement;
      const currentRow =
        focused instanceof HTMLElement && root.contains(focused)
          ? focused.closest<HTMLElement>(ROW_SELECTOR)
          : null;

      const step = (delta: 1 | -1) => {
        const rows = rowsIn(root);
        if (rows.length === 0) return;
        if (!currentRow) {
          focusRow(delta === 1 ? rows[0] : rows[rows.length - 1]);
          return;
        }
        const next = rows[rows.indexOf(currentRow) + delta];
        if (next) {
          focusRow(next);
          return;
        }
        if (actionsRef.current.onPageStep(delta)) {
          pendingEdge.current = delta === 1 ? 'first' : 'last';
        }
      };

      switch (event.key) {
        case 'j':
        case 'k':
          event.preventDefault();
          step(event.key === 'j' ? 1 : -1);
          return;
        case 'ArrowDown':
        case 'ArrowUp':
          // Outside the table the arrows keep scrolling the page.
          if (!currentRow) return;
          event.preventDefault();
          step(event.key === 'ArrowDown' ? 1 : -1);
          return;
        case 'o':
        case 'g':
        case 's': {
          if (!currentRow || event.repeat) return;
          const selector =
            event.key === 'o'
              ? ROW_LINK_SELECTOR
              : event.key === 'g'
                ? '[data-library-game]'
                : '[data-library-save]';
          const target = currentRow.querySelector<HTMLElement>(selector);
          if (!target) return;
          event.preventDefault();
          target.click();
          return;
        }
        case 'n':
        case 'p':
          if (event.repeat) return;
          if (actionsRef.current.onPageStep(event.key === 'n' ? 1 : -1)) {
            event.preventDefault();
            if (currentRow) pendingEdge.current = 'first';
          }
          return;
        case 'r':
          if (event.repeat || event.shiftKey) return;
          event.preventDefault();
          actionsRef.current.onPickRandom();
          return;
        default:
          return;
      }
    };
    // On `document`, so a row's own `g` is claimed before the sidebar's `g` chords on `window`.
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [rootRef, runtime]);
}
