import type { NavGroup, NavGroupId, NavItem } from '@/lib/chrome/navTypes';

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

/** Registry groups the global sidebar lists (see `AppSidebar`). */
const SIDEBAR_GROUP_IDS: ReadonlySet<NavGroupId> = new Set<NavGroupId>([
  'practice',
  'knowledge',
  'support',
]);

export function buildAccountMenuSections({
  primary = [],
  sidebar = [],
  groups = [],
  excludeIds,
  signedIn = false,
  sidebarCarriesMap = false,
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
}): AccountMenuSection[] {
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
