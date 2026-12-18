/**
 * Catalog, hub, public-problem, memory-language, mind-map, and statement
 * crawler shells used by `build-seo-assets.mts`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalog } from '@/content/catalog';
import { staticCatalog } from '@/content/staticCatalog';
import type { PublicProblemPreview } from '@/content/publicProblemPreviewContract';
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
} from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';
import {
  MEMORY_GALLERY_LABEL,
  FREE_PROBLEMS_PROMISE,
  SEO_ROUTES,
  isRouteShipped,
  seoRoute,
  definedTermSetNode,
  itemListNode,
  learningResourceNode,
  NOINDEX_SHELL_TITLES,
  type JsonLdNode,
  type SeoRoute,
} from '@/lib/seo';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import { DOJO_HUB_LABEL } from '@/lib/seo/site';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { buildLearnMapSeo } from '@/surfaces/learning/learn/map/learnMapSeo';
import { PATTERN_VERSE_CHARACTERS } from '@/surfaces/learning/learn/pattern-verse/patternVerseCharacters';
import { ALL_PEGS } from '@/surfaces/learning/learn/memory-alphabet/pegs';
import { ALL_ARTICLES } from '@/surfaces/learning/article-studio/catalog';
import {
  SCENE_BOOK_PROBLEM_INDEX,
  SCENE_BOOK_TOPIC_BY_PROBLEM,
} from '@/surfaces/learning/learn/scenes/sceneBookIndex';
import { PUBLIC_STATEMENTS } from '../../lib/publicStatements.mts';
import {
  OG_PROBLEM_CARD_HEIGHT,
  OG_PROBLEM_CARD_WIDTH,
  ogProblemCardPath,
} from '../../lib/ogProblemCards.mts';
import { buildMindMapsSeo, mindMapPath } from '@/surfaces/learning/learn/mind-maps/mindMapsSeo';
import {
  DEFAULT_MIND_MAP_ATLAS_TAB_ID,
  MIND_MAP_ATLAS_TABS,
} from '@/surfaces/learning/learn/mind-maps/mindMapAtlasData';
import {
  aboutShell,
  articleShells,
  cmsPageShells,
  escapeHtml,
  learnLandingShell,
  routeRowShell,
  shellFromSeo,
  siteNavHtml,
  type HeadOnlyShell,
  type SeoRouteShell,
  type ShellBlock,
} from './buildSeoAssetsShellBase.mts';

/** The live pages' own H1s, where they differ from the route label. */
const ROUTE_H1: Partial<Record<SeoRoute['key'], string>> = {
  'learn-pattern-verse': 'Enter BigO City.',
};

/** Scene Book volumes are keyed by palace topic; `dp` is the one whose course id differs. */
const SCENE_TOPIC_COURSE: Readonly<Record<string, string>> = { dp: 'dynamic-programming' };

export type BuildSeoRouteShellsContext = Readonly<{
  origin: string;
  publicDir: string;
  indexHtmlPath: string;
  migrationsDir: string;
  learnerCatalog: Catalog;
  publicProblemPreviews: readonly PublicProblemPreview[];
  statementRoutes: readonly SeoRoute[];
  allIndexableRoutes: readonly SeoRoute[];
}>;

