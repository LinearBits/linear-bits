import {
  BellIcon,
  BoxesIcon,
  FileStackIcon,
  KeyRoundIcon,
  LaptopIcon,
  PaletteIcon,
  type LucideIcon,
} from 'lucide-react';
import type { SettingsTab } from '@/store/workspace';

export type SettingsSection = {
  readonly id: SettingsTab;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly group: 'Preferences' | 'Integrations & apps';
};

export const BUILT_IN_SETTINGS_SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: PaletteIcon, group: 'Preferences' },
  { id: 'workspace', label: 'Workspace', icon: LaptopIcon, group: 'Preferences' },
  { id: 'feedback', label: 'Sound & motion', icon: BellIcon, group: 'Preferences' },
  { id: 'templates', label: 'Templates', icon: FileStackIcon, group: 'Preferences' },
  { id: 'profile', label: 'Integrations', icon: KeyRoundIcon, group: 'Integrations & apps' },
  { id: 'extensions', label: 'Extensions', icon: BoxesIcon, group: 'Integrations & apps' },
] as const satisfies readonly SettingsSection[];
