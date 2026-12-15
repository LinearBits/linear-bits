import { describe, expect, it } from 'vitest';
import { PUBLIC_PROBLEM_PREVIEWS } from '@/content/publicProblemPreviews';
import { seoRoute } from '@/lib/seo';
import { buildPublicProblemsSeo, publicProblemPath } from './publicProblemsSeo';

const ORIGIN = 'https://linearbits.com';

describe('public problem SEO', () => {
  it('builds an indexable hub with a canonical detail link for every tour room', () => {
    const seo = buildPublicProblemsSeo({
      origin: ORIGIN,
      route: seoRoute('learn-problems'),
      previews: PUBLIC_PROBLEM_PREVIEWS,
    });
    expect(seo.path).toBe('/learn/problems');
    expect(seo.robots).toBe('index,follow');
    const list = seo.structuredData?.find((node) => node['@type'] === 'ItemList');
    expect(list?.numberOfItems).toBe(PUBLIC_PROBLEM_PREVIEWS.length);
    expect(PUBLIC_PROBLEM_PREVIEWS).toHaveLength(25);
  });

  it('gives a detail page its own canonical, room image, breadcrumb and LearningResource', () => {
    const preview = PUBLIC_PROBLEM_PREVIEWS.find(
      (candidate) => !candidate.locked && candidate.room,
    )!;
    const seo = buildPublicProblemsSeo({
      origin: ORIGIN,
      route: seoRoute('learn-problems'),
      previews: PUBLIC_PROBLEM_PREVIEWS,
      preview,
    });
    expect(seo.path).toBe(publicProblemPath(preview.itemId));
    expect(seo.image).toBe(new URL(preview.room!.imageUrl, ORIGIN).pathname);
    expect(seo.structuredData?.map((node) => node['@type'])).toEqual([
      'WebPage',
      'BreadcrumbList',
      'LearningResource',
    ]);
  });

  it('gives a locked Pro teaser no room image and does not call it free', () => {
    const preview = { ...PUBLIC_PROBLEM_PREVIEWS[0]!, locked: true, room: null };
    const seo = buildPublicProblemsSeo({
      origin: ORIGIN,
      route: seoRoute('learn-problems'),
      previews: PUBLIC_PROBLEM_PREVIEWS,
      preview,
    });
    expect(seo.image).toBeUndefined();
    expect(seo.imageAlt).toBeUndefined();
    expect(seo.description).toContain('part of Pro');
    const resource = seo.structuredData?.find((node) => node['@type'] === 'LearningResource');
    expect(resource?.isAccessibleForFree).toBeUndefined();
    expect(resource?.image).toBeUndefined();
  });

  it('keeps unknown detail ids out of the index', () => {
    expect(
      buildPublicProblemsSeo({
        origin: ORIGIN,
        route: seoRoute('learn-problems'),
        previews: PUBLIC_PROBLEM_PREVIEWS,
        missing: true,
      }).robots,
    ).toBe('noindex,nofollow');
  });

  it('keeps every detail title and description within search-result limits', () => {
    for (const preview of PUBLIC_PROBLEM_PREVIEWS) {
      const seo = buildPublicProblemsSeo({
        origin: ORIGIN,
        route: seoRoute('learn-problems'),
        previews: PUBLIC_PROBLEM_PREVIEWS,
        preview,
      });
      expect(seo.title.length, preview.itemId).toBeLessThanOrEqual(65);
      expect(seo.description?.length, preview.itemId).toBeLessThanOrEqual(165);
    }
  });
});
