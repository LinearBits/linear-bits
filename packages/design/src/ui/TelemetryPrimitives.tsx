/**
 * Supabase Studio telemetry primitives:
 * - `TimestampInfo`: compact monospace timestamp with interactive click-to-copy
 *   popover (`UTC`, local timezone unless it is UTC, relative, ISO with dotted leader rows)
 * - `StatusCode`: compact monospace HTTP / check status pill
 * - `MetricCard` compound card with loading skeleton context, link chevron, and sparkline.
 */
import { ChevronRightIcon } from 'lucide-react';
import { createContext, useContext, useEffect, useId, useState, type HTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { copyToClipboard } from './copyToClipboard';
import { SparklineSvg } from './MicroViz';
import { relativeTime } from './relativeTime';
import { Skeleton } from './Skeleton';
import type { UiTone } from './tone';
import { focusRing } from './typography';
import { useAnchoredPopover } from './useAnchoredPopover';

/* ── TimestampInfo ── */

function toDate(value: string | number | Date): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    // Support both milliseconds and 16-digit unix microseconds (Supabase logs format).
    const ms = String(Math.trunc(value)).length === 16 ? value / 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatIsoPart(date: Date, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function CopyableTimestampRow({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const t = window.setTimeout(() => setCopied(false), 1200);
    return () => window.clearTimeout(t);
  }, [copied]);

  const onCopy = () => {
    copyToClipboard(value, () => setCopied(true));
  };

  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onCopy}
      className={cn(
        'group flex w-full items-center gap-2 rounded-[4px] px-2 py-1 text-start font-mono text-xs transition-colors hover:bg-panel2',
        copied && 'bg-panel2',
      )}
    >
      <span className="shrink-0 text-ink3">{label}</span>
      <span aria-hidden="true" className="h-px min-w-3 flex-1 border-b border-dashed border-edge" />
      <span
        className={cn('shrink-0 tabular-nums', copied ? 'font-medium text-accent' : 'text-ink')}
      >
        {copied ? 'Copied!' : value}
      </span>
    </button>
  );
}

export interface TimestampInfoProps {
  readonly value: string | number | Date;
  readonly displayAs?: 'local' | 'utc' | 'relative' | undefined;
  readonly label?: string | undefined;
  readonly timeZone?: string | undefined;
  readonly className?: string | undefined;
}

/** Monospace timestamp with dashed underline; click/focus reveals UTC, local, relative & ISO click-to-copy rows. */
export function TimestampInfo({
  value,
  displayAs = 'local',
  label,
  timeZone,
  className,
}: TimestampInfoProps) {
  const date = toDate(value);
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const { anchorRef, panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => setOpen(false),
    align: 'left',
    placement: 'below',
    panelWidth: 288,
    gap: 6,
  });

  if (!date) return null;

  const iso = date.toISOString();
  const utcFormatted = formatIsoPart(date, 'UTC');
  const localTz = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Local';
  const localFormatted = formatIsoPart(date, timeZone);
  const localIsUtc = /^(?:etc\/)?utc$/i.test(localTz);
  const rel = relativeTime(iso) || utcFormatted;

  const triggerText =
    label ?? (displayAs === 'utc' ? utcFormatted : displayAs === 'relative' ? rel : localFormatted);

  return (
    <>
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          focusRing,
          'inline-flex items-center border-b border-dashed border-transparent font-mono text-xs tabular-nums text-ink2 transition-colors hover:border-ink3 hover:text-ink',
          className,
        )}
      >
        <time dateTime={iso}>{triggerText}</time>
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              id={popoverId}
              role="dialog"
              aria-modal="false"
              aria-label="Timestamp details"
              style={panelStyle}
              className="fixed z-[var(--z-popover,400)] w-72 rounded-[var(--radius)] border border-edge bg-panel p-1.5 shadow-lg"
            >
              <div className="mb-1 flex items-center justify-between px-2 py-0.5 text-[12px] font-mono uppercase tracking-[0.06em] text-ink3">
                <span>Timestamp</span>
                <span>Click row to copy</span>
              </div>
              <CopyableTimestampRow label="UTC" value={utcFormatted} />
              {localIsUtc ? null : <CopyableTimestampRow label={localTz} value={localFormatted} />}
              <CopyableTimestampRow label="Relative" value={rel} />
              <CopyableTimestampRow label="ISO" value={iso} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/* ── StatusCode ── */

export interface StatusCodeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly code: number | string;
  readonly tone?: UiTone | undefined;
}

function inferStatusTone(code: number | string): UiTone {
  const numeric = typeof code === 'number' ? code : Number.parseInt(String(code), 10);
  if (!Number.isNaN(numeric)) {
    if (numeric >= 200 && numeric < 300) return 'good';
    if (numeric >= 300 && numeric < 400) return 'accent';
    if (numeric >= 400 && numeric < 500) return 'warn';
    if (numeric >= 500) return 'bad';
  }
  return 'default';
}

