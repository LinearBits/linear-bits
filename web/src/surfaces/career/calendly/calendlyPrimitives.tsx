import {
  useId,
  useRef,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { MessagesSquareIcon, XIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { initialsOf } from '@/lib/utils/initials';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { peerColor } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import type { CalendlyBookingStatus } from '@/platform';

/** One flat surface. `flush` drops the padding for lists that own their rows. */
export function CalCard({
  className,
  flush,
  children,
}: {
  className?: string;
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] shadow-theme-sm [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md',
        flush ? '' : 'p-3.5 sm:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A list of rows inside one bordered surface — the shape every owner list uses. */
export function CalList({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <ul
      className={cn(
        'divide-y divide-edge/80 overflow-hidden rounded-2xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] shadow-theme-sm [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md',
        className,
      )}
    >
      {children}
    </ul>
  );
}

/** Title + quiet meta on the left, the panel's primary action on the right. */
export function CalBar({
  title,
  meta,
  children,
}: {
  title?: string;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        {title ? <h2 className="text-sm font-semibold text-ink">{title}</h2> : null}
        {meta ? <p className="text-xs text-ink3">{meta}</p> : null}
      </div>
      {children ? (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export type CalChipTone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad';

// Token tints only: this app's Tailwind config maps colors to bare `var(--x)`, so
// slash-opacity utilities (`bg-accent/10`) generate nothing. Accent text on its own
// tint fails contrast, so `studio-accent-ink` mixes toward the body text.
const CHIP_TONE: Record<CalChipTone, string> = {
  neutral: 'bg-panel2 text-ink3',
  accent: 'bg-accentbg studio-accent-ink',
  good: 'bg-goodbg text-good',
  warn: 'bg-warnbg text-warn',
  bad: 'bg-badbg text-bad',
};

/** The one status/label pill for the scheduling surfaces. */
export function CalChip({
  tone = 'neutral',
  icon: Icon,
  className,
  children,
}: {
  tone?: CalChipTone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[0.6875rem] font-semibold leading-[1.2rem]',
        CHIP_TONE[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className="h-3 w-3" /> : null}
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="text-xs font-medium text-ink2">{label}</span>
      {children}
      {hint ? <span className="text-[0.6875rem] text-ink3">{hint}</span> : null}
    </label>
  );
}

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-9 w-full rounded-theme border border-edge bg-bg px-3 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-edge2 focus:ring-1 focus:ring-accent',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-9 rounded-theme border border-edge bg-bg px-3 text-sm text-ink outline-none transition focus:border-edge2 focus:ring-1 focus:ring-accent',
        className,
      )}
      {...props}
    />
  );
}

/**
 * Pick-one control that reads as a single segmented bar. A radiogroup, so it is
 * one tab stop with arrow-key movement — not N buttons to tab through.
 */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      next = (index + 1) % options.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      next = (index - 1 + options.length) % options.length;
    if (next === null) return;
    event.preventDefault();
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex flex-wrap gap-0.5 rounded-theme bg-panel2 p-0.5', className)}
    >
      {options.map((option, index) => {
        const selected = index === active;
        return (
          <button
            key={String(option.value)}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'rounded-[calc(var(--radius)-2px)] px-2.5 py-1 text-xs font-medium tabular-nums transition',
              selected ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3 hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** The one badge that marks interview event types, wherever they appear. */
export function InterviewBadge({ label = 'Interview' }: { label?: string }) {
  return (
    <CalChip tone="accent" icon={MessagesSquareIcon}>
      {label}
    </CalChip>
  );
}

/** The two outcomes a past confirmed booking can be marked with — shared so
 * `useBookingsList` and `BookingDetailSheet` can't drift into two different
 * unions of the same two strings. */
export type AttendanceOutcome = 'completed' | 'no_show';

/** Booking-status → chip, shared by the bookings row and its detail sheet.
 * `confirmed` is deliberately absent: the list treats "no badge" as the active state. */
export const BOOKING_STATUS_META: Partial<
  Record<CalendlyBookingStatus, { label: string; tone: CalChipTone }>
> = {
  canceled: { label: 'Canceled', tone: 'neutral' },
  completed: { label: 'Completed', tone: 'good' },
  no_show: { label: 'No-show', tone: 'warn' },
};

/**
 * Initials avatar with a color hashed from `seed`, auto-contrasting its text.
 * Reuses the collab roster's identity-color system (`peerColor` + the
 * `.peer-avatar` lch-contrast trick) rather than a second hand-synced copy —
 * `index: -1` always takes that function's hash-fallback branch.
 */
export function CalAvatar({
  name,
  seed,
  className,
}: {
  name: string;
  seed: string;
  className?: string;
}) {
  const bg = peerColor(seed || name || '?', -1);
  return (
    <span
      aria-hidden
      className={cn(
        'peer-avatar grid shrink-0 place-items-center rounded-full text-xs font-bold',
        className ?? 'h-8 w-8',
      )}
      style={{ background: bg, ['--peer-bg' as string]: bg }}
    >
      {initialsOf(name)}
    </span>
  );
}

export function CalEmpty({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto my-8 flex max-w-xs flex-col items-center gap-2.5 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-panel2 text-ink3 [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </span>
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink3">{body}</p>
      </div>
      {action}
    </div>
  );
}

/** Centered spinner shared by every panel's first load. */
export function CalLoading() {
  return (
    <div className="flex items-center justify-center py-16" role="status">
      <span
        aria-hidden
        className="h-5 w-5 animate-spin rounded-full border-2 border-edge border-t-accent motion-reduce:animate-none"
      />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/**
 * Right-side slide-over sheet for browsing a single record's full detail
 * (currently: booking detail). Scrim click and Escape both dismiss; focus is
 * trapped inside while open and restored to the trigger on close.
 */
export function CalSheet({
  open,
  onClose,
  icon,
  title,
  description,
  children,
  footer,
  width = 'w-[min(96vw,30rem)]',
  restoreFocusRef,
  restoreFocusSelector,
}: {
  open: boolean;
  onClose: () => void;
  icon?: LucideIcon;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  restoreFocusSelector?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    ...(restoreFocusRef ? { restoreFocusRef } : {}),
    ...(restoreFocusSelector ? { restoreFocusSelector } : {}),
  });

  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;
  const Icon = icon;
  return createPortal(
    <div
      className="cal-sheet-scrim fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px]"
      onPointerDown={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        {...(description ? { 'aria-describedby': descriptionId } : {})}
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          'cal-sheet cal-sheet--in absolute inset-y-0 end-0 flex flex-col border-s border-edge bg-panel shadow-theme-xl outline-none',
          width,
        )}
      >
        <header className="flex shrink-0 items-center gap-2.5 border-b border-edge px-4 py-2.5">
          {Icon ? (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink">
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-sm font-semibold text-ink">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="truncate text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="grid size-9 shrink-0 place-items-center rounded-full text-ink3 transition-[color,background-color,transform] hover:bg-panel2 hover:text-ink active:scale-[0.95] pointer-coarse:size-11"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-edge bg-panel2 px-4 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
