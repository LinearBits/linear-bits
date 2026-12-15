import type { ElementType, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export type ReadingProgressBarProps = {
  progress: number;
  chapterTicks?: readonly number[] | undefined;
  className?: string | undefined;
};

/**
 * Calculates scroll reading progress as an integer 0-100.
 * Safely guards against negative scroll / elastic bounce overshoot.
 */
export function calculateScrollProgress(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
): number {
  if (
    !Number.isFinite(scrollTop) ||
    !Number.isFinite(scrollHeight) ||
    !Number.isFinite(clientHeight)
  ) {
    return 0;
  }
  const maxScroll = scrollHeight - clientHeight;
  if (maxScroll <= 0) return 100;
  const raw = (scrollTop / maxScroll) * 100;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/** Reading progress bar with percentage readout and chapter tick marks. */
export function ReadingProgressBar({
  progress,
  chapterTicks = [],
  className,
}: ReadingProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div
      role="progressbar"
      aria-label="Reading progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cn(
        'book-pages-progress relative h-1.5 w-full overflow-hidden bg-edge/40',
        className,
      )}
    >
      <div
        className="h-full bg-accent transition-[width] duration-150 ease-out"
        style={{ width: `${clamped}%` }}
      />
      {chapterTicks.map((tick, idx) => {
        const tickPos = Math.min(100, Math.max(0, tick));
        return (
          <div
            key={idx}
            className="absolute bottom-0 top-0 w-0.5 border-x border-edge bg-panel"
            style={{ left: `${tickPos}%` }}
            title={`Chapter marker at ${tickPos}%`}
          />
        );
      })}
    </div>
  );
}

export type BookPagesFrameProps = {
  left: ReactNode;
  right: ReactNode;
  className?: string | undefined;
  leftClassName?: string | undefined;
  rightClassName?: string | undefined;
  /** Root element for the facing-pages container. Defaults to `div`. */
  as?: ElementType | undefined;
  /** Left leaf element. Defaults to `div`. */
  leftAs?: ElementType | undefined;
  /** Right leaf element. Defaults to `div`. */
  rightAs?: ElementType | undefined;
  /** Optional accessible name when `as` is a landmark (e.g. article). */
  ariaLabelledBy?: string | undefined;
  leftLabel?: string | undefined;
  rightLabel?: string | undefined;
  leftId?: string | undefined;
  rightId?: string | undefined;
  leftNotebookLabel?: string | undefined;
  rightNotebookLabel?: string | undefined;
  /** Optional reading progress percentage (0 - 100) */
  progress?: number | undefined;
  /** Optional tick marks for chapter breaks (0 - 100 percentages) */
  chapterTicks?: readonly number[] | undefined;
};

/**
 * Shared facing left/right leaf slots. Surfaces supply BEM page classes and content.
 */
export function BookPagesFrame({
  left,
  right,
  className,
  leftClassName,
  rightClassName,
  as: Tag = 'div',
  leftAs: LeftTag = 'div',
  rightAs: RightTag = 'div',
  ariaLabelledBy,
  leftLabel,
  rightLabel,
  leftId,
  rightId,
  leftNotebookLabel,
  rightNotebookLabel,
  progress,
  chapterTicks,
}: BookPagesFrameProps) {
  return (
    <Tag
      className={cn('book-pages-frame', className)}
      {...(ariaLabelledBy ? { 'aria-labelledby': ariaLabelledBy } : {})}
    >
      <LeftTag
        id={leftId}
        className={cn('book-pages-frame__page book-pages-frame__page--left', leftClassName)}
        data-book-page="left"
        role={leftLabel ? 'region' : undefined}
        tabIndex={leftId ? -1 : undefined}
        {...(leftLabel ? { 'aria-label': leftLabel } : {})}
        {...(leftNotebookLabel ? { 'data-notebook-label': leftNotebookLabel } : {})}
      >
        {left}
      </LeftTag>
      <RightTag
        id={rightId}
        className={cn('book-pages-frame__page book-pages-frame__page--right', rightClassName)}
        data-book-page="right"
        role={rightLabel ? 'region' : undefined}
        tabIndex={rightId ? -1 : undefined}
        {...(rightLabel ? { 'aria-label': rightLabel } : {})}
        {...(rightNotebookLabel ? { 'data-notebook-label': rightNotebookLabel } : {})}
      >
        {right}
      </RightTag>
      {typeof progress === 'number' ? (
        <div className="book-pages-frame__progress col-span-full w-full">
          <ReadingProgressBar progress={progress} chapterTicks={chapterTicks} />
        </div>
      ) : null}
    </Tag>
  );
}
