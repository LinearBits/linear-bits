import type { LucideIcon } from 'lucide-react';
import type { ActiveProductMode } from '@/lib/navigation/productMode';

export type NavGroupId = 'practice' | 'knowledge' | 'interviews' | 'account' | 'support';

export interface NavItem {
  id: string;
  /** Product ownership for extension destinations. Null means outside the workspace products. */
  productMode?: ActiveProductMode | null | undefined;
  label: string;
  icon: LucideIcon;
  active: boolean;
  /**
   * Lit as the area you are in without being the current page: a split pill
   * whose menu entry is current (Courses while you browse Problems). Only
   * `active` sets `aria-current`, so no page is announced twice.
   */
  activeArea?: boolean;
  /**
   * A menu entry that repeats its parent's own destination. Dropdowns list it so
   * both doors read side by side; lists that already show the parent row (the
   * phone drawer) skip it.
   */
  sameAsParent?: boolean;
  onSelect: () => void;
  onWarm?: () => void;
  /** External navigation (full page load) — renders as an anchor for a11y/middle-click. */
  href?: string;
  /** Header pill shows icon only; `label` remains the accessible name. */
  iconOnly?: boolean;
  /** Distinct chrome for unified header tiers. `memory` is the signature Memory Language pill; `tools` is More Tools; `jobs` is the secondary career module. */
  skin?: 'memory' | 'tools' | 'jobs';
  /** Hierarchy tier in the unified global header. Defaults to `'core'`. */
  tier?: 'core' | 'secondary';
  /** Optional section heading when rendered inside a grouped dropdown menu. */
  menuGroup?: string;
  /** One line under the label, for entries rendered in a menu rather than a pill. */
  description?: string;
  badge?: string;
  /**
   * The destination is plan-held and this viewer's plan lacks it: the entry
   * stays clickable (its page shows the wall) and wears the small Pro lock.
   */
  planLocked?: boolean;
  /**
   * Companion destinations hung off this entry's own control (the Memory Language
   * pill grows a caret for them). The entry's `onSelect` is untouched: the menu is
   * an addition beside the button, never a replacement for it.
   */
  menu?: NavItem[];
  /**
   * Accessible name of the caret that opens `menu`.
   */
  menuLabel?: string;
}

export interface NavGroup {
  id: NavGroupId;
  label: string;
  items: NavItem[];
}

export interface NavRegistry {
  /** Center header pills and always-available grouped destinations. */
  primary: NavItem[];
  /** Extra top-level sidebar destinations. Library lives in the header; Course map is in-app. */
  sidebar: NavItem[];
  /** Grouped destinations for compact pills when the full set is flattened. */
  groups: NavGroup[];
}
