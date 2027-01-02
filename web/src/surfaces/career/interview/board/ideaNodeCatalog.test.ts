/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IDEA_CATALOG,
  IDEA_CATALOG_CATEGORIES,
  IDEA_PALETTE_FAVORITES_KEY,
  IDEA_PALETTE_RECENT_KEY,
  catalogByCategory,
  catalogDragPayload,
  catalogFamily,
  catalogItem,
  isConnectableCatalogItem,
  opensOwnSurface,
  readCatalogFavorites,
  readRecentCatalogIds,
  recordCatalogUse,
  searchCatalog,
  subscribeCatalogPrefs,
  toggleCatalogFavorite,
} from './ideaNodeCatalog';
import { METRIC_AGGS, METRIC_TIERS, metricConfig } from './ideaMetricNode';
import { nodeKind } from './ideaNodeKinds';

const item = (id: string) => {
  const found = catalogItem(id);
  if (!found) throw new Error(`missing catalog item ${id}`);
  return found;
};

afterEach(() => localStorage.clear());

describe('idea node catalog', () => {
  it('has unique ids, a known category and copy for every item', () => {
    const ids = IDEA_CATALOG.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const categories = new Set(IDEA_CATALOG_CATEGORIES.map((category) => category.id));
    for (const entry of IDEA_CATALOG) {
      expect(categories.has(entry.category)).toBe(true);
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.icon).toBeTruthy();
    }
  });

  it('groups items in category order with no empty groups', () => {
    const groups = catalogByCategory();
    expect(groups.map((group) => group.category.label)).toEqual([
      'Basics',
      'Shapes',
      'Learning',
      'Algorithms',
      'Measure',
      'Decide',
      'Interview',
      'Session tools',
      'Video Creatives',
    ]);
    expect(groups.reduce((sum, group) => sum + group.items.length, 0)).toBe(IDEA_CATALOG.length);
    expect(catalogByCategory([item('question'), item('idea')]).map((g) => g.category.id)).toEqual([
      'basics',
      'decide',
    ]);
  });

  it('splits canvas basics from the business cards', () => {
    const basics = IDEA_CATALOG.filter((entry) => catalogFamily(entry) === 'basics');
    expect(basics.map((entry) => entry.id)).toEqual([
      'idea',
      'doc',
      'code',
      'sketch',
      'system-design',
      'image',
      'section',
      'shape-terminal',
      'shape-branch',
      'shape-data',
      'shape-io',
    ]);
    expect(catalogFamily(item('problem'))).toBe('business');
    expect(catalogFamily(item('metric-kpi'))).toBe('business');
    expect(catalogFamily(item('interview-action'))).toBe('business');
  });

  it('keeps one note card: the dock note tile picks its colour', () => {
    expect(catalogItem('sticky')).toBeUndefined();
    expect(catalogItem('sticky-pink')).toBeUndefined();
    expect(searchCatalog('post-it')[0]?.id).toBe('idea');
  });

  it('marks session tools and interviewer panels as living on their own surfaces', () => {
    const own = IDEA_CATALOG.filter(opensOwnSurface).map((entry) => entry.category);
    expect(own.length).toBeGreaterThan(0);
    expect(new Set(own)).toEqual(new Set(['tools', 'interview']));
    expect(opensOwnSurface(item('interview-red-flag'))).toBe(false);
    expect(opensOwnSurface(item('code'))).toBe(false);
  });

  it('gives measure items metric presets with a tier and aggregation', () => {
    const measures = IDEA_CATALOG.filter((entry) => entry.category === 'measure');
    expect(measures.map((entry) => entry.label)).toEqual([
      'Input metric',
      'KPI',
      'North star',
      'Scorecard criterion',
    ]);
    const presets = measures.map((entry) => {
      if (entry.action.type !== 'note') throw new Error(`${entry.id} adds no card`);
      expect(entry.action.preset.kind).toBe('metric');
      expect(METRIC_TIERS).toContain(entry.action.preset.meta?.tier);
      expect(METRIC_AGGS).toContain(entry.action.preset.meta?.agg);
      return metricConfig({ meta: entry.action.preset.meta ?? {} });
    });
    // Inputs are typed in (a summed input with no inputs of its own reads empty);
    // a criterion is its own tier, with criterion actions, badge and periods.
    expect(presets.map((config) => [config.tier, config.agg])).toEqual([
      ['input', 'manual'],
      ['kpi', 'avg'],
      ['north-star', 'sum'],
      ['criterion', 'score'],
    ]);
  });

  it('names and draws each card the same way its kind does', () => {
    for (const entry of IDEA_CATALOG) {
      if (entry.action.type !== 'note') continue;
      const { kind } = entry.action.preset;
      if (!kind || kind === 'interview') continue;
      // Variants of a kind (stickies, shapes, interview notes, metric tiers) keep their own look.
      if (entry.id !== kind && entry.id !== nodeKind(kind).label.toLowerCase()) continue;
      expect(entry.icon, entry.id).toBe(nodeKind(kind).icon);
      expect(entry.label, entry.id).toBe(nodeKind(kind).label);
    }
  });

  it('routes problems and rooms to the library and sections to a frame', () => {
    expect(item('problem').action).toEqual({ type: 'library', tab: 'problem' });
    expect(item('room').action).toEqual({ type: 'library', tab: 'room' });
    expect(item('section').action).toEqual({ type: 'section' });
    expect(isConnectableCatalogItem(item('section'))).toBe(false);
    expect(isConnectableCatalogItem(item('problem'))).toBe(false);
    expect(isConnectableCatalogItem(item('idea'))).toBe(true);
  });

  describe('searchCatalog', () => {
    it('returns everything for an empty query', () => {
      expect(searchCatalog('  ')).toHaveLength(IDEA_CATALOG.length);
    });

    it('ranks label matches above keyword and description matches', () => {
      expect(searchCatalog('code')[0]?.id).toBe('code');
      expect(searchCatalog('kpi')[0]?.id).toBe('metric-kpi');
      expect(searchCatalog('north')[0]?.id).toBe('metric-north-star');
      expect(searchCatalog('whiteboard')[0]?.id).toBe('sketch');
      expect(searchCatalog('DECISION')[0]?.id).toBe('decision');
    });

    it('requires every word to match and ignores accents', () => {
      expect(searchCatalog('interview question')[0]?.id).toBe('interview-question');
      expect(searchCatalog('red flag').map((entry) => entry.id)).toEqual(['interview-red-flag']);
      expect(searchCatalog('décision')[0]?.id).toBe('decision');
      expect(searchCatalog('zzzz')).toEqual([]);
    });

    it('matches the category name', () => {
      const ids = searchCatalog('measure').map((entry) => entry.id);
      expect(ids).toEqual(
        expect.arrayContaining(['metric-input', 'metric-kpi', 'metric-north-star']),
      );
    });

    it('searches only the given pool', () => {
      expect(searchCatalog('idea', [item('code')])).toEqual([]);
    });
  });

  describe('catalogDragPayload', () => {
    it('builds the note payload the stage drop accepts', () => {
      expect(catalogDragPayload(item('idea'))).toEqual({
        type: 'note',
        catalogId: 'idea',
        kind: 'idea',
        title: 'Idea',
        color: 'sun',
      });
      const code = catalogDragPayload(item('code'));
      expect(code).toMatchObject({ type: 'note', kind: 'code', language: 'java' });
      expect(JSON.parse(JSON.stringify(code))).toEqual(code);
    });

    it('carries tags, shape and metric meta', () => {
      expect(catalogDragPayload(item('metric-kpi'))).toMatchObject({
        kind: 'metric',
        meta: { tier: 'kpi', agg: 'avg' },
      });
      expect(catalogDragPayload(item('interview-red-flag'))).toMatchObject({
        kind: 'idea',
        color: 'rose',
        tags: ['interview', 'red-flag'],
      });
      expect(catalogDragPayload(item('shape-branch'))).toMatchObject({ shape: 'diamond' });
      const beatSheet = catalogDragPayload(item('video-outline'));
      expect(beatSheet).toMatchObject({
        kind: 'doc',
        title: 'Beat sheet',
        color: 'amber',
      });
      expect(typeof beatSheet?.blocksJson).toBe('string');
      expect(JSON.parse(String(beatSheet?.blocksJson))).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'heading-2', content: '1. Hook (0:00–0:30)' }),
          expect.objectContaining({ type: 'check-list' }),
        ]),
      );
    });

    it('drags sections and refuses library pickers', () => {
      expect(catalogDragPayload(item('section'))).toEqual({
        type: 'section',
        catalogId: 'section',
      });
      expect(catalogDragPayload(item('problem'))).toBeNull();
      expect(catalogDragPayload(item('room'))).toBeNull();
    });
  });

  describe('favourites and recently used', () => {
    it('toggles favourites in localStorage', () => {
      expect(toggleCatalogFavorite('code')).toEqual(['code']);
      expect(toggleCatalogFavorite('metric-kpi')).toEqual(['code', 'metric-kpi']);
      expect(JSON.parse(localStorage.getItem(IDEA_PALETTE_FAVORITES_KEY) ?? '[]')).toEqual([
        'code',
        'metric-kpi',
      ]);
      expect(toggleCatalogFavorite('code')).toEqual(['metric-kpi']);
      expect(readCatalogFavorites()).toEqual(['metric-kpi']);
    });

    it('drops unknown, duplicate and malformed entries', () => {
      localStorage.setItem(IDEA_PALETTE_FAVORITES_KEY, JSON.stringify(['code', 'gone', 3, 'code']));
      expect(readCatalogFavorites()).toEqual(['code']);
      localStorage.setItem(IDEA_PALETTE_RECENT_KEY, '{not json');
      expect(readRecentCatalogIds()).toEqual([]);
      expect(toggleCatalogFavorite('gone')).toEqual(['code']);
    });

    it('keeps the last six uses, newest first', () => {
      for (const id of ['idea', 'question', 'decision', 'code', 'sketch', 'image', 'section'])
        recordCatalogUse(id);
      recordCatalogUse('code');
      expect(readRecentCatalogIds()).toEqual([
        'code',
        'section',
        'image',
        'sketch',
        'decision',
        'question',
      ]);
      expect(recordCatalogUse('nope')).toHaveLength(6);
    });

    it('notifies subscribers when shortcuts change', () => {
      const listener = vi.fn();
      const unsubscribe = subscribeCatalogPrefs(listener);
      toggleCatalogFavorite('idea');
      recordCatalogUse('idea');
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
      recordCatalogUse('code');
      expect(listener).toHaveBeenCalledTimes(2);
    });
  });
});
