import {
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleAlertIcon,
  InfoIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import { ProgressRingSvg, SparklineSvg } from '@linearbits/design/ui/MicroViz';
import { Skeleton } from '@linearbits/design/ui/Skeleton';
import type { UiTone } from '@linearbits/design/ui/tone';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import type { ModuleTone } from '../module';

function readPersistedBool(key: string | undefined, fallback: boolean): boolean {
  if (!key || typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // Ignore storage failures
  }
  return fallback;
}

function writePersistedBool(key: string | undefined, value: boolean): void {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // Ignore storage failures
  }
}

function moduleToneToUiTone(tone: ModuleTone | undefined): UiTone {
  if (tone === 'good' || tone === 'warn' || tone === 'bad' || tone === 'accent') return tone;
  return 'default';
}

export interface CardProps {
  readonly title?: ReactNode;
  readonly eyebrow?: ReactNode;
  readonly subtitle?: ReactNode;
  readonly actions?: ReactNode;
  /** Compact inline summary chip/value shown in the header, especially useful when collapsed. */
  readonly summary?: ReactNode;
  /** Enables a persistent hide/show toggle on the card body. */
  readonly collapsible?: boolean | undefined;
  /** Initial expanded state when `collapsible` is true (default `true`). */
  readonly defaultOpen?: boolean | undefined;
  /** Optional `localStorage` key to remember collapsed/expanded state. */
  readonly persistKey?: string | undefined;
  readonly children?: ReactNode;
  readonly className?: string | undefined;
  /** The title's heading level; `h3` by default. */
  readonly headingLevel?: 1 | 2 | 3 | 4 | 5 | 6 | undefined;
}

