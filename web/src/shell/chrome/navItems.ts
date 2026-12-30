import { useCallback, useMemo } from 'react';
import {
  BookOpenTextIcon,
  BrainIcon,
  GraduationCapIcon,
  LibraryBigIcon,
  UserRoundIcon,
} from 'lucide-react';
import { canOpenAdminConsole, canOpenYouTubeStudio } from '@/lib/adminAccess';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { planDisplayName, type BillingPlan } from '@/platform/api/billingApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { isFeedbackOperator } from '@/surfaces/platform/feedback/isFeedbackOperator';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { canAccessExtension } from '@/lib/extensions/access';
import { useLoadedExtensionNavItems } from '@/lib/extensions/navStore';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';
import { NAV_FLAG_GATES, type NavGatedItemId } from '@/shell/chrome/navFlags';
import { tourSurfaceOf } from '@/surfaces/learning/learn/tour';
import {
  prefetchLearnDashboard,
  prefetchLearnMapPage,
  prefetchMemoryHubPage,
  prefetchWorkspaceRoute,
} from '@/shell/prefetchRouteChunks';
import { useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import { LibraryIcon } from './HeaderWayfindingIcons';
import { useOptimisticNavKey } from './useOptimisticNavKey';
import { settledNavIdForRoute, type NavBuildContext } from './navSettledId';
import { buildToolsAndSecondaryNav } from './navToolsItems';
import { buildNavMenuGroups } from './navMenuGroups';

import type { NavGroup, NavItem, NavRegistry } from '@/lib/chrome/navTypes';

export type { NavGroup, NavItem, NavRegistry };

export function useNavItems(): NavRegistry {
  const {
    route,
    hubPage,
    problemFocused,
    enterLearn,
    enterBrowse,
    enterCourseMap,
    enterTech,
    enterMemory,
    enterPlans,
    enterDojo,
    enterMobile,
    enterInterviews,
    enterCertifications,
    enterScratch,
    enterAnalytics,
    enterCalendly,
    enterArticles,
    enterExperiments,
    enterAnimationHub,
    enterAdmin,
    enterProfile,
    enterPricing,
    enterPro,
    enterAbout,
    navigateToAppUrl,
  } = useWorkspaceNavigation();

  const { theme, setTheme } = useWorkspaceAppearance();
  const gate = useFeatureGate();
  const { config: siteConfig, configTrusted: siteConfigTrusted } = useSiteConfig();
  const extensionNavEntries = useLoadedExtensionNavItems();
  const pathname = useAppPathname();
  const auth = useAuthOptional();
  const signedIn = Boolean(
    auth?.configured && !auth.loading && !auth.authUnavailable && !auth.isAnonymous,
  );
  const canOpenAdmin = !auth?.impersonating && canOpenAdminConsole(auth?.profile ?? null);
  const canOpenJobs = useJobsAccess();
  const canOpenCreativePreview =
    signedIn && !auth?.impersonating && canOpenYouTubeStudio(auth?.profile ?? null);
  const entitlements = useOptionalEntitlements();
  const upgradeable = Boolean(
    signedIn &&
    entitlements?.me?.effective_plan_id === 'free' &&
    !entitlements.loading &&
    !entitlements.isAdmin &&
    !hasStaffEntitlements(auth?.profile),
  );
  const catalogPlans = entitlements?.fullCatalog?.plans as BillingPlan[] | undefined;
  const upgradePlanName = planDisplayName('pro', catalogPlans);
  const plansLocked = useFeaturePlanAccess('plans').locked;
  const canvasLocked = useFeaturePlanAccess('canvas').locked;
  const schedulingLocked = useFeaturePlanAccess('scheduling').locked;
  const gamesLocked = useFeaturePlanAccess('games').locked;
  const feedbackOperator = isFeedbackOperator(auth?.profile);
  const onMap = route === 'course';
  const tourSurface = tourSurfaceOf({ route, hubPage, problemFocused });

  const inHub = useCallback(
    (page: string) => !problemFocused && !onMap && hubPage === page,
    [hubPage, onMap, problemFocused],
  );

  const settledNavId = useMemo(
    () =>
      settledNavIdForRoute({
        route,
        pathname,
        inHub,
        onMap,
        extensionNavEntries,
      }),
    [extensionNavEntries, inHub, onMap, pathname, route],
  );

  const {
    activeKey: navActiveId,
    selectForce,
    selectForceImmediate,
  } = useOptimisticNavKey(settledNavId);

  return useMemo<NavRegistry>(() => {
    const navGate = (id: NavGatedItemId) => gate(NAV_FLAG_GATES[id]);
    const learnEnabled = navGate('library');
    const navActive = (id: string, settled: boolean) =>
      navActiveId != null ? navActiveId === id : settled;
    const navSelect = (id: string, run: () => void) => () => selectForce(id, run);
    const librarySelect = () => selectForceImmediate('library', () => enterBrowse());

    const primary: NavItem[] = [];
    if (learnEnabled) {
      // 1. Today / Personal Command Deck
      if (signedIn && navGate('my-learning')) {
        const settled = route === 'learn' || (route === 'workspace' && inHub('dashboard'));
        primary.push({
          id: 'my-learning',
          label: 'My Learning',
          icon: UserRoundIcon,
          tier: 'core',
          active: navActive('my-learning', settled),
          onSelect: navSelect('my-learning', enterLearn),
          onWarm: () => void prefetchLearnDashboard(),
        });
      }

      // 2. Courses Cluster (Courses, Full-Stack Tech Prep, Problems, Memory Gallery)
      const coursesActive = navActive('course-map', onMap);
      const libraryActive = navActive('library', route === 'workspace' && inHub('gallery'));
      const openCourses = navSelect('course-map', () => enterCourseMap());
      const warmCourses = () => void prefetchLearnMapPage();
      const coursesMenu: NavItem[] = [
        {
          id: 'course-map',
          label: 'Courses',
          description: 'Every course, its topics and your progress',
          icon: GraduationCapIcon,
          active: coursesActive,
          sameAsParent: true,
          onSelect: openCourses,
          onWarm: warmCourses,
        },
        {
          id: 'library',
          label: 'Problems',
          description: 'Search and filter the whole problem library',
          icon: LibraryIcon,
          active: libraryActive,
          onSelect: librarySelect,
          onWarm: () => prefetchWorkspaceRoute(),
        },
      ];
      if (navGate('tech')) {
        coursesMenu.push({
          id: 'tech',
          label: 'Full-Stack Hub',
          description: 'System patterns, production incidents & drills',
          icon: BookOpenTextIcon,
          active: navActive('tech', route === 'tech'),
          onSelect: navSelect('tech', () => enterTech()),
        });
      }
      primary.push({
        id: 'courses',
        label: 'Courses',
        icon: LibraryBigIcon,
        tier: 'core',
        active: coursesActive,
        activeArea: coursesMenu.some((entry) => !entry.sameAsParent && entry.active),
        onSelect: openCourses,
        onWarm: warmCourses,
        menuLabel: 'Courses and problems',
        menu: coursesMenu,
      });

      if (navGate('memory')) {
        primary.push({
          id: 'memory',
          label: 'Memory',
          description: 'Grammar, walkable rooms, 2D/3D worlds & active recall',
          icon: BrainIcon,
          skin: 'memory',
          tier: 'core',
          active: navActive('memory', route === 'learn-memory'),
          onSelect: navSelect('memory', enterMemory),
          onWarm: () => void prefetchMemoryHubPage(),
        });
      }
    }

    const siteFlags = {
      isFlagEnabled: (key: string) =>
        isExtendedFeatureFlagEnabled(siteConfig, key, { configTrusted: siteConfigTrusted }),
    };
    const extensionViewer = {
      signedIn,
      staff: canOpenAdmin,
      adminTier: canOpenCreativePreview,
      jobs: canOpenJobs && siteFlags.isFlagEnabled('jobs'),
    };
    const visibleExtensionNav = extensionNavEntries.filter(
      ({ moduleAccess, navItem, isEnabled }) => {
        if (!isEnabled(siteFlags)) return false;
        if (!canAccessExtension([moduleAccess, navItem.access], extensionViewer)) return false;
        return true;
      },
    );

    const toNavItem = (
      entry: (typeof visibleExtensionNav)[number],
      menuGroup?: string,
    ): NavItem => {
      const targetPath = `/ext/${entry.navItem.path}`;
      const isCurrent =
        route === 'extension' && (pathname === targetPath || pathname.startsWith(`${targetPath}/`));
      return {
        id: entry.navItem.id,
        productMode: entry.productMode,
        label: entry.navItem.label,
        ...(menuGroup ? { menuGroup } : {}),
        ...(entry.navItem.badge ? { badge: entry.navItem.badge } : {}),
        ...(entry.navItem.description ? { description: entry.navItem.description } : {}),
        icon: entry.navItem.icon,
        active: navActive(entry.navItem.id, isCurrent),
        onSelect: navSelect(entry.navItem.id, () => navigateToAppUrl(targetPath)),
      };
    };

    const ctx: NavBuildContext = {
      nav: {
        route,
        hubPage,
        problemFocused,
        enterLearn,
        enterBrowse,
        enterCourseMap,
        enterTech,
        enterMemory,
        enterPlans,
        enterDojo,
        enterMobile,
        enterInterviews,
        enterCertifications,
        enterScratch,
        enterAnalytics,
        enterCalendly,
        enterArticles,
        enterExperiments,
        enterAnimationHub,
        enterAdmin,
        enterProfile,
        enterPricing,
        enterPro,
        enterAbout,
        navigateToAppUrl,
      },
      navGate,
      gate,
      learnEnabled,
      signedIn,
      canOpenAdmin,
      canOpenJobs,
      canOpenCreativePreview,
      upgradeable,
      upgradePlanName,
      feedbackOperator,
      tourSurface,
      pathname,
      theme,
      toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      siteConfig,
      siteConfigTrusted,
      navActive,
      navSelect,
      visibleExtensionNav,
      toNavItem,
    };

    const sidebar = buildToolsAndSecondaryNav(ctx, primary);
    const groups = buildNavMenuGroups(ctx);

    const planLocks: Record<string, boolean> = {
      plans: plansLocked,
      interviews: canvasLocked,
      calendly: schedulingLocked,
      dojo: gamesLocked,
    };
    const lock = (items: NavItem[]): NavItem[] =>
      items.map((item) => {
        const planLocked = planLocks[item.id] === true;
        if (!planLocked && !item.menu) return item;
        return {
          ...item,
          ...(planLocked ? { planLocked } : null),
          ...(item.menu ? { menu: lock(item.menu) } : null),
        };
      });
    return {
      primary: lock(primary),
      sidebar: lock(sidebar),
      groups: groups.map((group) => ({ ...group, items: lock(group.items) })),
    };
  }, [
    canvasLocked,
    onMap,
    gamesLocked,
    plansLocked,
    schedulingLocked,
    canOpenAdmin,
    canOpenCreativePreview,
    canOpenJobs,
    enterAbout,
    enterAdmin,
    enterAnalytics,
    enterAnimationHub,
    enterArticles,
    enterBrowse,
    enterCalendly,
    enterCertifications,
    enterCourseMap,
    enterDojo,
    enterExperiments,
    enterInterviews,
    enterLearn,
    enterMemory,
    enterMobile,
    enterPlans,
    enterPricing,
    enterPro,
    enterProfile,
    enterScratch,
    enterTech,
    extensionNavEntries,
    feedbackOperator,
    gate,
    hubPage,
    inHub,
    navActiveId,
    navigateToAppUrl,
    pathname,
    problemFocused,
    route,
    selectForce,
    selectForceImmediate,
    setTheme,
    signedIn,
    siteConfig,
    siteConfigTrusted,
    theme,
    tourSurface,
    upgradeable,
    upgradePlanName,
  ]);
}
