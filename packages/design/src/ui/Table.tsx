/**
 * Table — presentational, token-styled table primitives at Supabase Studio
 * density: `Table` (in an `overflow-x-auto` container), header/body/footer/row/
 * head/cell/caption parts, `TableHeadSort` (a sort button cycling
 * asc → desc → none) with `ariaSortFor` for the parent `th`, and
 * `TableRowEmpty` for zero-result states.
 *
 * Adapted from Supabase packages/ui/src/components/shadcn/ui/table.tsx,
 * packages/ui-patterns/src/Table/TanStackTableHeadSort.tsx and
 * apps/studio/components/ui/TableRowNoResults.tsx (Apache-2.0).
 */
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from 'react';
import { cn } from './cn';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from './typography';

export interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** Class for the scroll container wrapping the `<table>`. */
  readonly containerClassName?: string | undefined;
}

export const Table = forwardRef<HTMLTableElement, TableProps>(function Table(
  { className, containerClassName, ...props },
  ref,
) {
  return (
    <div
      data-slot="table-container"
      className={cn('relative w-full overflow-x-auto', RADIUS_SHELL, containerClassName)}
    >
      <table
        ref={ref}
        data-slot="table"
        className={cn('w-full caption-bottom border-collapse text-sm text-ink', className)}
        {...props}
      />
    </div>
  );
});

export const TableHeader = forwardRef<
  HTMLTableSectionElement,
  HTMLAttributes<HTMLTableSectionElement>
>(function TableHeader({ className, ...props }, ref) {
  return (
    <thead
      ref={ref}
      data-slot="table-header"
      className={cn('bg-surface-75 [&_tr]:border-b [&_tr]:border-border-default', className)}
      {...props}
    />
  );
});

export const TableBody = forwardRef<
  HTMLTableSectionElement,
  HTMLAttributes<HTMLTableSectionElement>
>(function TableBody({ className, ...props }, ref) {
  return (
    <tbody
      ref={ref}
      data-slot="table-body"
      className={cn(
        '[&_tr:last-child]:border-0',
        // :where() keeps specificity below a row's own hover:* class so rows can opt out.
        '[:where(&)>tr]:hover:bg-surface-200/60',
        className,
      )}
      {...props}
    />
  );
});

export const TableFooter = forwardRef<
  HTMLTableSectionElement,
  HTMLAttributes<HTMLTableSectionElement>
>(function TableFooter({ className, ...props }, ref) {
  return (
    <tfoot
      ref={ref}
      data-slot="table-footer"
      className={cn('border-t border-border-muted bg-surface-75 font-medium', className)}
      {...props}
    />
  );
});

export const TableRow = forwardRef<HTMLTableRowElement, HTMLAttributes<HTMLTableRowElement>>(
  function TableRow({ className, ...props }, ref) {
    return (
      <tr
        ref={ref}
        data-slot="table-row"
        className={cn(
          'group border-b border-border-default transition-colors duration-100 data-[state=selected]:bg-surface-200',
          className,
        )}
        {...props}
      />
    );
  },
);

export const TableHead = forwardRef<HTMLTableCellElement, ThHTMLAttributes<HTMLTableCellElement>>(
  function TableHead({ className, scope, ...props }, ref) {
    return (
      <th
        ref={ref}
        data-slot="table-head"
        scope={scope ?? 'col'}
        className={cn(
          'h-9 whitespace-nowrap px-3.5 text-start align-middle font-mono text-[12px] font-medium uppercase tracking-[0.04em] text-ink3 [&:has([role=checkbox])]:pe-0',
          className,
        )}
        {...props}
      />
    );
  },
);

export const TableCell = forwardRef<HTMLTableCellElement, TdHTMLAttributes<HTMLTableCellElement>>(
  function TableCell({ className, ...props }, ref) {
    return (
      <td
        ref={ref}
        data-slot="table-cell"
        className={cn('px-3.5 py-2.5 align-middle [&:has([role=checkbox])]:pe-0', className)}
        {...props}
      />
    );
  },
);

export const TableCaption = forwardRef<
  HTMLTableCaptionElement,
  HTMLAttributes<HTMLTableCaptionElement>
