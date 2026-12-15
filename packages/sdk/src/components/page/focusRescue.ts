import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { FOCUSABLE_SELECTOR } from './base';

/** Where focus should land: an element, a ref to one, or a function that finds one. */
export type FocusTarget =
  | HTMLElement
  | null
  | undefined
  | RefObject<HTMLElement | null>
  | (() => HTMLElement | null | undefined);

const DIALOG = '[role="dialog"],[role="alertdialog"],[aria-modal="true"]';
const CONTROL = FOCUSABLE_SELECTOR;
const ROW = '[data-row-key]';

/** A heading's own control: a section's fold button, or a focusable heading. */
export const HEADING_CONTROL =
  'h1 button,h2 button,h3 button,h4 button,h1[tabindex],h2[tabindex],h3[tabindex],h4[tabindex]';

/** Focus fell to the page body, or stayed on a node that left the page. */
export function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || !active.isConnected;
}

const LANDING = 'data-erp-landing';

/**
 * Focuses `element`. One that is no control of its own (a `tabIndex={-1}`
 * heading, list, or empty state) is marked `data-erp-landing` until focus
 * moves elsewhere, so erp.css draws a focus ring on it even under
 * `outline-none`. A blur that leaves it the active element (the window losing
 * focus) keeps the mark, so the ring is back when the window is.
 */
export function focusLanding(element: HTMLElement, options?: FocusOptions): void {
  element.focus(options);
  if (document.activeElement !== element || element.matches(CONTROL)) return;
  element.setAttribute(LANDING, '');
  const settle = () => {
    queueMicrotask(() => {
      if (document.activeElement === element && element.isConnected) {
        element.addEventListener('blur', settle, { once: true });
      } else {
        element.removeAttribute(LANDING);
      }
    });
  };
  element.addEventListener('blur', settle, { once: true });
}

function resolve(target: FocusTarget): HTMLElement | null {
  if (typeof target === 'function') return target() ?? null;
  if (target === null || target === undefined || target instanceof HTMLElement) {
    return target ?? null;
  }
  return target.current;
}

/**
 * Focuses `target` only when focus was lost (on `<body>` or a removed node),
 * so a control the viewer has since chosen keeps it. Returns whether it moved
 * focus. For an effect that runs after an action removed its own control.
 * `options` go to `focus()` (`{ preventScroll: true }` for a rail that keeps
 * its scroll position). A target that is no control of its own still shows a
 * focus ring (`focusLanding`).
 */
export function rescueFocus(target: FocusTarget, options?: FocusOptions): boolean {
  if (!focusLost()) return false;
  const element = resolve(target);
  if (!element?.isConnected) return false;
  focusLanding(element, options);
  return document.activeElement === element;
}

/** The first enabled control in `root` that is not a table's column header (a sort button). */
export function firstControl(root: ParentNode): HTMLElement | null {
  for (const control of root.querySelectorAll<HTMLElement>(CONTROL)) {
    if (!control.closest('thead,[role="columnheader"]')) return control;
  }
  return null;
}

export interface FocusRescueOptions {
  /** One row of the list inside the container. Default `[data-row-key]`, as `DataTable` rows carry. */
  readonly rows?: string | undefined;
  /** What takes focus in a row that is not focusable itself. Default its first enabled control. */
  readonly control?: string | undefined;
  /**
   * Where focus goes when no row is left (the list heading, the empty state's
   * action). Default the container's first control outside a table header,
   * else the container when it has a `tabindex`.
   */
  readonly fallback?: FocusTarget;
}

interface Watch {
  /** The control that held focus (or ran the armed action). */
  readonly control: Element | null;
  /** Its row in the container: the key (`data-row-key`) and position. */
  readonly row: { readonly key: string | null; readonly index: number } | null;
  readonly armed: boolean;
  readonly target: FocusTarget;
}

function rowOf(
  root: HTMLElement | null,
  node: Element,
  rows: string,
): { readonly key: string | null; readonly index: number } | null {
  const row = root ? node.closest(rows) : null;
  if (!root || !row || !root.contains(row)) return null;
  return {
    key: row.getAttribute('data-row-key'),
    index: [...root.querySelectorAll(rows)].indexOf(row),
  };
}

function disabled(control: Element): boolean {
  return control.matches(':disabled');
}

/** `node` sits in a dialog that does not hold the container (a confirm opened over the list). */
function outerDialog(node: Element, container: HTMLElement | null): boolean {
  const dialog = node.closest(DIALOG);
  return dialog !== null && !dialog.contains(container);
}

