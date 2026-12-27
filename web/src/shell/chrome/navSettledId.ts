import type { useLoadedExtensionNavItems } from '@/lib/extensions/navStore';
import type { NavItem } from '@/lib/chrome/navTypes';
import type { NavGatedItemId } from '@/shell/chrome/navFlags';
import type { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import type { useSiteConfig } from '@/platform/config/siteConfigContext';
import type { useWorkspaceNavigation } from '@/store/workspace';

export type LoadedExtensionNav = ReturnType<typeof useLoadedExtensionNavItems>[number];

type NavBuildNavigation = Pick<
  ReturnType<typeof useWorkspaceNavigation>,
  | 'route'
  | 'hubPage'
  | 'problemFocused'
  | 'enterLearn'
  | 'enterBrowse'
  | 'enterCourseMap'
  | 'enterTech'
  | 'enterMemory'
  | 'enterPlans'
  | 'enterDojo'
  | 'enterMobile'
  | 'enterInterviews'
  | 'enterCertifications'
  | 'enterScratch'
  | 'enterAnalytics'
  | 'enterCalendly'
  | 'enterArticles'
  | 'enterExperiments'
  | 'enterAnimationHub'
  | 'enterAdmin'
  | 'enterProfile'
  | 'enterPricing'
  | 'enterPro'
  | 'enterAbout'
  | 'navigateToAppUrl'
>;

export interface NavBuildContext {
  nav: NavBuildNavigation;
  navGate: (id: NavGatedItemId) => boolean;
  gate: ReturnType<typeof useFeatureGate>;
  learnEnabled: boolean;
  signedIn: boolean;
  canOpenAdmin: boolean;
  canOpenJobs: boolean;
  canOpenCreativePreview: boolean;
  upgradeable: boolean;
  upgradePlanName: string;
  feedbackOperator: boolean;
  tourSurface: ReturnType<typeof import('@/surfaces/learning/learn/tour').tourSurfaceOf>;
  pathname: string;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  siteConfig: ReturnType<typeof useSiteConfig>['config'];
  siteConfigTrusted: boolean;
  navActive: (id: string, settled: boolean) => boolean;
  navSelect: (id: string, run: () => void) => () => void;
  visibleExtensionNav: LoadedExtensionNav[];
  toNavItem: (entry: LoadedExtensionNav, menuGroup?: string) => NavItem;
}

export function settledNavIdForRoute({
  route,
  pathname,
  inHub,
  onMap,
  extensionNavEntries,
}: {
  route: string;
  pathname: string;
  inHub: (page: string) => boolean;
  onMap: boolean;
  extensionNavEntries: readonly LoadedExtensionNav[];
}): string | null {
  if (route === 'certifications') return 'certifications';
  if (route === 'learn' || (route === 'workspace' && inHub('dashboard'))) {
    return 'my-learning';
  }
  // My Scratch has its own sidebar row, so on its route THAT row is the
  // destination — the single-active-id model lights one row at a time.
  if (route === 'scratch') return 'scratch';
  // Without a settled id here, the Analytics click's pending highlight was
  // never cleared and stayed lit after leaving for an unmapped route.
  if (route === 'analytics') return 'analytics';
  if (route === 'plans' || (route === 'workspace' && inHub('plans'))) return 'plans';
  if (route === 'learn-memory') {
    return pathname.includes('/code-to-pattern') ? 'code-to-pattern' : 'memory';
  }
  if (route === 'tech') return 'tech';
  if (route === 'articles') return 'articles';
  if (route === 'mobile') return 'swipe';
  if (route === 'workspace' && inHub('gallery')) return 'library';
  if (onMap) return 'course-map';
  if (route === 'dojo') return 'dojo';
  if (route === 'experiments') return 'experiments';
  if (route === 'animation-hub') return 'animation-hub';
  if (
    route === 'interviews' &&
    (pathname === '/interviews/scheduling' || pathname.startsWith('/interviews/scheduling/'))
  ) {
    return 'calendly';
  }
  if (route === 'interviews' || route === 'interview') return 'interviews';
  if (route === 'jobs') return 'jobs';
  if (route === 'profile') return 'profile';
  if (route === 'pricing') return 'pricing';
  if (route === 'pro') return 'pro';
  if (route === 'about') return 'about';
  // Without these the settled id stayed null between a problem page and ERP
  // (or two extension pages), so the clicked pill's pending highlight never
  // cleared and stayed lit after Back.
  if (route === 'erp') return 'erp';
  if (route === 'extension') {
    const page = extensionNavEntries.find(({ navItem }) => {
      const targetPath = `/ext/${navItem.path}`;
      return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
    });
    return page?.navItem.id ?? null;
  }
  return null;
}
