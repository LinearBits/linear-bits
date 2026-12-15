import type { ComponentType } from 'react';
import type { FeatureKey } from '@/platform';
import type { SeoRouteKey } from '@/lib/seo/routes';
import type { RouteFlagGate } from '@/lib/navigation/routeDefs';

export interface RouteEntry {
  /** Rendered inside LazyRoute so each route keeps its own lazy() chunk. */
  Component: ComponentType;
  /** aria-label for the route's main region. */
  label: string;
  /**
   * Site-config flags gating the route (all must be on), with the display name
   * for the disabled state. Declared in the page's `*.route.ts` and read from
   * `ROUTE_FLAG_GATES`, so build scripts and the admin console see the same gates.
   */
  requiredFlags?: RouteFlagGate;
  /** Routes that need learner / guest migration sync. Landing & public booking skip it. */
  sync?: boolean;
  /** Defaults to sync. Public pages can read the catalog without starting learner sync. */
  catalog?: boolean;
  /** 'none' hides the global AppHeader entirely (public/standalone surfaces). Defaults to shown. */
  chrome?: 'none';
  /** Replace a disabled deep link with a safe public surface after flags settle. */
  disabledRedirect?: 'library';
  /**
   * Internal tooling: reachable only by an account that may open the admin
   * console. Anyone else gets the same 404 an unknown path does, so the URL
   * never advertises the surface.
   */
  adminOnly?: true;
  adminTierOnly?: true;
  /**
   * Billing entitlement the page needs. While the Free plan includes it the
   * route is open to everyone; otherwise a viewer without it gets the plan wall
   * (see FeaturePlanGate). The catalog decides, so admins move it per plan.
   */
  planFeature?: FeatureKey;
  /**
   * The page's indexable SEO row. While a plan wall stands in for the page,
   * the route keeps that row's head; a route without one gets a `noindex`
   * title from its label.
   */
  seo?: SeoRouteKey;
}

/** A page's entry as `scripts/generators/build-route-manifest.mts` emits it; the flag gate is added here. */
export type GeneratedRouteEntry = Omit<RouteEntry, 'requiredFlags'>;
