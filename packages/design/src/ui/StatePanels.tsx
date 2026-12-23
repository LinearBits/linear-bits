/**
 * Supabase Studio state panels:
 * - `ErrorDisplay`: structured error card (warning icon tile header, tinted
 *   monospace `<pre>` error band, optional recovery slot, help/support footer)
 * - `EmptyStatePresentational`: crisp dashed `surface-75` first-run onboarding card.
 */
import { AlertTriangleIcon, HelpCircleIcon, SquarePlusIcon, type LucideIcon } from 'lucide-react';
import {
  createElement,
  forwardRef,
  isValidElement,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { focusRing, RADIUS_SHELL } from './typography';

export interface ErrorDisplayProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  readonly title: ReactNode;
  readonly errorMessage?: string | undefined;
  readonly icon?: ReactNode;
  readonly actions?: ReactNode;
  readonly helpLabel?: string | undefined;
  readonly helpHref?: string | undefined;
  readonly onHelpClick?: (() => void) | undefined;
  readonly tone?: 'warning' | 'destructive' | undefined;
}

export const ErrorDisplay = forwardRef<HTMLDivElement, ErrorDisplayProps>(function ErrorDisplay(
  {
    title,
    errorMessage,
    icon,
    actions,
    helpLabel,
    helpHref,
    onHelpClick,
    tone = 'warning',
    children,
    className,
    ...props
  },
  ref,
) {
  const titleId = useId();
  const isDestructive = tone === 'destructive';

  return (
    <div
      ref={ref}
      role="alert"
      aria-labelledby={titleId}
      data-slot="error-display"
      className={cn(
        'min-w-0 overflow-hidden border border-edge bg-panel text-ink',
        RADIUS_SHELL,
        className,
      )}
      {...props}
    >
      <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-5 shrink-0 place-items-center rounded-[4px]',
              isDestructive
                ? 'bg-bad text-[var(--bad-contrast)]'
                : 'bg-warn text-[var(--warn-contrast)]',
            )}
          >
            {icon ?? <AlertTriangleIcon className="size-3" strokeWidth={2} aria-hidden="true" />}
          </span>
          <h3 id={titleId} className="m-0 truncate text-xs font-semibold text-ink">
            {title}
          </h3>
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>

      {errorMessage ? (
        <div
          className={cn(
            'border-y px-3.5 py-2.5',
            isDestructive
              ? 'border-bad/30 bg-badbg text-bad'
              : 'border-warn/35 bg-warnbg text-warn',
          )}
        >
          <pre className="m-0 max-h-32 overflow-auto font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
            {errorMessage}
          </pre>
        </div>
      ) : null}

      {children ? <div className="px-3.5 py-2.5 text-xs text-ink2">{children}</div> : null}

      {helpLabel && (helpHref || onHelpClick) ? (
        <div className="flex items-center gap-1.5 border-t border-edge bg-surface-75 px-3.5 py-2 text-xs text-ink3">
          <HelpCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Need help?</span>
          {helpHref ? (
            <a
              href={helpHref}
              onClick={onHelpClick}
              className={cn(focusRing, 'rounded font-medium text-ink underline hover:text-ink2')}
            >
              {helpLabel}
            </a>
          ) : (
            <button
              tabIndex={0}
              type="button"
              onClick={onHelpClick}
              className={cn(focusRing, 'rounded font-medium text-ink underline hover:text-ink2')}
            >
              {helpLabel}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
});

export interface EmptyStatePresentationalProps extends HTMLAttributes<HTMLElement> {
  readonly icon?: LucideIcon | ReactNode;
  readonly title: string;
  readonly description?: ReactNode;
  readonly compact?: boolean | undefined;
  readonly iconClassName?: string | undefined;
}

/** First-run onboarding empty state (`border-dashed bg-surface-75`) distinct from table zero-results rows. */
export function EmptyStatePresentational({
  icon,
  title,
  description,
  compact = false,
  iconClassName,
  children,
  className,
  ...props
}: EmptyStatePresentationalProps) {
  const iconNode = icon === undefined ? SquarePlusIcon : icon;
  const renderedIcon = isValidElement(iconNode)
    ? iconNode
    : typeof iconNode === 'function' ||
        (typeof iconNode === 'object' && iconNode !== null && '$$typeof' in iconNode)
      ? createElement(iconNode as LucideIcon, {
          size: compact ? 18 : 22,
          strokeWidth: 1.5,
          'aria-hidden': true,
          className: cn('text-ink3', iconClassName),
        })
      : iconNode;

  return (
    <aside
      data-slot="empty-state-presentational"
      className={cn(
        'flex w-full min-w-0 flex-col items-center justify-center rounded-[var(--radius)] border border-dashed border-edge bg-surface-75 text-center',
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-10',
        className,
      )}
      {...props}
    >
      <div className="flex flex-col items-center gap-2">
        {renderedIcon ? (
          <span className="grid size-9 place-items-center rounded-[var(--radius)] border border-edge bg-panel text-ink3">
            {renderedIcon}
          </span>
        ) : null}
        <div className="flex max-w-[36rem] flex-col items-center gap-1 text-balance">
          <h3 className="m-0 text-sm font-medium text-ink">{title}</h3>
          {description ? (
            <p className="m-0 text-xs leading-relaxed text-ink3">{description}</p>
          ) : null}
        </div>
      </div>
      {children ? (
        <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>
      ) : null}
    </aside>
  );
}
