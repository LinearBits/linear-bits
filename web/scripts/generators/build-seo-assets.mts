/**
 * Generates the static machine-readable surface into public/ and the public
 * statement metadata used by the client:
 *
 *   robots.txt      crawl policy, including the answer-engine / training split
 *   sitemap.xml     every indexable route + one entry per curriculum-topic board
 *   llms.txt        plain-Markdown index of the site for LLM fetchers
 *   llms-full.txt   the same, plus the public free curriculum and shipped encyclopedia
 *   seo-redirects.json  old path → new path, answered 301 by the production server
 *   publicProblemStatementMetadata.ts  titles, course links and brief keys for published problems
 *
 * They are derived from src/lib/seo/ and the content catalog, so a curriculum topic
 * added to the curriculum shows up in the sitemap and in llms-full.txt without
 * anyone remembering to edit multiple files. The generated artifacts are committed
 * (they ship as static assets), and `--check` fails the build when they drift.
 *
 * Run: `npm run build-seo-assets`  (check: `--check`).
 */
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import { PALACES as STUDIO_3D_PALACES } from '@linearbits/rooms-3d/rooms';
import { buildPublicProblemPreviews } from '@/content/publicProblemPreviewAuthoring';
import { publicProblemSlug } from '@/content/publicProblemSlugs';
import { CATEGORIES, TRACKS } from '@/content/taxonomy.data';
import type { Course } from '@/content/types';
import { MEMORY_LANGUAGE_CHAPTERS } from '@/content/_generated/memoryLanguageChapters';
import { memoryLanguageChapterPath } from '@/lib/memory/memoryLanguageSeo';
import {
  publicProblemPath,
  publicProblemRedirects,
} from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';
import {
  CANONICAL_ORIGIN,
  CMS_PAGE_SEO_KEYS,
  SEO_ROUTES,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  isRouteShipped,
  pageTitle,
  seoRoute,
  type LlmsCourse,
  type SeoRoute,
} from '@/lib/seo';
import { MEMORY_HOUSE_PROMISE } from '@/lib/seo/site';
import {
  courseBoardDescription,
  courseBoardTitle,
} from '@/surfaces/learning/learn/map/learnMapSeo';
import {
  assignHomeTracks,
  topicsByTrack,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import { DOJO_TAB_SEO } from '@/surfaces/learning/dojo/dojoSeo';
import {
  CODE_TO_PATTERN_DESCRIPTION,
  CODE_TO_PATTERN_PATH,
  CODE_TO_PATTERN_TITLE,
} from '@/surfaces/learning/learn/memory/codeToPatternSeo';
import {
  memoryWorldDescription,
  memoryWorldPath,
} from '@/surfaces/learning/learn/memory/memoryWorldsSeo';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';
import { ALL_ARTICLES, ARTICLE_SERIES } from '@/surfaces/learning/article-studio/catalog';
import { canonicalItemId } from '@/content/catalog';
import { packCourseMoves } from '@/lib/content/courseContinuity';
import { primaryTwinOf } from '@/lib/content/catalogTwins';
import { MOVED_PATH_PAGES, ROUTE_DEFS } from '@/lib/navigation/routeManifest.generated';
import {
  PUBLIC_STATEMENT_METADATA_SHARD_COUNT,
  publicStatementMetadataShardIndex,
} from '@/content/publicStatementMetadataContract';
import { READ_TIER_PUBLIC_BRIEFS } from '@/content/_generated/readTierPublicBriefs';
import { PUBLIC_STATEMENTS } from '../lib/publicStatements.mts';
import { buildMindMapsSeo, mindMapPath } from '@/surfaces/learning/learn/mind-maps/mindMapsSeo';
import { MIND_MAP_ATLAS_TABS } from '@/surfaces/learning/learn/mind-maps/mindMapAtlasData';
import { buildSeoRouteShells, type TrackCourseEntry } from './lib/buildSeoAssetsCatalogShells.mts';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, '..', '..', 'public');
const indexHtmlPath = join(here, '..', '..', 'index.html');
/** Canonical migrations: the CMS pages' bodies are replayed from here. */
const migrationsDir = join(here, '..', '..', '..', 'backend', 'db', 'migrations');
const statementMetadataPath = join(
  here,
  '..',
  '..',
  'src',
  'content',
  '_generated',
  'publicProblemStatementMetadata.ts',
);
const statementMetadataShardsDir = join(
  dirname(statementMetadataPath),
  'publicProblemStatementMetadataShards',
);
const previewSnapshotPath = join(
  here,
  '..',
  '..',
  'src',
  'content',
  '_generated',
  'publicProblemPreviews.ts',
);
const roomIdsPath = join(dirname(previewSnapshotPath), 'publicProblemRoomIds.ts');
const CONTENT_FILES = new Set([
  'publicProblemStatementMetadata.ts',
  'publicProblemPreviews.ts',
  'publicProblemRoomIds.ts',
]);

