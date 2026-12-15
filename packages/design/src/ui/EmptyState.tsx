import type { ReactNode } from 'react';
import { nodeText } from './typography';
import { SpotIllustration, type SpotIllustrationName } from './SpotIllustration';

import { cx } from './cx';

/** Designed empty / placeholder state — shared across shell, ERP, and canvas panels. */
export function EmptyState({
  icon,
  illustration,
  layout = 'stacked',
  title,
  hint,
  action,
  className,
}: {
  readonly icon?: ReactNode;
  /** Optional token-bound SVG spot illustration shown instead of the small icon dot. */
  readonly illustration?: SpotIllustrationName | undefined;
  /** `inline` turns wide empty regions into a compact horizontal strip. */
  readonly layout?: 'stacked' | 'inline' | undefined;
  readonly title: string;
  readonly hint?: string;
  readonly action?: ReactNode;
  readonly className?: string;
}) {
  const safeTitle = title.trim() || 'Nothing here yet';
  const safeHint = hint?.trim() ?? '';
  const visual = illustration ? (
    <SpotIllustration
      name={illustration}
      size={layout === 'inline' ? 'sm' : 'md'}
      className="design-empty-state__svg"
    />
  ) : icon ? (
    <span
      aria-hidden="true"
      className="design-empty-state__icon grid size-8 shrink-0 place-items-center rounded-md border border-edge bg-panel text-ink2 [&>*]:size-4"
    >
      {icon}
    </span>
  ) : null;

  if (layout === 'inline') {
    return (
      <div
        className={cx(
          'design-empty-state design-empty-state--inline flex min-w-0 flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 text-start wrap-anywhere',
          className,
        )}
      >
        <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-2.5">
          {visual}
          <div className="min-w-0">
            <p className={cx(nodeText.sm, 'design-empty-state__title font-medium text-ink2')}>
              {safeTitle}
            </p>
            {safeHint && (
              <p className={cx('design-empty-state__hint leading-snug text-ink3', nodeText.sm)}>
                {safeHint}
              </p>
            )}
          </div>
        </div>
        {action && <div className="design-empty-state__action min-w-0 max-w-full">{action}</div>}
      </div>
    );
  }

  return (
    <div
      className={cx(
        'design-empty-state flex min-w-0 flex-col items-center gap-2 px-4 py-6 text-center wrap-anywhere',
        className,
      )}
    >
      {visual}
      <p
        className={cx(nodeText.sm, 'design-empty-state__title font-semibold text-balance text-ink')}
      >
        {safeTitle}
      </p>
      {safeHint && (
        <p
          className={cx(
            'design-empty-state__hint max-w-[52ch] leading-snug text-pretty text-ink2',
            nodeText.sm,
          )}
        >
          {safeHint}
        </p>
      )}
      {action && <div className="design-empty-state__action mt-1 min-w-0 max-w-full">{action}</div>}
    </div>
  );
}
