/**
 * Generates the flag → impact map the admin console shows before a flip.
 *
 * An operator turning `learn` off is making a much larger change than the one
 * switch suggests: twelve dependent flags go dark, ten routes start answering
 * "unavailable", and half the sitemap stops resolving. Nothing in the console
 * could say so, because the three tables that know — the route gates, the nav
 * gates, and the SEO rows — live in the learner tree, which the console may not
 * import.
 *
 * The output is plain data under `src/lib/`, so `src/surfaces/platform/admin/**` can read it
 * under the one-way import rule and it can never drag a learner chunk into the
 * console's bundle.
 *
 * Run: `npm run build-flag-impact`  (check: `--check`).
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import { FEATURE_FLAG_KEYS, featureFlagDescendants, type FeatureFlagKey } from '@/lib/featureFlags';
import { pagePath } from '@/lib/navigation/appRoute';
import {
  ROUTE_LIST,
  SEO_ROUTES,
  isRouteShipped,
  type SeoRoute,
  type SeoRouteKey,
} from '@/lib/seo/routes';
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';
import { NAV_FLAG_GATES, NAV_ITEM_ROUTE } from '@/shell/chrome/navFlags';
import { PALACES as STUDIO_3D_PALACES } from '@linearbits/rooms-3d/rooms';
import { CATEGORIES, TRACKS } from '@/content/taxonomy.data';
import {
  assignHomeTracks,
  topicsByTrack,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import { ALL_ARTICLES } from '@/surfaces/learning/article-studio/catalog';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';
import { MEMORY_LANGUAGE_CHAPTERS } from '@/content/_generated/memoryLanguageChapters';
import { MIND_MAP_ATLAS_TABS } from '@/surfaces/learning/learn/mind-maps/mindMapAtlasData';

/** A generated URL family: one hub row plus the rows the SEO build emits under it. */
type SeoFamily = { path: string; count: number };

type ImpactEntry = {
  routes: { route: string; path: string; feature: string }[];
  navItems: string[];
  seoPaths: string[];
  seoFamilies: SeoFamily[];
  seoPathsWhenEnabled: string[];
  seoFamiliesWhenEnabled: SeoFamily[];
  dependents: FeatureFlagKey[];
};

/**
 * The generated sitemap families, by the SEO route key of the hub they hang off.
 *
 * `SEO_ROUTES` is the 13-row hand-written table; the 59 rows that are the large
 * majority of sitemap.xml are built per content item by
 * scripts/generators/build-seo-assets.mts. Counting only the table told an operator that
 * killing `learn` takes down 5 advertised URLs when it takes down 64.
 *
 * Sizes are read from the same content modules the SEO build enumerates, so
 * this table is a projection rather than a second source of truth — and
 * `assertFamiliesMatchEmittedRows()` below proves it against the rows that
 * script really emits, including statement pages (`STATEMENT_ROUTES`), which
 * share the `learn-problems` key but are listed in sitemap.xml separately from
 * `CONTENT_ROUTES`. The flags and the hub path are NOT restated here: they
 * come from the hub's own `ROUTE_LIST` row, which `routes.seoFlags.test.ts`
 * already pins to the generated rows' declared flags.
 */
const learnerCourses = buildCatalogWithPacks().courses;
const contentTracks = TRACKS.filter((track) => track.id !== 'interview-prep');
const courseIds = new Set(learnerCourses.map((course) => course.id));
const homeTracks = assignHomeTracks(learnerCourses, contentTracks, CATEGORIES);
const groupedTopics = topicsByTrack(learnerCourses, contentTracks, CATEGORIES, homeTracks);
const multiTopicTrackCount = contentTracks.filter(
  (track) => !courseIds.has(track.id) && (groupedTopics.get(track.id)?.length ?? 0) >= 2,
).length;

