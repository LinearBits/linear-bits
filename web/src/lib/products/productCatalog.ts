/**
 * The platform's three layers — Learn, Jobs, ERP — and the apps inside each.
 * The company landing and every product landing draw from this one list so
 * the suite reads the same wherever a visitor enters it.
 */

export type ProductLayerId = 'learn' | 'jobs' | 'erp';

/** Which product route a path resolves against: this app, `/jobs`, or `/erp`. */
export type ProductSurface = 'app' | 'job' | 'erp';

export interface ProductLayer {
  id: ProductLayerId;
  /** Short layer name shown above its row of apps. */
  label: string;
  /** One-line framing shown next to the label. */
  blurb: string;
  /** The layer's product. */
  product: string;
  /** The product's signed-out landing on this origin. */
  landingPath: string;
}

/** An app inside a layer — one tile in the layered grid. */
export interface ProductApp {
  id: string;
  layer: ProductLayerId;
  name: string;
  surface: ProductSurface;
  appPath: string;
}

/** Ordered bottom-up story: learn the craft, land the role, run the business. */
export const PRODUCT_LAYERS: readonly ProductLayer[] = [
  {
    id: 'learn',
    label: 'Learn',
    blurb: 'Practice coding and system design.',
    product: 'LinearBits Learn',
    landingPath: '/home',
  },
  {
    id: 'jobs',
    label: 'Jobs',
    blurb: 'Find jobs and track applications.',
    product: 'Linear Jobs',
    landingPath: '/jobs',
  },
  {
    id: 'erp',
    label: 'ERP',
    blurb: 'Manage sales, inventory, and finances.',
    product: 'Linear ERP',
    landingPath: '/erp',
  },
];

export const PRODUCT_APPS: readonly ProductApp[] = [
  { id: 'courses', layer: 'learn', name: 'Courses', surface: 'app', appPath: '/learn/map' },
  {
    id: 'studio',
    layer: 'learn',
    name: 'Code Studio',
    surface: 'app',
    appPath: '/learn/studio',
  },
  {
    id: 'tech-hub',
    layer: 'learn',
    name: 'Full-Stack Hub',
    surface: 'app',
    appPath: '/learn/tech',
  },
  { id: 'plans', layer: 'learn', name: 'Practice', surface: 'app', appPath: '/learn/plans' },
  {
    id: 'memory-rooms',
    layer: 'learn',
    name: 'Memory System',
    surface: 'app',
    appPath: '/learn/memory',
  },

  { id: 'job-search', layer: 'jobs', name: 'Find Jobs', surface: 'job', appPath: '/search' },
  { id: 'pipeline', layer: 'jobs', name: 'Pipeline', surface: 'job', appPath: '/pipeline' },
  { id: 'resumes', layer: 'jobs', name: 'Résumés', surface: 'job', appPath: '/resumes' },
  {
    id: 'interviews',
    layer: 'jobs',
    name: 'Interviews',
    surface: 'job',
    appPath: '/pipeline/interviews',
  },
  {
    id: 'cover-letters',
    layer: 'jobs',
    name: 'Cover Letters',
    surface: 'job',
    appPath: '/apply/cover-letters',
  },

  // ERP tiles open the public module tours (`/erp/product/<slug>`), which
  // signed-out visitors can read.
  { id: 'pos', layer: 'erp', name: 'Point of Sale', surface: 'erp', appPath: '/product/pos' },
  {
    id: 'inventory',
    layer: 'erp',
    name: 'Inventory',
    surface: 'erp',
    appPath: '/product/inventory',
  },
  {
    id: 'purchasing',
    layer: 'erp',
    name: 'Purchasing',
    surface: 'erp',
    appPath: '/product/purchasing',
  },
  { id: 'finance', layer: 'erp', name: 'Finance', surface: 'erp', appPath: '/product/finance' },
  { id: 'people', layer: 'erp', name: 'HR', surface: 'erp', appPath: '/product/hr' },
];

/** Same-origin path for a surface-relative path: Jobs under `/jobs`, ERP under `/erp`. */
export function productPath(surface: ProductSurface, path: string): string {
  if (surface === 'job') return `/jobs${path}`;
  if (surface === 'erp') return `/erp${path}`;
  return path || '/';
}
