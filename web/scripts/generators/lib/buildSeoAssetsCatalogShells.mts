/**
 * Catalog, hub, public-problem, memory-language, mind-map, and statement
 * crawler shells used by `build-seo-assets.mts`.
 */
import type { Catalog } from '@/content/catalog';
import type { PublicProblemPreview } from '@/content/publicProblemPreviewContract';
import {
  publicProblemRoomImageSrcSet,
  publicProblemRoomImageUrl,
} from '@/content/publicProblemPreviewAssets';
import {
  PUBLIC_PROBLEM_GALLERY_AVIF_MEDIA,
  PUBLIC_PROBLEM_GALLERY_IMAGE_SIZES,
  publicProblemGalleryAvif,
} from '@/content/publicProblemGalleryLayout';
import { publicProblemSlug } from '@/content/publicProblemSlugs';
import { MEMORY_LANGUAGE_CHAPTERS } from '@/content/_generated/memoryLanguageChapters';
import type { Course } from '@/content/types';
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
  FREE_PROBLEMS_PROMISE,
  MEMORY_HOUSE_PROMISE,
  SEO_ROUTES,
  isRouteShipped,
  pageTitle,
  seoRoute,
  definedTermSetNode,
  itemListNode,
  learningResourceNode,
  webPageNode,
  breadcrumbNode,
  NOINDEX_SHELL_TITLES,
  type JsonLdNode,
  type SeoRoute,
} from '@/lib/seo';
import { PALACES as STUDIO_3D_PALACES } from '@linearbits/rooms-3d/rooms';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import { DOJO_HUB_LABEL } from '@/lib/seo/site';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { DOJO_TAB_SEO, buildDojoSeo } from '@/surfaces/learning/dojo/dojoSeo';
import { buildLearnMapSeo } from '@/surfaces/learning/learn/map/learnMapSeo';
import {
  CODE_TO_PATTERN_PATH,
  buildCodeToPatternSeo,
} from '@/surfaces/learning/learn/memory/codeToPatternSeo';
import {
  MEMORY_WORLDS_HUB_PATH,
  buildMemoryWorldsSeo,
  memoryWorldPath,
} from '@/surfaces/learning/learn/memory/memoryWorldsSeo';
import { PATTERN_VERSE_CHARACTERS } from '@/surfaces/learning/learn/pattern-verse/patternVerseCharacters';
import { ALL_PEGS } from '@/surfaces/learning/learn/memory-alphabet/pegs';
import { ALL_ARTICLES } from '@/surfaces/learning/article-studio/catalog';
import {
  buildMindMapsSeo,
  MIND_MAPS_HUB_PATH,
  mindMapPath,
} from '@/surfaces/learning/learn/mind-maps/mindMapsSeo';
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

/** Unused per-route H1 override map kept empty for shared shell builder. */
const ROUTE_H1: Partial<Record<SeoRoute['key'], string>> = {};

export type TrackCourseEntry = Readonly<{
  course: Course;
  topics: readonly Course[];
}>;

type BuildSeoRouteShellsContext = Readonly<{
  origin: string;
  publicDir: string;
  indexHtmlPath: string;
  migrationsDir: string;
  learnerCatalog: Catalog;
  trackCourses: readonly TrackCourseEntry[];
  publicProblemPreviews: readonly PublicProblemPreview[];
  statementRoutes: readonly SeoRoute[];
  allIndexableRoutes: readonly SeoRoute[];
  standaloneHtmlPaths?: readonly string[];
}>;

