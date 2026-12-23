import { ChevronRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { handleLandingLinkClick, landingHref, type LandingNavigate } from './landingNav';

export interface LandingCrumb {
  readonly label: string;
  readonly href?: string;
}

export interface LandingSubNavItem {
  readonly label: string;
  readonly href: string;
  readonly active?: boolean;
}

export interface LandingBreadcrumbProps {
  readonly level: 1 | 2 | 3;
  readonly crumbs: readonly LandingCrumb[];
  readonly subNav?: readonly LandingSubNavItem[] | undefined;
  readonly onNavigate?: LandingNavigate | undefined;
}

/**
 * Compact 3-level wayfinding bar rendered on Level 2 and Level 3 landing pages so
 * visitors always see where they are in the platform hierarchy and can jump across
 * sibling sections or step back up a level in one click.
 */
export function LandingBreadcrumb({ level, crumbs, subNav, onNavigate }: LandingBreadcrumbProps) {
  if (level === 1 && (!subNav || subNav.length === 0)) return null;

  return (
    <div className="lb-wayfinding" data-level={level}>
      <div className="lb-landing__container lb-wayfinding__inner">
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="lb-wayfinding__crumbs">
            <ol className="lb-wayfinding__list">
              {crumbs.map((crumb, index) => {
                const isLast = index === crumbs.length - 1;
                const href = crumb.href ? landingHref(crumb.href) : undefined;
                return (
                  <li key={`${crumb.label}-${index}`} className="lb-wayfinding__item">
                    {index > 0 && (
                      <ChevronRightIcon
                        className="lb-wayfinding__sep size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {isLast || !href ? (
                      <span
                        className="lb-wayfinding__current"
                        aria-current={isLast ? 'page' : undefined}
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <a
                        href={href}
                        onClick={(event) => handleLandingLinkClick(href, event, onNavigate)}
                        className="lb-wayfinding__link"
                      >
                        {crumb.label}
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {subNav && subNav.length > 0 && (
          <nav aria-label="Product sections" className="lb-wayfinding__subnav">
            {subNav.map((item) => {
              const href = landingHref(item.href);
              return (
                <a
                  key={item.href}
                  href={href}
                  aria-current={item.active ? 'page' : undefined}
                  onClick={(event) => handleLandingLinkClick(href, event, onNavigate)}
                  className={cn('lb-wayfinding__pill', item.active && 'is-active')}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