const CONTENT_FAMILIES: readonly { key: SeoRouteKey; size: number }[] = [
  // Multi-topic tracks (Algorithms, Data Structures) plus every course board
  // from the authoring catalog and installed course packs.
  { key: 'learn-map', size: learnerCourses.length + multiTopicTrackCount },
  // 15 Grammar chapters + Rooms/Worlds/Recall hubs + 3D worlds + Code to Pattern + Mind Maps.
  {
    key: 'learn-memory',
    size:
      MEMORY_LANGUAGE_CHAPTERS.length +
      3 +
      STUDIO_3D_PALACES.length +
      1 +
      MIND_MAP_ATLAS_TABS.length,
  },
  // Open Dojo practice tabs: Dojo Duel and Algorithm Recall Quiz.
  { key: 'learn-dojo', size: 2 },
  // The emitted family includes the library index as well as article pages.
  { key: 'learn-articles', size: ALL_ARTICLES.length + 1 },
];

const hubRoute = (key: SeoRouteKey): SeoRoute => {
  const row = ROUTE_LIST.find((candidate) => candidate.key === key);
  if (!row) throw new Error(`content family ${key} has no hub row in ROUTE_LIST`);
  return row;
};

/**
 * Proof that `CONTENT_FAMILIES` describes the rows scripts/generators/build-seo-assets.mts
 * actually emits.
 *
 * Importing that script runs it — its entrypoint check treats any `vite-node`
 * process as "I am the generator", and this generator is one — so the import is
 * made with `argv[1]` swapped for a name it cannot mistake for itself. Without
 * the swap, `npm run build-flag-impact` silently rewrote public/robots.txt and
 * friends, and `npm run check-flag-impact` exited 1 on unrelated SEO drift.
 */
async function assertFamiliesMatchEmittedRows(): Promise<
  readonly { key: SeoRouteKey; size: number }[]
> {
  const argv = process.argv;
  process.argv = [argv[0]!, '<build-flag-impact>'];
  let content: readonly SeoRoute[];
  let statements: readonly SeoRoute[];
  try {
    ({ CONTENT_ROUTES: content, STATEMENT_ROUTES: statements } =
      await import('./build-seo-assets.mts'));
  } finally {
    process.argv = argv;
  }
  const statementCounts = new Map<string, number>();
  for (const row of statements) {
    statementCounts.set(row.key, (statementCounts.get(row.key) ?? 0) + 1);
  }
  const families = CONTENT_FAMILIES.map((family) => ({
    ...family,
    size: family.size + (statementCounts.get(family.key) ?? 0),
  }));
  const actual = new Map<string, number>();
  for (const row of [...content, ...statements]) {
    actual.set(row.key, (actual.get(row.key) ?? 0) + 1);
  }
  for (const family of families) {
    // A family whose hub ships off is filtered out of the emitted set entirely;
    // its size is what a launch WOULD publish, which is the whole point of
    // `seoFamiliesWhenEnabled`.
    const expected = isRouteShipped(hubRoute(family.key)) ? family.size : 0;
    const found = actual.get(family.key) ?? 0;
    if (found !== expected) {
      throw new Error(
        `content family ${family.key}: build-seo-assets emits ${found} rows, ` +
          `CONTENT_FAMILIES implies ${expected} — update scripts/generators/build-flag-impact.mts.`,
      );
    }
    actual.delete(family.key);
  }
  if (actual.size > 0) {
    throw new Error(
      `build-seo-assets emits URL families this map does not know about: ` +
        `${[...actual.keys()].join(', ')} — add them to CONTENT_FAMILIES.`,
    );
  }
  return families;
}

const RESOLVED_FAMILIES = await assertFamiliesMatchEmittedRows();

const routePath = (route: string): string => {
  // 'not-found' and 'workspace' resolve through the same helper the SEO guard
  // uses; anything the helper cannot place is reported by its route id alone.
  try {
    return pagePath(route as Parameters<typeof pagePath>[0]) || `/${route}`;
  } catch {
    return `/${route}`;
  }
};

