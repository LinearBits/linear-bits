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
import { basename, dirname, join, resolve } from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import { staticCatalog } from '@/content/staticCatalog';
import { buildPublicProblemPreviews } from '@/content/publicProblemPreviewAuthoring';
import {
  PUBLIC_PROBLEM_ROOM_IMAGE_SIZES,
  publicProblemRoomImageSrcSet,
  publicProblemRoomImageUrl,
} from '@/content/publicProblemPreviewAssets';
import {
  PUBLIC_PROBLEM_GALLERY_AVIF_MEDIA,
  PUBLIC_PROBLEM_GALLERY_IMAGE_SIZES,
  publicProblemGalleryAvif,
} from '@/content/publicProblemGalleryLayout';
import { MEMORY_LANGUAGE_CHAPTERS } from '@/content/_generated/memoryLanguageChapters';
import {
  MEMORY_LANGUAGE_HUB_EYEBROW,
  MEMORY_LANGUAGE_HUB_H1,
  MEMORY_LANGUAGE_HUB_LEDE,
  QUIZ_IMAGE_SIZES,
  buildMemoryLanguageSeo,
  memoryLanguageChapterPath,
  quizImageSrcSet,
} from '@/lib/memory/memoryLanguageSeo';
import {
  PUBLIC_PROBLEMS_HUB_EYEBROW,
  PUBLIC_PROBLEMS_HUB_H1,
  PUBLIC_PROBLEMS_HUB_LANGUAGE_CTA,
  PUBLIC_PROBLEMS_HUB_TOUR,
  buildPublicProblemsSeo,
  buildPublicStatementSeo,
  publicMemoryRoomPath,
  publicProblemPath,
  publicProblemRedirects,
  publicProblemSeoDescription,
} from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';
import {
  MEMORY_GALLERY_LABEL,
  FREE_PROBLEMS_PROMISE,
  CANONICAL_ORIGIN,
  SEO_ROUTES,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  isRouteShipped,
  fitPageDescription,
  fitPageTitle,
  pageTitle,
  absoluteUrl,
  seoGraph,
  seoRoute,
  webPageNode,
  breadcrumbNode,
  articleNode,
  definedTermSetNode,
  itemListNode,
  learningResourceNode,
  TITLE_SUFFIX,
  CMS_PAGE_SEO_KEYS,
  HOME_FAQ,
  NOINDEX_SHELL_TITLES,
  learnLandingNodes,
  LEARNING_ACCESS_CLAIM,
  SITE_ABSTRACT,
  SITE_CONTACT_EMAIL,
  SITE_NAME,
  SITE_TAGLINE,
  type JsonLdNode,
  type LlmsCourse,
  type SeoRoute,
} from '@/lib/seo';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import { replayCmsPages, type CmsBlock, type CmsPage } from '@/lib/seo/cmsPagesFromMigrations';
import { MISSION_TEN_LINES } from '@/shell/chrome/missionStage';
import { PRINCIPLES, PRODUCT_PILLARS } from '@/surfaces/marketing/home/AboutMaker';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { GUIDES, GUIDE_FIRST_ROOM_HREF } from '@/surfaces/marketing/home/guides/guideCopy';
import {
  buildLearnMapSeo,
  courseBoardDescription,
  courseBoardTitle,
} from '@/surfaces/learning/learn/map/learnMapSeo';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';
import { PATTERN_VERSE_CHARACTERS } from '@/surfaces/learning/learn/pattern-verse/patternVerseCharacters';
import { ALL_PEGS } from '@/surfaces/learning/learn/memory-alphabet/pegs';
import {
  ALL_ARTICLES,
  ARTICLE_SERIES,
  loadArticle,
} from '@/surfaces/learning/article-studio/catalog';
import { articleBody } from '@/surfaces/learning/article-studio/articleSerialization';
import type { ArticleBlock, InlineSpan } from '@/surfaces/learning/article-studio/types';
import {
  SCENE_BOOK_PROBLEM_INDEX,
  SCENE_BOOK_TOPIC_BY_PROBLEM,
} from '@/surfaces/learning/learn/scenes/sceneBookIndex';
import { canonicalItemId } from '@/content/catalog';
import { primaryTwinOf } from '@/lib/content/catalogTwins';
import {
  PUBLIC_STATEMENT_METADATA_SHARD_COUNT,
  publicStatementMetadataShardIndex,
} from '@/content/publicStatementMetadataContract';
import { READ_TIER_PUBLIC_BRIEFS } from '@/content/_generated/readTierPublicBriefs';
import { PUBLIC_STATEMENTS } from '../lib/publicStatements.mts';
import {
  OG_PROBLEM_CARD_HEIGHT,
  OG_PROBLEM_CARD_WIDTH,
  ogProblemCardPath,
} from '../lib/ogProblemCards.mts';
import { buildMindMapsSeo, mindMapPath } from '@/surfaces/learning/learn/mind-maps/mindMapsSeo';
import {
  DEFAULT_MIND_MAP_ATLAS_TAB_ID,
  MIND_MAP_ATLAS_TABS,
} from '@/surfaces/learning/learn/mind-maps/mindMapAtlasData';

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

function publicProblemRoutes(): SeoRoute[] {
  return PUBLIC_PROBLEM_PREVIEWS.map((preview) => ({
    key: 'learn-problems',
    path: publicProblemPath(preview.itemId),
    title: pageTitle(preview.title),
    description: publicProblemSeoDescription(preview),
    summary: preview.room
      ? `${preview.title}: a public ${preview.pattern} memory-room preview and recall check — no account needed.`
      : `${preview.title}: a ${preview.pattern} problem whose memory room is part of Pro.`,
    changefreq: 'monthly',
    priority: 0.7,
    section: 'learn',
    flags: ['learn'],
  }));
}

