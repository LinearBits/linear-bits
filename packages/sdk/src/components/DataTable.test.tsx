/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable, type DataTableColumn, type SortValue } from './DataTable';

interface Row {
  readonly id: string;
  readonly name: string;
}

const rows: readonly Row[] = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'A very long room name that should wrap onto a second line' },
];

const columns: readonly DataTableColumn<Row>[] = [
  { key: 'id', header: 'Code', render: (row) => row.id, sortable: true },
  { key: 'name', header: 'Name', render: (row) => row.name, wrap: true },
];

function table(extra: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  return (
    <DataTable<Row>
      label="Rooms"
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      empty={{ title: 'No rooms' }}
      {...extra}
    />
  );
}

afterEach(cleanup);

describe('DataTable cells', () => {
  it('styles a column header and its own cells across sorting and selection controls', () => {
    const { getByRole, getByText, container } = render(
      table({
        columns: [{ ...columns[0]!, className: 'text-center' }, columns[1]!],
        onSort: vi.fn(),
        selection: { selected: new Set(), onToggle: vi.fn(), onToggleAll: vi.fn() },
      }),
    );
    expect(getByRole('columnheader', { name: 'Code' }).className).toContain('text-center');
    expect(getByText('a').className).toContain('text-center');
    expect(getByText('b').className).toContain('text-center');
    expect(container.querySelectorAll('th.text-center, td.text-center')).toHaveLength(3);
  });

  it('never cuts row buttons short, but keeps long text to one line', () => {
    const { getByRole, getByText } = render(
      table({
        columns: [
          { key: 'name', header: 'Name', render: (row) => row.name },
          {
            key: 'actions',
            header: 'Actions',
            headerHidden: true,
            render: (row) => (
              <button tabIndex={0} type="button">
                Request approval of {row.id}
              </button>
            ),
          },
        ],
      }),
    );
    const cell = getByRole('button', { name: 'Request approval of a' }).closest('td');
    expect(cell?.className).toContain('whitespace-nowrap');
    expect(cell?.className).not.toMatch(/truncate|max-w-/);
    expect(getByText('Alpha').closest('td')?.className).toContain('truncate');
  });
});

describe('DataTable sort', () => {
  it('cycles ascending and descending by default', () => {
    const onSort = vi.fn<(next: SortValue) => void>();
    const { getByRole, rerender } = render(table({ onSort }));
    fireEvent.click(getByRole('button', { name: 'Code' }));
    expect(onSort).toHaveBeenLastCalledWith('id');
    rerender(table({ onSort, sort: 'id' }));
    fireEvent.click(getByRole('button', { name: 'Code' }));
    expect(onSort).toHaveBeenLastCalledWith('-id');
    rerender(table({ onSort, sort: '-id' }));
    fireEvent.click(getByRole('button', { name: 'Code' }));
    expect(onSort).toHaveBeenLastCalledWith('id');
  });

  it('clears the sort on the third click with sortClearable', () => {
    const onSort = vi.fn<(next: SortValue) => void>();
    const { getByRole } = render(table({ onSort, sort: '-id', sortClearable: true }));
    fireEvent.click(getByRole('button', { name: 'Code' }));
    expect(onSort).toHaveBeenLastCalledWith(undefined);
  });
});

describe('DataTable column wrap', () => {
  it('keeps display labels with their cells and leaves hidden action labels to the header', () => {
    const { getByText } = render(
      table({
        columns: [
          ...columns,
          {
            key: 'action',
            header: 'Actions',
            headerHidden: true,
            render: (row) => 'Edit ' + row.name,
          },
        ],
      }),
    );
    expect(getByText('a').closest('td')?.dataset['fieldLabel']).toBe('Code');
    expect(getByText('Alpha').closest('td')?.dataset['fieldLabel']).toBe('Name');
    expect(getByText('Edit Alpha').closest('td')?.hasAttribute('data-field-label')).toBe(false);
  });

  it('truncates by default and wraps a column that asks to', () => {
    const { getByText } = render(table());
    const code = getByText('a').closest('td');
    const name = getByText('Alpha').closest('td');
    expect(code?.className).toContain('truncate');
    expect(name?.className).toContain('whitespace-normal');
    expect(name?.className).not.toContain('truncate');
  });
});

describe('DataTable scroll region', () => {
  let overflow = false;
  beforeEach(() => {
    overflow = false;
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() =>
      overflow ? 800 : 300,
    );
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 300);
  });
  afterEach(() => vi.restoreAllMocks());

  it('is not a tab stop while it fits', () => {
    const { getByRole } = render(table());
    const scroller = getByRole('table', { name: 'Rooms' }).parentElement!;
    expect(scroller.hasAttribute('tabindex')).toBe(false);
    expect(scroller.hasAttribute('role')).toBe(false);
  });

  it('becomes a labelled, focusable region when it overflows with nothing focusable inside', () => {
    overflow = true;
    const { getByRole } = render(table());
    const region = getByRole('region', { name: 'Rooms' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.contains(getByRole('table', { name: 'Rooms' }))).toBe(true);
  });

  it('still provides a keyboard scroll stop when wide rows contain controls', () => {
    overflow = true;
    const { getByRole } = render(table({ onRowActivate: () => undefined }));
    expect(getByRole('region', { name: 'Rooms' }).getAttribute('tabindex')).toBe('0');
  });
});

