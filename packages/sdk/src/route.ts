import type { LazyComponentModule, ModuleAccess } from './module';

/**
 * One declarative contribution manifest per top-level page.
 *
 * A page declares everything the host needs to know about it in one
 * `defineRoute({...})` call placed next to its screen: the path and lazy
 * screen, its feature-flag gate and plan wall, the nav entries and navigators
 * that open it, its SEO row and robots rule, the chrome it wants, its boot
 * warm-up, the shell slots it fills, and its `⌘K` commands. A host generator
 * reads every declaration at build time and emits the route, nav, SEO, prefetch
 * and module tables from them, so adding a page is one file.
 *
 * Declarations are data read by a generator. `load` (and every slot loader)
 * must be self-contained: an arrow function over `import()` that references
 * nothing but its own parameters and the declaration file's imports.
 */

/** Feature flags a page enforces (all must be on), and the surface name for its disabled notice. */
export interface RouteFlagGate {
  readonly keys: readonly string[];
  /** Learner-facing name in "… is unavailable". */
  readonly feature: string;
}

/** The billing feature that opens a page. */
export interface RoutePlan {
  readonly feature: string;
  /**
   * Whether the host draws its plan wall in front of the page. Defaults to
   * true. `false` marks the page as plan-locked (nav, tabs) while the page
   * draws its own wall.
   */
  readonly wall?: boolean | undefined;
}

export type RouteChangeFrequency =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

/** An indexable row: the page's `<head>`, sitemap.xml, robots.txt and llms.txt. */
export interface RouteSeoRow {
  /** Stable key pages pass to the host's SEO lookup. */
  readonly key: string;
  /** Canonical path. Defaults to the route's path. */
  readonly path?: string | undefined;
  /** Full `document.title`. */
  readonly title: string;
  /** Meta description, also the og/twitter description. */
  readonly description: string;
  /** One line for llms.txt: what a reader gets from the page. */
  readonly summary: string;
  readonly changefreq: RouteChangeFrequency;
  /** Sitemap priority, relative within the site. */
  readonly priority: number;
  /** llms.txt grouping. */
  readonly section: 'product' | 'learn' | 'optional';
  /** Internal previews keep their head tags for staff without entering public SEO assets. */
  readonly audience?: 'admin' | undefined;
}

/** A path prefix robots.txt keeps out of the index, with the reason. */
export interface RouteSeoDisallow {
  /** Defaults to the route's path. */
  readonly path?: string | undefined;
  readonly reason: string;
}

/**
 * How search engines meet the page. A page with no `index` row is `noindex`.
 * Its flag gate applies: a row whose route is flagged off ships no SEO asset.
 */
export interface RouteSeo {
  readonly index?: RouteSeoRow | readonly RouteSeoRow[] | undefined;
  /** A reason string disallows the route's own path. */
  readonly disallow?: string | RouteSeoDisallow | readonly RouteSeoDisallow[] | undefined;
  /** `<title>` the server stamps on a cold load of this noindex page. */
  readonly noindexTitle?: string | undefined;
  /** Crawlers may fetch the page under a disallowed parent, only to read its `noindex`. */
  readonly crawlable?: boolean | undefined;
}

/** Sub-path, section hash or query under a route. `''` is the route itself. */
export type RouteTarget = '' | `/${string}` | `#${string}` | `?${string}`;

/** Where the page appears in host navigation. */
export interface RouteNav {
  /** Host nav entries (pills, menus, rail rows) that open this page; each is gated exactly as the page. */
  readonly items?: readonly string[] | undefined;
  /** Host navigators that are a plain navigation to this page, by name (`enterAbout`), to a target under it. */
  readonly navigators?: Readonly<Record<`enter${string}`, RouteTarget>> | undefined;
  /** The navigators also switch the workspace into learn mode. */
  readonly learnMode?: boolean | undefined;
}

/** What the host warms before its first render on a cold load of the page. */
export interface RoutePrefetch {
  /** The host's warm-up plan for this page. */
  readonly boot?: string | undefined;
  /** Also warm on cold loads below the page's path. Nested routes always are. */
  readonly bootSubtree?: boolean | undefined;
}

/** The host chrome around the page. Everything defaults to shown. */
export interface RouteChrome {
  /** `false` hides the global header (public, standalone surfaces). */
  readonly header?: boolean | undefined;
  /**
   * The global sidebar. `false`: the page keeps its own layout. `'rail'`: no
   * learner sidebar but the unified platform rail. `'immersive'`: that rail,
   * opened as its icon strip so the stage keeps its width.
   */
  readonly sidebar?: boolean | 'rail' | 'immersive' | undefined;
  /**
   * `true` hides the persistent desktop sidebar to 0px on full-canvas or
   * inner-sidebar pages, opening it on demand from the header toggle as a
   * slide-over overlay drawer without shifting the stage.
   */
  readonly sidebarHidden?: boolean | undefined;
  /** `false` keeps the document-tab strip away. */
  readonly tabs?: boolean | undefined;
  /** A public marketing page: guests get the compact header. */
  readonly marketing?: boolean | undefined;
}