function buildRouteBlocks(): Partial<Record<SeoRoute['key'], () => readonly ShellBlock[]>> {
  return {
    pricing: () => [
      {
        heading: 'Start free',
        items: [
          { label: 'Explore Memory Rooms', href: '/learn/memory/rooms' },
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
  roomPreviewIds: ReadonlySet<string>,
  shells: Record<string, SeoRouteShell>,
): void {
  const route = seoRoute('learn-map');
  if (!isRouteShipped(route)) return;
  const courses = ctx.learnerCatalog.courses;
  const atlas = buildLearnMapSeo({ origin: ctx.origin, route, courses, course: undefined });
  const trackLinks = ctx.trackCourses.length
    ? `<section><h2>Tracks</h2><ul>${ctx.trackCourses
        .map(
          ({ course }) =>
            `<li><a href="${route.path}/${course.id}">${escapeHtml(course.title)}</a>${course.summary ? ` — ${escapeHtml(course.summary)}` : ''}</li>`,
        )
        .join('')}</ul></section>`
    : '';
  shells[route.path] = shellFromSeo(
    ctx.origin,
    atlas,
    `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / Course map</nav><h1>Course map</h1><p>${escapeHtml(route.description)}</p><p>${escapeHtml(route.summary)}</p>${trackLinks}<section><h2>All courses</h2><ol>${courses
      .map(
        (course) =>
          `<li><a href="${route.path}/${course.id}">${escapeHtml(course.title)}</a>${course.summary ? ` — ${escapeHtml(course.summary)}` : ''}</li>`,
      )
      .join('')}</ol></section>${siteNavHtml(route.path)}</article>`,
  );
  for (const { course, topics } of ctx.trackCourses) {
    const seo = buildLearnMapSeo({ origin: ctx.origin, route, courses, course });
    const topicList = topics
      .map(
        (topic) =>
          `<li><a href="${route.path}/${topic.id}">${escapeHtml(topic.title)}</a>${topic.summary ? ` — ${escapeHtml(topic.summary)}` : ''}</li>`,
      )
      .join('');
    shells[`${route.path}/${course.id}`] = shellFromSeo(
      ctx.origin,
      seo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${route.path}">Course map</a> / ${escapeHtml(course.title)}</nav><h1>${escapeHtml(course.title)}</h1><p>${escapeHtml(course.summary ?? `${course.title} — interview problems and the patterns behind them.`)}</p><section><h2>Topics in ${escapeHtml(course.title)}</h2><ol>${topicList}</ol></section>${siteNavHtml(route.path)}</article>`,
    );
  }
  for (const course of courses) {
    const seo = buildLearnMapSeo({ origin: ctx.origin, route, courses, course });
    const topics = course.topics
      .map((topic) => {
        const problems = topic.items.filter((item) => item.kind === 'problem');
        const list = problems.length
          ? `<ul>${problems
              .map((item) => {
                const href = roomPreviewIds.has(item.id)
                  ? `/learn/memory/rooms#p/${encodeURIComponent(item.id)}`
                  : `/learn/studio?item=${encodeURIComponent(item.id)}&focus=problem`;
                const name = `<a href="${href}">${escapeHtml(item.title)}</a>`;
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
  const route = seoRoute('learn-memory');
  if (!isRouteShipped(route)) return;
  const pages = [
    ...MIND_MAP_ATLAS_TABS.map((tab) => ({ tab, hub: false })),
    ...MIND_MAP_ATLAS_TABS.filter((tab) => tab.id === DEFAULT_MIND_MAP_ATLAS_TAB_ID).map((tab) => ({
      tab,
      hub: true,
    })),
  ];
  const pegSetNode = definedTermSetNode(
    origin,
    `${MIND_MAPS_HUB_PATH}?view=alphabet`,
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
  );
  for (const { tab, hub } of pages) {
    const seo = buildMindMapsSeo({ origin, route, tab, hub });
    const path = hub ? MIND_MAPS_HUB_PATH : mindMapPath(route, tab.id);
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
    const pegListHtml = hub
      ? `<section><h2>Memory Alphabet pegs</h2><p>Default visual pegs for digits 0–9 and letters A–Z used to encode complexity and ordered steps.</p><ul>${ALL_PEGS.flatMap(
          (peg) => {
            const option = peg.options[0];
            return option
              ? [
                  `<li><strong>${escapeHtml(peg.symbol)} (${escapeHtml(peg.label)})</strong> — ${escapeHtml(option.name)}: ${escapeHtml(option.why)}</li>`,
                ]
              : [];
          },
        ).join('')}</ul></section>`
      : '';
    shells[path] = shellFromSeo(
      origin,
      {
        ...seo,
        structuredData: [...(seo.structuredData ?? []), ...(hub ? [pegSetNode] : [])],
      },
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${route.path}">Memory system</a> / ${hub ? 'Mind maps &amp; Memory alphabet' : `<a href="${MIND_MAPS_HUB_PATH}">Mind maps</a> / ${escapeHtml(tab.title)}`}</nav><h1>${hub ? 'Mind maps &amp; Memory alphabet' : `${escapeHtml(tab.title)} mind map`}</h1><p>${escapeHtml(tab.summary)}</p><p><strong>Core idea:</strong> ${escapeHtml(tab.core)}</p><p><strong>Mnemonic:</strong> ${escapeHtml(tab.mnemonic)} · <strong>Cost:</strong> ${escapeHtml(tab.cost)}</p>${branches}${pegListHtml}${others}${siteNavHtml(path)}</article>`,
    );
  }
}

function routeTableShells(
  ctx: BuildSeoRouteShellsContext,
  roomPreviewIds: ReadonlySet<string>,
  shells: Record<string, SeoRouteShell>,
): void {
  const routeBlocks = buildRouteBlocks();
  const routeExtraNodes = buildRouteExtraNodes(ctx.origin);
  for (const route of SEO_ROUTES) {
    if (route.key === 'home') continue;
    if (route.key === 'learn-landing') {
      shells[route.path] = learnLandingShell(ctx.origin, ctx.indexHtmlPath, route);
    } else if (route.key === 'learn-map') {
      learnMapShells(ctx, roomPreviewIds, shells);
    } else if (!shells[route.path]) {
      shells[route.path] = routeRowShell(
        ctx.origin,
        route,
        routeBlocks[route.key]?.() ?? [],
        ROUTE_H1[route.key],
        routeExtraNodes[route.key]?.(),
      );
    }
  }
}

export async function buildSeoRouteShells(
  ctx: BuildSeoRouteShellsContext,
): Promise<Readonly<Record<string, SeoRouteShell | HeadOnlyShell>>> {
  const shells: Record<string, SeoRouteShell> = {};
  const { origin, publicProblemPreviews } = ctx;
  const memoryRoute = seoRoute('learn-memory');
  const roomPreviewIds = new Set(publicProblemPreviews.map((preview) => preview.itemId));

  const castList = PATTERN_VERSE_CHARACTERS.map(
    (character) =>
      `<li><strong>${escapeHtml(character.name)}</strong> (${escapeHtml(character.room.pattern)}) — ${escapeHtml(character.description)}</li>`,
  ).join('');
  const memoryHubSeo = buildMemoryLanguageSeo({
    origin,
    route: memoryRoute,
    chapters: MEMORY_LANGUAGE_CHAPTERS,
  });
  shells[memoryRoute.path] = shellFromSeo(
    origin,
    memoryHubSeo,
    `<section class="seo-prerender"><p class="seo-prerender__eyebrow">${escapeHtml(MEMORY_LANGUAGE_HUB_EYEBROW)}</p><h1>${escapeHtml(MEMORY_LANGUAGE_HUB_H1)}</h1><p>${escapeHtml(MEMORY_LANGUAGE_HUB_LEDE)}</p><h2>Memory Language Chapters</h2><ol>${MEMORY_LANGUAGE_CHAPTERS.map((chapter) => `<li><a href="${memoryLanguageChapterPath(chapter.id)}">${escapeHtml(chapter.title)}</a> <span>${escapeHtml(chapter.summary)}</span></li>`).join('')}</ol><h2>City Cast</h2><ul>${castList}</ul><p><a href="/learn/memory/rooms">Walk Memory Rooms &amp; Scenes</a> · <a href="/learn/memory/worlds">Explore 2D/3D Worlds</a> · <a href="/learn/memory/recall">Open Mind Maps &amp; Alphabet</a> · <a href="/learn/memory/code-to-pattern">Code to Pattern</a></p></section>`,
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
        `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${memoryRoute.path}">Memory system</a> / ${escapeHtml(chapter.title)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(chapter.eyebrow)}</p><h1>${escapeHtml(chapter.title)}</h1><p>${escapeHtml(chapter.summary)}</p>${firstQuestion ? `<img src="${escapeHtml(firstQuestion.imagePath)}"${imageSrcSet ? ` srcset="${escapeHtml(imageSrcSet)}" sizes="${escapeHtml(QUIZ_IMAGE_SIZES)}"` : ''} fetchpriority="high" alt="${escapeHtml(firstQuestion.imageAlt)}" width="${imageWidth}" height="${imageHeight}" />` : ''}<h2>Picture path</h2><ol>${chapter.questions.map((question) => `<li><strong>${escapeHtml(question.prompt)}</strong><span>${escapeHtml(question.hint)}</span></li>`).join('')}</ol></article>`,
        { width: imageWidth, height: imageHeight },
      ),
      ...(imageSrcSet ? { imageSrcSet, imageSizes: QUIZ_IMAGE_SIZES } : {}),
    };
  }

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
  const roomLinks = publicProblemPreviews
    .map((preview) => {
      const slug = publicProblemSlug(preview.itemId);
      const image = preview.itemId === galleryLead?.itemId ? galleryLeadMarkup : '';
      return `<li><a href="/learn/memory/rooms#p/${encodeURIComponent(slug)}">${image}${escapeHtml(preview.title)}</a> <span>${escapeHtml(preview.pattern)}</span></li>`;
    })
    .join('');
  shells['/learn/memory/rooms'] = shellFromSeo(
    origin,
    {
      title: pageTitle('Memory House & Scenes'),
      description: MEMORY_HOUSE_PROMISE,
      path: '/learn/memory/rooms',
      robots: 'index,follow',
      structuredData: [
        webPageNode(origin, {
          path: '/learn/memory/rooms',
          name: pageTitle('Memory House & Scenes'),
          description: MEMORY_HOUSE_PROMISE,
          breadcrumb: [
            { name: 'Memory system', path: '/learn/memory' },
            { name: 'Rooms & Scenes', path: '/learn/memory/rooms' },
          ],
        }),
        breadcrumbNode(origin, '/learn/memory/rooms', [
          { name: 'Memory system', path: '/learn/memory' },
          { name: 'Rooms & Scenes', path: '/learn/memory/rooms' },
        ]),
        learningResourceNode(origin, {
          path: '/learn/memory/rooms',
          name: 'Memory House & Scenes',
          description: MEMORY_HOUSE_PROMISE,
          teaches:
            'Using rooms and scenes to remember algorithm steps and their time and space complexity',
          accessibleForFree: true,
        }),
      ],
    },
    `<section class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${memoryRoute.path}">Memory system</a> / Rooms &amp; Scenes</nav><h1>Memory House &amp; Scenes</h1><p>${escapeHtml(MEMORY_HOUSE_PROMISE)}</p><p>${escapeHtml(FREE_PROBLEMS_PROMISE)}</p><ol>${roomLinks}</ol></section>`,
  );

  const worldsHubSeo = buildMemoryWorldsSeo({
    origin,
    route: memoryRoute,
    palaces: STUDIO_3D_PALACES,
  });
  const worldCardsHtml = STUDIO_3D_PALACES.map(
    (palace) =>
      `<li><a href="${memoryWorldPath(palace.id)}">${escapeHtml(palace.name)}</a> — ${escapeHtml(palace.tagline)}. ${escapeHtml(palace.description)} (${palace.rooms.length} rooms)</li>`,
  ).join('');
  shells[MEMORY_WORLDS_HUB_PATH] = shellFromSeo(
    origin,
    worldsHubSeo,
    `<section class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${memoryRoute.path}">Memory system</a> / 2D &amp; 3D Worlds</nav><h1>2D Palaces &amp; 3D Worlds</h1><p>${escapeHtml(worldsHubSeo.description ?? '')}</p><h2>Walkable 3D worlds</h2><ul>${worldCardsHtml}</ul><p><a href="/learn/memory/worlds?kind=2d">Explore 2D Walkable Memory Palaces</a> · <a href="/learn/memory/rooms">Walk Memory House &amp; Scenes</a></p>${siteNavHtml(MEMORY_WORLDS_HUB_PATH)}</section>`,
  );
  for (const palace of STUDIO_3D_PALACES) {
    const worldPath = memoryWorldPath(palace.id);
    const worldSeo = buildMemoryWorldsSeo({
      origin,
      route: memoryRoute,
      palaces: STUDIO_3D_PALACES,
      worldId: palace.id,
    });
    const roomItems = palace.rooms
      .map(
        (room) =>
          `<li><strong>${escapeHtml(room.title)}</strong> (${escapeHtml(room.floor)} · ${escapeHtml(room.room)}) — ${escapeHtml(room.useWhen)} Complexity: ${escapeHtml(room.complexity)}.</li>`,
      )
      .join('');
    const otherWorlds = STUDIO_3D_PALACES.filter((entry) => entry.id !== palace.id)
      .map(
        (entry) =>
          `<li><a href="${memoryWorldPath(entry.id)}">${escapeHtml(entry.name)}</a> — ${escapeHtml(entry.tagline)}</li>`,
      )
      .join('');
    shells[worldPath] = shellFromSeo(
      origin,
      worldSeo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${memoryRoute.path}">Memory system</a> / <a href="${MEMORY_WORLDS_HUB_PATH}">2D &amp; 3D Worlds</a> / ${escapeHtml(palace.name)}</nav><p class="seo-prerender__eyebrow">${escapeHtml(palace.tagline)}</p><h1>${escapeHtml(palace.name)}</h1><p>${escapeHtml(palace.description)}</p><section><h2>Rooms in ${escapeHtml(palace.name)}</h2><ol>${roomItems}</ol></section><section><h2>Other worlds</h2><ul>${otherWorlds}</ul></section>${siteNavHtml(worldPath)}</article>`,
    );
  }

  const codeToPatternSeo = buildCodeToPatternSeo({ origin, route: memoryRoute });
  shells[CODE_TO_PATTERN_PATH] = shellFromSeo(
    origin,
    codeToPatternSeo,
    `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${memoryRoute.path}">Memory system</a> / Code to Pattern</nav><h1>Code to Pattern</h1><p>${escapeHtml(codeToPatternSeo.description ?? '')}</p><section><h2>How it works</h2><ul><li>Paste a JavaScript, Python, Go, or Java snippet up to 20,000 characters.</li><li>Inspect structural cues such as nested loops, recursion, monotonic stacks, sliding windows, and hash maps.</li><li>Jump straight to the matching <a href="/learn/memory/rooms">Memory Room</a> or <a href="/learn/map">Course map</a> topic to practice the pattern.</li></ul></section><section><h2>Common signals recognized</h2><ul><li>Two pointers and converging indices on sorted sequences.</li><li>Sliding windows expanding and shrinking over contiguous ranges.</li><li>Monotonic stacks resolving next greater or smaller elements.</li><li>Recursion, memoization, and dynamic programming transitions.</li></ul></section>${siteNavHtml(CODE_TO_PATTERN_PATH)}</article>`,
  );

  const dojoRoute = seoRoute('learn-dojo');
  if (isRouteShipped(dojoRoute)) {
    const duelMeta = DOJO_TAB_SEO.duel;
    const duelSeo = buildDojoSeo({
      origin,
      route: dojoRoute,
      tab: 'duel',
      games: DOJO_GAMES,
    });
    shells[duelMeta.path] = shellFromSeo(
      origin,
      duelSeo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${dojoRoute.path}">${escapeHtml(DOJO_HUB_LABEL)}</a> / ${escapeHtml(duelMeta.label)}</nav><h1>${escapeHtml(duelMeta.label)}</h1><p>${escapeHtml(duelMeta.description)}</p><section><h2>Patterns covered in 30-second rounds</h2><ul><li>Two Pointers — choose which boundary shrinks when the sorted sum misses the target.</li><li>Sliding Window — tighten the valid window to minimize length without breaking the invariant.</li><li>Monotonic Stack — pop resolved indices when a new value breaks ordering.</li><li>Binary Search — discard the half that cannot hold the target.</li><li>Prefix Sum — look up the exact prior sum difference in constant time.</li></ul></section><p><a href="${dojoRoute.path}">Explore all Game Dojos</a> · <a href="/learn/dojo/quiz">Take the Algorithm Recall Quiz</a> · <a href="/learn/memory/rooms">Walk Memory Rooms</a></p>${siteNavHtml(duelMeta.path)}</article>`,
    );

    const quizMeta = DOJO_TAB_SEO.quiz;
    const quizSeo = buildDojoSeo({
      origin,
      route: dojoRoute,
      tab: 'quiz',
      games: DOJO_GAMES,
    });
    shells[quizMeta.path] = shellFromSeo(
      origin,
      quizSeo,
      `<article class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${dojoRoute.path}">${escapeHtml(DOJO_HUB_LABEL)}</a> / ${escapeHtml(quizMeta.label)}</nav><h1>${escapeHtml(quizMeta.label)}</h1><p>${escapeHtml(quizMeta.description)}</p><section><h2>What the diagnostic checks</h2><ul><li>Whether you can pick the provably correct move instead of guessing from memorized code.</li><li>Which algorithm invariants break first under time pressure across two pointers, sliding windows, stacks, graphs, binary search, and dynamic programming.</li><li>Which BigO City Memory Room reinforces each missed cue so you can rebuild the pattern visually.</li></ul></section><p><a href="${dojoRoute.path}">Explore all Game Dojos</a> · <a href="/learn/dojo/duel">Try Dojo Duel</a> · <a href="/learn/memory/rooms">Walk Memory Rooms</a></p>${siteNavHtml(quizMeta.path)}</article>`,
    );
  }

  mindMapShells(origin, shells);
  cmsPageShells(origin, ctx.migrationsDir, shells);
  aboutShell(origin, shells);
  routeTableShells(ctx, roomPreviewIds, shells);
  if (isRouteShipped(seoRoute('learn-articles'))) await articleShells(origin, shells);

  // Every advertised URL answers with its own head and body, or the build fails.
  const standalone = new Set(ctx.standaloneHtmlPaths ?? []);
  const missing = ctx.allIndexableRoutes
    .map((route) => route.path)
    .filter((path) => path !== '/' && !standalone.has(path) && !shells[path]);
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
