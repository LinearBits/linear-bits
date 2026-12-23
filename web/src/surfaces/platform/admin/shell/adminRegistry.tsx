import { lazy } from 'react';
import { type Profile } from '@linearbits/shared/api/types';
import {
  isPlatformOwner,
  profileCanAccessModule,
  type AdminModuleId,
} from '@linearbits/shared/permissions';
import { companiesModule } from '@admin/modules/companies/companiesModule';
import { compsModule } from '@admin/modules/comps/compsModule';
import { getAdminModuleExtensions } from '@admin/modules/extensions';
import { packOwnerOf } from '@/lib/extensions/contributions';
import { framedExtensionComponent } from '@/shell/extensions';
import {
  ADMIN_OVERVIEW_TITLE,
  type AdminModule,
  type BuiltinLazyModuleId,
  builtinLazyModuleMetadata,
  builtinModuleGroups,
} from './adminRegistryModules';

export { ADMIN_OVERVIEW_TITLE, type AdminModule };

const ErrorsWorkbench = lazy(() =>
  import('@admin/modules/errors/ErrorsWorkbench').then((m) => ({ default: m.ErrorsWorkbench })),
);
const ContentWorkbench = lazy(() =>
  import('@admin/modules/content/ContentWorkbench').then((m) => ({ default: m.ContentWorkbench })),
);
const UsersWorkbench = lazy(() =>
  import('@admin/modules/users/UsersWorkbench').then((m) => ({ default: m.UsersWorkbench })),
);
const PeopleWorkbench = lazy(() =>
  import('@admin/modules/people/PeopleWorkbench').then((m) => ({ default: m.PeopleWorkbench })),
);
const BillingWorkbench = lazy(() =>
  import('@admin/modules/billing/BillingWorkbench').then((m) => ({ default: m.BillingWorkbench })),
);
const BillingCatalogWorkbench = lazy(() =>
  import('@admin/modules/billing/BillingCatalogWorkbench').then((m) => ({
    default: m.BillingCatalogWorkbench,
  })),
);
const ConfigWorkbench = lazy(() =>
  import('@admin/modules/config/ConfigWorkbench').then((m) => ({ default: m.ConfigWorkbench })),
);
const FlagsWorkbench = lazy(() =>
  import('@admin/modules/flags/FlagsWorkbench').then((m) => ({ default: m.FlagsWorkbench })),
);
const PagesWorkbench = lazy(() =>
  import('@admin/modules/pages/PagesWorkbench').then((m) => ({ default: m.PagesWorkbench })),
);
const DatabaseModule = lazy(() =>
  import('@admin/modules/data/DatabaseModule').then((m) => ({ default: m.DatabaseModule })),
);
const InterviewWorkbench = lazy(() =>
  import('@admin/modules/interview/InterviewWorkbench').then((m) => ({
    default: m.InterviewWorkbench,
  })),
);
const TemplatesWorkbench = lazy(() =>
  import('@admin/modules/templates/TemplatesWorkbench').then((m) => ({
    default: m.TemplatesWorkbench,
  })),
);
const AccessWorkbench = lazy(() =>
  import('@admin/modules/access/AccessWorkbench').then((m) => ({ default: m.AccessWorkbench })),
);
const AuditWorkbench = lazy(() =>
  import('@admin/modules/audit/AuditWorkbench').then((m) => ({ default: m.AuditWorkbench })),
);
const SystemWorkbench = lazy(() =>
  import('@admin/modules/system/SystemWorkbench').then((m) => ({ default: m.SystemWorkbench })),
);
const ExtensionsWorkbench = lazy(() =>
  import('@admin/modules/extensions/ExtensionsWorkbench').then((m) => ({
    default: m.ExtensionsWorkbench,
  })),
);
const FeedbackWorkbench = lazy(() =>
  import('@admin/modules/feedback/FeedbackWorkbench').then((m) => ({
    default: m.FeedbackWorkbench,
  })),
);
const CommunityWorkbench = lazy(() =>
  import('@admin/modules/community/CommunityWorkbench').then((m) => ({
    default: m.CommunityWorkbench,
  })),
);
const AnalyticsWorkbench = lazy(() =>
  import('@admin/modules/analytics/AnalyticsWorkbench').then((m) => ({
    default: m.AnalyticsWorkbench,
  })),
);
const GrowthWorkbench = lazy(() =>
  import('@admin/modules/growth/GrowthWorkbench').then((m) => ({ default: m.GrowthWorkbench })),
);
const MlLabWorkbench = lazy(() =>
  import('@admin/modules/ml/MlLabWorkbench').then((m) => ({ default: m.MlLabWorkbench })),
);
const DocsWorkbench = lazy(() =>
  import('@admin/modules/docs/DocsWorkbench').then((m) => ({ default: m.DocsWorkbench })),
);
const JobsWorkbench = lazy(() =>
  import('@admin/modules/jobs/JobsWorkbench').then((m) => ({ default: m.JobsWorkbench })),
);
const ErpPlatformWorkbench = lazy(() =>
  import('@admin/modules/erp/ErpPlatformWorkbench').then((m) => ({
    default: m.ErpPlatformWorkbench,
  })),
);

