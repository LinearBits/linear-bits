import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { cn } from './cn';
import { Button } from './formControls';

/**
 * Clustered segmented Previous / Next pager with a compact "Page n of m"
 * readout and inline SVG progress hairline along its bottom border.
 * `data-*` attributes (`data-print="hide"`) pass through to the `<nav>`.
 */
export function Pager({
  page,
  pageCount,
  onPageChange,
  label = 'Pages',
  previousLabel = 'Previous page',
  nextLabel = 'Next page',
  className,
  ...data
}: {
  /** Zero-based current page. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Accessible name of the navigation landmark. */
  label?: string;
  previousLabel?: string;
  nextLabel?: string;
  className?: string;
  readonly [data: `data-${string}`]: string | undefined;
}) {
  if (pageCount < 1) return null;
  const ratio = pageCount <= 1 ? 1 : (page + 1) / pageCount;

  return (
    <nav
      {...data}
      className={cn(
        'relative inline-flex items-center overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100',
        className,
      )}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === 'ArrowLeft' && page > 0) {
          e.preventDefault();
          onPageChange(page - 1);
        } else if (e.key === 'ArrowRight' && page < pageCount - 1) {
          e.preventDefault();
          onPageChange(page + 1);
        }
      }}
    >
      <Button
        variant="quiet"
        size="icon"
        onClick={() => onPageChange(Math.max(0, page - 1))}
        disabled={page === 0}
        aria-keyshortcuts="ArrowLeft"
        aria-label={previousLabel}
        className="h-7 w-7 rounded-none border-e border-border-muted focus-visible:ring-inset pointer-coarse:size-11"
      >
        <ChevronLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <span
        className="min-w-[5.25rem] px-2 text-center text-[12px] font-medium tabular-nums text-ink2"
        aria-live="polite"
      >
        Page {page + 1} of {pageCount}
      </span>
      {pageCount > 5 ? (
        <select
          aria-label="Jump to page"
          value={page}
          onChange={(e) => onPageChange(Number(e.target.value))}
          className="h-7 border-s border-border-muted bg-field px-1.5 text-[12px] font-medium tabular-nums text-ink2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 pointer-coarse:h-11"
        >
          {Array.from({ length: pageCount }, (_, idx) => (
            <option key={idx} value={idx}>
              #{idx + 1}
            </option>
          ))}
        </select>
      ) : null}
      <Button
        variant="quiet"
        size="icon"
        onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))}
        disabled={page >= pageCount - 1}
        aria-keyshortcuts="ArrowRight"
        aria-label={nextLabel}
        className="h-7 w-7 rounded-none border-s border-border-muted focus-visible:ring-inset pointer-coarse:size-11"
      >
        <ChevronRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 2"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] w-full"
      >
        <rect
          x="0"
          y="0"
          width="100"
          height="2"
          fill="var(--edge, currentColor)"
          fillOpacity="0.25"
        />
        <rect
          x="0"
          y="0"
          width={Math.max(4, Math.min(100, ratio * 100))}
          height="2"
          fill="var(--accent, currentColor)"
        />
      </svg>
    </nav>
  );
}
