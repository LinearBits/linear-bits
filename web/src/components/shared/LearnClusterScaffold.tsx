import { Fragment, type MouseEvent, type ReactNode } from 'react';
import {
  PageBreadcrumbs,
  PageBreadcrumbsItem,
  PageBreadcrumbsSeparator,
  PageContainer,
  PageNav,
  PageNavItem,
  type PageContainerSize,
} from '@linearbits/design';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';

export type LearnClusterId = 'today' | 'courses' | 'visualize' | 'practice' | 'mastery';

export interface LearnClusterTab {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

const CLUSTER_LABELS: Record<LearnClusterId, string> = {
  today: 'Today',
  courses: 'Courses',
  visualize: 'Visualize',
  practice: 'Practice',
  mastery: 'Mastery',
};

const CLUSTER_TABS: Record<LearnClusterId, readonly LearnClusterTab[]> = {
  today: [
    { id: 'dashboard', label: 'Command Deck', href: '/learn' },
    { id: 'courses', label: 'Courses', href: '/learn/map' },
    { id: 'plans', label: 'Practice Plans', href: '/learn/plans' },
    { id: 'analytics', label: 'Analytics', href: '/learn/analytics' },
  ],
  courses: [
    { id: 'map', label: 'Courses', href: '/learn/map' },
    { id: 'tech', label: 'Full-Stack Tech Prep', href: '/learn/tech' },
    { id: 'library', label: 'Problem Library', href: '/learn/studio' },
    { id: 'problems', label: 'Memory Gallery', href: '/learn/problems' },
  ],
  visualize: [
    { id: 'memory-language', label: 'BigO City', href: '/learn/memory-language' },
    { id: 'memory-rooms', label: 'Memory House', href: '/learn/memory-rooms' },
    { id: 'rooms-studio', label: 'Rooms Studio', href: '/learn/rooms-studio' },
    { id: 'mind-maps', label: 'Mind Maps', href: '/learn/mind-maps' },
    { id: 'memory-alphabet', label: 'Memory Alphabet', href: '/learn/memory-alphabet' },
    { id: 'memory-system', label: 'Memory System', href: '/learn/memory' },
  ],
  practice: [
    { id: 'plans', label: 'Practice Plans', href: '/learn/plans' },
    { id: 'studio', label: 'Code Studio', href: '/learn/studio' },
    { id: 'dojo', label: 'Dojos', href: '/learn/dojo' },
    { id: 'scratch', label: 'My Scratch', href: '/learn/scratch' },
    { id: 'interviews', label: 'Mock Interviews', href: '/interviews' },
  ],
  mastery: [
    { id: 'analytics', label: 'Analytics & Retention', href: '/learn/analytics' },
    { id: 'certifications', label: 'Certifications', href: '/learn/certifications' },
  ],
};

function handleSpaClick(href: string, event: MouseEvent<HTMLElement>) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  navigateToAppUrl(href);
}

export interface LearnCrumb {
  readonly label: ReactNode;
  readonly href?: string | undefined;
  readonly onClick?: (() => void) | undefined;
}

export interface LearnClusterBarProps {
  readonly cluster: LearnClusterId;
  readonly activeTab: string;
  readonly extraCrumbs?: readonly LearnCrumb[] | undefined;
  readonly actions?: ReactNode;
  readonly size?: PageContainerSize | undefined;
  readonly hideTabs?: boolean | undefined;
  readonly tabsOverride?: readonly LearnClusterTab[] | undefined;
  readonly className?: string | undefined;
}

/**
 * Compact Supabase-Studio wayfinding bar (`PageBreadcrumbs` + flush `PageNav`)
 * connecting every learning page inside its logical pillar without visual clutter.
 */
export function LearnClusterBar({
  cluster,
  activeTab,
  extraCrumbs = [],
  actions,
  size = 'full',
  hideTabs = false,
  tabsOverride,
  className,
}: LearnClusterBarProps) {
  const tabs = tabsOverride ?? CLUSTER_TABS[cluster];
  const activeEntry = tabs.find((tab) => tab.id === activeTab);
  const clusterHomeHref = tabs[0]?.href ?? '/learn';

  const crumbs: LearnCrumb[] = [
    { label: 'Learn', href: '/learn' },
    { label: CLUSTER_LABELS[cluster], href: clusterHomeHref },
    ...(activeEntry && activeEntry.label !== CLUSTER_LABELS[cluster]
      ? [
          {
            label: activeEntry.label,
            ...(extraCrumbs.length > 0 ? { href: activeEntry.href } : {}),
          },
        ]
      : []),
    ...extraCrumbs,
  ];

  return (
    <div data-slot="learn-cluster-bar" className={cn('w-full shrink-0', className)}>
      <PageBreadcrumbs actions={actions} label="Learning navigation">
        {crumbs.map((crumb, idx) => {
          const isLast = idx === crumbs.length - 1;
          return (
            <Fragment key={idx}>
              {idx > 0 ? <PageBreadcrumbsSeparator /> : null}
              <PageBreadcrumbsItem current={isLast}>
                {!isLast && (crumb.href || crumb.onClick) ? (
                  <a
                    href={crumb.href ?? '/learn'}
                    onClick={(event) => {
                      if (crumb.onClick) {
                        if (
                          event.defaultPrevented ||
                          event.button !== 0 ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        ) {
                          return;
                        }
                        event.preventDefault();
                        crumb.onClick();
                        return;
                      }
                      handleSpaClick(crumb.href!, event);
                    }}
                    className="rounded px-1 py-0.5 text-ink3 no-underline transition-colors hover:bg-panel2 hover:text-ink"
                  >
                    {crumb.label}
                  </a>
                ) : (
                  <span className="truncate px-1">{crumb.label}</span>
                )}
              </PageBreadcrumbsItem>
            </Fragment>
          );
        })}
      </PageBreadcrumbs>

      {!hideTabs && tabs.length > 1 ? (
        <PageNav size={size} label={`${CLUSTER_LABELS[cluster]} surfaces`}>
          {tabs.map((tab) => (
            <PageNavItem
              key={tab.id}
              href={tab.href}
              active={tab.id === activeTab}
              onClick={(event) => handleSpaClick(tab.href, event)}
            >
              {tab.label}
            </PageNavItem>
          ))}
        </PageNav>
      ) : null}
    </div>
  );
}

export interface LearnStudioPageHeaderProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly eyebrow?: ReactNode;
  readonly actions?: ReactNode;
  readonly size?: PageContainerSize | undefined;
  readonly titleId?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * Dense Supabase-Studio page header block (`border-b border-edge bg-panel/40`),
 * keeping persistent vertical chrome compact and aligned with `PageContainer`.
 */
export function LearnStudioPageHeader({
  title,
  description,
  eyebrow,
  actions,
  size = 'large',
  titleId,
  className,
}: LearnStudioPageHeaderProps) {
  return (
    <header
      data-slot="learn-studio-page-header"
      className={cn('w-full shrink-0 border-b border-edge bg-studio py-4 sm:py-5', className)}
    >
      <PageContainer size={size}>
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            {eyebrow ? (
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                {eyebrow}
              </div>
            ) : null}
            <h1
              id={titleId}
              className="m-0 text-lg font-semibold leading-tight tracking-tight text-ink sm:text-xl"
            >
              {title}
            </h1>
            {description ? (
              <p className="m-0 max-w-3xl text-xs leading-relaxed text-ink3 sm:text-[13px]">
                {description}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      </PageContainer>
    </header>
  );
}
