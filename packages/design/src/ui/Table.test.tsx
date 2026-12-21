// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ariaSortFor,
  nextSortDirection,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableHeadSort,
  TableRow,
  TableRowEmpty,
  type TableSortDirection,
} from './Table';

afterEach(cleanup);

function SortableTable({ onChange }: { readonly onChange?: (d: TableSortDirection) => void }) {
  const [direction, setDirection] = useState<TableSortDirection>(null);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead aria-sort={ariaSortFor(direction)}>
            <TableHeadSort
              direction={direction}
              onSortChange={(next) => {
                setDirection(next);
                onChange?.(next);
              }}
            >
              Name
            </TableHeadSort>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Ada</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

describe('Table primitives', () => {
  it('renders a semantic table inside an overflow-x-auto container and forwards refs', () => {
    const tableRef = createRef<HTMLTableElement>();
    const rowRef = createRef<HTMLTableRowElement>();
    render(
      <Table ref={tableRef} containerClassName="custom-container">
        <TableCaption>Members</TableCaption>
        <TableHeader>
          <TableRow ref={rowRef}>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Ada</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>1 member</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );
    const table = screen.getByRole('table', { name: 'Members' });
    expect(tableRef.current).toBe(table);
    expect(rowRef.current?.tagName).toBe('TR');
    const container = table.parentElement;
    expect(container?.className).toContain('overflow-x-auto');
    expect(container?.className).toContain('custom-container');
    expect(screen.getByRole('columnheader', { name: 'Name' }).getAttribute('scope')).toBe('col');
    expect(screen.getByRole('cell', { name: 'Ada' })).toBeTruthy();
  });

  it('TableHeadSort cycles asc → desc → none and updates aria-sort on the th', () => {
    const onChange = vi.fn();
    render(<SortableTable onChange={onChange} />);
    const header = screen.getByRole('columnheader');
    const button = screen.getByRole('button', { name: 'Name' });
    expect(header.getAttribute('aria-sort')).toBe('none');
    fireEvent.click(button);
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    expect(button.dataset.direction).toBe('asc');
    fireEvent.click(button);
    expect(header.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(button);
    expect(header.getAttribute('aria-sort')).toBe('none');
    expect(onChange.mock.calls.map((call) => call[0])).toEqual(['asc', 'desc', null]);
  });

  it('TableHeadSort respects disabled', () => {
    const onSortChange = vi.fn();
    render(
      <TableHeadSort direction={null} onSortChange={onSortChange} disabled>
        Size
      </TableHeadSort>,
    );
    const button = screen.getByRole('button', { name: 'Size' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onSortChange).not.toHaveBeenCalled();
  });

  it('sort helpers map directions', () => {
    expect(nextSortDirection(null)).toBe('asc');
    expect(nextSortDirection('asc')).toBe('desc');
    expect(nextSortDirection('desc')).toBeNull();
    expect(ariaSortFor('asc')).toBe('ascending');
    expect(ariaSortFor('desc')).toBe('descending');
    expect(ariaSortFor(null)).toBe('none');
  });

  it('TableRowEmpty spans all columns with dulled default copy and no hover', () => {
    render(
      <table>
        <tbody>
          <TableRowEmpty
            colSpan={4}
            description='Your search for "zz" did not return any results'
          />
        </tbody>
      </table>,
    );
    const cell = screen.getByRole('cell');
    expect(cell.getAttribute('colspan')).toBe('4');
    expect(screen.getByText('No results found').className).toContain('text-ink2');
    expect(screen.getByText(/did not return any results/).className).toContain('text-ink3');
    expect(cell.parentElement?.className).toContain('hover:bg-transparent');
  });

  it('TableRowEmpty renders custom children instead of the default copy', () => {
    render(
      <table>
        <tbody>
          <TableRowEmpty colSpan={0}>
            <span>Nothing here yet</span>
          </TableRowEmpty>
        </tbody>
      </table>,
    );
    expect(screen.getByText('Nothing here yet')).toBeTruthy();
    expect(screen.queryByText('No results found')).toBeNull();
    expect(screen.getByRole('cell').getAttribute('colspan')).toBe('1');
  });
});
