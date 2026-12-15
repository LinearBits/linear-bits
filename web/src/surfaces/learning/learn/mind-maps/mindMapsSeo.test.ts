import { describe, expect, it } from 'vitest';
import { seoRoute } from '@/lib/seo';
import { DEFAULT_MIND_MAP_ATLAS_TAB_ID, MIND_MAP_ATLAS_TABS } from './mindMapAtlasData';
import { buildMindMapsSeo, mindMapPath } from './mindMapsSeo';

const route = seoRoute('learn-mind-maps');
const origin = 'https://linearbits.com';

describe('buildMindMapsSeo', () => {
  it('keeps the route table metadata on the hub (the default map)', () => {
    const tab = MIND_MAP_ATLAS_TABS.find((entry) => entry.id === DEFAULT_MIND_MAP_ATLAS_TAB_ID)!;
    const seo = buildMindMapsSeo({ origin, route, tab, hub: true });
    expect(seo.path).toBe(route.path);
    expect(seo.title).toBe(route.title);
    expect(seo.description).toBe(route.description);
  });

  it('gives every map, the default one included, its own canonical and a unique description', () => {
    const seen = new Set<string>();
    for (const tab of MIND_MAP_ATLAS_TABS) {
      const seo = buildMindMapsSeo({ origin, route, tab });
      expect(seo.path).toBe(`${route.path}/${tab.id}`);
      expect(seo.path).toBe(mindMapPath(route, tab.id));
      expect(seo.description!.length).toBeLessThanOrEqual(160);
      expect(seen.has(seo.description!)).toBe(false);
      seen.add(seo.description!);
    }
  });
});
