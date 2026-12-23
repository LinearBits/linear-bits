import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRightIcon, CheckCircle2Icon, SparklesIcon } from 'lucide-react';
import { isPlainLeftClick } from '@/lib/navigation/plainLeftClick';
import { cn } from '@/lib/utils/cn';
import { handleLandingLinkClick, landingHref, type LandingNavigate } from './landingNav';

export interface LandingLinkProps {
  readonly href: string;
  readonly className?: string | undefined;
  readonly children: ReactNode;
  readonly onNavigate?: LandingNavigate | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly 'aria-label'?: string | undefined;
}

export function LandingLink({
  href,
  className,
  children,
  onNavigate,
  onClick,
  'aria-label': ariaLabel,
}: LandingLinkProps) {
  const resolved = landingHref(href);
  return (
    <a
      href={resolved}
      aria-label={ariaLabel}
      className={className}
      onClick={(event) => {
        if (isPlainLeftClick(event)) onClick?.();
        handleLandingLinkClick(resolved, event, onNavigate);
      }}
    >
      {children}
    </a>
  );
}

export function LandingSectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
  titleId,
  className,
}: {
  readonly eyebrow?: ReactNode;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
  readonly action?: ReactNode;
  readonly titleId?: string;
  readonly className?: string;
}) {
  return (
    <header className={cn('lb-sechead', className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? <p className="lb-eyebrow">{eyebrow}</p> : null}
        <h2 id={titleId} className="lb-sechead__title">
          {title}
        </h2>
        {subtitle ? <p className="lb-sechead__sub">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function LandingFeedbackBadge({
  tone = 'success',
  children,
  className,
}: {
  readonly tone?: 'success' | 'info' | 'warn';
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div role="status" aria-live="polite" className={cn('lb-feedback', className)} data-tone={tone}>
      <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export interface SegmentedTabItem<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly badge?: string;
  readonly icon?: ReactNode;
}

export function LandingSegmentedTabs<T extends string>({
  ariaLabel,
  items,
  value,
  onChange,
  panelId,
  className,
}: {
  readonly ariaLabel: string;
  readonly items: readonly SegmentedTabItem<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly panelId?: string;
  readonly className?: string;
}) {
  const baseId = useId();
  const refs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next === null) return;
    event.preventDefault();
    const target = items[next]!;
    onChange(target.id);
    refs.current[target.id]?.focus();
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('lb-tabs', className)}>
      {items.map((item, index) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[item.id] = el;
            }}
            id={`${baseId}-tab-${item.id}`}
            type="button"
            role="tab"
            tabIndex={selected ? 0 : -1}
            aria-selected={selected}
            aria-controls={panelId}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn('lb-tabs__btn', selected && 'is-active')}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge ? <span className="lb-tabs__badge">{item.badge}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Compact status bar rendered in place of marketing pricing walls for Pro & Staff
 * accounts so signed-in paying/admin members are never sold a plan they already hold.
 */
export function LandingActivePlanPill({
  isStaff,
  onNavigate,
}: {
  readonly isStaff: boolean;
  readonly onNavigate?: LandingNavigate;
}) {
  return (
    <section aria-label="Account plan status" className="lb-band lb-band--tight">
      <div className="lb-landing__container">
        <div className="lb-plan-pill">
          <div className="flex items-center gap-2.5">
            <span className="lb-plan-pill__icon" aria-hidden="true">
              <SparklesIcon className="size-4" />
            </span>
            <p className="text-sm text-foreground">
              <strong className="font-semibold">
                {isStaff ? 'Full interview studio access active' : 'LinearBits Pro active'}
              </strong>{' '}
              <span className="text-foreground-light">
                — all 7 courses, Medium &amp; Hard problems, Memory Rooms, Animations, Full-Stack
                Tech Prep, and AI Coach are unlocked.
              </span>
            </p>
          </div>
          {!isStaff && (
            <LandingLink
              href="/profile#billing"
              onNavigate={onNavigate}
              className="lb-btn lb-btn--ghost lb-btn--sm shrink-0"
            >
              Manage billing
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          )}
        </div>
      </div>
    </section>
  );
}
