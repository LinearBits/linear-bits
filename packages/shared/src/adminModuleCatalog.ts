export type AdminResource =
  | 'content'
  | 'news'
  | 'jobs'
  | 'users'
  | 'billing'
  | 'config'
  | 'pages'
  | 'data'
  | 'feedback';

/**
 * One id per console module, not per database resource. The old `AdminResource`
 * axis collapsed Database, Config, Flags and Templates into one `config`/`data`
 * bucket, so "let them edit flags but never open the table browser" was not
 * expressible — which is the whole point of the grid.
 */
export type AdminModuleId =
  | 'content'
  | 'pages'
  | 'interview'
  | 'feedback'
  | 'users'
  | 'billing'
  | 'billing-catalog'
  | 'database'
  | 'config'
  | 'flags'
  | 'templates'
  | 'community'
  | 'analytics'
  | 'erp-platform'
  | 'audit'
  | 'docs'
  | 'ml';

/** `manage` implies `view`; storing one level per module makes the invalid
 * "can edit but cannot see" state unrepresentable rather than merely unused. */
export type AdminGrantLevel = 'view' | 'manage';

export type AdminModuleGrants = Partial<Record<AdminModuleId, AdminGrantLevel>>;

export type AdminModuleDescriptor = {
  id: AdminModuleId;
  label: string;
  /** What a `view` grant exposes, in the operator's words — shown in the grid. */
  viewHint: string;
  /** What a `manage` grant additionally allows. */
  manageHint: string;
  /**
   * Reaches customer records, money, or raw tables. Not blocked — an owner can
   * still grant it — but the grid marks it so nobody hands it over by reflex.
   */
  restricted?: boolean;
  /** Financial and raw database modules are reserved for the platform owner. */
  ownerOnly?: boolean;
  /** Inspection-only modules that accept `view` grants and never `manage`. */
  viewOnly?: boolean;
  resource: AdminResource;
};

export const ADMIN_MODULE_CATALOG: readonly AdminModuleDescriptor[] = [
  {
    id: 'content',
    label: 'Content Studio',
    viewHint: 'Browse courses, topics, problems, scenes',
    manageHint: 'Author, edit, publish, and delete catalog content',
    resource: 'content',
  },
  {
    id: 'pages',
    label: 'Pages & Docs',
    viewHint: 'Read help docs and marketing pages',
    manageHint: 'Edit and publish page content',
    resource: 'pages',
  },
  {
    id: 'interview',
    label: 'Interview Ops',
    viewHint: 'Inspect interview sessions and rooms',
    manageHint: 'Intervene in sessions and edit session records',
    resource: 'data',
  },
  {
    id: 'feedback',
    label: 'Feedback Inbox',
    viewHint: 'Read submitted feedback, including reporter contact details',
    manageHint: 'Triage, respond to, and delete feedback',
    restricted: true,
    resource: 'feedback',
  },
  {
    id: 'users',
    label: 'Users',
    viewHint: 'Search accounts and open user records',
    manageHint: 'Rename, suspend, and run account operations',
    restricted: true,
    resource: 'users',
  },
  {
    id: 'billing',
    label: 'Subscriptions & Revenue',
    viewHint: 'See plans, revenue metrics, and a user’s subscription',
    manageHint: 'Refund, cancel, comp, and override billing state',
    restricted: true,
    ownerOnly: true,
    resource: 'billing',
  },
  {
    id: 'billing-catalog',
    label: 'Plans & Pricing Catalog',
    viewHint: 'Read the plan and credit-pack catalog',
    manageHint: 'Change prices, plans, and credit packs',
    restricted: true,
    ownerOnly: true,
    resource: 'config',
  },
  {
    id: 'database',
    label: 'Database Explorer',
    viewHint: 'Browse raw tables and rows across the platform',
    manageHint: 'Insert, edit, and delete rows directly',
    restricted: true,
    ownerOnly: true,
    resource: 'data',
  },
  {
    id: 'config',
    label: 'Site Config',
    viewHint: 'Read site layout and configuration keys',
    manageHint: 'Change site-wide configuration',
    resource: 'config',
  },
  {
    id: 'flags',
    label: 'Feature Flags',
    viewHint: 'See which flags are on',
    manageHint: 'Turn features on and off in production',
    resource: 'config',
  },
  {
    id: 'templates',
    label: 'Email Templates',
    viewHint: 'Preview transactional mail templates',
    manageHint: 'Edit template copy and metadata',
    resource: 'config',
  },
  {
    id: 'community',
    label: 'Community',
    viewHint: 'Read learner comments and reaction totals',
    manageHint: 'Remove and restore comments',
    restricted: true,
    resource: 'feedback',
  },
  {
    id: 'analytics',
    label: 'Product Analytics',
    viewHint: 'Read aggregate engagement, learning, and feedback trends',
    manageHint: 'Manage feedback digest delivery',
    restricted: true,
    resource: 'data',
  },
  {
    id: 'erp-platform',
    label: 'ERP Platform Console',
    viewHint: 'View ERP tenants, metrics, and health',
    manageHint: 'Manage ERP tenants and platform ops',
    restricted: true,
    resource: 'config',
  },
  {
    id: 'audit',
    label: 'Audit Log',
    viewHint: 'Inspect non-owner operational audit history and export CSVs',
    manageHint: 'Read-only inspection (audit log is append-only)',
    restricted: true,
    viewOnly: true,
    resource: 'data',
  },
  {
    id: 'docs',
    label: 'Engineering Docs',
    viewHint: 'Read internal architecture, system map, and implementation guides',
    manageHint: 'Read-only documentation viewer',
    viewOnly: true,
    resource: 'data',
  },
  {
    id: 'ml',
    label: 'ML Lab',
    viewHint: 'Inspect ML models and test synthetic payloads in the playground',
    manageHint: 'Read-only playground (platform anomaly trends stay owner-only)',
    viewOnly: true,
    resource: 'data',
  },
];

