/**
 * SelectionListState — the one loading / error / empty treatment for pickers,
 * comboboxes, and selection lists. Loading shows skeleton rows (`aria-busy`)
 * plus a visually hidden status; error is a `role="alert"` with an optional
 * Retry; empty is muted text with an optional action.
 *
 * Adapted from Supabase packages/ui-patterns/src/SelectionListState (Apache-2.0).
 */
import { RotateCwIcon } from 'lucide-react';
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { Btn } from './formControls';
import { Skeleton } from './Skeleton';

export type SelectionListStateKind = 'loading' | 'error' | 'empty';

export interface SelectionListStateProps extends HTMLAttributes<HTMLDivElement> {
  readonly state: SelectionListStateKind;
  /** Number of skeleton rows while loading. Default 3. */
  readonly loadingRows?: number | undefined;
  /** Visually hidden loading status for screen readers. Default "Loading options". */
  readonly loadingLabel?: string | undefined;
  readonly errorMessage?: ReactNode;
  readonly onRetry?: (() => void) | undefined;
  readonly retryLabel?: string | undefined;
  readonly emptyMessage?: ReactNode;
  readonly emptyAction?: ReactNode;
}

const ROW_WIDTHS = ['72%', '56%', '84%', '64%', '48%'] as const;

export const SelectionListState = forwardRef<HTMLDivElement, SelectionListStateProps>(
  function SelectionListState(
    {
      state,
      loadingRows = 3,
      loadingLabel = 'Loading options',
      errorMessage = 'Unable to load options',
      onRetry,
      retryLabel = 'Retry',
      emptyMessage = 'No options available',
      emptyAction,
      className,
      ...props
    },
    ref,
  ) {
    if (state === 'loading') {
      const rows = Math.max(1, Math.floor(loadingRows));
      return (
        <div
          ref={ref}
          data-slot="selection-list-state"
          data-state="loading"
          aria-busy="true"
          className={cn('flex flex-col gap-1 px-2 py-1.5', className)}
          {...props}
        >
          {Array.from({ length: rows }, (_, index) => (
            <div
              key={index}
              data-slot="selection-list-skeleton-row"
              className="flex items-center gap-2 py-1.5"
            >
              <Skeleton className="size-3.5 shrink-0" />
              <Skeleton
                className="h-3"
                style={{ width: ROW_WIDTHS[index % ROW_WIDTHS.length] ?? '60%' }}
              />
            </div>
          ))}
          <span role="status" className="sr-only">
            {loadingLabel}
          </span>
        </div>
      );
    }

    if (state === 'error') {
      return (
        <div
          ref={ref}
          data-slot="selection-list-state"
          data-state="error"
          role="alert"
          className={cn('flex flex-col items-start gap-2 px-2 py-3 text-xs text-bad', className)}
          {...props}
        >
          <span>{errorMessage}</span>
          {onRetry ? (
            <Btn
              size="xs"
              variant="ghost"
              icon={<RotateCwIcon className="size-3" aria-hidden="true" />}
              onClick={onRetry}
            >
              {retryLabel}
            </Btn>
          ) : null}
        </div>
      );
    }

    return (
      <div
        ref={ref}
        data-slot="selection-list-state"
        data-state="empty"
        role="status"
        className={cn('flex flex-col items-start gap-2 px-2 py-3 text-xs text-ink3', className)}
        {...props}
      >
        <span>{emptyMessage}</span>
        {emptyAction ?? null}
      </div>
    );
  },
);
