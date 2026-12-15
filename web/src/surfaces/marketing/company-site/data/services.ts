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
  tagline: 'Learn, land the offer, or run ops.',
  mission:
    'Simplify technical interview prep and career momentum — while keeping business ERP cleanly separated on the same account.',
  email: 'hello@linearbits.com',
} as const;

export const SERVICES: Service[] = [
  {
    id: 'learn',
    layer: 'learn',
    name: 'LinearBits Learn',
    tagline: 'Get interview-ready, move by move.',
    description:
      'Courses, Full-Stack Tech Hub, Interview Studio with move-by-move replay, Company Loops, and Memory System — one workspace built for how interviews actually feel.',
    icon: 'book',
    status: 'free',
    surface: 'app',
    appPath: '/learn',
    highlights: [
      'Full-Stack Tech Hub across 160 skills',
      'Interview Studio with move-by-move replay',
      'Memory System linking Big O City & Memory Rooms',
    ],
  },
  {
    id: 'job',
    layer: 'jobs',
    name: 'Linear Jobs',
    tagline: 'Turn technical prep directly into offers.',
    description:
      'Search engineering roles, optimize ATS résumés, generate cover letters, and manage interview loops on one unified Tech Prep subscription.',
    icon: 'job',
    status: 'free',
    surface: 'job',
    appPath: '',
    highlights: [
      'Live search with ghost-risk scoring',
      'Pipeline board from applied to offer',
      'Per-role résumés, cover letters & AI apply',
    ],
  },
  {
    id: 'erp',
    layer: 'erp',
    name: 'Linear ERP',
    tagline: 'Separate business suite at /erp.',
    description:
      'Point of sale, inventory, purchasing, finance, and people in one separated business workspace starting at $5/mo — keeping interview prep clean and distraction-free.',
    icon: 'erp',
    status: 'live',
    surface: 'erp',
    appPath: '',
    highlights: [
      'Point of sale + inventory',
      'Purchasing, finance & people',
      'Cleanly separated at /erp on one account',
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
