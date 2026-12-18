import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import {
  Activity,
  Blocks,
  Bug,
  BarChart3,
  BookOpenText,
  BriefcaseBusiness,
  ContactRound,
  CreditCard,
  Database,
  FileText,
  FlaskConical,
  FolderTree,
  Gift,
  MailOpen,
  MessageSquareHeart,
  MessagesSquare,
  Rocket,
  ScrollText,
  ServerCog,
  Settings,
  ShieldCheck,
  ToggleRight,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';
import { type Profile } from '@linearbits/shared/api/types';
import {
  isPlatformOwner,
  profileCanAccessModule,
  type AdminGrantLevel,
  type AdminModuleId,
  type AdminResource,
} from '@linearbits/shared/permissions';
import { getAdminModuleExtensions } from '@admin/modules/extensions';
import { packOwnerOf } from '@/lib/extensions/contributions';
import { framedExtensionComponent } from '@/shell/extensions';

/** The owner-only `/overview` route, named once for the shell, palette and workbench. */
export const ADMIN_OVERVIEW_TITLE = 'Operations overview';

type AdminModuleGroup =
  | 'Content'
  | 'Operations'
  | 'Customers'
  | 'Insights'
  | 'Settings'
  | 'Platform';

export type AdminModule = {
  /**
   * The shared catalog id, so a console module and the grid row that grants it
   * cannot drift apart — registering a module under a name
   * ADMIN_MODULE_CATALOG does not know is a type error rather than a checkbox
   * that grants nothing. `access` is the one exception: it administers the grid
   * rather than being granted by it, so it carries `ownerOnly` instead.
   */
  id:
    | AdminModuleId
    | 'access'
    | 'comps'
    | 'audit'
    | 'people'
    | 'system'
    | 'extensions'
    | 'growth'
    | 'ml'
    | 'docs'
    | 'jobs'
    | 'errors'
    | `ext-${string}`;
  title: string;
  eyebrow: string;
  description: string;
  capabilities: readonly string[];
  group: AdminModuleGroup;
  resource: AdminResource;
  /** Reachable only by the platform owner, never by a grant. */
  ownerOnly?: boolean;
  /**
   * A console view that rides another module's grant instead of carrying its
   * own catalog row — the Audit log is readable by whoever may browse the
   * Database, exactly as `GET /api/admin/audit` authorizes it server-side.
   */
  viaModule?: AdminModuleId;
  /**
   * The level of `viaModule`'s grant that opens this view (default `view`).
   * Jobs reads and writes through `CanManageJobSources` — Site Config manage —
   * on every route, so a view-only Site Config grant would open a module that
   * answers 403 everywhere.
   */
  viaLevel?: AdminGrantLevel;
  icon: LucideIcon;
  path: string;
  component: LazyExoticComponent<ComponentType> | ComponentType;
  /** Accent color for dashboard deck cards. */
  accent: string;
};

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
const CompsWorkbench = lazy(() =>
  import('@admin/modules/comps/CompsWorkbench').then((m) => ({ default: m.CompsWorkbench })),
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
/**
 * Learn's back office: the learning product and the Jobs board it now serves
 * at `/jobs` (the `jobhub` API in this repo). The standalone console's Open
 * News command center runs against a different backend
 * (`VITE_NEWS_API_SERVER_URL`) and stays out.
 */
const builtinModuleGroups: readonly {
  label: AdminModuleGroup;
  moduleIds: readonly AdminModule['id'][];
}[] = [
  { label: 'Content', moduleIds: ['content', 'pages'] },
  { label: 'Operations', moduleIds: ['interview', 'jobs', 'feedback', 'community'] },
  {
    label: 'Customers',
    moduleIds: ['users', 'people', 'billing', 'billing-catalog', 'comps', 'growth'],
  },
  { label: 'Insights', moduleIds: ['analytics', 'ml'] },
  { label: 'Settings', moduleIds: ['config', 'flags', 'templates', 'access'] },
  {
    label: 'Platform',
    moduleIds: ['system', 'extensions', 'database', 'audit', 'errors', 'docs', 'erp-platform'],
  },
];

const registeredModules: readonly AdminModule[] = [
  {
    id: 'content',
    title: 'Content Studio',
    eyebrow: 'Learning catalog',
    description:
      'Author courses, topics, interview problems, and publish Scene Book scenes and artwork.',
    capabilities: ['Courses', 'Topics', 'Interview problems', 'Scene Book publishing'],
    group: 'Content',
    resource: 'content',
    icon: FolderTree,
    path: 'content',
    component: ContentWorkbench,
    accent: '#34d399',
  },
  {
    id: 'pages',
    title: 'Pages & Docs',
    eyebrow: 'Publishing system',
    description: 'Edit help docs, marketing pages, and publish block content.',
    capabilities: ['Help docs', 'Marketing pages', 'Block publishing'],
    group: 'Content',
    resource: 'pages',
    icon: FileText,
    path: 'pages',
    component: PagesWorkbench,
    accent: '#fb7185',
  },
  {
    id: 'interview',
    title: 'Interview ops',
    eyebrow: 'Interview intelligence',
    description: 'Review interview sessions and safely operate bookings, links, and availability.',
    capabilities: ['Session review', 'Booking lifecycle', 'Scheduling setup'],
    group: 'Operations',
    resource: 'data',
    icon: Video,
    path: 'interview',
    component: InterviewWorkbench,
    accent: '#c084fc',
  },
  {
    id: 'feedback',
    title: 'Feedback',
    eyebrow: 'Voice of the user',
    description: 'Triage bugs, ideas, and improvements with the page they were reported from.',
    capabilities: ['Bug triage', 'Idea backlog', 'Page context'],
    group: 'Operations',
    resource: 'feedback',
    icon: MessageSquareHeart,
    path: 'feedback',
    component: FeedbackWorkbench,
    accent: '#f472b6',
  },
  {
    id: 'users',
    title: 'Accounts',
    eyebrow: 'Customer access',
    description:
      'Look up accounts, view admin roles (managed in Admin Access), and inspect profiles.',
    capabilities: ['Account lookup', 'Role visibility', 'Profile review'],
    group: 'Customers',
    resource: 'users',
    icon: Users,
    path: 'users',
    component: UsersWorkbench,
    accent: '#a78bfa',
  },
  {
    id: 'people',
    title: 'People',
    eyebrow: 'Across products',
    description:
      'One account across Learn, Jobs and the ERP: hiring teams, linked ERP accounts and workspaces.',
    capabilities: ['Directory search', 'Jobs hiring teams', 'ERP accounts', 'Cross-product view'],
    group: 'Customers',
    resource: 'users',
    // Rides the Accounts grant, exactly as `/api/admin/people` authorizes it.
    viaModule: 'users',
    icon: ContactRound,
    path: 'people',
    component: PeopleWorkbench,
    accent: '#38bdf8',
  },
  {
    id: 'billing',
    title: 'Revenue',
    eyebrow: 'Revenue controls',
    description: 'Grant comps, adjust plans, and clear Stripe-linked billing state.',
    capabilities: ['Plan overrides', 'Credits', 'Stripe state'],
    group: 'Customers',
    resource: 'billing',
    ownerOnly: true,
    icon: CreditCard,
    path: 'billing',
    component: BillingWorkbench,
    accent: '#fbbf24',
  },
  {
    id: 'billing-catalog',
    title: 'Billing Catalog',
    eyebrow: 'Subscription engine',
    description:
      'Manage services, entitlements, plans, offers, grant rules, paywalls, and token prices.',
    capabilities: ['Services', 'Plans & offers', 'Grant rules', 'Paywalls', 'Token prices'],
    group: 'Customers',
    // Route entry uses the billing-catalog module grant; the resource key is
    // metadata shared with the access grid, not the catalog API's permission.
    resource: 'config',
    ownerOnly: true,
    icon: CreditCard,
    path: 'billing-catalog',
    component: BillingCatalogWorkbench,
    accent: '#f59e0b',
  },
  {
    id: 'database',
    title: 'Database',
    eyebrow: 'Data operations',
    description: 'Browse and edit every admin-managed table with dialog-sheet forms.',
    capabilities: ['Table explorer', 'Record editing', 'Schema visibility'],
    group: 'Platform',
    resource: 'data',
    ownerOnly: true,
    icon: Database,
    path: 'data',
    component: DatabaseModule,
    accent: '#818cf8',
  },
  {
    id: 'config',
    title: 'Site Config',
    eyebrow: 'Platform controls',
    // "Maintenance mode" implies the app stops serving; the toggle only shows a
    // banner, so the launcher promised an operator more than it does.
    description:
      'Schedule the owner daily report, set the home hero, and manage the maintenance notice.',
    capabilities: ['Daily platform report', 'Hero layout', 'Maintenance notice'],
    group: 'Settings',
    resource: 'config',
    icon: Settings,
    path: 'config',
    component: ConfigWorkbench,
    accent: '#94a3b8',
  },
  {
    id: 'flags',
    title: 'Feature Flags',
    eyebrow: 'Release controls',
    description:
      'Global kill switches with a typed reason, reset-to-default, impact preview, and change history.',
    capabilities: ['Kill switches', 'Reset to default', 'Impact preview', 'Change history'],
    group: 'Settings',
    // Reach is decided by the module id above: every /api/admin/feature-flags
    // route is CanViewFeatureFlags / CanManageFeatureFlags, and the change
    // history read on /api/admin/audit?resource=feature_flags is authorized on
    // the same grant. This field is the LEGACY resource axis, which has no
    // `flags` bucket — 'config' is what ADMIN_MODULE_CATALOG maps `flags` to, so
    // the two sides stay in step for the support/editor roles that still use it.
    resource: 'config',
    icon: ToggleRight,
    path: 'flags',
    component: FlagsWorkbench,
    accent: '#22d3ee',
  },
  {
    id: 'templates',
    title: 'Templates',
    eyebrow: 'Message registry',
    description:
      'Every email and in-app template the system ships, rendered with sample data straight from the mailer.',
    capabilities: ['Email templates', 'Live preview', 'Variables', 'Delivery status'],
    group: 'Settings',
    resource: 'config',
    icon: MailOpen,
    path: 'templates',
    component: TemplatesWorkbench,
    accent: '#f97316',
  },
  {
    id: 'comps',
    title: 'Free Access',
    eyebrow: 'Gifted subscriptions',
    description: 'Give someone Pro on the house for a week, two weeks, a month, or a year.',
    capabilities: ['Gift by email', 'Invitation links', 'Revoke access'],
    group: 'Customers',
    // Nominal only — every route is owner-gated server-side, and `ownerOnly` is
    // what hides the card. Gifting a paid plan is not something a `billing`
    // grant should carry.
    resource: 'billing',
    ownerOnly: true,
    icon: Gift,
    path: 'comps',
    component: CompsWorkbench,
    accent: '#34d399',
  },
  {
    id: 'access',
    title: 'Admin Access',
    eyebrow: 'Who gets in',
    description: 'Grant console access to teammates on the company domain, one module at a time.',
    capabilities: ['Module grid', 'Allowed domains', 'Role changes'],
    group: 'Settings',
    // Nominal only — every route this module calls is gated on the owner tier
    // server-side, and `ownerOnly` is what actually hides the card here.
    resource: 'users',
    ownerOnly: true,
    icon: ShieldCheck,
    path: 'access',
    component: AccessWorkbench,
    accent: '#a78bfa',
  },
  {
    id: 'audit',
    title: 'Audit log',
    eyebrow: 'Who changed what',
    description:
      'Every audited admin action, filterable by actor, action, resource, record and date, with the stored before/after.',
    capabilities: ['Filter & search', 'Before / after diff', 'CSV export'],
    group: 'Platform',
    resource: 'data',
    viaModule: 'database',
    ownerOnly: true,
    icon: ScrollText,
    path: 'audit',
    component: AuditWorkbench,
    accent: '#60a5fa',
  },
  {
    id: 'errors',
    title: 'Error reporting',
    eyebrow: 'Reliability',
    description:
      'Investigate browser and backend failures, inspect stacks and releases, and resolve recurring issues.',
    capabilities: ['Issue inbox', 'Stack traces', 'Resolve and mute', 'Automatic reopening'],
    group: 'Platform',
    resource: 'config',
    viaModule: 'config',
    viaLevel: 'manage',
    icon: Bug,
    path: 'errors',
    component: ErrorsWorkbench,
    accent: '#f87171',
  },
  {
    id: 'system',
    title: 'System',
    eyebrow: 'Platform health',
    description:
      'Mail delivery, webhooks, background jobs, migrations, ops alerts, and active sessions in one place.',
    capabilities: ['Mail outbox', 'Webhooks', 'Migrations & seeds', 'Ops alerts'],
    group: 'Platform',
    resource: 'data',
    ownerOnly: true,
    icon: Activity,
    path: 'system',
    component: SystemWorkbench,
    accent: '#2dd4bf',
  },
  {
    id: 'extensions',
    title: 'Modules',
    eyebrow: 'Platform modules & suites',
    description:
      'Inspect Core modules, @linearbits/sdk platform modules, course packs, ERP domain suites, /api/ext/* Go modules, GDPR tables, and ext_* flags.',
    capabilities: [
      'Core & SDK modules',
      'ERP domain suites',
      'Go /api/ext/* health',
      'Module flags',
    ],
    group: 'Platform',
    resource: 'data',
    ownerOnly: true,
    icon: Blocks,
    path: 'extensions',
    component: ExtensionsWorkbench,
    accent: '#38bdf8',
  },
  {
    id: 'community',
    title: 'Community',
    eyebrow: 'Comments & reactions',
    description:
      'Moderate learner comments and see what gets reacted to across problems, rooms and plans.',
    capabilities: ['Comment moderation', 'Reaction totals', 'CSV export'],
    group: 'Operations',
    resource: 'feedback',
    icon: MessagesSquare,
    path: 'community',
    component: CommunityWorkbench,
    accent: '#f59e0b',
  },
  {
    id: 'analytics',
    title: 'Product Analytics',
    eyebrow: 'Learning and engagement',
    description: 'Explore active learning, problem practice, rooms, features, and feedback trends.',
    capabilities: ['Activity trends', 'Practice and rooms', 'Feature adoption', 'Feedback themes'],
    group: 'Insights',
    resource: 'data',
    icon: BarChart3,
    path: 'analytics',
    component: AnalyticsWorkbench,
    accent: '#38bdf8',
  },
  {
    id: 'growth',
    title: 'Growth',
    eyebrow: 'Promo codes & referrals',
    description:
      'Run free-month promo codes (card required) and the give-a-week referral program, and see which links turn into paying customers.',
    capabilities: ['Promo codes', 'Referral funnel', 'Referrer leaderboard', 'Program settings'],
    group: 'Customers',
    // Nominal only — every /api/admin/growth route is owner-gated server-side,
    // and `ownerOnly` is what hides the card. Trials and rewards give away a
    // paid plan, which no scoped grant should carry.
    resource: 'billing',
    ownerOnly: true,
    icon: Rocket,
    path: 'growth',
    component: GrowthWorkbench,
    accent: '#fb923c',
  },
  {
    id: 'ml',
    title: 'ML Lab',
    eyebrow: 'Rule-based tools',
    description: 'Try study estimates and duplicate checks, and inspect metric anomalies.',
    capabilities: ['Playground', 'Metric anomalies'],
    group: 'Insights',
    // Nominal only — the /api/learning/ml/staff routes carry their own staff
    // gate, and `ownerOnly` is what hides the card: churn and upgrade scores
    // rank customer accounts, which no scoped grant should carry.
    resource: 'data',
    ownerOnly: true,
    icon: FlaskConical,
    path: 'ml',
    component: MlLabWorkbench,
    accent: '#e879f9',
  },
  {
    id: 'docs',
    title: 'Docs',
    eyebrow: 'Engineering handbook',
    description: 'Explore how the application is built, from machine learning to delivery.',
    capabilities: ['ML architecture', 'Model catalog', 'System map', 'Implementation references'],
    group: 'Platform',
    resource: 'data',
    ownerOnly: true,
    icon: BookOpenText,
    path: 'docs',
    component: DocsWorkbench,
    accent: '#38bdf8',
  },
  {
    id: 'jobs',
    title: 'Jobs',
    eyebrow: 'Job board operations',
    description:
      'Run the Jobs board: catalog health, company boards and feeds, tech-only moderation, stuck mail, employer verification, extension keys and the board’s default settings.',
    capabilities: [
      'Catalog health',
      'Boards & feeds',
      'Moderation',
      'Mail queues',
      'Employers',
      'Board settings',
    ],
    group: 'Operations',
    resource: 'jobs',
    viaModule: 'config',
    viaLevel: 'manage',
    icon: BriefcaseBusiness,
    path: 'jobs',
    component: JobsWorkbench,
    accent: '#60a5fa',
  },
  {
    id: 'erp-platform',
    title: 'ERP Platform Ops',
    eyebrow: 'Multi-tenant ERP control plane',
    description:
      'Manage ERP workspaces, tenants, ERP users, billing plans, plugin enablement, flags, logs, RBAC governance, templates, DLQ, and health.',
    capabilities: [
      'Tenants & Workspaces',
      'ERP Users & MFA',
      'Plans & Plugins',
      'RBAC, DLQ & Health',
    ],
    group: 'Platform',
    resource: 'config',
    icon: ServerCog,
    path: 'erp',
    component: ErpPlatformWorkbench,
    accent: '#22c55e',
  },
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
