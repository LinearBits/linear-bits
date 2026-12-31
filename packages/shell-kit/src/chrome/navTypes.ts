import type { LucideIcon } from 'lucide-react';
import type { ActiveProductMode } from '../config/productMode';

export type NavGroupId = 'practice' | 'knowledge' | 'interviews' | 'account' | 'support';

export interface NavItem {
  id: string;
  productMode?: ActiveProductMode | null | undefined;
  label: string;
  icon: LucideIcon;
  active: boolean;
  activeArea?: boolean;
  sameAsParent?: boolean;
  onSelect: () => void;
  onWarm?: () => void;
  href?: string;
  iconOnly?: boolean;
  skin?: 'memory' | 'tools' | 'jobs';
  tier?: 'core' | 'secondary';
  menuGroup?: string;
  description?: string;
  badge?: string;
  planLocked?: boolean;
  menu?: NavItem[];
  menuLabel?: string;
}

export interface NavGroup {
  id: NavGroupId;
  label: string;
  items: NavItem[];
}

export interface NavRegistry {
  primary: NavItem[];
  sidebar: NavItem[];
  groups: NavGroup[];
}
