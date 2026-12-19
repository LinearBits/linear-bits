import {
  BadgeCheck,
  BarChart3,
  Calendar,
  Code2,
  Compass,
  Film,
  FlaskConical,
  Gamepad2,
  LayoutGrid,
  Newspaper,
  NotebookPen,
  ShieldCheck,
} from 'lucide-react';
import { DOJO_HUB_LABEL } from '@/lib/seo/site';
import { isInterviewsSchedulingPath } from '@/lib/navigation/calendlyRoute';
import {
  prefetchAnalyticsPage,
  prefetchCertificationsPage,
  prefetchDojoRouteRoot,
  prefetchPlansSurface,
  prefetchScratchPad,
} from '@/shell/prefetchRouteChunks';
import type { NavItem } from '@/lib/chrome/navTypes';
import { CellPhoneIcon } from './CellPhoneIcon';
import { PracticeIcon } from './HeaderWayfindingIcons';
import type { NavBuildContext } from './navSettledId';

export function buildToolsAndSecondaryNav(ctx: NavBuildContext, primary: NavItem[]): NavItem[] {
  const {
    nav: {
      route,
      hubPage,
      problemFocused,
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
      navigateToAppUrl,
    },
    navGate,
    learnEnabled,
    signedIn,
    canOpenAdmin,
    canOpenCreativePreview,
    pathname,
    navActive,
    navSelect,
    visibleExtensionNav,
    toNavItem,
  } = ctx;

  // 4. Practice & Recall Cluster (Practice Plans, Dojos, Swipe, Scratch, Mock Interviews)
  const practiceCompanions: NavItem[] = [];
  if (navGate('dojo')) {
    practiceCompanions.push({
      id: 'dojo',
      label: DOJO_HUB_LABEL,
      description: 'Algorithm arcade, pattern games & drills',
      icon: Gamepad2,
      active: navActive('dojo', route === 'dojo'),
      onSelect: navSelect('dojo', () => enterDojo()),
      onWarm: () => void prefetchDojoRouteRoot(),
    });
  }
  if (navGate('swipe')) {
    practiceCompanions.push({
      id: 'swipe',
      label: 'Swipe Mode',
      description: 'Mobile-friendly flashcard & pattern deck',
      icon: CellPhoneIcon,
      active: navActive('swipe', route === 'mobile'),
      onSelect: navSelect('swipe', () => enterMobile()),
    });
  }
  if (learnEnabled && signedIn && navGate('scratch')) {
    practiceCompanions.push({
      id: 'scratch',
      label: 'My Scratch',
      description: 'Personal code scratchpad, notes & bookmarks',
      icon: NotebookPen,
      active: navActive('scratch', route === 'scratch'),
      onSelect: navSelect('scratch', () => enterScratch()),
      onWarm: () => void prefetchScratchPad(),
    });
  }
  if (navGate('interviews')) {
    practiceCompanions.push({
      id: 'interviews',
      label: 'Mock Interviews',
      description: 'Shared board for study, live rooms & mock interviews',
      icon: LayoutGrid,
      active: navActive('interviews', route === 'interviews' || route === 'interview'),
      onSelect: navSelect('interviews', enterInterviews),
    });
  }
  if (learnEnabled && navGate('plans') && navGate('memory')) {
    practiceCompanions.push({
      id: 'code-to-pattern',
      label: 'Code to Pattern',
      description: 'Paste code to identify its pattern and matching room',
      icon: Code2,
      active: navActive(
        'code-to-pattern',
        route === 'learn-memory' && pathname.includes('/code-to-pattern'),
      ),
      onSelect: navSelect('code-to-pattern', () =>
        navigateToAppUrl('/learn/memory/code-to-pattern'),
      ),
    });
  }

  const onMap = route === 'course';
  const inPlansHub = !problemFocused && !onMap && hubPage === 'plans';

  if (learnEnabled && navGate('plans')) {
    const plansActive = navActive(
      'plans',
      route === 'plans' || (route === 'workspace' && inPlansHub),
    );
    const openPlans = navSelect('plans', enterPlans);
    const warmPlans = () => void prefetchPlansSurface();
    const practiceMenu: NavItem[] = practiceCompanions.length
      ? [
          {
            id: 'plans',
            label: 'Practice Plans',
            description: 'Company loops, topic plans & spaced drills',
            icon: PracticeIcon,
            active: plansActive,
            sameAsParent: true,
            onSelect: openPlans,
            onWarm: warmPlans,
          },
          ...practiceCompanions,
        ]
      : [];

    primary.push({
      id: 'plans',
      label: 'Practice',
      icon: PracticeIcon,
      tier: 'core',
      active: plansActive,
      activeArea: practiceCompanions.some((entry) => entry.active),
      onSelect: openPlans,
      onWarm: warmPlans,
      ...(practiceMenu.length
        ? {
            menuLabel: 'Practice, dojos and recall',
            menu: practiceMenu,
          }
        : null),
    });
  }

  // 5. Mastery & Studio Ops Cluster (Analytics, Certifications, Scheduling, Operator tools)
  const masteryMenu: NavItem[] = [];

  // When Plans itself is disabled (e.g. learn=false), keep active practice companions reachable.
  if (!(learnEnabled && navGate('plans'))) {
    for (const item of practiceCompanions) {
      masteryMenu.push({ ...item, menuGroup: 'Practice & Recall' });
    }
  }

  if (learnEnabled && signedIn && navGate('analytics')) {
    masteryMenu.push({
      id: 'analytics',
      label: 'Analytics',
      menuGroup: 'Mastery & Credentials',
      description: 'Cognitive decay curves, skill radars & telemetry',
      icon: BarChart3,
      active: navActive('analytics', route === 'analytics'),
      onSelect: navSelect('analytics', () => enterAnalytics()),
      onWarm: () => void prefetchAnalyticsPage(),
    });
  }

  if (learnEnabled && navGate('certifications')) {
    masteryMenu.push({
      id: 'certifications',
      label: 'Certifications',
      menuGroup: 'Mastery & Credentials',
      description: 'Track credentials, claimable certificates & awards',
      icon: BadgeCheck,
      active: navActive('certifications', route === 'certifications'),
      onSelect: navSelect('certifications', enterCertifications),
      onWarm: () => void prefetchCertificationsPage(),
    });
  }

  if (navGate('calendly')) {
    masteryMenu.push({
      id: 'calendly',
      label: 'Scheduling',
      menuGroup: 'Career & Scheduling',
      description: 'Booking links, availability slots & calendar',
      icon: Calendar,
      active: navActive('calendly', route === 'interviews' && isInterviewsSchedulingPath()),
      onSelect: navSelect('calendly', enterCalendly),
    });
  }

  if (learnEnabled && canOpenCreativePreview && navGate('articles')) {
    masteryMenu.push({
      id: 'articles',
      label: 'Articles',
      menuGroup: 'Operator',
      description: 'Editorial memory stories & article drafts',
      icon: Newspaper,
      active: navActive('articles', route === 'articles'),
      onSelect: navSelect('articles', enterArticles),
    });
  }

  if (navGate('experiments')) {
    masteryMenu.push({
      id: 'experiments',
      label: 'Experiments Lab',
      menuGroup: 'Labs & Tools',
      description: 'Living systems lab & experimental algorithms',
      icon: FlaskConical,
      active: navActive('experiments', route === 'experiments'),
      onSelect: navSelect('experiments', () => enterExperiments()),
    });
  }

  if (learnEnabled && navGate('animation-hub') && canOpenAdmin) {
    masteryMenu.push({
      id: 'animation-hub',
      label: 'Animation Hub',
      menuGroup: 'Operator',
      description: 'Operator animation studio & editor tooling',
      icon: Film,
      active: navActive('animation-hub', route === 'animation-hub'),
      onSelect: navSelect('animation-hub', enterAnimationHub),
    });
  }

  if (canOpenAdmin) {
    masteryMenu.push({
      id: 'admin',
      label: 'Admin Panel',
      menuGroup: 'Operator',
      description: 'Operations console, content, billing & system',
      icon: ShieldCheck,
      active: false,
      onSelect: enterAdmin,
    });
  }

  for (const entry of visibleExtensionNav) {
    masteryMenu.push(toNavItem(entry, 'Extensions'));
  }

  if (masteryMenu.length) {
    const masteryActive = masteryMenu.some((entry) => entry.active);
    primary.push({
      id: 'mastery',
      label: 'Mastery',
      icon: Compass,
      skin: 'tools',
      tier: 'secondary',
      active: masteryActive,
      onSelect: masteryMenu[0]?.onSelect ?? (() => {}),
      menu: masteryMenu,
      menuLabel: 'Mastery, credentials & workspaces',
    });
  }

  // Jobs, Résumé Studio, and ERP stay off the primary Learning AppHeader bar;
  // evaluate their route gates here so NAV_FLAG_GATES stays verified in lockstep with routeDefs.
  void navGate('resume');
  void navGate('jobs');
  void navGate('erp');

  return [];
}
