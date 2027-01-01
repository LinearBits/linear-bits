/**
 * Compact studio chrome primitives — ported patterns from Supabase Studio
 * (meta headers, micro badges, status chips, dashed empties, collapsible sections).
 */
import { ChevronRightIcon, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { studioChrome } from './studioChrome';

export function StudioMetaLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cn(studioChrome.metaLabel, className)}>{children}</span>;
}

type BadgeTone = 'default' | 'success' | 'warning' | 'destructive';

const BADGE_TONE: Record<BadgeTone, string> = {
  default: 'border-border bg-muted/60 text-muted-foreground',
  success: 'border-good/35 bg-good/10 text-good',
  warning: 'border-warn/40 bg-warnbg text-warn',
  destructive: 'border-bad/40 bg-badbg text-bad',
};

export function StudioBadge({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return <span className={cn(studioChrome.badge, BADGE_TONE[tone], className)}>{children}</span>;
}

type ChipTone = 'default' | 'success' | 'warning' | 'destructive' | 'accent';

const CHIP_VALUE_TONE: Record<ChipTone, string> = {
  default: 'bg-card text-ink',
  success: 'bg-good/10 text-good',
  warning: 'bg-warnbg text-warn',
  destructive: 'bg-badbg text-bad',
  accent: 'bg-primary/10 studio-accent-ink',
};

export function StudioStatusChip({
  label,
  value,
  tone = 'default',
  className,
}: {
  label: string;
  value: ReactNode;
  tone?: ChipTone;
  className?: string;
}) {
  return (
    <span className={cn(studioChrome.statusChip, className)}>
      <span className={studioChrome.statusChipLabel}>{label}</span>
      <span className={cn(studioChrome.statusChipValue, CHIP_VALUE_TONE[tone])}>{value}</span>
    </span>
  );
}

export function StudioEmpty({
  title,
  description,
  icon: Icon,
  action,
  className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(studioChrome.empty, className)}>
      {Icon ? (
        <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      ) : null}
      <p className="text-xs font-medium text-ink">{title}</p>
      {description ? (
        <p className="max-w-[16rem] text-xs text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export function StudioSection({
  title,
  defaultOpen = false,
  children,
  className,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn('studio-section', className)}>
      <button
        tabIndex={0}
        type="button"
        className={studioChrome.sectionTrigger}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronRightIcon
          className={cn('h-3.5 w-3.5 shrink-0 transition-transform', open && 'rotate-90')}
          strokeWidth={1.5}
          aria-hidden
        />
        {title}
      </button>
      {open ? <div className="studio-section__body pt-2">{children}</div> : null}
    </div>
  );
}

/** Shared switch row — one implementation for room controls, appearance, prep defaults. */
export function StudioToggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: ReactNode;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  // Name the switch off the rendered label rather than an `ariaLabel` prop: several
  // call sites pass JSX (icon + text), which a string prop would force them to
  // duplicate and then drift from.
  const labelId = useId();
  const hintId = useId();
  return (
    <div className="interview-toggle flex items-center justify-between gap-2 py-0.5">
      <span className="min-w-0">
        <span id={labelId} className={cn('block text-ink2', chromeText.sm)}>
          {label}
        </span>
        {hint ? (
          <span id={hintId} className={cn('block text-muted-foreground', chromeText.xs)}>
            {hint}
          </span>
        ) : null}
      </span>
      <button
        tabIndex={0}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={hint ? hintId : undefined}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors',
          // The 16px track is the visual, not the target: an overlay pseudo-element
          // lifts the pointer target to 24px without moving `interview-toggle__switch`
          // (and its `aria-checked`) off the button, which theme.css selects on.
          "after:absolute after:inset-x-0 after:top-1/2 after:h-6 after:-translate-y-1/2 after:content-['']",
          'interview-toggle__switch',
          checked ? 'bg-primary' : 'bg-edge',
        )}
      >
        <span
          className={cn(
            'inline-block h-3 w-3 rounded-full transition-transform',
            checked ? 'bg-[var(--accent-contrast)]' : 'bg-surface',
            'interview-toggle__thumb',
            checked ? 'translate-x-3.5' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}