export type AdminRolePreset = {
  id: string;
  label: string;
  description: string;
  grants: AdminModuleGrants;
};

/**
 * Curated 1-click starting grant bundles for delegated `admin` teammates in
 * `/admin/access`. Never includes owner-only financial or database modules.
 */
export const ADMIN_ROLE_PRESETS: readonly AdminRolePreset[] = [
  {
    id: 'support',
    label: 'Support & Trust',
    description: 'Look up accounts, triage feedback, and moderate community comments.',
    grants: {
      users: 'manage',
      feedback: 'manage',
      community: 'manage',
      audit: 'view',
    },
  },
  {
    id: 'content',
    label: 'Content & Publishing',
    description: 'Author and publish courses, rooms, marketing pages, and email templates.',
    grants: {
      content: 'manage',
      pages: 'manage',
      templates: 'manage',
      docs: 'view',
    },
  },
  {
    id: 'product-ops',
    label: 'Product Ops',
    description: 'Run interviews, Jobs operations, flags, site config, analytics, and ML Lab.',
    grants: {
      config: 'manage',
      flags: 'manage',
      interview: 'manage',
      analytics: 'view',
      ml: 'view',
      docs: 'view',
      audit: 'view',
    },
  },
  {
    id: 'erp-ops',
    label: 'ERP Platform Ops',
    description: 'Operate ERP workspaces, users, flags, and health without billing/delete rights.',
    grants: {
      'erp-platform': 'manage',
      users: 'view',
      audit: 'view',
      docs: 'view',
    },
  },
  {
    id: 'full-non-financial',
    label: 'Full Non-Financial Admin',
    description: 'Every delegable module at its highest permitted level (excludes billing & DB).',
    grants: {
      content: 'manage',
      pages: 'manage',
      interview: 'manage',
      feedback: 'manage',
      users: 'manage',
      config: 'manage',
      flags: 'manage',
      templates: 'manage',
      community: 'manage',
      analytics: 'manage',
      'erp-platform': 'manage',
      audit: 'view',
      docs: 'view',
      ml: 'view',
    },
  },
];

let moduleByIdCache: Map<AdminModuleId, AdminModuleDescriptor> | null = null;

export function adminModuleDescriptor(id: AdminModuleId): AdminModuleDescriptor | undefined {
  if (!moduleByIdCache) {
    moduleByIdCache = new Map(ADMIN_MODULE_CATALOG.map((m) => [m.id, m]));
  }
  return moduleByIdCache.get(id);
}
