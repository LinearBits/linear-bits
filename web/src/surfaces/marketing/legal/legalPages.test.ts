import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { blockRegistry } from '@linearbits/shared';
import { replayCmsPages } from '@/lib/seo/cmsPagesFromMigrations';
import { LEGAL_PAGES, LEGAL_PAGE_LIST, legalPageHref } from './legalPages';

/**
 * The legal pages are the one place where a TypeScript constant and a SQL seed
 * have to agree at runtime with no type system between them: the footer links to
 * its canonical route, and the body only exists if a migration inserted that exact
 * slug. Renaming one side alone ships a 404 on Terms of Service — which is both
 * the least-tested link on the site and the one a payment processor checks.
 */
const MIGRATIONS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../backend/db/migrations',
);

/**
 * Every seeded page as the database holds it after the last migration, through
 * the replay that builds the crawler shells: a later in-place correction counts,
 * so these checks never assert against copy no environment still serves.
 */
const SEEDED_PAGES = [
  ...replayCmsPages(
    readdirSync(MIGRATIONS_DIR)
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), 'utf8') })),
  ).values(),
];

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

/** Every title, summary, and block field the seeded pages render. */
function effectiveSeedText(): string {
  return SEEDED_PAGES.flatMap((page) => [
    page.title,
    page.summary,
    ...page.root.flatMap((block) => strings(block.data)),
  ]).join('\n');
}

describe('legal pages', () => {
  it('names the product the app actually ships under', () => {
    // These are the documents Stripe and a regulator read. Naming a product
    // that appears nowhere in the UI makes the terms unattributable.
    const text = effectiveSeedText();
    expect(text).not.toContain('Linear Learn');
    expect(text).not.toMatch(/Linear Bits(?! LLC)/);
    expect(text).toContain('use of LinearBits');
    expect(text).toContain('processed by LinearBits');
    expect(text).toContain('operated by Linear Bits LLC');
    expect(text).toContain('owned by Linear Bits LLC');
    expect(text).toContain('Linear Bits LLC is not liable');
    expect(text).toContain('Linear Bits LLC is the data controller');
  });

  it('does not hardcode a "last updated" date in the body', () => {
    // PageView renders that line from the record's own `updated_at`, which is
    // also what the page emits as JSON-LD `dateModified`. A literal in the body
    // goes stale on the first edit and then contradicts the structured data.
    expect(effectiveSeedText()).not.toMatch(/Last updated: \d/);
  });

  it('links only to slugs the migrations actually seed', () => {
    const seeded = SEEDED_PAGES.map((page) => page.slug);
    expect(seeded.length).toBeGreaterThan(0);
    for (const page of LEGAL_PAGE_LIST) {
      expect(seeded).toContain(page.slug);
    }
  });

  it('seeds every page as published, or the link 404s for signed-out visitors', () => {
    expect(SEEDED_PAGES.length).toBeGreaterThan(0);
    for (const page of SEEDED_PAGES) {
      expect(page.published, `${page.slug} is seeded unpublished`).toBe(true);
    }
  });

  it('covers the four documents required before charging money', () => {
    expect(Object.keys(LEGAL_PAGES).sort()).toEqual(['cookies', 'privacy', 'refunds', 'terms']);
  });

  it('gives the primary policies first-class public routes', () => {
    expect(legalPageHref('terms')).toBe('/terms');
    expect(legalPageHref('privacy')).toBe('/privacy');
    expect(legalPageHref('refunds')).toBe('/pages/refunds');
    expect(legalPageHref('cookies')).toBe('/pages/cookies');
  });

  it('lists every legal page in the sitemap', () => {
    // Stripe and Google both check that the privacy policy is reachable, and
    // robots.txt allows /pages/ — so an unlisted document is one Google may
    // never fetch. PageView gives each of these its own canonical and title.
    const sitemap = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../../public/sitemap.xml'),
      'utf8',
    );
    for (const key of Object.keys(LEGAL_PAGES) as (keyof typeof LEGAL_PAGES)[]) {
      expect(sitemap, `${key} missing from sitemap.xml`).toContain(`${legalPageHref(key)}<`);
    }
  });

  it('uses only block plugins the renderer knows', () => {
    const registered = new Set(blockRegistry.map((plugin) => plugin.id));
    const used = new Set(SEEDED_PAGES.flatMap((page) => page.root.map((block) => block.pluginId)));
    expect(used.size).toBeGreaterThan(0);
    for (const pluginId of used) {
      // An unregistered id renders a red "Unknown block" box in production.
      expect(registered, `block '${pluginId}' is not registered`).toContain(pluginId);
    }
  });

  it('gives every seeded block a stable id so React keys do not collide', () => {
    const ids = SEEDED_PAGES.flatMap((page) => page.root.map((block) => block.id));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
