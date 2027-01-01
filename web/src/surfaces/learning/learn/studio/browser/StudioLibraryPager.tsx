import { useMemo } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { keepFocusWhenDisabled } from '@/lib/utils/keepFocusWhenDisabled';
import { libraryPageWindow } from '@/store/study/studioLibraryRows';

function PageButton({
  page,
  current,
  onPage,
}: {
  page: number;
  current: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => onPage(page)}
      aria-current={current ? 'page' : undefined}
      aria-label={`Page ${page + 1}`}
      className={cn(
        'studio-library-pager__btn studio-library-pager__number',
        current && 'is-current',
      )}
    >
      {page + 1}
    </button>
  );
}

export function StudioLibraryPager({
  page,
  pageCount,
  isMobile,
  onGoToPage,
}: {
  page: number;
  pageCount: number;
  isMobile: boolean;
  onGoToPage: (next: number) => void;
}) {
  const pages = useMemo(
    () => libraryPageWindow(page, pageCount, isMobile ? 1 : 2),
    [page, pageCount, isMobile],
  );
  if (pageCount <= 1) return null;

  const firstInWindow = pages[0] ?? 0;
  const lastInWindow = pages[pages.length - 1] ?? 0;
  // One keyed list, so page 1 (or the last page) keeps its button, and the
  // keyboard focus on it, as it moves between the edge slot and the window.
  const pageSlots: (number | 'gap-start' | 'gap-end')[] = [
    ...(firstInWindow > 0 ? [0] : []),
    ...(firstInWindow > 1 ? (['gap-start'] as const) : []),
    ...pages,
    ...(lastInWindow < pageCount - 2 ? (['gap-end'] as const) : []),
    ...(lastInWindow < pageCount - 1 ? [pageCount - 1] : []),
  ];

  return (
    <nav className="studio-library-pager" aria-label="Library pages">
      <button
        type="button"
        tabIndex={0}
        {...keepFocusWhenDisabled(page === 0, () => onGoToPage(0))}
        aria-label="First page"
        className="studio-library-pager__btn"
      >
        <ChevronsLeftIcon className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        tabIndex={0}
        {...keepFocusWhenDisabled(page === 0, () => onGoToPage(page - 1))}
        aria-label="Previous page"
        className="studio-library-pager__btn"
      >
        <ChevronLeftIcon className="h-3.5 w-3.5" />
      </button>
      <select
        id="studio-library-page-jump"
        name="library-page"
        className="studio-library-pager__jump"
        aria-label="Go to library page"
        value={page}
        onChange={(event) => onGoToPage(Number(event.currentTarget.value))}
      >
        {Array.from({ length: pageCount }, (_, index) => (
          <option key={index} value={index}>
            {index + 1} / {pageCount}
          </option>
        ))}
      </select>
      {pageSlots.map((slot) =>
        typeof slot === 'number' ? (
          <PageButton key={slot} page={slot} current={slot === page} onPage={onGoToPage} />
        ) : (
          <span key={slot} className="studio-library-pager__gap" aria-hidden>
            …
          </span>
        ),
      )}
      <button
        type="button"
        tabIndex={0}
        {...keepFocusWhenDisabled(page >= pageCount - 1, () => onGoToPage(page + 1))}
        aria-label="Next page"
        className="studio-library-pager__btn"
      >
        <ChevronRightIcon className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        tabIndex={0}
        {...keepFocusWhenDisabled(page >= pageCount - 1, () => onGoToPage(pageCount - 1))}
        aria-label="Last page"
        className="studio-library-pager__btn"
      >
        <ChevronsRightIcon className="h-3.5 w-3.5" />
      </button>
    </nav>
  );
}
