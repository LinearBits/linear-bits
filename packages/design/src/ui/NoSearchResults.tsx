import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { Btn } from './formControls';

export interface NoSearchResultsProps {
  readonly searchString?: string | undefined;
  readonly withinTableCell?: boolean | undefined;
  readonly onResetFilter?: (() => void) | undefined;
  readonly resetLabel?: string | undefined;
  readonly label?: string | undefined;
  readonly description?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * NoSearchResults — compact horizontal zero-results strip echoing the active
 * search query with an inline reset trigger.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/NoSearchResults.tsx`
 * (Apache-2.0).
 */
export function NoSearchResults({
  searchString,
  withinTableCell = false,
  onResetFilter,
  resetLabel = 'Reset filter',
  label = 'No results found',
  description,
  className,
}: NoSearchResultsProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3',
        !withinTableCell &&
          'rounded-[var(--radius)] border border-border-default bg-surface-100 px-4 py-3.5 md:px-5',
        className,
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <p className={cn(chromeText.sm, 'font-medium text-ink')}>{label}</p>
        <p className={cn(chromeText.xs, 'text-ink3')}>
          {description ??
            (searchString?.trim()
              ? `Your search for “${searchString.trim()}” did not return any results.`
              : 'No items match the current criteria.')}
        </p>
      </div>
      {onResetFilter && (
        <Btn type="button" size="xs" variant="quiet" onClick={onResetFilter}>
          {resetLabel}
        </Btn>
      )}
    </div>
  );
}
