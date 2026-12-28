import { useEffect, useId, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';

/** What a list says about one record; the hook adds identity, position and J/K. */
export type DetailRowSpec = Omit<
  AdminDetailSpec,
  'key' | 'owner' | 'position' | 'onPrevious' | 'onNext'
>;

/** Clicks on these inside a row keep their own behaviour instead of opening the row. */
const INTERACTIVE =
  'a,button,input,select,textarea,label,summary,[role="menuitem"],[role="switch"]';

/**
 * The details sidebar for a list that is not an `AdminTable` — a hand-built
 * report `<table>`, a card list, a list of chips. It keeps the table's contract:
 * a row opens on click or Enter/Space, a control inside the row keeps its own
 * click, J/K walk the list, the open row is highlighted, a refetch re-renders
 * the open record (and closes it once the row is gone), and the list closes its
 * record when it unmounts.
 *
 * `rows` must be referentially stable between renders (state or memo): a new
 * array is how the hook learns the records changed. `refreshKey` covers
 * anything else the spec reads (a busy flag, a typed reason). Outside a details
 * host (tests, modals) `enabled` is false and the props add nothing.
 */
export function useDetailRows<Row>({
  rows,
  keyOf,
  build,
  refreshKey,
}: {
  rows: readonly Row[];
  keyOf: (row: Row) => string;
  build: (row: Row) => DetailRowSpec;
  refreshKey?: unknown;
}) {
  const host = useAdminDetail();
  const owner = useId();
  const openKey = host?.spec?.owner === owner ? host.spec.key : null;
  // An inline `keyOf` is a new function every render; keyed on it, the refresh
  // effect below would reopen the record on every render.
  const keyOfRef = useRef(keyOf);
  keyOfRef.current = keyOf;

  const open = (index: number) => {
    const row = rows[index];
    if (row === undefined || !host) return;
    host.open({
      ...build(row),
      key: keyOf(row),
      owner,
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openRef.current(index + 1) : undefined,
    });
  };
  const openRef = useRef(open);
  openRef.current = open;

  const hostRef = useRef(host);
  hostRef.current = host;

  useEffect(() => {
    if (!openKey) return;
    const index = rows.findIndex((row) => keyOfRef.current(row) === openKey);
    if (index >= 0) openRef.current(index);
    else hostRef.current?.close();
  }, [rows, openKey, refreshKey]);

  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === owner) current.close();
    },
    [owner],
  );

  const handlers = (index: number) => ({
    tabIndex: 0,
    onClick: (event: MouseEvent<HTMLElement>) => {
      // A portalled popover inside the row still bubbles its clicks here.
      if (!event.currentTarget.contains(event.target as Node)) return;
      if (
        event.target !== event.currentTarget &&
        (event.target as HTMLElement).closest(INTERACTIVE)
      ) {
        return;
      }
      openRef.current(index);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openRef.current(index);
    },
  });

  const isOpen = (index: number) => {
    const row = rows[index];
    return row !== undefined && openKey === keyOf(row);
  };

  /** Props for a table row or list item, with the open/hover/focus styling. */
  const rowProps = (index: number, className?: string) => {
    if (!host) return { className };
    const active = isOpen(index);
    return {
      ...handlers(index),
      'aria-selected': active,
      'data-detail-open': active ? 'true' : undefined,
      className: cn(
        className,
        'cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
        active
          ? 'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
          : 'hover:bg-[color:color-mix(in_srgb,var(--surface-2)_55%,transparent)]',
      ),
    };
  };

  /** Props for a card that styles itself (see `recordCardClass`). */
  const cardProps = (index: number) => {
    if (!host) return {};
    return {
      ...handlers(index),
      'aria-current': isOpen(index) ? ('true' as const) : undefined,
    };
  };

  /** Opens a row from a control of its own (a card's Details button). */
  const openRow = (row: Row) => {
    const key = keyOf(row);
    const index = rows.findIndex((candidate) => keyOf(candidate) === key);
    if (index >= 0) open(index);
  };

  return { enabled: host !== null, openKey, open, openRow, rowProps, cardProps };
}

/** Classes for a card that opens the sidebar: pointer, focus ring, open state. */
export function recordCardClass(enabled: boolean, open: boolean): string {
  return cn(
    enabled &&
      'cursor-pointer outline-none transition focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
    open &&
      'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]',
  );
}
