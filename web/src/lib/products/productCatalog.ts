/**
 * The platform's three layers — Learn, Jobs, Open ERP — and the flagship apps inside each.
 * Every Level 1, Level 2, and Level 3 landing page reads from this single catalog so
 * messaging, priority order, and navigation links stay aligned across all repositories.
 */

export type ProductLayerId = 'learn' | 'jobs' | 'erp';

/** Which product route a path resolves against: this app, `/jobs`, or `/erp`. */
type ProductSurface = 'app' | 'job' | 'erp';

interface ProductLayer {
  id: ProductLayerId;
  /** Short layer name shown in headers and strata. */
  label: string;
  /** One-line framing shown beside the label. */
  blurb: string;
  /** The layer's product name. */
  product: string;
  /** Dedicated Level 2 product landing path on this origin. */
  landingPath: string;
  /** Direct Level 3 workspace path for signed-in users. */
  workspacePath: string;
}

/** An app or flagship capability inside a layer. */
interface ProductApp {
  id: string;
  layer: ProductLayerId;
  name: string;
  surface: ProductSurface;
  /** Public or default destination path (relative to `surface`). */
  appPath: string;
  /** Optional direct workspace path for signed-in users when different from `appPath`. */
  workspacePath?: string;
  /** Concise one-line value statement used in compact bento cards. */
  summary?: string;
}

/** Ordered by platform priority: 1. Memorize & Learn, 2. Land the Role, 3. Open ERP. */
export const PRODUCT_LAYERS: readonly ProductLayer[] = [
  {
    id: 'learn',
    label: 'Learn',
    blurb: 'Memorize, animate, experiment, and never forget.',
    product: 'LinearBits Learn',
    landingPath: '/home',
    workspacePath: '/learn',
  },
  {
    id: 'jobs',
    label: 'Jobs',
    blurb: 'Search roles, tailor résumés, track applications, and apply smarter.',
    product: 'Linear Jobs',
    landingPath: '/jobs/overview',
    workspacePath: '/jobs',
  },
  {
    id: 'erp',
    label: 'Open ERP',
    blurb: 'Open, modular ERP for sales, inventory, finance, HR, and workflows.',
    product: 'Linear ERP',
    landingPath: '/erp/site',
    workspacePath: '/erp/workspace',
  },
];

export const PRODUCT_APPS: readonly ProductApp[] = [
  {
    id: 'memory-rooms',
    layer: 'learn',
    name: 'Memory Language',
    surface: 'app',
    appPath: '/learn/memory-language',
    summary: 'Visual Memory Rooms & BigO City scenes that lock in patterns.',
  },
  {
    id: 'animations',
    layer: 'learn',
    name: 'Animation Hub',
    surface: 'app',
    appPath: '/learn/animation-hub',
    summary: 'Step-by-step interactive algorithm & data-structure replays.',
  },
  {
    id: 'experiments',
    layer: 'learn',
    name: 'Labs & Experiments',
    surface: 'app',
    appPath: '/experiments',
    summary: 'Interactive DP mind maps, tokenizers, and memory experiments.',
  },
  {
    id: 'courses',
    layer: 'learn',
    name: 'Courses',
    surface: 'app',
    appPath: '/learn/map',
    summary: 'Structured tracks for algorithms, data structures, and system design.',
  },
  {
    id: 'studio',
    layer: 'learn',
    name: 'Code Studio',
    surface: 'app',
    appPath: '/learn/studio',
    summary: 'Write solutions from memory, run tests, and get AI Coach hints.',
  },
  {
    id: 'tech-hub',
    layer: 'learn',
    name: 'Full-Stack Hub',
    surface: 'app',
    appPath: '/learn/tech',
    summary: 'System architecture cards, stack comparisons, and real-world trade-offs.',
  },
  {
    id: 'dojo',
    layer: 'learn',
    name: 'Recall Dojos',
    surface: 'app',
    appPath: '/learn/dojo',
    summary: 'Spaced repetition and rapid-fire recall games that stop forgetting.',
  },

  {
    id: 'job-search',
    layer: 'jobs',
    name: 'Scout & Radar',
    surface: 'job',
    appPath: '/search',
    summary: 'Discover engineering roles and watch target companies.',
  },
  {
    id: 'resumes',
    layer: 'jobs',
    name: 'Résumés',
    surface: 'job',
    appPath: '/resumes',
    summary: 'Parse, structure, and tailor a résumé to each role.',
  },
  {
    id: 'cover-letters',
    layer: 'jobs',
    name: 'Writing Kits',
    surface: 'job',
    appPath: '/apply/cover-letters',
    summary: 'Reusable answers, tailored cover letters, and application kits.',
  },
  {
    id: 'pipeline',
    layer: 'jobs',
    name: 'Pipeline',
    surface: 'job',
    appPath: '/pipeline',
    summary: 'Track every stage, follow-up reminder, and recruiter thread.',
  },
  {
    id: 'interviews',
    layer: 'jobs',
    name: 'Interviews',
    surface: 'job',
    appPath: '/pipeline/interviews',
    summary: 'Schedule rounds and connect directly to Learn practice.',
  },
  {
    id: 'ai-apply',
    layer: 'jobs',
    name: 'AI Apply',
    surface: 'job',
    appPath: '/apply/ai',
    summary: 'Review strong matches or queue applications with approval controls.',
  },

  // ERP tiles open the Level 3 public module tours (`/erp/product/<slug>`) for exploration
  // and provide direct workspace entry via `workspacePath` for signed-in teams.
  {
    id: 'pos',
    layer: 'erp',
    name: 'Point of Sale',
    surface: 'erp',
    appPath: '/product/pos',
    workspacePath: '/pos',
    summary: 'Offline-ready checkout, split tenders, and shift reconciliation.',
  },
  {
    id: 'inventory',
    layer: 'erp',
    name: 'Inventory',
    surface: 'erp',
    appPath: '/product/inventory',
    workspacePath: '/inventory',
    summary: 'Multi-warehouse stock levels, transfers, and lot tracking.',
  },
  {
    id: 'sales',
    layer: 'erp',
    name: 'Sales & B2B',
    surface: 'erp',
    appPath: '/product/sales',
    workspacePath: '/sales',
    summary: 'Quotes to orders, tiered price lists, and wholesale contracts.',
  },
  {
    id: 'purchasing',
    layer: 'erp',
    name: 'Purchasing',
    surface: 'erp',
    appPath: '/product/purchasing',
    workspacePath: '/purchasing',
    summary: 'Supplier catalogs, purchase orders, and three-way matching.',
  },
  {
    id: 'finance',
    layer: 'erp',
    name: 'Finance',
    surface: 'erp',
    appPath: '/product/finance',
    workspacePath: '/finance',
    summary: 'Double-entry ledger, invoicing, tax compliance, and budgets.',
  },
  {
    id: 'people',
    layer: 'erp',
    name: 'HR & Payroll',
    surface: 'erp',
    appPath: '/product/hr',
    workspacePath: '/hr',
    summary: 'Employee records, scheduling, payroll runs, and recruitment.',
  },
];

/** Same-origin path for a surface-relative path: Jobs under `/jobs`, ERP under `/erp`. */
export function productPath(surface: ProductSurface, path: string): string {
  if (surface === 'job') return `/jobs${path}`;
  if (surface === 'erp') return `/erp${path}`;
  return path || '/';
}