function buildRouteBlocks(
  learnerCatalog: Catalog,
): Partial<Record<SeoRoute['key'], () => readonly ShellBlock[]>> {
  return {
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
          { label: 'Explore Game Dojos', href: seoRoute('learn-dojo').path },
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
        heading: 'Practice coding patterns in Game Dojos',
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
}

function buildRouteExtraNodes(
  origin: string,
): Partial<Record<SeoRoute['key'], () => readonly JsonLdNode[]>> {
  return {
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
        teaches: 'How algorithms work and how to estimate their time and space complexity',
        accessibleForFree: true,
      }),
    ],
    'learn-memory-rooms': () => [
      learningResourceNode(origin, {
        path: seoRoute('learn-memory-rooms').path,
        name: 'Memory House',
        description: seoRoute('learn-memory-rooms').description,
        teaches: 'Using scenes to remember algorithm steps and their time and space complexity',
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
        name: DOJO_HUB_LABEL,
        description: seoRoute('learn-dojo').description,
        teaches: 'Recognizing coding patterns and choosing the next step under time pressure',
        accessibleForFree: true,
      }),
      itemListNode(
        origin,
        seoRoute('learn-dojo').path,
        DOJO_HUB_LABEL,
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
}

function learnMapShells(
  ctx: BuildSeoRouteShellsContext,
  publicProblemPaths: ReadonlySet<string>,
  shells: Record<string, SeoRouteShell>,
): void {
  const route = seoRoute('learn-map');
  if (!isRouteShipped(route)) return;
  // The full learner catalog, same as courseRoutes() — see item 13.
  const courses = ctx.learnerCatalog.courses;
  const atlas = buildLearnMapSeo({ origin: ctx.origin, route, courses, course: undefined });
  shells[route.path] = shellFromSeo(
    ctx.origin,
    atlas,
    `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / Course map</nav><h1>Course map</h1><p>${escapeHtml(route.description)}</p><p>${escapeHtml(route.summary)}</p><ol>${courses
      .map(
        (course) =>
          `<li><a href="${route.path}/${course.id}">${escapeHtml(course.title)}</a>${course.summary ? ` — ${escapeHtml(course.summary)}` : ''}</li>`,
      )
      .join('')}</ol>${siteNavHtml(route.path)}</article>`,
  );
  for (const course of courses) {
    const seo = buildLearnMapSeo({ origin: ctx.origin, route, courses, course });
    const topics = course.topics
      .map((topic) => {
        const problems = topic.items.filter((item) => item.kind === 'problem');
        const list = problems.length
          ? `<ul>${problems
              .map((item) => {
                const candidatePath = publicProblemPath(item.id);
                const href = publicProblemPaths.has(candidatePath) ? candidatePath : undefined;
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
      ctx.origin,
      seo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${route.path}">Course map</a> / ${escapeHtml(course.title)}</nav><h1>${escapeHtml(course.title)}</h1><p>${escapeHtml(course.summary ?? `${course.title} — interview problems and the patterns behind them.`)}</p>${topics}${siteNavHtml(route.path)}</article>`,
    );
  }
}

function mindMapShells(origin: string, shells: Record<string, SeoRouteShell>): void {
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
      origin,
      seo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${hub ? 'Mind maps' : `<a href="${route.path}">Mind maps</a> / ${escapeHtml(tab.title)}`}</nav>${hub ? `<p class="seo-prerender__eyebrow">${escapeHtml(route.description)}</p>` : ''}<h1>${escapeHtml(tab.title)} mind map</h1><p>${escapeHtml(tab.summary)}</p><p><strong>Core idea:</strong> ${escapeHtml(tab.core)}</p><p><strong>Mnemonic:</strong> ${escapeHtml(tab.mnemonic)} · <strong>Cost:</strong> ${escapeHtml(tab.cost)}</p>${branches}${others}${siteNavHtml(path)}</article>`,
    );
  }
}

function statementShells(
  ctx: BuildSeoRouteShellsContext,
  shells: Record<string, SeoRouteShell>,
): void {
  const route = seoRoute('learn-problems');
  const shipped = new Set(ctx.statementRoutes.map((row) => row.path));
  for (const { statement, brief } of PUBLIC_STATEMENTS) {
    const path = publicProblemPath(statement.itemId);
    if (!shipped.has(path)) continue;
    const seo = buildPublicStatementSeo({ origin: ctx.origin, route, statement });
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
    if (!existsSync(join(ctx.publicDir, decodeURIComponent(cardPath.slice(1))))) {
      throw new Error(
        `Missing social card for ${statement.itemId} — run \`npm run build:og-problem-images\``,
      );
    }
    shells[path] = shellFromSeo(
      ctx.origin,
      seo,
      `<article class="seo-prerender">${crumbs}${meta.length ? `<p class="seo-prerender__eyebrow">${meta.join(' · ')}</p>` : ''}<h1>${escapeHtml(statement.title)}</h1><p>${escapeHtml(statement.statement)}</p>${examples}<section><h2>Rebuild it in the studio</h2><p>${escapeHtml(route.description)}</p>${course?.path ? `<p><a href="${course.path}">More ${escapeHtml(course.title)} problems</a></p>` : ''}</section>${siteNavHtml(path)}</article>`,
      { width: OG_PROBLEM_CARD_WIDTH, height: OG_PROBLEM_CARD_HEIGHT },
    );
  }
}

/**
 * Shells for the table rows without a bespoke builder above. Keys already
 * present (guides, problems, memory language) are left alone.
 */
function routeTableShells(
  ctx: BuildSeoRouteShellsContext,
  publicProblemPaths: ReadonlySet<string>,
  shells: Record<string, SeoRouteShell>,
): void {
  const routeBlocks = buildRouteBlocks(ctx.learnerCatalog);
  const routeExtraNodes = buildRouteExtraNodes(ctx.origin);
  for (const route of SEO_ROUTES) {
    if (shells[route.path]) continue;
    // index.html is the site root's shell: its static head and hand-mirrored
    // platform hero are what a crawler reads at '/', so it stays verbatim.
    if (route.key === 'home') continue;
    if (route.key === 'learn-landing')
      shells[route.path] = learnLandingShell(ctx.origin, ctx.indexHtmlPath, route);
    else if (route.key === 'learn-map') learnMapShells(ctx, publicProblemPaths, shells);
    else if (route.key === 'learn-mind-maps') mindMapShells(ctx.origin, shells);
    else
      shells[route.path] = routeRowShell(
        ctx.origin,
        route,
        routeBlocks[route.key]?.() ?? [],
        ROUTE_H1[route.key],
        routeExtraNodes[route.key]?.(),
      );
  }
}

