import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';

/** An admin console module contributed by a platform module. */
export interface AdminModuleExtension {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  capabilities: readonly string[];
  group: 'Content' | 'Operations' | 'Customers' | 'Insights' | 'Settings' | 'Platform';
  path: string;
  icon: LucideIcon;
  accent: string;
  load: () => Promise<{ default: ComponentType }>;
}

export function getAdminModuleExtensions(): readonly AdminModuleExtension[] {
  return inTreePlatformModules.flatMap((mod) =>
    (mod.adminModules ?? []).map((entry): AdminModuleExtension => ({
      id: entry.id,
      title: entry.title,
      eyebrow: entry.eyebrow ?? 'Platform module',
      description: entry.description,
      capabilities: entry.capabilities ?? [],
      group: entry.group as AdminModuleExtension['group'],
      path: entry.path,
      icon: entry.icon,
      accent: entry.accent ?? '#38bdf8',
      load: entry.load,
    })),
  );
}
