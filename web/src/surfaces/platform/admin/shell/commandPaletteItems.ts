import { GaugeIcon, HouseIcon, type LucideIcon } from 'lucide-react';
import type { Profile } from '@linearbits/shared/api/types';
import { ADMIN_OVERVIEW_TITLE, adminModules, canOpenAdminModule } from './adminRegistry';

export type SearchHit = {
  resource: string;
  resourceLabel: string;
  icon: string;
  id: string;
  label: string;
};

export type Item =
  | {
      kind: 'destination';
      id: string;
      title: string;
      description: string;
      group: string;
      path: string;
      icon: LucideIcon;
      accent: string;
      fullAdminOnly?: boolean;
    }
  | {
      kind: 'module';
      id: string;
      title: string;
      description: string;
      group: string;
      path: string;
      icon: LucideIcon;
      accent: string;
    }
  | {
      kind: 'command';
      id: string;
      title: string;
      description: string;
      group: string;
      icon: LucideIcon;
      accent: string;
      keywords: string;
      run: () => void;
    }
  | { kind: 'record'; hit: SearchHit };

export type SearchResults = {
  query: string;
  hits: SearchHit[];
};

export const NAVIGATION_DESTINATIONS: readonly Extract<Item, { kind: 'destination' }>[] = [
  {
    kind: 'destination',
    id: 'all-modules',
    title: 'Home',
    description: 'Start page — all modules you can open, grouped like the sidebar.',
    group: 'Navigation',
    path: '/admin',
    icon: HouseIcon,
    accent: '#14b8a6',
  },
  {
    kind: 'destination',
    id: 'operations-overview',
    title: ADMIN_OVERVIEW_TITLE,
    description: 'Monitor live operations, platform health, and admin activity.',
    group: 'Navigation',
    path: '/admin/overview',
    icon: GaugeIcon,
    accent: '#818cf8',
    fullAdminOnly: true,
  },
];

/**
 * Search resources whose owning module opens a record from `?open=<id>`
 * (UsersWorkbench, FeedbackWorkbench via useFeedbackModel, InterviewWorkbench).
 * Anything else, or a module the viewer cannot open, falls back to the
 * Database explorer's row sheet.
 */
const RECORD_DEEP_LINKS: Readonly<Record<string, string>> = {
  profiles: 'users',
  product_feedback: 'feedback',
  interview_sessions: 'interview',
};

export function recordHitPath(profile: Profile | null, hit: Pick<SearchHit, 'resource' | 'id'>) {
  const moduleId = RECORD_DEEP_LINKS[hit.resource];
  const owner = moduleId ? adminModules.find((module) => module.id === moduleId) : undefined;
  const id = encodeURIComponent(hit.id);
  if (owner && canOpenAdminModule(profile, owner)) return `/admin/${owner.path}?open=${id}`;
  return `/admin/data?resource=${encodeURIComponent(hit.resource)}&open=${id}`;
}
