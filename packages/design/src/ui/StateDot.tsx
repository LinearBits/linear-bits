/**
 * StateDot + StatusIcon — compact status vocabulary.
 *
 * `StateDot` is a small tone-colored dot for operational states. `pulse`
 * adds a ping ring (motion-safe only) for in-motion states such as
 * "starting". The label is visible by default; `hideLabel` (or no label at
 * all, which falls back to a tone name) keeps it for screen readers only.
 *
 * `StatusIcon` is a circular lucide icon for `success | warning | error |
 * info | pending`, decorative unless given a `label`.
 *
 * Adapted from Supabase apps/studio/components/ui/StateDot.tsx and
 * packages/ui/src/components/StatusIcon.tsx (Apache-2.0).
 */
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  InfoIcon,
  type LucideIcon,
} from 'lucide-react';
import { forwardRef, type HTMLAttributes, type ReactNode, type SVGAttributes } from 'react';
import { cn } from './cn';

export type StateDotTone = 'good' | 'warn' | 'bad' | 'muted' | 'accent';

const DOT_BG: Readonly<Record<StateDotTone, string>> = {
  good: 'bg-good',
  warn: 'bg-warn',
  bad: 'bg-bad',
  muted: 'bg-ink3',
  accent: 'bg-accent',
};

const DEFAULT_TONE_LABEL: Readonly<Record<StateDotTone, string>> = {
  good: 'Healthy',
  warn: 'Warning',
  bad: 'Error',
  muted: 'Inactive',
  accent: 'Active',
};

export interface StateDotProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  readonly tone?: StateDotTone | undefined;
  /** Text next to the dot. Without it a tone name is given to screen readers. */
  readonly label?: ReactNode | undefined;
  /** Keep the label for screen readers only. */
  readonly hideLabel?: boolean | undefined;
  /** Ping ring for in-motion states (motion-safe only). */
  readonly pulse?: boolean | undefined;
  /** Offsets the ping so neighbouring dots don't flash in lockstep. */
  readonly pulseDelayMs?: number | undefined;
  readonly labelClassName?: string | undefined;
}

export const StateDot = forwardRef<HTMLSpanElement, StateDotProps>(function StateDot(
  {
    tone = 'muted',
    label,
    hideLabel = false,
    pulse = false,
    pulseDelayMs = 0,
    className,
    labelClassName,
    ...rest
  },
  ref,
) {
  const hasLabel = label !== undefined && label !== null && label !== false && label !== '';
  const srOnly = hideLabel || !hasLabel;
  return (
    <span
      ref={ref}
      {...rest}
      data-tone={tone}
      data-pulse={pulse || undefined}
      className={cn('state-dot inline-flex items-center gap-x-2 text-xs text-ink2', className)}
    >
      <span className="relative flex size-2 shrink-0" aria-hidden="true">
        {pulse && (
          <span
            data-part="ping"
            className={cn(
              'absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping motion-reduce:hidden',
              DOT_BG[tone],
            )}
            style={pulseDelayMs > 0 ? { animationDelay: `${pulseDelayMs}ms` } : undefined}
          />
        )}
        <span className={cn('relative inline-flex size-2 rounded-full', DOT_BG[tone])} />
      </span>
      <span className={cn(srOnly && 'sr-only', labelClassName)}>
        {hasLabel ? label : DEFAULT_TONE_LABEL[tone]}
      </span>
    </span>
  );
});
StateDot.displayName = 'StateDot';

export type StatusIconStatus = 'success' | 'warning' | 'error' | 'info' | 'pending';

const STATUS_ICON: Readonly<Record<StatusIconStatus, LucideIcon>> = {
  success: CircleCheckIcon,
  warning: CircleAlertIcon,
  error: CircleXIcon,
  info: InfoIcon,
  pending: CircleDashedIcon,
};

const STATUS_TEXT: Readonly<Record<StatusIconStatus, string>> = {
  // Icons are graphics (3:1), so they use the full tone rather than the muted `text-*` label ink.
  success: 'text-[color:var(--good)]',
  warning: 'text-[color:var(--warn)]',
  error: 'text-[color:var(--bad)]',
  info: 'text-[color:var(--accent)]',
  pending: 'text-ink3',
};

export interface StatusIconProps extends Omit<SVGAttributes<SVGSVGElement>, 'children' | 'ref'> {
  readonly status: StatusIconStatus;
  /** Icon size in px. Defaults to 16. */
  readonly size?: number | undefined;
  /** Accessible name; without it the icon is decorative. */
  readonly label?: string | undefined;
  /** Slowly rotate the pending icon (motion-safe only). Defaults to true. */
  readonly spinPending?: boolean | undefined;
}

export const StatusIcon = forwardRef<SVGSVGElement, StatusIconProps>(function StatusIcon(
  { status, size = 16, label, spinPending = true, className, ...rest },
  ref,
) {
  const Icon = STATUS_ICON[status];
  const a11y = label
    ? ({ role: 'img', 'aria-label': label, 'aria-hidden': false } as const)
    : ({ 'aria-hidden': true } as const);
  return (
    <Icon
      ref={ref}
      {...rest}
      {...a11y}
      size={size}
      focusable="false"
      data-status={status}
      className={cn(
        'status-icon shrink-0',
        STATUS_TEXT[status],
        status === 'pending' &&
          spinPending &&
          'motion-safe:animate-spin motion-safe:[animation-duration:3s]',
        className,
      )}
    />
  );
});
StatusIcon.displayName = 'StatusIcon';
