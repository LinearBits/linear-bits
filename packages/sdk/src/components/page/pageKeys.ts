import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';

/** Keys typed into a field or a dialog are the field's, not the page's. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"],[role="alertdialog"]') !== null
  );
}

/**
 * A modal sheet or dialog is open: an `[aria-modal="true"]` element or a
 * native `<dialog>` opened with `showModal()`. Keys pressed while focus has
 * dropped to the page body still belong to it, never to the page behind it.
 */
export function isBehindModal(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.querySelector('[aria-modal="true"]') !== null) return true;
  return Array.from(document.querySelectorAll('dialog[open]')).some(isModalDialog);
}

function isModalDialog(dialog: Element): boolean {
  try {
    return dialog.matches(':modal');
  } catch {
    return true;
  }
}

/** A toolbar popup (`PopupMenu`) is open; it marks its panel `data-erp-popup`. */
export function isPopupOpen(): boolean {
  return typeof document !== 'undefined' && document.querySelector('[data-erp-popup]') !== null;
}

const CONTROL =
  'button,a[href],summary,[role="button"],[role="link"],[role="menuitem"],[role="option"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"]';

/** Enter and Space on a focused control activate that control. */
function isControlActivation(event: KeyboardEvent): boolean {
  return (
    (event.key === 'Enter' || event.key === ' ') &&
    event.target instanceof HTMLElement &&
    event.target.closest(CONTROL) !== null
  );
}

type PageKeyRun = () => void | false;

interface PageShortcut {
  /** The `event.key` it answers to. */
  readonly key: string;
  readonly label: string;
}

const NO_SHORTCUTS: readonly PageShortcut[] = [];
const shortcutSets = new Map<object, readonly PageShortcut[]>();
const shortcutListeners = new Set<() => void>();
let shortcutList = NO_SHORTCUTS;

function publishShortcuts(): void {
  const seen = new Set<string>();
  shortcutList = [...shortcutSets.values()].flat().filter((item) => {
    const id = `${item.key}\u0000${item.label}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  for (const listener of [...shortcutListeners]) listener();
}

function subscribeShortcuts(listener: () => void): () => void {
  shortcutListeners.add(listener);
  return () => {
    shortcutListeners.delete(listener);
  };
}

/** The labelled keys of the pages on screen (`usePageKeys` with `{ run, label }`), for the `?` sheet. */
export function usePageShortcuts(): readonly PageShortcut[] {
  return useSyncExternalStore(
    subscribeShortcuts,
    () => shortcutList,
    () => NO_SHORTCUTS,
  );
}

/**
 * Page-level single-key shortcuts (`/` search, `j`/`k` move…). The handler
 * map is read on each key, so it may close over fresh state. Keys are matched
 * by `event.key`, so `n` and `N` differ. Shortcuts never fire while typing,
 * inside or behind a dialog (even with focus on the page body), while a
 * toolbar menu is open, with a modifier held, or when `enabled` is false;
 * Enter and Space on a focused button or link stay that control's. A handler
 * that returns `false` leaves the key alone (not prevented) for whoever else
 * listens. Give a key as `{ run, label }` to list it in the `?` shortcuts
 * sheet while the page is open and the keys are enabled.
 */
export function usePageKeys(
  handlers: Readonly<
    Record<string, PageKeyRun | { readonly run: PageKeyRun; readonly label: string }>
  >,
  enabled = true,
): void {
  const ref = useRef(handlers);
  ref.current = handlers;
  const labelled = Object.entries(handlers).flatMap(([key, entry]) =>
    typeof entry === 'function' ? [] : [{ key, label: entry.label }],
  );
  const signature = labelled.map(({ key, label }) => `${key}\u0000${label}`).join('\u0001');
  const listed = useRef(labelled);
  listed.current = labelled;
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target) || isControlActivation(event)) return;
      if (isBehindModal() || isPopupOpen()) return;
      const entry = ref.current[event.key];
      const run = typeof entry === 'function' ? entry : entry?.run;
      if (run && run() !== false) event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
  useEffect(() => {
    if (!enabled || signature === '') return undefined;
    const token = {};
    shortcutSets.set(token, listed.current);
    publishShortcuts();
    return () => {
      shortcutSets.delete(token);
      publishShortcuts();
    };
  }, [enabled, signature]);
}

/** `/` focuses the page's search box. */
export function useSlashFocus(input: RefObject<HTMLInputElement | null>): void {
  usePageKeys({ '/': () => input.current?.focus() });
}

/**
 * A keyboard cursor over a master list: `j` moves down, `k` moves up (both
 * start at the first row), and `Enter` opens the row under the cursor; the
 * `?` sheet lists them as "Next row", "Previous row", and "Open row". Pass
 * `activeKey` to `DataTable`; a custom row spreads `rowProps(key)`, which
 * marks it `data-active` and scrolls it into view when the cursor reaches it.
 * `keyOf` gets the row's index too. The cursor drops when its row leaves the
 * list.
 */
export function useListCursor<T>(
  items: readonly T[],
  keyOf: (item: T, index: number) => string,
  opts: {
    readonly onOpen?: ((item: T) => void) | undefined;
    readonly enabled?: boolean | undefined;
  } = {},
): {
  readonly activeKey: string | null;
  readonly setActiveKey: (key: string | null) => void;
  readonly rowProps: (key: string) => {
    readonly 'data-active': 'true' | undefined;
    readonly ref: ((row: HTMLElement | null) => void) | undefined;
  };
} {
  const [stored, setActiveKey] = useState<string | null>(null);
  const keys = items.map((item, index) => keyOf(item, index));
  const index = stored === null ? -1 : keys.indexOf(stored);
  const activeKey = index === -1 ? null : stored;
  useEffect(() => {
    if (stored !== null && activeKey === null) setActiveKey(null);
  }, [stored, activeKey]);
  const activeRow = useRef<HTMLElement | null>(null);
  const holdActiveRow = useCallback((row: HTMLElement | null) => {
    activeRow.current = row;
  }, []);
  useEffect(() => {
    if (activeKey !== null) activeRow.current?.scrollIntoView?.({ block: 'nearest' });
  }, [activeKey]);
  const move = (step: number) => {
    if (keys.length === 0) return;
    const next = index === -1 ? 0 : Math.min(keys.length - 1, Math.max(0, index + step));
    setActiveKey(keys[next] ?? null);
  };
  const { onOpen } = opts;
  const current = index === -1 ? undefined : items[index];
  usePageKeys(
    {
      j: { run: () => move(1), label: 'Next row' },
      k: { run: () => move(-1), label: 'Previous row' },
      ...(onOpen
        ? {
            Enter: {
              run: () => (current === undefined ? false : onOpen(current)),
              label: 'Open row',
            },
          }
        : {}),
    },
    opts.enabled ?? true,
  );
  const rowProps = (key: string) =>
    key === activeKey
      ? { 'data-active': 'true' as const, ref: holdActiveRow }
      : { 'data-active': undefined, ref: undefined };
  return { activeKey, setActiveKey, rowProps };
}