/** Compact, optionally collapsible token-bound surface card matching LinearBits' native panel chrome. */
export function Card({
  title,
  eyebrow,
  subtitle,
  actions,
  summary,
  collapsible = false,
  defaultOpen = true,
  persistKey,
  children,
  className,
  headingLevel = 3,
}: CardProps) {
  const bodyId = useId();
  const [open, setOpen] = useState<boolean>(() =>
    collapsible ? readPersistedBool(persistKey, defaultOpen) : true,
  );
  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    writePersistedBool(persistKey, next);
  };
  const hasHeader = Boolean(title || eyebrow || subtitle || actions || summary || collapsible);
  const Heading = `h${headingLevel}` as const;
  return (
    <section
      className={cn(
        'min-w-0 rounded-[var(--card-radius,var(--radius))] border border-edge bg-panel [background-image:var(--card-sheen,none)] p-3.5 text-ink shadow-[var(--card-shadow,none)]',
        className,
      )}
    >
      {hasHeader ? (
        <header
          className={cn(
            'flex items-center justify-between gap-2',
            (!collapsible || open) && children ? 'mb-2' : 'mb-0',
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {collapsible ? (
              <button
                tabIndex={0}
                type="button"
                onClick={toggleOpen}
                aria-expanded={open}
                aria-controls={bodyId}
                aria-label={open ? 'Collapse section' : 'Expand section'}
                className={cn(
                  focusRing,
                  'grid size-6 shrink-0 place-items-center rounded-md border border-edge/70 bg-panel2/60 text-ink3 transition-colors hover:border-accent/40 hover:text-ink pointer-coarse:size-11',
                )}
              >
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn(
                    'size-3.5 transition-transform duration-150',
                    !open && '-rotate-90',
                  )}
                />
              </button>
            ) : null}
            <div className="min-w-0 space-y-0.5">
              {eyebrow ? (
                <p className="text-[12px] font-semibold uppercase leading-none tracking-wider text-ink3">
                  {eyebrow}
                </p>
              ) : null}
              {title ? (
                <Heading className="truncate text-sm font-semibold leading-snug text-ink">
                  {title}
                </Heading>
              ) : null}
              {subtitle && (!collapsible || open) ? (
                <p className="text-xs leading-snug text-ink3">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {summary ? (
            <div className="shrink-0 text-xs font-medium tabular-nums text-ink3">{summary}</div>
          ) : null}
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </header>
      ) : null}
      {collapsible ? (
        <div id={bodyId} hidden={!open}>
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

const BADGE_TONES: Record<ModuleTone, string> = {
  neutral: 'border-border-strong bg-surface-75 text-ink2',
  accent: 'border-border-brand bg-accent/10 text-accent',
  good: 'border-good/35 bg-good/10 text-good',
  warn: 'border-border-warning bg-warn/10 text-warn',
  bad: 'border-border-destructive bg-bad/10 text-bad',
};

export interface BadgeProps {
  readonly tone?: ModuleTone | undefined;
  readonly children?: ReactNode;
  readonly className?: string | undefined;
}

/** Compact pill badge aligned with LinearBits status and metadata chips. */
export function Badge({ tone = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium leading-tight',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const CALLOUT_TONES: Record<ModuleTone, string> = {
  neutral: 'border-edge bg-surface-75 text-ink2',
  accent: 'border-accent/35 bg-accent/8 text-ink',
  good: 'border-good/40 bg-good/10 text-ink',
  warn: 'border-warn/45 bg-warnbg text-ink',
  bad: 'border-bad/45 bg-badbg text-ink',
};

const CALLOUT_ICON_TILES: Record<ModuleTone, string> = {
  neutral: 'border border-border-default bg-surface-200 text-ink2',
  accent: 'bg-primary-solid text-primary-solid-foreground',
  good: 'bg-good text-[var(--good-contrast)]',
  warn: 'bg-warn text-[var(--warn-contrast)]',
  bad: 'bg-bad text-[var(--bad-contrast)]',
};

const CALLOUT_ICONS = {
  neutral: InfoIcon,
  accent: InfoIcon,
  good: CheckCircle2Icon,
  warn: TriangleAlertIcon,
  bad: CircleAlertIcon,
};

export interface CalloutProps {
  readonly tone?: ModuleTone | undefined;
  readonly title?: ReactNode;
  readonly actions?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string | undefined;
  /** `alert` or `status` for a notice that should be announced. */
  readonly role?: string | undefined;
  readonly [aria: `aria-${string}`]: string | number | boolean | undefined;
}

/** Inline Studio admonition banner for module panels and screens; `role` and `aria-*` pass through. */
export function Callout({
  tone = 'neutral',
  title,
  actions,
  children,
  className,
  ...aria
}: CalloutProps) {
  const Icon = CALLOUT_ICONS[tone];
  return (
    <div
      {...aria}
      className={cn(
        '@container min-w-0 border px-3.5 py-2.5 text-xs leading-relaxed wrap-anywhere',
        RADIUS_SHELL,
        CALLOUT_TONES[tone],
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            'mt-0.5 grid size-5 shrink-0 place-items-center rounded-[4px]',
            CALLOUT_ICON_TILES[tone],
          )}
        >
          <Icon className="size-3" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2 @md:flex-row @md:items-center @md:justify-between">
          <div className="min-w-0 flex-1 space-y-0.5">
            {title ? (
              <div className="text-[13px] font-medium leading-snug text-ink">{title}</div>
            ) : null}
            {children}
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  readonly label?: ReactNode;
  readonly options: readonly SelectOption[];
}

/** Accessible token-bound select control. */
export function Select({ label, options, className, id, ...rest }: SelectProps) {
  const selectEl = (
    <select
      id={id}
      className={cn(
        focusRing,
        RADIUS_CTRL,
        'shared-input h-9 w-full min-w-0 cursor-pointer border-0 raised-control-surface px-2.5 text-sm transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:min-h-11',
        'aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-bad aria-[invalid=true]:focus-visible:ring-2 aria-[invalid=true]:focus-visible:ring-bad',
        className,
      )}
      {...rest}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
  if (!label) return selectEl;
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium wrap-anywhere text-ink2">
      <span>{label}</span>
      {selectEl}
    </label>
  );
}

type WithDataAttributes<Attributes> = Attributes & {
  readonly [attribute: `data-${string}`]: string | undefined;
};

export interface TabItem<Id extends string = string> {
  readonly id: Id;
  readonly label: ReactNode;
  readonly count?: number | undefined;
  /** Drawn before the label; mark it `aria-hidden`. */
  readonly icon?: ReactNode;
  /** Drawn after the label, such as a plan lock. */
  readonly badge?: ReactNode;
  /** Neighbors with the same group share one wrapper, which `groupProps` can mark. */
  readonly group?: string | undefined;
  /** This tab's own id, name, panel, or class, when `idPrefix` does not fit. */
  readonly buttonProps?:
    | WithDataAttributes<
        Omit<
          React.ButtonHTMLAttributes<HTMLButtonElement>,
          'aria-selected' | 'children' | 'onClick' | 'role' | 'tabIndex' | 'type'
        >
      >
    | undefined;
}

export interface TabsProps<Id extends string = string> {
  readonly items: readonly TabItem<Id>[];
  readonly value: Id;
  readonly onChange: (id: Id) => void;
  readonly className?: string | undefined;
  /**
   * Gives each tab the id `tabPanelProps(idPrefix, id)['aria-labelledby']` and
   * points its `aria-controls` at the panel spread with `tabPanelProps`.
   */
  readonly idPrefix?: string | undefined;
  /** Names the tab list. */
  readonly 'aria-label'?: string | undefined;
  /** The open view is not in this bar: no tab reads as selected, and `value` is only the tab stop. */
  readonly noneSelected?: boolean | undefined;
  /** Drops the bar's look but keeps its behavior, for a surface with its own theme. */
  readonly unstyled?: boolean | undefined;
  /** Attributes for the wrapper around each `group` of tabs. */
  readonly groupProps?:
    ((group: string) => WithDataAttributes<React.HTMLAttributes<HTMLDivElement>>) | undefined;
}

const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
const tabPanelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/** Spread on the panel a `Tabs` with the same `idPrefix` controls. */
export function tabPanelProps(
  idPrefix: string,
  id: string,
): { readonly id: string; readonly role: 'tabpanel'; readonly 'aria-labelledby': string } {
  return { id: tabPanelId(idPrefix, id), role: 'tabpanel', 'aria-labelledby': tabId(idPrefix, id) };
}

const TAB_STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

/**
 * Token-bound tab bar for switching module views, keyed like the WAI-ARIA tabs
 * pattern: one tab stop, arrow keys (mirrored right to left), Home and End
 * move to a tab and select it.
 */
export function Tabs<Id extends string = string>({
  items,
  value,
  onChange,
  className,
  idPrefix,
  'aria-label': ariaLabel,
  noneSelected = false,
  unstyled = false,
  groupProps,
}: TabsProps<Id>) {
  const stop = items.find((item) => item.id === value) ?? items[0];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    const from = tabs.indexOf(event.target as HTMLButtonElement);
    if (from < 0) return;
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    let to: number;
    if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = tabs.length - 1;
    else {
      const step = TAB_STEP[event.key];
      if (step === undefined) return;
      to = (from + (rtl ? -step : step) + tabs.length) % tabs.length;
    }
    const item = items[to];
    if (!item) return;
    event.preventDefault();
    tabs[to]?.focus();
    if (noneSelected || item.id !== value) onChange(item.id);
  };
  const renderTab = (item: TabItem<Id>) => {
    const active = !noneSelected && item.id === value;
    const own = item.buttonProps;
    const look = unstyled
      ? own?.className
      : cn(
          focusRing,
          'inline-flex min-h-9 items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs font-medium transition-colors pointer-coarse:min-h-11',
          active ? 'border-ink text-ink' : 'border-transparent text-ink2 hover:text-ink',
          own?.className,
        );
    return (
      <button
        key={item.id}
        {...(idPrefix
          ? {
              id: tabId(idPrefix, item.id),
              'aria-controls': tabPanelId(idPrefix, item.id),
            }
          : {})}
        {...own}
        type="button"
        role="tab"
        aria-selected={active}
        tabIndex={item.id === stop?.id ? 0 : -1}
        onClick={() => onChange(item.id)}
        className={look}
      >
        {item.icon}
        <span>{item.label}</span>
        {item.count !== undefined ? (
          <span className="rounded-full bg-bg/70 px-1.5 py-0.5 text-[12px] text-ink3">
            {item.count}
          </span>
        ) : null}
        {item.badge}
      </button>
    );
  };
  const runs: { group: string | undefined; tabs: TabItem<Id>[] }[] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    if (last && last.group === item.group) last.tabs.push(item);
    else runs.push({ group: item.group, tabs: [item] });
  }
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={
        unstyled
          ? className
          : cn(
              'inline-flex max-w-full flex-wrap items-center gap-1 border-b border-edge',
              className,
            )
      }
    >
      {runs.map(({ group, tabs }, index) => {
        if (group === undefined) return tabs.map(renderTab);
        const wrapper = groupProps?.(group);
        return (
          <div
            key={`${group}-${index}`}
            {...wrapper}
            className={
              unstyled
                ? wrapper?.className
                : cn('inline-flex flex-wrap items-center gap-1', wrapper?.className)
            }
          >
            {tabs.map(renderTab)}
          </div>
        );
      })}
    </div>
  );
}

export interface StatCardProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly hint?: ReactNode;
  /** Optional delta pill tucked inline on the right of the label row (e.g. "+12%"). */
  readonly delta?: { readonly value: string; readonly tone?: ModuleTone | undefined } | undefined;
  /** Optional inline sparkline values filling the right-hand space of the tile. */
  readonly sparkline?: readonly number[] | undefined;
  /** Optional 0–100 completion progress rendered as a compact circular SVG ring. */
  readonly progress?: number | undefined;
  readonly tone?: ModuleTone | undefined;
  readonly isLoading?: boolean | undefined;
  readonly className?: string | undefined;
}

/** Ultra-compact Studio metric tile with optional inline sparkline / ring micro-viz. */
export function StatCard({
  label,
  value,
  hint,
  delta,
  sparkline,
  progress,
  tone = 'neutral',
  isLoading = false,
  className,
}: StatCardProps) {
  const vizTone = moduleToneToUiTone(tone === 'neutral' ? 'accent' : tone);
  return (
    <div
      className={cn(
        'flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius,var(--radius))] border border-edge bg-panel [background-image:var(--card-sheen,none)] p-3.5 shadow-[var(--card-shadow,none)] transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-border-control-hover hover:shadow-[var(--card-shadow-hover,none)] motion-reduce:transition-none',
        tone === 'bad' && 'border-bad/40',
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="break-words text-xs font-medium text-ink2">{label}</p>
          {!isLoading && delta ? (
            <Badge tone={delta.tone ?? 'neutral'} className="px-1.5 py-0 text-[12px]">
              {delta.value}
            </Badge>
          ) : null}
        </div>
        {isLoading ? (
          <Skeleton className="mt-1.5 h-6 w-20 rounded-[4px]" />
        ) : (
          <p className="mt-0.5 break-words text-xl font-semibold leading-tight tracking-tight tabular-nums text-ink">
            {value}
          </p>
        )}
        {hint ? <p className="mt-0.5 text-xs text-ink3">{hint}</p> : null}
      </div>
      {isLoading ? (
        <Skeleton className="h-6 w-14 rounded-[4px]" />
      ) : sparkline && sparkline.length > 0 ? (
        <SparklineSvg values={sparkline} width={56} height={22} tone={vizTone} />
      ) : progress !== undefined ? (
        <ProgressRingSvg value={progress} max={100} size={28} tone={vizTone} showLabel />
      ) : null}
    </div>
  );
}
