import {
  BookOpenText,
  Building2,
  ClipboardList,
  Cuboid,
  FlaskConical,
  Footprints,
  Gift,
  HelpCircle,
  Info,
  MessageSquarePlus,
  Newspaper,
  ScrollText,
  ShoppingBag,
  Signpost,
  Sparkles,
  Tags,
  User,
} from 'lucide-react';
import { getCompanyUrl } from '@/lib/appUrls';
import { MEMORY_GALLERY_LABEL } from '@/lib/seo/site';
import { STORE_LABEL } from '@/lib/chrome/landingCta';
import { requestReferralFocus } from '@/lib/navigation/referralFocus';
import { prefetchPublicProblemsPage } from '@/shell/prefetchRouteChunks';
import { openShortcutsHelp } from '@/shell/workspace/shortcutsHelpStore';
import {
  hasPageTour,
  requestLearnTourReplay,
  requestPageTour,
} from '@/surfaces/learning/learn/tour';
import type { NavGroup, NavGroupId, NavItem } from '@/lib/chrome/navTypes';
import type { NavBuildContext } from './navSettledId';

const GROUP_LABEL: Record<NavGroupId, string> = {
  practice: 'Practice',
  knowledge: 'Knowledge',
  interviews: 'Collaboration',
  account: 'Account',
  support: 'Help & support',
};

