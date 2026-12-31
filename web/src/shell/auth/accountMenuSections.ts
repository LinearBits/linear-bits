import type { NavGroup, NavGroupId, NavItem } from '@/lib/chrome/navTypes';
import type { ActiveProductMode } from '@/lib/navigation/productMode';

/**
 * Re-exported so the menu's own `.tsx` files never name `navItems` in an import
 * specifier. The cycle gate resolves `.tsx` imports without erasing type-only
 * ones, so even `import type` there would register as the runtime edge that
 * navRegistryContext exists to avoid.
 */
export type { NavGroup, NavItem };

/**
 * The account menu carries destinations absent from the header. Keep the
 * remaining study, discovery, and support destinations in short disclosures,
 * while account actions sit directly in the menu body.
 */
export type AccountSectionId = 'study' | 'explore' | 'account' | 'support';

export interface AccountMenuSection {
  id: AccountSectionId;
  label: string;
  items: NavItem[];
  /**
   * When true the section is a submenu: one row until opened.
   */
  submenu: boolean;
}

const SECTION_LABEL: Record<AccountSectionId, string> = {
  study: 'Study tools',
  explore: 'Explore',
  account: 'Account',
  support: 'Help',
};

/**
 * Rows a signed-out visitor must not be offered. Profile is an account-only
 * destination; the menu shows the sign-in call to action in its place.
 */
const SIGNED_IN_ONLY_IDS: ReadonlySet<string> = new Set(['profile']);

const SUBMENU_IDS: ReadonlySet<AccountSectionId> = new Set<AccountSectionId>([
  'study',
  'explore',
  'support',
]);

/**
 * Operator destinations that sit in the account body rather than in Study
 * tools when the header folds its menus away: the console is where the
 * platform is run, not something to study.
 */
const ACCOUNT_DESTINATION_IDS: ReadonlySet<string> = new Set(['admin']);

/**
 * A header pill with a caret menu becomes its menu's rows. The pill itself is
 * dropped when a row already opens its destination (`sameAsParent`, or More
 * Tools, whose pill opens its first row).
 */
function flattenPillMenus(items: readonly NavItem[]): NavItem[] {
  return items.flatMap((item) => {
    const { menu, ...parent } = item;
    if (!menu?.length) return [item];
    const rowOpensParent = menu.some((sub) => sub.sameAsParent || sub.onSelect === item.onSelect);
    return rowOpensParent ? menu : [parent, ...menu];
  });
}

/**
 * Destinations Tech Prep's rail lists itself (`LEARN_RAIL_GROUPS` in linear-erp).
 * The menu leaves them out wherever that rail stands in for the header pills.
 */
export const LEARN_RAIL_NAV_IDS: ReadonlySet<string> = new Set([
  'my-learning',
  'courses',
  'course-map',
  'library',
  'tech',
  'memory',
  'plans',
  'dojo',
  'code-to-pattern',
  'scratch',
  'analytics',
  'certifications',
]);

/** Registry groups the global sidebar lists (see `AppSidebar`). */
const SIDEBAR_GROUP_IDS: ReadonlySet<NavGroupId> = new Set<NavGroupId>([
  'practice',
  'knowledge',
  'support',
]);

const ACCOUNT_OMIT_NON_LEARN_IDS: ReadonlySet<string> = new Set([
  'invite-friends',
  'store',
  'pricing',
  'admin',
]);

const SUPPORT_OMIT_NON_LEARN_IDS: ReadonlySet<string> = new Set([
  'replay-walkthrough',
  'page-tour',
  'company',
]);

export function buildAccountMenuSections({
  primary = [],
  sidebar = [],
  groups = [],
  excludeIds,
  signedIn = false,
  sidebarCarriesMap = false,
  mode = 'learn',
}: {
  /**
   * Primary destinations hidden by the current header layout. A pill with a
   * caret menu contributes its rows, so Problems and Admin stay reachable when
   * the header hides More Tools and Courses.
   */
  primary?: readonly NavItem[];
  sidebar?: readonly NavItem[];
  groups?: readonly NavGroup[];
  /** Destination IDs already visible in the header (including header dropdown menus). */
  excludeIds?: ReadonlySet<string>;
  signedIn?: boolean;
  /**
   * The global sidebar is on screen and already lists My Scratch, the study
   * tools, Explore, and Help — the menu keeps only what the sidebar does not.
   * Off-sidebar routes (Dojo, Articles, BigO City) still get the full set.
   */
  sidebarCarriesMap?: boolean;
  mode?: ActiveProductMode;
}): AccountMenuSection[] {
  if (mode !== 'learn') {
    const accountItems = groups
      .filter((group) => group.id === 'account')
      .flatMap((group) => group.items)
      .filter(
        (item) =>
          (signedIn || !SIGNED_IN_ONLY_IDS.has(item.id)) &&
          !ACCOUNT_OMIT_NON_LEARN_IDS.has(item.id) &&
          !excludeIds?.has(item.id),
      );
    const supportItems = groups
      .filter((group) => group.id === 'support')
      .flatMap((group) => group.items)
      .filter((item) => !SUPPORT_OMIT_NON_LEARN_IDS.has(item.id) && !excludeIds?.has(item.id));
    const result: AccountMenuSection[] = [];
    if (accountItems.length > 0) {
      result.push({
        id: 'account',
        label: SECTION_LABEL.account,
        items: accountItems,
        submenu: SUBMENU_IDS.has('account'),
      });
    }
    if (supportItems.length > 0) {
      result.push({
        id: 'support',
        label: SECTION_LABEL.support,
        items: supportItems,
        submenu: SUBMENU_IDS.has('support'),
      });
    }
    return result;
  }
  const seen = new Set<string>(excludeIds);
  // First section to claim an id keeps it.
  const take = (items: readonly NavItem[]): NavItem[] =>
    items.filter((item) => {
      if (seen.has(item.id)) return false;
      if (!signedIn && SIGNED_IN_ONLY_IDS.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  const groupItems = (id: NavGroupId): NavItem[] =>
    sidebarCarriesMap && SIDEBAR_GROUP_IDS.has(id)
      ? []
      : (groups.find((group) => group.id === id)?.items ?? []);

  const primaryRows = flattenPillMenus(primary);
  const studyRows = primaryRows.filter((item) => !ACCOUNT_DESTINATION_IDS.has(item.id));
  const accountRows = primaryRows.filter((item) => ACCOUNT_DESTINATION_IDS.has(item.id));

  const draft: { id: AccountSectionId; items: NavItem[] }[] = [
    {
      id: 'study',
      items: take([...studyRows, ...(sidebarCarriesMap ? [] : sidebar), ...groupItems('practice')]),
    },
    {
      id: 'explore',
      items: take(groupItems('knowledge')),
    },
    { id: 'account', items: take([...groupItems('account'), ...accountRows]) },
    { id: 'support', items: take(groupItems('support')) },
  ];

  return draft
    .filter((section) => section.items.length > 0)
    .map((section) => ({
      ...section,
      label: SECTION_LABEL[section.id],
      submenu: SUBMENU_IDS.has(section.id),
    }));
}