const builtinModuleComponents: Record<BuiltinLazyModuleId, AdminModule['component']> = {
  content: ContentWorkbench,
  pages: PagesWorkbench,
  interview: InterviewWorkbench,
  feedback: FeedbackWorkbench,
  users: UsersWorkbench,
  people: PeopleWorkbench,
  billing: BillingWorkbench,
  'billing-catalog': BillingCatalogWorkbench,
  database: DatabaseModule,
  config: ConfigWorkbench,
  flags: FlagsWorkbench,
  templates: TemplatesWorkbench,
  access: AccessWorkbench,
  audit: AuditWorkbench,
  errors: ErrorsWorkbench,
  system: SystemWorkbench,
  extensions: ExtensionsWorkbench,
  community: CommunityWorkbench,
  analytics: AnalyticsWorkbench,
  growth: GrowthWorkbench,
  ml: MlLabWorkbench,
  docs: DocsWorkbench,
  jobs: JobsWorkbench,
  'erp-platform': ErpPlatformWorkbench,
};

const registeredModules: readonly AdminModule[] = [
  ...builtinLazyModuleMetadata.map((meta) => ({
    ...meta,
    component: builtinModuleComponents[meta.id],
  })),
  companiesModule,
  compsModule,
];

const moduleIds = new Set<string>(registeredModules.map((module) => module.id));
const modulePaths = new Set(registeredModules.map((module) => module.path));
const extensionAdminModules = getAdminModuleExtensions().map((ext): AdminModule => {
  if (!ext.id.startsWith('ext-') || !ext.path.startsWith('ext-')) {
    throw new Error(`Extension admin module "${ext.id}" requires an ext- ID and path`);
  }
  if (moduleIds.has(ext.id) || modulePaths.has(ext.path)) {
    throw new Error(`Duplicate admin module ID or path "${ext.id}" / "${ext.path}"`);
  }
  moduleIds.add(ext.id);
  modulePaths.add(ext.path);
  const { load, ...metadata } = ext;
  return {
    ...metadata,
    id: ext.id as `ext-${string}`,
    resource: 'data',
    ownerOnly: true,
    component: framedExtensionComponent(
      load,
      packOwnerOf('adminModules', ext.id) ?? ext.id,
      ext.title,
      undefined,
      { ignoreModuleSwitch: true },
    ),
  };
});

export const ADMIN_MODULE_GROUPS = builtinModuleGroups.map((group) => ({
  ...group,
  moduleIds: [
    ...group.moduleIds,
    ...extensionAdminModules
      .filter((module) => module.group === group.label)
      .map((module) => module.id),
  ],
}));

const allRegisteredModules: readonly AdminModule[] = [
  ...registeredModules,
  ...extensionAdminModules,
];

/**
 * Every module in navigation order — group by group, as the sidebar lists
 * them — so the launcher, the palette and the ⌥-digit shortcuts all count the
 * same way the operator reads the sidebar.
 */
export const adminModules: readonly AdminModule[] = [
  ...ADMIN_MODULE_GROUPS.flatMap((group) =>
    group.moduleIds.flatMap((id) => allRegisteredModules.filter((module) => module.id === id)),
  ),
  ...allRegisteredModules.filter(
    (module) => !ADMIN_MODULE_GROUPS.some((group) => group.moduleIds.includes(module.id)),
  ),
];

/** Strips the canonical `/admin` mount prefix and outer slashes. */
export function adminSubpath(pathname: string): string {
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  if (trimmed === 'admin') return '';
  if (trimmed.startsWith('admin/')) return trimmed.slice('admin/'.length);
  return trimmed;
}

export function getAdminModule(pathname: string): AdminModule | undefined {
  const trimmed = adminSubpath(pathname);
  return adminModules.find((m) => m.path === trimmed);
}

/**
 * Console pages routed outside the registry, by path prefix, and the module
 * whose grant opens them. The memory-room grid is a Content Studio page (it
 * lives beside the Memory rooms tab), so it opens with the Content grant.
 */
const NESTED_ROUTE_MODULES: readonly { prefix: string; moduleId: AdminModule['id'] }[] = [
  { prefix: 'memory-rooms/grid', moduleId: 'content' },
];

/**
 * The module whose access rule guards a console path: its registry module, or
 * the module that owns a nested page. Undefined for the launcher and the
 * owner-only overview, which the route guard handles itself.
 */
export function getAdminRouteModule(pathname: string): AdminModule | undefined {
  const trimmed = adminSubpath(pathname);
  const direct = getAdminModule(trimmed);
  if (direct) return direct;
  const nested = NESTED_ROUTE_MODULES.find(
    ({ prefix }) => trimmed === prefix || trimmed.startsWith(`${prefix}/`),
  );
  return nested ? adminModules.find((m) => m.id === nested.moduleId) : undefined;
}

/**
 * The one question every module list asks. Kept here rather than inlined at the
 * four call sites (launcher, shell nav, command palette, route guard) so a
 * module cannot be visible in one and hidden in another — which is how a
 * revoked operator ends up with a card that 403s on click.
 */
export function canOpenAdminModule(profile: Profile | null, module: AdminModule): boolean {
  if (module.ownerOnly) return isPlatformOwner(profile);
  return profileCanAccessModule(
    profile,
    module.viaModule ?? (module.id as AdminModuleId),
    module.viaLevel ?? 'view',
  );
}

/** Modules this profile may open, in registry order. */
export function visibleAdminModules(profile: Profile | null): readonly AdminModule[] {
  return adminModules.filter((module) => canOpenAdminModule(profile, module));
}
