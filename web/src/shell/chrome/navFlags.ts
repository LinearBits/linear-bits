import type { AppRoute } from '@/store/workspace';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import { ROUTE_FLAG_GATES, type RouteFlagGate } from '@/lib/navigation/routeDefs';
import { NAV_ITEM_ROUTE as GENERATED_NAV_ITEM_ROUTE } from '@/lib/navigation/routeManifest.generated';

const ROUTE_GATES: Readonly<Partial<Record<AppRoute, RouteFlagGate>>> = ROUTE_FLAG_GATES;

/**
 * Every nav entry that leads somewhere flag-gated: the `nav.items` a page
 * declares in its `*.route.ts`.
 *
 * Nav gating used to be one hand-written `if (a && b)` per item, which is how
 * a pill could advertise a page that answered "unavailable" — the route wanted
 * a different flag set than the pill checked. Each id now names only the route
 * it opens, and `NAV_FLAG_GATES` below reads that route's gate.
 */
export type NavGatedItemId = keyof typeof GENERATED_NAV_ITEM_ROUTE;

/** The route each gated nav entry opens. */
export const NAV_ITEM_ROUTE: Readonly<Record<NavGatedItemId, AppRoute>> = GENERATED_NAV_ITEM_ROUTE;

/**
 * A nav entry is gated exactly as the route it opens. Read from the route's own
 * gate rather than restated, so the pill and the page cannot disagree.
 */
export const NAV_FLAG_GATES = Object.fromEntries(
  Object.entries(NAV_ITEM_ROUTE).map(([id, route]) => [id, ROUTE_GATES[route]?.keys ?? []]),
) as Readonly<Record<NavGatedItemId, readonly FeatureFlagKey[]>>;