function memoryLanguageChapterRoutes(): SeoRoute[] {
  const route = seoRoute('learn-memory-language');
  return MEMORY_LANGUAGE_CHAPTERS.map((chapter) => ({
    key: 'learn-memory-language',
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

function publicStatementRoutes(): SeoRoute[] {
  const route = seoRoute('learn-problems');
  // A secondary twin's page canonicalises to its primary, so it gets no shell
  // or sitemap row of its own.
  const own = PUBLIC_STATEMENTS.filter(({ statement }) => !primaryTwinOf(statement.itemId));
  return own.map(({ statement }) => {
    const seo = buildPublicStatementSeo({ origin, route, statement });
    return {
      key: 'learn-problems',
      path: publicProblemPath(statement.itemId),
      title: seo.title,
      description: seo.description ?? route.description,
      summary: `${statement.title}${statement.difficulty ? ` (${statement.difficulty})` : ''}: ${statement.statement}`,
      changefreq: 'monthly',
      priority: 0.5,
      section: 'learn',
      flags: route.flags ?? [],
    } satisfies SeoRoute;
  });
}

/**
 * One row per mind map, the default one included: the hub at `/learn/mind-maps`
 * shows that map too, but it is the index of every map, so the default map
 * needs its own URL (`/learn/mind-maps/arrays`) or it is the one map Google
 * never sees as a page.
 */
function mindMapRoutes(): SeoRoute[] {
  const route = seoRoute('learn-mind-maps');
  return MIND_MAP_ATLAS_TABS.map((tab) => {
    const seo = buildMindMapsSeo({ origin, route, tab });
    return {
      key: 'learn-mind-maps',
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

/**
 * The content rows that actually ship. `SEO_ROUTES` is already `ROUTE_LIST`
 * filtered by `isRouteShipped`; these families were being concatenated straight
 * past that filter, so their `flags` were decoration. Exported — the one export
 * this script has — so `routes.seoFlags.test.ts` can walk what is EMITTED
 * rather than what the builders above declare.
 */
export const CONTENT_ROUTES: readonly SeoRoute[] = [
  ...courseRoutes(),
  ...publicProblemRoutes(),
  ...memoryLanguageChapterRoutes(),
  ...articleRoutes(),
  ...mindMapRoutes(),
].filter(isRouteShipped);

/**
 * Statement pages go to the sitemap and llms-full.txt, not llms.txt: that file
 * is the short map an answer engine reads whole, and ~360 problem lines would
 * bury the surfaces it exists to point at.
 */
/** Exported so the flag-impact map counts the same statement pages the sitemap lists. */
export const STATEMENT_ROUTES: readonly SeoRoute[] = publicStatementRoutes().filter(isRouteShipped);

const ALL_INDEXABLE_ROUTES: readonly SeoRoute[] = [
  ...SEO_ROUTES,
  ...CONTENT_ROUTES,
  ...STATEMENT_ROUTES,
];
const LLMS_ROUTES: readonly SeoRoute[] = [...SEO_ROUTES, ...CONTENT_ROUTES];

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
 * A noindex app route: only its `<title>` is stamped, so a cold load does not
 * borrow the landing page's. No canonical, no body — the app renders that.
 */
type HeadOnlyShell = Readonly<{ title: string; robots: 'noindex,nofollow' }>;

type SeoRouteShell = Readonly<{
  title: string;
  description: string;
  canonical: string;
  type: 'website' | 'article';
  image?: string;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageSrcSet?: string;
  imageSizes?: string;
  jsonLd: string;
  html: string;
}>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shellFromSeo(
  seo: ReturnType<typeof buildPublicProblemsSeo>,
  html: string,
  imageDimensions?: { width: number; height: number },
): SeoRouteShell {
  if (!seo.path || !seo.description)
    throw new Error('Prerendered SEO routes need a path and description');
  const image = seo.image
    ? /^https?:\/\//.test(seo.image)
      ? seo.image
      : absoluteUrl(origin, seo.image)
    : undefined;
  return {
    title: seo.title,
    description: seo.description,
    canonical: absoluteUrl(origin, seo.path),
    type: seo.type ?? 'website',
    ...(image ? { image } : {}),
    ...(seo.imageAlt ? { imageAlt: seo.imageAlt } : {}),
    ...(imageDimensions
      ? { imageWidth: imageDimensions.width, imageHeight: imageDimensions.height }
      : {}),
    jsonLd: JSON.stringify(seoGraph(origin, seo.structuredData ?? [])),
    html,
  };
}

/**
 * Crawler-shell body for routes whose page has no bespoke builder.
 *
 * Every sitemap URL needs one. A listed path without a shell used to be served
 * the landing page's head verbatim — its title, description and a canonical of
 * "/" — so non-rendering crawlers (every answer-engine fetcher) read ~36
 * advertised pages as duplicates of the home page with an empty body.
 */
type ShellBlock = Readonly<{
  heading: string;
  paragraphs?: readonly string[];
  items?: readonly { label: string; href?: string; note?: string }[];
}>;

/** Rows whose title leads with the brand instead of naming the page. */
const NAV_LABELS: Partial<Record<SeoRoute['key'], string>> = {
  home: 'Home',
  'learn-landing': 'Linear Learn',
};

/** The hubs every shell links to, so a crawler landing anywhere can reach the rest. */
function siteNavHtml(currentPath: string): string {
  const links = SEO_ROUTES.filter(
    (route) => route.section !== 'optional' && route.path !== currentPath,
  )
    .map(
      (route) =>
        `<li><a href="${route.path}">${escapeHtml(NAV_LABELS[route.key] ?? routeLabel(route))}</a></li>`,
    )
    .join('');
  return `<nav aria-label="LinearBits"><ul>${links}</ul></nav>`;
}

function blockHtml(block: ShellBlock): string {
  const paragraphs = (block.paragraphs ?? []).map((p) => `<p>${escapeHtml(p)}</p>`).join('');
  const items = block.items?.length
    ? `<ul>${block.items
        .map((item) => {
          const label = item.href
            ? `<a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`
            : escapeHtml(item.label);
          return `<li>${label}${item.note ? ` — ${escapeHtml(item.note)}` : ''}</li>`;
        })
        .join('')}</ul>`
    : '';
  return `<section><h2>${escapeHtml(block.heading)}</h2>${paragraphs}${items}</section>`;
}

function genericShell(input: {
  path: string;
  title: string;
  description: string;
  h1: string;
  lede: string;
  eyebrow?: string;
  trail: readonly { name: string; path: string }[];
  blocks?: readonly ShellBlock[];
  type?: 'website' | 'article';
  extraJsonLdNodes?: readonly JsonLdNode[] | undefined;
}): SeoRouteShell {
  const { path, title, description, trail } = input;
  const crumbs = trail.length
    ? `<nav aria-label="Breadcrumb"><a href="/">Home</a>${trail
        .map((crumb) =>
          crumb.path === path
            ? ` / ${escapeHtml(crumb.name)}`
            : ` / <a href="${crumb.path}">${escapeHtml(crumb.name)}</a>`,
        )
        .join('')}</nav>`
    : '';
  return {
    title,
    description,
    canonical: absoluteUrl(origin, path),
    type: input.type ?? 'website',
    jsonLd: JSON.stringify(
      seoGraph(origin, [
        webPageNode(origin, { path, name: title, description, breadcrumb: trail }),
        breadcrumbNode(origin, path, trail),
        ...(input.extraJsonLdNodes ?? []),
      ]),
    ),
    html: `<article class="seo-prerender">${crumbs}${input.eyebrow ? `<p class="seo-prerender__eyebrow">${escapeHtml(input.eyebrow)}</p>` : ''}<h1>${escapeHtml(input.h1)}</h1><p>${escapeHtml(input.lede)}</p>${(input.blocks ?? []).map(blockHtml).join('')}${siteNavHtml(path)}</article>`,
  };
}

function routeLabel(route: SeoRoute): string {
  return route.title.replace(TITLE_SUFFIX, '').trim();
}

/** A table row with no bespoke builder: its summary is the richest prose it has. */
function routeRowShell(
  route: SeoRoute,
  blocks: readonly ShellBlock[] = [],
  h1?: string,
  extraJsonLdNodes?: readonly JsonLdNode[],
): SeoRouteShell {
  const label = routeLabel(route);
  const trail = [{ name: label, path: route.path }];
  return genericShell({
    path: route.path,
    title: route.title,
    description: route.description,
    h1: h1 ?? label,
    lede: route.description,
    trail,
    // Many summaries are `Label: description` — the lede already says that.
    blocks: [
      ...(route.summary.includes(route.description)
        ? []
        : [{ heading: `About ${label}`, paragraphs: [route.summary] }]),
      ...blocks,
    ],
    type: route.section === 'optional' ? 'article' : 'website',
    ...(extraJsonLdNodes ? { extraJsonLdNodes } : {}),
  });
}

const PUBLIC_PROBLEM_PATHS: ReadonlySet<string> = new Set([
  ...PUBLIC_PROBLEM_PREVIEWS.map((preview) => publicProblemPath(preview.itemId)),
  ...STATEMENT_ROUTES.map((route) => route.path),
]);

function publicProblemHref(itemId: string): string | undefined {
  const path = publicProblemPath(itemId);
  return PUBLIC_PROBLEM_PATHS.has(path) ? path : undefined;
}

function learnMapShells(shells: Record<string, SeoRouteShell>): void {
  const route = seoRoute('learn-map');
  if (!isRouteShipped(route)) return;
  // The full learner catalog, same as courseRoutes() above — see item 13.
  const courses = learnerCatalog.courses;
  const atlas = buildLearnMapSeo({ origin, route, courses, course: undefined });
  shells[route.path] = shellFromSeo(
    atlas,
    `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / Course map</nav><h1>Course map</h1><p>${escapeHtml(route.description)}</p><p>${escapeHtml(route.summary)}</p><ol>${courses
      .map(
        (course) =>
          `<li><a href="${route.path}/${course.id}">${escapeHtml(course.title)}</a>${course.summary ? ` — ${escapeHtml(course.summary)}` : ''}</li>`,
      )
      .join('')}</ol>${siteNavHtml(route.path)}</article>`,
  );
  for (const course of courses) {
    const seo = buildLearnMapSeo({ origin, route, courses, course });
    const topics = course.topics
      .map((topic) => {
        const problems = topic.items.filter((item) => item.kind === 'problem');
        const list = problems.length
          ? `<ul>${problems
              .map((item) => {
                const href = publicProblemHref(item.id);
                const name = href
                  ? `<a href="${href}">${escapeHtml(item.title)}</a>`
                  : escapeHtml(item.title);
                return `<li>${name}${item.difficulty ? ` <span>(${escapeHtml(item.difficulty)})</span>` : ''}</li>`;
              })
              .join('')}</ul>`
          : '';
        return `<section><h2>${escapeHtml(topic.title)}</h2>${topic.summary ? `<p>${escapeHtml(topic.summary)}</p>` : ''}${list}</section>`;
      })
      .join('');
    shells[`${route.path}/${course.id}`] = shellFromSeo(
      seo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${route.path}">Course map</a> / ${escapeHtml(course.title)}</nav><h1>${escapeHtml(course.title)}</h1><p>${escapeHtml(course.summary ?? `${course.title} — interview problems and the patterns behind them.`)}</p>${topics}${siteNavHtml(route.path)}</article>`,
    );
  }
}

function mindMapShells(shells: Record<string, SeoRouteShell>): void {
  const route = seoRoute('learn-mind-maps');
  if (!isRouteShipped(route)) return;
  const pages = [
    ...MIND_MAP_ATLAS_TABS.map((tab) => ({ tab, hub: false })),
    ...MIND_MAP_ATLAS_TABS.filter((tab) => tab.id === DEFAULT_MIND_MAP_ATLAS_TAB_ID).map((tab) => ({
      tab,
      hub: true,
    })),
  ];
  for (const { tab, hub } of pages) {
    const seo = buildMindMapsSeo({ origin, route, tab, hub });
    const path = hub ? route.path : mindMapPath(route, tab.id);
    const branches = tab.branches
      .map(
        (branch) =>
          `<section><h2>${escapeHtml(branch.hook)}: ${escapeHtml(branch.title)}</h2><p><strong>Signal:</strong> ${escapeHtml(branch.signal)}</p><p><strong>Move:</strong> ${escapeHtml(branch.move)}</p><p><strong>Examples:</strong> ${branch.examples.map(escapeHtml).join(', ')}</p></section>`,
      )
      .join('');
    const others = `<section><h2>Every mind map</h2><ul>${MIND_MAP_ATLAS_TABS.filter(
      (entry) => hub || entry.id !== tab.id,
    )
      .map(
        (entry) =>
          `<li><a href="${mindMapPath(route, entry.id)}">${escapeHtml(entry.title)}</a></li>`,
      )
      .join('')}</ul></section>`;
    shells[path] = shellFromSeo(
      seo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${hub ? 'Mind maps' : `<a href="${route.path}">Mind maps</a> / ${escapeHtml(tab.title)}`}</nav>${hub ? `<p class="seo-prerender__eyebrow">${escapeHtml(route.description)}</p>` : ''}<h1>${escapeHtml(tab.title)} mind map</h1><p>${escapeHtml(tab.summary)}</p><p><strong>Core idea:</strong> ${escapeHtml(tab.core)}</p><p><strong>Mnemonic:</strong> ${escapeHtml(tab.mnemonic)} · <strong>Cost:</strong> ${escapeHtml(tab.cost)}</p>${branches}${others}${siteNavHtml(path)}</article>`,
    );
  }
}

function statementShells(shells: Record<string, SeoRouteShell>): void {
  const route = seoRoute('learn-problems');
  const shipped = new Set(STATEMENT_ROUTES.map((row) => row.path));
  for (const { statement, brief } of PUBLIC_STATEMENTS) {
    const path = publicProblemPath(statement.itemId);
    if (!shipped.has(path)) continue;
    const seo = buildPublicStatementSeo({ origin, route, statement });
    const course = statement.course;
    const crumbs = `<nav aria-label="Breadcrumb"><a href="/learn/problems">${escapeHtml(MEMORY_GALLERY_LABEL)}</a>${course?.path ? ` / <a href="${course.path}">${escapeHtml(course.title)}</a>` : ''} / ${escapeHtml(statement.title)}</nav>`;
    const meta = [statement.difficulty, course?.title].filter(Boolean).map((v) => escapeHtml(v!));
    const examples = brief.cases.length
      ? `<section><h2>Examples</h2>${brief.cases
          .map(
            (example) =>
              `<h3>${escapeHtml(example.label)}</h3><pre><code>${escapeHtml(example.input)}</code></pre>${example.output ? `<p><strong>Output:</strong> <code>${escapeHtml(example.output)}</code></p>` : ''}`,
          )
          .join('')}</section>`
      : '';
    // Every statement page carries its own social card. A missing card is a
    // build error, not a silent fall back to the brand image: the og-problem-images
    // generator runs ahead of this one in check:generated.
    const cardPath = ogProblemCardPath(statement.itemId);
    if (!existsSync(join(publicDir, decodeURIComponent(cardPath.slice(1))))) {
      throw new Error(
        `Missing social card for ${statement.itemId} — run \`npm run build:og-problem-images\``,
      );
    }
    shells[path] = shellFromSeo(
      seo,
      `<article class="seo-prerender">${crumbs}${meta.length ? `<p class="seo-prerender__eyebrow">${meta.join(' · ')}</p>` : ''}<h1>${escapeHtml(statement.title)}</h1><p>${escapeHtml(statement.statement)}</p>${examples}<section><h2>Rebuild it in the studio</h2><p>${escapeHtml(route.description)}</p>${course?.path ? `<p><a href="${course.path}">More ${escapeHtml(course.title)} problems</a></p>` : ''}</section>${siteNavHtml(path)}</article>`,
      { width: OG_PROBLEM_CARD_WIDTH, height: OG_PROBLEM_CARD_HEIGHT },
    );
  }
}

function articleInline(spans: readonly InlineSpan[]): string {
  return spans
    .map((span) => {
      const value = escapeHtml(span.text);
      if (span.kind === 'strong') return `<strong>${value}</strong>`;
      if (span.kind === 'em') return `<em>${value}</em>`;
      if (span.kind === 'code') return `<code>${value}</code>`;
      if (span.kind === 'link') {
        const safe = /^(https?:\/\/|\/|#)/.test(span.href);
        return safe ? `<a href="${escapeHtml(span.href)}">${value}</a>` : value;
      }
      return value;
    })
    .join('');
}

function articleBlock(block: ArticleBlock): string {
  if (block.kind === 'heading')
    return `<h${block.level} id="${escapeHtml(block.id)}">${escapeHtml(block.text)}</h${block.level}>`;
  if (block.kind === 'scene')
    return `<aside class="article-scene" data-locus="${escapeHtml(block.locus)}"><h3>Memory room ${block.stop}: ${escapeHtml(block.beat)} · ${escapeHtml(block.room)}</h3><figure><img src="${escapeHtml(block.art)}" alt="${escapeHtml(block.cast)} ${escapeHtml(block.action)}" width="1280" height="720" loading="lazy" /></figure><p>${escapeHtml(block.meaning)}</p><p>How it connects: ${escapeHtml(block.connection)}</p><p>Recall: ${escapeHtml(block.probe)}</p></aside>`;
  if (block.kind === 'paragraph') return `<p>${articleInline(block.spans)}</p>`;
  if (block.kind === 'quote') return `<blockquote>${articleInline(block.spans)}</blockquote>`;
  if (block.kind === 'divider') return '<hr />';
  if (block.kind === 'figure')
    return `<figure><img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt)}" loading="lazy"${block.width ? ` width="${block.width}"` : ''}${block.height ? ` height="${block.height}"` : ''} />${block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ''}</figure>`;
  if (block.kind === 'list') {
    const tag = block.ordered ? 'ol' : 'ul';
    return `<${tag}>${block.items.map((item) => `<li>${articleInline(item)}</li>`).join('')}</${tag}>`;
  }
  if (block.kind === 'simulator') {
    return `<aside class="article-simulator" data-simulator="${escapeHtml(block.simulatorId)}">${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}${block.caption ? `<p>${escapeHtml(block.caption)}</p>` : ''}</aside>`;
  }
  return `<aside id="${escapeHtml(block.id)}"><h3>${escapeHtml(block.title)}</h3>${block.paragraphs.map((paragraph) => `<p>${articleInline(paragraph)}</p>`).join('')}${block.items.length ? `<ul>${block.items.map((item) => `<li>${articleInline(item)}</li>`).join('')}</ul>` : ''}</aside>`;
}

async function articleShells(shells: Record<string, SeoRouteShell>): Promise<void> {
  const libraryPath = '/learn/articles/library';
  const libraryCrumbs = [
    { name: 'Articles', path: '/learn/articles' },
    { name: 'Library', path: libraryPath },
  ];
  const libraryDescription =
    'Every LinearBits article in one searchable library: filter by topic, series and tag, or read newest first.';
  const shelves = ARTICLE_SERIES.map(
    (series) =>
      `<section><h2>${escapeHtml(series.title)}</h2><p>${escapeHtml(series.tagline)}</p><ol>${series.articles
        .map(
          (article) =>
            `<li><a href="/learn/articles/${escapeHtml(article.slug)}">${escapeHtml(article.title)}</a> — ${escapeHtml(article.category)} · ${article.readingMinutes} min read. ${escapeHtml(article.dek)}</li>`,
        )
        .join('')}</ol></section>`,
  ).join('');
  shells[libraryPath] = {
    title: pageTitle('Article library'),
    description: fitPageDescription(libraryDescription),
    canonical: absoluteUrl(origin, libraryPath),
    type: 'website',
    jsonLd: JSON.stringify(
      seoGraph(origin, [
        webPageNode(origin, {
          path: libraryPath,
          name: 'Article library',
          description: libraryDescription,
          breadcrumb: libraryCrumbs,
        }),
        breadcrumbNode(origin, libraryPath, libraryCrumbs),
        itemListNode(
          origin,
          libraryPath,
          'Article library',
          ALL_ARTICLES.map((article) => ({
            name: article.title,
            path: `/learn/articles/${article.slug}`,
            description: article.dek,
          })),
        ),
      ]),
    ),
    html: `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/learn/articles">Articles</a> / Library</nav><h1>The library.</h1><p>${escapeHtml(libraryDescription)}</p>${shelves}</article>`,
  };

  for (const summary of ALL_ARTICLES) {
    const article = await loadArticle(summary.slug);
    if (!article) throw new Error(`Missing generated article body for ${summary.slug}`);
    const body = articleBody(article);
    const path = `/learn/articles/${summary.slug}`;
    const series = ARTICLE_SERIES.find((entry) => entry.id === summary.seriesId);
    const html = `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/learn/articles">Articles</a> / ${escapeHtml(summary.title)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(series?.title ?? summary.category)} · Part ${summary.part}</p><h1>${escapeHtml(summary.title)}</h1><p>${escapeHtml(summary.dek)}</p><p><strong>The question:</strong> ${escapeHtml(summary.question)}</p><p><strong>Big idea:</strong> ${escapeHtml(summary.bigIdea)}</p><figure><img src="${escapeHtml(summary.highlight.src)}" alt="${escapeHtml(summary.highlight.alt)}" width="1280" height="720" /></figure>${body.blocks.map(articleBlock).join('')}${body.sources.length ? `<section><h2>Sources</h2><ol>${body.sources.map((source) => `<li>${articleInline(source)}</li>`).join('')}</ol></section>` : ''}</article>`;
    shells[path] = {
      title: fitPageTitle(summary.title),
      description: fitPageDescription(summary.dek),
      canonical: absoluteUrl(origin, path),
      type: 'article',
      image: absoluteUrl(origin, summary.highlight.src),
      imageAlt: summary.highlight.alt,
      imageWidth: 1280,
      imageHeight: 720,
      jsonLd: JSON.stringify(
        seoGraph(origin, [
          webPageNode(origin, {
            path,
            name: summary.title,
            description: summary.dek,
            breadcrumb: [
              { name: 'Articles', path: '/learn/articles' },
              { name: summary.title, path },
            ],
          }),
          breadcrumbNode(origin, path, [
            { name: 'Articles', path: '/learn/articles' },
            { name: summary.title, path },
          ]),
          articleNode(origin, {
            path,
            title: summary.title,
            description: summary.dek,
            image: absoluteUrl(origin, summary.highlight.src),
            imageAlt: summary.highlight.alt,
            imageWidth: 1280,
            imageHeight: 720,
            datePublished: summary.date,
            category: summary.category,
            ...(series ? { series: series.title } : {}),
          }),
        ]),
      ),
      html,
    };
  }
}

/** The live pages' own H1s, where they differ from the route label. */
const ROUTE_H1: Partial<Record<SeoRoute['key'], string>> = {
  'learn-pattern-verse': 'Enter BigO City.',
};

/** Scene Book volumes are keyed by palace topic; `dp` is the one whose course id differs. */
const SCENE_TOPIC_COURSE: Readonly<Record<string, string>> = { dp: 'dynamic-programming' };

/**
 * What each hub actually holds, from the same data the page renders — so a
 * crawler reads the cast, the pegs and the book's contents, not only a pitch.
 */
const ROUTE_BLOCKS: Partial<Record<SeoRoute['key'], () => readonly ShellBlock[]>> = {
  'learn-pattern-verse': () => [
    {
      heading: 'The city cast',
      items: PATTERN_VERSE_CHARACTERS.map((character) => ({
        label: `${character.name}, ${character.title.replace(/^The /, 'the ')}`,
        note: `${character.room.pattern} · ${character.district}. ${character.description}`,
      })),
    },
  ],
  'learn-memory-alphabet': () => [
    {
      heading: 'One picture per digit and letter',
      items: ALL_PEGS.flatMap((peg) => {
        const option = peg.options[0];
        return option ? [{ label: `${peg.symbol} — ${option.name}`, note: option.why }] : [];
      }),
    },
  ],
  'learn-scenes': () => {
    const counts = new Map<string, number>();
    for (const id of SCENE_BOOK_PROBLEM_INDEX) {
      const topic = SCENE_BOOK_TOPIC_BY_PROBLEM[id];
      if (topic) counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
    return [
      {
        heading: `${SCENE_BOOK_PROBLEM_INDEX.length} scenes in ${counts.size} volumes`,
        items: [...counts.entries()].map(([topic, count]) => {
          const courseId = SCENE_TOPIC_COURSE[topic] ?? topic;
          const course = learnerCatalog.getCourse(courseId);
          return {
            label: course?.title ?? topic,
            ...(staticCatalog.getCourse(courseId) ? { href: `/learn/map/${courseId}` } : {}),
            note: `${count} ${count === 1 ? 'scene' : 'scenes'}`,
          };
        }),
      },
    ];
  },
  pricing: () => [
    {
      heading: 'Start free',
      items: [
        { label: 'Read every problem', href: seoRoute('learn-problems').path },
        { label: 'Try a Recall Dojo', href: seoRoute('learn-dojo').path },
        { label: 'Refund policy', href: seoRoute('refunds').path },
      ],
    },
  ],
  'learn-certifications': () => [
    {
      heading: 'Published certification tracks',
      items: CERTIFICATION_RULES.map((cert) => ({
        label: cert.title,
        note: cert.description,
      })),
    },
  ],
  'learn-dojo': () => [
    {
      heading: 'Recall Dojos for deliberate pattern practice',
      items: DOJO_GAMES.map((game) => ({
        label: game.title,
        note: game.tagline,
      })),
    },
  ],
  'learn-articles': () => [
    {
      heading: 'Research-backed articles on memory and learning',
      items: ALL_ARTICLES.map((article) => ({
        label: article.title,
        href: `/learn/articles/${article.slug}`,
        note: `${article.category} · ${article.readingMinutes} min read. ${article.dek}`,
      })),
    },
  ],
};

const ROUTE_EXTRA_NODES: Partial<Record<SeoRoute['key'], () => readonly JsonLdNode[]>> = {
  'learn-pattern-verse': () => [
    itemListNode(
      origin,
      seoRoute('learn-pattern-verse').path,
      'BigO City Cast & Guides',
      PATTERN_VERSE_CHARACTERS.map((character) => ({
        name: `${character.name} — ${character.title}`,
        description: `${character.description} District: ${character.district}. Guiding pattern: ${character.room.pattern}.`,
      })),
    ),
  ],
  'learn-memory-alphabet': () => [
    definedTermSetNode(
      origin,
      seoRoute('learn-memory-alphabet').path,
      'Memory Alphabet Pegs',
      ALL_PEGS.flatMap((peg) => {
        const option = peg.options[0];
        return option
          ? [
              {
                term: `${peg.symbol} (${peg.label})`,
                definition: `${option.name}: ${option.why}`,
                category: peg.symbol >= '0' && peg.symbol <= '9' ? 'Digit peg' : 'Letter peg',
              },
            ]
          : [];
      }),
    ),
  ],
  'learn-scenes': () => [
    learningResourceNode(origin, {
      path: seoRoute('learn-scenes').path,
      name: 'Scene Book',
      description: seoRoute('learn-scenes').description,
      teaches: 'Data structure and algorithm memory scenes, invariant contracts, and cost pegs',
      accessibleForFree: true,
    }),
  ],
  'learn-memory-rooms': () => [
    learningResourceNode(origin, {
      path: seoRoute('learn-memory-rooms').path,
      name: 'Memory House',
      description: seoRoute('learn-memory-rooms').description,
      teaches:
        'Spatial memory palace method for data structures and algorithms, memory rooms, invariant contracts, and cost pegs',
      accessibleForFree: true,
    }),
  ],
  'learn-certifications': () => [
    learningResourceNode(origin, {
      path: seoRoute('learn-certifications').path,
      name: 'LinearBits Certifications',
      description: seoRoute('learn-certifications').description,
      teaches:
        'Data structures and algorithms mastery, memory retention, spaced review, and coding consistency',
      accessibleForFree: true,
    }),
    itemListNode(
      origin,
      seoRoute('learn-certifications').path,
      'Algorithm Mastery Certifications',
      CERTIFICATION_RULES.map((cert) => ({
        name: cert.title,
        description: cert.description,
      })),
    ),
  ],
  'learn-dojo': () => [
    learningResourceNode(origin, {
      path: seoRoute('learn-dojo').path,
      name: 'Recall Dojos',
      description: seoRoute('learn-dojo').description,
      teaches:
        'Speed recall and deliberate practice drills for algorithm patterns and problem invariants',
      accessibleForFree: true,
    }),
    itemListNode(
      origin,
      seoRoute('learn-dojo').path,
      'Algorithm Recall Dojos',
      DOJO_GAMES.map((game) => ({
        name: game.title,
        description: game.tagline,
      })),
    ),
  ],
  'learn-articles': () => [
    itemListNode(
      origin,
      seoRoute('learn-articles').path,
      'Research Articles & Guides',
      ALL_ARTICLES.map((article) => ({
        name: article.title,
        path: `/learn/articles/${article.slug}`,
        description: article.dek,
      })),
    ),
  ],
};

/** Every `public.pages` row as the migrations leave it (see cmsPagesFromMigrations.ts). */
function seededCmsPages(): ReadonlyMap<string, CmsPage> {
  if (!existsSync(migrationsDir)) {
    throw new Error(
      `Missing ${migrationsDir}: the legal and help shells are built from the migrations`,
    );
  }
  const files = readdirSync(migrationsDir)
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .map((name) => ({ name, sql: readFileSync(join(migrationsDir, name), 'utf8') }));
  return replayCmsPages(files);
}

/**
 * A seeded text body: its first paragraph is the section heading when it reads
 * like one ("3. Subscriptions and billing", "What is free?"), single-newline
 * runs are lists (the sub-processor roster), the rest are paragraphs.
 */
function cmsProseHtml(body: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return paragraphs
    .map((paragraph, index) => {
      const lines = paragraph
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const heading =
        index === 0 &&
        paragraphs.length > 1 &&
        lines.length === 1 &&
        paragraph.length <= 90 &&
        !/[.,;:]$/.test(paragraph);
      if (heading) return `<h2>${escapeHtml(paragraph)}</h2>`;
      if (lines.length > 1) {
        return `<ul>${lines.map((line) => `<li>${escapeHtml(line.replace(/^[-•*]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${escapeHtml(paragraph)}</p>`;
    })
    .join('');
}

function cmsBlockHtml(block: CmsBlock, documentTitle: string): string {
  const text = (key: string) => {
    const value = block.data[key];
    return typeof value === 'string' ? value.trim() : '';
  };
  if (block.pluginId === 'hero') {
    // The page's H1 already names the document; a hero repeating it is dropped.
    const title = text('title');
    const subtitle = text('subtitle');
    return `${title && title !== documentTitle ? `<h2>${escapeHtml(title)}</h2>` : ''}${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}`;
  }
  const heading = text('title') || text('heading');
  const body = text('body') || text('text') || text('content');
  return `${heading ? `<h2>${escapeHtml(heading)}</h2>` : ''}${body ? cmsProseHtml(body) : ''}`;
}

/** The plain words of a seeded page, for tests and the shell body. */
function cmsPageBodyHtml(page: CmsPage): string {
  return page.root.map((block) => cmsBlockHtml(block, page.title)).join('');
}

/**
 * Terms, Privacy, Refunds, Cookies, Sub-processors and Help: the policy text
 * itself, not a title and a link list. Title and description come from the
 * route table (the same row PageView reads), the H1 and body from the CMS row
 * the migrations seed — the same heading and words the hydrated page shows.
 */
function cmsPageShells(shells: Record<string, SeoRouteShell>): void {
  const pages = seededCmsPages();
  for (const [slug, key] of Object.entries(CMS_PAGE_SEO_KEYS)) {
    const route = seoRoute(key);
    if (!isRouteShipped(route) || shells[route.path]) continue;
    const page = pages.get(slug);
    if (!page || !page.published || !page.root.length) {
      throw new Error(`No published migration body for the '${slug}' page (${route.path})`);
    }
    const label = routeLabel(route);
    const trail = [{ name: label, path: route.path }];
    shells[route.path] = {
      title: route.title,
      description: route.description,
      canonical: absoluteUrl(origin, route.path),
      type: 'article',
      jsonLd: JSON.stringify(
        seoGraph(origin, [
          webPageNode(origin, {
            path: route.path,
            name: page.title,
            description: route.description,
            breadcrumb: trail,
          }),
          breadcrumbNode(origin, route.path, trail),
        ]),
      ),
      html: `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${escapeHtml(label)}</nav><h1>${escapeHtml(page.title)}</h1>${cmsPageBodyHtml(page)}${siteNavHtml(route.path)}</article>`,
    };
  }
}

/** /about from the copy AboutMaker renders, not the route summary alone. */
function aboutShell(shells: Record<string, SeoRouteShell>): void {
  const route = seoRoute('about');
  if (shells[route.path]) return;
  shells[route.path] = genericShell({
    path: route.path,
    title: route.title,
    description: route.description,
    eyebrow: SITE_TAGLINE,
    h1: `About ${SITE_NAME}`,
    lede: SITE_ABSTRACT,
    trail: [{ name: 'About', path: route.path }],
    blocks: [
      {
        heading: 'Built so the pattern is still there on interview day',
        paragraphs: [LEARNING_ACCESS_CLAIM],
      },
      {
        heading: 'What we build',
        items: PRODUCT_PILLARS.map((pillar) => ({ label: pillar.title, note: pillar.body })),
      },
      {
        heading: 'Purpose and mission',
        items: MISSION_TEN_LINES.map((point) => ({ label: point.title, note: point.body })),
      },
      {
        heading: 'How we work',
        items: PRINCIPLES.map(([title, body]) => ({ label: title, note: body })),
      },
      {
        heading: 'Company',
        paragraphs: [`${SITE_NAME} is built and operated by Linear Bits LLC.`],
        items: [{ label: SITE_CONTACT_EMAIL, href: `mailto:${SITE_CONTACT_EMAIL}` }],
      },
    ],
  });
}

/**
 * `/home`, Learn's landing. Its body opens with index.html's own Learn hero,
 * lifted verbatim: the copy, the paid-click CTA and the preloaded room plate
 * (pinned by LandingMetadata.test.ts) keep one source, and the boot script
 * shows that section on `/home`. The FAQ and the site map follow for crawlers;
 * the head and graph are the ones LandingPage publishes after hydration.
 */
function learnLandingShell(route: SeoRoute): SeoRouteShell {
  const hero = /<section class="boot-route boot-route--home">[\s\S]*?<\/section>/.exec(
    readFileSync(indexHtmlPath, 'utf8'),
  )?.[0];
  if (!hero) throw new Error('index.html has no .boot-route--home section for the /home shell');
  // The page defers the room plate's sources to /home (data-src/data-srcset and
  // a promoting script); the crawler shell is /home, so it carries them inline.
  const heroHtml = hero
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script>[\s\S]*?<\/script>/g, '')
    .replace(/\sdata-srcset="/g, ' srcset="')
    .replace(/\sdata-src="/g, ' src="')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><');
  const faq = HOME_FAQ.map(
    (entry) => `<h3>${escapeHtml(entry.question)}</h3><p>${escapeHtml(entry.answer)}</p>`,
  ).join('');
  return {
    title: route.title,
    description: route.description,
    canonical: absoluteUrl(origin, route.path),
    type: 'website',
    jsonLd: JSON.stringify(seoGraph(origin, learnLandingNodes(origin, route))),
    html: `${heroHtml}<article class="seo-prerender"><section><h2>Questions</h2>${faq}</section>${siteNavHtml(route.path)}</article>`,
  };
}

/**
 * Shells for the table rows without a bespoke builder above. Keys already
 * present (guides, problems, memory language) are left alone.
 */
function routeTableShells(shells: Record<string, SeoRouteShell>): void {
  for (const route of SEO_ROUTES) {
    if (shells[route.path]) continue;
    // index.html is the site root's shell: its static head and hand-mirrored
    // platform hero are what a crawler reads at '/', so it stays verbatim.
    if (route.key === 'home') continue;
    if (route.key === 'learn-landing') shells[route.path] = learnLandingShell(route);
    else if (route.key === 'learn-map') learnMapShells(shells);
    else if (route.key === 'learn-mind-maps') mindMapShells(shells);
    else
      shells[route.path] = routeRowShell(
        route,
        ROUTE_BLOCKS[route.key]?.() ?? [],
        ROUTE_H1[route.key],
        ROUTE_EXTRA_NODES[route.key]?.(),
      );
  }
}

async function buildSeoRouteShells(): Promise<
  Readonly<Record<string, SeoRouteShell | HeadOnlyShell>>
> {
  const shells: Record<string, SeoRouteShell> = {};
  const problemsRoute = seoRoute('learn-problems');
  const memoryRoute = seoRoute('learn-memory-language');

  const problemHubSeo = buildPublicProblemsSeo({
    origin,
    route: problemsRoute,
    previews: PUBLIC_PROBLEM_PREVIEWS,
  });
  const galleryLead = PUBLIC_PROBLEM_PREVIEWS.find((preview) => !preview.locked && preview.room);
  let galleryLeadMarkup = '';
  if (galleryLead?.room) {
    const { itemId, room } = galleryLead;
    const src = publicProblemRoomImageUrl(itemId, room.imageUrl);
    const srcSet = publicProblemRoomImageSrcSet(itemId, room.imageUrl);
    const avif = publicProblemGalleryAvif(srcSet);
    const source = avif
      ? `<source media="${PUBLIC_PROBLEM_GALLERY_AVIF_MEDIA}" srcset="${escapeHtml(avif)}" type="image/avif" />`
      : '';
    const responsive = srcSet
      ? ` srcset="${escapeHtml(srcSet)}" sizes="${PUBLIC_PROBLEM_GALLERY_IMAGE_SIZES}"`
      : '';
    galleryLeadMarkup = `<picture>${source}<img src="${escapeHtml(src)}"${responsive} fetchpriority="high" alt="${escapeHtml(room.imageAlt)}" width="${room.imageWidth ?? 1376}" height="${room.imageHeight ?? 768}" /></picture>`;
  }
  const galleryLinks = PUBLIC_PROBLEM_PREVIEWS.map((preview) => {
    const image = preview.itemId === galleryLead?.itemId ? galleryLeadMarkup : '';
    return `<li><a href="${publicMemoryRoomPath(preview.itemId)}">${image}${escapeHtml(preview.title)}</a> <span>${escapeHtml(preview.pattern)}</span></li>`;
  }).join('');
  // The count-free promise, not the live page's catalog-counted lede: static
  // HTML carries no library or free-set number (staticCopyCounts.test.ts).
  shells[problemsRoute.path] = shellFromSeo(
    problemHubSeo,
    `<section class="seo-prerender"><p class="seo-prerender__eyebrow">${escapeHtml(PUBLIC_PROBLEMS_HUB_EYEBROW)}</p><h1>${escapeHtml(PUBLIC_PROBLEMS_HUB_H1)}</h1><p>${escapeHtml(FREE_PROBLEMS_PROMISE)}</p><p>${escapeHtml(PUBLIC_PROBLEMS_HUB_TOUR)}</p><ol>${galleryLinks}</ol><p><a href="/learn/memory-language">${escapeHtml(PUBLIC_PROBLEMS_HUB_LANGUAGE_CTA)}</a></p></section>`,
  );

  for (const preview of PUBLIC_PROBLEM_PREVIEWS) {
    const seo = buildPublicProblemsSeo({
      origin,
      route: problemsRoute,
      previews: PUBLIC_PROBLEM_PREVIEWS,
      preview,
    });
    const related = preview.relatedItemIds.flatMap((itemId) => {
      const item = PUBLIC_PROBLEM_PREVIEWS.find((candidate) => candidate.itemId === itemId);
      return item ? [item] : [];
    });
    const header = `<nav aria-label="Breadcrumb"><a href="/learn/problems">${escapeHtml(MEMORY_GALLERY_LABEL)}</a> / ${escapeHtml(preview.title)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(preview.difficulty)} · ${escapeHtml(preview.pattern)}</p><h1>${escapeHtml(preview.title)}</h1><p>${escapeHtml(preview.summary)}</p>`;
    const relatedList = `<ul>${related.map((item) => `<li><a href="${publicMemoryRoomPath(item.itemId)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul>`;
    const room = preview.room;
    if (!room) {
      // A Pro plan step's teaser: no room image, caption or cue in the shell.
      shells[publicProblemPath(preview.itemId)] = shellFromSeo(
        seo,
        `<article class="seo-prerender">${header}<p>This memory room is part of Pro.</p><section><h2>Retrieval check</h2><p>${escapeHtml(preview.recall.prompt)}</p></section><h2>Related rooms</h2>${relatedList}</article>`,
      );
      continue;
    }
    const roomImageUrl = publicProblemRoomImageUrl(preview.itemId, room.imageUrl);
    const roomImageSrcSet = publicProblemRoomImageSrcSet(preview.itemId, room.imageUrl);
    const mobileImageUrl = roomImageUrl.replace(/\.webp$/i, '.w800.webp');
    const mobileAvifUrl = mobileImageUrl.replace(/\.webp$/i, '.avif');
    if (
      !roomImageSrcSet ||
      !existsSync(join(publicDir, mobileImageUrl.slice(1))) ||
      !existsSync(join(publicDir, mobileAvifUrl.slice(1)))
    ) {
      throw new Error(`Missing responsive public room image for ${preview.itemId}`);
    }
    shells[publicProblemPath(preview.itemId)] = {
      ...shellFromSeo(
        seo,
        `<article class="seo-prerender">${header}<figure><picture><source media="(max-width: 540px)" srcset="${escapeHtml(mobileAvifUrl)}" type="image/avif" /><img src="${escapeHtml(roomImageUrl)}" srcset="${escapeHtml(roomImageSrcSet)}" sizes="${escapeHtml(PUBLIC_PROBLEM_ROOM_IMAGE_SIZES)}" fetchpriority="high" alt="${escapeHtml(room.imageAlt)}" width="${room.imageWidth ?? 1672}" height="${room.imageHeight ?? 941}" /></picture><figcaption><strong>${escapeHtml(room.caption)}</strong> — ${escapeHtml(room.cue)}</figcaption></figure><section><h2>Retrieval check</h2><p>${escapeHtml(preview.recall.prompt)}</p></section><h2>Related free rooms</h2>${relatedList}</article>`,
        {
          width: room.imageWidth ?? 1672,
          height: room.imageHeight ?? 941,
        },
      ),
      imageSrcSet: roomImageSrcSet,
      imageSizes: PUBLIC_PROBLEM_ROOM_IMAGE_SIZES,
    };
  }

  const memoryHubSeo = buildMemoryLanguageSeo({
    origin,
    route: memoryRoute,
    chapters: MEMORY_LANGUAGE_CHAPTERS,
  });
  shells[memoryRoute.path] = shellFromSeo(
    memoryHubSeo,
    `<section class="seo-prerender"><p class="seo-prerender__eyebrow">${escapeHtml(MEMORY_LANGUAGE_HUB_EYEBROW)}</p><h1>${escapeHtml(MEMORY_LANGUAGE_HUB_H1)}</h1><p>${escapeHtml(MEMORY_LANGUAGE_HUB_LEDE)}</p><ol>${MEMORY_LANGUAGE_CHAPTERS.map((chapter) => `<li><a href="${memoryLanguageChapterPath(chapter.id)}">${escapeHtml(chapter.title)}</a> <span>${escapeHtml(chapter.summary)}</span></li>`).join('')}</ol><p><a href="/learn/problems">Walk a free problem room</a></p></section>`,
  );

  for (const chapter of MEMORY_LANGUAGE_CHAPTERS) {
    const firstQuestion = chapter.lead;
    const imageWidth = firstQuestion?.imageWidth ?? 1376;
    const imageHeight = firstQuestion?.imageHeight ?? 768;
    const imageSrcSet = firstQuestion ? quizImageSrcSet(firstQuestion) : undefined;
    const seo = buildMemoryLanguageSeo({
      origin,
      route: memoryRoute,
      chapters: MEMORY_LANGUAGE_CHAPTERS,
      chapter,
    });
    shells[memoryLanguageChapterPath(chapter.id)] = {
      ...shellFromSeo(
        seo,
        `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/learn/memory-language">Memory language</a> / ${escapeHtml(chapter.title)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(chapter.eyebrow)}</p><h1>${escapeHtml(chapter.title)}</h1><p>${escapeHtml(chapter.summary)}</p>${firstQuestion ? `<img src="${escapeHtml(firstQuestion.imagePath)}"${imageSrcSet ? ` srcset="${escapeHtml(imageSrcSet)}" sizes="${escapeHtml(QUIZ_IMAGE_SIZES)}"` : ''} fetchpriority="high" alt="${escapeHtml(firstQuestion.imageAlt)}" width="${imageWidth}" height="${imageHeight}" />` : ''}<h2>Picture path</h2><ol>${chapter.questions.map((question) => `<li><strong>${escapeHtml(question.prompt)}</strong><span>${escapeHtml(question.hint)}</span></li>`).join('')}</ol></article>`,
        { width: imageWidth, height: imageHeight },
      ),
      ...(imageSrcSet ? { imageSrcSet, imageSizes: QUIZ_IMAGE_SIZES } : {}),
    };
  }

  for (const guide of GUIDES) {
    const route = seoRoute(guide.seoKey);
    const sections = guide.sections
      .map(
        (section) =>
          `<section><h2>${escapeHtml(section.heading)}</h2>${section.paragraphs
            .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
            .join('')}</section>`,
      )
      .join('');
    const related = guide.related
      .map((item) => `<li><a href="${seoRoute(item.key).path}">${escapeHtml(item.label)}</a></li>`)
      .join('');
    shells[route.path] = {
      title: route.title,
      description: route.description,
      canonical: absoluteUrl(origin, route.path),
      type: 'article',
      jsonLd: JSON.stringify(
        seoGraph(origin, [
          webPageNode(origin, {
            path: route.path,
            name: route.title,
            description: route.description,
            breadcrumb: [{ name: guide.h1, path: route.path }],
          }),
          breadcrumbNode(origin, route.path, [{ name: guide.h1, path: route.path }]),
        ]),
      ),
      html: `<article class="seo-prerender"><p class="seo-prerender__eyebrow">${escapeHtml(guide.eyebrow)}</p><h1>${escapeHtml(guide.h1)}</h1><p>${escapeHtml(guide.lede)}</p>${sections}${related ? `<nav aria-label="Related guides"><ul>${related}</ul></nav>` : ''}<p><a href="${GUIDE_FIRST_ROOM_HREF}">${escapeHtml(guide.ctaLabel)}</a></p></article>`,
    };
  }

  cmsPageShells(shells);
  aboutShell(shells);
  routeTableShells(shells);
  if (isRouteShipped(seoRoute('learn-articles'))) await articleShells(shells);
  statementShells(shells);

  // Every advertised URL answers with its own head and body, or the build fails.
  const missing = ALL_INDEXABLE_ROUTES.map((route) => route.path).filter(
    (path) => path !== '/' && !shells[path],
  );
  if (missing.length) {
    throw new Error(`Sitemap URLs without a crawler shell: ${missing.join(', ')}`);
  }
  const headOnly: Record<string, HeadOnlyShell> = {};
  for (const [path, title] of Object.entries(NOINDEX_SHELL_TITLES)) {
    if (shells[path]) throw new Error(`${path} is both indexable and a noindex head-only shell`);
    headOnly[path] = { title, robots: 'noindex,nofollow' };
  }
  return { ...shells, ...headOnly };
}

/**
 * Permanent path moves the production server answers with a 301
 * (`scripts/production-server/redirects.mjs`): a re-slugged problem's old
 * item-id URL → its slug URL. A move must land on a page this build serves.
 */
function seoRedirects(shells: Readonly<Record<string, unknown>>): Record<string, string> {
  const redirects = publicProblemRedirects();
  for (const [from, to] of Object.entries(redirects)) {
    if (shells[from])
      throw new Error(`${from} redirects to ${to} but still has a shell of its own`);
    if (!shells[to]) throw new Error(`${from} redirects to ${to}, which has no crawler shell`);
  }
  return redirects;
}

async function emitSeoAssets(): Promise<void> {
  const seoRouteShells = await buildSeoRouteShells();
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

  const targets: [string, string][] = [
    [join(publicDir, 'robots.txt'), buildRobotsTxt(origin)],
    [
      join(publicDir, 'sitemap.xml'),
      // No `lastmod`: without real per-page change tracking, a build-date stamp on
      // every URL is a lie crawlers learn to discount.
      buildSitemapXml(origin, { routes: ALL_INDEXABLE_ROUTES }),
    ],
    [join(publicDir, 'llms.txt'), buildLlmsTxt(origin, LLMS_ROUTES)],
    [join(publicDir, 'llms-full.txt'), buildLlmsFullTxt(origin, llmsContent, ALL_INDEXABLE_ROUTES)],
    [join(publicDir, 'seo-route-shells.json'), `${JSON.stringify(seoRouteShells, null, 2)}\n`],
    [
      join(publicDir, 'seo-redirects.json'),
      `${JSON.stringify(seoRedirects(seoRouteShells), null, 2)}\n`,
    ],
    [statementMetadataPath, statementMetadata],
    ...metadataShardFiles,
    [join(statementMetadataShardsDir, 'index.ts'), metadataShardIndex],
    [previewSnapshotPath, previewSnapshot],
  ];

  const { check } = parseArgs(process.argv.slice(2), ['--check']);
  const urlCount = ALL_INDEXABLE_ROUTES.length;

  emit(targets, {
    check,
    // Every target is a direct child of public/, so the basename plus that one
    // prefix is the path an operator has to go and look at.
    staleMessage: (label) =>
      `✗ ${label === 'publicProblemStatementMetadata.ts' || label === 'publicProblemPreviews.ts' ? 'src/content/_generated' : /^(?:shard\d+|index)\.ts$/.test(label) ? 'src/content/_generated/publicProblemStatementMetadataShards' : 'public'}/${label} is out of date — run \`npm run build-seo-assets\`.`,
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
