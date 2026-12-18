import { describe, expect, it } from 'vitest';
import { seoRoute } from '@/lib/seo';
import { MIND_MAPS_PROMISE } from '@/lib/seo/site';
import { DEFAULT_MIND_MAP_ATLAS_TAB_ID, MIND_MAP_ATLAS_TABS } from './mindMapAtlasData';
import { MIND_MAPS_HUB_PATH, buildMindMapsSeo, mindMapPath } from './mindMapsSeo';

const route = seoRoute('learn-memory');
const origin = 'https://linearbits.com';

describe('buildMindMapsSeo', () => {
  it('keeps the consolidated hub metadata at /learn/memory/recall', () => {
    const tab = MIND_MAP_ATLAS_TABS.find((entry) => entry.id === DEFAULT_MIND_MAP_ATLAS_TAB_ID)!;
    const seo = buildMindMapsSeo({ origin, route, tab, hub: true });
    expect(seo.path).toBe(MIND_MAPS_HUB_PATH);
    expect(seo.description).toBe(MIND_MAPS_PROMISE);
  });

  it('gives every map, the default one included, its own canonical and a unique description', () => {
    const seen = new Set<string>();
    for (const tab of MIND_MAP_ATLAS_TABS) {
      const seo = buildMindMapsSeo({ origin, route, tab });
      expect(seo.path).toBe(`${MIND_MAPS_HUB_PATH}/${tab.id}`);
      expect(seo.path).toBe(mindMapPath(route, tab.id));
      expect(seo.description!.length).toBeLessThanOrEqual(160);
      expect(seen.has(seo.description!)).toBe(false);
      seen.add(seo.description!);
    }
  });
});