/**
 * Production origin, not `publicAppUrl()`. These files are committed, so they
 * must not vary with whoever ran the generator — a localhost URL baked into
 * sitemap.xml would ship straight to production.
 */
const origin = CANONICAL_ORIGIN;
const learnerCatalog = buildCatalogWithPacks();
const PUBLIC_PROBLEM_PREVIEWS = buildPublicProblemPreviews();

/**
 * Content routes that are crawlable — their parent hub is re-allowed out of
 * `Disallow: /learn` by `reAllowedPaths()`, and a longer `Allow` covers the
 * subtree below it. Only hubs that actually ship get that line. Tech skill
 * entries are edited at runtime, so static assets cannot list their URLs.
 *
 * Each row publishes its own canonical at runtime — see
 * shell/learn/map/learnMapSeo.ts and shell/learn/tech/techSeo.ts. Listing a URL
 * here whose page canonicalises to its parent would be worse than omitting it.
 *
 * Every builder declares the SAME `flags` as the app route that serves its
 * prefix, and `CONTENT_ROUTES` below runs the whole set through
 * `isRouteShipped`. Without both halves a family advertises URLs its own route
 * gate refuses — the `/learn/pattern-verse` incident, one flag flip away.
 * `src/lib/seo/routes.seoFlags.test.ts` walks the emitted rows and enforces it.
 *
 * Built from the learner view of the authoring corpus — the full library the
 * live page's `useCatalog()` also serves, without retired twins (they answer
 * 301, see `publicProblemRedirects`) — not `staticCatalog` (the free 24 only). A
 * course that exists only in the live catalog used to get no board, no
 * sitemap row and no shell at all: reachable after hydrate, but a cold load
 * or crawler visit found nothing that named it. See Learn infra flaw audit
 * item 13.
 */
function buildTrackCourses(): TrackCourseEntry[] {
  const contentTracks = TRACKS.filter((track) => track.id !== 'interview-prep');
  const existingCourseIds = new Set(learnerCatalog.courses.map((course) => course.id));
  const home = assignHomeTracks(learnerCatalog.courses, contentTracks, CATEGORIES);
  const grouped = topicsByTrack(learnerCatalog.courses, contentTracks, CATEGORIES, home);
  const entries: TrackCourseEntry[] = [];
  for (const track of contentTracks) {
    if (existingCourseIds.has(track.id)) continue;
    const topics = grouped.get(track.id) ?? [];
    if (topics.length < 2) continue;
    const course: Course = {
      id: track.id,
      title: track.title,
      summary: track.summary,
      icon: track.icon,
      topics: topics.map((topic) => ({
        id: topic.id,
        title: topic.title,
        courseId: track.id,
        items: topic.topics.flatMap((section) => section.items),
      })),
    };
    entries.push({ course, topics });
  }
  return entries;
}

const TRACK_COURSES = buildTrackCourses();

function trackRoutes(): SeoRoute[] {
  return TRACK_COURSES.map(({ course }) => ({
    key: 'learn-map',
    path: `/learn/map/${course.id}`,
    title: courseBoardTitle(course),
    description: courseBoardDescription(course),
    summary: course.summary ?? `${course.title} course track.`,
    changefreq: 'weekly',
    priority: 0.7,
    section: 'learn',
    flags: ['learn'],
  }));
}