const STATUS_CODE_CLS: Record<UiTone, string> = {
  default: 'border-edge bg-panel2 text-ink2',
  muted: 'border-edge bg-surface-75 text-ink3',
  accent: 'border-accent/35 bg-accent/10 text-accent',
  good: 'border-good/35 bg-good/10 text-good',
  warn: 'border-warn/40 bg-warnbg text-warn',
  bad: 'border-bad/40 bg-badbg text-bad',
};

export function StatusCode({ code, tone, className, ...props }: StatusCodeProps) {
  const resolvedTone = tone ?? inferStatusTone(code);
  return (
    <span
      data-slot="status-code"
      data-tone={resolvedTone}
      className={cn(
        'inline-flex h-5 items-center rounded-[4px] border px-1.5 font-mono text-[12px] font-medium leading-none tabular-nums',
        STATUS_CODE_CLS[resolvedTone],
        className,
      )}
      {...props}
    >
      {code}
    </span>
  );
}

/* ── Compound MetricCard ── */

interface MetricCardCtx {
  readonly isLoading: boolean;
}

const MetricCardContext = createContext<MetricCardCtx>({ isLoading: false });

export interface MetricCardProps extends HTMLAttributes<HTMLDivElement> {
  readonly isLoading?: boolean | undefined;
}

export function MetricCard({ isLoading = false, className, children, ...props }: MetricCardProps) {
  return (
    <MetricCardContext.Provider value={{ isLoading }}>
      <div
        data-slot="metric-card"
        className={cn(
          'group flex min-w-0 flex-col gap-2 rounded-[var(--card-radius,var(--radius))] border border-edge bg-panel [background-image:var(--card-sheen,none)] p-3.5 text-ink shadow-[var(--card-shadow,none)] transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-border-control-hover hover:shadow-[var(--card-shadow-hover,none)] motion-reduce:transition-none',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </MetricCardContext.Provider>
  );
}

export function MetricCardHeader({
  href,
  onNavigate,
  linkLabel = 'View details',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  readonly href?: string | undefined;
  readonly onNavigate?: (() => void) | undefined;
  readonly linkLabel?: string | undefined;
}) {
  return (
    <div
      data-slot="metric-card-header"
      className={cn('flex items-center justify-between gap-2', className)}
      {...props}
    >
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
      {href ? (
        <a
          href={href}
          aria-label={linkLabel}
          className={cn(
            focusRing,
            'grid size-5 shrink-0 place-items-center rounded text-ink3 transition-colors group-hover:text-ink hover:bg-panel2',
          )}
        >
          <ChevronRightIcon
            className="size-3.5 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 motion-reduce:transition-none rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
        </a>
      ) : onNavigate ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onNavigate}
          aria-label={linkLabel}
          className={cn(
            focusRing,
            'grid size-5 shrink-0 place-items-center rounded text-ink3 transition-colors group-hover:text-ink hover:bg-panel2',
          )}
        >
          <ChevronRightIcon
            className="size-3.5 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 motion-reduce:transition-none rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      ) : null}
    </div>
  );
}

export function MetricCardIcon({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      aria-hidden="true"
      className={cn('shrink-0 text-ink3 [&>svg]:size-3.5', className)}
      {...props}
    />
  );
}

export function MetricCardLabel({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      data-slot="metric-card-label"
      className={cn('truncate text-xs font-medium text-ink2', className)}
      {...props}
    />
  );
}

export function MetricCardContent({
  orientation = 'vertical',
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  readonly orientation?: 'horizontal' | 'vertical' | undefined;
}) {
  return (
    <div
      data-slot="metric-card-content"
      className={cn(
        'flex min-w-0 gap-1.5',
        orientation === 'horizontal' ? 'flex-row items-baseline justify-between' : 'flex-col',
        className,
      )}
      {...props}
    />
  );
}

export function MetricCardValue({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  const { isLoading } = useContext(MetricCardContext);
  if (isLoading) return <Skeleton className="h-6 w-24 rounded-[4px]" />;
  return (
    <span
      data-slot="metric-card-value"
      className={cn(
        'text-xl font-semibold leading-tight tracking-tight tabular-nums text-ink',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function MetricCardDifferential({
  variant = 'default',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  readonly variant?: 'positive' | 'negative' | 'default' | undefined;
}) {
  const { isLoading } = useContext(MetricCardContext);
  if (isLoading) return <Skeleton className="h-4 w-14 rounded-[4px]" />;
  return (
    <span
      data-slot="metric-card-differential"
      className={cn(
        'font-mono text-xs font-medium tabular-nums',
        variant === 'positive' ? 'text-good' : variant === 'negative' ? 'text-bad' : 'text-ink3',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function MetricCardSparkline({
  values,
  tone = 'accent',
  className,
}: {
  readonly values?: readonly number[] | undefined;
  readonly tone?: UiTone | undefined;
  readonly className?: string | undefined;
}) {
  const { isLoading } = useContext(MetricCardContext);
  if (isLoading) return <Skeleton className={cn('h-10 w-full rounded-[4px]', className)} />;
  if (!values || values.length === 0) return null;
  return (
    <div className={cn('w-full pt-1', className)}>
      <SparklineSvg values={values} width={140} height={32} tone={tone} className="w-full" />
    </div>
  );
}
