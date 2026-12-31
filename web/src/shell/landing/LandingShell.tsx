import { useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { LandingBreadcrumb, type LandingCrumb, type LandingSubNavItem } from './LandingBreadcrumb';
import { LandingFooter } from './LandingFooter';
import { LandingHeader, type LandingPillar } from './LandingHeader';
import type { LandingNavigate } from './landingNav';
import { useLandingViewerState, type LandingViewerState } from './useLandingViewerState';
import './landing-shell.css';

export interface LandingShellProps {
  /** Hierarchy depth: 1 = Learn (/) or company (/company), 2 = Product (/jobs/overview, /erp/site), 3 = Deep feature/module. */
  readonly level: 1 | 2 | 3;
  readonly pillar: LandingPillar;
  readonly crumbs?: readonly LandingCrumb[] | undefined;
  readonly subNav?: readonly LandingSubNavItem[] | undefined;
  readonly onNavigate?: LandingNavigate | undefined;
  /** Optional custom attribute or testid on the root frame. */
  readonly testId?: string | undefined;
  readonly className?: string | undefined;
  /** Optional children or render-prop receiving the resolved session/plan viewer state. */
  readonly children: ReactNode | ((viewer: LandingViewerState) => ReactNode);
  /** Disable suppressing AppHeader when embedded inside a preview/test harness. */
  readonly hideAppHeader?: boolean | undefined;
}

/**
 * Shared marketing & overview frame used across all 3 products (Learn, Jobs, Open ERP).
 * Suppresses the workspace AppHeader, renders one cohesive sticky header + optional
 * 3-level wayfinding breadcrumb + single scrollable content viewport + compact footer.
 */
export function LandingShell({
  level,
  pillar,
  crumbs = [],
  subNav,
  onNavigate,
  testId,
  className,
  children,
  hideAppHeader = true,
}: LandingShellProps) {
  useAppHeader({ variant: 'none', enabled: hideAppHeader });
  const viewer = useLandingViewerState();
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);

  return (
    <div
      className={cn('lb-landing', className)}
      data-pillar={pillar}
      data-level={level}
      data-signed-in={viewer.signedIn ? 'true' : 'false'}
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
        <LandingHeader
          pillar={pillar}
          viewer={viewer}
          onNavigate={onNavigate}
          scrolled={scrolled}
        />
        <LandingBreadcrumb level={level} crumbs={crumbs} subNav={subNav} onNavigate={onNavigate} />
        <main id="main-content" tabIndex={-1} className="lb-landing__body outline-none">
          {typeof children === 'function' ? children(viewer) : children}
        </main>
        <LandingFooter pillar={pillar} viewer={viewer} onNavigate={onNavigate} />
      </div>
    </div>
  );
}
