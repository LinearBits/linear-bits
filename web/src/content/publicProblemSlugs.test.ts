import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOVED_PATH_PAGES, ROUTE_DEFS } from '@/lib/navigation/routeManifest.generated';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  publicProblemPath,
  publicProblemRedirects,
} from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';
import { primaryTwinOf } from '@/lib/content/catalogTwins';
import {
  LEGACY_ITEM_ALIASES,
  RETIRED_TWIN_ALIASES,
  canonicalItemId,
} from '@/lib/content/itemAliases';
import {
  PUBLIC_PROBLEM_SLUGS,
  itemIdForPublicProblemSlug,
  publicProblemSlug,
} from './publicProblemSlugs';

const problems = authoringCatalog.items.filter((item) => item.kind === 'problem');
const itemIds = new Set(authoringCatalog.items.map((item) => item.id));
const publicDir = join(__dirname, '..', '..', 'public');

describe('public problem slugs', () => {
  it('re-slugs only live, canonical problems — never a twin or a legacy alias', () => {
    for (const itemId of Object.keys(PUBLIC_PROBLEM_SLUGS)) {
      expect(
        problems.some((item) => item.id === itemId),
        itemId,
      ).toBe(true);
      expect(canonicalItemId(itemId), itemId).toBe(itemId);
      expect(primaryTwinOf(itemId), itemId).toBeUndefined();
    }
  });

  it('writes every slug as lower-case words joined by single hyphens', () => {
    for (const slug of Object.values(PUBLIC_PROBLEM_SLUGS)) {
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(slug.length, slug).toBeLessThanOrEqual(80);
    }
  });

  it('gives every problem its own URL, which no other id or legacy alias can claim', () => {
    const slugs = Object.values(PUBLIC_PROBLEM_SLUGS);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(itemIds.has(slug), `${slug} is already an item id`).toBe(false);
      expect(hasOwn(LEGACY_ITEM_ALIASES, slug), `${slug} is a legacy alias`).toBe(false);
    }
    const urls = problems.map((item) => publicProblemPath(item.id));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('resolves every public URL segment back to its item id', () => {
    for (const item of problems) {
      expect(itemIdForPublicProblemSlug(publicProblemSlug(item.id)), item.id).toBe(item.id);
    }
    expect(publicProblemPath('imp-79-partition-array-into-two-arrays-to-minimize-sum-')).toBe(
      '/learn/problems/partition-array-into-two-arrays-to-minimize-sum-difference',
    );
    expect(publicProblemPath('two-sum-sorted')).toBe('/learn/problems/two-sum-sorted');
    // Own-property lookup: a URL segment is untrusted input.
    expect(publicProblemSlug('constructor')).toBe('constructor');
    expect(itemIdForPublicProblemSlug('__proto__')).toBe('__proto__');
  });

  it('moves every old id URL to its slug URL and every retired twin to its primary, and nothing else', () => {
    const redirects = publicProblemRedirects();
    expect(Object.keys(redirects)).toHaveLength(
      Object.keys(PUBLIC_PROBLEM_SLUGS).length + Object.keys(RETIRED_TWIN_ALIASES).length,
    );
    for (const [itemId, slug] of Object.entries(PUBLIC_PROBLEM_SLUGS)) {
      expect(redirects[`/learn/problems/${itemId}`]).toBe(`/learn/problems/${slug}`);
    }
    for (const [twin, primary] of Object.entries(RETIRED_TWIN_ALIASES)) {
      expect(redirects[`/learn/problems/${twin}`], twin).toBe(publicProblemPath(primary));
      // One hop: the target is a live page, never another move.
      expect(redirects[publicProblemPath(primary)], twin).toBeUndefined();
    }
  });

  it('ships valid consolidated redirect targets without sitemap/shell collisions', () => {
    const committed = JSON.parse(
      readFileSync(join(publicDir, 'seo-redirects.json'), 'utf8'),
    ) as Record<string, string>;
    for (const from of Object.keys(publicProblemRedirects())) {
      expect(committed[from], from).toBeTruthy();
    }
    expect(committed['/learn/problems']).toBe('/learn/memory/rooms');
    expect(committed['/learn/memory-language']).toBe('/learn/memory');
    const shells = JSON.parse(
      readFileSync(join(publicDir, 'seo-route-shells.json'), 'utf8'),
    ) as Record<string, { canonical?: string }>;
    const sitemap = readFileSync(join(publicDir, 'sitemap.xml'), 'utf8');
    const sitemapPaths = new Set(
      [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]!).pathname),
    );
    // A page that became a tab has no shell of its own: the page that owns the
    // tab must have one.
    const tabOwners = new Map<string, { tab: string; owner: string }>(
      Object.entries(MOVED_PATH_PAGES).flatMap(([from, move]) => {
        const owner = `/${ROUTE_DEFS[move.page].segment}`;
        return 'path' in move
          ? [[`/${from}`, { tab: `${owner}${move.path}`, owner }] as const]
          : [];
      }),
    );
    for (const [from, to] of Object.entries(committed)) {
      expect(shells[from], from).toBeUndefined();
      expect(sitemapPaths.has(from), from).toBe(false);
      const targetPath = to.split(/[?#]/)[0]!;
      const moved = tabOwners.get(from);
      const shellPath = !shells[targetPath] && moved?.tab === targetPath ? moved.owner : targetPath;
      expect(shells[shellPath], to).toBeDefined();
      if (shells[shellPath]?.canonical) {
        expect(new URL(shells[shellPath]!.canonical!).pathname, to).toBe(shellPath);
        expect(sitemapPaths.has(shellPath), to).toBe(true);
      }
    }
  });
});
