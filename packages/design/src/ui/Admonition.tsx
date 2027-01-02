/**
 * Supabase Studio `Admonition` — semantic inline notice with filled icon tile,
 * container-query responsive action layout, structured compact prose, and
 * `flush` edge-to-edge embedding inside dialogs and cards.
 */
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  InfoIcon,
  LightbulbIcon,
  XIcon,
} from 'lucide-react';
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { focusRing } from './typography';

export type AdmonitionType = 'note' | 'tip' | 'warning' | 'caution' | 'destructive' | 'success';
export type AdmonitionLayout = 'vertical' | 'horizontal' | 'responsive';

const ADMONITION_SURFACE: Record<AdmonitionType, string> = {
  note: 'border-edge bg-surface-75 text-ink',
  tip: 'border-accent/35 bg-accent/8 text-ink',
  success: 'border-good/40 bg-good/10 text-ink',
  warning: 'border-warn/45 bg-warnbg text-ink',
  caution: 'border-warn/55 bg-warnbg text-ink',
  destructive: 'border-bad/45 bg-badbg text-ink',
};

const ADMONITION_ICON_TILE: Record<AdmonitionType, string> = {
  note: 'bg-surface-200 text-ink2 border border-border-default',
  tip: 'bg-primary-solid text-primary-solid-foreground',
  success: 'bg-good text-[var(--good-contrast)]',
  warning: 'bg-warn text-[var(--warn-contrast)]',
  caution: 'bg-warn text-[var(--warn-contrast)]',
  destructive: 'bg-bad text-[var(--bad-contrast)]',
};

const ADMONITION_LABEL: Record<AdmonitionType, string> = {
  note: 'Note',
  tip: 'Tip',
  success: 'Success',
  warning: 'Warning',
  caution: 'Caution',
  destructive: 'Error',
};

const ADMONITION_BODY_CLS =
  'text-xs leading-relaxed text-ink2 [&_code]:rounded [&_code]:bg-panel2 [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[12px] [&_p]:my-0 [&_p+p]:mt-1.5 [&_ul]:my-1.5 [&_ul]:list-none [&_ul]:ps-4 [&_ul>li]:relative [&_ul>li]:before:absolute [&_ul>li]:before:-start-3.5 [&_ul>li]:before:top-2 [&_ul>li]:before:h-0.5 [&_ul>li]:before:w-2 [&_ul>li]:before:rounded [&_ul>li]:before:bg-edge2/60 [&_ul>li]:before:content-[""]';

export function AdmonitionTypeIcon({
  type,
  className,
}: {
  readonly type: AdmonitionType;
  readonly className?: string | undefined;
}) {
  const Icon =
    type === 'tip'
      ? LightbulbIcon
      : type === 'success'
        ? CheckCircle2Icon
        : type === 'destructive'
          ? AlertCircleIcon
          : type === 'warning' || type === 'caution'
            ? AlertTriangleIcon
            : InfoIcon;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'mt-0.5 grid size-5 shrink-0 place-items-center rounded-[4px]',
        ADMONITION_ICON_TILE[type],
        className,
      )}
    >
      <Icon className="size-3" strokeWidth={2} aria-hidden="true" />
    </span>
  );
}

export interface AdmonitionProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  readonly type?: AdmonitionType | undefined;
  readonly layout?: AdmonitionLayout | undefined;
  readonly title?: ReactNode;
  /** `h1` when this message is the whole page. */
  readonly titleAs?: 'p' | 'h1' | undefined;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly icon?: ReactNode;
  readonly showIcon?: boolean | undefined;
  /** Removes side borders & rounding for seamless full-bleed bands inside dialogs or cards. */
  readonly flush?: boolean | undefined;
  readonly onDismiss?: (() => void) | undefined;
}

export const Admonition = forwardRef<HTMLDivElement, AdmonitionProps>(function Admonition(
  {
    type = 'note',
    layout = 'responsive',
    title,
    titleAs: Title = 'p',
    description,
    actions,
    icon,
    showIcon = true,
    flush = false,
    onDismiss,
    children,
    className,
    role,
    ...props
  },
  ref,
) {
  const resolvedRole = role ?? (type === 'destructive' || type === 'caution' ? 'alert' : undefined);

  return (
    <div
      ref={ref}
      role={resolvedRole}
      data-slot="admonition"
      data-admonition-type={type}
      aria-label={props['aria-label'] ?? (!title ? ADMONITION_LABEL[type] : undefined)}
      className={cn(
        'min-w-0 overflow-hidden border px-3.5 py-2.5 text-xs leading-normal wrap-anywhere',
        layout === 'responsive' && '@container',
        flush ? 'rounded-none border-x-0' : 'rounded-[var(--radius)]',
        ADMONITION_SURFACE[type],
        className,
      )}
      {...props}
    >
      <div className="flex items-start gap-2.5">
        {showIcon ? (icon ?? <AdmonitionTypeIcon type={type} />) : null}
        <div
          className={cn(
            'min-w-0 flex-1',
            layout === 'vertical' && 'flex flex-col gap-2',
            layout === 'horizontal' && 'flex flex-row items-center justify-between gap-4',
            layout === 'responsive' &&
              'flex flex-col gap-2 @md:flex-row @md:items-center @md:justify-between @md:gap-4',
          )}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            {title ? (
              <Title className="m-0 text-[13px] font-medium leading-snug text-ink">{title}</Title>
            ) : null}
            {description ? <div className={ADMONITION_BODY_CLS}>{description}</div> : null}
            {children ? <div className={ADMONITION_BODY_CLS}>{children}</div> : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>
          ) : null}
        </div>
        {onDismiss ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notice"
            className={cn(
              focusRing,
              '-me-1 -mt-0.5 grid size-6 shrink-0 place-items-center rounded text-ink3 transition-colors hover:bg-panel2/80 hover:text-ink pointer-coarse:size-10',
            )}
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
});
