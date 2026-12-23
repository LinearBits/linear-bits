import { type CSSProperties, type ReactNode, type Ref } from 'react';
import './book-chrome.css';
import { cn } from '@/lib/utils/cn';
import type { BookTheme } from '@/store/user-prefs/bookAppearancePrefs';

/** Maps type-size step → CSS scale used by book body copy. */
export const BOOK_TYPE_SCALE = [0.8, 0.88, 0.96, 1.04, 1.12] as const;

export type BookSpreadShellProps = {
  theme: BookTheme;
  typeSize: number;
  typeScaleMultiplier?: number;
  children: ReactNode;
  surface?: 'dashboard' | 'lesson' | 'problem' | undefined;
  /** 'spread' (default), 'single' (mobile leaf), or 'auto' responsive layout */
  layout?: 'spread' | 'single' | 'auto' | undefined;
  ariaLabel?: string | undefined;
  ariaLabelledBy?: string | undefined;
  className?: string;
  spreadClassName?: string;
  pagesClassName?: string;
  /** Forwarded to `.overview-book-spread__pages` (e.g. page-flip capture). */
  pagesRef?: Ref<HTMLDivElement>;
  /** Desk chrome above the spread (catalog trail + reading tools). Hidden when empty. */
  before?: ReactNode;
  /** Chrome at the foot of the sheet (e.g. the catalog pager), outside the page-flip capture. */
  after?: ReactNode;
  /** Optional breadcrumbs or chapter title displayed above the book pages. */
  breadcrumb?: ReactNode;
};

/**
 * Shared open-book frame: desk pad, warm paper spread, center gutter, fiber grain.
 * Used by lessons, problem overviews, and the learning dashboard.
 * The shell is an inline-size container so the crease only paints when the book
 * itself is wide enough for facing leaves (not merely when the viewport is).
 */
export function BookSpreadShell({
  theme,
  typeSize,
  typeScaleMultiplier = 1,
  children,
  surface,
  layout = 'spread',
  ariaLabel,
  ariaLabelledBy,
  className,
  spreadClassName,
  pagesClassName,
  pagesRef,
  before,
  after,
  breadcrumb,
}: BookSpreadShellProps) {
  const typeScale = (BOOK_TYPE_SCALE[typeSize] ?? 1) * typeScaleMultiplier;
  const typeScaleStyle = {
    '--book-type-scale': String(typeScale),
  } as CSSProperties;

  return (
    <div
      className={cn(
        'overview-book-shell flex min-h-0 w-full flex-1 flex-col overflow-clip',
        className,
      )}
      data-book-layout={layout}
      data-book-surface={surface}
      style={typeScaleStyle}
      {...(ariaLabel || ariaLabelledBy ? { role: 'region' } : {})}
      {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}
      {...(ariaLabelledBy ? { 'aria-labelledby': ariaLabelledBy } : {})}
    >
      {before != null ? (
        <div className="overview-book-shell__before" data-book-theme={theme}>
          {before}
        </div>
      ) : null}
      {breadcrumb != null ? (
        <nav
          aria-label="Book breadcrumbs"
          className="overview-book-shell__breadcrumb flex items-center gap-1.5 px-3 py-1 text-xs text-ink3"
        >
          {breadcrumb}
        </nav>
      ) : null}
      <div
        className={cn(
          'overview-book-spread relative flex min-h-0 w-full flex-1 overflow-clip rounded-lg shadow-theme-md transition-shadow',
          after != null && 'flex-col',
          spreadClassName,
        )}
        data-book-theme={theme}
        data-book-type={typeSize}
        style={typeScaleStyle}
      >
        <div
          ref={pagesRef}
          className={cn(
            'overview-book-spread__pages relative flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden',
            pagesClassName,
          )}
        >
          <div className="overview-book-spread__gutter" aria-hidden="true" />
          <div className="overview-book-spread__fiber" aria-hidden="true" />
          {children}
        </div>
        {after != null ? <div className="overview-book-spread__after">{after}</div> : null}
      </div>
    </div>
  );
}