/** A `⌘K` command that opens the page. It is gated exactly as the page. */
export interface RouteCommand {
  readonly id: string;
  readonly title: string;
  readonly keywords?: readonly string[] | undefined;
  /** Palette group hint (`action`, `help`, …). */
  readonly hint?: string | undefined;
  /** Where under the page it lands. Defaults to the page itself. */
  readonly to?: RouteTarget | undefined;
}

/** An old path that redirects to the page. */
export interface RouteRedirect {
  /** Old path, leading slash. */
  readonly from: `/${string}`;
  /** Where under the page it lands. Defaults to the page itself. */
  readonly to?: RouteTarget | undefined;
  /** Redirect everything below `from` too, carrying the tail over. Defaults to the exact path. */
  readonly subtree?: boolean | undefined;
}

export interface RouteDefinition<Id extends string = string> {
  /** Stable kebab-case route id. Renaming it changes stored tabs and analytics. */
  readonly id: Id;
  /** Canonical path under the app base, leading slash, no trailing slash. */
  readonly path: `/${string}`;
  /** Short tab label, used until the page publishes a real title. */
  readonly label: string;
  /** Accessible name of the page's main region. Defaults to `label`. */
  readonly title?: string | undefined;
  /** The lazy screen. */
  readonly load: () => Promise<LazyComponentModule>;
  /**
   * Bundle the screen with the host shell instead of its own chunk. Only for a
   * thin entry component that lazy-loads its own body.
   */
  readonly eager?: boolean | undefined;
  /** The screen owns a React Router tree below the page's path. */
  readonly router?: boolean | undefined;
  /** The page owns every deeper path segment (`/learn/map/<course>`). */
  readonly nested?: boolean | undefined;
  /** How many leading hash segments belong to the page's tab identity. */
  readonly hashKeySegments?: number | undefined;
  readonly redirects?: readonly RouteRedirect[] | undefined;
  /** Feature flags the page enforces. */
  readonly flags?: RouteFlagGate | undefined;
  /** What a disabled deep link opens instead of the disabled notice. */
  readonly disabledRedirect?: string | undefined;
  /** Audience gate; anyone else gets the host's 404. */
  readonly access?: ModuleAccess | undefined;
  /** Billing feature whose plan opens the page. A string is a walled feature. */
  readonly plan?: string | RoutePlan | undefined;
  /** The page counts learner progress: guest migration and account sync must land first. */
  readonly sync?: boolean | undefined;
  /** The page reads the content catalog. Defaults to `sync`. */
  readonly catalog?: boolean | undefined;
  /** Host product module (core module id) that owns the page and its switch. */
  readonly core?: string | undefined;
  /** Analytics surface the page reports as. */
  readonly analytics?: string | undefined;
  readonly chrome?: RouteChrome | undefined;
  readonly nav?: RouteNav | undefined;
  readonly seo?: RouteSeo | undefined;
  readonly prefetch?: RoutePrefetch | undefined;
  /** Lazy components the page contributes to named host slots. */
  readonly slots?: Readonly<Record<string, () => Promise<LazyComponentModule<never>>>> | undefined;
  readonly commands?: readonly RouteCommand[] | undefined;
}

const ROUTE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROUTE_PATH = /^\/[A-Za-z0-9._~\-/]*$/;

/** Problems with a route declaration, empty when it is valid. */
export function validateRoute(route: RouteDefinition): string[] {
  const errors: string[] = [];
  const at = `route "${String(route.id)}"`;
  if (!ROUTE_ID.test(route.id)) errors.push(`${at}: id must be kebab-case`);
  if (!ROUTE_PATH.test(route.path) || route.path === '/' || route.path.endsWith('/')) {
    errors.push(`${at}: path must start with "/", name a page, and not end with "/"`);
  }
  if (!route.label.trim()) errors.push(`${at}: label is empty`);
  if (typeof route.load !== 'function') errors.push(`${at}: load must be a function`);
  if (route.flags && route.flags.keys.length === 0) {
    errors.push(`${at}: flags.keys is empty; omit flags instead`);
  }
  if (route.hashKeySegments !== undefined && !(route.hashKeySegments > 0)) {
    errors.push(`${at}: hashKeySegments must be positive`);
  }
  for (const command of route.commands ?? []) {
    if (!command.id.trim() || !command.title.trim()) {
      errors.push(`${at}: every command needs an id and a title`);
    }
  }
  for (const name of Object.keys(route.nav?.navigators ?? {})) {
    if (!/^enter[A-Z]\w*$/.test(name)) errors.push(`${at}: navigator "${name}" must be enterXxx`);
  }
  return errors;
}

/**
 * Declares one top-level page. Returns the declaration unchanged, typed so a
 * host generator and tests can read it.
 */
export function defineRoute<const Id extends string>(
  route: RouteDefinition<Id>,
): RouteDefinition<Id> {
  return route;
}