function courseRoutes(): SeoRoute[] {
  return learnerCatalog.courses.map((course) => ({
    key: 'learn-map',
    path: `/learn/map/${course.id}`,
    title: courseBoardTitle(course),
    description: courseBoardDescription(course),
    summary: course.summary ?? `${course.title} course board.`,
    changefreq: 'weekly',
    priority: 0.6,
    section: 'learn',
    flags: ['learn'],
  }));
}

function memoryWorldRoutes(): SeoRoute[] {
  const route = seoRoute('learn-memory');
  const flags = route.flags ?? [];
  return STUDIO_3D_PALACES.map((palace) => ({
    key: 'learn-memory',
    path: memoryWorldPath(palace.id),
    title: pageTitle(palace.name),
    description: memoryWorldDescription(palace),
    summary: `${palace.tagline}: ${palace.description}`,
    changefreq: 'monthly',
    priority: 0.7,
    section: 'learn',
    flags,
  }));
}

function codeToPatternRoute(): SeoRoute {
  const route = seoRoute('learn-memory');
  return {
    key: 'learn-memory',
    path: CODE_TO_PATTERN_PATH,
    title: CODE_TO_PATTERN_TITLE,
    description: CODE_TO_PATTERN_DESCRIPTION,
    summary:
      'Paste a code snippet to identify likely algorithm patterns and matching Memory Rooms.',
    changefreq: 'monthly',
    priority: 0.6,
    section: 'learn',
    flags: route.flags ?? [],
  };
}

function dojoTabRoutes(): SeoRoute[] {
  const route = seoRoute('learn-dojo');
  const flags = route.flags ?? [];
  return (['duel', 'quiz'] as const).map((tab) => {
    const meta = DOJO_TAB_SEO[tab];
    return {
      key: 'learn-dojo',
      path: meta.path,
      title: meta.title,
      description: meta.description,
      summary: meta.summary,
      changefreq: 'monthly',
      priority: 0.6,
      section: 'learn',
      flags,
    };
  });
}

function memoryHubSectionRoutes(): SeoRoute[] {
  const route = seoRoute('learn-memory');
  const flags = route.flags ?? [];
  return [
    {
      key: 'learn-memory',
      path: '/learn/memory/rooms',
      title: pageTitle('Memory House & Scenes'),
      description: MEMORY_HOUSE_PROMISE,
      summary: 'Walkable diorama memory rooms, spaced-recall queue, and illustrated Scene Book.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
      flags,
    },
    {
      key: 'learn-memory',
      path: '/learn/memory/worlds',
      title: pageTitle('2D Palaces & 3D Worlds'),
      description:
        'Explore interactive 3D BigO City districts, 3D Rooms Studio worlds, and walkable 2D Memory Palaces.',
      summary: 'Filterable 2D and 3D spatial worlds for pattern recall.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
      flags,
    },
    {
      key: 'learn-memory',
      path: '/learn/memory/recall',
      title: pageTitle('Mind Maps & Memory Alphabet'),
      description:
        'Interactive pattern mind maps alongside your personal peg alphabet for digits and letters.',
      summary: 'Pattern mind map grid, jigsaw boards, and Memory Alphabet pegs.',
      changefreq: 'weekly',
      priority: 0.7,
      section: 'learn',
      flags,
    },
  ];
}

function memoryLanguageChapterRoutes(): SeoRoute[] {
  const route = seoRoute('learn-memory');
  return MEMORY_LANGUAGE_CHAPTERS.map((chapter) => ({
    key: 'learn-memory',
    path: memoryLanguageChapterPath(chapter.id),
    title: pageTitle(chapter.title),
    description: chapter.summary,
    summary: `${chapter.eyebrow}: ${chapter.summary}`,
    changefreq: 'monthly',
    priority: 0.7,
    section: 'learn',
    flags: route.flags ?? [],
  }));
}

function articleRoutes(): SeoRoute[] {
  const route = seoRoute('learn-articles');
  const library: SeoRoute = {
    key: 'learn-articles',
    audience: 'admin',
    path: '/learn/articles/library',
    title: pageTitle('Article library'),
    description:
      'Every LinearBits article in one searchable library: filter by topic, series and tag, or read newest first.',
    summary: `The full article library: ${ALL_ARTICLES.length} articles across ${ARTICLE_SERIES.length} series.`,
    changefreq: 'weekly',
    priority: 0.6,
    section: 'learn',
    flags: route.flags ?? [],
  };
  return [
    library,
    ...ALL_ARTICLES.map((article): SeoRoute => ({
      key: 'learn-articles',
      audience: 'admin',
      path: `/learn/articles/${article.slug}`,
      title: pageTitle(article.title),
      description: article.dek,
      summary: `${article.title}: ${article.dek}`,
      changefreq: 'monthly',
      priority: 0.6,
      section: 'learn',
      flags: route.flags ?? [],
    })),
  ];
}

