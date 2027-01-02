import { BrandWordmark } from '@/shell/BrandLogo';
import { EagleMark } from '@/shell/EagleMark';
import { reopenConsent } from '@/lib/consent/consentStore';
import { legalPageHref } from '@/lib/navigation/legalPages';
import { scrollPageToTop } from '@/lib/navigation/pageScroll';
import { useSiteContactEmail } from '@/platform/config/useSiteConfigFeatures';
import type { LandingPillar } from './LandingHeader';
import { handleLandingLinkClick, landingHref, type LandingNavigate } from './landingNav';
import type { LandingViewerState } from './useLandingViewerState';

export interface LandingFooterProps {
  readonly pillar?: LandingPillar | undefined;
  readonly viewer: LandingViewerState;
  readonly onNavigate?: LandingNavigate | undefined;
}

interface FooterItem {
  readonly label: string;
  readonly href: string;
  readonly visible?: boolean;
}

export function LandingFooter({ pillar, viewer, onNavigate }: LandingFooterProps) {
  const year = new Date().getFullYear();
  const isErp = pillar === 'erp';
  const isJobs = pillar === 'jobs';
  const contactEmail = useSiteContactEmail();

  const jobsProductLinks: readonly FooterItem[] = [
    { label: 'Overview', href: '/jobs/overview' },
    { label: 'Find Roles', href: '/jobs/search' },
    { label: 'Jobs Cockpit', href: '/jobs' },
    { label: 'Learn', href: '/', visible: viewer.canOpenLearn },
  ].filter((item) => item.visible !== false);

  const jobsToolLinks: readonly FooterItem[] = [
    { label: 'Résumé Studio', href: '/jobs/resumes' },
    { label: 'AI Apply', href: '/jobs/apply/ai' },
    { label: 'Pipeline', href: '/jobs/pipeline' },
    { label: 'Interviews', href: '/jobs/pipeline/interviews' },
    { label: 'Cover Letters', href: '/jobs/apply/cover-letters' },
  ];

  const jobsGuideLinks: readonly FooterItem[] = [
    { label: 'Interview Prep', href: '/learn/map', visible: viewer.canOpenLearn },
    { label: 'Tech Encyclopedia', href: '/learn/tech', visible: viewer.canOpenTech },
    { label: 'Practice Plans', href: '/learn/plans', visible: viewer.canOpenPlans },
    { label: 'Linear ERP', href: '/erp/site' },
  ].filter((item) => item.visible !== false);

  const erpProductLinks: readonly FooterItem[] = [
    { label: 'Overview', href: '/erp/site' },
    { label: 'All Modules', href: '/erp/product' },
    { label: 'Open Workspace', href: '/erp/workspace' },
    { label: 'Workspaces', href: '/erp/workspaces' },
    { label: 'Learn', href: '/', visible: viewer.canOpenLearn },
  ].filter((item) => item.visible !== false);

  const erpModuleLinks: readonly FooterItem[] = [
    { label: 'Point of Sale', href: '/erp/product/pos' },
    { label: 'Sales', href: '/erp/product/sales' },
    { label: 'Inventory', href: '/erp/product/inventory' },
    { label: 'Purchasing', href: '/erp/product/purchasing' },
    { label: 'Finance', href: '/erp/product/finance' },
    { label: 'HR & People', href: '/erp/product/hr' },
  ];

  const erpSolutionLinks: readonly FooterItem[] = [
    { label: 'Retail stores', href: '/erp/solutions/retail' },
    { label: 'Wholesale & distribution', href: '/erp/solutions/wholesale' },
    { label: 'Multi-location', href: '/erp/solutions/multi-location' },
    { label: 'Service businesses', href: '/erp/solutions/services' },
    { label: 'Workflows', href: '/erp/product/workflow' },
    { label: 'Integrations', href: '/erp/product/integrations' },
  ];

  const coursesLinks: readonly FooterItem[] = [
    { label: 'All 7 Courses', href: '/learn/map', visible: viewer.canOpenLearn },
    { label: 'Algorithms', href: '/learn/map/algorithms', visible: viewer.canOpenLearn },
    { label: 'Data Structures', href: '/learn/map/data-structures', visible: viewer.canOpenLearn },
    { label: 'System Design', href: '/learn/map/design', visible: viewer.canOpenLearn },
    {
      label: 'Python · Go · Java',
      href: '/learn/map/python-micro-coding',
      visible: viewer.canOpenLearn,
    },
    {
      label: 'Calculus & Math',
      href: '/learn/map/ext-math-calculus',
      visible: viewer.canOpenLearn,
    },
  ].filter((item) => item.visible !== false);

  const techniqueLinks: readonly FooterItem[] = [
    {
      label: 'BigO City & Memory Language',
      href: '/learn/memory',
      visible: viewer.canOpenMemoryLanguage,
    },
    { label: 'Memory House', href: '/learn/memory/rooms', visible: viewer.canOpenMemoryRooms },
    { label: 'Animation Hub', href: viewer.animationHref, visible: viewer.canOpenLearn },
    { label: 'Interactive Labs', href: '/experiments', visible: viewer.canOpenExperiments },
    { label: 'Code Studio', href: '/learn/studio', visible: viewer.canOpenLearn },
  ].filter((item) => item.visible !== false);

  const interviewLinks: readonly FooterItem[] = [
    { label: 'Full-Stack Tech Prep', href: '/learn/tech', visible: viewer.canOpenTech },
    { label: 'Practice Plans & Loops', href: '/learn/plans', visible: viewer.canOpenPlans },
    { label: 'Recall Dojos', href: '/learn/dojo', visible: viewer.canOpenDojo },
    { label: 'Verified Credentials', href: '/learn/certifications', visible: viewer.canOpenCerts },
  ].filter((item) => item.visible !== false);

  const accountAndLegalLinks: readonly FooterItem[] = [
    viewer.isPaidOrStaff
      ? { label: 'Manage billing', href: '/profile#billing', visible: viewer.billingEnabled }
      : {
          label: 'Pricing',
          href: isErp ? '/erp/pricing' : '/pricing',
          visible: viewer.billingEnabled,
        },
    { label: 'Company', href: '/company' },
    { label: 'About', href: '/about' },
    { label: 'Help', href: '/help' },
    { label: 'Terms', href: legalPageHref('terms') },
    { label: 'Privacy', href: legalPageHref('privacy') },
  ].filter((item) => item.visible !== false);

  const renderList = (items: readonly FooterItem[]) => (
    <ul className="lb-footer__list">
      {items.map((item) => {
        const href = landingHref(item.href);
        return (
          <li key={`${item.label}:${item.href}`}>
            <a
              href={href}
              onClick={(event) => handleLandingLinkClick(href, event, onNavigate)}
              className="lb-footer__link"
            >
              {item.label}
            </a>
          </li>
        );
      })}
    </ul>
  );

  return (
    <footer aria-label="Site footer" className="lb-footer">
      <div className="lb-landing__container">
        <div className="lb-footer__grid">
          <div className="lb-footer__brand">
            <a
              href={landingHref(isErp ? '/erp/site' : isJobs ? '/jobs/overview' : '/')}
              onClick={(event) =>
                handleLandingLinkClick(
                  landingHref(isErp ? '/erp/site' : isJobs ? '/jobs/overview' : '/'),
                  event,
                  onNavigate,
                )
              }
              className="lb-footer__logo"
              aria-label={
                isErp
                  ? 'LinearBits ERP home'
                  : isJobs
                    ? 'LinearBits Jobs home'
                    : 'LinearBits Learn home'
              }
            >
              <span className="lb-header__mark">
                <EagleMark className="size-4" />
              </span>
              <BrandWordmark suffix="Bits" />
            </a>
            <p className="lb-footer__blurb">
              {isErp
                ? 'Open, modular ERP for modern operations—keep quotes, orders, stock, purchasing, accounting, HR, and payroll synchronized in one workspace.'
                : isJobs
                  ? 'Human-in-the-loop AI Apply and career operating system—tailor résumés, approve every draft, track pipelines, and prep for interviews in one place.'
                  : 'Memory-first technical interview mastery for SWE, Senior, and Staff engineers—lock in invariants visually, step through animations, and recall working code under pressure.'}
            </p>
          </div>

          {isErp ? (
            <>
              <div>
                <h2 className="lb-footer__heading">Product</h2>
                {renderList(erpProductLinks)}
              </div>

              <div>
                <h2 className="lb-footer__heading">Core Modules</h2>
                {renderList(erpModuleLinks)}
              </div>

              <div>
                <h2 className="lb-footer__heading">Solutions</h2>
                {renderList(erpSolutionLinks)}
              </div>
            </>
          ) : isJobs ? (
            <>
              <div>
                <h2 className="lb-footer__heading">Product</h2>
                {renderList(jobsProductLinks)}
              </div>

              <div>
                <h2 className="lb-footer__heading">Core Tools</h2>
                {renderList(jobsToolLinks)}
              </div>

              <div>
                <h2 className="lb-footer__heading">Resources</h2>
                {renderList(jobsGuideLinks)}
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="lb-footer__heading">Courses</h2>
                {renderList(coursesLinks)}
              </div>

              <div>
                <h2 className="lb-footer__heading">Memory-First Loop</h2>
                {renderList(techniqueLinks)}
              </div>

              <div>
                <h2 className="lb-footer__heading">Interview Prep</h2>
                {renderList(interviewLinks)}
              </div>
            </>
          )}

          <div>
            <h2 className="lb-footer__heading">Account &amp; Legal</h2>
            <ul className="lb-footer__list">
              {accountAndLegalLinks.map((item) => {
                const href = landingHref(item.href);
                return (
                  <li key={`${item.label}:${item.href}`}>
                    <a
                      href={href}
                      onClick={(event) => handleLandingLinkClick(href, event, onNavigate)}
                      className="lb-footer__link"
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}
              <li>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => reopenConsent()}
                  className="lb-footer__link"
                >
                  Cookie settings
                </button>
              </li>
              <li>
                <a href="/software-licenses.txt" className="lb-footer__link">
                  Software licenses
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="lb-footer__bottom">
          <span>© {year} LinearBits. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <a href={`mailto:${contactEmail}`} className="lb-footer__link">
              {contactEmail}
            </a>
            <button
              tabIndex={0}
              type="button"
              onClick={(event) => scrollPageToTop(event.currentTarget)}
              className="lb-footer__link"
              aria-label="Back to top"
            >
              Back to top ↑
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
