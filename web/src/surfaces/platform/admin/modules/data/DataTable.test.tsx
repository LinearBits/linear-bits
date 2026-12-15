/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import type { ResourceMeta } from './resourceApi';

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        start: index * 36,
        end: (index + 1) * 36,
      })),
    getTotalSize: () => count * 36,
  }),
}));

const meta: ResourceMeta = {
  name: 'widgets',
  label: 'Widgets',
  group: 'System',
  icon: 'Table2',
  pk: 'id',
  pkType: 'text',
  fields: [
    { name: 'id', type: 'text', editable: false, required: true },
    { name: 'name', type: 'text', editable: true, required: true },
  ],
  searchable: ['name'],
  defaultSort: 'name',
  defaultOrder: 'asc',
  readOnly: false,
  canCreate: true,
  canEdit: true,
  canDelete: true,
};

afterEach(() => cleanup());

describe('DataTable accessibility', () => {
  it('opens a row from the keyboard and gives row checkboxes distinct names', () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        meta={meta}
        rows={[{ id: 'widget-1', name: 'Example' }]}
        loading={false}
        error=""
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={onRowClick}
        selectedId={null}
        selectable
        selectedIds={new Set()}
        onToggleSelect={vi.fn()}
        onToggleSelectAll={vi.fn()}
      />,
    );

    const row = screen.getByRole('row', { name: /widget-1 Example/ });
    expect(row.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onRowClick).toHaveBeenCalledWith({ id: 'widget-1', name: 'Example' });
    expect(screen.getByRole('checkbox', { name: 'Select row widget-1' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Widgets records' }).className).toContain(
      'min-w-[30rem]',
    );
    expect(screen.getByRole('button', { name: 'Open widget widget-1' })).toBeTruthy();
    for (const header of screen.getAllByRole('columnheader')) {
      expect(header.getAttribute('scope')).toBe('col');
    }
  });

  it('marks checked rows as selected, exposes partial bulk selection, and prioritizes mobile columns', () => {
    const wideMeta: ResourceMeta = {
      ...meta,
      fields: [
        ...meta.fields,
        { name: 'status', type: 'text', editable: true, required: false },
        { name: 'created_at', type: 'timestamptz', editable: false, required: true },
        { name: 'notes', type: 'text', editable: true, required: false },
      ],
    };
    render(
      <DataTable
        meta={wideMeta}
        rows={[
          { id: 'widget-1', name: 'First', status: 'active', created_at: '2026-01-01' },
          { id: 'widget-2', name: 'Second', status: 'paused', created_at: '2026-01-02' },
        ]}
        loading={false}
        error=""
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={vi.fn()}
        selectedId={null}
        selectable
        selectedIds={new Set(['widget-1'])}
        onToggleSelect={vi.fn()}
        onToggleSelectAll={vi.fn()}
      />,
    );

    expect(screen.getByRole('row', { name: /widget-1 First/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('row', { name: /widget-2 Second/ }).getAttribute('aria-selected')).toBe(
      'false',
    );
    expect(
      (screen.getByRole('checkbox', { name: 'Select all rows' }) as HTMLInputElement).indeterminate,
    ).toBe(true);
    expect(screen.getByRole('columnheader', { name: 'Status' }).className).toContain(
      'hidden sm:table-cell',
    );
    expect(screen.getByRole('columnheader', { name: 'Created at' }).className).toContain(
      'hidden sm:table-cell',
    );
    // A fifth column used to wait for 2xl, so on a laptop the Columns menu
    // ticked a field the table never drew.
    const notes = screen.getByRole('columnheader', { name: 'Notes' }).className;
    expect(notes).toContain('sm:table-cell');
    expect(notes).not.toContain('2xl:');
  });

  it('only offers a drill-through for a table the operator can browse', () => {
    const onRefClick = vi.fn();
    const refMeta: ResourceMeta = {
      ...meta,
      fields: [
        { name: 'id', type: 'text', editable: false, required: true },
        { name: 'owner_id', type: 'text', editable: true, required: false, ref: 'users' },
        { name: 'ghost_id', type: 'text', editable: true, required: false, ref: 'secrets' },
      ],
    };
    render(
      <DataTable
        meta={refMeta}
        rows={[{ id: 'widget-1', owner_id: 'user-1', ghost_id: 'secret-1' }]}
        loading={false}
        error=""
        sort="id"
        order="asc"
        onSort={vi.fn()}
        onRowClick={vi.fn()}
        selectedId={null}
        onRefClick={onRefClick}
        // The catalog is permission-filtered per resource, so `secrets` is not
        // a table this operator can open.
        refTargets={new Set(['widgets', 'users'])}
      />,
    );

    expect(screen.getByRole('button', { name: 'user-1' }).title).toBe('Open users user-1');
    expect(screen.queryByRole('button', { name: 'secret-1' })).toBeNull();
  });

  it('keeps rendering keyless rows but strips the click affordance', () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        meta={{ ...meta, pk: '', defaultSort: 'name' }}
        rows={[{ id: 'stat-1', name: 'Example' }]}
        loading={false}
        error=""
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={onRowClick}
        selectedId={null}
        rowsClickable={false}
      />,
    );

    const row = screen.getByRole('row', { name: /stat-1 Example/ });
    expect(row.getAttribute('tabindex')).toBeNull();
    expect(row.className).not.toContain('cursor-pointer');
    fireEvent.click(row);
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('keeps the primary key visible even when persisted preferences are corrupt', () => {
    render(
      <DataTable
        meta={meta}
        rows={[{ id: 'widget-1', name: 'Example' }]}
        loading={false}
        error=""
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={vi.fn()}
        selectedId={null}
        hiddenColumns={new Set(['id', 'name'])}
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'ID' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Name' })).toBeNull();
    expect(screen.getByRole('cell', { name: 'widget-1' })).toBeTruthy();
  });

  it('opens a clickable row exactly once from its action button', () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        meta={meta}
        rows={[{ id: 'widget-1', name: 'Example' }]}
        loading={false}
        error=""
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={onRowClick}
        selectedId={null}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open widget widget-1' }));

    expect(onRowClick).toHaveBeenCalledOnce();
  });

  it('marks a row busy and blocks duplicate opens while detail is loading', () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        meta={meta}
        rows={[{ id: 'widget-1', name: 'Example' }]}
        loading={false}
        error=""
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={onRowClick}
        selectedId={null}
        openingId="widget-1"
      />,
    );

    const row = screen.getByRole('row', { name: /widget-1 Example/ });
    expect(row.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(row);
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onRowClick).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('button', { name: 'Opening widget widget-1' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});

describe('DataTable empty state', () => {
  it('separates an empty table from a filter that matched nothing', () => {
    const onClearFilters = vi.fn();
    const props = {
      meta,
      rows: [],
      loading: false,
      error: '',
      sort: 'name',
      order: 'asc' as const,
      onSort: vi.fn(),
      onRowClick: vi.fn(),
      selectedId: null,
    };
    const { rerender } = render(<DataTable {...props} filtered onClearFilters={onClearFilters} />);

    // "No rows." over a narrowed view reads as "this table is empty".
    expect(screen.getByText('No rows match this search or filter.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(onClearFilters).toHaveBeenCalledOnce();

    rerender(<DataTable {...props} />);
    expect(screen.getByText('No rows.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear search and filters' })).toBeNull();
  });

  it('offers an inline retry when rows fail to load', () => {
    const onRetry = vi.fn();
    render(
      <DataTable
        meta={meta}
        rows={[]}
        loading={false}
        error="Network unavailable"
        sort="name"
        order="asc"
        onSort={vi.fn()}
        onRowClick={vi.fn()}
        selectedId={null}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Network unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading rows' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