>(function TableCaption({ className, ...props }, ref) {
  return (
    <caption
      ref={ref}
      data-slot="table-caption"
      className={cn('mt-3 text-xs text-ink3', className)}
      {...props}
    />
  );
});

export type TableSortDirection = 'asc' | 'desc' | null;

/** Next direction in the asc → desc → none cycle. */
export function nextSortDirection(direction: TableSortDirection): TableSortDirection {
  if (direction === null) return 'asc';
  if (direction === 'asc') return 'desc';
  return null;
}

/** `aria-sort` value for the `th` that hosts a `TableHeadSort`. */
export function ariaSortFor(direction: TableSortDirection): 'ascending' | 'descending' | 'none' {
  if (direction === 'asc') return 'ascending';
  if (direction === 'desc') return 'descending';
  return 'none';
}

export interface TableHeadSortProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onClick' | 'children'
> {
  readonly direction: TableSortDirection;
  /** Called with the next direction in the asc → desc → none cycle. */
  readonly onSortChange: (next: TableSortDirection) => void;
  readonly children: ReactNode;
}

const SORT_ICON =
  'absolute inset-0 size-3 motion-safe:transition-[transform,opacity] motion-safe:duration-150';

export const TableHeadSort = forwardRef<HTMLButtonElement, TableHeadSortProps>(
  function TableHeadSort(
    { direction, onSortChange, children, className, disabled, ...props },
    ref,
  ) {
    const isAsc = direction === 'asc';
    const isDesc = direction === 'desc';
    return (
      <button
        ref={ref}
        type="button"
        data-slot="table-head-sort"
        data-direction={direction ?? 'none'}
        disabled={disabled}
        className={cn(
          focusRing,
          RADIUS_CTRL,
          'group/table-head-sort -mx-1 inline-flex w-[calc(100%+0.5rem)] select-none items-center gap-1 whitespace-nowrap bg-transparent px-1 py-0.5 text-start text-xs font-medium text-ink3 hover:text-ink2 disabled:cursor-not-allowed disabled:opacity-60',
          direction !== null && 'text-ink2',
          className,
        )}
        onClick={() => onSortChange(nextSortDirection(direction))}
        tabIndex={disabled ? -1 : 0}
        {...props}
      >
        {children}
        <span aria-hidden="true" className="relative size-3 shrink-0 overflow-hidden">
          <ArrowUpIcon
            className={cn(SORT_ICON, isAsc ? 'translate-y-0' : 'translate-y-full opacity-0')}
          />
          <ArrowDownIcon
            className={cn(SORT_ICON, isDesc ? 'translate-y-0' : '-translate-y-full opacity-0')}
          />
          <ChevronsUpDownIcon
            className={cn(
              SORT_ICON,
              direction === null
                ? 'opacity-60 md:opacity-40 group-hover/table-head-sort:opacity-80'
                : 'opacity-0',
            )}
          />
        </span>
      </button>
    );
  },
);

export interface TableRowEmptyProps extends Omit<HTMLAttributes<HTMLTableRowElement>, 'title'> {
  /** Number of columns the message spans. */
  readonly colSpan: number;
  /** Primary message; defaults to "No results found". */
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly cellClassName?: string | undefined;
}

/** Single full-width row for zero results: dulled text, no hover highlight. */
export const TableRowEmpty = forwardRef<HTMLTableRowElement, TableRowEmptyProps>(
  function TableRowEmpty(
    {
      colSpan,
      title = 'No results found',
      description,
      children,
      className,
      cellClassName,
      ...props
    },
    ref,
  ) {
    return (
      <tr
        ref={ref}
        data-slot="table-row-empty"
        className={cn('border-0 hover:bg-transparent', className)}
        {...props}
      >
        <td colSpan={Math.max(1, colSpan)} className={cn('px-4 py-6 text-sm', cellClassName)}>
          {children ?? (
            <div className="flex flex-col gap-0.5">
              <p className="m-0 text-ink2">{title}</p>
              {description !== undefined ? <p className="m-0 text-ink3">{description}</p> : null}
            </div>
          )}
        </td>
      </tr>
    );
  },
);
