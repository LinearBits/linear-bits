import type { FeatureFlagKey } from '@/lib/siteConfig';
import { ROUTE_DEFS } from './routeManifest.generated';

/** `feature` is learner-facing: it names the surface in "… is unavailable". */
export type RouteFlagGate = { keys: readonly FeatureFlagKey[]; feature: string };

/** The static facts of one top-level page. */
export interface RouteDef {
  /** Canonical URL path under the app base. Learning surfaces nest under `learn/`. */
  readonly segment: string;
  /** Tab label of last resort, used until the page publishes a real title. */
  readonly label: string;
  /**
   * Set on a page that selects its document through the hash: how many leading
   * hash segments belong to the tab identity.
   */
  readonly hashKeySegments?: number;
  /** Flags the route enforces; a nav entry opening the page inherits them. */
  readonly flags?: RouteFlagGate;
  /** Billing feature whose plan wall covers the page (a `FeatureKey`; the shell type-checks it). */
  readonly planFeature?: string;
}

/**
 * Every top-level page, one record each, generated from the pages' `*.route.ts`
 * declarations. `AppPage`, the URL segments, the tab labels, the route and nav
 * flag gates and the plan-locked pages are all read from this table.
 *
 * Data only: this module is on the cold-boot path and is read by build scripts
 * under vite-node, so it imports no component, icon, store or shell module.
 */
export { ROUTE_DEFS };

/** Top-level app pages — pathname segment(s) before the hash. */
export type AppPage = keyof typeof ROUTE_DEFS;

type RouteDefOf<P extends AppPage> = (typeof ROUTE_DEFS)[P];
type PagesWith<Field extends keyof RouteDef> = {
  [P in AppPage]: RouteDefOf<P> extends Record<Field, unknown> ? P : never;
}[AppPage];
type FieldOf<P extends AppPage, Field extends keyof RouteDef> =
  RouteDefOf<P> extends Record<Field, infer Value> ? Value : never;

const ROUTE_DEF_ENTRIES = Object.entries(ROUTE_DEFS) as [AppPage, RouteDef][];

function fieldByPage<Field extends keyof RouteDef>(field: Field) {
  return Object.fromEntries(
    ROUTE_DEF_ENTRIES.flatMap(([page, def]): [AppPage, unknown][] =>
      def[field] === undefined ? [] : [[page, def[field]]],
    ),
  ) as { readonly [P in PagesWith<Field>]: FieldOf<P, Field> };
}

export const PAGE_SEGMENTS: Readonly<Record<AppPage, string>> = fieldByPage('segment');

export const PAGE_LABELS: Readonly<Record<AppPage, string>> = fieldByPage('label');

export const HASH_KEY_SEGMENTS: Readonly<Partial<Record<AppPage, number>>> =
  fieldByPage('hashKeySegments');

/** Which flags each gated route enforces. */
export const ROUTE_FLAG_GATES = fieldByPage('flags');

export type GatedRoute = keyof typeof ROUTE_FLAG_GATES;

/** Pages whose content sits behind a plan wall, by the feature that opens them. */
export const PAGE_PLAN_FEATURE = fieldByPage('planFeature');
