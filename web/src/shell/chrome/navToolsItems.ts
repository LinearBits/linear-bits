import {
  BadgeCheck,
  BarChart3,
  BookOpenText,
  Briefcase,
  Building2,
  Calendar,
  Compass,
  Film,
  FlaskConical,
  Gamepad2,
  LayoutGrid,
  Network,
  Newspaper,
  NotebookPen,
  ScrollText,
  ShieldCheck,
} from 'lucide-react';
import { DOJO_HUB_LABEL, MEMORY_GALLERY_LABEL } from '@/lib/seo/site';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import {
  prefetchAnalyticsPage,
  prefetchCertificationsPage,
  prefetchDojoRouteRoot,
  prefetchPublicProblemsPage,
  prefetchScratchPad,
} from '@/shell/prefetchRouteChunks';
import type { NavItem } from '@/lib/chrome/navTypes';
import { CellPhoneIcon } from './CellPhoneIcon';
import type { NavBuildContext } from './navSettledId';

export function buildToolsAndSecondaryNav(ctx: NavBuildContext, primary: NavItem[]): NavItem[] {
  const {
    nav: {
      route,
      enterDojo,
      enterMobile,
      enterMindMaps,
      enterProblems,
      enterInterviews,
      enterCertifications,
      enterScratch,
      enterAnalytics,
      enterTech,
      enterCalendly,
      enterArticles,
      enterExperiments,
      enterAnimationHub,
      enterAdmin,
      enterJobs,
      enterErp,
    },
    navGate,
    learnEnabled,
    signedIn,
    canOpenAdmin,
    canOpenJobs,
    canOpenCreativePreview,
    siteConfig,
    siteConfigTrusted,
    navActive,
    navSelect,
    visibleExtensionNav,
    toNavItem,
  } = ctx;

  // Secondary tools & workspaces menu (replaces the old Dev pill).
  const toolsMenu: NavItem[] = [];

  if (navGate('dojo')) {
    toolsMenu.push({
      id: 'dojo',
      label: DOJO_HUB_LABEL,
      menuGroup: 'Practice & Arcade',
      badge: '02 Rebuild',
      description: 'Algorithm arcade, pattern games & drills',
      icon: Gamepad2,
      active: navActive('dojo', route === 'dojo'),
      onSelect: navSelect('dojo', () => enterDojo()),
      onWarm: () => void prefetchDojoRouteRoot(),
    });
  }

  if (navGate('swipe')) {
    toolsMenu.push({
      id: 'swipe',
      label: 'Swipe Mode',
      menuGroup: 'Practice & Arcade',
      badge: '03 Recall',
      description: 'Mobile-friendly flashcard & pattern deck',
      icon: CellPhoneIcon,
      active: navActive('swipe', route === 'mobile'),
      onSelect: navSelect('swipe', () => enterMobile()),
    });
  }

  if (learnEnabled && navGate('mind-maps')) {
    toolsMenu.push({
      id: 'mind-maps',
      label: 'Mind Maps',
      menuGroup: 'Practice & Arcade',
      badge: '01 Anchor',
      description: 'Visual topic maps and pattern breakdowns',
      icon: Network,
      active: navActive('mind-maps', route === 'mind-maps'),
      onSelect: navSelect('mind-maps', () => enterMindMaps()),
    });
  }

  if (learnEnabled && navGate('problems')) {
    toolsMenu.push({
      id: 'problems',
      label: MEMORY_GALLERY_LABEL,
      menuGroup: 'Practice & Arcade',
      badge: '01 Anchor',
      description: 'Browse public problem briefs & memory scenes',
      icon: ScrollText,
      active: navActive('problems', route === 'problems'),
      onSelect: navSelect('problems', enterProblems),
      onWarm: () => void prefetchPublicProblemsPage(),
    });
  }

  if (navGate('interviews')) {
    toolsMenu.push({
      id: 'interviews',
      label: 'Mock Interviews & Collab',
      menuGroup: 'Rehearse & Reference',
      badge: '04 Prove',
      description: 'Shared board for study, live rooms & mock interviews',
      icon: LayoutGrid,
      active: navActive('interviews', route === 'interviews' || route === 'interview'),
      onSelect: navSelect('interviews', enterInterviews),
    });
  }

  if (learnEnabled && navGate('certifications')) {
    toolsMenu.push({
      id: 'certifications',
      label: 'Certifications',
      menuGroup: 'Rehearse & Reference',
      badge: '04 Prove',
      description: 'Track credentials, claimable certificates & awards',
      icon: BadgeCheck,
      active: navActive('certifications', route === 'certifications'),
      onSelect: navSelect('certifications', enterCertifications),
      onWarm: () => void prefetchCertificationsPage(),
    });
  }

  if (learnEnabled && signedIn && navGate('scratch')) {
    toolsMenu.push({
      id: 'scratch',
      label: 'My Scratch',
      menuGroup: 'Rehearse & Reference',
      badge: '02 Rebuild',
      description: 'Personal code scratchpad, notes & bookmarks',
      icon: NotebookPen,
      active: navActive('scratch', route === 'scratch'),
      onSelect: navSelect('scratch', () => enterScratch()),
      onWarm: () => void prefetchScratchPad(),
    });
  }

  if (learnEnabled && signedIn && navGate('analytics')) {
    toolsMenu.push({
      id: 'analytics',
      label: 'Analytics & Mastery',
      menuGroup: 'Rehearse & Reference',
      badge: '03 Keep',
      description: 'Cognitive decay curves, skill radars & telemetry',
      icon: BarChart3,
      active: navActive('analytics', route === 'analytics'),
      onSelect: navSelect('analytics', () => enterAnalytics()),
      onWarm: () => void prefetchAnalyticsPage(),
    });
  }

  if (navGate('tech')) {
    toolsMenu.push({
      id: 'tech',
      label: 'Full-Stack Hub',
      menuGroup: 'Rehearse & Reference',
      badge: 'Track',
      description: '160 full-stack skills, system patterns & drills',
      icon: BookOpenText,
      active: navActive('tech', route === 'tech'),
      onSelect: navSelect('tech', () => enterTech()),
    });
  }

  if (navGate('calendly')) {
    toolsMenu.push({
      id: 'calendly',
      label: 'Scheduling',
      menuGroup: 'Rehearse & Reference',
      badge: 'Booking',
      description: 'Booking links, availability slots & calendar',
      icon: Calendar,
      active: navActive('calendly', route === 'calendly'),
      // `/calendly` hands viewers Jobs is open to on to the Jobs scheduler.
      onSelect: navSelect('calendly', enterCalendly),
    });
  }

  if (learnEnabled && canOpenCreativePreview && navGate('articles')) {
    toolsMenu.push({
      id: 'articles',
      label: 'Articles',
      menuGroup: 'Operator',
      badge: 'Studio',
      description: 'Editorial memory stories & article drafts',
      icon: Newspaper,
      active: navActive('articles', route === 'articles'),
      onSelect: navSelect('articles', enterArticles),
    });
  }

  if (navGate('experiments')) {
    toolsMenu.push({
      id: 'experiments',
      label: 'Experiments Lab',
      menuGroup: 'Operator',
      badge: 'Lab',
      description: 'Living systems lab & experimental algorithms',
      icon: FlaskConical,
      active: navActive('experiments', route === 'experiments'),
      onSelect: navSelect('experiments', () => enterExperiments()),
    });
  }

  if (learnEnabled && navGate('animation-hub') && canOpenAdmin) {
    toolsMenu.push({
      id: 'animation-hub',
      label: 'Animation Hub',
      menuGroup: 'Operator',
      badge: 'Admin',
      description: 'Operator animation studio & editor tooling',
      icon: Film,
      active: navActive('animation-hub', route === 'animation-hub'),
      onSelect: navSelect('animation-hub', enterAnimationHub),
    });
  }

  if (canOpenAdmin) {
    toolsMenu.push({
      id: 'admin',
      label: 'Admin Panel',
      menuGroup: 'Operator',
      badge: 'Admin',
      description: 'Operations console, content, billing & system',
      icon: ShieldCheck,
      active: false,
      // Full console swap — no chrome selection to paint ahead of it.
      onSelect: enterAdmin,
    });
  }

  for (const entry of visibleExtensionNav) {
    toolsMenu.push(toNavItem(entry, 'Extensions'));
  }

  if (toolsMenu.length) {
    const toolsActive = toolsMenu.some((entry) => entry.active) || route === 'interview';
    primary.push({
      id: 'tools',
      label: 'More Tools',
      icon: Compass,
      skin: 'tools',
      tier: 'secondary',
      active: toolsActive,
      onSelect: toolsMenu[0]?.onSelect ?? (() => {}),
      menu: toolsMenu,
      menuLabel: 'More tools & workspaces',
    });
  }

  // Jobs is an optional secondary career module — always visually quieter than
  // the core Memory Language & interview prep pills.
  // Résumé Studio is a page of Jobs now; its gate stays paired in navFlags.
  void navGate('resume');
  if (canOpenJobs && navGate('jobs')) {
    primary.push({
      id: 'jobs',
      label: 'Jobs',
      badge: 'Career',
      icon: Briefcase,
      skin: 'jobs',
      tier: 'secondary',
      active: navActive('jobs', route === 'jobs'),
      onSelect: navSelect('jobs', enterJobs),
    });
  }

  // Linear ERP: the business workspaces a signed-in account runs (sales,
  // stock, books, people). Secondary like Jobs; the route handles members
  // with no workspace yet.
  if (
    signedIn &&
    navGate('erp') &&
    isExtendedFeatureFlagEnabled(siteConfig, 'erp', { configTrusted: siteConfigTrusted })
  ) {
    primary.push({
      id: 'erp',
      label: 'ERP',
      badge: 'Business',
      icon: Building2,
      tier: 'secondary',
      active: navActive('erp', route === 'erp'),
      onSelect: navSelect('erp', enterErp),
    });
  }

  // Library and primary navigation live in the header.
  const sidebar: NavItem[] = [];

  if (learnEnabled) {
    // Scene Book navigation is retired from the sidebar and account menu.
    // The gate stays so navFlags remains paired with /learn/scenes.
    void navGate('scenes');
  }

  return sidebar;
}