function mindMapRoutes(): SeoRoute[] {
  const route = seoRoute('learn-memory');
  return MIND_MAP_ATLAS_TABS.map((tab) => {
    const seo = buildMindMapsSeo({ origin, route, tab });
    return {
      key: 'learn-memory',
      path: mindMapPath(route, tab.id),
      title: seo.title,
      description: seo.description ?? route.description,
      summary: `${tab.title} mind map: ${tab.core} Mnemonic: ${tab.mnemonic}.`,
      changefreq: 'monthly',
      priority: 0.5,
      section: 'learn',
      flags: route.flags ?? [],
    } satisfies SeoRoute;
  });
}

export const CONTENT_ROUTES: readonly SeoRoute[] = [
  ...trackRoutes(),
  ...courseRoutes(),
  ...memoryHubSectionRoutes(),
  ...memoryWorldRoutes(),
  codeToPatternRoute(),
  ...dojoTabRoutes(),
  ...memoryLanguageChapterRoutes(),
  ...articleRoutes(),
  ...mindMapRoutes(),
].filter(isRouteShipped);

/** Standalone static HTML documents under public/ (served directly, no SPA shell). */
const STATIC_HTML_ROUTES: readonly SeoRoute[] = existsSync(
  join(publicDir, 'capture-extension.html'),
)
  ? [
      {
        key: 'home',
        path: '/capture-extension.html',
        title: 'LinearBits Creators for Chrome',
        description:
          'Annotate websites with off-camera drawing controls, highlights, window arrangement, and a floating teleprompter for screen recordings.',
        summary: 'Chrome extension for recording websites with off-camera annotation controls.',
        changefreq: 'monthly',
        priority: 0.5,
        section: 'product',
      },
    ]
  : [];

/** Statement pages merged into Studio `?item=&focus=problem`; no separate sitemap rows remain. */
export const STATEMENT_ROUTES: readonly SeoRoute[] = [];

const ALL_INDEXABLE_ROUTES: readonly SeoRoute[] = [
  ...SEO_ROUTES,
  ...CONTENT_ROUTES,
  ...STATEMENT_ROUTES,
  ...STATIC_HTML_ROUTES,
];
const LLMS_ROUTES: readonly SeoRoute[] = [...SEO_ROUTES, ...CONTENT_ROUTES, ...STATIC_HTML_ROUTES];

function llmsCourses(): LlmsCourse[] {
  return learnerCatalog.courses.map((course) => ({
    id: course.id,
    title: course.title,
    ...(course.summary ? { summary: course.summary } : {}),
    problemCount: course.topics.reduce(
      (total, topic) => total + topic.items.filter((item) => item.kind === 'problem').length,
      0,
    ),
    topics: course.topics.map((topic) => ({
      title: topic.title,
      ...(topic.summary ? { summary: topic.summary } : {}),
      itemCount: topic.items.length,
    })),
  }));
}

const llmsContent = {
  courses: llmsCourses(),
  problemCount: learnerCatalog.items.filter(
    (item) => item.kind === 'problem' && canonicalItemId(item.id) === item.id,
  ).length,
  techSkills: [],
  articles: (isRouteShipped(seoRoute('learn-articles')) ? ALL_ARTICLES : []).map((article) => ({
    slug: article.slug,
    title: article.title,
    category: article.category,
    ...(ARTICLE_SERIES.find((s) => s.id === article.seriesId)?.title
      ? { series: ARTICLE_SERIES.find((s) => s.id === article.seriesId)!.title }
      : {}),
    readingMinutes: article.readingMinutes,
    dek: article.dek,
    question: article.question,
    bigIdea: article.bigIdea,
  })),
};

/**
 * Formerly indexed pages that became a tab of another page. A tab has no shell
 * of its own, so its owning page's shell is the one that must exist.
 */