/**
 * Keeps keyboard focus in a list when the row or control that held it goes
 * away (a delete, a revoke, a card moved to another column, a lifecycle step
 * whose button no longer applies). Attach `containerRef` to the list or the
 * section around it.
 *
 * Without any call it follows focus inside the container; when the focused
 * control leaves the page and focus has fallen to `<body>` (or a removed
 * node), focus moves to the same row if it is still there (its first control),
 * else the row now in its place (or the last row), else `fallback`. Focus the
 * viewer has moved elsewhere (another control, a click on the page) is never
 * taken; a dialog in between (a confirm) is waited out. The container may
 * itself sit inside a sheet or dialog: only a dialog outside it is waited out.
 *
 * The returned `arm(target?)` covers an action whose control sits outside the
 * list, or stays but turns disabled (a Remit button once nothing is owed):
 * call it once the action succeeds; when focus next falls to `<body>` with
 * that control gone or disabled, or stays on it once disabled (as Firefox
 * keeps it), focus moves to `target`, or by the rule above. A landing that is
 * no control of its own (a `tabIndex={-1}` list or heading) still shows a
 * focus ring (`focusLanding`).
 *
 * Checked after every render of the calling component and whenever nodes
 * leave the container or a control in it turns disabled.
 */
export function useFocusRescue(
  containerRef: RefObject<HTMLElement | null>,
  options: FocusRescueOptions = {},
): (target?: FocusTarget) => void {
  const watch = useRef<Watch | null>(null);
  const lastOutside = useRef<Element | null>(null);
  const settings = useRef(options);
  settings.current = options;
  const observer = useRef<{ readonly mo: MutationObserver; root: HTMLElement | null } | null>(null);

  const land = useCallback(
    (seen: Watch) => {
      const root = containerRef.current;
      const { rows = ROW, control = CONTROL, fallback } = settings.current;
      const inRow = (): HTMLElement | null => {
        if (!root || !seen.row) return null;
        const list = [...root.querySelectorAll<HTMLElement>(rows)];
        const same =
          seen.row.key === null
            ? undefined
            : list.find((row) => row.getAttribute('data-row-key') === seen.row?.key);
        const row = same ?? list[Math.min(seen.row.index, list.length - 1)];
        if (!row) return null;
        if (row.tabIndex >= 0) return row;
        return row.querySelector<HTMLElement>(control);
      };
      const fallbackOf = (): HTMLElement | null => {
        if (!root?.isConnected) return null;
        return firstControl(root) ?? (root.hasAttribute('tabindex') ? root : null);
      };
      const destination = resolve(seen.target) ?? inRow() ?? resolve(fallback) ?? fallbackOf();
      if (destination) focusLanding(destination);
    },
    [containerRef],
  );

  const check = useCallback(() => {
    const seen = watch.current;
    if (!seen) return;
    const control = seen.control;
    // Firefox keeps focus on a control that turned disabled; an armed one is stranded there.
    const stranded = seen.armed && control !== null && control === document.activeElement;
    if (!focusLost() && !(stranded && disabled(control))) {
      const active = document.activeElement;
      if (control?.isConnected || (active && outerDialog(active, containerRef.current))) return;
      if (control) watch.current = null;
      return;
    }
    if (control?.isConnected && !(seen.armed && disabled(control))) return;
    watch.current = null;
    land(seen);
  }, [land, containerRef]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const node = event.target;
      if (!(node instanceof Element) || outerDialog(node, containerRef.current)) return;
      const current = watch.current;
      if (current && node === current.control) return;
      const root = containerRef.current;
      if (root?.contains(node)) {
        const rows = settings.current.rows ?? ROW;
        watch.current = { control: node, row: rowOf(root, node, rows), armed: false, target: null };
        return;
      }
      lastOutside.current = node;
      watch.current = null;
    };
    const onPointerDown = (event: PointerEvent) => {
      const node = event.target;
      const root = containerRef.current;
      if (!(node instanceof Element) || outerDialog(node, root)) return;
      const control = node.closest(CONTROL);
      if (control && root?.contains(control)) return;
      if (control) lastOutside.current = control;
      watch.current = null;
    };
    const mo = new MutationObserver(check);
    observer.current = { mo, root: null };
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      mo.disconnect();
      observer.current = null;
    };
  }, [containerRef, check]);

  useEffect(() => {
    const watching = observer.current;
    const root = containerRef.current;
    if (watching && watching.root !== root) {
      watching.mo.disconnect();
      if (root) {
        watching.mo.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['disabled'],
        });
      }
      watching.root = root;
    }
    check();
  });

  return useCallback(
    (target?: FocusTarget) => {
      const active = document.activeElement;
      const live =
        active &&
        active !== document.body &&
        active.isConnected &&
        !outerDialog(active, containerRef.current)
          ? active
          : null;
      const control = live ?? watch.current?.control ?? lastOutside.current;
      const rows = settings.current.rows ?? ROW;
      watch.current = {
        control,
        row: control ? rowOf(containerRef.current, control, rows) : null,
        armed: true,
        target,
      };
    },
    [containerRef],
  );
}
