import { useCallback, useMemo } from 'react';
import {
  BookA,
  BookOpenText,
  Brain,
  Cuboid,
  GraduationCap,
  LibraryBig,
  Network,
  ScrollText,
  UserRound,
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
import { memoryLanguageAttached } from '@/lib/memory/memoryLanguageAttached';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { MEMORY_GALLERY_LABEL } from '@/lib/seo/site';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';
import { NAV_FLAG_GATES, type NavGatedItemId } from '@/shell/chrome/navFlags';
import { tourSurfaceOf } from '@/surfaces/learning/learn/tour';
import {
  prefetchLearnDashboard,
  prefetchLearnMapPage,
  prefetchMemoryAlphabetContent,
  prefetchMemoryAlphabetPage,
  prefetchMemoryRooms,
  prefetchPublicProblemsPage,
  prefetchWorkspaceRoute,
} from '@/shell/prefetchRouteChunks';
import { useWorkspaceNavigation } from '@/store/workspace';
import { LibraryIcon, MemoryHouseIcon } from './HeaderWayfindingIcons';
import { useOptimisticNavKey } from './useOptimisticNavKey';
import { settledNavIdForRoute, type NavBuildContext } from './navSettledId';
import { buildToolsAndSecondaryNav } from './navToolsItems';
import { buildNavMenuGroups } from './navMenuGroups';

import type { NavGroup, NavItem, NavRegistry } from '@/lib/chrome/navTypes';

export type { NavGroup, NavItem, NavRegistry };

export function useNavItems(): NavRegistry {
  const nav = useWorkspaceNavigation();
  const {
    route,
    hubPage,
    problemFocused,
    enterLearn,
    enterBrowse,
    enterCourseMap,
    enterTech,
    enterProblems,
    enterMemoryLanguage,
    enterRoomsStudio,
    enterMemoryRooms,
    enterMemoryAlphabet,
    enterMindMaps,
    navigateToAppUrl,
  } = nav;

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
  const scenesLocked = useFeaturePlanAccess('problem_scenes').locked;
  const canvasLocked = useFeaturePlanAccess('canvas').locked;
  const schedulingLocked = useFeaturePlanAccess('scheduling').locked;
  const gamesLocked = useFeaturePlanAccess('games').locked;
  const feedbackOperator = isFeedbackOperator(auth?.profile);
  const onMap = route === 'course';
  const onScenes = route === 'scenes';
  const tourSurface = tourSurfaceOf({ route, hubPage, problemFocused });

  const inHub = useCallback(
    (page: string) => !problemFocused && !onMap && !onScenes && hubPage === page,
    [hubPage, onMap, onScenes, problemFocused],
  );

  const settledNavId = useMemo(
    () =>
      settledNavIdForRoute({
        route,
        pathname,
        inHub,
        onMap,
        onScenes,
        extensionNavEntries,
      }),
    [extensionNavEntries, inHub, onMap, onScenes, pathname, route],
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
          icon: UserRound,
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
          icon: GraduationCap,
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
          icon: BookOpenText,
          active: navActive('tech', route === 'tech'),
          onSelect: navSelect('tech', () => enterTech()),
        });
      }
      if (navGate('problems')) {
        coursesMenu.push({
          id: 'problems',
          label: MEMORY_GALLERY_LABEL,
          description: 'Browse public problem briefs & memory scenes',
          icon: ScrollText,
          active: navActive('problems', route === 'problems'),
          onSelect: navSelect('problems', enterProblems),
          onWarm: () => void prefetchPublicProblemsPage(),
        });
      }
      primary.push({
        id: 'courses',
        label: 'Courses',
        icon: LibraryBig,
        tier: 'core',
        active: coursesActive,
        activeArea: coursesMenu.some((entry) => !entry.sameAsParent && entry.active),
        onSelect: openCourses,
        onWarm: warmCourses,
        menuLabel: 'Courses and problems',
        menu: coursesMenu,
      });

      // 3. Visualize Cluster (BigO City, Memory Rooms, Rooms Studio, Mind Maps, Memory Alphabet)
      const attached = memoryLanguageAttached();
      const hasMemoryLanguage = attached && navGate('memory-language');
      const hasMemoryRooms = attached && navGate('memory-rooms');
      const memoryMenu: NavItem[] = [];
      if (hasMemoryRooms && hasMemoryLanguage) {
        memoryMenu.push({
          id: 'memory-rooms',
          label: 'Memory Rooms',
          description: 'Use visual clues to recall a solution',
          icon: MemoryHouseIcon,
          active: navActive('memory-rooms', route === 'memory-rooms'),
          onSelect: navSelect('memory-rooms', () => enterMemoryRooms()),
          onWarm: () => void prefetchMemoryRooms(),
        });
      }
      if (navGate('rooms-studio')) {
        memoryMenu.push({
          id: 'rooms-studio',
          label: '3D Rooms Studio',
          description: 'Explore interactive scenes and their clues',
          icon: Cuboid,
          active: navActive('rooms-studio', route === 'rooms-studio'),
          onSelect: navSelect('rooms-studio', enterRoomsStudio),
        });
      }
      if (navGate('mind-maps')) {
        memoryMenu.push({
          id: 'mind-maps',
          label: 'Mind Maps',
          description: 'Visual topic maps and pattern breakdowns',
          icon: Network,
          active: navActive('mind-maps', route === 'mind-maps'),
          onSelect: navSelect('mind-maps', () => enterMindMaps()),
        });
      }
      if (navGate('memory-alphabet')) {
        memoryMenu.push({
          id: 'memory-alphabet',
          label: 'Memory Alphabet',
          description: 'Choose one picture for every digit and letter',
          icon: BookA,
          active: navActive('memory-alphabet', route === 'memory-alphabet'),
          onSelect: navSelect('memory-alphabet', enterMemoryAlphabet),
          onWarm: () => {
            void prefetchMemoryAlphabetPage();
            void prefetchMemoryAlphabetContent();
          },
        });
      }

      if (hasMemoryLanguage) {
        primary.push({
          id: 'memory-language',
          label: 'BigO City',
          icon: Brain,
          skin: 'memory',
          tier: 'core',
          active: navActive('memory-language', route === 'memory-language'),
          activeArea: memoryMenu.some((entry) => entry.active),
          onSelect: navSelect('memory-language', enterMemoryLanguage),
          menuLabel: 'BigO City and Memory Rooms',
          ...(memoryMenu.length ? { menu: memoryMenu } : null),
        });
      } else if (hasMemoryRooms) {
        primary.push({
          id: 'memory-rooms',
          label: 'Memory Rooms',
          icon: MemoryHouseIcon,
          skin: 'memory',
          tier: 'core',
          active: navActive('memory-rooms', route === 'memory-rooms'),
          activeArea: memoryMenu.some((entry) => entry.active),
          onSelect: navSelect('memory-rooms', () => enterMemoryRooms()),
          onWarm: () => void prefetchMemoryRooms(),
          menuLabel: 'Memory Rooms & Alphabet',
          ...(memoryMenu.length ? { menu: memoryMenu } : null),
        });
      } else if (memoryMenu.length) {
        primary.push(...memoryMenu.map((entry) => ({ ...entry, tier: 'core' as const })));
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
      nav,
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
      'memory-rooms': scenesLocked,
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
    scenesLocked,
    schedulingLocked,
    canOpenAdmin,
    canOpenCreativePreview,
    canOpenJobs,
    enterBrowse,
    enterCourseMap,
    enterLearn,
    enterMemoryAlphabet,
    enterMemoryLanguage,
    enterMemoryRooms,
    enterMindMaps,
    enterProblems,
    enterRoomsStudio,
    enterTech,
    extensionNavEntries,
    feedbackOperator,
    gate,
    inHub,
    nav,
    navActiveId,
    navigateToAppUrl,
    pathname,
    route,
    selectForce,
    selectForceImmediate,
    signedIn,
    siteConfig,
    siteConfigTrusted,
    tourSurface,
    upgradeable,
    upgradePlanName,
  ]);
}
