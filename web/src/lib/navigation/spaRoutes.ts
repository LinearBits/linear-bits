import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { LEGACY_LEARN_PATHS, MOVED_PATH_PREFIXES, NESTED_PAGE_FAMILIES } from './appRoute';
import { ROUTE_DEFS } from './routeDefs';

/**
 * The client route table as the plain-Node production server needs it: which
 * paths are app routes (the shell at HTTP 200) rather than unknown URLs (the
 * shell at HTTP 404). `scripts/generators/build-route-manifest.mts` writes it to
 * `public/spa-routes.json` and `scripts/production-server/spaShell.mjs` reads
 * that file at startup, so the server keeps no copy of the route table.
 */
export interface SpaRoutes {
  /** Canonical path of every page a production build can render. */
  readonly pages: readonly string[];
  /** The pages among them that own every deeper segment under their path. */
  readonly nestedFamilies: readonly string[];
  /** Pre-nesting top-level aliases the client redirects. Exact match only. */
  readonly legacy: readonly string[];
  /** Moved sub-trees the client redirects: the path and everything under it. */
  readonly moved: readonly string[];
  /**
   * Pages behind a development-only flag. A production build cannot render
   * them, so the server answers them 404; listed so the omission is visible.
   */
  readonly developmentOnly: readonly string[];
}

/** The route facts the allowlist is built from, keyed by page. */
export interface SpaRouteInput {
  readonly pages: Readonly<
    Record<string, { segment: string; flags?: readonly string[] | undefined }>
  >;
  readonly nested: readonly string[];
  /** Redirect sources without a leading slash, with the page they land on. */
  readonly legacy: readonly { from: string; page: string }[];
  readonly moved: readonly { from: string; page: string }[];
}

const pathOf = (segment: string) => `/${segment}`;

export function spaRoutesFrom(input: SpaRouteInput): SpaRoutes {
  /** False when one of the page's flags is compiled into development builds only. */
  const shipsInProduction = (page: string) =>
    (input.pages[page]?.flags ?? []).every(
      (key) =>
        FEATURE_FLAGS[key as keyof typeof FEATURE_FLAGS]?.buildAvailability !== 'development',
    );
  const pages = Object.keys(input.pages);
  const shipped = pages.filter(shipsInProduction);
  const nested = new Set(input.nested);
  const paths = (list: readonly string[]) =>
    list.map((page) => pathOf(input.pages[page]!.segment)).sort();
  const aliases = (list: readonly { from: string; page: string }[]) =>
    list
      .filter(({ page }) => shipsInProduction(page))
      .map(({ from }) => pathOf(from))
      .sort();
  return {
    pages: paths(shipped),
    nestedFamilies: paths(shipped.filter((page) => nested.has(page))),
    legacy: aliases(input.legacy),
    moved: aliases(input.moved),
    developmentOnly: paths(pages.filter((page) => !shipsInProduction(page))),
  };
}

export function buildSpaRoutes(): SpaRoutes {
  return spaRoutesFrom({
    pages: Object.fromEntries(
      Object.entries(ROUTE_DEFS).map(([page, def]) => [
        page,
        { segment: def.segment, flags: 'flags' in def ? def.flags.keys : undefined },
      ]),
    ),
    nested: [...NESTED_PAGE_FAMILIES],
    legacy: Object.entries(LEGACY_LEARN_PATHS).map(([from, page]) => ({ from, page })),
    moved: Object.entries(MOVED_PATH_PREFIXES).map(([from, target]) => ({
      from,
      page: target.page,
    })),
  });
}
