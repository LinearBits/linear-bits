import { describe, expect, it } from 'vitest';
import { SEO_ROUTES } from './routes';
import { buildSitemapXml } from './sitemapXml';

const ORIGIN = 'https://linearpad.linearbits.com';

function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
}

describe('buildSitemapXml', () => {
  const xml = buildSitemapXml(ORIGIN);

  it('emits one absolute URL per indexable route', () => {
    expect(locs(xml)).toEqual(SEO_ROUTES.map((route) => `${ORIGIN}${route.path}`));
    expect(locs(xml)).toContain(`${ORIGIN}/learn/certifications`);
    expect(locs(xml)).not.toContain(`${ORIGIN}/learn/tech`);
    expect(locs(xml).some((url) => url.startsWith(`${ORIGIN}/verify`))).toBe(false);
  });

  it('declares the xhtml namespace it uses for hreflang alternates', () => {
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain('hreflang="x-default"');
  });

  it('omits lastmod unless a date is supplied', () => {
    expect(xml).not.toContain('<lastmod>');
    expect(buildSitemapXml(ORIGIN, { lastmod: '2026-01-31' })).toContain(
      '<lastmod>2026-01-31</lastmod>',
    );
  });

  it('formats priority to one decimal place', () => {
    for (const priority of [...xml.matchAll(/<priority>([^<]+)<\/priority>/g)]) {
      expect(priority[1]).toMatch(/^\d\.\d$/);
    }
  });

  it('escapes XML metacharacters in a path', () => {
    const escaped = buildSitemapXml(ORIGIN, {
      routes: [{ ...SEO_ROUTES[0]!, path: '/search?q=a&b=c' }],
    });
    expect(escaped).toContain('/search?q=a&amp;b=c');
    expect(escaped).not.toContain('q=a&b=c');
  });

  it('accepts content-derived routes alongside the static table', () => {
    const extra = { ...SEO_ROUTES[3]!, path: '/learn/map/arrays' };
    const combined = buildSitemapXml(ORIGIN, { routes: [...SEO_ROUTES, extra] });
    expect(locs(combined)).toHaveLength(SEO_ROUTES.length + 1);
    expect(combined).toContain(`${ORIGIN}/learn/map/arrays`);
  });
});
