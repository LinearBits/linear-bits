import { useRef, useState, type ReactNode } from 'react';
import { CheckCircle2Icon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useAppHeader } from '../chrome/AppHeaderContext';
import { LandingBreadcrumb, type LandingCrumb, type LandingSubNavItem } from './LandingBreadcrumb';
import {
  handleLandingLinkClick,
  isPlainLeftClick,
  landingHref,
  type LandingNavigate,
} from './landingNav';

export type LandingPillar = 'platform' | 'learn' | 'jobs' | 'erp';

export function LandingLink({
  href,
  className,
  children,
  onNavigate,
  onClick,
  'aria-label': ariaLabel,
}: {
  readonly href: string;
  readonly className?: string | undefined;
  readonly children: ReactNode;
  readonly onNavigate?: LandingNavigate | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly 'aria-label'?: string | undefined;
}) {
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

export function LandingShellFrame({
  level,
  pillar,
  signedIn = false,
  crumbs = [],
  subNav,
  header,
  footer,
  onNavigate,
  testId,
  className,
  children,
  hideAppHeader = true,
}: {
  readonly level: 1 | 2 | 3;
  readonly pillar: LandingPillar;
  readonly signedIn?: boolean;
  readonly crumbs?: readonly LandingCrumb[] | undefined;
  readonly subNav?: readonly LandingSubNavItem[] | undefined;
  readonly header?: ReactNode | ((ctx: { scrolled: boolean }) => ReactNode);
  readonly footer?: ReactNode;
  readonly onNavigate?: LandingNavigate | undefined;
  readonly testId?: string | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
  readonly hideAppHeader?: boolean | undefined;
}) {
  useAppHeader({ variant: 'none', enabled: hideAppHeader });
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);

  return (
    <div
      className={cn('lb-landing', className)}
      data-pillar={pillar}
      data-level={level}
      data-signed-in={signedIn ? 'true' : 'false'}
      data-testid={testId}
    >
      <div
        className="lb-landing__scroll"
        onScroll={(event) => {
          const next = event.currentTarget.scrollTop > 8;
          if (next === scrolledRef.current) return;
          scrolledRef.current = next;
          setScrolled(next);
        }}
      >
        {typeof header === 'function' ? header({ scrolled }) : header}
        <LandingBreadcrumb level={level} crumbs={crumbs} subNav={subNav} onNavigate={onNavigate} />
        <main id="main-content" tabIndex={-1} className="lb-landing__body outline-none">
          {children}
        </main>
        {footer}
      </div>
    </div>
  );
}
