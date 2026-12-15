/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AdminTable, type AdminColumn } from './AdminTable';

type Row = { id: string; name: string; count: number | null };

const rows: Row[] = [
  { id: 'a', name: 'Beta', count: 2 },
  { id: 'b', name: 'alpha', count: null },
  { id: 'c', name: 'Gamma', count: 10 },
];

const columns: AdminColumn<Row>[] = [
  { id: 'name', header: 'Name', cell: (row) => row.name, sortValue: (row) => row.name },
  {
    id: 'count',
    header: 'Count',
    cell: (row) => row.count ?? '—',
    sortValue: (row) => row.count,
    align: 'right',
  },
];

function bodyNames() {
  return within(screen.getAllByRole('rowgroup')[1]!)
    .getAllByRole('row')
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent);
}

afterEach(cleanup);

describe('AdminTable', () => {
  it('sorts client-side through asc, desc and back to the given order', () => {
    render(<AdminTable label="Things" rows={rows} columns={columns} rowKey={(row) => row.id} />);
    const header = screen.getByRole('button', { name: /Name/ });
    expect(bodyNames()).toEqual(['Beta', 'alpha', 'Gamma']);
    fireEvent.click(header);
    expect(bodyNames()).toEqual(['alpha', 'Beta', 'Gamma']);
    expect(screen.getByRole('columnheader', { name: /Name/ }).getAttribute('aria-sort')).toBe(
      'ascending',
    );
    fireEvent.click(header);
    expect(bodyNames()).toEqual(['Gamma', 'Beta', 'alpha']);
    fireEvent.click(header);
    expect(bodyNames()).toEqual(['Beta', 'alpha', 'Gamma']);
  });

  it('keeps empty values last when sorting numbers', () => {
    render(<AdminTable label="Things" rows={rows} columns={columns} rowKey={(row) => row.id} />);
    fireEvent.click(screen.getByRole('button', { name: /Count/ }));
    expect(bodyNames()).toEqual(['Beta', 'Gamma', 'alpha']);
    fireEvent.click(screen.getByRole('button', { name: /Count/ }));
    expect(bodyNames()).toEqual(['Gamma', 'Beta', 'alpha']);
  });

  it('hands sorting to the parent when controlled', () => {
    const onSortChange = vi.fn();
    render(
      <AdminTable
        label="Things"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        sort={null}
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(onSortChange).toHaveBeenCalledWith({ id: 'name', direction: 'asc' });
    expect(bodyNames()).toEqual(['Beta', 'alpha', 'Gamma']);
  });

  it('selects rows and toggles all', () => {
    const onChange = vi.fn();
    render(
      <AdminTable
        label="Things"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        selection={{ selected: new Set(['a']), onChange }}
      />,
    );
    const all = screen.getByRole('checkbox', { name: 'Select all rows' });
    expect(document.getElementById(all.getAttribute('aria-describedby')!)?.textContent).toBe(
      '1 of 3 visible rows selected',
    );
    fireEvent.click(all);
    expect(onChange).toHaveBeenLastCalledWith(new Set(['a', 'b', 'c']));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row Beta' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set());
  });

  // Every row checkbox used to be named "Select row", so a screen reader could
  // not tell which records a bulk action would take.
  it('names each row checkbox after the row it selects', () => {
    render(
      <AdminTable
        label="Things"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        selection={{ selected: new Set(), onChange: vi.fn() }}
      />,
    );
    expect(screen.getByRole('checkbox', { name: 'Select row Beta' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Select row alpha' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Select row Gamma' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Things' })).toBeTruthy();
  });

  it('moves focus through the sorted list without opening records or stealing keys from controls', () => {
    const open = vi.fn();
    render(
      <AdminTable
        label="Things"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        onRowClick={open}
        selection={{ selected: new Set(), onChange: vi.fn() }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    const first = screen.getByText('alpha').closest('tr')!;
    const last = screen.getByText('Gamma').closest('tr')!;
    const middle = screen.getByText('Beta').closest('tr')!;
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(middle);
    fireEvent.keyDown(middle, { key: 'End' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'Home' });
    expect(document.activeElement).toBe(first);
    const checkbox = within(first).getByRole('checkbox');
    checkbox.focus();
    fireEvent.keyDown(checkbox, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(checkbox);
    expect(open).not.toHaveBeenCalled();
    fireEvent.keyDown(last, { key: 'Enter' });
    expect(open).toHaveBeenCalledWith(rows[2]);
  });

  it('opens a row on click and shows the empty state', () => {
    const onRowClick = vi.fn();
    const { rerender } = render(
      <AdminTable
        label="Things"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        onRowClick={onRowClick}
        activeKey="c"
      />,
    );
    fireEvent.click(screen.getByText('Gamma'));
    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
    const firstRow = screen.getByText('Beta').closest('tr')!;
    expect(firstRow.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(firstRow, { key: 'Enter' });
    expect(onRowClick).toHaveBeenLastCalledWith(rows[0]);
    rerender(
      <AdminTable
        label="Things"
        rows={[]}
        columns={columns}
        rowKey={(row) => row.id}
        empty="No things."
      />,
    );
    expect(screen.getByText('No things.')).toBeTruthy();
  });
});
