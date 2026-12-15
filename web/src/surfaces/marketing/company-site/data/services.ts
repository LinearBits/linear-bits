/**
 * Single source of truth for the company/marketing site copy.
 * Keeping it declarative makes it trivial to later source any slice of this from
 * the backend (`GET /api/company/overview`) without touching the components.
 *
 * The platform is three layers — Learn, Jobs, ERP. Each layer has one product
 * (rendered as a product card and a menu column) and a handful of apps (the
 * tiles in the hero's layered app grid and the menu rows under each product).
 */

import {
  PRODUCT_APPS,
  PRODUCT_LAYERS,
  type ProductApp,
  type ProductLayer,
  type ProductLayerId,
  type ProductSurface,
} from '@/lib/products/productCatalog';

type ServiceStatus = 'live' | 'free' | 'soon';

/** Which product route a link resolves against. */
export type ServiceSurface = ProductSurface;

type LayerId = ProductLayerId;

export type IconKey = 'book' | 'job' | 'erp' | 'bolt' | 'compass';

type Layer = ProductLayer;

/** The layers and apps are shared with every product landing. */
export const LAYERS = PRODUCT_LAYERS;

/** A core product — one per layer. */
export interface Service {
  id: string;
  layer: LayerId;
  name: string;
  tagline: string;
  description: string;
  icon: IconKey;
  status: ServiceStatus;
  /** Defaults to `app` (this origin). `job` resolves under `/jobs`. */
  surface?: ServiceSurface;
  /** Deep-link path within the target surface. */
  appPath?: string;
  /** Up to three capability bullets shown on the product card. */
  highlights?: string[];
  /** Optional short pill shown on the card. */
  badge?: string;
}

type AppTile = ProductApp;

export const COMPANY = {
  name: 'LinearBits',
  legalName: 'LinearBits',
  author: 'Ahmed Abdelmaaboud',
  wordmark: 'LinearBits',
  monogram: 'LB',
  tagline: 'Technical interview prep and job search.',
  mission:
    'Use one account for LinearBits Learn and Linear Jobs. Linear ERP gives your business a separate workspace.',
  email: 'hello@linearbits.com',
} as const;

export const SERVICES: Service[] = [
  {
    id: 'learn',
    layer: 'learn',
    name: 'LinearBits Learn',
    tagline: 'Practice coding and system design.',
    description:
      'Study an algorithm, watch how it works, and write the solution from memory in Code Studio.',
    icon: 'book',
    status: 'free',
    surface: 'app',
    appPath: '/learn',
    highlights: [
      'Coding and system design courses',
      'Step-by-step code playback',
      'Memory Rooms and spaced review',
    ],
  },
  {
    id: 'job',
    layer: 'jobs',
    name: 'Linear Jobs',
    tagline: 'Find jobs and track applications.',
    description:
      'Find open roles, tailor your résumé and cover letter, and track applications through each interview.',
    icon: 'job',
    status: 'free',
    surface: 'job',
    appPath: '',
    highlights: [
      'Job search and saved roles',
      'Application and interview tracking',
      'Résumés and cover letters for each role',
    ],
  },
  {
    id: 'erp',
    layer: 'erp',
    name: 'Linear ERP',
    tagline: 'Manage sales, inventory, and finances.',
    description:
      'Record sales, manage stock and purchase orders, and keep your accounts up to date.',
    icon: 'erp',
    status: 'live',
    surface: 'erp',
    appPath: '',
    highlights: [
      'Point of sale and inventory',
      'Purchasing and finance',
      'HR and employee records',
    ],
  },
];

export const APPS = PRODUCT_APPS;

export interface LayerStack {
  layer: Layer;
  product: Service;
  apps: AppTile[];
}

/**
 * Pairs every layer with its product and apps, in LAYERS order. Single source
 * for the hero grid, the header menu, the mobile drawer, and the product cards.
 * A layer without a product is dropped.
 */
export function layerStacks(services: Service[], apps: readonly AppTile[] = APPS): LayerStack[] {
  return LAYERS.flatMap((layer) => {
    const product = services.find((s) => s.layer === layer.id);
    if (!product) return [];
    return [{ layer, product, apps: apps.filter((a) => a.layer === layer.id) }];
  });
}
