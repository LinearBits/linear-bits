import { type ComponentType, type LazyExoticComponent } from 'react';
import {
  ActivityIcon,
  BlocksIcon,
  BugIcon,
  BarChart3Icon,
  BookOpenTextIcon,
  BriefcaseBusinessIcon,
  ContactRoundIcon,
  CreditCardIcon,
  DatabaseIcon,
  FileTextIcon,
  FlaskConicalIcon,
  FolderTreeIcon,
  MailOpenIcon,
  MessageSquareHeartIcon,
  MessagesSquareIcon,
  RocketIcon,
  ScrollTextIcon,
  ServerCogIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ToggleRightIcon,
  UsersIcon,
  VideoIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  type AdminGrantLevel,
  type AdminModuleId,
  type AdminResource,
} from '@linearbits/shared/permissions';

/** The owner-only `/overview` route, named once for the shell, palette and workbench. */
export const ADMIN_OVERVIEW_TITLE = 'Operations overview';

export type AdminModuleGroup =
  'Content' | 'Operations' | 'Customers' | 'Insights' | 'Settings' | 'Platform';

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
    | 'companies'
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

export type BuiltinLazyModuleId =
  | 'content'
  | 'pages'
  | 'interview'
  | 'feedback'
  | 'users'
  | 'people'
  | 'billing'
  | 'billing-catalog'
  | 'database'
  | 'config'
  | 'flags'
  | 'templates'
  | 'access'
  | 'audit'
  | 'errors'
  | 'system'
  | 'extensions'
  | 'community'
  | 'analytics'
  | 'growth'
  | 'ml'
  | 'docs'
  | 'jobs'
  | 'erp-platform';

export type AdminModuleMetadata = Omit<AdminModule, 'component'> & {
  id: BuiltinLazyModuleId;
};

/**
 * Learn's back office: the learning product and the Jobs board it now serves
 * at `/jobs` (the `jobhub` API in this repo). The standalone console's Open
 * News command center runs against a different backend
 * (`VITE_NEWS_API_SERVER_URL`) and stays out.
 */
export const builtinModuleGroups: readonly {
  label: AdminModuleGroup;
  moduleIds: readonly AdminModule['id'][];
}[] = [
  { label: 'Content', moduleIds: ['content', 'pages'] },
  { label: 'Operations', moduleIds: ['interview', 'jobs', 'feedback', 'community'] },
  {
    label: 'Customers',
    moduleIds: ['users', 'people', 'billing', 'billing-catalog', 'companies', 'comps', 'growth'],
  },
  { label: 'Insights', moduleIds: ['analytics', 'ml'] },
  { label: 'Settings', moduleIds: ['config', 'flags', 'templates', 'access'] },
  {
    label: 'Platform',
    moduleIds: ['system', 'extensions', 'database', 'audit', 'errors', 'docs', 'erp-platform'],
  },
];

export const builtinLazyModuleMetadata: readonly AdminModuleMetadata[] = [
  {
    id: 'content',
    title: 'Content Studio',
    eyebrow: 'Learning catalog',
    description:
      'Author courses, topics, interview problems, and publish Scene Book scenes and artwork.',
    capabilities: ['Courses', 'Topics', 'Interview problems', 'Scene Book publishing'],
    group: 'Content',
    resource: 'content',
    icon: FolderTreeIcon,
    path: 'content',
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
    icon: FileTextIcon,
    path: 'pages',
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
    icon: VideoIcon,
    path: 'interview',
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
    icon: MessageSquareHeartIcon,
    path: 'feedback',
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
    icon: UsersIcon,
    path: 'users',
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
    icon: ContactRoundIcon,
    path: 'people',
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
    icon: CreditCardIcon,
    path: 'billing',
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
    icon: CreditCardIcon,
    path: 'billing-catalog',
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
    icon: DatabaseIcon,
    path: 'data',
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
    icon: SettingsIcon,
    path: 'config',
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
    icon: ToggleRightIcon,
    path: 'flags',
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
    icon: MailOpenIcon,
    path: 'templates',
    accent: '#f97316',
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
    icon: ShieldCheckIcon,
    path: 'access',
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
    icon: ScrollTextIcon,
    path: 'audit',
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
    icon: BugIcon,
    path: 'errors',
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
    icon: ActivityIcon,
    path: 'system',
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
    icon: BlocksIcon,
    path: 'extensions',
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
    icon: MessagesSquareIcon,
    path: 'community',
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
    icon: BarChart3Icon,
    path: 'analytics',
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
    icon: RocketIcon,
    path: 'growth',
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
    icon: FlaskConicalIcon,
    path: 'ml',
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
    icon: BookOpenTextIcon,
    path: 'docs',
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
    icon: BriefcaseBusinessIcon,
    path: 'jobs',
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
    icon: ServerCogIcon,
    path: 'erp',
    accent: '#22c55e',
  },
];