export async function buildSeoRouteShells(
  ctx: BuildSeoRouteShellsContext,
): Promise<Readonly<Record<string, SeoRouteShell | HeadOnlyShell>>> {
  const shells: Record<string, SeoRouteShell> = {};
  const { origin, publicDir, publicProblemPreviews } = ctx;
  const problemsRoute = seoRoute('learn-problems');
  const memoryRoute = seoRoute('learn-memory-language');

  const publicProblemPaths: ReadonlySet<string> = new Set([
    ...publicProblemPreviews.map((preview) => publicProblemPath(preview.itemId)),
    ...ctx.statementRoutes.map((route) => route.path),
  ]);

  const problemHubSeo = buildPublicProblemsSeo({
    origin,
    route: problemsRoute,
    previews: publicProblemPreviews,
  });
  const galleryLead = publicProblemPreviews.find((preview) => !preview.locked && preview.room);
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
  const galleryLinks = publicProblemPreviews
    .map((preview) => {
      const image = preview.itemId === galleryLead?.itemId ? galleryLeadMarkup : '';
      return `<li><a href="${publicMemoryRoomPath(preview.itemId)}">${image}${escapeHtml(preview.title)}</a> <span>${escapeHtml(preview.pattern)}</span></li>`;
    })
    .join('');
  // The count-free promise, not the live page's catalog-counted lede: static
  // HTML carries no library or free-set number (staticCopyCounts.test.ts).
  shells[problemsRoute.path] = shellFromSeo(
    origin,
    problemHubSeo,
    `<section class="seo-prerender"><p class="seo-prerender__eyebrow">${escapeHtml(PUBLIC_PROBLEMS_HUB_EYEBROW)}</p><h1>${escapeHtml(PUBLIC_PROBLEMS_HUB_H1)}</h1><p>${escapeHtml(FREE_PROBLEMS_PROMISE)}</p><p>${escapeHtml(PUBLIC_PROBLEMS_HUB_TOUR)}</p><ol>${galleryLinks}</ol><p><a href="/learn/memory-language">${escapeHtml(PUBLIC_PROBLEMS_HUB_LANGUAGE_CTA)}</a></p></section>`,
  );

  for (const preview of publicProblemPreviews) {
    const seo = buildPublicProblemsSeo({
      origin,
      route: problemsRoute,
      previews: publicProblemPreviews,
      preview,
    });
    const related = preview.relatedItemIds.flatMap((itemId) => {
      const item = publicProblemPreviews.find((candidate) => candidate.itemId === itemId);
      return item ? [item] : [];
    });
    const header = `<nav aria-label="Breadcrumb"><a href="/learn/problems">${escapeHtml(MEMORY_GALLERY_LABEL)}</a> / ${escapeHtml(preview.title)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(preview.difficulty)} · ${escapeHtml(preview.pattern)}</p><h1>${escapeHtml(preview.title)}</h1><p>${escapeHtml(preview.summary)}</p>`;
    const relatedList = `<ul>${related.map((item) => `<li><a href="${publicMemoryRoomPath(item.itemId)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul>`;
    const room = preview.room;
    if (!room) {
      // A Pro plan step's teaser: no room image, caption or cue in the shell.
      shells[publicProblemPath(preview.itemId)] = shellFromSeo(
        origin,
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
        origin,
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
    origin,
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
        origin,
        seo,
        `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/learn/memory-language">Memory language</a> / ${escapeHtml(chapter.title)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(chapter.eyebrow)}</p><h1>${escapeHtml(chapter.title)}</h1><p>${escapeHtml(chapter.summary)}</p>${firstQuestion ? `<img src="${escapeHtml(firstQuestion.imagePath)}"${imageSrcSet ? ` srcset="${escapeHtml(imageSrcSet)}" sizes="${escapeHtml(QUIZ_IMAGE_SIZES)}"` : ''} fetchpriority="high" alt="${escapeHtml(firstQuestion.imageAlt)}" width="${imageWidth}" height="${imageHeight}" />` : ''}<h2>Picture path</h2><ol>${chapter.questions.map((question) => `<li><strong>${escapeHtml(question.prompt)}</strong><span>${escapeHtml(question.hint)}</span></li>`).join('')}</ol></article>`,
        { width: imageWidth, height: imageHeight },
      ),
      ...(imageSrcSet ? { imageSrcSet, imageSizes: QUIZ_IMAGE_SIZES } : {}),
    };
  }

  cmsPageShells(origin, ctx.migrationsDir, shells);
  aboutShell(origin, shells);
  routeTableShells(ctx, publicProblemPaths, shells);
  if (isRouteShipped(seoRoute('learn-articles'))) await articleShells(origin, shells);
  statementShells(ctx, shells);

  // Every advertised URL answers with its own head and body, or the build fails.
  const missing = ctx.allIndexableRoutes
    .map((route) => route.path)
    .filter((path) => path !== '/' && !shells[path]);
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