export function buildNavMenuGroups(ctx: NavBuildContext): NavGroup[] {
  const {
    nav: {
      route,
      enterProblems,
      enterTech,
      enterExperiments,
      enterAnimationHub,
      enterArticles,
      enterProfile,
      enterStore,
      enterPricing,
      enterLearn,
      enterAbout,
    },
    navGate,
    gate,
    signedIn,
    canOpenAdmin,
    canOpenCreativePreview,
    upgradeable,
    upgradePlanName,
    feedbackOperator,
    tourSurface,
    navActive,
    navSelect,
  } = ctx;

  const groups: NavGroup[] = [];

  const knowledgeItems: NavItem[] = [];
  if (navGate('problems')) {
    knowledgeItems.push({
      id: 'problems',
      label: MEMORY_GALLERY_LABEL,
      icon: ScrollText,
      active: navActive('problems', route === 'problems'),
      onSelect: navSelect('problems', enterProblems),
      onWarm: () => void prefetchPublicProblemsPage(),
    });
  }
  if (navGate('tech')) {
    knowledgeItems.push({
      id: 'tech',
      label: 'Full-Stack Hub',
      icon: BookOpenText,
      active: navActive('tech', route === 'tech'),
      onSelect: navSelect('tech', () => enterTech()),
    });
  }
  if (navGate('experiments')) {
    knowledgeItems.push({
      id: 'experiments',
      label: 'Experiments Lab',
      icon: FlaskConical,
      active: navActive('experiments', route === 'experiments'),
      onSelect: navSelect('experiments', () => enterExperiments()),
    });
  }
  // Operator tooling: the route 404s for anyone who cannot open the console.
  if (navGate('animation-hub') && canOpenAdmin) {
    knowledgeItems.push({
      id: 'animation-hub',
      label: 'Animation Hub',
      icon: Cuboid,
      active: navActive('animation-hub', route === 'animation-hub'),
      onSelect: navSelect('animation-hub', enterAnimationHub),
    });
  }
  // Landing uses the edge FAB; everywhere else Articles lives under Explore.
  if (canOpenCreativePreview && navGate('articles')) {
    knowledgeItems.push({
      id: 'articles',
      label: 'Articles',
      icon: Newspaper,
      active: navActive('articles', route === 'articles'),
      onSelect: navSelect('articles', enterArticles),
    });
  }
  if (knowledgeItems.length)
    groups.push({ id: 'knowledge', label: GROUP_LABEL.knowledge, items: knowledgeItems });

  const accountItems: NavItem[] = [
    {
      id: 'profile',
      label: 'Profile',
      icon: User,
      active: navActive('profile', route === 'profile'),
      onSelect: navSelect('profile', enterProfile),
    },
  ];
  // An action into Profile → Account, not a route of its own: it shares the
  // profile row's optimistic key so nothing stays lit once the page settles.
  if (signedIn && gate(['referrals'])) {
    accountItems.push({
      id: 'invite-friends',
      label: 'Invite friends',
      description: 'Share your link — you both get free Pro time',
      icon: Gift,
      active: false,
      onSelect: navSelect('profile', () => {
        requestReferralFocus();
        enterProfile();
      }),
    });
  }
  if (navGate('store')) {
    accountItems.push({
      id: 'store',
      label: STORE_LABEL,
      icon: ShoppingBag,
      active: navActive('store', route === 'store'),
      onSelect: navSelect('store', enterStore),
    });
  }
  if (navGate('pricing')) {
    accountItems.push({
      id: 'pricing',
      label: upgradeable ? `Upgrade to ${upgradePlanName}` : 'Pricing',
      icon: upgradeable ? Sparkles : Tags,
      active: navActive('pricing', route === 'pricing'),
      onSelect: navSelect('pricing', enterPricing),
    });
  }
  groups.push({ id: 'account', label: GROUP_LABEL.account, items: accountItems });

  const supportItems: NavItem[] = [];
  // Gated inline rather than through `NAV_FLAG_GATES`: `feedback` is an ACTION,
  // not a destination, so it has no row in `NAV_ITEM_ROUTE` to read a route
  // gate from. The gate is not optional
  // decoration — with the flag off `App.tsx` renders no `FeedbackHost` at all,
  // so `openFeedbackDialog` below reaches a bus with zero listeners and this
  // row becomes a click that does nothing and says nothing.
  if (gate(['feedback'])) {
    supportItems.push({
      id: 'feedback',
      // This entry raises whichever form FeedbackHost mounted, so it has to be
      // named by the same predicate. Labelled "Send feedback" for an operator,
      // it would open a triage form nobody asked for.
      label: feedbackOperator ? 'Report a task' : 'Send feedback',
      icon: feedbackOperator ? ClipboardList : MessageSquarePlus,
      active: false,
      onSelect: () => {
        void import('@linearbits/shared/feedback').then(({ openFeedbackDialog }) => {
          // A question is the reporter's most likely reason for opening this
          // from a Help menu; an operator filing from one is describing work.
          openFeedbackDialog(feedbackOperator ? {} : { kind: 'question' });
        });
      },
    });
  }
  // Same gate as the "My Learning" destination above: the walkthrough explains a
  // console a signed-out visitor cannot open, so offering it to them would be a
  // menu row that lands on the sign-in wall.
  if (signedIn && navGate('my-learning') && gate(['learn_tour'])) {
    supportItems.push({
      id: 'replay-walkthrough',
      label: 'Replay walkthrough',
      icon: Footprints,
      active: false,
      onSelect: () => {
        requestLearnTourReplay();
        enterLearn();
      },
    });
  }
  // A page tour points at the screen already open, so it is offered on any
  // screen that has one — guests included — and nowhere else.
  if (gate(['learn_tour']) && hasPageTour(tourSurface)) {
    supportItems.push({
      id: 'page-tour',
      label: 'Tour this page',
      icon: Signpost,
      active: false,
      onSelect: requestPageTour,
    });
  }
  const companyUrl = getCompanyUrl();
  supportItems.push(
    {
      id: 'shortcuts',
      label: 'Keyboard shortcuts',
      icon: HelpCircle,
      active: false,
      onSelect: openShortcutsHelp,
    },
    {
      id: 'about',
      label: 'About',
      icon: Info,
      active: navActive('about', route === 'about'),
      onSelect: navSelect('about', enterAbout),
    },
    {
      id: 'company',
      label: 'Company',
      icon: Building2,
      active: false,
      onSelect: () => window.location.assign(companyUrl),
      href: companyUrl,
    },
  );
  groups.push({ id: 'support', label: GROUP_LABEL.support, items: supportItems });

  return groups;
}
