import { Bell, Boxes, KeyRound, Laptop, Palette, type LucideIcon } from 'lucide-react';
import type { SettingsTab } from '@/store/workspace';

export type SettingsSection = {
  readonly id: SettingsTab;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly group: 'Preferences' | 'Integrations & apps';
};

export const BUILT_IN_SETTINGS_SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Preferences' },
  { id: 'workspace', label: 'Workspace', icon: Laptop, group: 'Preferences' },
  { id: 'feedback', label: 'Sound & motion', icon: Bell, group: 'Preferences' },
  { id: 'profile', label: 'Integrations', icon: KeyRound, group: 'Integrations & apps' },
  { id: 'extensions', label: 'Extensions', icon: Boxes, group: 'Integrations & apps' },
] as const satisfies readonly SettingsSection[];
