import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FEATURE_FLAG_IMPACT,
  advertisedUrlCount,
  gatedUrlCount,
} from '@/lib/_generated/featureFlagImpact';

/**
 * The impact map against the bytes crawlers actually get.
 *
 * `seoPaths` is what the console prints as "Advertised URLs" before an operator
 * flips a kill switch, so it has to agree with public/sitemap.xml — not with the
 * hand-written route table, which names only the hubs. The generated families
 * (`/learn/map/*`, `/learn/problems/*`, `/learn/memory-language/*`) are the
 * large majority of the sitemap; counting hubs alone under-reported `learn` by
 * 5 against 64.
 */
const sitemapPaths = (): string[] => {
  const here = dirname(fileURLToPath(import.meta.url));
  const xml = readFileSync(join(here, '../../../../../../public/sitemap.xml'), 'utf8');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
};

describe('feature flag impact map', () => {
  it('counts every sitemap row a flag gates, not just its hand-written hubs', () => {
    const paths = sitemapPaths();
    const learn = FEATURE_FLAG_IMPACT.learn;
    // Every emitted URL at or under a hub `learn` gates goes dark with `learn`.
    const advertised = new Set(
      learn.seoPaths.flatMap((hub) =>
        paths.filter((path) => path === hub || path.startsWith(`${hub}/`)),
      ),
    );
    // Guard the guard: if the generated families ever stopped being emitted this
    // assertion would pass by counting nothing.
    expect(advertised.size).toBeGreaterThan(learn.seoPaths.length);
    expect(advertisedUrlCount(learn)).toBe(advertised.size);
  });

  it('reports the encyclopedia hub a `tech` launch would publish', () => {
    // Tech Skills are a runtime catalog — build-flag-impact no longer emits a
    // per-entry SEO family under `/learn/tech`. The launch surface is the hub.
    expect(gatedUrlCount(FEATURE_FLAG_IMPACT.tech)).toBe(1);
    expect(FEATURE_FLAG_IMPACT.tech.seoPathsWhenEnabled).toEqual(['/learn/tech']);
    expect(FEATURE_FLAG_IMPACT.tech.seoFamiliesWhenEnabled).toEqual([]);
    // Nothing of it is advertised today, so the hub is the launch gap.
    expect(advertisedUrlCount(FEATURE_FLAG_IMPACT.tech)).toBe(0);
  });
});