const impact = Object.fromEntries(
  FEATURE_FLAG_KEYS.map((key): [FeatureFlagKey, ImpactEntry] => {
    const dependents = featureFlagDescendants(key).sort();
    // Impact is measured over the closure, not the single key. `/learn/pattern-verse`
    // is gated on `pattern_verse` alone, but `pattern_verse` depends on `learn`,
    // so killing `learn` takes that advertised URL down too — and an operator
    // reading "2 indexed pages" for a switch that darkens five is worse served
    // than one shown no number at all.
    const closure = new Set<string>([key, ...dependents]);
    const touches = (keys: readonly string[]) => keys.some((entry) => closure.has(entry));

    const routes = Object.entries(ROUTE_FLAG_GATES)
      .filter(([, gate]) => touches(gate.keys))
      .map(([route, gate]) => ({ route, path: routePath(route), feature: gate.feature }))
      .sort((a, b) => a.route.localeCompare(b.route));
    const navItems = Object.entries(NAV_FLAG_GATES)
      .filter(([, keys]) => touches(keys))
      .map(([id]) => id)
      .sort();
    // SEO_ROUTES, not ROUTE_LIST: the console labels this "Advertised URLs" and
    // warns that crawlers will get "unavailable". ROUTE_LIST deliberately holds
    // rows that are NOT advertised — `/learn/tech` is filtered out of the
    // sitemap because `tech` ships off — so counting it told an operator that
    // crawlers were pointed at a URL no sitemap has ever named.
    const seoPaths = SEO_ROUTES.filter((row) => touches(row.flags ?? []))
      .map((row) => row.path)
      .sort();
    // The generated rows under those hubs, counted rather than named. `learn`
    // owns 59 of them — the large majority of sitemap.xml — and a sheet that
    // printed each one would bury the five names an operator can act on. What
    // has to be honest is the COUNT: "Advertised URLs" read 5 for a switch that
    // takes 64 URLs down.
    const seoFamilies = RESOLVED_FAMILIES.flatMap((family): SeoFamily[] => {
      const hub = hubRoute(family.key);
      if (!isRouteShipped(hub) || !touches(hub.flags ?? [])) return [];
      return [{ path: hub.path, count: family.size }];
    }).sort((a, b) => a.path.localeCompare(b.path));
    // The FULL list, before `isRouteShipped` drops the rows whose gates ship
    // off. The difference between the two is the set of URLs a flag owns that
    // turning it on does NOT advertise — the sitemap, robots.txt and llms.txt
    // are built from the compile-time defaults, so those URLs stay invisible to
    // crawlers until the SEO assets are regenerated and redeployed. Without this
    // the console could only say "Advertised URLs: 0", which reads as "this
    // flag has no public surface" rather than "its launch needs a build".
    const seoPathsWhenEnabled = ROUTE_LIST.filter((row) => touches(row.flags ?? []))
      .map((row) => row.path)
      .sort();
    // Unfiltered on purpose: a launch still requires rebuilding the static SEO
    // assets. Runtime-edited catalogs such as Tech Skills have no generated
    // per-entry URLs to count here.
    const seoFamiliesWhenEnabled = RESOLVED_FAMILIES.flatMap((family): SeoFamily[] => {
      const hub = hubRoute(family.key);
      if (!touches(hub.flags ?? [])) return [];
      return [{ path: hub.path, count: family.size }];
    }).sort((a, b) => a.path.localeCompare(b.path));
    return [
      key,
      {
        routes,
        navItems,
        seoPaths,
        seoFamilies,
        seoPathsWhenEnabled,
        seoFamiliesWhenEnabled,
        dependents,
      },
    ];
  }),
) as Record<FeatureFlagKey, ImpactEntry>;

// Referenced so an unused-nav-route mapping is a build error rather than a
// silently empty column in the console.
for (const [id, route] of Object.entries(NAV_ITEM_ROUTE)) {
  if (!(route in ROUTE_FLAG_GATES) && NAV_FLAG_GATES[id as keyof typeof NAV_FLAG_GATES].length) {
    throw new Error(`nav item ${id} gates on flags but its route ${route} declares none`);
  }
}

const outDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'src',
  'lib',
  '_generated',
);
const target = join(outDir, 'featureFlagImpact.ts');

const outFile =
  `// Generated by scripts/build-flag-impact.mts — do not edit.\n` +
  `// Run \`npm run build-flag-impact\` after changing route, nav, or SEO gates.\n` +
  `import type { FeatureFlagKey } from '@/lib/featureFlags';\n\n` +
  `/** One generated URL family: a hub row plus the rows the SEO build emits beneath it. */\n` +
  `export type FeatureFlagSeoFamily = {\n` +
  `  /** The hub the family hangs off, e.g. \`/learn/map\` — itself a \`seoPaths\` entry. */\n` +
  `  path: string;\n` +
  `  /** How many URLs sit under it, excluding the hub. */\n` +
  `  count: number;\n` +
  `};\n\n` +
  `export type FeatureFlagImpact = {\n` +
  `  /** Routes that answer "unavailable" while this flag is off. */\n` +
  `  routes: readonly { route: string; path: string; feature: string }[];\n` +
  `  /** Navigation entries that disappear. */\n` +
  `  navItems: readonly string[];\n` +
  `  /** Advertised URLs that stop resolving, named individually. Hubs only. */\n` +
  `  seoPaths: readonly string[];\n` +
  `  /** The generated rows under those hubs — the bulk of sitemap.xml, counted not named. */\n` +
  `  seoFamilies: readonly FeatureFlagSeoFamily[];\n` +
  `  /** Every URL this flag gates, advertised or not — \`seoPaths\` plus the ones no sitemap names yet. */\n` +
  `  seoPathsWhenEnabled: readonly string[];\n` +
  `  /** Same for the families: what a launch WOULD publish, before \`isRouteShipped\`. */\n` +
  `  seoFamiliesWhenEnabled: readonly FeatureFlagSeoFamily[];\n` +
  `  /** Flags that go dark with it, transitively. */\n` +
  `  dependents: readonly FeatureFlagKey[];\n` +
  `};\n\n` +
  `export const FEATURE_FLAG_IMPACT: Readonly<Record<FeatureFlagKey, FeatureFlagImpact>> = {\n` +
  FEATURE_FLAG_KEYS.map((key) => `  ${key}: ${JSON.stringify(impact[key])},\n`).join('') +
  `};\n\n` +
  `const familyTotal = (families: readonly FeatureFlagSeoFamily[]): number =>\n` +
  `  families.reduce((total, family) => total + family.count, 0);\n\n` +
  `/**\n` +
  ` * Advertised URLs this flag takes down: the named hubs PLUS their generated\n` +
  ` * families. Never read \`seoPaths.length\` on its own — that is the hand-written\n` +
  ` * SEO table alone, and it reported 5 for \`learn\`, which darkens 64.\n` +
  ` */\n` +
  `export function advertisedUrlCount(impact: FeatureFlagImpact): number {\n` +
  `  return impact.seoPaths.length + familyTotal(impact.seoFamilies);\n` +
  `}\n\n` +
  `/** Every URL this flag gates, advertised or not — what turning it on would publish. */\n` +
  `export function gatedUrlCount(impact: FeatureFlagImpact): number {\n` +
  `  return impact.seoPathsWhenEnabled.length + familyTotal(impact.seoFamiliesWhenEnabled);\n` +
  `}\n`;

const { check } = parseArgs(process.argv.slice(2), ['--check']);
const report = check
  ? `✓ flag impact map up to date (${FEATURE_FLAG_KEYS.length} flags).`
  : `✓ wrote featureFlagImpact.ts (${FEATURE_FLAG_KEYS.length} flags).`;

emit([[target, outFile]], {
  check,
  runCommand: 'build-flag-impact',
  summary: (written) => (check || written ? report : null),
});