const MOVED_TO_TAB = (['dojo/duel', 'blindspot-test', 'code-to-pattern'] as const).map((from) => {
  const { page, path } = MOVED_PATH_PAGES[from];
  const owner = `/${ROUTE_DEFS[page].segment}`;
  return { from: `/${from}`, to: `${owner}${path}`, owner };
});

/**
 * Permanent path moves the production server answers with a 301
 * (`scripts/production-server/redirects.mjs`), covering retired problem slugs,
 * twins, and all consolidated Memory & Visual Learning standalone pages.
 */
function seoRedirects(shells: Readonly<Record<string, unknown>>): Record<string, string> {
  const previewIds = new Set(PUBLIC_PROBLEM_PREVIEWS.map((preview) => preview.itemId));
  const targetForItemId = (itemId: string): string => {
    const canonical = primaryTwinOf(itemId) ?? canonicalItemId(itemId);
    if (previewIds.has(canonical)) return `/learn/memory/rooms#p/${encodeURIComponent(canonical)}`;
    return `/learn/studio?item=${encodeURIComponent(canonical)}&focus=problem`;
  };

  const map = new Map<string, string>();
  map.set('/learn/problems', '/learn/memory/rooms');
  for (const preview of PUBLIC_PROBLEM_PREVIEWS) {
    map.set(publicProblemPath(preview.itemId), targetForItemId(preview.itemId));
  }
  for (const { statement } of PUBLIC_STATEMENTS) {
    const canonical = primaryTwinOf(statement.itemId) ?? statement.itemId;
    const from = `/learn/problems/${encodeURIComponent(publicProblemSlug(statement.itemId))}`;
    if (!map.has(from)) map.set(from, targetForItemId(canonical));
  }
  for (const [oldPath, slugPath] of Object.entries(publicProblemRedirects())) {
    const rawSegment = oldPath.replace(/^\/learn\/problems\//, '');
    const decodedId = decodeURIComponent(rawSegment);
    map.set(oldPath, map.get(slugPath) ?? targetForItemId(decodedId));
  }

  map.set('/learn/memory-language', '/learn/memory');
  for (const chapter of MEMORY_LANGUAGE_CHAPTERS) {
    map.set(`/learn/memory-language/${chapter.id}`, memoryLanguageChapterPath(chapter.id));
  }
  map.set('/learn/pattern-verse', '/learn/memory');
  map.set('/learn/memory/city', '/learn/memory/worlds');
  map.set('/learn/memory/city/rooms', '/learn/memory/rooms');
  map.set('/learn/memory/city/grammar', '/learn/memory');
  map.set('/learn/memory/palaces', '/learn/memory/worlds');
  map.set('/learn/rooms-studio', '/learn/memory/worlds');
  map.set('/learn/memory-rooms', '/learn/memory/rooms');
  map.set('/learn/scenes', '/learn/memory/rooms');
  map.set('/learn/mind-maps', '/learn/memory/recall');
  map.set('/experiments/mind-map-atlas', '/learn/memory/recall');
  const memoryRoute = seoRoute('learn-memory');
  for (const tab of MIND_MAP_ATLAS_TABS) {
    const target = mindMapPath(memoryRoute, tab.id);
    map.set(`/learn/mind-maps/${tab.id}`, target);
    map.set(`/experiments/mind-map-atlas/${tab.id}`, target);
  }
  map.set('/learn/memory-alphabet', '/learn/memory/recall?view=alphabet');
  map.set('/big-o-atlas', '/learn/memory/recall');
  map.set('/showcase', '/learn/memory/rooms');
  map.set('/erp/big-o-city', '/learn/memory/worlds');
  map.set('/erp/palaces', '/learn/memory/worlds');
  // Legacy mailed IDs whose canonical Memory Rooms use *-core slugs.
  map.set(
    '/learn/problems/prep-strings-is-palindrome',
    '/learn/memory/rooms#p/valid-palindrome-core',
  );
  map.set('/learn/problems/prep-sorting-3sum', '/learn/memory/rooms#p/three-sum-core');
  // CMS legal/help aliases whose canonical pages live at top-level paths.
  // Auto-derived from CMS_PAGE_SEO_KEYS so new first-class CMS routes never
  // serve a conflicting 200 noindex static shell at /pages/<slug>.
  for (const [slug, key] of Object.entries(CMS_PAGE_SEO_KEYS)) {
    const aliasPath = `/pages/${slug}`;
    const canonicalPath = seoRoute(key).path;
    if (canonicalPath !== aliasPath) map.set(aliasPath, canonicalPath);
  }
  // Legacy marketing and hub aliases — answer 301 at the edge instead of
  // serving a 200 noindex SPA shell that only redirects after JS boots.
  map.set('/store', '/pricing');
  map.set('/dojo', '/learn/dojo');
  map.set('/company-prep', '/learn/plans');
  for (const { from, to } of MOVED_TO_TAB) map.set(from, to);
  map.set('/why-you-forget', '/home');
  map.set('/spaced-repetition', '/home');
  map.set('/anki-vs-memory-room', '/home');
  map.set('/why-you-blank', '/home');
  map.set('/vs-coding-drills', '/home');
  for (const move of packCourseMoves) {
    const courseTarget = `/learn/map/${encodeURIComponent(move.courseId)}`;
    map.set(`/learn/map/${encodeURIComponent(move.sourceCourseId)}`, courseTarget);
    for (const topic of move.topics ?? []) {
      map.set(
        `/learn/map/${encodeURIComponent(topic.from)}`,
        `${courseTarget}?chapter=${encodeURIComponent(topic.to)}`,
      );
    }
  }

  const redirects = Object.fromEntries([...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  for (const [from, to] of Object.entries(redirects)) {
    if (shells[from]) {
      throw new Error(`${from} redirects to ${to} but still has a shell of its own`);
    }
    const targetPath = to.split(/[?#]/)[0]!;
    const shellPath = MOVED_TO_TAB.find((move) => move.to === to)?.owner ?? targetPath;
    if (!shells[shellPath]) {
      throw new Error(`${from} redirects to ${to}, whose path (${targetPath}) has no shell`);
    }
  }
  return redirects;
}

async function emitSeoAssets(): Promise<void> {
  const seoRouteShells = await buildSeoRouteShells({
    origin,
    publicDir,
    indexHtmlPath,
    migrationsDir,
    learnerCatalog,
    trackCourses: TRACK_COURSES,
    publicProblemPreviews: PUBLIC_PROBLEM_PREVIEWS,
    statementRoutes: STATEMENT_ROUTES,
    allIndexableRoutes: ALL_INDEXABLE_ROUTES,
    standaloneHtmlPaths: STATIC_HTML_ROUTES.map((route) => route.path),
  });
  const briefKeys = new Map(
    Object.entries(READ_TIER_PUBLIC_BRIEFS).map(([key, brief]) => [brief, key]),
  );
  const publishedStatements = Object.fromEntries(
    PUBLIC_STATEMENTS.map(({ statement, brief }) => {
      const briefKey = briefKeys.get(brief);
      if (!briefKey) throw new Error(`Missing public brief key for ${statement.itemId}`);
      return [
        statement.itemId,
        {
          itemId: statement.itemId,
          title: statement.title,
          ...(statement.difficulty ? { difficulty: statement.difficulty } : {}),
          ...(statement.course ? { course: statement.course } : {}),
          briefKey,
        },
      ];
    }),
  );
  // One cold /learn/problems/<id> visit loads a single hash shard, not every
  // published problem's metadata. The merged module is for tests and tooling.
  const metadataBanner =
    '// AUTO-GENERATED by scripts/generators/build-seo-assets.mts — do not edit by hand.\n';
  const metadataShards = Array.from(
    { length: PUBLIC_STATEMENT_METADATA_SHARD_COUNT },
    () => ({}) as Record<string, (typeof publishedStatements)[string]>,
  );
  for (const [itemId, entry] of Object.entries(publishedStatements)) {
    metadataShards[publicStatementMetadataShardIndex(itemId)]![itemId] = entry;
  }
  const metadataShardName = (index: number) => `shard${String(index).padStart(2, '0')}`;
  const statementMetadata =
    metadataBanner +
    '// Tests and tooling only: this merges every shard. The public problem page\n' +
    '// loads one shard through `publicProblemStatementMetadataShards/index.ts`.\n' +
    metadataShards
      .map(
        (_, index) =>
          `import { PUBLIC_STATEMENT_METADATA_SHARD as ${metadataShardName(index)} } from './publicProblemStatementMetadataShards/${metadataShardName(index)}';\n`,
      )
      .join('') +
    "import type { PublishedStatementMetadata } from '../publicStatementMetadataContract';\n\n" +
    "export type { PublishedStatementMetadata } from '../publicStatementMetadataContract';\n\n" +
    `export const PUBLIC_STATEMENT_METADATA: Readonly<Record<string, PublishedStatementMetadata>> = Object.assign(\n  {},\n` +
    metadataShards.map((_, index) => `  ${metadataShardName(index)},\n`).join('') +
    ');\n';
  const metadataShardFiles: [string, string][] = metadataShards.map((shard, index) => [
    join(statementMetadataShardsDir, `${metadataShardName(index)}.ts`),
    metadataBanner +
      "import type { PublishedStatementMetadata } from '../../publicStatementMetadataContract';\n\n" +
      `export const PUBLIC_STATEMENT_METADATA_SHARD: Readonly<Record<string, PublishedStatementMetadata>> = ${JSON.stringify(shard, null, 2)};\n`,
  ]);
  const metadataShardIndex =
    metadataBanner +
    "import { hasOwn } from '@/lib/runtime/hasOwn';\n" +
    'import {\n  publicStatementMetadataShardIndex,\n  type PublishedStatementMetadata,\n' +
    "} from '../../publicStatementMetadataContract';\n\n" +
    'type Shard = { PUBLIC_STATEMENT_METADATA_SHARD: Readonly<Record<string, PublishedStatementMetadata>> };\n\n' +
    'const LOADERS: readonly (() => Promise<Shard>)[] = [\n' +
    metadataShards
      .map((_, index) => `  () => import('./${metadataShardName(index)}'),\n`)
      .join('') +
    '];\n\n' +
    "/** One published statement's metadata, loading only its shard. */\n" +
    'export async function loadPublishedStatementMetadata(\n  itemId: string,\n' +
    '): Promise<PublishedStatementMetadata | undefined> {\n' +
    '  const loader = LOADERS[publicStatementMetadataShardIndex(itemId)];\n' +
    '  if (!loader) return undefined;\n' +
    '  const { PUBLIC_STATEMENT_METADATA_SHARD: shard } = await loader();\n' +
    '  return hasOwn(shard, itemId) ? shard[itemId] : undefined;\n}\n\n' +
    'let allShards: Promise<Readonly<Record<string, PublishedStatementMetadata>>> | null = null;\n\n' +
    '/** Every published statement, merged once from the lazy shards (the scratch importer matches against all of them). */\n' +
    'export function loadAllPublishedStatementMetadata(): Promise<\n' +
    '  Readonly<Record<string, PublishedStatementMetadata>>\n> {\n' +
    '  allShards ??= Promise.all(LOADERS.map((load) => load())).then((shards) =>\n' +
    '    Object.freeze(Object.assign({}, ...shards.map((shard) => shard.PUBLIC_STATEMENT_METADATA_SHARD))),\n' +
    '  );\n' +
    '  return allShards;\n}\n';
  const previewSnapshot =
    '// AUTO-GENERATED by scripts/generators/build-seo-assets.mts — do not edit by hand.\n' +
    "import type { PublicProblemPreview } from '../publicProblemPreviewContract';\n\n" +
    `export const PUBLIC_PROBLEM_PREVIEW_SNAPSHOT: readonly PublicProblemPreview[] = ${JSON.stringify(PUBLIC_PROBLEM_PREVIEWS, null, 2)};\n`;
  const roomIds = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.room).map(
    (preview) => preview.itemId,
  );
  const roomIdList =
    '// AUTO-GENERATED by scripts/generators/build-seo-assets.mts — do not edit by hand.\n' +
    '/** Problems with a public memory room: all that the boot needs of publicProblemPreviews.ts. */\n' +
    `export const PUBLIC_PROBLEM_ROOM_IDS: readonly string[] = ${JSON.stringify(roomIds, null, 2)};\n`;

  const redirects = seoRedirects(seoRouteShells);
  const targets: [string, string][] = [
    [
      join(publicDir, 'robots.txt'),
      buildRobotsTxt(origin, { redirectPaths: Object.keys(redirects) }),
    ],
    [
      join(publicDir, 'sitemap.xml'),
      // No `lastmod`: without real per-page change tracking, a build-date stamp on
      // every URL is a lie crawlers learn to discount.
      buildSitemapXml(origin, { routes: ALL_INDEXABLE_ROUTES }),
    ],
    [join(publicDir, 'llms.txt'), buildLlmsTxt(origin, LLMS_ROUTES)],
    [join(publicDir, 'llms-full.txt'), buildLlmsFullTxt(origin, llmsContent, ALL_INDEXABLE_ROUTES)],
    [join(publicDir, 'seo-route-shells.json'), `${JSON.stringify(seoRouteShells, null, 2)}\n`],
    [join(publicDir, 'seo-redirects.json'), `${JSON.stringify(redirects, null, 2)}\n`],
    [statementMetadataPath, statementMetadata],
    ...metadataShardFiles,
    [join(statementMetadataShardsDir, 'index.ts'), metadataShardIndex],
    [previewSnapshotPath, previewSnapshot],
    [roomIdsPath, roomIdList],
  ];

  const { check } = parseArgs(process.argv.slice(2), ['--check']);
  const urlCount = ALL_INDEXABLE_ROUTES.length;

  emit(targets, {
    check,
    // Every target is a direct child of public/, so the basename plus that one
    // prefix is the path an operator has to go and look at.
    staleMessage: (label) =>
      `✗ ${CONTENT_FILES.has(label) ? 'src/content/_generated' : /^(?:shard\d+|index)\.ts$/.test(label) ? 'src/content/_generated/publicProblemStatementMetadataShards' : 'public'}/${label} is out of date — run \`npm run build-seo-assets\`.`,
    summary:
      (check ? '✓ SEO assets up to date' : '✓ wrote SEO assets') +
      ` — ${urlCount} sitemap URLs, ${llmsContent.courses.length} curriculum topics, ` +
      `${llmsContent.problemCount} problems, ${llmsContent.techSkills.length} tech entries.`,
  });
}

/**
 * Writing public/ is what the *script* does; importing it must not — the guard
 * test (src/lib/seo/routes.seoFlags.test.ts) imports `CONTENT_ROUTES` to walk
 * the rows that really ship.
 *
 * This skip used to be `if (!process.env.VITEST)`, which turned
 * `npm run check-seo-assets` into a silent exit-0 no-op in any shell that
 * happened to export VITEST: the gate "passed" by never running, with real
 * drift sitting on disk. So the launch decision now keys off how this process
 * was actually started — argv[1] — rather than an ambient variable a test
 * runner sets for its own reasons.
 *
 * vite-node consumes the script path, leaving its own bin on argv[1]; vitest
 * workers leave `vitest/dist/workers/*.js` there and pass none of this script's
 * flags. Plain `node`/`tsx` on this file matches the first branch.
 */
function isGeneratorEntrypoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  if (resolve(entry) === fileURLToPath(import.meta.url)) return true;
  return basename(entry).replace(/\.[cm]?[jt]s$/, '') === 'vite-node';
}

/** Flags only this script's CLI accepts — see `parseArgs`. */
const CLI_FLAGS = new Set(['--check']);

if (isGeneratorEntrypoint()) {
  await emitSeoAssets();
} else if (process.argv.slice(2).some((arg) => CLI_FLAGS.has(arg))) {
  // The one outcome this file must never produce: exiting 0 as "up to date"
  // without having compared anything. If the CLI flags are on argv, someone
  // invoked us as the generator and entry detection disagreed — say so and
  // fail, never skip quietly.
  console.error(
    `✗ build-seo-assets was invoked with \`${process.argv.slice(2).join(' ')}\` but did not run: ` +
      `argv[1] (${process.argv[1] ?? '<none>'}) is not a recognised entrypoint. Teach ` +
      `isGeneratorEntrypoint() in scripts/generators/build-seo-assets.mts about this runner — do not let ` +
      `the check pass by not running.`,
  );
  process.exit(1);
}
