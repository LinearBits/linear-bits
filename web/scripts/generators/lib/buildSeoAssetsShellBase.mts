/**
 * Core crawler-shell HTML/JSON-LD builders and editorial/CMS/about/landing
 * shell generators used by `build-seo-assets.mts`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { UsePageSeoOptions } from '@/hooks/useDocumentTitle';
import {
  SEO_ROUTES,
  fitPageDescription,
  fitPageTitle,
  pageTitle,
  absoluteUrl,
  seoGraph,
  seoRoute,
  webPageNode,
  breadcrumbNode,
  articleNode,
  itemListNode,
  TITLE_SUFFIX,
  CMS_PAGE_SEO_KEYS,
  HOME_FAQ,
  learnLandingNodes,
  LEARNING_ACCESS_CLAIM,
  SITE_ABSTRACT,
  SITE_CONTACT_EMAIL,
  SITE_NAME,
  SITE_TAGLINE,
  isRouteShipped,
  type JsonLdNode,
  type SeoRoute,
} from '@/lib/seo';
import { LEARN_NAME } from '@/lib/seo/site';
import { replayCmsPages, type CmsBlock, type CmsPage } from '@/lib/seo/cmsPagesFromMigrations';
import { MISSION_TEN_LINES } from '@/shell/chrome/missionStage';
import { PRINCIPLES, PRODUCT_PILLARS } from '@/surfaces/marketing/home/AboutMaker';
import {
  ALL_ARTICLES,
  ARTICLE_SERIES,
  loadArticle,
} from '@/surfaces/learning/article-studio/catalog';
import { articleBody } from '@/surfaces/learning/article-studio/articleSerialization';
import type { ArticleBlock, InlineSpan } from '@/surfaces/learning/article-studio/types';

/**
 * A noindex app route: only its `<title>` is stamped, so a cold load does not
 * borrow the landing page's. No canonical, no body — the app renders that.
 */
export type HeadOnlyShell = Readonly<{ title: string; robots: 'noindex,nofollow' }>;

export type SeoRouteShell = Readonly<{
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

export type ShellBlock = Readonly<{
  heading: string;
  paragraphs?: readonly string[];
  items?: readonly { label: string; href?: string; note?: string }[];
}>;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shellFromSeo(
  origin: string,
  seo: UsePageSeoOptions,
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

/** Rows whose title leads with the brand instead of naming the page. */
const NAV_LABELS: Partial<Record<SeoRoute['key'], string>> = {
  company: 'Company',
  home: LEARN_NAME,
};

function routeLabel(route: SeoRoute): string {
  return route.title.replace(TITLE_SUFFIX, '').trim();
}

/** The hubs every shell links to, so a crawler landing anywhere can reach the rest. */
export function siteNavHtml(currentPath: string): string {
  const primary = SEO_ROUTES.filter(
    (route) => route.section !== 'optional' && route.path !== currentPath,
  )
    .map(
      (route) =>
        `<li><a href="${route.path}">${escapeHtml(NAV_LABELS[route.key] ?? routeLabel(route))}</a></li>`,
    )
    .join('');
  const optional = SEO_ROUTES.filter(
    (route) => route.section === 'optional' && route.path !== currentPath,
  )
    .map((route) => `<li><a href="${route.path}">${escapeHtml(routeLabel(route))}</a></li>`)
    .join('');
  return `<nav aria-label="LinearBits"><ul>${primary}</ul></nav>${optional ? `<nav aria-label="Help and policies"><ul>${optional}</ul></nav>` : ''}`;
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

function genericShell(
  origin: string,
  input: {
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
  },
): SeoRouteShell {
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

/** A table row with no bespoke builder: its summary is the richest prose it has. */
export function routeRowShell(
  origin: string,
  route: SeoRoute,
  blocks: readonly ShellBlock[] = [],
  h1?: string,
  extraJsonLdNodes?: readonly JsonLdNode[],
): SeoRouteShell {
  const label = routeLabel(route);
  const trail = [{ name: label, path: route.path }];
  return genericShell(origin, {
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

export async function articleShells(
  origin: string,
  shells: Record<string, SeoRouteShell>,
): Promise<void> {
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

const MIGRATION_MODULES = [
  'base',
  'identity',
  'platform',
  'erp',
  'billing',
  'learn',
  'jobs',
  'collab',
  'video',
] as const;

/** Every `platform.pages` row as the migrations leave it (see cmsPagesFromMigrations.ts). */
function seededCmsPages(migrationsDir: string): ReadonlyMap<string, CmsPage> {
  if (!existsSync(migrationsDir)) {
    throw new Error(
      `Missing ${migrationsDir}: the legal and help shells are built from the migrations`,
    );
  }
  const files: { name: string; sql: string }[] = [];
  for (const mod of MIGRATION_MODULES) {
    const modDir = join(migrationsDir, mod);
    if (!existsSync(modDir)) continue;
    for (const name of readdirSync(modDir)) {
      if (/^\d+_.+\.sql$/.test(name)) {
        files.push({ name: `${mod}/${name}`, sql: readFileSync(join(modDir, name), 'utf8') });
      }
    }
  }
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
export function cmsPageShells(
  origin: string,
  migrationsDir: string,
  shells: Record<string, SeoRouteShell>,
): void {
  const pages = seededCmsPages(migrationsDir);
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
export function aboutShell(origin: string, shells: Record<string, SeoRouteShell>): void {
  const route = seoRoute('about');
  if (shells[route.path]) return;
  shells[route.path] = genericShell(origin, {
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
        items: [
          { label: SITE_CONTACT_EMAIL, href: `mailto:${SITE_CONTACT_EMAIL}` },
          { label: 'LinearBits Creators for Chrome', href: '/capture-extension.html' },
        ],
      },
    ],
  });
}

/**
 * `/`, Learn's landing. Its body opens with index.html's own Learn hero,
 * lifted verbatim: the copy, the paid-click CTA and the preloaded room plate
 * (pinned by LandingMetadata.test.ts) keep one source, and the boot script
 * shows that section on `/`. The FAQ and the site map follow for crawlers;
 * the head and graph are the ones LandingPage publishes after hydration.
 */
export function learnLandingShell(
  origin: string,
  indexHtmlPath: string,
  route: SeoRoute,
): SeoRouteShell {
  const hero = /<section class="boot-route boot-route--home">[\s\S]*?<\/section>/.exec(
    readFileSync(indexHtmlPath, 'utf8'),
  )?.[0];
  if (!hero) throw new Error('index.html has no .boot-route--home section for the root shell');
  // The page defers the room plate's sources to the landing route (data-src/data-srcset and
  // a promoting script); the crawler shell is the landing, so it carries them inline.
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