describe('DataTable hideable columns & empty SVG', () => {
  afterEach(() => {
    localStorage.removeItem('lb:dt-cols:test-rooms');
    localStorage.removeItem('lb:dt-cols:test-invoices');
    localStorage.removeItem('lb:dt-cols:test-customers');
  });

  it('lets users toggle column visibility, persists hidden columns, and dismisses on Escape', () => {
    const { getByRole, getByLabelText, queryByRole, queryByText } = render(
      table({ hideableColumns: true, persistKey: 'test-rooms' }),
    );
    const trigger = getByRole('button', { name: 'Show or hide columns' });
    fireEvent.click(trigger);
    expect(getByRole('dialog', { name: 'Visible columns' })).toBeTruthy();
    fireEvent.click(getByLabelText('Name'));
    expect(queryByText('Alpha')).toBeNull();
    expect(localStorage.getItem('lb:dt-cols:test-rooms')).toBe('["name"]');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(queryByRole('dialog', { name: 'Visible columns' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('isolates hiddenCols across persistKey switches without leaking or overwriting localStorage', () => {
    const threeCols: readonly DataTableColumn<Row>[] = [
      ...columns,
      { key: 'extra', header: 'Extra', render: (row) => `x-${row.id}` },
    ];
    localStorage.setItem('lb:dt-cols:test-invoices', '["name"]');

    const { getByRole, getByLabelText, queryByRole, queryByText, rerender } = render(
      table({ columns: threeCols, hideableColumns: true, persistKey: 'test-invoices' }),
    );
    expect(queryByText('Alpha')).toBeNull();

    // Open the picker on test-invoices, then switch persistKey to test-customers.
    fireEvent.click(getByRole('button', { name: 'Show or hide columns' }));
    expect(getByRole('dialog', { name: 'Visible columns' })).toBeTruthy();

    rerender(table({ columns: threeCols, hideableColumns: true, persistKey: 'test-customers' }));
    // Picker closed, Name column restored, and test-customers storage has not been polluted.
    expect(queryByRole('dialog', { name: 'Visible columns' })).toBeNull();
    expect(queryByText('Alpha')).toBeTruthy();
    expect(localStorage.getItem('lb:dt-cols:test-customers')).toBeNull();

    // Toggling Extra on test-customers writes only ["extra"], not ["name","extra"].
    fireEvent.click(getByRole('button', { name: 'Show or hide columns' }));
    fireEvent.click(getByLabelText('Extra'));
    expect(localStorage.getItem('lb:dt-cols:test-customers')).toBe('["extra"]');
    expect(localStorage.getItem('lb:dt-cols:test-invoices')).toBe('["name"]');
  });

  it('observes the table element with ResizeObserver even when LoadingLine precedes it', () => {
    const observed: Element[] = [];
    const OriginalResizeObserver = globalThis.ResizeObserver;
    class SpyResizeObserver {
      observe(target: Element) {
        observed.push(target);
      }
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = SpyResizeObserver as unknown as typeof ResizeObserver;
    try {
      const { getByRole } = render(table({ loading: true }));
      const tableEl = getByRole('table', { name: 'Rooms' });
      expect(observed).toContain(tableEl);
      expect(observed.some((el) => el !== tableEl && el !== tableEl.parentElement)).toBe(false);
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
    }
  });

  it('renders an empty-table SVG when there are zero rows', () => {
    const { container } = render(table({ rows: [] }));
    expect(container.querySelector('svg.design-empty-state__svg')).toBeTruthy();
  });

  it('toggles row selection in onChange while preserving shiftKey from click or keyboard', () => {
    const onToggle = vi.fn();
    const { getAllByRole } = render(
      table({
        selection: {
          selected: new Set<string>(),
          onToggle,
          onToggleAll: vi.fn(),
        },
      }),
    );
    const [first, second] = getAllByRole('checkbox', { name: 'Tick this row' });
    fireEvent.click(first!, { shiftKey: true });
    expect(onToggle).toHaveBeenLastCalledWith('a', 0, true);

    fireEvent.keyDown(second!, { key: ' ', shiftKey: true });
    fireEvent.click(second!, { detail: 0, shiftKey: false });
    expect(onToggle).toHaveBeenLastCalledWith('b', 1, true);
  });
});
