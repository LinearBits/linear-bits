import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PUBLIC_PROBLEM_PREVIEWS } from '@/content/publicProblemPreviews';
import { publicProblemPath } from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';
import { NOINDEX_SHELL_TITLES } from './routes';
import { TITLE_SUFFIX } from './site';

/**
 * The committed crawler shells, checked against the committed sitemap.
 *
 * A sitemap URL without a shell is served the landing page's head verbatim —
 * its title and a canonical of "/" — which tells every non-rendering crawler
 * the page is a duplicate of the home page. That was ~36 URLs before this test.
 */
const publicDir = join(__dirname, '..', '..', '..', 'public');
// index.html is the site root's own shell (the platform); the server serves it
// verbatim. Learn's landing at /home has a generated shell like every other URL.
const sitemapPaths = [
  ...readFileSync(join(publicDir, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g),
]
  .map((match) => new URL(match[1]!).pathname)
  .filter((path) => path !== '/');

type Shell = {
  title: string;
  description: string;
  canonical: string;
  image?: string;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
  jsonLd: string;
  html: string;
};
type HeadOnlyShell = { title: string; robots: string };
const allShells = JSON.parse(
  readFileSync(join(publicDir, 'seo-route-shells.json'), 'utf8'),
) as Record<string, Shell | HeadOnlyShell>;
const isHeadOnly = (shell: Shell | HeadOnlyShell): shell is HeadOnlyShell => 'robots' in shell;
const shells = Object.fromEntries(
  Object.entries(allShells).filter((entry): entry is [string, Shell] => !isHeadOnly(entry[1])),
);
const headOnly = Object.fromEntries(
  Object.entries(allShells).filter((entry): entry is [string, HeadOnlyShell] =>
    isHeadOnly(entry[1]),
  ),
);

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('seo-route-shells.json', () => {
  it('has a shell for every sitemap URL, and no shell outside it', () => {
    expect(sitemapPaths.filter((path) => !shells[path])).toEqual([]);
    expect(Object.keys(shells).filter((path) => !sitemapPaths.includes(path))).toEqual([]);
  });

  /**
   * The audit's SSR smoke check, run on the committed artifact: every
   * advertised URL answers with its own canonical, a non-empty H1, and a
   * `<title>` that is not the landing page's.
   */
  it('gives every sitemap URL a canonical, an H1 and its own title', () => {
    const landingTitle = /<title>([^<]*)<\/title>/.exec(
      readFileSync(join(publicDir, '..', 'index.html'), 'utf8'),
    )?.[1];
    for (const path of sitemapPaths) {
      const shell = shells[path]!;
      expect(shell.canonical, `${path} canonical`).toMatch(/^https:\/\//);
      const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(shell.html)?.[1] ?? '';
      expect(text(h1).length, `${path} h1 text`).toBeGreaterThan(0);
      expect(shell.title.trim().length, `${path} title`).toBeGreaterThan(0);
      expect(shell.title, `${path} title`).not.toBe(landingTitle);
    }
  });

  it('keeps one title style: one brand suffix at the end, never a pipe', () => {
    for (const [path, shell] of Object.entries(allShells)) {
      expect(shell.title, `${path} title`).not.toContain('|');
      const suffixes = shell.title.split(` ${TITLE_SUFFIX}`).length - 1;
      expect(suffixes, `${path} brand suffix count`).toBeLessThanOrEqual(1);
      if (suffixes) expect(shell.title.endsWith(` ${TITLE_SUFFIX}`), `${path} suffix`).toBe(true);
    }
  });

  it('stamps a title and noindex on the private app routes, which stay off the sitemap', () => {
    expect(Object.keys(headOnly).sort()).toEqual(Object.keys(NOINDEX_SHELL_TITLES).sort());
    for (const [path, shell] of Object.entries(headOnly)) {
      expect(shell.title, path).toBe(NOINDEX_SHELL_TITLES[path]);
      expect(shell.robots, path).toBe('noindex,nofollow');
      expect(sitemapPaths, path).not.toContain(path);
    }
  });

  it('carries the real policy text on the legal and help pages, not a link list', () => {
    for (const path of ['/terms', '/privacy', '/pages/refunds', '/pages/cookies', '/help']) {
      expect(text(shells[path]!.html).length, `${path} body`).toBeGreaterThan(1500);
    }
    expect(text(shells['/pages/subprocessors']!.html)).toMatch(/Stripe/);
    expect(text(shells['/about']!.html).length).toBeGreaterThan(1500);
  });

  it('canonicalises every shell to its own URL', () => {
    for (const [path, shell] of Object.entries(shells)) {
      expect(new URL(shell.canonical).pathname, path).toBe(path);
    }
  });

  it('gives every page a unique title and description within snippet budgets', () => {
    const titles = new Map<string, string>();
    const descriptions = new Map<string, string>();
    for (const [path, shell] of Object.entries(shells)) {
      expect(shell.title.length, `${path} title`).toBeLessThanOrEqual(70);
      expect(shell.description.length, `${path} description`).toBeGreaterThanOrEqual(40);
      expect(shell.description.length, `${path} description`).toBeLessThanOrEqual(165);
      expect(titles.get(shell.title), `duplicate title on ${path}`).toBeUndefined();
      expect(
        descriptions.get(shell.description),
        `duplicate description on ${path}`,
      ).toBeUndefined();
      titles.set(shell.title, path);
      descriptions.set(shell.description, path);
    }
  });

  /**
   * A problem page shared into Slack or X used to preview as the site-wide
   * brand card. Every `/learn/problems/` shell now points og:image at an image
   * of its own — the room plate for the previews, a rendered social card for
   * every statement page — with the dimensions scrapers need to lay it out.
   */
  it('gives every open problem and statement shell its own social image and omits paid room art', () => {
    const lockedTourPaths = new Set(
      PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.locked).map((preview) =>
        publicProblemPath(preview.itemId),
      ),
    );
    const problemPaths = Object.keys(shells).filter((path) => path.startsWith('/learn/problems/'));
    expect(problemPaths.length).toBeGreaterThan(300);
    for (const path of problemPaths) {
      const shell = shells[path]!;
      if (lockedTourPaths.has(path)) {
        expect(shell.image, `${path} locked preview image`).toBeUndefined();
        continue;
      }
      expect(shell.image, `${path} image`).toMatch(/^https:\/\/linearbits\.com\/|^https:\/\//);
      expect(shell.image, `${path} image`).not.toMatch(/og-image\.(png|svg)$/);
      expect(shell.imageAlt, `${path} imageAlt`).toBeTruthy();
      expect(shell.imageWidth, `${path} imageWidth`).toBeGreaterThanOrEqual(1200);
      expect(shell.imageHeight, `${path} imageHeight`).toBeGreaterThanOrEqual(630);
      if (shell.image!.includes('/og/problems/')) {
        const file = decodeURIComponent(new URL(shell.image!).pathname.slice(1));
        expect(existsSync(join(publicDir, file)), `${path} card file`).toBe(true);
      }
    }
  });

  it('renders exactly one h1 and parseable JSON-LD per shell', () => {
    for (const [path, shell] of Object.entries(shells)) {
      expect(shell.html.match(/<h1[\s>]/g)?.length, `${path} h1 count`).toBe(1);
      const graph = JSON.parse(shell.jsonLd) as { '@graph': { '@type': string }[] };
      expect(
        graph['@graph'].some((node) => node['@type'] === 'WebPage'),
        `${path} WebPage node`,
      ).toBe(true);
    }
  });
});
